import { TAU, chance, clamp, face } from '@lesson';
import type { Mood, P, Paint, Pen } from '@lesson';
import { AIR, SOFT as HAND } from './l8b-soft-hands.ts';

/** Pictures shared by the lessons of the soft grippers: a hand on its stem, a fin ray finger, a rubber finger, air. */

export interface Ball { x: number; y: number; r: number }

/** The hand from the front: a stem from above and a box with a face. Its underside is at `y`. */
export function hand(p: Pen, x: number, y: number, w = 3, mood: Mood = 'calm'): void {
  p.bleed(() => p.box(x, y + 6.2, 0.4, 10, { fill: 'steel', round: 0.05 }));
  p.box(x, y + 0.65, w, 1.3, { fill: 'graphite', round: 0.25 });
  face(p, x, y + 0.72, 1.15, mood);
}

/** Two stiff fingers with flat pads. `half` is the way from the middle to a pad. */
export function plates(p: Pen, x: number, y: number, half: number, long: number): void {
  for (const side of [-1, 1]) {
    p.box(x + side * (half + 0.3), y - long / 2 + 0.1, 0.36, long, { fill: 'steel', round: 0.08 });
    p.box(x + side * (half + 0.07), y - long + 0.75, 0.14, 1.5, { fill: 'rubber', round: 0.05, thick: 0.05 });
  }
}

// --- Fin ray

const RIBS = 7;
/** `front` and `back` run from the root to the tip. `spots` are the places where the front touches a ball. */
export interface Fin { front: P[]; back: P[]; spots: { at: P; into: P }[] }

/**
 * A fin ray finger that hangs from `root`, its back on `side`. Two belts that bend but do not stretch, ribs on hinges between them.
 * It settles from rest each time, so it depends on nothing but its arguments.
 */
export function fin(root: P, side: number, long: number, deep: number, balls: readonly Ball[]): Fin {
  const h = long / RIBS, lean = deep / RIBS, slant = Math.hypot(h, lean), skin = 0.07;
  const front: [number, number][] = [], back: [number, number][] = [];
  for (let k = 0; k <= RIBS; k++) {
    front.push([root[0], root[1] - k * h]);
    back.push([root[0] + side * (deep - k * lean), root[1] - k * h]);
  }
  /** Brings two points to a distance. The root does not move. */
  const link = (a: [number, number], b: [number, number], length: number, fixed: boolean) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.sqrt(dx * dx + dy * dy) || 1e-9, k = (d - length) / d, share = fixed ? 0 : 0.5;
    a[0] += share * k * dx; a[1] += share * k * dy;
    b[0] -= (1 - share) * k * dx; b[1] -= (1 - share) * k * dy;
  };
  for (let n = 0; n < 220; n++) {
    // Balls come in from the front, so that a deep push never starts behind the belt.
    const away = side * 2 * Math.max(0, 1 - n / 90);
    for (const { x: bx, y, r } of balls) {
      const x = bx - away;
      for (let k = 1; k <= RIBS; k++) {
        const a = front[k - 1], b = front[k], ux = b[0] - a[0], uy = b[1] - a[1];
        const s = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy)), px = a[0] + s * ux - x, py = a[1] + s * uy - y, d = Math.sqrt(px * px + py * py), miss = r + skin - d;
        if (miss <= 0) continue;
        const nx = (px / d) * miss, ny = (py / d) * miss;
        if (k > 1) { a[0] += nx * (1 - s); a[1] += ny * (1 - s); }
        b[0] += nx * s; b[1] += ny * s;
      }
    }
    // The belts would rather be straight.
    for (let k = 1; k < RIBS; k++) {
      for (const belt of [front, back]) {
        const a = belt[k - 1], m = belt[k], b = belt[k + 1];
        for (let i = 0; i < 2; i++) {
          const off = 0.08 * ((a[i] + b[i]) / 2 - m[i]);
          m[i] += off;
          b[i] -= off / 2;
          if (k > 1) a[i] -= off / 2;
        }
      }
      link(front[k], back[k], deep - k * lean, false);
    }
    const tipX = (front[RIBS][0] + back[RIBS][0]) / 2, tipY = (front[RIBS][1] + back[RIBS][1]) / 2;
    front[RIBS][0] = back[RIBS][0] = tipX; front[RIBS][1] = back[RIBS][1] = tipY;
    for (let k = 1; k <= RIBS; k++) {
      link(front[k - 1], front[k], h, k === 1);
      link(back[k - 1], back[k], slant, k === 1);
    }
  }
  const spots: Fin['spots'] = [];
  for (const { x, y, r } of balls) {
    for (let k = 1; k <= RIBS; k++) {
      const [ax, ay] = front[k - 1], ux = front[k][0] - ax, uy = front[k][1] - ay, s = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy));
      const px = ax + s * ux, py = ay + s * uy, d = Math.hypot(px - x, py - y), last = spots[spots.length - 1];
      if (d > r + skin + 0.05 || (last && Math.hypot(last.at[0] - px, last.at[1] - py) < 0.3)) continue;
      spots.push({ at: [px, py], into: [(x - px) / d, (y - py) / d] });
    }
  }
  return { front, back, spots };
}

export function drawFin(p: Pen, { front, back }: Fin, color: Paint = 'mint'): void {
  for (let k = 1; k < front.length - 1; k++) p.line([front[k], back[k]], 'iron', { width: 0.09 });
  p.line(back, 'iron', { width: 0.16 });
  p.line(front, color, { width: 0.22 });
}

// --- Rubber finger

/** Joints of a rubber finger, as in the game: 7 parts, and an angle of 0.008 rad in each joint for every kPa. */
export const PARTS = HAND.parts, SOFT = AIR.torque / AIR.stiffness;

/**
 * Angles of the joints of a rubber finger that hangs from `root` and curls towards -`side`, with the air at `kPa`.
 * Things in its way push it back; `press` is how hard, 1 where one joint is held back by 1 rad with a lever of one part.
 */
export function curl(root: P, side: number, part: number, kPa: number, balls: readonly Ball[] = [], thick = 0.45): { bends: number[]; spots: { at: P; into: P; press: number }[] } {
  // It closes from wide open, as in the game, so that it ends up around the thing and not above it.
  const free = kPa * SOFT, wide = Math.min(free, -14 * SOFT), bends = Array.from({ length: PARTS }, () => (balls.length > 0 ? wide : free)), stiff = 14, rounds = balls.length > 0 ? 500 : 0;
  // Runs for every picture, so nothing in the loop makes objects.
  const xs = new Float64Array(PARTS + 1), ys = new Float64Array(PARTS + 1), torque = new Float64Array(PARTS), steady = new Float64Array(PARTS);
  const spots: { at: P; into: P; press: number }[] = [];
  [xs[0], ys[0]] = root;
  for (let n = 0; n <= rounds; n++) {
    const aim = wide + (free - wide) * clamp(n / 260);
    for (let k = 0, a = 0; k < PARTS; k++) {
      a += bends[k];
      xs[k + 1] = xs[k] - side * part * Math.sin(a);
      ys[k + 1] = ys[k] - part * Math.cos(a);
    }
    torque.fill(0);
    steady.fill(1);
    for (let k = 1; k <= PARTS; k++) {
      const mx = (xs[k - 1] + xs[k]) / 2, my = (ys[k - 1] + ys[k]) / 2;
      for (let i = 0; i < balls.length; i++) {
        const { x, y, r } = balls[i], dx = mx - x, dy = my - y, d = Math.sqrt(dx * dx + dy * dy), miss = r + thick / 2 - d;
        if (miss <= 0) continue;
        const press = stiff * miss, nx = dx / d, ny = dy / d;
        if (n === rounds) spots.push({ at: [mx - (nx * thick) / 2, my - (ny * thick) / 2], into: [-nx, -ny], press });
        let all = 0;
        for (let j = 0; j < k; j++) all += Math.abs((mx - xs[j]) * ny - (my - ys[j]) * nx);
        for (let j = 0; j < k; j++) {
          const lever = (side * ((mx - xs[j]) * ny - (my - ys[j]) * nx)) / part;
          torque[j] += press * lever;
          steady[j] += stiff * Math.abs(lever) * all; // the stiffer the contact, the smaller the step
        }
      }
    }
    if (n < rounds) for (let j = 0; j < PARTS; j++) bends[j] += (aim - torque[j] - bends[j]) / steady[j];
  }
  return { bends, spots };
}
/** Places of the joints, root to tip. */
export function chain(root: P, side: number, part: number, bends: readonly number[]): P[] {
  const points: P[] = [root];
  let a = 0, [x, y] = root;
  for (const bend of bends) {
    a += bend;
    x -= side * part * Math.sin(a); y -= part * Math.cos(a);
    points.push([x, y]);
  }
  return points;
}
/** Chambers on the outside, the strip that cannot stretch on the inside. */
export function drawCurl(p: Pen, root: P, side: number, part: number, bends: readonly number[], thick = 0.45): void {
  const points = chain(root, side, part, bends);
  let a = 0;
  const strip: P[] = [[root[0] - side * thick * 0.42, root[1]]];
  for (let k = 1; k < points.length; k++) {
    a += bends[k - 1];
    const [x, y] = points[k], [bx, by] = points[k - 1];
    p.box((x + bx) / 2 + side * 0.06 * Math.cos(a), (y + by) / 2 - 0.06 * Math.sin(a), thick * (1 - 0.03 * k), part * 0.98, { fill: 'rose', turn: -side * a, round: 0.13, thick: 0.04 });
    strip.push([x - side * thick * 0.42 * Math.cos(a), y + thick * 0.42 * Math.sin(a)]);
  }
  p.line(strip, 'shell', { width: 0.12 });
}

/** A pufferfish that looks left. `mood` below 0 hurts. */
export function puffer(p: Pen, x: number, y: number, r: number, t: number, mood = 1, fill: Paint = 'brass'): void {
  const wag = 0.35 * Math.sin(t * 7);
  p.shape([[x + r * 0.85, y], [x + r * 1.5, y + r * (0.42 + wag)], [x + r * 1.5, y - r * (0.42 - wag)]], { fill, round: 0.08, thick: 0.05 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.35, c = Math.cos(a), s = Math.sin(a);
    p.line([[x + r * 0.9 * c, y + r * 0.9 * s], [x + r * 1.1 * c, y + r * 1.1 * s]], fill, { width: 0.1 });
  }
  p.disc(x, y, r, { fill });
  p.disc(x - r * 0.4, y + r * 0.3, r * 0.24, { fill: 'white', thick: 0 });
  p.disc(x - r * 0.46, y + r * 0.3, r * 0.12, { fill: 'ink', thick: 0 });
  p.line(mood > 0 ? [[x - r * 0.8, y - r * 0.18], [x - r * 0.62, y - r * 0.3], [x - r * 0.42, y - r * 0.24]] : [[x - r * 0.76, y - r * 0.34], [x - r * 0.6, y - r * 0.2], [x - r * 0.42, y - r * 0.32]], 'ink', { width: 0.08 });
}

// --- Things on a table

/** Coffee grains fill the space between `low(x)` and `high`, in rows from below, so that a push from below moves them up. */
export function grains(p: Pen, x0: number, x1: number, low: (x: number) => number, high: number, size = 0.34, seed = 3): void {
  const across = Math.max(1, Math.round((x1 - x0) / size)), step = (x1 - x0) / across;
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < 40; j++) {
      const id = i * 40 + j, x = x0 + (i + 0.5 + (j % 2 ? 0.22 : -0.22)) * step, y = low(x) + (j + 0.55) * size * 0.86;
      if (y > high) break;
      bean(p, x, y, size * 0.5, chance(id, seed) * TAU);
    }
  }
}
export function bean(p: Pen, x: number, y: number, r: number, turn: number): void {
  p.at(x, y, { turn }, () => {
    p.box(0, 0, 2.1 * r, 1.65 * r, { fill: '#9a6a3f', round: 0.8 * r, thick: 0.03 });
    p.line([[-0.8 * r, 0.1 * r], [0, -0.1 * r], [0.8 * r, 0.1 * r]], '#5d3c20', { width: 0.22 * r });
  });
}

/** Small balls of air. */
export const air = (p: Pen, x: number, y: number, r = 0.13, k = 1): void => p.fade(k, () => p.disc(x, y, r, { fill: 'velocity', thick: 0.02 }));

/** Things that a gripper tries one after the other, each `each` seconds: what is there now, and its own time. */
export const turnOf = (t: number, each: number, count: number): [number, number] => {
  const i = Math.min(count - 1, Math.floor(t / each));
  return [i, t - i * each];
};
