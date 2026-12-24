/** Drawings that the lessons of the finger grippers share. All sizes in units of the picture. */
import { clamp, face } from '@lesson';
import type { Mood, P, Paint, Pen } from '@lesson';

/** The palm of every hand here: a stem, a bar and a face. x, y is the middle of its lower edge. */
export function palm(p: Pen, x: number, y: number, wide: number, mood: Mood = 'calm'): void {
  p.box(x, y + 1.35, 0.42, 0.9, { fill: 'steel' });
  p.box(x, y + 0.45, wide, 0.9, { fill: 'graphite', round: 0.25 });
  face(p, x, y + 0.45, 0.62, mood);
}

interface Slide { reach?: number; pad?: number; turn?: number; mood?: Mood; wide?: number }
/** Two fingers that slide. `open` is from the middle to each pad face; x, y is the middle between the pads, and the hand turns about it. */
export function slideHand(p: Pen, x: number, y: number, open: number, { reach = 2.8, pad = 0.9, turn = 0, mood = 'calm', wide = 4.6 }: Slide = {}): void {
  p.at(x, y, { turn }, () => {
    for (const side of [-1, 1]) {
      p.box(side * (open + 0.38), reach / 2 - pad / 4, 0.36, reach + pad / 2, { fill: 'shell', round: 0.08 });
      p.box(side * (open + 0.12), 0, 0.24, pad, { fill: 'rubber', round: 0.05, thick: 0.05 });
      p.box(side * (open + 0.38), reach - 0.1, 0.8, 0.4, { fill: 'steel', round: 0.08 });
    }
    palm(p, 0, reach, wide, mood);
  });
}

interface Swing { length?: number; fit?: number; pad?: number; mood?: Mood }
/** Two fingers on hinges. `angle` is how far each swings out from upright, in radians; at 0 the pads are `fit` apart. x, y is between the hinges. */
export function swingHand(p: Pen, x: number, y: number, angle: number, { length = 3.4, fit = 1, pad = 1, mood = 'calm' }: Swing = {}): void {
  const hinge = fit / 2 + 0.5;
  palm(p, x, y - 0.1, 2 * hinge + 1, mood);
  for (const side of [-1, 1]) {
    p.at(x + side * hinge, y, { turn: side * angle }, () => {
      p.box(0, -length / 2, 0.36, length, { fill: 'shell', round: 0.1 });
      p.box(-side * 0.36, pad / 2 - length, 0.28, pad, { fill: 'rubber', round: 0.05, thick: 0.05 });
    });
    p.disc(x + side * hinge, y, 0.32, { fill: 'steel' });
    p.disc(x + side * hinge, y, 0.1, { fill: 'graphite', thick: 0 });
  }
}

/** A bottle that stands on x, y. */
export function bottle(p: Pen, x: number, y: number, { fill = 'mint' as Paint, size = 1, turn = 0 } = {}): void {
  p.at(x, y, { turn, scale: size }, () => {
    p.box(0, 2.15, 0.46, 0.4, { fill: 'graphite', round: 0.06 });
    p.box(0, 1, 1, 2, { fill, round: 0.22 });
  });
}

/** A wheel from above, with its white mark. */
export function disc(p: Pen, x: number, y: number, r: number, turn = 0, fill: Paint = 'brass'): void {
  p.disc(x, y, r, { fill });
  p.disc(x, y, r * 0.3, { fill: 'graphite', thick: 0.03 });
  p.disc(x + r * 0.68 * Math.cos(turn), y + r * 0.68 * Math.sin(turn), r * 0.11, { fill: 'white', thick: 0 });
}

const LINKS = [1.9, 1.5, 1.2], THICK = 0.23, STEP = 0.01;
export type Round = readonly [x: number, y: number, r: number];
interface Spot { at: P; into: P }
/** `spots` has, for each of the three parts, where it touches and the way it pushes, or nothing. */
export interface Finger { points: P[]; spots: (Spot | undefined)[] }

/** The nearest of the round things to the line from `a` to `b`: how near, and where. The joint at `a` itself does not count. */
function nearest(a: P, b: P, things: readonly Round[]): { gap: number; spot: Spot } {
  let gap = Infinity, spot: Spot = { at: a, into: [0, 0] };
  for (const [x, y, r] of things) {
    const dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0.25);
    const ax = a[0] + k * dx - x, ay = a[1] + k * dy - y, far = Math.hypot(ax, ay);
    if (far - r >= gap) continue;
    gap = far - r;
    spot = { at: [x + (ax / far) * r, y + (ay / far) * r], into: [-ax / far, -ay / far] };
  }
  return { gap, spot };
}

/**
 * One finger that a cable bends by `cable` radians in all. The first joint takes them until its part touches, then the next.
 * `side` is 1 for the right finger. With `free` false the outer joints stay straight.
 */
export function wrap(base: P, side: number, cable: number, things: readonly Round[], { free = true, spread = 0.6 } = {}): Finger {
  const points: P[] = [base], spots: (Spot | undefined)[] = [undefined, undefined, undefined], lengths = free ? LINKS : [LINKS[0] + LINKS[1] + LINKS[2]];
  const end = (from: P, angle: number, length: number): P => [from[0] + side * length * Math.sin(angle), from[1] - length * Math.cos(angle)];
  let left = cable, a = spread; // from straight down, outwards
  lengths.forEach((length, i) => {
    const from = points[points.length - 1];
    let bent = 0, near = nearest(from, end(from, a, length), things);
    while (near.gap > THICK && left > 0 && bent < 1.5) {
      a -= STEP;
      left -= STEP;
      bent += STEP;
      near = nearest(from, end(from, a, length), things);
    }
    if (near.gap <= THICK) spots[free ? i : 1] = near.spot;
    if (free) points.push(end(from, a, length));
    else points.push(end(from, a, LINKS[0]), end(from, a, LINKS[0] + LINKS[1]), end(from, a, length));
  });
  return { points, spots };
}

/** Draws it. Parts that touch glow in the colour of force, as in the game. */
export function finger(p: Pen, { points, spots }: Finger): void {
  for (let i = 0; i < 3; i++) p.bar(points[i], points[i + 1], 2 * THICK, { fill: spots[i] ? 'force' : i === 2 ? 'mint' : 'shell' });
  for (let i = 0; i < 3; i++) p.disc(...points[i], 0.29, { fill: 'steel' });
}

/** The spray bottle of the game from the front, on x, y. `pull` from 0 to 1 moves the trigger. */
export function sprayer(p: Pen, x: number, y: number, pull = 0): void {
  p.bar([x + 0.75, y + 4.5], [x + 1.6 - 0.75 * pull, y + 2.95 - 0.1 * pull], 0.3, { fill: 'player' });
  p.box(x, y + 1.05, 2.3, 2.1, { fill: 'sky', round: 0.35 });
  p.box(x, y + 3, 0.95, 2.4, { fill: 'shell', round: 0.1 });
  p.box(x + 0.25, y + 4.65, 2.1, 0.75, { fill: 'rose', round: 0.2 });
  p.box(x + 1.45, y + 4.7, 0.35, 0.36, { fill: 'graphite', round: 0.06 });
}

/** The fingers that pass in front of the bottle, with the palm left of it. `hold` closes three, `index` pulls the trigger. */
export function handInFront(p: Pen, x: number, y: number, hold: number, index: number): void {
  p.box(x - 1.05, y + 3.1, 0.8, 3, { fill: 'graphite', round: 0.25 });
  p.bar([x - 1.5, y + 4.6], [x - 1.5, y + 5.9], 0.5, { fill: 'steel' });
  for (let i = 0; i < 4; i++) {
    const high = y + 3.75 - i * 0.62, reach = i === 0 ? 2.7 - 0.65 * index : 2.4 - 0.5 * hold, tip = x - 1 + reach;
    p.bar([x - 1, high], [tip - 0.65, high], 0.5, { fill: 'shell' });
    p.bar([tip - 0.65, high], [tip, high], 0.5, { fill: i > 0 && hold > 0.9 ? 'force' : 'mint' });
    p.disc(x - 1, high, 0.29, { fill: 'steel' });
    p.disc(tip - 0.65, high, 0.18, { fill: 'steel', thick: 0.03 });
  }
}
