import {
  BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import type { Sim, Vec3 } from '../../core/sim.ts';
import { QUANTITY } from '../../viz/palette.ts';
import type { Arrow, Label, Viz } from '../../viz/viz.ts';
import type { Arm } from './arm.ts';
import { ellipsoid } from './math.ts';

const Z = new Vector3(0, 0, 1), X = new Vector3(1, 0, 0);
/** x, y and z of a frame: the usual red, green, blue, but quiet, because the bright ones mean danger, goal and velocity. */
const FRAME_COLORS = [0xd9858c, 0x74bd9b, 0x7ba9dc];

/** A visual of the kit. `arm.frame()` keeps it up to date; `visible` switches it. */
export interface Overlay { visible: boolean }

abstract class Part implements Overlay {
  protected readonly labels: Label[] = [];
  protected readonly object: Object3D;
  private on = true;
  constructor(object: Object3D) { this.object = object; }
  get visible(): boolean { return this.on; }
  set visible(on: boolean) {
    this.on = this.object.visible = on;
    for (let i = 0; i < this.labels.length; i++) this.labels[i].visible = on;
  }
  abstract sync(): void;
}

const flat = (color: number, opacity: number, through = false) =>
  new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: !through, side: DoubleSide });

/** Shaft and tip in one shape: 1 long, along z. `thin` is the shaft radius for that length. */
const needle = (thin: number) => new LatheGeometry(
  [[0, 0], [thin, 0], [thin, 0.76], [thin * 2.6, 0.76], [0, 1]].map(([x, y]) => new Vector2(x, y)), 14,
).rotateX(Math.PI / 2);

/** An axle and a curved arrow at every joint, by default numbered from the base. The arrow is the positive direction. */
class Axes extends Part {
  private readonly arm: Arm;
  private readonly sim: Sim;
  private readonly marks: Group[];
  private readonly at = new Vector3();
  private readonly dir = new Vector3();

  constructor(arm: Arm, viz: Viz, sim: Sim, size: number, numbers: boolean) {
    super(viz.add(new Group()));
    this.arm = arm;
    this.sim = sim;
    const solid = flat(QUANTITY.signal, 0.9, true), sweep = 1.5 * Math.PI;
    const rod = new CylinderGeometry(size * 0.035, size * 0.035, size * 2, 10).rotateX(Math.PI / 2);
    const arc = new TorusGeometry(size * 0.42, size * 0.04, 8, 36, sweep);
    const head = new CylinderGeometry(0, size * 0.12, size * 0.26, 14).translate(0, size * 0.1, 0);
    this.marks = arm.joints.map((_, i) => {
      const mark = new Group(), ring = new Mesh(arc, solid), point = new Mesh(head, solid), slide = this.isSlide(i);
      ring.position.z = point.position.z = size * 0.8;
      point.position.set(Math.cos(sweep) * size * 0.42, Math.sin(sweep) * size * 0.42, size * 0.8);
      point.rotation.z = sweep;
      if (slide) point.position.set(0, 0, size), point.rotation.set(Math.PI / 2, 0, 0);
      mark.add(new Mesh(rod, solid), point);
      if (!slide) mark.add(ring);
      mark.traverse((o) => { o.renderOrder = 7; });
      this.object.add(mark);
      if (numbers) this.labels.push(viz.label(String(i + 1), 'signal'));
      return mark;
    });
    this.reach = size * 1.35;
  }
  private readonly reach: number;
  private isSlide(i: number): boolean { return this.sim.model.jnt_type[this.arm.joints[i].id] !== 3; }

  sync(): void {
    const { xanchor, xaxis } = this.sim.data, { joints } = this.arm;
    for (let i = 0; i < this.marks.length; i++) {
      const j = 3 * joints[i].id;
      this.dir.fromArray(xaxis, j);
      this.at.fromArray(xanchor, j);
      this.marks[i].position.copy(this.at);
      this.marks[i].quaternion.setFromUnitVectors(Z, this.dir);
      if (i < this.labels.length) this.labels[i].at(this.at.addScaledVector(this.dir, this.reach));
    }
  }
}

/** The coordinate frame of every link, and of the tip. */
class Frames extends Part {
  private readonly arm: Arm;
  private readonly sim: Sim;
  private readonly mesh: InstancedMesh;
  private readonly size: number;
  private readonly pos = new Vector3();
  private readonly quat = new Quaternion();
  private readonly turned = new Quaternion();
  private readonly scale = new Vector3();
  private readonly m = new Matrix4();
  private readonly along = [new Quaternion().setFromUnitVectors(Z, X), new Quaternion().setFromUnitVectors(Z, new Vector3(0, 1, 0)), new Quaternion()];

  constructor(arm: Arm, viz: Viz, sim: Sim, size: number) {
    const mesh = new InstancedMesh(needle(0.045), flat(0xffffff, 1, true), 3 * (arm.n + 1));
    super(viz.add(mesh));
    this.arm = arm;
    this.sim = sim;
    this.mesh = mesh;
    this.size = size;
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, new Color(FRAME_COLORS[i % 3]));
  }
  sync(): void {
    const { arm: { joints, n, tip }, sim: { data, model }, pos, quat } = this;
    for (let i = 0; i <= n; i++) {
      if (i < n) {
        const body = model.jnt_bodyid[joints[i].id], q = 4 * body;
        pos.fromArray(data.xpos, 3 * body);
        quat.set(data.xquat[q + 1], data.xquat[q + 2], data.xquat[q + 3], data.xquat[q]);
      } else {
        pos.copy(tip.pos);
        quat.copy(tip.quat);
      }
      this.scale.setScalar(this.size * (i < n ? 1 : 1.4));
      for (let k = 0; k < 3; k++) {
        this.turned.copy(quat).multiply(this.along[k]);
        this.mesh.setMatrixAt(3 * i + k, this.m.compose(pos, this.turned, this.scale));
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** One arrow per joint at the tip: where the hand goes when only that joint turns at 1 rad/s. */
class JacobianArrows extends Part {
  private readonly arm: Arm;
  private readonly arrows: Arrow[];
  private readonly scale: number;
  private readonly dir = new Vector3();
  private readonly end = new Vector3();

  constructor(arm: Arm, viz: Viz, scale: number) {
    super(new Group());
    this.arm = arm;
    this.scale = scale;
    this.arrows = arm.joints.map(() => viz.arrow('velocity', { scale, width: 0.009 }));
    for (let i = 0; i < arm.n; i++) this.labels.push(viz.label(String(i + 1), 'velocity'));
  }
  override get visible(): boolean { return super.visible; }
  override set visible(on: boolean) {
    super.visible = on;
    if (!on) for (let i = 0; i < this.arrows.length; i++) this.arrows[i].hide();
  }
  sync(): void {
    const { arm, dir, end, scale } = this, { n } = arm, J = arm.jacobian(), at = arm.tip.pos;
    for (let i = 0; i < n; i++) {
      dir.set(J[i], J[n + i], J[2 * n + i]);
      this.arrows[i].set(at, dir);
      const length = dir.length() * scale;
      this.labels[i].visible = length > 0.03;
      if (length > 0.03) this.labels[i].at(end.copy(at).addScaledVector(dir, scale + 0.05 / dir.length()));
    }
  }
}

/** Manipulability: how fast the tip can go in each direction when all joint speeds together make 1 rad/s. */
class Ellipse extends Part {
  /** Half lengths in m/s, longest first. */
  readonly axes = new Vector3();
  private readonly arm: Arm;
  private readonly scale: number;
  constructor(arm: Arm, viz: Viz, scale: number) {
    const mesh = new Mesh(new SphereGeometry(1, 40, 28), flat(QUANTITY.velocity, 0.2));
    mesh.renderOrder = 3;
    mesh.add(new Mesh(new TorusGeometry(1, 0.012, 6, 72), flat(QUANTITY.velocity, 0.75)));
    super(viz.add(mesh));
    this.arm = arm;
    this.scale = scale;
  }
  sync(): void {
    const { object, axes, scale, arm } = this;
    ellipsoid(arm.jacobian(), arm.n, axes, object.quaternion);
    object.position.copy(arm.tip.pos);
    object.scale.set(Math.max(0.004, axes.x * scale), Math.max(0.004, axes.y * scale), Math.max(0.002, axes.z * scale));
  }
}

/** A see-through green copy of the whole arm at other joint values. */
class Ghost extends Part {
  private readonly arm: Arm;
  private readonly links: { body: number; group: Group }[] = [];
  private readonly q: Float64Array;
  private follows = true;

  constructor(arm: Arm, viz: Viz, sim: Sim) {
    const root = viz.add(new Group());
    super(root);
    this.arm = arm;
    this.q = arm.goal.slice();
    const material = new MeshStandardMaterial({ color: QUANTITY.goal, transparent: true, opacity: 0.26, depthWrite: false });
    const { body_parentid, jnt_bodyid, geom_pos, geom_quat } = sim.model;
    for (let body = jnt_bodyid[arm.joints[0].id]; body < body_parentid.length; body++) {
      if (!this.belongs(body, sim)) continue;
      const ids = viz.scene.geomsOf(body, false);
      if (ids.length === 0) continue;
      const group = new Group();
      for (const id of ids) {
        const copy = new Mesh(viz.scene.meshes[id]!.geometry, material);
        copy.position.fromArray(geom_pos, 3 * id);
        copy.quaternion.set(geom_quat[4 * id + 1], geom_quat[4 * id + 2], geom_quat[4 * id + 3], geom_quat[4 * id]);
        group.add(copy);
      }
      root.add(group);
      this.links.push({ body, group });
    }
  }
  private belongs(body: number, sim: Sim): boolean {
    const root = sim.model.jnt_bodyid[this.arm.joints[0].id];
    while (body > root) body = sim.model.body_parentid[body];
    return body === root;
  }
  /** Shows these joint values from now on. Without this call it shows where the arm is heading. */
  pose(q: ArrayLike<number>): void {
    this.follows = false;
    for (let i = 0; i < this.q.length; i++) this.q[i] = q[i];
  }
  sync(): void {
    const { arm, q, links } = this, { ask } = arm.kinematics;
    if (this.follows) q.set(arm.goal);
    let far = 0;
    for (let i = 0; i < arm.n; i++) far = Math.max(far, Math.abs(q[i] - arm.joints[i].pos));
    this.object.visible = far > 0.03; // on top of the real arm it would only flicker
    if (!this.object.visible) return;
    arm.kinematics.at(q);
    for (let i = 0; i < links.length; i++) {
      const { body, group } = links[i], k = 4 * body;
      group.position.fromArray(ask.xpos, 3 * body);
      group.quaternion.set(ask.xquat[k + 1], ask.xquat[k + 2], ask.xquat[k + 3], ask.xquat[k]);
    }
  }
}

/** A see-through green copy of the tool, to show the pose the hand must reach. */
class HandGhost extends Part {
  private readonly offset: Vector3;
  private readonly back: Quaternion;
  constructor(arm: Arm, viz: Viz, sim: Sim) {
    const site = arm.tip.id, m = sim.model, body = m.site_bodyid[site];
    super(viz.ghost(sim.body(sim.nameOf('BODY', body))));
    this.offset = new Vector3().fromArray(m.site_pos, 3 * site);
    this.back = new Quaternion(m.site_quat[4 * site + 1], m.site_quat[4 * site + 2], m.site_quat[4 * site + 3], m.site_quat[4 * site]).invert();
  }
  /** Puts the tip of the copy at a point, turned like `quat`. */
  set(pos: Vec3, quat?: Quaternion): void {
    const { object, offset } = this;
    if (quat) object.quaternion.copy(quat).multiply(this.back);
    object.position.copy(offset).applyQuaternion(object.quaternion).negate();
    object.position.x += pos.x;
    object.position.y += pos.y;
    object.position.z += pos.z;
  }
  sync(): void {}
}

/** Where the tip can go at all. For a planar arm the exact area with its hole, for others the outer skin. */
class Reach extends Part {
  constructor(arm: Arm, viz: Viz, sim: Sim) {
    super(viz.add(new Group()));
    const { kinematics: { ask }, joints } = arm, j = 3 * joints[0].id;
    arm.kinematics.at(arm.goal);
    const center = new Vector3().fromArray(ask.xanchor, j), axis = new Vector3().fromArray(ask.xaxis, j);
    if (arm.chain.dims === 2) this.area(arm, sim, center, axis);
    else this.skin(arm, center);
  }
  sync(): void {}

  /** The first joint only turns the picture, so it is enough to try all values of the others. */
  private area(arm: Arm, sim: Sim, center: Vector3, axis: Vector3): void {
    const BINS = 180, { joints, n } = arm, first = joints[0], tip = new Vector3();
    if (sim.model.jnt_type[first.id] !== 3) throw new Error('The reachable area of a planar arm needs a hinge as its first joint');
    const near = new Float64Array(BINS).fill(Infinity), far = new Float64Array(BINS), q = new Float64Array(n);
    const u = new Vector3(1, 0, 0).addScaledVector(axis, -axis.x);
    if (u.lengthSq() < 1e-6) u.set(0, 1, 0);
    u.normalize();
    const w = new Vector3().crossVectors(axis, u);
    const tries = n === 2 ? 240 : 64, total = tries ** (n - 1);
    for (let s = 0; s < total; s++) {
      for (let i = 1, rest = s; i < n; i++, rest = Math.floor(rest / tries)) {
        q[i] = joints[i].min + ((joints[i].max - joints[i].min) * (rest % tries)) / (tries - 1);
      }
      q[0] = 0;
      arm.handAt(q, tip).sub(center);
      const r = Math.hypot(tip.dot(u), tip.dot(w)), angle = (Math.atan2(tip.dot(w), tip.dot(u)) * BINS) / (2 * Math.PI);
      const lo = Math.ceil(angle + (first.min * BINS) / (2 * Math.PI)), hi = Math.floor(angle + (first.max * BINS) / (2 * Math.PI));
      for (let b = lo; b <= Math.min(hi, lo + BINS - 1); b++) {
        const bin = ((b % BINS) + BINS) % BINS;
        near[bin] = Math.min(near[bin], r);
        far[bin] = Math.max(far[bin], r);
      }
    }
    const point = (r: number, b: number) => {
      const a = (2 * Math.PI * b) / BINS;
      return new Vector3().copy(center).addScaledVector(u, r * Math.cos(a)).addScaledVector(w, r * Math.sin(a));
    };
    const position: number[] = [], index: number[] = [];
    for (let b = 0; b < BINS; b++) {
      const some = far[b] > 0;
      position.push(...point(some ? near[b] : 0, b).toArray(), ...point(far[b], b).toArray());
      const next = (b + 1) % BINS;
      if (some && far[next] > 0) index.push(2 * b, 2 * b + 1, 2 * next + 1, 2 * b, 2 * next + 1, 2 * next);
    }
    const shape = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(position, 3)).setIndex(index);
    this.object.add(new Mesh(shape, flat(QUANTITY.signal, 0.1)));
    for (const edge of [near, far]) {
      if (edge.every((r) => r > 0.01 && r < Infinity)) this.edge(Array.from(edge, point), true);
    }
  }

  /** Pulls the hand outwards in every direction with the arm's own inverse kinematics, and sees how far it comes. */
  private skin(arm: Arm, center: Vector3): void {
    const { ik } = arm, q = arm.goal.slice(), tip = new Vector3(), pull = new Vector3(), profile: Vector2[] = [];
    // Start from the second joint: the first one only turns the arm about the vertical.
    center.z = arm.kinematics.ask.xanchor[3 * arm.joints[1].id + 2];
    const length = arm.handAt(new Float64Array(arm.n), tip).distanceTo(center), goal = { pos: pull };
    for (let deg = 88; deg >= -88; deg -= 4) {
      const a = (deg * Math.PI) / 180;
      pull.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(length * 1.1).add(center);
      for (let i = 0; i < 80; i++) if (ik.step(q, goal, 0.3, false) < 1e-4) break;
      arm.handAt(q, tip);
      if (tip.z < 0) break;
      profile.push(new Vector2(Math.hypot(tip.x - center.x, tip.y - center.y), tip.z));
    }
    const skin = new Mesh(new LatheGeometry(profile, 64).rotateX(Math.PI / 2), flat(QUANTITY.signal, 0.07));
    // LatheGeometry turns about y: after rotateX its height is z.
    skin.position.set(center.x, center.y, 0);
    this.object.add(skin);
    const right = profile.map((p) => new Vector3(center.x + p.x, center.y, p.y));
    const left = profile.map((p) => new Vector3(center.x - p.x, center.y, p.y)).reverse();
    this.edge([...left, ...right], false);
    const foot = profile[profile.length - 1], ring = Array.from({ length: 72 }, (_, i) => {
      const a = (i * Math.PI) / 36;
      return new Vector3(center.x + foot.x * Math.cos(a), center.y + foot.x * Math.sin(a), Math.max(0.004, foot.y));
    });
    this.edge(ring, true);
  }

  private edge(points: Vector3[], closed: boolean): void {
    const tube = new TubeGeometry(new CatmullRomCurve3(points, closed), points.length * 2, 0.0025, 6, closed);
    this.object.add(new Mesh(tube, flat(QUANTITY.signal, 0.5)));
  }
}

/** Creates overlays in `start`. All of them follow the arm when you call `arm.frame()`. */
export class Overlays {
  private readonly arm: Arm;
  private readonly viz: Viz;
  private readonly sim: Sim;
  private readonly parts: Part[] = [];
  constructor(arm: Arm, viz: Viz, sim: Sim) {
    this.arm = arm;
    this.viz = viz;
    this.sim = sim;
  }
  /** Joint axes with the positive turning direction. `size` in metres. On a phone, the numbers of 6 or 7 joints hide the arm. */
  axes(size = 0.09, numbers = true): Axes { return this.add(new Axes(this.arm, this.viz, this.sim, size, numbers)); }
  /** Coordinate frames of the links and the tip. */
  frames(size = 0.09): Frames { return this.add(new Frames(this.arm, this.viz, this.sim, size)); }
  /** One arrow per joint at the tip. `scale`: metres drawn per m/s. */
  jacobian(scale = 0.5): JacobianArrows { return this.add(new JacobianArrows(this.arm, this.viz, scale)); }
  /** Manipulability ellipse; `.axes` has its half lengths. `arm.dexterity()` is the matching number. */
  ellipse(scale = 0.4): Ellipse { return this.add(new Ellipse(this.arm, this.viz, scale)); }
  /** Where the tip can go. Stays where the arm's base is now. Takes a few milliseconds to make. */
  reach(): Reach { return this.add(new Reach(this.arm, this.viz, this.sim)); }
  /** The whole arm in green where it is heading, or at the joint values you give to `.pose(q)`. */
  ghost(): Ghost { return this.add(new Ghost(this.arm, this.viz, this.sim)); }
  /** The tool in green at a pose you give to `.set(pos, quat)`. */
  handGhost(): HandGhost { return this.add(new HandGhost(this.arm, this.viz, this.sim)); }

  /** Called by `arm.frame()`. */
  update(): void {
    for (let i = 0; i < this.parts.length; i++) if (this.parts[i].visible) this.parts[i].sync();
  }
  private add<T extends Part>(part: T): T {
    this.parts.push(part);
    return part;
  }
}
export type { Ellipse, Ghost, HandGhost };
