import { chance, cross, ease, face, mix, tick, track } from '@lesson';
import type { Mood, P, Pen } from '@lesson';

/**
 * Shared by the lessons of the grippers that hold without squeezing. The tools look like the ones in the game: a steel
 * rod from above and a white housing with a face. `x, y` of a tool is the middle of the face that touches the load.
 */

/** The rod and the housing, with its lower edge at y. */
export function housing(p: Pen, x: number, y: number, { w = 1.7, h = 1.2, mood = 'calm' as Mood } = {}): void {
  p.bleed(() => p.box(x, y + h + 5, 0.36, 10, { fill: 'steel', round: 0 }));
  p.box(x, y + h / 2, w, h, { fill: 'shell', round: 0.2 });
  face(p, x, y + h / 2, 0.95, mood);
}

/** A rubber cup with its lip at y, `r` wide to each side. */
export function cup(p: Pen, x: number, y: number, r: number, mood: Mood = 'calm'): void {
  housing(p, x, y + 1.15, { mood });
  bell(p, x, y, r);
}
/** Only the rubber and its neck. */
export function bell(p: Pen, x: number, y: number, r: number): void {
  p.box(x, y + 0.8, Math.min(0.7, r) * 1.1, 0.7, { fill: 'steel', round: 0.05 });
  p.box(x, y + 0.52, r * 1.4, 0.24, { fill: 'graphite', round: 0.1 });
  p.shape([[x - r * 0.62, y + 0.42], [x + r * 0.62, y + 0.42], [x + r, y + 0.06], [x + r, y], [x - r, y], [x - r, y + 0.06]], { fill: 'rubber', round: 0.05, thick: 0.05 });
}

/** One ball of air. */
export const air = (p: Pen, x: number, y: number, r = 0.11) => p.disc(x, y, r, { fill: '#8fb7e0', thick: 0 });

/** Air balls that fly around in a box and bump against its walls. Nothing is remembered: `t` gives every place. */
export function gas(p: Pen, n: number, t: number, [x0, y0, x1, y1]: readonly [number, number, number, number], seed = 1, r = 0.11): void {
  for (let i = 0; i < n; i++) air(p, ...bounce(i, t, [x0, y0, x1, y1], seed), r);
}
export function bounce(i: number, t: number, [x0, y0, x1, y1]: readonly [number, number, number, number], seed = 1): [number, number] {
  const fold = (u: number) => 1 - Math.abs(1 - (((u % 2) + 2) % 2)), pace = 1.6 + 1.2 * chance(5 * i, seed), way = chance(5 * i + 1, seed) * Math.PI * 2;
  return [
    mix(x0, x1, fold(2 * chance(5 * i + 2, seed) + (t * pace * Math.cos(way)) / (x1 - x0))),
    mix(y0, y1, fold(2 * chance(5 * i + 3, seed) + (t * pace * Math.sin(way)) / (y1 - y0))),
  ];
}

/** Air that streams from `a` over `b` to `c`, for a leak. */
export function stream(p: Pen, points: readonly P[], t: number, n = 5, r = 0.1): void {
  for (let i = 0; i < n; i++) {
    const k = (t * 0.9 + i / n) % 1, at = k * (points.length - 1), j = Math.min(points.length - 2, Math.floor(at));
    air(p, mix(points[j][0], points[j + 1][0], at - j), mix(points[j][1], points[j + 1][1], at - j), r);
  }
}

/** `high` when it is not as high as the others. */
export interface Thing { name: string; holds: boolean; high?: number; draw(p: Pen, x: number, y: number): void }
/** Seconds for one thing in `tryAll`. */
const EACH = 2.6;
/**
 * One tool tries things in a row: it comes down on each, and lifts it or goes up without it. `floor` is the table, `high`
 * the height of all things, `tool` draws the gripper, with `on` from 0 to 1 while it holds or tries to.
 */
export function tryAll(p: Pen, t: number, things: readonly Thing[], floor: number, high: number, tool: (x: number, y: number, on: number, mood: Mood) => void): void {
  const n = things.length, gap = 10.6 / n, xOf = (i: number) => (i - (n - 1) / 2) * gap, now = Math.min(n - 1, Math.floor(t / EACH)), s = t - now * EACH;
  const { holds } = things[now], x = track(s, [[0, xOf(Math.max(0, now - 1))], [0.45, xOf(now)]]);
  // Down, up, and with a load down and up once more: between two things the tool is always high.
  const height = 1.7 * track(s, [[0, 1], [0.8, 0], [1, 0], [1.5, 1], ...(holds ? [[1.7, 1], [2.1, 0], [2.2, 0], [EACH, 1]] as const : [])]);
  const top = mix(things[Math.max(0, now - 1)].high ?? high, things[now].high ?? high, ease(s, 0, 0.45));
  p.floor(floor);
  things.forEach((thing, i) => thing.draw(p, xOf(i), floor + (i === now && holds && s > 0.9 && s < 2.15 ? height : 0)));
  tool(x, floor + top + height, ease(s, 0.75, 0.95) - ease(s, holds ? 2.05 : 1.6, holds ? 2.2 : 1.8), s < 1.1 ? 'calm' : holds ? 'happy' : 'worried');
  things.forEach((thing, i) => {
    const since = t - (i * EACH + 1.3);
    p.text(thing.name, xOf(i), floor - 1.55, { size: 0.42 });
    if (thing.holds) tick(p, xOf(i), floor - 0.75, since, 0.42);
    else cross(p, xOf(i), floor - 0.75, since, 0.42);
  });
}
