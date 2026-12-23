/** Shared by the arms with closed chains and the polar arm. */
export const DEG = Math.PI / 180;
export type Triple = readonly [x: number, y: number, z: number];

/** `now`, moved towards `to` by at most `by`. */
export const ramp = (now: number, to: number, by: number): number => now + Math.max(-by, Math.min(by, to - now));
export const text = (p: Triple): string => p.map((n) => n.toFixed(5)).join(' ');
export const add = (a: Triple, b: Triple, k = 1): Triple => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];

/** No contacts unless a geom asks for them. */
export const GHOST = '<default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>';

/** A round bar between two points of a body. It touches nothing. */
export const bar = (a: Triple, b: Triple, size: number, material: string, mass: number): string =>
  `<geom class="ghost" type="capsule" size="${size}" fromto="${text(a)} ${text(b)}" mass="${mass}" material="${material}"/>`;
/** A pin that points at the player. */
export const pin = (at: Triple, size = 0.016, half = 0.03, material = 'graphite'): string =>
  `<geom class="ghost" type="cylinder" size="${size} ${half}" pos="${text(at)}" euler="90 0 0" mass=".01" material="${material}"/>`;
