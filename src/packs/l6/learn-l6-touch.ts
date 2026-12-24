import { elbow, face, TAU } from '@lesson';
import type { Mood, P, Paint, Pen } from '@lesson';

/** The small rover from above, driving along `turn`. `size` is its length. */
export function roverAbove(p: Pen, x: number, y: number, turn: number, size: number, { mood = 'calm', fill = 'shell' }: { mood?: Mood; fill?: Paint } = {}): void {
  p.at(x, y, { turn, scale: size }, () => {
    for (const side of [-1, 1]) p.box(0, side * 0.4, 0.46, 0.16, { fill: 'rubber', round: 0.05, thick: 0.03 });
    p.box(0, 0, 1, 0.66, { fill, round: 0.14, thick: 0.05 });
    p.box(-0.18, 0, 0.42, 0.44, { fill: 'sky', round: 0.08, thick: 0.03 });
    p.at(0.26, 0, { turn: -Math.PI / 2 }, () => face(p, 0, 0, 0.42, mood));
  });
}

/** The points of an arc that starts at x, y along `yaw`, and turns by `bend` radians for every unit of its length. */
export function arcFrom(x: number, y: number, yaw: number, bend: number, length: number): P[] {
  const n = 32, points: P[] = [[x, y]];
  for (let i = 0; i < n; i++) {
    const a = yaw + (bend * length * (i + 0.5)) / n;
    points.push([(x += (Math.cos(a) * length) / n), (y += (Math.sin(a) * length) / n)]);
  }
  return points;
}

/** A spring that nobody can touch: only the motors act like it. A thicker wire is a stiffer spring. */
export function ghostSpring(p: Pen, a: P, b: P, { turns = 7, width = 0.6, wire = 0.12, alpha = 0.75 }: { turns?: number; width?: number; wire?: number; alpha?: number } = {}): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], n = turns * 12, long = Math.hypot(dx, dy) || 1, points: P[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, side = (Math.sin(k * turns * TAU) * width) / 2;
    points.push([a[0] + dx * k - (dy / long) * side, a[1] + dy * k + (dx / long) * side]);
  }
  p.line(points, '#7c869b', { width: wire, alpha });
}

/** The arm of the game from the side: a mint column with a face, two links and a round hand. */
export function sideArm(p: Pen, foot: P, hand: P, { link = 2.9, bend = 1, height = 3, mood = 'calm', fill = 'brass', r = 0.45 }: { link?: number; bend?: number; height?: number; mood?: Mood; fill?: Paint; r?: number } = {}): P {
  const shoulder: P = [foot[0], foot[1] + height], middle = elbow(shoulder, hand, link, bend);
  p.box(foot[0], foot[1] + 0.12, 1.9, 0.3, { fill: 'graphite' });
  p.box(foot[0], foot[1] + height / 2, 0.95, height, { fill: 'mint', round: 0.3 });
  face(p, foot[0], foot[1] + height * 0.45, 0.85, mood, 0.4);
  p.bar(shoulder, middle, 0.62, { fill: 'shell' });
  p.bar(middle, hand, 0.5, { fill: 'sky' });
  for (const [x, y] of [shoulder, middle]) p.disc(x, y, 0.4, { fill: 'graphite' });
  p.disc(...hand, r, { fill });
  return middle;
}
