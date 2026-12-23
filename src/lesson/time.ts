/*
 * Helpers for pictures that are a pure function of time. `t` counts seconds from the start of the step.
 */
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** 0 before `from`, 1 after `to`, and a soft start and stop between them. */
export function ease(t: number, from: number, to: number): number {
  const k = clamp((t - from) / (to - from));
  return k * k * (3 - 2 * k);
}

/** 1 between `from` and `to`, fading in and out over `soft` seconds: for things that come and go. */
export const during = (t: number, from: number, to: number, soft = 0.3) => ease(t, from, from + soft) * (1 - ease(t, to - soft, to));

/** Soft motion through key values: `track(t, [[0, -3], [2, 1], [3, 1], [5, -3]])`. */
export function track(t: number, keys: readonly (readonly [time: number, value: number])[]): number {
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], ease(t, keys[i - 1][0], keys[i][0]));
  return keys[keys.length - 1][1];
}

/** Swings between 0 and 1 and back, once per `period`. */
export const swing = (t: number, period: number) => 0.5 - 0.5 * Math.cos((t / period) * TAU);

/** The same number between 0 and 1 for the same `i`, every time. */
export function chance(i: number, seed = 1): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(seed + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}
/** Noise number `i` with an average of 0 and a spread of 1, as from a real sensor. */
export const noise = (i: number, seed = 1) => Math.sqrt(-2 * Math.log(1 - chance(2 * i, seed))) * Math.cos(TAU * chance(2 * i + 1, seed));

/** A number for a label, with a real minus sign and never "-0". */
export const num = (value: number, digits = 0) => value.toFixed(digits).replace(/^-(0(?:\.0*)?)$/, '$1').replace('-', '\u2212');
