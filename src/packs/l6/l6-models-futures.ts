import type { Rng } from '../../core/rng.ts';

export const FUTURES = 512, POINTS = 24; // futures per plan, moments per future
const KNOTS = 4; // pushes in one future
const G_UP = 4, SIDE = 2.5; // m/s², the hardest push the planner may ask for

const LAG = 0.07; // seconds until the drone has tilted, so until a push sideways works
const WIDE = 0.17, TALL = 0.155; // the room it keeps to each side of the drone's middle, and above and below

/** The wall with a gap as the planner sees it: standing still where it is now. */
export interface Gate { x: number; half: number; low: number; high: number }

/**
 * A small sampling MPC for a flying point in a plane: tries many random futures from its model
 * (position, speed, push), scores them, and keeps the best. Nothing is created while planning.
 */
export class Futures {
  /** The paths of the last plan: x, z for each moment of each future. */
  readonly paths = new Float32Array(FUTURES * POINTS * 2);
  readonly hits = new Uint8Array(FUTURES);
  best = 0;
  horizon = 1;
  private readonly pushes = new Float64Array(FUTURES * KNOTS * 2);
  private readonly plan = new Float64Array(KNOTS * 2);
  private readonly rng: Rng;

  constructor(rng: Rng) { this.rng = rng; }

  forget(): void { this.plan.fill(0); }

  /** The push of the best future, `t` seconds after it was planned. 0 is sideways, 1 is up. */
  push(axis: 0 | 1, t: number): number {
    return this.plan[2 * Math.min(KNOTS - 1, Math.floor((t / this.horizon) * KNOTS)) + axis];
  }

  /** Looks `horizon` seconds ahead. `age` is how long the last plan has been followed. */
  think(x: number, z: number, vx: number, vz: number, ax: number, goalX: number, goalZ: number, gate: Gate, horizon: number, age: number): void {
    const { pushes, plan, rng } = this, most = [SIDE, G_UP];
    // First the rest of the last plan, then wild guesses, then small changes to the best so far.
    for (let k = 0; k < KNOTS; k++) for (const axis of [0, 1] as const) pushes[2 * k + axis] = this.push(axis, age + ((k + 0.5) / KNOTS) * horizon);
    this.horizon = horizon;
    let least = Infinity;
    this.best = 0;
    for (let i = 0; i < FUTURES; i++) {
      const wild = i < FUTURES / 2, from = 2 * KNOTS * this.best, reach = i % 2 ? 0.4 : 0.12;
      for (let k = 0; i > 0 && k < 2 * KNOTS; k++) {
        const free = (2 * rng.next() - 1) * most[k % 2];
        const near = wild ? free : pushes[from + k] + free * reach;
        pushes[2 * KNOTS * i + k] = Math.max(-most[k % 2], Math.min(most[k % 2], near));
      }
      const cost = this.follow(i, x, z, vx, vz, ax, goalX, goalZ, gate);
      if (cost < least) { least = cost; this.best = i; }
    }
    for (let k = 0; k < 2 * KNOTS; k++) plan[k] = pushes[2 * KNOTS * this.best + k];
  }

  /** Simulates one future and says how bad it is. */
  private follow(i: number, x: number, z: number, vx: number, vz: number, ax: number, goalX: number, goalZ: number, gate: Gate): number {
    const { pushes, paths, horizon } = this, dt = horizon / POINTS, turn = 1 - Math.exp(-dt / LAG);
    let cost = 0, hit = 0;
    for (let n = 0; n < POINTS; n++) {
      const k = 2 * (KNOTS * i + Math.floor((n * KNOTS) / POINTS));
      ax += (pushes[k] - ax) * turn;
      vx += ax * dt;
      vz += pushes[k + 1] * dt;
      x += vx * dt;
      z += vz * dt;
      paths[2 * (i * POINTS + n)] = x;
      paths[2 * (i * POINTS + n) + 1] = z;
      const inWall = Math.abs(x - gate.x) < gate.half + WIDE && (z < gate.low + TALL || z > gate.high - TALL);
      if (inWall || z < 0.1 || z > 1.45) hit++;
      cost += (Math.hypot(x - goalX, z - goalZ) + 0.25 * Math.max(0, Math.hypot(vx, vz) - 1)) / POINTS;
    }
    this.hits[i] = hit > 0 ? 1 : 0;
    return cost + 2 * Math.hypot(x - goalX, z - goalZ) + 0.35 * Math.hypot(vx, vz) + 4 * hit;
  }
}
