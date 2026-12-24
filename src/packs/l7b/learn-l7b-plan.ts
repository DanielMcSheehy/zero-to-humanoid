import { face } from '@lesson';
import type { Mood, P, Pen } from '@lesson';

/** Parts shared by the lessons on planning: Dijkstra, A*, D* Lite, RRT and RRT*. */

/** The rover of these games from above. `turn` 0 looks to the right. */
export function topRover(p: Pen, x: number, y: number, turn = 0, size = 1.2): void {
  p.at(x, y, { turn, scale: size }, () => {
    for (const side of [-1, 1]) p.box(0, side * 0.34, 0.5, 0.16, { fill: 'rubber', round: 0.05, thick: 0.03 });
    p.box(0, 0, 1, 0.56, { fill: 'shell', round: 0.14, thick: 0.05 });
    p.box(-0.1, 0, 0.5, 0.42, { fill: 'sky', round: 0.1, thick: 0.04 });
    p.box(0.36, 0, 0.16, 0.4, { fill: 'graphite', round: 0.06, thick: 0 });
    for (const side of [-1, 1]) p.disc(0.38, side * 0.1, 0.045, { fill: '#8ff3ff', thick: 0 });
  });
}

/** Where to go: white with a green ring, as in the games. */
export function target(p: Pen, x: number, y: number, r = 0.5): void {
  p.disc(x, y, r, { fill: 'white', thick: 0.03 });
  p.arc(x, y, r * 0.78, 0, Math.PI * 2, 'goal', { width: r * 0.3 });
  p.disc(x, y, r * 0.26, { fill: 'goal', thick: 0 });
}

/** A crate from above that looks at you: the thing in the way. */
export function block(p: Pen, x: number, y: number, size: number, mood: Mood = 'calm', fill: 'player' | 'wood' = 'wood'): void {
  p.box(x, y, size, size, { fill, round: 0.12 * size });
  face(p, x, y, size * 0.7, mood);
}

export const between = (a: P, b: P): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const lengthOf = (points: readonly P[]): number => points.reduce((sum, b, i) => (i ? sum + between(points[i - 1], b) : 0), 0);

/** A point `far` units along a way, and the direction there. */
export function onWay(points: readonly P[], far: number): { x: number; y: number; turn: number } {
  let rest = Math.max(0, far);
  for (let i = 1; ; i++) {
    const a = points[i - 1], b = points[i], leg = between(a, b), last = i === points.length - 1;
    if (rest > leg && !last) {
      rest -= leg;
      continue;
    }
    const k = leg > 0 ? Math.min(1, rest / leg) : 0;
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
}

/** The first `far` units of a way. */
export function partOf(points: readonly P[], far: number): P[] {
  const part: P[] = [points[0]];
  let rest = far;
  for (let i = 1; i < points.length && rest > 0; i++) {
    const leg = between(points[i - 1], points[i]);
    if (leg <= rest) part.push(points[i]);
    else {
      const { x, y } = onWay([points[i - 1], points[i]], rest);
      part.push([x, y]);
    }
    rest -= leg;
  }
  return part;
}
