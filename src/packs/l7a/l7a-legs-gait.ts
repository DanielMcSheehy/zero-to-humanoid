import type { Sim } from '@kit';
import { QUADRUPED } from '../../kits/legged/models.ts';
import { SwingPath } from '../../kits/legged/path.ts';
import { clamp, LeggedRobot } from '../../kits/legged/robot.ts';

/** Feet in the order of `feet`. */
export const LEGS = ['front_left', 'front_right', 'rear_left', 'rear_right'] as const;
const SIDE = QUADRUPED.hipY + QUADRUPED.abduct;
export const HOME = { x: QUADRUPED.hipX, y: SIDE } as const;
const HOME_X = [QUADRUPED.hipX, QUADRUPED.hipX, -QUADRUPED.hipX, -QUADRUPED.hipX] as const;
const HOME_Y = [SIDE, -SIDE, SIDE, -SIDE] as const;
const LIFT = 0.05;
const TRIM = -0.006; // m: with its feet here it stays on the spot (measured)

/**
 * The kit's quadruped, trotting on the spot, but which legs swing together and where the feet land below the body can be chosen.
 * Its motors do the best that two feet on the floor allow, for good and for bad pairs alike. It never steers forward by itself:
 * when its weight is not above the lines between its feet, it runs after its weight.
 */
export class PairGait extends LeggedRobot {
  /** The leg (index of `feet`) that swings together with the front left one. */
  partner = 3;
  /** False: it stands on four feet as soon as it has come to rest. */
  trots = false;
  /** Seconds that one pair is in the air. */
  beat = 0.2;
  /** Metres that the feet stand ahead of their usual places below the body. */
  shift = 0;
  /** Kilograms on its back. The legs feel how heavy the load is, but not where it sits. */
  load = 0;
  steps = 0;
  /** 0: the front left leg and its partner are in the air, 1: the other two. */
  pair = 0;
  private t = 0;
  private readonly paths = LEGS.map(() => new SwingPath());
  private readonly landed = [false, false, false, false];

  constructor(sim: Sim) {
    const bend = (QUADRUPED.crouch * Math.PI) / 180;
    super(sim, {
      root: 'torso', base: 'free', tip: 8, spin: 8,
      legs: LEGS.map((n) => ({ joints: [`${n}_hip_roll`, `${n}_hip_pitch`, `${n}_knee`], knee: 2, bend: -1 as const, site: `${n}_sole`, points: [0, 0] })),
    }, '', { pose: Object.fromEntries(LEGS.flatMap((n) => [[`${n}_hip_pitch`, bend], [`${n}_knee`, -2 * bend]])), face: QUADRUPED.face });
    this.settle();
  }

  protected override settle(): void {
    this.mode = 'stand';
    this.steps = this.t = this.pair = 0;
    for (const f of this.feet) f.target.copy(f.pos);
  }

  /** The leg swings in the present beat. */
  private swings(leg: number): boolean {
    return (leg === 0 || leg === this.partner) === (this.pair === 0);
  }

  protected override plan(dt: number): void {
    const { dyn, com, comVel, capture, feet } = this;
    if (this.mode === 'stand') {
      let mx = 0, my = 0;
      for (let i = 0; i < 4; i++) {
        this.keep(i);
        mx += feet[i].pos.x / 4;
        my += feet[i].pos.y / 4;
      }
      if (this.trots) this.begin(0);
      else {
        dyn.comAcc[0] = 29 * (com.x - mx - 2 * (capture.x - mx));
        dyn.comAcc[1] = 29 * (com.y - my - 2 * (capture.y - my));
      }
    }
    if (this.mode === 'walk') this.trot(dt);
    dyn.comAcc[2] = 150 * (this.floor + this.comHeight - com.z) - 24 * comVel.z + (9.81 * this.load) / this.mass;
    this.holdTrunk(0, 200, 28);
  }

  private begin(pair: number): void {
    this.mode = 'walk';
    this.pair = pair;
    this.t = 0;
    this.steps++;
    for (let i = 0; i < 4; i++) {
      this.landed[i] = false;
      const { x, y, z } = this.feet[i].pos;
      if (this.swings(i)) this.paths[i].begin(x, y, z);
    }
  }

  private trot(dt: number): void {
    const { feet, com, comVel, landed, dyn, beat, omega } = this;
    this.t += dt;
    let down = 0;
    for (let i = 0; i < 4; i++) {
      if (!this.swings(i)) continue;
      if (this.t > 0.6 * beat && feet[i].touching) landed[i] = true;
      if (landed[i]) down++;
    }
    if ((down === 2 && this.t > 0.9 * beat) || this.t > beat + 0.06) {
      if (!this.trots && this.calm()) {
        this.mode = 'stand';
        for (let i = 0; i < 4; i++) this.keep(i);
        return;
      }
      this.begin(1 - this.pair);
    }
    const left = Math.max(beat - this.t, 0.02);
    for (let i = 0; i < 4; i++) {
      const f = feet[i], path = this.paths[i];
      if (!this.swings(i) || landed[i] || this.t < 0.02) {
        this.keep(i);
        continue;
      }
      f.swing = true;
      f.leg.maxLoad = 0;
      // Below its hip, and farther out on the side the body is falling to.
      const x = comVel.x * left + comVel.x / omega, y = comVel.y * left + comVel.y / omega;
      f.target.set(com.x + HOME_X[i] + TRIM + this.shift + clamp(x, 0.2), com.y + HOME_Y[i] + clamp(y, 0.16), this.floor);
      const apex = 0.02 + 0.45 * (beat - 0.02);
      path.toward(0, f.target.x, left, dt);
      path.toward(1, f.target.y, left, dt);
      if (this.t < apex) path.toward(2, this.floor + LIFT, apex - this.t + 0.02, dt);
      else if (this.t < beat) path.toward(2, this.floor, left, dt, -0.2);
      else path.sink(0.3, dt);
      path.steer(f.leg);
    }
    dyn.comAcc[0] = -10 * comVel.x;
    dyn.comAcc[1] = -10 * comVel.y;
  }

  private calm(): boolean {
    const { feet, com, comVel } = this;
    if (Math.hypot(comVel.x, comVel.y) > 0.12) return false;
    for (let i = 0; i < 4; i++) if (Math.hypot(feet[i].pos.x - com.x - HOME_X[i] - TRIM - this.shift, feet[i].pos.y - com.y - HOME_Y[i]) > 0.06) return false;
    return true;
  }

  private keep(i: number): void {
    const f = this.feet[i], { leg } = f;
    f.swing = false;
    f.target.copy(f.pos);
    leg.maxLoad = 600;
    for (let k = 0; k < 3; k++) leg.acc[k] = -40 * leg.vel[k];
  }
}
