import type { GridMap } from './l7b-plan-map.ts';

/** The puzzle of the occupancy grid: beams along rows and columns, and a rover that needs a chain of squares known to be free. */

export const UNKNOWN = -1, FREE = 0, FULL = 100;
const NEVER = 1e9;

/** One place of the lidar at the edge: the first square it looks at, and the step to the next one. */
export interface Shot { readonly first: number; readonly by: number; readonly length: number; readonly dx: number; readonly dy: number }

interface Rng { next(): number }

export class Beams {
  readonly shots: readonly Shot[];
  private readonly cols: number;
  private readonly size: number;
  private readonly next: readonly (readonly number[])[];
  private readonly cost: Float64Array;
  private readonly via: Int16Array;

  constructor({ cols, rows, size }: Pick<GridMap, 'cols' | 'rows' | 'size'>) {
    this.cols = cols;
    this.size = size;
    const shots: Shot[] = [];
    for (let c = 0; c < cols; c++) shots.push({ first: c, by: cols, length: rows, dx: 0, dy: 1 }, { first: c + (rows - 1) * cols, by: -cols, length: rows, dx: 0, dy: -1 });
    for (let r = 0; r < rows; r++) shots.push({ first: r * cols, by: 1, length: cols, dx: 1, dy: 0 }, { first: (r + 1) * cols - 1, by: -1, length: cols, dx: -1, dy: 0 });
    this.shots = shots;
    this.next = Array.from({ length: size }, (_, i) => {
      const c = i % cols;
      return [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols].filter((k) => k >= 0 && k < size);
    });
    this.cost = new Float64Array(size);
    this.via = new Int16Array(size);
  }

  /** What one beam tells: every square it crosses is free, the one that stops it is full, and those behind stay unknown. */
  mark(known: Int8Array, { first, by, length }: Shot, boxes: ArrayLike<number>): void {
    for (let k = 0, i = first; k < length; k++, i += by) {
      known[i] = boxes[i] ? FULL : FREE;
      if (boxes[i]) return;
    }
  }

  /** The shortest way over squares that are not full, from `from` to `to`; an unknown square costs `doubt`. Empty when there is none. */
  path(known: ArrayLike<number>, from: number, to: number, doubt = NEVER): number[] {
    const { cost, via, next } = this, open = [from];
    cost.fill(NEVER);
    cost[from] = 0;
    via[from] = -1;
    while (open.length > 0) {
      let best = 0;
      for (let k = 1; k < open.length; k++) if (cost[open[k]] < cost[open[best]]) best = k;
      const i = open[best];
      open[best] = open[open.length - 1];
      open.pop();
      if (i === to) break;
      for (const j of next[i]) {
        const total = cost[i] + (known[j] === FREE ? 1 : known[j] === UNKNOWN ? doubt : NEVER);
        if (total >= cost[j]) continue;
        if (cost[j] === NEVER) open.push(j);
        cost[j] = total;
        via[j] = i;
      }
    }
    if (cost[to] >= NEVER) return [];
    const path: number[] = [];
    for (let i = to; i >= 0; i = via[i]) path.push(i);
    return path.reverse();
  }

  /** A sensible next beam: it looks at squares that the rover would like to use, and prefers those it surely reaches. */
  advise(known: ArrayLike<number>, from: number, to: number, whim?: Rng): Shot | undefined {
    const wish = this.path(known, from, to, 40);
    let best: Shot | undefined, most = 0;
    for (const shot of this.shots) {
      let gain = 0, sure = 1;
      for (let k = 0, i = shot.first; k < shot.length && known[i] !== FULL; k++, i += shot.by) {
        if (known[i] !== UNKNOWN) continue;
        gain += sure * (wish.includes(i) ? 1 : 0.02);
        sure *= 0.75;
      }
      if (whim) gain += whim.next();
      if (gain > most) [best, most] = [shot, gain];
    }
    return best;
  }

  /** Beams until there is a way, or Infinity after `most`. `pick` chooses each one from what is known. */
  play(boxes: ArrayLike<number>, from: number, to: number, most: number, pick: (known: Int8Array, turn: number) => Shot | undefined): number {
    const known = new Int8Array(this.size).fill(UNKNOWN);
    known[from] = known[to] = FREE;
    for (let turn = 0; turn < most; turn++) {
      const shot = pick(known, turn);
      if (!shot) return Infinity;
      this.mark(known, shot, boxes);
      if (this.path(known, from, to).length > 0) return turn + 1;
    }
    return Infinity;
  }

  /**
   * Scatters `count` boxes so that the way from `from` to `to` needs thought: a careful player has two beams to spare,
   * sweeping row by row or column by column does not find one, and luck hardly ever does.
   */
  scatter(rng: Rng, count: number, from: number, to: number, beams: number): Uint8Array {
    const { shots, cols, size } = this, across = shots.filter((s) => s.by === 1), back = shots.filter((s) => s.by === -1), up = shots.filter((s) => s.by === cols), down = shots.filter((s) => s.by === -cols);
    const sweeps = [across, back, up, down].flatMap((side) => [side, [...side].reverse()]);
    const boxes = new Uint8Array(size), pick = <T>(list: readonly T[]) => list[Math.floor(rng.next() * list.length)];
    for (let tries = 0; tries < 5000; tries++) {
      boxes.fill(0);
      for (let left = count; left > 0;) {
        const i = Math.floor(rng.next() * size);
        if (boxes[i] || i === from || i === to) continue;
        boxes[i] = 1;
        left--;
      }
      const careful = this.play(boxes, from, to, beams - 2, (known) => this.advise(known, from, to));
      if (careful < 4 || careful > beams - 2) continue;
      if (sweeps.some((side) => this.play(boxes, from, to, beams, (_, k) => side[k]) <= beams)) continue;
      let sound = true;
      for (let k = 0; k < 6 && sound; k++) sound = this.play(boxes, from, to, beams, (known) => this.advise(known, from, to, rng)) <= beams;
      let lucky = 0;
      for (let k = 0; k < 40 && sound && lucky < 2; k++) if (this.play(boxes, from, to, beams, () => pick(shots)) <= beams) lucky++;
      if (sound && lucky < 2) break;
    }
    return boxes;
  }
}
