import { compose } from './l7b-localize-rover.ts';
import type { Pose } from './l7b-localize-rover.ts';

/** The points that a scan has hit, as seen from the robot. */
export class Points {
  readonly x: Float64Array;
  readonly y: Float64Array;
  count = 0;

  constructor(max: number) {
    this.x = new Float64Array(max);
    this.y = new Float64Array(max);
  }

  take({ ranges, angles }: { readonly ranges: readonly number[]; readonly angles: readonly number[] }): this {
    this.count = 0;
    for (let i = 0; i < ranges.length; i++) {
      if (!Number.isFinite(ranges[i])) continue;
      this.x[this.count] = Math.cos(angles[i]) * ranges[i];
      this.y[this.count++] = Math.sin(angles[i]) * ranges[i];
    }
    return this;
  }
}

/** Iterative closest point: pair every point with the nearest one of the old scan, make the pairs fit, repeat. */
export class Icp {
  /** Which old point each new point is paired with, or -1. */
  readonly pair: Int32Array;
  /** Mean distance of the pairs in metres, before the last move. */
  error = Infinity;
  private readonly tmp: Pose = { x: 0, y: 0, yaw: 0 };

  constructor(max: number) { this.pair = new Int32Array(max).fill(-1); }

  /** Finds the pairs for this guess of where the new scan was made, as seen from the old one. */
  match(old: Points, now: Points, guess: Readonly<Pose>, reach: number): void {
    const c = Math.cos(guess.yaw), s = Math.sin(guess.yaw);
    let sum = 0;
    for (let i = 0; i < now.count; i++) {
      const x = guess.x + c * now.x[i] - s * now.y[i], y = guess.y + s * now.x[i] + c * now.y[i];
      let least = Infinity;
      for (let k = 0; k < old.count; k++) {
        const d = (old.x[k] - x) ** 2 + (old.y[k] - y) ** 2;
        if (d < least) [least, this.pair[i]] = [d, k];
      }
      if (least > reach * reach) this.pair[i] = -1;
      sum += Math.min(reach, Math.sqrt(least));
    }
    this.error = sum / Math.max(1, now.count);
  }

  /** Moves the guess so that the pairs of `match` fit best. Returns how far it moved (m and rad added up). */
  move(old: Points, now: Points, guess: Pose): number {
    const { pair, tmp } = this, c = Math.cos(guess.yaw), s = Math.sin(guess.yaw);
    let n = 0, ax = 0, ay = 0, bx = 0, by = 0;
    for (let i = 0; i < now.count; i++) {
      if (pair[i] < 0) continue;
      n++;
      ax += guess.x + c * now.x[i] - s * now.y[i];
      ay += guess.y + s * now.x[i] + c * now.y[i];
      bx += old.x[pair[i]];
      by += old.y[pair[i]];
    }
    if (n < 3) return 0;
    ax /= n; ay /= n; bx /= n; by /= n;
    let dot = 0, cross = 0;
    for (let i = 0; i < now.count; i++) {
      if (pair[i] < 0) continue;
      const px = guess.x + c * now.x[i] - s * now.y[i] - ax, py = guess.y + s * now.x[i] + c * now.y[i] - ay;
      const qx = old.x[pair[i]] - bx, qy = old.y[pair[i]] - by;
      dot += px * qx + py * qy;
      cross += px * qy - py * qx;
    }
    const yaw = Math.atan2(cross, dot), { x, y } = guess;
    tmp.yaw = yaw;
    tmp.x = bx - (Math.cos(yaw) * ax - Math.sin(yaw) * ay);
    tmp.y = by - (Math.sin(yaw) * ax + Math.cos(yaw) * ay);
    compose(tmp, guess, guess);
    return Math.hypot(guess.x - x, guess.y - y) + Math.abs(yaw);
  }
}
