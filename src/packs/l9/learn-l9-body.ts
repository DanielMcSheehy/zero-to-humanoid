import { TAU, elbow, face } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { leg, weight } from '../l7a/learn-l7a-legs.ts';

/** The humanoid of the game for its lessons, in metres. Draw it inside `p.at(x, floor, { scale })`. */

export type Mood = Parameters<typeof face>[4];

/** Of the kit's humanoid: hip above the floor, thigh and shank, ankle above the sole, middle of all weight, kilograms. */
export const BODY = { hip: 0.595, bone: 0.28, ankle: 0.06, com: 0.75, kg: 36 } as const;
/** The game's battery and crate grow by this much for every kilogram, metres. */
const PACK = 0.016, CRATE = 0.019;

const THICK = 0.012, HEEL = 0.025; // the ankle sits this far behind the middle of the sole

export interface SideLook {
  /** Height of the hip: lower means bent knees. */
  hip?: number;
  /** Middles of the soles, near and far. */
  feet?: readonly [P, P];
  /** Radians that the trunk is turned, left is positive. */
  lean?: number;
  mood?: Mood;
  /** Colours of the knees, near and far. */
  knees?: readonly [Paint, Paint];
  /** Kilograms on its back and how full they are, and kilograms on its belly. */
  pack?: number;
  charge?: number;
  crate?: number;
  /** How far the near hand swings ahead. */
  swing?: number;
}

function shoe(p: Pen, x: number, y: number, long: number, fill: Paint): void {
  p.box(x, y + 0.014, long, 0.03, { fill: 'graphite', round: 0.01, thick: THICK });
  p.box(x, y + 0.036, long * 0.8, 0.026, { fill, round: 0.01, thick: 0 });
}

/** From its right side, walking to the right. `x` is the hip. */
export function humanoid(p: Pen, x: number, { hip = BODY.hip, feet = [[x + 0.02, 0], [x + 0.02, 0]], lean = 0, mood = 'calm', knees = ['graphite', 'graphite'], pack = 0, charge = 1, crate = 0, swing = 0 }: SideLook = {}): void {
  const top: P = [x, hip];
  const limb = ([fx, fy]: P, fill: Paint, knee: Paint) => {
    const ankle: P = [fx - HEEL, fy + BODY.ankle], [kx, ky] = elbow(top, ankle, BODY.bone, 1);
    shoe(p, fx, fy, 0.21, fill);
    leg(p, top, ankle, BODY.bone, { width: 0.075, fill });
    p.disc(kx, ky, 0.05, { fill: 'graphite', thick: THICK });
    p.disc(kx, ky, 0.036, { fill: knee, thick: 0 });
  };
  const arm = (hand: P, fill: Paint) => {
    const shoulder: P = [0, 0.42], middle = elbow(shoulder, hand, 0.19, -1);
    p.bar(shoulder, middle, 0.062, { fill, thick: THICK });
    p.bar(middle, hand, 0.052, { fill, thick: THICK });
    p.disc(...middle, 0.032, { fill: 'graphite', thick: 0 });
    p.disc(...hand, 0.034, { fill: 'sky', thick: 0 });
  };
  limb(feet[1], 'sky', knees[1]);
  p.at(x, hip, { turn: lean }, () => {
    arm([0.07 - swing, 0.07], 'sky');
    p.box(0, 0.075, 0.13, 0.1, { round: 0.03, thick: THICK });
    p.box(0, 0.15, 0.09, 0.05, { fill: 'graphite', round: 0.01, thick: 0 });
    p.box(-0.105, 0.33, 0.07, 0.22, { fill: 'graphite', round: 0.02, thick: THICK });
    p.box(0, 0.22, 0.145, 0.13, { round: 0.03, thick: THICK });
    p.box(0, 0.365, 0.17, 0.19, { round: 0.04, thick: THICK });
    p.box(0, 0.48, 0.055, 0.05, { fill: 'graphite', round: 0.01, thick: 0 });
    p.box(0, 0.58, 0.19, 0.155, { round: 0.04, thick: THICK });
    face(p, 0.012, 0.58, 0.15, mood, 0.4);
    if (pack > 0) backpack(p, -0.19, 0.34, pack, charge);
    if (crate > 0) p.box(0.15, 0.27, 0.1, CRATE * crate, { fill: 'wood', round: 0.012, thick: THICK });
  });
  limb(feet[0], 'shell', knees[0]);
  p.at(x, hip, { turn: lean }, () => arm([0.07 + swing, 0.07], 'shell'));
}

/** The battery on its back: as tall as it is heavy, and as full as its charge. */
export function backpack(p: Pen, x: number, y: number, kg: number, charge: number): void {
  const wide = 0.09, tall = PACK * kg, full = (tall - 0.004) * charge;
  p.box(x, y, wide, tall, { fill: '#cfe5e2', round: 0.012, thick: THICK });
  if (full > 0.002) p.box(x, y - (tall - full) / 2, wide - 0.012, full, { fill: charge < 0.2 ? 'danger' : 'electric', round: 0.008, thick: 0 });
}

/** Feet of a walk without end, seen from the hip, near and far. `phase` counts steps, `stride` is one step in metres. */
export function pace(phase: number, stride: number, lift = 0.07): readonly [P, P] {
  const n = Math.floor(phase), k = phase - n, soft = k * k * (3 - 2 * k);
  const air: P = [stride * (soft - 0.5) + 0.02, lift * Math.sin(Math.PI * k)], floor: P = [stride * (0.5 - k) + 0.02, 0];
  return n % 2 === 0 ? [air, floor] : [floor, air];
}

export interface FrontLook {
  /** Middles of the soles, left and right in the picture. */
  feet?: readonly [P, P];
  /** Radians that the trunk is turned, left is positive. */
  lean?: number;
  mood?: Mood;
  look?: number;
  hip?: number;
}

/** Half the way between its feet. */
export const HALF = 0.09;

/** From the front. `x` is the middle of its hips. */
export function facing(p: Pen, x: number, { feet = [[x - HALF, 0], [x + HALF, 0]], lean = 0, mood = 'calm', look = 0, hip = BODY.hip }: FrontLook = {}): void {
  feet.forEach(([fx, fy], i) => {
    const side = i ? 1 : -1, at: P = [x + side * HALF, hip], ankle: P = [fx, fy + BODY.ankle];
    const knee: P = [(at[0] + ankle[0]) / 2, (at[1] + ankle[1]) / 2];
    shoe(p, fx, fy, 0.1, 'shell');
    p.bar(at, ankle, 0.075, { fill: 'shell', thick: THICK });
    p.disc(...at, 0.044, { fill: 'graphite', thick: THICK });
    p.disc(...knee, 0.044, { fill: 'graphite', thick: THICK });
  });
  p.at(x, hip, { turn: lean }, () => {
    for (const side of [-1, 1]) {
      const shoulder: P = [side * 0.165, 0.42], middle: P = [side * 0.2, 0.24], hand: P = [side * 0.21, 0.06];
      p.bar(shoulder, middle, 0.062, { fill: 'shell', thick: THICK });
      p.bar(middle, hand, 0.052, { fill: 'shell', thick: THICK });
      p.disc(...middle, 0.032, { fill: 'graphite', thick: 0 });
      p.disc(...hand, 0.034, { fill: 'sky', thick: 0 });
      p.disc(...shoulder, 0.042, { fill: 'graphite', thick: 0 });
    }
    p.box(0, 0.075, 0.18, 0.1, { round: 0.03, thick: THICK });
    p.box(0, 0.15, 0.1, 0.05, { fill: 'graphite', round: 0.01, thick: 0 });
    p.box(0, 0.22, 0.21, 0.13, { round: 0.03, thick: THICK });
    p.box(0, 0.365, 0.26, 0.19, { round: 0.04, thick: THICK });
    p.box(0, 0.48, 0.06, 0.05, { fill: 'graphite', round: 0.01, thick: 0 });
    p.box(0, 0.58, 0.2, 0.155, { round: 0.04, thick: THICK });
    face(p, 0, 0.58, 0.165, mood, look);
  });
}

/** The chequered ball of the game, the middle of all weight, with its plumb line to the floor. */
export function plumb(p: Pen, x: number, y: number, color: Paint = 'signal'): void {
  p.line([[x, y], [x, 0]], color, { width: 0.01, dash: true });
  weight(p, x, y, 0.035);
}

/** The motor of the game cut open: six coils stand still around a rotor with eight magnets. `on` lights the coils. */
export function cutaway(p: Pen, x: number, y: number, r: number, turn: number, on: number, hot: Paint): void {
  p.disc(x, y, r, { fill: 'iron', thick: r * 0.06 });
  p.disc(x, y, r * 0.86, { fill: 'white', thick: 0 });
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6 + TAU / 4;
    p.at(x + r * 0.68 * Math.cos(a), y + r * 0.68 * Math.sin(a), { turn: a }, () => {
      p.fade(on, () => p.box(0, 0, r * 0.42, r * 0.5, { fill: 'electric', round: r * 0.08, thick: 0 }));
      p.box(0, 0, r * 0.26, r * 0.34, { fill: hot, round: r * 0.04, thick: r * 0.03 });
      for (const k of [-0.09, 0, 0.09]) p.line([[-r * 0.12, r * k], [r * 0.12, r * k]], 'ink', { width: r * 0.02, alpha: 0.35 });
    });
  }
  for (let i = 0; i < 8; i++) {
    const a = turn + (i * TAU) / 8;
    p.box(x + r * 0.36 * Math.cos(a), y + r * 0.36 * Math.sin(a), r * 0.12, r * 0.25, { fill: i % 2 ? 'rose' : 'sky', turn: a, round: r * 0.03, thick: r * 0.02 });
  }
  p.disc(x, y, r * 0.3, { fill: 'steel', thick: r * 0.02 });
}
