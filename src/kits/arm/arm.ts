import { Quaternion, Vector3 } from 'three';
import type { ActuatorRef, BodyRef, JointRef, Sim, SiteRef, Vec3 } from '../../core/sim.ts';
import type { Viz } from '../../viz/viz.ts';
import { IkSolver } from './ik.ts';
import type { HandGoal, IkAnswer } from './ik.ts';
import { Kinematics } from './kinematics.ts';
import { ellipsoid, toNullSpace, turnBetween } from './math.ts';
import type { ArmModel, Chain } from './models.ts';
import { Overlays } from './overlays.ts';

type Mode = 'joints' | 'hand' | 'spring' | 'torque';
const NGAIN = 10, NBIAS = 10; // mjNGAIN, mjNBIAS: numbers per actuator
const FOLLOW = 0.1; // s: how far the hand's goal trails a moving target
const SPRING_LEVER = 0.15; // m: turns N/m into Nm/rad for holding the hand's orientation
const GRAVITY = 9.81;

/**
 * An arm that takes orders. Give one order whenever you like, also in every step: `toJoints`, `toHand`, `toSpring`,
 * `float` or `toTorques`. Then call `step()` once per physics step, and `frame()` once per frame if you use `show`.
 */
export class Arm {
  readonly n: number;
  readonly joints: readonly JointRef[];
  /** One per joint, same order. `motors[i].force` is the torque it really delivers. */
  readonly motors: readonly ActuatorRef[];
  /** The working point of the tool: `tip.pos`, `tip.quat`, `tip.vel`. */
  readonly tip: SiteRef;
  readonly elbow: SiteRef | undefined;
  /** Overlays that teach: axes, frames, reach, Jacobian arrows, ellipse, ghosts. */
  readonly show: Overlays;

  /** Limits for `toJoints` and `toHand`: rad/s and rad/s² (m/s for slides). */
  speed = 2.5;
  accel = 12;
  /** Fastest hand in `toHand` and `toSpring`, m/s, and its fastest turn, rad/s. */
  handSpeed = 0.8;
  handTurn = 3;
  /** Share of gravity that the motors cancel by themselves. 0 lets the arm sag, 1.2 lets it rise. */
  gravity = 1;
  /** Kilograms at the tip that the arm knows about, on top of its own weight. */
  payload = 0;
  /**
   * `toHand` follows step by step, so it can get stuck at a joint limit although another pose would reach the target.
   * It then swings over to that pose after a moment. Set to false when such a swing would knock things over.
   */
  detours = true;
  /** For `toSpring`: N/m and N s/m. Tested up to 3000 and 250 in free space. */
  stiffness = 300;
  damping = 40;

  /** The joint values it is heading for. */
  readonly goal: Float64Array;
  /** After `toHand`: metres and radians by which the arm cannot reach what you asked for. */
  miss = 0;
  turnMiss = 0;

  readonly chain: Chain;
  readonly kinematics: Kinematics;
  readonly ik: IkSolver;
  private readonly sim: Sim;
  private readonly home: Float64Array;
  private readonly dof: Int32Array;
  private readonly kp: Float64Array;
  private readonly kv: Float64Array;
  private mode: Mode | undefined;
  private servo = true;

  private readonly ref: Float64Array; // the moving joint command and its speed
  private readonly rate: Float64Array;
  private readonly torque: Float64Array;
  private readonly spare: Float64Array;
  private readonly now: Float64Array; // joint speeds
  private readonly J: Float64Array;
  /** Where the hand is asked to be, and the smooth goal on its way there. */
  private readonly target = new Vector3();
  private readonly targetQuat = new Quaternion();
  private readonly elbowAt = new Vector3();
  private readonly at = new Vector3();
  private readonly atVel = new Vector3();
  private readonly atQuat = new Quaternion();
  private readonly order: { pos: Vector3; quat: Quaternion | undefined; elbow: Vector3 | undefined };
  private stuckFor = 0;
  private detour = false;
  /** The target of the last search for a detour, so that one target is searched once. */
  private readonly searched = new Vector3(Infinity, 0, 0);
  private readonly searchedQuat = new Quaternion();
  private readonly tmp = new Vector3();
  private readonly turn = new Vector3();
  private readonly spareQuat = new Quaternion();
  private readonly query: { pos: Vec3; quat: Quaternion | undefined; elbow: Vec3 | undefined } = { pos: this.tmp, quat: undefined, elbow: undefined };

  constructor(sim: Sim, viz: Viz, chain: Chain) {
    this.sim = sim;
    this.chain = chain;
    const kin = this.kinematics = new Kinematics(sim, viz, chain), n = this.n = kin.n;
    this.joints = kin.joints;
    this.motors = chain.joints.map((name) => sim.actuator(name));
    this.tip = sim.site(chain.tip);
    this.elbow = chain.elbow === undefined ? undefined : sim.site(chain.elbow);
    this.dof = Int32Array.from(this.joints, (j) => sim.model.jnt_dofadr[j.id]);
    this.kp = Float64Array.from(this.motors, (m) => sim.model.actuator_gainprm[NGAIN * m.id]);
    this.kv = Float64Array.from(this.motors, (m) => -sim.model.actuator_biasprm[NBIAS * m.id + 2]);
    this.motors.forEach((m, i) => {
      if (!(sim.model.actuator_biasprm[NBIAS * m.id + 1] === -this.kp[i])) throw new Error(`Actuator "${m.name}" must be a <position> with kp and kv`);
    });
    this.home = Float64Array.from(this.joints, (j, i) => chain.home?.[i] ?? j.pos);
    this.goal = this.home.slice();
    this.ref = this.home.slice();
    this.rate = new Float64Array(n);
    this.torque = new Float64Array(n);
    this.spare = new Float64Array(n);
    this.now = new Float64Array(n);
    this.J = new Float64Array(6 * n);
    this.order = { pos: this.at, quat: undefined, elbow: undefined };
    this.ik = new IkSolver(kin, chain, this.home);
    this.place(this.home);
    this.show = new Overlays(this, viz, sim);
  }

  // ---- Orders

  /** Teleports the arm, at rest. For setting a scene up. */
  place(q: ArrayLike<number>): void {
    for (let i = 0; i < this.n; i++) {
      this.joints[i].pos = this.goal[i] = q[i];
      this.joints[i].vel = 0;
    }
    this.sim.forward();
    this.mode = undefined;
    this.toJoints(this.goal);
  }

  /** Moves every joint to its value, within `speed` and `accel` and the joint limits. */
  toJoints(q: ArrayLike<number>): void {
    this.enter('joints');
    const { min, max } = this.kinematics;
    for (let i = 0; i < this.n; i++) this.goal[i] = Math.min(max[i], Math.max(min[i], q[i]));
  }

  /**
   * Brings the tip to a point, and to an orientation if you give one; the joints follow by inverse kinematics.
   * `elbow` pulls the elbow of a 7-axis arm towards a point without moving the hand. Read `miss` for what is out of reach.
   */
  toHand(pos: Vec3, quat?: Quaternion, elbow?: Vec3): void {
    this.enter('hand');
    this.aimAt(pos, quat);
    this.order.elbow = elbow && this.elbowAt.set(elbow.x, elbow.y, elbow.z);
  }

  /** Holds the tip with a spring of `stiffness` and `damping`, so it can be pushed away. */
  toSpring(pos: Vec3, quat?: Quaternion): void {
    this.enter('spring');
    this.aimAt(pos, quat);
    // An arm with a free wrist would flop over: hold the orientation it had.
    if (!quat && this.n >= 6) this.order.quat = this.atQuat;
  }

  /** Motors only cancel gravity: the arm floats, and moves where it is pushed. */
  float(): void {
    this.enter('torque');
    this.torque.fill(0);
  }

  /** Your own controller: torques per joint, added to the gravity share. */
  toTorques(torques: ArrayLike<number>): void {
    this.enter('torque');
    for (let i = 0; i < this.n; i++) this.torque[i] = torques[i];
  }

  // ---- Questions

  /** Forward kinematics: where the tip would be at joint values `q`. */
  handAt(q: ArrayLike<number>, pos: Vector3, quat?: Quaternion): Vector3 {
    this.kinematics.at(q);
    if (quat) this.kinematics.siteQuat(this.tip, quat);
    return this.kinematics.sitePos(this.tip, pos);
  }

  /** Inverse kinematics from the current pose, trying other start poses if it gets stuck. See `IkSolver.solve`. */
  solve(pos: Vec3, quat?: Quaternion, elbow?: Vec3, starts?: number): IkAnswer {
    this.query.pos = pos;
    this.query.quat = quat;
    this.query.elbow = elbow;
    return this.ik.solve(this.query satisfies HandGoal, this.read(this.spare), starts);
  }

  /** The Jacobian of the tip now, 6 rows (velocity, spin) by n joints, row by row. Refilled by every call. */
  jacobian(): Float64Array {
    this.kinematics.jacobian(this.sim.data, this.tip, this.J);
    return this.J;
  }

  /** How freely the tip can move now: the size of the manipulability ellipse, 0 at a singularity. */
  dexterity(): number {
    ellipsoid(this.jacobian(), this.n, this.tmp, this.spareQuat);
    return this.tmp.x * this.tmp.y * (this.chain.dims === 2 ? 1 : this.tmp.z);
  }

  /** Current joint values, written into `out`. */
  read(out: Float64Array): Float64Array {
    for (let i = 0; i < this.n; i++) out[i] = this.joints[i].pos;
    return out;
  }

  // ---- Every step

  step(): void {
    const { mode } = this;
    if (mode === 'joints') this.rampJoints();
    else if (mode === 'hand') this.followHand();
    else if (mode === 'spring') this.pullHand();
    this.drive();
  }

  /** Redraws the overlays made with `show`. */
  frame(): void { this.show.update(); }

  // ---- Inside

  private enter(mode: Mode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.miss = this.turnMiss = 0;
    // Start from where the arm really is, so that changing the mode never makes it jump.
    for (let i = 0; i < this.n; i++) {
      this.ref[i] = this.goal[i] = this.joints[i].pos;
      this.rate[i] = this.joints[i].vel;
    }
    this.at.copy(this.tip.pos);
    this.atVel.copy(this.tip.vel);
    this.atQuat.copy(this.tip.quat);
    this.order.elbow = undefined;
    this.detour = false;
    this.stuckFor = 0;
    this.searched.x = Infinity;
  }

  private aimAt(pos: Vec3, quat: Quaternion | undefined): void {
    this.target.set(pos.x, pos.y, pos.z);
    // An orientation that comes in later starts from the present one.
    if (quat && !this.order.quat) this.atQuat.copy(this.tip.quat);
    this.targetQuat.copy(quat ?? this.atQuat);
    this.order.quat = quat && this.atQuat;
  }

  /** Full speed, then brakes in time: the fastest move within `speed` and `accel`. Returns how far the last joint has to go. */
  private rampJoints(): number {
    let far = 0;
    const { ref, rate, goal, speed, accel, sim: { dt } } = this;
    for (let i = 0; i < this.n; i++) {
      const left = goal[i] - ref[i], brake = Math.sqrt(2 * accel * Math.abs(left)) * 0.95;
      const wish = Math.sign(left) * Math.min(speed, brake, Math.abs(left) / dt);
      rate[i] += Math.min(accel * dt, Math.max(-accel * dt, wish - rate[i]));
      ref[i] += rate[i] * dt;
      far = Math.max(far, Math.abs(left));
    }
    return far;
  }

  /** Moves the smooth goal towards the target like a well damped spring, never faster than `handSpeed`. */
  private glide(): void {
    const { at, atVel, target, tmp, turn, sim: { dt } } = this, w = 2 / FOLLOW;
    tmp.subVectors(target, at).multiplyScalar(w / 2).clampLength(0, this.handSpeed).sub(atVel);
    atVel.addScaledVector(tmp, 1 - Math.exp(-2 * w * dt));
    at.addScaledVector(atVel, dt);
    const angle = turnBetween(this.atQuat, this.targetQuat, turn).length();
    if (angle > 1e-9) this.atQuat.slerp(this.targetQuat, Math.min(1, (this.handTurn * dt) / angle, dt / FOLLOW));
  }

  private followHand(): void {
    const { goal, ref, rate, ik, order, speed, sim: { dt } } = this;
    if (this.detour) {
      if (this.rampJoints() > 1e-3 && !this.targetMoved()) return;
      this.detour = false;
      goal.set(ref);
      this.handAt(ref, this.at, this.atQuat);
      this.atVel.set(0, 0, 0);
    }
    this.glide();
    // Slowing down the whole step, not each joint by itself, keeps the hand on its way while the arm hurries behind.
    const budget = (speed * dt) / 2;
    ik.step(goal, order, budget);
    const move = ik.step(goal, order, budget);
    this.miss = ik.miss;
    this.turnMiss = ik.turnMiss;
    const stuck = move < 1e-4 && ik.cost() > 0.003 && this.at.distanceToSquared(this.target) < 1e-6;
    this.stuckFor = stuck ? this.stuckFor + dt : 0;
    if (this.detours && this.stuckFor > 0.2 && this.targetMoved()) this.findDetour();
    for (let i = 0; i < this.n; i++) {
      rate[i] = (goal[i] - ref[i]) / dt;
      ref[i] = goal[i];
    }
  }

  private targetMoved(): boolean {
    return this.searched.distanceToSquared(this.target) > 1e-4 || this.searchedQuat.angleTo(this.targetQuat) > 0.05;
  }

  private findDetour(): void {
    this.searched.copy(this.target);
    this.searchedQuat.copy(this.targetQuat);
    const now = this.ik.cost(), found = this.ik.solve(this.order, this.goal);
    if (this.ik.cost(found) > now - 0.005) return;
    this.goal.set(found.q);
    this.detour = true;
  }

  /** Impedance: hand force = stiffness x distance - damping x velocity, turned into torques by the transposed Jacobian. */
  private pullHand(): void {
    const { n, torque, spare, now, joints, home, kp, stiffness, damping, tmp, turn, at, tip, order } = this;
    this.glide();
    const J = this.jacobian(), lever = SPRING_LEVER * SPRING_LEVER;
    for (let i = 0; i < n; i++) now[i] = joints[i].vel;
    tmp.subVectors(at, tip.pos).multiplyScalar(stiffness);
    if (order.quat) turnBetween(tip.quat, order.quat, turn).multiplyScalar(stiffness * lever);
    else turn.set(0, 0, 0);
    for (let r = 0; r < 3; r++) {
      let vel = 0, spin = 0;
      for (let i = 0; i < n; i++) {
        vel += J[r * n + i] * now[i];
        spin += J[(r + 3) * n + i] * now[i];
      }
      tmp.setComponent(r, tmp.getComponent(r) - damping * vel);
      if (order.quat) turn.setComponent(r, turn.getComponent(r) - damping * lever * spin);
    }
    // What the hand does not feel: lean softly towards home.
    for (let i = 0; i < n; i++) spare[i] = 0.03 * kp[i] * (home[i] - joints[i].pos) - 0.01 * kp[i] * now[i];
    toNullSpace(J, order.quat ? 6 : 3, n, spare);
    for (let i = 0; i < n; i++) {
      torque[i] = spare[i] + J[i] * tmp.x + J[n + i] * tmp.y + J[2 * n + i] * tmp.z
        + J[3 * n + i] * turn.x + J[4 * n + i] * turn.y + J[5 * n + i] * turn.z;
    }
  }

  /** Sends the command to the actuators. MuJoCo applies their damping implicitly and cuts them off at their torque limit. */
  private drive(): void {
    const { n, motors, dof, kp, kv, ref, rate, torque, gravity, payload, sim } = this;
    const servo = this.mode === 'joints' || this.mode === 'hand', { qfrc_bias } = sim.data;
    if (servo !== this.servo) this.switchServo(servo);
    const J = payload === 0 ? undefined : this.jacobian();
    for (let i = 0; i < n; i++) {
      const lift = gravity * (qfrc_bias[dof[i]] + (J ? J[2 * n + i] * payload * GRAVITY : 0));
      motors[i].ctrl = servo ? ref[i] + (kv[i] * rate[i] + lift) / kp[i] : torque[i] + lift;
    }
  }

  /** The same actuators as angle servos (force = kp (ctrl - q) - kv q') or as plain torque motors (force = ctrl). */
  private switchServo(on: boolean): void {
    const { actuator_gainprm: gain, actuator_biasprm: bias } = this.sim.model;
    this.servo = on;
    this.motors.forEach(({ id }, i) => {
      gain[NGAIN * id] = on ? this.kp[i] : 1;
      bias[NBIAS * id + 1] = on ? -this.kp[i] : 0;
      bias[NBIAS * id + 2] = on ? -this.kv[i] : 0;
    });
  }
}

/** Takes control of an arm in the scene and puts it in its home pose. Call it in `start`; it frees itself on exit. */
export const openArm = ({ sim, viz }: { sim: Sim; viz: Viz }, chain: Chain | ArmModel): Arm => new Arm(sim, viz, chain);

/** Handles of a `parallelGripper`. */
export class Gripper {
  readonly width: number;
  private readonly sim: Sim;
  private readonly motor: ActuatorRef;
  private readonly left: JointRef;
  private readonly right: JointRef;
  private readonly leftFinger: BodyRef;
  private readonly rightFinger: BodyRef;

  constructor(sim: Sim, name = 'grip') {
    this.sim = sim;
    this.motor = sim.actuator(name);
    this.left = sim.joint(`${name}_left`);
    this.right = sim.joint(`${name}_right`);
    this.leftFinger = sim.body(`${name}_left`);
    this.rightFinger = sim.body(`${name}_right`);
    this.width = this.left.max + this.right.max;
  }
  /** Distance to open to, in metres. A command, like a motor's `ctrl`. */
  get target(): number { return this.motor.ctrl; }
  set target(metres: number) { this.motor.ctrl = Math.min(this.width, Math.max(0, metres)); }
  open(): void { this.target = this.width; }
  close(): void { this.target = 0; }
  /** Distance between the pads now. */
  get gap(): number { return this.left.pos + this.right.pos; }
  touches(body: BodyRef): boolean { return this.sim.touching(this.leftFinger, body) || this.sim.touching(this.rightFinger, body); }
  /** Both fingers press on this body. */
  holds(body: BodyRef): boolean { return this.sim.touching(this.leftFinger, body) && this.sim.touching(this.rightFinger, body); }
}
