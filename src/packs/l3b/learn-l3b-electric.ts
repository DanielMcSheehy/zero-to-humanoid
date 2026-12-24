import { coil } from '@lesson';
import type { P, Pen } from '@lesson';

/** Drawing parts for the lessons about electric motors. */

/** A point around x, y. Angles count like a clock: 0 is up, and they grow to the right. */
export const clock = (r: number, a: number, x = 0, y = 0): [number, number] => [x + r * Math.sin(a), y + r * Math.cos(a)];

/** Coils in a circle, the first one on top. `on` says how brightly each one glows, 0 to 1. */
export function coilRing(p: Pen, x: number, y: number, r: number, n: number, size: number, on: (i: number, angle: number) => number): void {
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n, glow = on(i, a);
    p.fade(0.55 * glow, () => p.box(...clock(r, a, x, y), size * 1.35, size * 1.35, { fill: 'electric', turn: -a, round: size * 0.25, thick: 0 }));
    coil(p, ...clock(r, a, x, y), { w: size, h: size, turn: Math.PI / 2 - a, on: glow, turns: 4 });
  }
}

/** A bar magnet: the rose half points along `a`, counted like a clock. */
export function magnet(p: Pen, x: number, y: number, long: number, wide: number, a: number): void {
  p.at(x, y, { turn: -a }, () => {
    p.box(0, long / 4, wide, long / 2, { fill: 'rose', round: 0.08 });
    p.box(0, -long / 4, wide, long / 2, { fill: 'sky', round: 0.08 });
  });
}

/** An arrow from the middle of a motor, along `a`. */
export const pointer = (p: Pen, x: number, y: number, long: number, a: number, color: 'electric' | 'signal', width = 0.3): void =>
  p.arrow(x, y, long * Math.sin(a), long * Math.cos(a), color, { width });

/** Part of a circle as points, from `a` to `b`, counted like a clock. */
export const bow = (x: number, y: number, r: number, a: number, b: number, n = 24): P[] =>
  Array.from({ length: n + 1 }, (_, i) => clock(r, a + ((b - a) * i) / n, x, y));
