import { face } from '@lesson';
import type { Mood, P, Paint, Pen } from '@lesson';

/** Drawing parts that the lessons about following and choosing a way share. Everything is seen from above. */

export const polar = (r: number, a: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];

/** The rover of the game, driving along `turn`. `size` is its length. */
export function roverAbove(p: Pen, x: number, y: number, turn: number, size: number, { mood = 'calm', fill = 'shell' }: { mood?: Mood; fill?: Paint } = {}): void {
  p.at(x, y, { turn, scale: size }, () => {
    for (const side of [-1, 1]) p.box(0, side * 0.4, 0.48, 0.16, { fill: 'rubber', round: 0.05, thick: 0.03 });
    p.box(0, 0, 1, 0.62, { fill, round: 0.14, thick: 0.05 });
    p.box(-0.2, 0, 0.4, 0.42, { fill: 'sky', round: 0.08, thick: 0.03 });
    p.at(0.26, 0, { turn: -Math.PI / 2 }, () => face(p, 0, 0, 0.42, mood));
  });
}

/** The points of an arc that starts at x, y along `yaw`, and turns by `bend` radians for every unit of its length. */
export function arcFrom(x: number, y: number, yaw: number, bend: number, length: number, n = 32): P[] {
  const points: P[] = [[x, y]];
  for (let i = 0; i < n; i++) {
    const a = yaw + (bend * length * (i + 0.5)) / n;
    points.push([(x += (Math.cos(a) * length) / n), (y += (Math.sin(a) * length) / n)]);
  }
  return points;
}

/** A piece of a pie: an angle at x, y from `from` to `to`. */
export function wedge(p: Pen, x: number, y: number, r: number, from: number, to: number, color: Paint, alpha = 0.45): void {
  if (Math.abs(to - from) < 0.01) return;
  const n = 20;
  p.area([[x, y], ...Array.from({ length: n + 1 }, (_, i): P => { const [dx, dy] = polar(r, from + ((to - from) * i) / n); return [x + dx, y + dy]; })], color, alpha);
  p.arc(x, y, r, from, to, color, { width: 0.08 });
}

/** The car of the game. x, y is the middle of its front axle, one unit is the distance between its axles, `steer` turns the front wheels. */
export function carAbove(p: Pen, x: number, y: number, turn: number, size: number, steer = 0, { mood = 'calm', fill = 'shell' }: { mood?: Mood; fill?: Paint } = {}): void {
  p.at(x, y, { turn, scale: size }, () => {
    for (const side of [-1, 1]) {
      p.box(-1, side * 0.38, 0.42, 0.17, { fill: 'rubber', round: 0.05, thick: 0.03 });
      p.box(0, side * 0.38, 0.42, 0.17, { fill: 'rubber', turn: steer, round: 0.05, thick: 0.03 });
    }
    p.box(-0.5, 0, 1.62, 0.54, { fill, round: 0.15, thick: 0.05 });
    p.box(-0.72, 0, 0.6, 0.44, { fill: 'sky', round: 0.08, thick: 0.03 });
    p.at(-0.02, 0, { turn: -Math.PI / 2 }, () => face(p, 0, 0, 0.42, mood));
  });
}
