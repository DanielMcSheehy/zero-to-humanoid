import { heat } from '@kit';
import { clamp, mix, TAU } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

/** Drawing parts that the lessons on motor electronics share. */

/** How far something has come that runs at `speed(t)`: turns of a fan, beads on a wire. */
export function ran(speed: (t: number) => number, t: number): number {
  const n = 60;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += speed(((i + 0.5) / n) * t);
  return (sum * t) / n;
}

/** The colour of something that takes `watts`: steel blue when cool, red at 15 W. */
export const glow = (watts: number): string => `#${heat(0.25 + 0.75 * clamp(watts / 15)).toString(16).padStart(6, '0')}`;

/** A fan from the front. */
export function fan(p: Pen, x: number, y: number, r: number, turn: number): void {
  p.disc(x, y, r * 1.12, { fill: 'graphite' });
  p.disc(x, y, r, { fill: 'steel', thick: 0 });
  const blade: P[] = Array.from({ length: 13 }, (_, i): P => {
    const k = i / 12;
    return [r * (0.12 + 0.8 * k), r * 0.3 * Math.sin(k * Math.PI)];
  });
  blade.push([r * 0.9, -r * 0.12], [r * 0.12, -r * 0.08]);
  for (let i = 0; i < 3; i++) p.at(x, y, { turn: turn + (i * TAU) / 3 }, () => p.shape(blade, { fill: 'sky', thick: 0.03 }));
  p.disc(x, y, r * 0.2, { fill: 'graphite', thick: 0.04 });
}

/** A switch between two contacts. `closed` 0 stands open to the side of `out`, 1 touches. */
export function lever(p: Pen, x: number, y: number, h: number, closed: number, { out = 1, fill = 'steel' as Paint, width = 0.3 } = {}): void {
  const a = mix(0.8, 0, closed) * out, foot: P = [x, y - h / 2];
  p.bar(foot, [foot[0] + h * Math.sin(a), foot[1] + h * Math.cos(a)], width, { fill });
  for (const s of [-1, 1]) p.disc(x, y + (s * h) / 2, width * 0.75, { fill: 'brass' });
}

/** A jagged flash from a to b, at moment t. */
export function flash(p: Pen, a: P, b: P, t: number, width = 0.16): void {
  const points: P[] = [], beat = Math.floor(t * 14), dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
  for (let i = 0; i <= 6; i++) {
    const k = i / 6, off = i % 6 === 0 ? 0 : (0.16 + 0.1 * Math.sin(beat * 7 + i * 3)) * (i % 2 ? 1 : -1) * long;
    points.push([a[0] + dx * k - (dy / long) * off, a[1] + dy * k + (dx / long) * off]);
  }
  p.line(points, 'danger', { width: width * 2 });
  p.line(points, 'white', { width: width * 0.7 });
}

/** A burst of short rays, k from 0 to 1. */
export function burst(p: Pen, x: number, y: number, r: number, k: number): void {
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9 + 0.3, from = r * k, to = r * (0.35 + 0.8 * k);
    p.line([[x + from * Math.cos(a), y + from * Math.sin(a)], [x + to * Math.cos(a), y + to * Math.sin(a)]], 'danger', { width: 0.14, alpha: 1 - k });
  }
}

/** Warm air that rises from something hot. `k` from 0 to 1 is how hot. */
export function warmth(p: Pen, x: number, y: number, w: number, t: number, k: number): void {
  if (k <= 0.03) return;
  for (let i = 0; i < 3; i++) {
    const cx = x + (i - 1) * w * 0.32, points: P[] = Array.from({ length: 9 }, (_, j): P => [cx + 0.13 * Math.sin(j * 1.1 - t * 5 + i), y + j * 0.13 * (0.5 + k)]);
    p.line(points, 'energy', { width: 0.12, alpha: Math.min(0.9, k * 1.2) });
  }
}

/** The plastic body of a MOSFET with its metal tab and three legs. `color` is how hot it looks. */
export function mosfet(p: Pen, x: number, y: number, size: number, color: Paint = 'steel'): void {
  p.at(x, y, { scale: size }, () => {
    for (const lx of [-0.3, 0, 0.3]) p.bar([lx, -0.4], [lx, -1.05], 0.11, { fill: 'steel', thick: 0.03 });
    p.box(0, 0.55, 1.1, 0.7, { fill: color, round: 0.1, thick: 0.05 });
    p.disc(0, 0.66, 0.14, { fill: 'graphite', thick: 0 });
    p.box(0, -0.05, 1.1, 0.85, { fill: 'rubber', round: 0.08 });
  });
}
