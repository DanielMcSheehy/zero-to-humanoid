import { Vector3 } from 'three';
import type { Sim } from '@kit';
import { HUMANOID, PLANAR } from './models.ts';
import { SwingPath } from './path.ts';
import { LeggedRobot, clamp, slew } from './robot.ts';
import type { Foot, Motor } from './robot.ts';

const LEFT = 0, RIGHT = 1;
const rad = Math.PI / 180;

/** Numbers of one biped's gait: metres, seconds. */
interface GaitSpec {
  /** Time of one step, and the shortest one when the robot has to catch itself. */
  step: number;
  quick: number;
  /** Both feet on the floor at the start of each step. */
  double: number;
  lift: number;
  /** Between the middles of the feet, side to side. */
  width: number;
  /** Farthest step from the standing foot. */
  reach: number;
  /** Half sizes of the sole that the gait uses. */
  sole: readonly [x: number, y: number];
  /** The standing robot steps when its capture point is farther than this from the middle of its feet. */
  edge: number;
  maxSpeed: number;
}

const HUMANOID_GAIT: GaitSpec = { step: 0.44, quick: 0.2, double: 0.05, lift: 0.07, width: 0.18, reach: 0.5, sole: [0.05, 0.033], edge: 0.08, maxSpeed: 1 };
const PLANAR_GAIT: GaitSpec = { step: 0.4, quick: 0.26, double: 0.04, lift: 0.06, width: 0, reach: 0.42, sole: [0.06, 0], edge: 0.06, maxSpeed: 0.8 };

export interface BipedOptions {
  /** Same as in the MJCF. */
  prefix?: string;
}

/**
 * Two legs. Walking is a controlled fall: the capture point (centre of mass + speed / ω) runs away from the
 * standing foot, and the next foot lands so that it stays the right distance ahead of it.
 */
abstract class Biped extends LeggedRobot {
  /** Off: the robot only uses its ankles and falls when that is not enough. */
  canStep = true;
  /** Added to every planned foothold, metres in the robot's own frame. For showing what a wrong step does. */
  readonly footholdError = { forward: 0, side: 0 };
  /** Moves the standing robot's weight, metres in its own frame. */
  readonly lean = { forward: 0, side: 0 };
  /** 0 to 1 through the present step; 0 while standing. */
  phase = 0;
  /** Steps taken since the reset. */
  steps = 0;

  private readonly knees: readonly Motor[];
  private readonly gait: GaitSpec;
  private readonly flat: boolean;
  private stance = RIGHT;
  private t = 0;
  private T = 0;
  private vx = 0;
  private vy = 0;
  private turn = 0;
  /** Longest useful leg, ankle to hip, and its length in the start pose. */
  private readonly leg: number;
  private readonly hip: number;
  /** Speed added to the command so that the real speed fits, and where the last step began. */
  private trimX = 0;
  private trimY = 0;
  private readonly from = new Vector3();
  /** Farthest that a foot on the floor is, or will be at the end of this step, from the point below the body. */
  private spread = 0;
  private drop = 0;
  private readonly path = new SwingPath();

  protected constructor(sim: Sim, prefix: string, flat: boolean) {
    const names = flat ? ['hip_pitch', 'knee', 'ankle_pitch'] : ['hip_yaw', 'hip_roll', 'hip_pitch', 'knee', 'ankle_pitch', 'ankle_roll'];
    const [x, y] = flat ? [0.075, 0.03] : [0.095, 0.038];
    const { thigh, shank, crouch, face } = flat ? PLANAR : HUMANOID, bend = crouch * rad;
    const pose = { left_hip_pitch: -bend, right_hip_pitch: -bend, left_knee: 2 * bend, right_knee: 2 * bend, left_ankle_pitch: -bend, right_ankle_pitch: -bend };
    super(sim, {
      root: `${prefix}${flat ? 'torso' : 'pelvis'}`,
      base: flat ? 'plane' : 'free',
      tip: 2,
      spin: 8,
      waist: flat ? undefined : `${prefix}waist`,
      legs: ['left', 'right'].map((side) => ({
        joints: names.map((n) => `${prefix}${side}_${n}`),
        knee: names.indexOf('knee'),
        bend: 1,
        site: `${prefix}${side}_sole`,
        points: flat ? [x, 0, -x, 0] : [x, y, x, -y, -x, y, -x, -y],
      })),
    }, prefix, { pose, face });
    this.flat = flat;
    this.leg = 0.975 * (thigh + shank);
    this.hip = (thigh + shank) * Math.cos(bend);
    this.gait = flat ? PLANAR_GAIT : HUMANOID_GAIT;
    this.knees = [this.motor('left_knee'), this.motor('right_knee')];
    this.settle();
  }

  protected override settle(): void {
    this.mode = 'stand';
    this.phase = this.steps = this.vx = this.vy = this.turn = this.drop = this.spread = this.trimX = this.trimY = 0;
    this.stance = RIGHT;
    for (const f of this.feet) {
      f.swing = false;
      f.target.copy(f.pos);
    }
  }

  protected override plan(dt: number): void {
    const { dyn, command, gait, com, comVel } = this;
    const speed = Math.max(-0.5 * gait.maxSpeed, Math.min(gait.maxSpeed, command.forward));
    this.vx = slew(this.vx, speed, 0.6 * dt);
    this.vy = this.flat ? 0 : slew(this.vy, clamp(command.side, 0.25), 0.5 * dt);
    this.turn = this.flat ? 0 : slew(this.turn, clamp(command.turn, 0.8), 1.5 * dt);
    const asked = command.forward !== 0 || command.side !== 0 || command.turn !== 0;

    if (this.mode === 'walk') this.walk(dt, asked);
    else this.stand(asked);

    // Long steps need bent knees: a straight leg cannot steer the body.
    const { leg, hip } = this, spread = this.mode === 'walk' ? Math.min(0.3, this.spread) : 0;
    const drop = Math.max(0, hip - Math.sqrt(leg * leg - spread * spread));
    this.drop = slew(this.drop, drop, (drop > this.drop ? 0.6 : 0.05) * dt); // down in time, up without hurry
    dyn.comAcc[2] = 200 * (this.floor + this.comHeight - this.drop - com.z) - 28 * comVel.z;
    this.holdTrunk(this.mode === 'walk' ? this.turn : 0, 150, 24);
    this.moveArms();
  }

  protected abstract moveArms(): void;

  /** Left foot minus right foot, in the direction of travel. */
  protected get stride(): number {
    const l = this.feet[LEFT], r = this.feet[RIGHT];
    return (l.pos.x - r.pos.x) * Math.cos(this.heading) + (l.pos.y - r.pos.y) * Math.sin(this.heading);
  }

  private stand(asked: boolean): void {
    const { feet, seenCapture: capture, seenCom: com, lean, omega, gait, dyn } = this;
    const c = Math.cos(this.heading), s = Math.sin(this.heading), l = feet[LEFT].pos, r = feet[RIGHT].pos;
    for (let i = 0; i < 2; i++) {
      this.keep(feet[i]);
      feet[i].leg.maxLoad = 2000;
    }
    // Along the robot's axes: how far has the capture point run from the middle of the feet?
    const mx = (l.x + r.x) / 2, my = (l.y + r.y) / 2, dx = capture.x - mx, dy = capture.y - my;
    const ahead = dx * c + dy * s, aside = -dx * s + dy * c;
    const half = Math.abs(-(l.x - r.x) * s + (l.y - r.y) * c) / 2;
    if (this.canStep && (Math.abs(ahead) > gait.edge || (!this.flat && Math.abs(aside) > half + 0.02))) {
      // Catch the fall: step out on the side it falls to.
      this.begin(this.flat ? ((l.x - r.x) * ahead > 0 ? LEFT : RIGHT) : aside > 0 ? RIGHT : LEFT, gait.quick);
      return;
    }
    // The centre of pressure goes past the capture point and pushes it back.
    const px = lean.forward + 2 * (ahead - lean.forward);
    let py = lean.side + 2 * (aside - lean.side);
    if (asked && this.canStep) {
      // First put the weight on the standing foot, by pressing with the other one.
      const side = this.stance === LEFT ? 1 : -1;
      if (this.flat || side * aside >= half - this.sway(gait.step) - 0.004) {
        this.begin(this.stance, gait.step);
        return;
      }
      py = -side * 0.8 * half;
    }
    dyn.comAcc[0] = omega * omega * (com.x - (mx + px * c - py * s));
    dyn.comAcc[1] = omega * omega * (com.y - (my + px * s + py * c));
  }

  /** How far a leg leans when its foot is here, seen from below the body: the hips are `width / 2` to the side. */
  private reachOf(x: number, y: number): number {
    return Math.hypot(x, Math.max(0, Math.abs(y) - this.gait.width / 2));
  }

  /** Both feet side by side and the capture point well between them: the robot can stop here. */
  private steady(): boolean {
    const { seenCapture: capture, gait, feet } = this, l = feet[LEFT], r = feet[RIGHT];
    const c = Math.cos(this.heading), s = Math.sin(this.heading), dx = capture.x - (l.pos.x + r.pos.x) / 2, dy = capture.y - (l.pos.y + r.pos.y) / 2;
    const half = Math.abs(-(l.pos.x - r.pos.x) * s + (l.pos.y - r.pos.y) * c) / 2;
    return Math.abs(dx * c + dy * s) < 0.6 * gait.edge && Math.abs(this.stride) < 0.06 && (this.flat || (half < gait.width / 2 + 0.03 && Math.abs(-dx * s + dy * c) < half - 0.01));
  }

  private yawOf(foot: Foot): number {
    const { site_xmat } = this.sim.data, m = 9 * foot.leg.site;
    return Math.atan2(site_xmat[m + 3], site_xmat[m]);
  }

  /** Distance of the capture point from the new standing foot that makes left and right steps repeat. */
  private sway(T: number): number {
    return this.gait.width / (1 + Math.exp(this.omega * T));
  }

  private begin(stance: number, T: number): void {
    this.mode = 'walk';
    this.stance = stance;
    this.t = 0;
    this.T = T;
    const f = this.feet[1 - stance];
    const off = this.yawOf(f) - this.heading;
    this.path.begin(f.pos.x, f.pos.y, f.pos.z, this.heading + Math.atan2(Math.sin(off), Math.cos(off))); // the heading counts full turns
    this.from.copy(this.seenCom);
    this.steps++;
  }

  private walk(dt: number, asked: boolean): void {
    const { feet, gait, omega, seenCom: com, seenCapture: capture, dyn } = this;
    this.heading += this.turn * dt;
    let stand = feet[this.stance], swing = feet[1 - this.stance];
    this.t += dt;
    if (swing.touching && this.t > Math.max(gait.double + 0.06, 0.6 * this.T)) {
      // Touchdown: this foot carries now.
      if (!asked && Math.abs(this.vx) < 0.02 && this.steady()) {
        this.mode = 'stand';
        this.phase = 0;
        this.stance = 1 - this.stance;
        swing.swing = false;
        this.stand(false);
        return;
      }
      // What the simple model gets wrong shows as a speed error: lean the next steps against it.
      const mid = this.heading - (this.turn * this.t) / 2, ch = Math.cos(mid), sh = Math.sin(mid), gx = (com.x - this.from.x) / this.t, gy = (com.y - this.from.y) / this.t;
      const offX = this.vx - gx * ch - gy * sh, offY = this.vy + gx * sh - gy * ch;
      const undisturbed = Math.abs(offX) < 0.25 && Math.abs(offY) < 0.25;
      this.trimX = undisturbed ? clamp(this.trimX + 0.3 * offX, 0.15) : 0;
      this.trimY = undisturbed && !this.flat ? clamp(this.trimY + 0.15 * offY, 0.08) : 0;
      this.begin(1 - this.stance, gait.step);
      stand = feet[this.stance];
      swing = feet[1 - this.stance];
    }
    this.floor += (stand.pos.z - this.floor) * Math.min(1, 10 * dt);

    const c = Math.cos(this.heading), s = Math.sin(this.heading), side = this.stance === RIGHT ? 1 : -1;
    let left = Math.max(this.T - this.t, 0.02);
    // Where the capture point should be when the foot lands, seen from the new foot.
    const grow = Math.exp(omega * gait.step);
    const vx = this.vx + this.trimX, vy = this.vy + this.trimY;
    // Sideways every second step is a short one: spread the feet, so that they never meet.
    const width = this.flat ? 0 : Math.max(gait.width, NEAR + Math.abs(vy) * gait.step);
    const stepX = vx * gait.step, stepY = vy * gait.step, offX = stepX / (grow - 1), offY = stepY / (grow - 1) - (side * width) / (1 + grow);
    // In a turn the next step points another way than this one.
    const later = this.turn * (left + gait.step / 2), cl = Math.cos(later), sl = Math.sin(later);
    const bx = offX * cl - offY * sl, by = offX * sl + offY * cl;
    // Capture point seen from the standing foot, along the robot's axes.
    const dx = capture.x - stand.pos.x, dy = capture.y - stand.pos.y;
    const x = dx * c + dy * s, y = -dx * s + dy * c;
    // 1. The sole: choose the centre of pressure that brings it to the usual step.
    const land = this.turn * left, cn = Math.cos(land), sn = Math.sin(land);
    const nx = stepX * cn - (side * width + stepY) * sn, ny = stepX * sn + (side * width + stepY) * cn;
    const e = Math.exp(omega * Math.max(left, 0.12));
    const px = clamp((nx + bx - x * e) / (1 - e), gait.sole[0]), py = clamp((ny + by - y * e) / (1 - e), gait.sole[1]);
    // 2. The next foothold: what the sole cannot correct, the step does.
    let end = Math.exp(omega * left);
    let fx = px + (x - px) * end - bx, fy = py + (y - py) * end - by;
    // 3. The time: when that is out of reach, land sooner.
    if (this.t > gait.double) {
      const aim = this.landingTime(side * fy, x - px, side * (y - py), bx - px, side * (by - py), left, Math.min(gait.reach, Math.abs(nx) + 0.12), Math.hypot(swing.target.x - swing.pos.x, swing.target.y - swing.pos.y));
      if (aim !== left) {
        this.T = this.t + aim;
        left = aim;
        end = Math.exp(omega * aim);
        fx = px + (x - px) * end - bx;
        fy = py + (y - py) * end - by;
      }
    }
    const cosh = (end + 1 / end) / 2, sinh = (end - 1 / end) / 2;
    const cx = (com.x - stand.pos.x) * c + (com.y - stand.pos.y) * s, cy = -(com.x - stand.pos.x) * s + (com.y - stand.pos.y) * c;
    const ex = px + (cx - px) * cosh + (x - cx) * sinh, ey = py + (cy - py) * cosh + (y - cy) * sinh; // the body when the foot lands
    this.spread = Math.max(this.reachOf(cx, cy), this.reachOf(ex, ey), this.reachOf(clamp(fx, gait.reach) - ex, fy - ey));
    // The leg left behind gets longer until it lifts, a tenth of a second from now.
    if (swing.pos.z - this.floor < 0.02) this.spread = Math.max(this.spread, this.reachOf(swing.pos.x - com.x - 0.1 * this.comVel.x, swing.pos.y - com.y - 0.1 * this.comVel.y));
    fx = clamp(fx, gait.reach) + this.footholdError.forward;
    if (!this.flat) fy = side * Math.min(FAR + 0.04, Math.max(NEAR - 0.02, side * fy)) + this.footholdError.side;
    else fy = 0;
    swing.target.set(stand.pos.x + fx * c - fy * s, this.flat ? swing.pos.y : stand.pos.y + fx * s + fy * c, this.floor);

    // Body: the inverted pendulum pushed by that centre of pressure.
    const wx = stand.pos.x + px * c - py * s, wy = stand.pos.y + px * s + py * c;
    dyn.comAcc[0] = omega * omega * (com.x - wx);
    dyn.comAcc[1] = omega * omega * (com.y - wy);

    this.phase = Math.min(1, this.t / this.T);
    this.moveLegs(stand, swing, left, dt);
  }

  /** One leg stands. The other lets go of the floor, lifts, and lands on its target in `left` seconds. */
  private moveLegs(stand: Foot, swing: Foot, left: number, dt: number): void {
    const { gait, path } = this;
    this.keep(stand);
    stand.leg.maxLoad = 2000;
    const { leg } = swing, knee = this.knees[1 - this.stance];
    if (this.t < gait.double && knee.pos < 0.15) this.t = gait.double; // the leg behind is almost straight: lift it now
    const both = this.t < gait.double;
    swing.swing = !both;
    if (both) {
      this.keep(swing);
      swing.leg.maxLoad = 400 * (1 - this.t / gait.double);
      return;
    }
    swing.leg.maxLoad = 0;
    const apex = gait.double + 0.45 * (this.T - gait.double);
    path.toward(0, swing.target.x, left, dt);
    path.toward(1, swing.target.y, left, dt);
    if (this.t < apex) path.toward(2, this.floor + gait.lift, apex - this.t + 0.03, dt);
    else if (this.t < this.T) path.toward(2, this.floor, left, dt, -0.15);
    else path.sink(0.25, dt);
    path.toward(3, this.heading + this.turn * (left + gait.step / 2), left, dt);
    path.steer(leg);
    this.upright(this.sim.data.site_xmat, 9 * leg.site, path.yaw, leg.spin, path.yawRate, 700, 50, leg.turn);
  }

  /**
   * Seconds until the swing foot should land. The capture point runs away from the sole's centre of pressure
   * as e^(ω t): when the foothold it asks for is out of reach, another moment may put it in reach.
   * `ax`, `ay`: distance now; `ox`, `oy`: what to add for the foothold. Sideways, + is the swing side.
   * `patient`: longest step ahead that is worth waiting for. `far`: how far the foot still has to go.
   */
  private landingTime(fy: number, ax: number, ay: number, ox: number, oy: number, left: number, patient: number, far: number): number {
    const { gait, t } = this, soonest = Math.max(gait.quick - t, 0.06, far / FASTEST);
    let aim = Math.min(left, this.when(Math.sign(ax) * gait.reach + ox, ax));
    if (!this.flat) {
      if (fy > FAR) aim = Math.min(aim, this.when(FAR + oy, ay));
      else if (fy < NEAR) {
        // Falling over the standing foot: touch down at once and catch it with the next step.
        // Only slow to come back: wait for it.
        aim = ay <= 0 ? 0 : Math.min(this.when(NEAR + oy, ay), this.when(Math.sign(ax) * patient + ox, ax), 1.4 * gait.step - t);
      }
    }
    return aim === left ? left : Math.max(aim, Math.min(soonest, left));
  }

  /** Seconds until the capture point, now at `now` from the centre of pressure, is at `distance`. */
  private when(distance: number, now: number): number {
    return Math.log(Math.max(1, distance / now)) / this.omega;
  }

  /** A standing foot stays where it is, flat on the floor. */
  private keep(foot: Foot): void {
    const { leg } = foot;
    foot.swing = false;
    foot.target.copy(foot.pos);
    for (let k = 0; k < 3; k++) leg.acc[k] = -40 * leg.vel[k];
    for (let k = 0; k < 3; k++) leg.turn[k] = -40 * leg.spin[k];
  }
}

/** Nearest and farthest foothold beside the standing foot, metres. */
const NEAR = 0.13, FAR = 0.42;
/** Mean speed of a foot in a hurry, m/s. */
const FASTEST = 2;

/** The full humanoid. Put `humanoid()` into the MJCF, make one of these in `start`, call `step()` in `step`. */
export class Humanoid extends Biped {
  /** Arms swing against the legs while walking. */
  swingArms = true;
  private readonly leftShoulder: Motor;
  private readonly rightShoulder: Motor;
  private readonly others: readonly Motor[];

  constructor(sim: Sim, { prefix = '' }: BipedOptions = {}) {
    super(sim, prefix, false);
    const relaxed: Record<string, number> = { shoulder_pitch: 0.1, shoulder_roll: 0.14, shoulder_yaw: 0, elbow: -0.45 };
    for (const side of ['left', 'right']) for (const [joint, angle] of Object.entries(relaxed)) this.motor(`${side}_${joint}`).target = angle;
    this.leftShoulder = this.motor('left_shoulder_pitch');
    this.rightShoulder = this.motor('right_shoulder_pitch');
    const legs = new Set(this.dyn.legs.flatMap((l) => l.dofs));
    this.others = this.motors.filter((m) => !legs.has(m.dof) && m !== this.leftShoulder && m !== this.rightShoulder);
  }

  protected override moveArms(): void {
    for (let i = 0; i < this.others.length; i++) this.hold(this.others[i]);
    const swing = this.swingArms && this.mode === 'walk' ? 1.1 * this.stride : 0;
    this.hold(this.leftShoulder, swing);
    this.hold(this.rightShoulder, -swing);
  }

  /** Moves arms, waist and neck to these angles, radians: `pose({ left_shoulder_pitch: -1.5, left_elbow: -0.3 })`. */
  pose(angles: Readonly<Record<string, number>>): void {
    for (const [name, angle] of Object.entries(angles)) this.motor(name).target = angle;
  }
}

/** Two legs held in one plane: the simplest machine that walks. */
export class PlanarBiped extends Biped {
  constructor(sim: Sim, { prefix = '' }: BipedOptions = {}) {
    super(sim, prefix, true);
  }
  protected override moveArms(): void {}
}
