import { Quaternion, Vector3 } from 'three';
import type { ActuatorRef, BodyRef, JointRef, SensorRef, Sim, Vec3 } from '@kit';
import { Dynamics } from './dynamics.ts';
import type { Leg, MachineSpec } from './dynamics.ts';

/** One joint with its motor. */
export class Motor {
  readonly name: string;
  readonly joint: JointRef;
  /** Row in the robot's own coordinates. */
  readonly dof: number;
  /** False: a dead motor. The joint swings freely and the controller does not know. */
  enabled = true;
  /** Strongest torque in N·m. Lower it for a weak or hot motor. */
  limit: number;
  /** Wanted angle in radians, for joints outside the legs: arms, waist, neck. */
  target: number;
  readonly fullLimit: number;
  private readonly actuator: ActuatorRef;

  constructor(sim: Sim, name: string, first: number) {
    this.name = name;
    this.joint = sim.joint(name);
    this.actuator = sim.actuator(name);
    this.dof = sim.model.jnt_dofadr[this.joint.id] - first;
    this.fullLimit = this.limit = sim.model.actuator_ctrlrange[2 * this.actuator.id + 1];
    this.target = this.joint.pos;
  }
  /** Radians. */
  get pos(): number { return this.joint.pos; }
  /** Radians per second. */
  get vel(): number { return this.joint.vel; }
  /** N·m that the motor really gives. */
  get torque(): number { return this.actuator.force; }
  /** Share of its full strength in use, 0 to 1. */
  get load(): number { return Math.min(1, Math.abs(this.actuator.force) / this.fullLimit); }

  /** Kit internal: asks for a torque. */
  drive(torque: number): void {
    this.actuator.ctrl = this.enabled ? Math.max(-this.limit, Math.min(this.limit, torque)) : 0;
  }
}

/** What a foot feels, and what the gait does with it. */
export class Foot {
  readonly name: string;
  readonly body: BodyRef;
  /** Middle of the sole, world. */
  readonly pos = new Vector3();
  /** Force of the ground on the foot, world, newtons. */
  readonly force = new Vector3();
  /** Where that force acts: the foot's own centre of pressure. Keeps its last value in the air. */
  readonly cop = new Vector3();
  /** Newtons straight up. */
  load = 0;
  /** The same newtons by quarter of the sole: front left, front right, rear left, rear right. */
  readonly cells = new Float64Array(4);
  touching = false;
  /** The gait wants this foot in the air. */
  swing = false;
  /** Where the foot will land (or stands), world. */
  readonly target = new Vector3();
  /** Kit internal. */
  readonly leg: Leg;

  constructor(sim: Sim, name: string, leg: Leg) {
    this.name = name;
    this.body = sim.body(sim.nameOf('BODY', sim.model.site_bodyid[leg.site]));
    this.leg = leg;
  }
}

/** Inertial measurement unit in the trunk: MuJoCo's own gyro and accelerometer, in the frame of the trunk. */
export class Imu {
  /** rad/s. */
  readonly gyro = new Vector3();
  /** m/s², gravity included: at rest it shows +9.81 along the axis that points up. */
  readonly accel = new Vector3();
  /** Direction of the trunk in the world. */
  readonly quat = new Quaternion();
  /**
   * A badly mounted sensor: radians by which it reports the trunk as leaning too far forward or left.
   * The controller believes it, so the robot leans the other way. `gyro`, `accel` and `quat` stay true.
   */
  readonly error = { forward: 0, side: 0 };
  private readonly sensors: readonly SensorRef[];

  constructor(sim: Sim, prefix: string) {
    this.sensors = ['gyro', 'accelerometer', 'orientation'].map((n) => sim.sensor(prefix + n));
  }
  /** Kit internal. */
  read(): void {
    const [g, a, q] = this.sensors;
    this.gyro.set(g.at(0), g.at(1), g.at(2));
    this.accel.set(a.at(0), a.at(1), a.at(2));
    this.quat.set(q.at(1), q.at(2), q.at(3), q.at(0));
  }
}

/** Walking command, in the robot's own frame. */
export interface Command {
  /** m/s. */
  forward: number;
  /** m/s to the left. */
  side: number;
  /** rad/s, counter-clockwise. */
  turn: number;
}

export type Mode = 'stand' | 'walk' | 'fallen';

const G = 9.81;

interface Build {
  /** Angle in radians of each joint that does not start at 0, by its name without prefix. */
  pose: Readonly<Record<string, number>>;
  /** Where `viz.face()` goes on the head, and its size. */
  face: { at: Vec3; size: number };
}

/** What all robots of the kit share. Call `step()` once in every physics step of the challenge. */
export abstract class LeggedRobot {
  readonly sim: Sim;
  readonly command: Command = { forward: 0, side: 0, turn: 0 };
  readonly motors: readonly Motor[];
  readonly feet: readonly Foot[];
  readonly trunk: BodyRef;
  readonly head: BodyRef;
  /** Where `viz.face()` goes on the head, and its size. */
  readonly face: Build['face'];
  /** Standing bodies, for `viz.support().update(sim, robot.soles, robot.com)`. */
  readonly soles: readonly BodyRef[];
  readonly mass: number;
  readonly imu: Imu;
  mode: Mode = 'stand';
  /** False cuts the power of all motors, and the robot collapses. */
  powered = true;

  /** Centre of mass, world, and its speed. */
  readonly com = new Vector3();
  readonly comVel = new Vector3();
  /** Where to step to come to rest: centre of mass + speed / ω, on the floor. */
  readonly capture = new Vector3();
  /** Centre of pressure of all feet together, on the floor. Keeps its last value in the air. */
  readonly cop = new Vector3();
  /** The push that acts now, newtons, world, and where it acts. Zero when there is none. */
  readonly pushForce = new Vector3();
  readonly pushPoint = new Vector3();
  /** Direction the robot should look, radians. Counts full turns. */
  heading: number;

  protected readonly dyn: Dynamics;
  /** Centre of mass and capture point as the controller believes them: wrong when the IMU is. */
  protected readonly seenCom = new Vector3();
  protected readonly seenCapture = new Vector3();
  /** Height of the centre of mass above the soles, as built. */
  protected readonly comHeight: number;
  protected readonly omega: number;
  /** Height of the floor under the standing foot. */
  floor = 0;
  private readonly byName = new Map<string, Motor>();
  private readonly start: Float64Array;
  private readonly qposAt: number;
  private readonly heading0: number;
  private readonly targets0: readonly number[];
  private pushLeft = 0;
  /** Where the push acts, seen from the trunk, or at the height of the centre of mass. */
  private readonly pushAt = new Vector3();
  private pushAtCom = true;
  private readonly footOf: Int16Array;
  private readonly spin = new Float64Array(3);

  constructor(sim: Sim, spec: MachineSpec, prefix: string, { pose, face }: Build) {
    this.sim = sim;
    this.dyn = new Dynamics(sim, spec);
    this.mass = this.dyn.mass;
    this.trunk = sim.body(spec.root);
    this.imu = new Imu(sim, prefix);
    this.head = sim.body(`${prefix}head`);
    this.face = face;
    this.feet = this.dyn.legs.map((leg, i) => new Foot(sim, spec.legs[i].site.slice(prefix.length).replace('_sole', ''), leg));
    this.soles = this.feet.map((f) => f.body);
    const { model } = sim;
    this.footOf = Int16Array.from({ length: sim.count('GEOM') }, (_, g) => this.feet.findIndex((f) => sim.geom(`${prefix}${f.name}_foot`).id === g));
    const motors: Motor[] = [];
    for (let a = 0; a < sim.count('ACTUATOR'); a++) {
      const name = sim.nameOf('ACTUATOR', a);
      if (!name.startsWith(prefix) || !this.hasJoint(name)) continue;
      const motor = new Motor(sim, name, this.dyn.first);
      motors.push(motor);
      this.byName.set(name.slice(prefix.length), motor);
    }
    this.motors = motors;
    for (const [name, angle] of Object.entries(pose)) this.motor(name).joint.pos = angle;
    sim.forward();
    this.targets0 = motors.map((m) => (m.target = m.pos));
    this.qposAt = model.jnt_qposadr[model.body_jntadr[this.trunk.id]];
    this.start = sim.data.qpos.slice(this.qposAt, this.qposAt + motors.length + (spec.base === 'free' ? 7 : 3));
    this.heading = this.heading0 = this.yaw;
    this.dyn.read();
    this.floor = this.lowest();
    this.comHeight = this.dyn.com[2] - this.floor;
    this.omega = Math.sqrt(G / this.comHeight);
    this.sense();
  }

  private lowest(): number { return Math.min(...this.dyn.legs.map((l) => l.pos[2])); }

  private hasJoint(name: string): boolean {
    const id = this.sim.idOf('JOINT', name);
    return id >= 0 && this.sim.model.body_rootid[this.sim.model.jnt_bodyid[id]] === this.trunk.id;
  }

  /** Brings the gait to its start: standing still. Subclasses also call it when they are built. */
  protected abstract settle(): void;
  /** Fills the wishes of `dyn` for this step. */
  protected abstract plan(dt: number): void;

  /** A joint by its name without prefix: `robot.motor('left_knee')`. */
  motor(name: string): Motor {
    const m = this.byName.get(name);
    if (!m) throw new Error(`No motor "${name}". Known: ${[...this.byName.keys()].join(', ')}`);
    return m;
  }
  foot(name: string): Foot {
    const f = this.feet.find((x) => x.name === name);
    if (!f) throw new Error(`No foot "${name}". Known: ${this.feet.map((x) => x.name).join(', ')}`);
    return f;
  }

  get fallen(): boolean { return this.mode === 'fallen'; }
  /** Direction the trunk looks, radians. */
  get yaw(): number {
    const { xmat } = this.sim.data, m = 9 * this.trunk.id;
    return Math.atan2(xmat[m + 3], xmat[m]);
  }
  /** Radians between the trunk and upright. */
  get tilt(): number { return Math.acos(Math.min(1, Math.max(-1, this.sim.data.xmat[9 * this.trunk.id + 8]))); }
  /** Speed of the centre of mass in the direction the robot looks, m/s. */
  get speed(): number { return this.comVel.x * Math.cos(this.heading) + this.comVel.y * Math.sin(this.heading); }

  /** Pushes the trunk with a world force for some seconds, at the height of its centre of mass or at `at`. */
  push(force: Vec3, seconds = 0.1, at?: Vec3): void {
    this.pushForce.set(force.x, force.y, force.z);
    this.pushLeft = seconds;
    this.pushAtCom = at === undefined;
    if (at) this.pushAt.set(at.x, at.y, at.z).sub(this.trunk.pos);
    else this.pushAt.set(0, 0, 0);
  }

  /** Back to the start pose and place, standing still, with every motor working again. */
  reset(): void {
    const { sim } = this, { qpos, qvel } = sim.data;
    qpos.set(this.start, this.qposAt);
    qvel.fill(0, this.dyn.first, this.dyn.first + this.dyn.tau.length);
    this.dyn.force.fill(0);
    (sim.rawData.qacc_warmstart as Float64Array).fill(0); // both solvers start fresh, so every attempt is the same
    this.command.forward = this.command.side = this.command.turn = 0;
    this.motors.forEach((m, i) => {
      m.enabled = true;
      m.limit = m.fullLimit;
      m.target = this.targets0[i];
      m.drive(0);
    });
    this.heading = this.heading0;
    this.powered = true;
    this.imu.error.forward = this.imu.error.side = 0;
    this.pushLeft = 0;
    this.pushForce.set(0, 0, 0);
    this.mode = 'stand';
    sim.forward();
    this.dyn.read();
    this.floor = this.lowest();
    this.sense();
    this.settle();
  }

  /** Once per physics step: reads the sensors, plans, and sets every motor. */
  step(): void {
    const { sim, dyn, motors } = this, { dt } = sim;
    dyn.read();
    this.sense();
    if (this.pushLeft > 0) {
      this.pushPoint.copy(this.trunk.pos).add(this.pushAt);
      if (this.pushAtCom) this.pushPoint.z = this.com.z;
      this.trunk.push(this.pushForce, this.pushPoint);
      this.pushLeft -= dt;
    } else this.pushForce.set(0, 0, 0);

    if (this.tilt > 1 || this.com.z - this.floor < 0.6 * this.comHeight) this.mode = 'fallen';
    if (this.mode === 'fallen' || !this.powered) {
      // A real robot goes soft when it falls: the motors only brake.
      const brake = this.powered ? 0.03 : 0;
      for (let i = 0; i < motors.length; i++) motors[i].drive(-brake * motors[i].fullLimit * motors[i].vel);
      for (let i = 0; i < this.feet.length; i++) this.feet[i].swing = false;
      return;
    }
    this.plan(dt);
    dyn.solve();
    for (let i = 0; i < motors.length; i++) motors[i].drive(dyn.tau[motors[i].dof]);
  }

  private sense(): void {
    const { sim, dyn, feet, com, comVel, cop, capture } = this;
    com.set(dyn.com[0], dyn.com[1], dyn.com[2]);
    comVel.set(dyn.comVel[0], dyn.comVel[1], dyn.comVel[2]);
    for (let i = 0; i < feet.length; i++) {
      const f = feet[i], { pos } = f.leg;
      f.pos.set(pos[0], pos[1], pos[2]);
      f.force.set(0, 0, 0);
      f.load = 0;
      f.touching = false;
      f.cells.fill(0);
    }
    const { contacts } = sim, { site_xmat } = sim.data;
    for (let i = 0; i < contacts.length; i++) {
      const c = contacts[i], second = this.footOf[c.geom2], index = second >= 0 ? second : this.footOf[c.geom1];
      if (index < 0) continue;
      const f = feet[index], up = second >= 0 ? c.force.z : -c.force.z;
      f.touching = true;
      f.force.addScaledVector(c.force, second >= 0 ? 1 : -1);
      if (up <= 0) continue;
      if (f.load === 0) f.cop.set(0, 0, 0);
      f.load += up;
      f.cop.addScaledVector(c.pos, up); // weighted sum, divided below
      const m = 9 * f.leg.site, dx = c.pos.x - f.pos.x, dy = c.pos.y - f.pos.y, dz = c.pos.z - f.pos.z;
      const front = site_xmat[m] * dx + site_xmat[m + 3] * dy + site_xmat[m + 6] * dz > 0, left = site_xmat[m + 1] * dx + site_xmat[m + 4] * dy + site_xmat[m + 7] * dz > 0;
      f.cells[(front ? 0 : 2) + (left ? 0 : 1)] += up;
    }
    let load = 0;
    for (let i = 0; i < feet.length; i++) {
      const f = feet[i];
      if (f.load === 0) continue;
      if (load === 0) cop.set(0, 0, 0);
      cop.add(f.cop);
      load += f.load;
      f.cop.divideScalar(f.load);
    }
    if (load > 0) cop.divideScalar(load);
    capture.set(com.x + comVel.x / this.omega, com.y + comVel.y / this.omega, this.floor);
    this.imu.read();
    const { forward, side } = this.imu.error, h = com.z - this.floor, c = Math.cos(this.heading), s = Math.sin(this.heading);
    const ex = h * (forward * c - side * s), ey = h * (forward * s + side * c);
    this.seenCom.set(com.x + ex, com.y + ey, com.z);
    this.seenCapture.set(capture.x + ex, capture.y + ey, capture.z);
  }

  /** Wanted turning acceleration of a body that should be upright and look towards `yaw`. World frame. */
  protected upright(xmat: Float64Array, m: number, yaw: number, spin: Float64Array, spinZ: number, kp: number, kd: number, out: Float64Array): void {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // Half the sum of (column of now) x (column of wanted).
    const x0 = xmat[m], x1 = xmat[m + 3], x2 = xmat[m + 6], y0 = xmat[m + 1], y1 = xmat[m + 4], y2 = xmat[m + 7], z0 = xmat[m + 2], z1 = xmat[m + 5];
    const ex = 0.5 * (-x2 * s - y2 * c + z1), ey = 0.5 * (x2 * c - y2 * s - z0), ez = 0.5 * (x0 * s - x1 * c + y0 * c + y1 * s);
    out[0] = kp * ex - kd * spin[0];
    out[1] = kp * ey - kd * spin[1];
    out[2] = kp * ez + kd * (spinZ - spin[2]);
  }

  /** The trunk: upright as far as the IMU can tell. */
  protected holdTrunk(turn: number, kp: number, kd: number): void {
    const { xmat, cvel } = this.sim.data, b = this.trunk.id, { spin } = this, { trunkAcc } = this.dyn;
    for (let k = 0; k < 3; k++) spin[k] = cvel[6 * b + k];
    this.upright(xmat, 9 * b, this.heading, spin, turn, kp, kd, trunkAcc);
    const { forward, side } = this.imu.error, c = Math.cos(this.heading), s = Math.sin(this.heading);
    trunkAcc[0] += kp * (side * c + forward * s);
    trunkAcc[1] -= kp * (forward * c - side * s);
  }

  /** Arms, waist and neck go to their targets; `offset` is added for a moment, such as the swing of an arm. */
  protected hold(motor: Motor, offset = 0): void {
    this.dyn.posture[motor.dof] = 120 * (motor.target + offset - motor.pos) - 20 * motor.vel;
  }
}

/** Moves `now` towards `to` by at most `most`. */
export const slew = (now: number, to: number, most: number) => now + clamp(to - now, most);
export const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));
