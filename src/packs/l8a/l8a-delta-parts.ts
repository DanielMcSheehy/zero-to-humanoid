/** The delta robot of the game and of its lesson, in metres and radians. Angles count down from level. */
import type { Vector3 } from 'three';
import { DEG } from './l8a-parallel-parts.ts';

export const TOP = 0.86; // height of the three motors
export const UPPER = 0.26, LOWER = 0.56, BASE_R = 0.12, HAND_R = 0.05;
/** Which way the back, the left and the right arm point. */
export const SIDES = [90, 210, 330].map((deg) => ({ c: Math.cos(deg * DEG), s: Math.sin(deg * DEG) }));

/** Angle of one motor for a hand at x, y, z. */
export function motorFor(i: number, x: number, y: number, z: number): number {
  const { c, s } = SIDES[i], out = x * c + y * s + HAND_R - BASE_R, side = y * c - x * s, down = TOP - z;
  const k = (out * out + side * side + down * down + UPPER * UPPER - LOWER * LOWER) / (2 * UPPER);
  return Math.atan2(down, out) - Math.acos(Math.min(1, k / Math.hypot(out, down)));
}

/** Where the hand is for three motor angles: the lower one of the two places that are one rod length from every elbow. */
export function handFor(back: number, left: number, right: number, hand: Vector3): Vector3 {
  // Elbows, moved inwards by the radius of the hand. Two differences of the three spheres give x and y for any z.
  const r0 = BASE_R - HAND_R + UPPER * Math.cos(back), r1 = BASE_R - HAND_R + UPPER * Math.cos(left), r2 = BASE_R - HAND_R + UPPER * Math.cos(right);
  const y0 = r0 * SIDES[0].s, z0 = TOP - UPPER * Math.sin(back), z1 = TOP - UPPER * Math.sin(left), z2 = TOP - UPPER * Math.sin(right);
  const x1 = r1 * SIDES[1].c, y1 = r1 * SIDES[1].s - y0, x2 = r2 * SIDES[2].c, y2 = r2 * SIDES[2].s - y0, det = x1 * y2 - x2 * y1;
  const from0 = r0 * r0 + z0 * z0, b1 = (r1 * r1 + z1 * z1 - from0) / 2, b2 = (r2 * r2 + z2 * z2 - from0) / 2, d1 = z1 - z0, d2 = z2 - z0;
  const px = (b1 * y2 - b2 * y1) / det, qx = (d2 * y1 - d1 * y2) / det, py = (x1 * b2 - x2 * b1) / det - y0, qy = (x2 * d1 - x1 * d2) / det;
  const a = qx * qx + qy * qy + 1, b = px * qx + py * qy - z0, c = px * px + py * py + z0 * z0 - LOWER * LOWER;
  const z = (-b - Math.sqrt(b * b - a * c)) / a;
  return hand.set(px + qx * z, py + y0 + qy * z, z);
}
