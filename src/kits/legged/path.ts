import type { Leg } from './dynamics.ts';

const STIFF = 700, DAMP = 50; // 1/s², 1/s

/** The moving target of a foot in the air: x, y, z and yaw, each with speed and acceleration. */
export class SwingPath {
  private readonly at = new Float64Array(4);
  private readonly vel = new Float64Array(4);
  private readonly acc = new Float64Array(4);

  begin(x: number, y: number, z: number, yaw = 0): void {
    this.at[0] = x;
    this.at[1] = y;
    this.at[2] = z;
    this.at[3] = yaw;
    this.vel.fill(0);
    this.acc.fill(0);
  }
  get yaw(): number { return this.at[3]; }
  get yawRate(): number { return this.vel[3]; }

  /** Smoothest way (least jerk) from here to `to` in `left` seconds, arriving with `speed`. `axis`: 0 x, 1 y, 2 z, 3 yaw. */
  toward(axis: number, to: number, left: number, dt: number, speed = 0): void {
    const { at, vel, acc } = this, r = Math.max(left, 0.04);
    const jerk = (60 * (to - at[axis])) / (r * r * r) - (36 * vel[axis] + 24 * speed) / (r * r) - (9 * acc[axis]) / r;
    acc[axis] += jerk * dt;
    vel[axis] += acc[axis] * dt;
    at[axis] += vel[axis] * dt;
  }

  /** Later than planned: reach down for the floor. */
  sink(speed: number, dt: number): void {
    this.vel[2] = -speed;
    this.acc[2] = 0;
    this.at[2] -= speed * dt;
  }

  /** Asks the leg to follow. */
  steer(leg: Leg): void {
    for (let k = 0; k < 3; k++) leg.acc[k] = this.acc[k] + DAMP * (this.vel[k] - leg.vel[k]) + STIFF * (this.at[k] - leg.pos[k]);
  }
}
