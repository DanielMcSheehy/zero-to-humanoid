import type { Sim } from '@kit';
import { QUADRUPED } from './models.ts';
import { SwingPath } from './path.ts';
import { LeggedRobot, clamp, slew } from './robot.ts';
import type { Foot } from './robot.ts';

/** Feet in the order of `feet`: front left, front right, rear left, rear right. The diagonal pairs move together. */
const NAMES = ['front_left', 'front_right', 'rear_left', 'rear_right'] as const;
const PAIR = [0, 1, 1, 0] as const;
const HOME_X = [QUADRUPED.hipX, QUADRUPED.hipX, -QUADRUPED.hipX, -QUADRUPED.hipX] as const;
const SIDE_Y = QUADRUPED.hipY + QUADRUPED.abduct;
const HOME_Y = [SIDE_Y, -SIDE_Y, SIDE_Y, -SIDE_Y] as const;

const STEP = 0.2, BOTH = 0.02, LIFT = 0.06; // seconds of one half trot, seconds with all feet down, metres
const MAX_SPEED = 1.2;

/** Four legs. It stands on four feet or trots on two diagonal ones. */
export class Quadruped extends LeggedRobot {
  /** Off: it keeps all feet down and falls when that is not enough. */
  canStep = true;
  /** 0 to 1 through the present half trot; 0 while standing. */
  phase = 0;
  /** Half trots since the reset. */
  steps = 0;
  /** The pair in the air: 0 front left + rear right, 1 the others. */
  private pair = 0;
  private t = 0;
  private vx = 0;
  private vy = 0;
  private turn = 0;
  private readonly paths: readonly SwingPath[] = NAMES.map(() => new SwingPath());
  private readonly landed = [false, false, false, false];

  constructor(sim: Sim, { prefix = '' }: { prefix?: string } = {}) {
    const bend = (QUADRUPED.crouch * Math.PI) / 180;
    super(sim, {
      root: `${prefix}torso`, base: 'free', tip: 8, spin: 8,
      legs: NAMES.map((n) => ({
        joints: ['hip_roll', 'hip_pitch', 'knee'].map((j) => `${prefix}${n}_${j}`), knee: 2, bend: -1 as const,
        site: `${prefix}${n}_sole`, points: [0, 0],
      })),
    }, prefix, {
      pose: Object.fromEntries(NAMES.flatMap((n) => [[`${n}_hip_pitch`, bend], [`${n}_knee`, -2 * bend]])),
      face: QUADRUPED.face,
    });
    this.settle();
  }

  protected override settle(): void {
    this.phase = this.steps = this.vx = this.vy = this.turn = this.t = this.pair = 0;
    for (const f of this.feet) {
      f.swing = false;
      f.target.copy(f.pos);
    }
  }

  protected override plan(dt: number): void {
    const { command, dyn, seenCom: com, seenCapture: capture, comVel, feet, omega } = this;
    this.vx = slew(this.vx, Math.max(-0.6 * MAX_SPEED, Math.min(MAX_SPEED, command.forward)), 1.5 * dt);
    this.vy = slew(this.vy, clamp(command.side, 0.5), 1.5 * dt);
    this.turn = slew(this.turn, clamp(command.turn, 1.5), 4 * dt);
    const asked = command.forward !== 0 || command.side !== 0 || command.turn !== 0;
    const c = Math.cos(this.heading), s = Math.sin(this.heading), wx = this.vx * c - this.vy * s, wy = this.vx * s + this.vy * c;

    if (this.mode === 'stand') {
      let mx = 0, my = 0;
      for (let i = 0; i < 4; i++) {
        this.keep(feet[i]);
        mx += feet[i].pos.x / 4;
        my += feet[i].pos.y / 4;
      }
      const dx = capture.x - mx, dy = capture.y - my;
      if (this.canStep && (asked || Math.abs(dx * c + dy * s) > 0.14 || Math.abs(-dx * s + dy * c) > 0.09)) this.begin(0);
      else {
        dyn.comAcc[0] = omega * omega * (com.x - (mx + 2 * dx));
        dyn.comAcc[1] = omega * omega * (com.y - (my + 2 * dy));
      }
    }
    if (this.mode === 'walk') {
      this.heading += this.turn * dt;
      this.trot(dt, asked, wx, wy);
      dyn.comAcc[0] = 10 * (wx - comVel.x) - this.turn * wy;
      dyn.comAcc[1] = 10 * (wy - comVel.y) + this.turn * wx;
    }
    dyn.comAcc[2] = 150 * (this.floor + this.comHeight - com.z) - 24 * comVel.z;
    this.holdTrunk(this.mode === 'walk' ? this.turn : 0, 200, 28);
  }

  private begin(pair: number): void {
    this.mode = 'walk';
    this.pair = pair;
    this.t = 0;
    this.steps++;
    for (let i = 0; i < 4; i++) {
      this.landed[i] = false;
      if (PAIR[i] === pair) this.paths[i].begin(this.feet[i].pos.x, this.feet[i].pos.y, this.feet[i].pos.z);
    }
  }

  private trot(dt: number, asked: boolean, wx: number, wy: number): void {
    const { feet, com, comVel, landed, omega } = this;
    this.t += dt;
    let down = 0;
    for (let i = 0; i < 4; i++) {
      if (PAIR[i] !== this.pair) continue;
      if (this.t > 0.6 * STEP && feet[i].touching) landed[i] = true;
      if (landed[i]) down++;
    }
    if ((down === 2 && this.t > 0.85 * STEP) || this.t > STEP + 0.06) {
      if (!asked && Math.hypot(this.vx, this.vy) < 0.02 && this.calm()) {
        this.mode = 'stand';
        this.phase = 0;
        for (let i = 0; i < 4; i++) this.keep(feet[i]);
        return;
      }
      this.begin(1 - this.pair);
    }
    this.phase = Math.min(1, this.t / STEP);
    const left = Math.max(STEP - this.t, 0.02), angle = this.heading + this.turn * (left + STEP / 2), c = Math.cos(angle), s = Math.sin(angle);
    let floor = 0;
    for (let i = 0; i < 4; i++) {
      const f = feet[i], { leg } = f, swings = PAIR[i] === this.pair;
      if (!swings) floor += (f.pos.z - this.floor) / 2;
      if (!swings || landed[i] || this.t < BOTH) {
        this.keep(f);
        continue;
      }
      f.swing = true;
      leg.maxLoad = 0;
      // Under its hip in the middle of the coming stance, and farther out on the side the body is falling to.
      const x = comVel.x * left + (wx * STEP) / 2 + (comVel.x - wx) / omega, y = comVel.y * left + (wy * STEP) / 2 + (comVel.y - wy) / omega;
      f.target.set(com.x + HOME_X[i] * c - HOME_Y[i] * s + clamp(x, 0.2), com.y + HOME_X[i] * s + HOME_Y[i] * c + clamp(y, 0.16), this.floor);
      const path = this.paths[i], apex = BOTH + 0.45 * (STEP - BOTH);
      path.toward(0, f.target.x, left, dt);
      path.toward(1, f.target.y, left, dt);
      if (this.t < apex) path.toward(2, this.floor + LIFT, apex - this.t + 0.02, dt);
      else if (this.t < STEP) path.toward(2, this.floor, left, dt, -0.2);
      else path.sink(0.3, dt);
      path.steer(leg);
    }
    this.floor += floor * Math.min(1, 10 * dt);
  }

  /** Slow, and every foot near its place below the hip. */
  private calm(): boolean {
    const { feet, com, comVel } = this, c = Math.cos(this.heading), s = Math.sin(this.heading);
    if (Math.hypot(comVel.x, comVel.y) > 0.1) return false;
    for (let i = 0; i < 4; i++) {
      const dx = feet[i].pos.x - com.x - HOME_X[i] * c + HOME_Y[i] * s, dy = feet[i].pos.y - com.y - HOME_X[i] * s - HOME_Y[i] * c;
      if (Math.hypot(dx, dy) > 0.05) return false;
    }
    return true;
  }

  private keep(foot: Foot): void {
    foot.swing = false;
    foot.target.copy(foot.pos);
    foot.leg.maxLoad = 600;
    for (let k = 0; k < 3; k++) foot.leg.acc[k] = -40 * foot.leg.vel[k];
  }
}
