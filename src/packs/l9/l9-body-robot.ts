import { Vector3 } from 'three';
import type { BodyRef, Vec3 } from '@kit';
import type { Foot, Motor } from '../../kits/legged/index.ts';
import { Humanoid } from '../../kits/legged/index.ts';
import { clamp, slew } from '../../kits/legged/robot.ts';

/** The humanoid of the kit, which can also crouch, lift one foot and miss the deadlines of its own controller. */
export class BodyRobot extends Humanoid {
  /** Metres that the body goes down. It gets there at `crouchSpeed`. */
  crouch = 0;
  crouchSpeed = 0.35;
  /** The foot that is told to leave the floor, and where its sole should go. Only while standing. */
  lifted: Foot | undefined;
  readonly liftTo = new Vector3();
  readonly liftVel = new Vector3();
  /** Seconds between two results of the balance program; the motors keep the old torque in between. 0: on time. */
  late = 0;
  /** Metres by which the real centre of mass is off from where the controller believes it: a load it does not know. */
  readonly unknown = { x: 0, y: 0 };
  private low = 0;
  private age = 0;
  private readonly old = new Float64Array(this.motors.length);

  /** How far down the body is by plan, metres. */
  get lowered(): number { return this.low; }

  /** Kilograms, with everything it carries. */
  get carried(): number { return this.dyn.mass; }

  protected override plan(dt: number): void {
    const { unknown, seenCom, seenCapture } = this, c = Math.cos(this.heading), s = Math.sin(this.heading);
    const dx = unknown.x * c - unknown.y * s, dy = unknown.x * s + unknown.y * c;
    seenCom.x -= dx;
    seenCom.y -= dy;
    seenCapture.x -= dx;
    seenCapture.y -= dy;
    super.plan(dt);
    this.low = slew(this.low, this.crouch, this.crouchSpeed * dt);
    this.dyn.comAcc[2] -= 200 * this.low;
    const f = this.lifted;
    if (!f || this.mode !== 'stand') return;
    const { leg } = f, { liftTo, liftVel } = this;
    f.swing = true;
    leg.maxLoad = 0;
    leg.acc[0] = 300 * (liftTo.x - f.pos.x) + 30 * (liftVel.x - leg.vel[0]);
    leg.acc[1] = 300 * (liftTo.y - f.pos.y) + 30 * (liftVel.y - leg.vel[1]);
    leg.acc[2] = 300 * (liftTo.z - f.pos.z) + 30 * (liftVel.z - leg.vel[2]);
    this.upright(this.sim.data.site_xmat as Float64Array, 9 * leg.site, this.heading, leg.spin, 0, 400, 40, leg.turn);
  }

  override step(): void {
    super.step();
    this.age += this.sim.dt;
    const fresh = this.age >= this.late, { motors, old } = this;
    if (fresh) this.age = 0;
    for (let i = 0; i < motors.length; i++) {
      if (fresh) old[i] = this.dyn.tau[motors[i].dof];
      else motors[i].drive(old[i]);
    }
  }

  /** Watts that the motors take now: the work they do, plus the heat in their coils. Braking gives nothing back. */
  get watts(): number {
    let sum = 0;
    for (const m of this.motors) sum += Math.max(0, m.torque * m.vel) + 60 * m.load * m.load;
    return sum;
  }

  /**
   * Gives a body that is fixed to the robot another mass while it stands, as a uniform box with these half sizes.
   * The controller knows the new weight.
   */
  setMass(body: BodyRef, kg: number, half: Vec3): void {
    const { model } = this.sim, change = kg - model.body_mass[body.id];
    model.body_mass[body.id] = kg;
    model.body_inertia[3 * body.id] = (kg / 3) * (half.y ** 2 + half.z ** 2);
    model.body_inertia[3 * body.id + 1] = (kg / 3) * (half.x ** 2 + half.z ** 2);
    model.body_inertia[3 * body.id + 2] = (kg / 3) * (half.x ** 2 + half.y ** 2);
    for (let b = body.id; b > 0; b = model.body_parentid[b]) model.body_subtreemass[b] += change;
    (this.dyn as { mass: number }).mass += change;
  }

  /** Keeps the robot on the line y = `y`, looking along +x. */
  holdLine(y: number): void {
    if (this.command.forward === 0) { this.command.side = this.command.turn = 0; return; }
    this.command.side = clamp(0.8 * (y - this.com.y), 0.12);
    this.command.turn = clamp(-1.5 * this.yaw, 0.4);
  }
}

/** The robot is proud: both arms go up and wave. Call `step` before the robot's own step, from the win on. */
export class Cheer {
  private readonly arms: readonly { pitch: Motor; roll: Motor; elbow: Motor }[];
  private time = 0;

  constructor(robot: Humanoid) {
    this.arms = ['left', 'right'].map((side) => ({ pitch: robot.motor(`${side}_shoulder_pitch`), roll: robot.motor(`${side}_shoulder_roll`), elbow: robot.motor(`${side}_elbow`) }));
  }

  step(dt: number): void {
    this.time += dt;
    const most = 3.5 * dt, wave = 0.45 + 0.25 * Math.sin(7 * this.time);
    for (const { pitch, roll, elbow } of this.arms) {
      pitch.target = slew(pitch.target, -2.75, most);
      roll.target = slew(roll.target, wave, most);
      elbow.target = slew(elbow.target, -0.3, most);
    }
  }
}
