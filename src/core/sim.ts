import { Quaternion, Vector3 } from 'three';
import { free, own } from './mujoco.ts';
import type { MainModule, MjData, MjModel } from './mujoco.ts';
import { dataViews, modelViews } from './views.ts';
import type { DataViews, ModelViews } from './views.ts';
import { ContactReader } from './contacts.ts';
import type { Contact } from './contacts.ts';

export type Vec3 = Readonly<{ x: number; y: number; z: number }>;
/** A body or a geom, also the read-only ones of a solution. */
type Solid = Pick<BodyRef | GeomRef, 'owns'>;
type Obj = 'BODY' | 'JOINT' | 'GEOM' | 'SITE' | 'ACTUATOR' | 'SENSOR' | 'TENDON' | 'EQUALITY';
type DoubleBuffer = InstanceType<MainModule['DoubleBuffer']>;

const COUNT: Record<Obj, keyof MjModel> = {
  BODY: 'nbody', JOINT: 'njnt', GEOM: 'ngeom', SITE: 'nsite', ACTUATOR: 'nu', SENSOR: 'nsensor', TENDON: 'ntendon', EQUALITY: 'neq',
};

const KINDS_OF_WARNING = ['INERTIA', 'CONTACTFULL', 'CNSTRFULL', 'BADQPOS', 'BADQVEL', 'BADQACC', 'BADCTRL'] as const;

/**
 * One compiled model and its state. World units are metres, kilograms, seconds, newtons; z is up.
 *
 * Look things up by MJCF name once, in `start`, and keep the handle: `const crate = sim.body('crate')`.
 * Vector getters (`crate.pos`) refill and return the same object each time, so they are free to call in
 * a loop; use `.clone()` to remember a value.
 */
export class Sim {
  readonly mj: MainModule;
  /** Raw arrays by their MuJoCo names, for what the handles do not cover. Index them; do not store them. */
  data!: DataViews;
  model!: ModelViews;
  /** The binding objects themselves, for calling `mj_*` functions. */
  rawData!: MjData;
  rawModel!: MjModel;
  dt = 0.002;
  /** Simulated seconds. A copy: every read through the bindings leaves garbage. */
  time = 0;

  private readonly wrench: DoubleBuffer;
  private readonly refs: Record<Obj, Map<string, Ref>> = {
    BODY: new Map(), JOINT: new Map(), GEOM: new Map(), SITE: new Map(), ACTUATOR: new Map(), SENSOR: new Map(), TENDON: new Map(), EQUALITY: new Map(),
  };
  private contactReader: ContactReader;
  private loaded = false;
  private readonly _com = new Vector3();

  constructor(mj: MainModule, xml: string, files?: ReadonlyMap<string, Uint8Array>) {
    this.mj = mj;
    this.wrench = own(new mj.DoubleBuffer(6));
    this.contactReader = new ContactReader(this, this.wrench);
    try {
      this.load(xml, files);
    } catch (error) {
      free(this.wrench);
      throw error;
    }
  }

  /** Replaces the model. Handles already given out are looked up again by name. */
  load(xml: string, files?: ReadonlyMap<string, Uint8Array>): void {
    this.unload();
    let model: MjModel;
    if (files?.size) {
      const vfs = new this.mj.MjVFS();
      try {
        for (const [name, bytes] of files) vfs.addBuffer(name, bytes);
        model = this.mj.MjModel.from_xml_string(xml, vfs);
      } finally {
        vfs.delete();
      }
    } else {
      model = this.mj.MjModel.from_xml_string(xml);
    }
    this.rawModel = own(model);
    this.rawData = own(new this.mj.MjData(model));
    this.loaded = true;
    this.model = modelViews(model);
    this.data = dataViews(this.rawData);
    this.dt = model.opt.timestep;
    for (const known of Object.values(this.refs)) {
      for (const ref of known.values()) if (!ref.resolve(false)) known.delete(ref.name);
    }
    this.forward();
  }

  /** Recomputes positions and contacts without advancing time. Call after moving things by hand. */
  forward(): void {
    this.mj.mj_forward(this.rawModel, this.rawData);
    this.time = this.rawData.time;
    this.contactReader.stale = true;
  }

  /** Advances one step. Called by the engine; challenges use the `step` hook instead. */
  step(): void {
    this.mj.mj_step(this.rawModel, this.rawData);
    this.time = this.rawData.time;
    this.contactReader.stale = true;
  }

  /** Forgets the pushes of the last step, so a push lasts exactly one step. */
  clearPushes(): void {
    this.data.xfrc_applied.fill(0);
    this.data.qfrc_applied.fill(0);
  }

  /** MuJoCo silently resets itself after a blow-up, so finite numbers alone do not prove a healthy run. */
  healthy(previousTime: number): boolean {
    // A reset during the very first step leaves no mark on the clock.
    if (this.time <= previousTime || (previousTime === 0 && this.warnings().some((w) => w.startsWith('BADQ')))) return false;
    const { qpos, qvel } = this.data;
    for (let i = 0; i < qpos.length; i++) if (!Number.isFinite(qpos[i])) return false;
    for (let i = 0; i < qvel.length; i++) if (!Number.isFinite(qvel[i])) return false;
    return true;
  }

  /** MuJoCo's warnings since the start, such as CONTACTFULL (raise `memory`) or BADCTRL. For tests and debugging. */
  warnings(): string[] {
    const { mjtWarning } = this.mj, list = this.rawData.warning, names: string[] = [];
    for (const kind of KINDS_OF_WARNING) {
      const w = list.get(mjtWarning[`mjWARN_${kind}`].value)!;
      if (w.number > 0) names.push(kind);
      w.delete(); // a copy; the list itself is part of the data and must not be deleted
    }
    return names;
  }

  body(name: string): BodyRef { return this.ref('BODY', name, BodyRef); }
  joint(name: string): JointRef { return this.ref('JOINT', name, JointRef); }
  geom(name: string): GeomRef { return this.ref('GEOM', name, GeomRef); }
  site(name: string): SiteRef { return this.ref('SITE', name, SiteRef); }
  actuator(name: string): ActuatorRef { return this.ref('ACTUATOR', name, ActuatorRef); }
  sensor(name: string): SensorRef { return this.ref('SENSOR', name, SensorRef); }
  tendon(name: string): TendonRef { return this.ref('TENDON', name, TendonRef); }
  /** A named `<weld>`, `<connect>` or `<joint>` constraint, to switch on and off: grippers, magnets, clamps. */
  equality(name: string): EqualityRef { return this.ref('EQUALITY', name, EqualityRef); }

  /** Current contacts with their forces. The array and its items are reused every step. */
  get contacts(): readonly Contact[] {
    return this.contactReader.read();
  }

  /**
   * The common centre of mass of several bodies, each with everything attached below it: a robot and what it carries.
   * List a body or one below it, not both. Like the getters, it refills one vector, unless you give it your own.
   */
  com(bodies: readonly BodyRef[], out: Vector3 = this._com): Vector3 {
    let mass = 0;
    out.set(0, 0, 0);
    for (const body of bodies) {
      out.addScaledVector(body.com, body.mass);
      mass += body.mass;
    }
    return out.divideScalar(mass);
  }

  /**
   * Total normal force in newtons between two geoms or bodies; with one argument, on everything else it touches.
   * A body counts with everything attached below it.
   */
  contactForce(a: Solid, b?: Solid): number {
    const { contacts } = this;
    let sum = 0;
    for (let i = 0; i < contacts.length; i++) if (joins(contacts[i], a, b)) sum += contacts[i].normalForce;
    return sum;
  }

  touching(a: Solid, b?: Solid): boolean {
    const { contacts } = this;
    for (let i = 0; i < contacts.length; i++) if (joins(contacts[i], a, b)) return true;
    return false;
  }

  idOf(kind: Obj, name: string): number {
    return this.mj.mj_name2id(this.rawModel, this.mj.mjtObj[`mjOBJ_${kind}`].value, name);
  }
  nameOf(kind: Obj, id: number): string {
    return this.mj.mj_id2name(this.rawModel, this.mj.mjtObj[`mjOBJ_${kind}`].value, id) ?? '';
  }
  count(kind: Obj): number {
    return this.rawModel[COUNT[kind]] as number;
  }

  dispose(): void {
    this.unload();
    free(this.wrench);
  }

  private unload(): void {
    if (!this.loaded) return;
    this.loaded = false;
    free(this.rawData);
    free(this.rawModel);
  }

  /** One handle per name, so restarting over and over does not pile them up. */
  private ref<T extends Ref>(kind: Obj, name: string, Type: new (sim: Sim, kind: Obj, name: string) => T): T {
    const known = this.refs[kind].get(name);
    if (known) return known as T;
    const fresh = new Type(this, kind, name);
    fresh.resolve(true);
    this.refs[kind].set(name, fresh);
    return fresh;
  }
}

/** A named MuJoCo object. */
abstract class Ref {
  id = -1;
  protected readonly sim: Sim;
  readonly kind: Obj;
  readonly name: string;
  constructor(sim: Sim, kind: Obj, name: string) {
    this.sim = sim;
    this.kind = kind;
    this.name = name;
  }
  resolve(required: boolean): boolean {
    this.id = this.sim.idOf(this.kind, this.name);
    if (this.id < 0 && required) {
      const names = Array.from({ length: this.sim.count(this.kind) }, (_, i) => this.sim.nameOf(this.kind, i)).filter(Boolean);
      throw new Error(`No ${this.kind.toLowerCase()} named "${this.name}" in the MJCF. Known: ${names.join(', ') || 'none'}`);
    }
    return this.id >= 0;
  }
}

const quatFrom = (out: Quaternion, a: Float64Array, i: number) => out.set(a[i + 1], a[i + 2], a[i + 3], a[i]);

export class BodyRef extends Ref {
  private readonly _pos = new Vector3();
  private readonly _quat = new Quaternion();
  private readonly _vel = new Vector3();
  private readonly _spin = new Vector3();
  private readonly _com = new Vector3();

  get pos(): Vector3 { return this._pos.fromArray(this.sim.data.xpos, 3 * this.id); }
  get quat(): Quaternion { return quatFrom(this._quat, this.sim.data.xquat, 4 * this.id); }
  /** Linear velocity of the body origin, world frame. */
  get vel(): Vector3 { return velocityAt(this.sim, this.id, this.pos, this._vel); }
  /** Angular velocity, world frame, rad/s. */
  get spin(): Vector3 { return this._spin.fromArray(this.sim.data.cvel, 6 * this.id); }
  /** Centre of mass of this body and everything attached below it. */
  get com(): Vector3 { return this._com.fromArray(this.sim.data.subtree_com, 3 * this.id); }
  /** Mass of this body and everything attached below it. */
  get mass(): number { return this.sim.model.body_subtreemass[this.id]; }

  /** Applies a world-frame force for this step, at a world point (default: the body's own centre of mass). */
  push(force: Vec3, at?: Vec3): void {
    const { xfrc_applied: f, xipos } = this.sim.data;
    const i = 6 * this.id;
    f[i] += force.x;
    f[i + 1] += force.y;
    f[i + 2] += force.z;
    if (!at) return;
    const rx = at.x - xipos[3 * this.id], ry = at.y - xipos[3 * this.id + 1], rz = at.z - xipos[3 * this.id + 2];
    f[i + 3] += ry * force.z - rz * force.y;
    f[i + 4] += rz * force.x - rx * force.z;
    f[i + 5] += rx * force.y - ry * force.x;
  }

  /** Applies a world-frame torque for this step. */
  twist(torque: Vec3): void {
    const f = this.sim.data.xfrc_applied;
    f[6 * this.id + 3] += torque.x;
    f[6 * this.id + 4] += torque.y;
    f[6 * this.id + 5] += torque.z;
  }

  /** Teleports a mocap body, or a body with a free joint, which also stops moving. */
  place(pos: Vec3, quat?: Quaternion): void {
    const { model, data } = this.sim;
    const mocap = model.body_mocapid[this.id];
    const joint = model.body_jntadr[this.id];
    if (mocap >= 0) {
      pos3(data.mocap_pos, 3 * mocap, pos);
      if (quat) quat4(data.mocap_quat, 4 * mocap, quat);
    } else if (joint >= 0 && model.jnt_type[joint] === 0) {
      const q = model.jnt_qposadr[joint];
      pos3(data.qpos, q, pos);
      if (quat) quat4(data.qpos, q + 3, quat);
      data.qvel.fill(0, model.jnt_dofadr[joint], model.jnt_dofadr[joint] + 6);
    } else {
      throw new Error(`Cannot place "${this.name}": it needs mocap="true" or a <freejoint/>`);
    }
  }

  /** The geom belongs to this body or to one attached below it. */
  owns(geom: number): boolean {
    const { geom_bodyid, body_parentid } = this.sim.model;
    let b = geom_bodyid[geom];
    while (b > this.id) b = body_parentid[b]; // a parent always has the lower number
    return b === this.id;
  }
}

/** A hinge or slide joint. Angles in radians. */
export class JointRef extends Ref {
  get pos(): number { return this.sim.data.qpos[this.sim.model.jnt_qposadr[this.id]]; }
  /** Teleports the joint. For setting a scene up, not for moving it during play. */
  set pos(value: number) { this.sim.data.qpos[this.sim.model.jnt_qposadr[this.id]] = value; }
  get vel(): number { return this.sim.data.qvel[this.sim.model.jnt_dofadr[this.id]]; }
  set vel(value: number) { this.sim.data.qvel[this.sim.model.jnt_dofadr[this.id]] = value; }
  get min(): number { return this.sim.model.jnt_range[2 * this.id]; }
  get max(): number { return this.sim.model.jnt_range[2 * this.id + 1]; }
  /** Applies a torque (hinge) or force (slide) for this step. */
  push(amount: number): void { this.sim.data.qfrc_applied[this.sim.model.jnt_dofadr[this.id]] += amount; }
}

export class GeomRef extends Ref {
  private readonly _pos = new Vector3();
  private readonly _quat = new Quaternion();
  get pos(): Vector3 { return this._pos.fromArray(this.sim.data.geom_xpos, 3 * this.id); }
  get quat(): Quaternion { return quatFrom(this._quat, this.sim.data.geom_xquat, 4 * this.id); }
  owns(geom: number): boolean { return geom === this.id; }
}

export class SiteRef extends Ref {
  private readonly _pos = new Vector3();
  private readonly _quat = new Quaternion();
  private readonly _vel = new Vector3();
  get pos(): Vector3 { return this._pos.fromArray(this.sim.data.site_xpos, 3 * this.id); }
  get quat(): Quaternion { return quatFrom(this._quat, this.sim.data.site_xquat, 4 * this.id); }
  get vel(): Vector3 { return velocityAt(this.sim, this.sim.model.site_bodyid[this.id], this.pos, this._vel); }
}

export class ActuatorRef extends Ref {
  /** The command. Its meaning depends on the actuator: torque, target angle, target speed. It stays until changed. */
  get ctrl(): number { return this.sim.data.ctrl[this.sim.model.actuator_ctrladr[this.id]]; }
  set ctrl(value: number) { this.sim.data.ctrl[this.sim.model.actuator_ctrladr[this.id]] = value; }
  /** What the actuator really delivers now, after its limits. */
  get force(): number { return this.sim.data.actuator_force[this.sim.model.actuator_outadr[this.id]]; }
}

export class SensorRef extends Ref {
  get value(): number { return this.at(0); }
  /** One component of a sensor with several values, such as an accelerometer. */
  at(i: number): number { return this.sim.data.sensordata[this.sim.model.sensor_adr[this.id] + i]; }
  get size(): number { return this.sim.model.sensor_dim[this.id]; }
}

export class TendonRef extends Ref {
  get length(): number { return this.sim.data.ten_length[this.id]; }
  get vel(): number { return this.sim.data.ten_velocity[this.id]; }
}

export class EqualityRef extends Ref {
  /** Where the numbers of this constraint start in `sim.model.eq_data`. */
  get address(): number {
    const { eq_data, eq_type } = this.sim.model;
    return (eq_data.length / eq_type.length) * this.id;
  }
  get active(): boolean { return this.sim.data.eq_active[this.id] === 1; }
  /** A weld between bodies holds them as they are at the moment it is switched on. */
  set active(on: boolean) {
    if (on && !this.active) this.holdPose();
    this.sim.data.eq_active[this.id] = on ? 1 : 0;
  }

  private holdPose(): void {
    const { mj, model, data, rawModel, rawData } = this.sim, { id, address: at } = this;
    if (model.eq_type[id] !== mj.mjtEq.mjEQ_WELD.value || model.eq_objtype[id] !== mj.mjtObj.mjOBJ_BODY.value) return;
    mj.mj_kinematics(rawModel, rawData); // xpos and xquat are one step old, or older after `place`
    const a = model.eq_obj1id[id], b = model.eq_obj2id[id]; // eq_data: anchor in b, its place in a, turn from a to b
    const back = quatFrom(new Quaternion(), data.xquat, 4 * a).invert(), turn = quatFrom(new Quaternion(), data.xquat, 4 * b);
    const anchor = new Vector3(), from = new Vector3().fromArray(data.xpos, 3 * b).sub(anchor.fromArray(data.xpos, 3 * a));
    if (model.body_weldid[b] === 0) {
      // b stands still, perhaps far away, like the world: hold a where it is, or it swings around b on a long soft lever.
      pos3(model.eq_data, at, anchor.copy(from).negate().applyQuaternion(turn.clone().invert()));
    }
    anchor.fromArray(model.eq_data, at).applyQuaternion(turn).add(from);
    pos3(model.eq_data, at + 3, anchor.applyQuaternion(back));
    quat4(model.eq_data, at + 6, turn.premultiply(back));
  }
}

/** The contact is between `a` and `b`, or between `a` and anything that is not part of it. */
function joins(c: Contact, a: Solid, b: Solid | undefined): boolean {
  const first = a.owns(c.geom1), second = a.owns(c.geom2);
  return b ? (first && b.owns(c.geom2)) || (second && b.owns(c.geom1)) : first !== second;
}

function pos3(out: Float64Array, i: number, v: Vec3): void {
  out[i] = v.x;
  out[i + 1] = v.y;
  out[i + 2] = v.z;
}
function quat4(out: Float64Array, i: number, q: Quaternion): void {
  out[i] = q.w;
  out[i + 1] = q.x;
  out[i + 2] = q.y;
  out[i + 3] = q.z;
}

/** cvel is [spin, velocity] measured at the centre of mass of the whole tree the body belongs to. */
export function velocityAt(sim: Sim, body: number, p: Vec3, out: Vector3): Vector3 {
  const { cvel, subtree_com: com } = sim.data;
  const v = 6 * body, c = 3 * sim.model.body_rootid[body];
  const rx = p.x - com[c], ry = p.y - com[c + 1], rz = p.z - com[c + 2];
  const wx = cvel[v], wy = cvel[v + 1], wz = cvel[v + 2];
  return out.set(cvel[v + 3] + wy * rz - wz * ry, cvel[v + 4] + wz * rx - wx * rz, cvel[v + 5] + wx * ry - wy * rx);
}
