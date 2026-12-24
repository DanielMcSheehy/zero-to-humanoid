import type { P, Paint, Pen } from '@lesson';
import { elbow } from './l3a-linkages-rods.ts';

/** Toy parts of the linkage lessons, with the materials of the linkages in the game. */

/** A bar with a pin at each end. */
export function link(p: Pen, a: P, b: P, fill: Paint = 'steel', width = 0.32): void {
  p.bar(a, b, width, { fill });
  for (const [x, y] of [a, b]) p.disc(x, y, width * 0.36, { fill: 'graphite', thick: 0.02 });
}

/** A pin that is bolted to the ground: it turns, but never moves away. */
export function anchor(p: Pen, [x, y]: P, size = 0.5): void {
  p.shape([[x - size, y - size * 1.5], [x + size, y - size * 1.5], [x + size * 0.45, y + size * 0.3], [x - size * 0.45, y + size * 0.3]], { fill: 'iron', round: size * 0.3 });
  p.disc(x, y, size * 0.42, { fill: 'graphite', thick: 0.04 });
}

/** Where two bars meet, on the right-hand side of the way from `a` to `b`. */
export function joint(a: P, b: P, ra: number, rb = ra): P {
  const { x, z } = elbow({ x: a[0], z: a[1] }, { x: b[0], z: b[1] }, ra, rb);
  return [x, z];
}

export const along = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
export const polar = (r: number, a: number): P => [r * Math.cos(a), r * Math.sin(a)];
