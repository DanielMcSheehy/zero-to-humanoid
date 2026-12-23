import { Vector3 } from 'three';

/** Shared by the linkage challenges. All of them move in the x-z plane, facing the player. */
export interface P2 { readonly x: number; readonly z: number }

/** No contacts unless a geom asks for them: linkage parts pass in front of each other. */
export const GHOST = '<default><geom contype="0" conaffinity="0"/></default>';

/** A round bar between two points of a body, at depth `y`. */
export function rod(a: P2, b: P2, y: number, material: string, mass = 0.05, size = 0.011): string {
  return `<geom type="capsule" size="${size}" fromto="${a.x} ${y} ${a.z} ${b.x} ${y} ${b.z}" mass="${mass}" material="${material}"/>`;
}

/** A pin that points at the player. */
export function pin(at: P2, y: number, half: number, material = 'graphite', size = 0.015): string {
  return `<geom type="cylinder" size="${size} ${half}" pos="${at.x} ${y} ${at.z}" euler="90 0 0" mass=".01" material="${material}"/>`;
}

/** Where two rods meet: `ra` from `a` and `rb` from `b`, on the right-hand side of the line from a to b. */
export function elbow(a: P2, b: P2, ra: number, rb: number): P2 {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  const along = (d * d + ra * ra - rb * rb) / (2 * d), side = Math.sqrt(ra * ra - along * along);
  return { x: a.x + (dx * along + dz * side) / d, z: a.z + (dz * along - dx * side) / d };
}

export const minus = (a: P2, b: P2): P2 => ({ x: a.x - b.x, z: a.z - b.z });
export const ZERO: P2 = { x: 0, z: 0 };
export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
