/** Shared by the lessons of the arms whose motors hold one hand together. */
import { Quaternion, Vector3 } from 'three';
import type { P, Paint, Pen } from '@lesson';

/** A bar with a dark pin at both ends. */
export function link(p: Pen, a: P, b: P, fill: Paint, width: number): void {
  p.bar(a, b, width, { fill });
  for (const at of [a, b]) p.disc(...at, width * 0.34, { fill: 'graphite', thick: 0.02 });
}

/** Where two bars of the lengths `ra` and `rb` meet, on the left of the way from `a` to `b`. */
export function meet(a: P, b: P, ra: number, rb: number): P {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), along = (ra * ra - rb * rb + d * d) / (2 * d);
  const side = Math.sqrt(Math.max(0, ra * ra - along * along));
  return [a[0] + (dx * along - dy * side) / d, a[1] + (dy * along + dx * side) / d];
}

/** A rod for a 3D picture. `lay` puts it between two points. */
export const stick = (name: string, length: number, size: number, material: string): string =>
  `<body name="${name}" mocap="true"><geom type="capsule" size="${size}" fromto="0 0 0 0 0 ${length.toFixed(4)}" material="${material}"/></body>`;

const UP = new Vector3(0, 0, 1), way = new Vector3(), turn = new Quaternion();
/** Puts a `stick` at `from`, pointing to `to`. */
export function lay(body: { place(pos: Vector3, quat?: Quaternion): void }, from: Vector3, to: Vector3): void {
  body.place(from, turn.setFromUnitVectors(UP, way.copy(to).sub(from).normalize()));
}
