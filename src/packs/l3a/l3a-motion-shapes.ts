/** Flat machine parts for MJCF: cams, slotted wheels, saw teeth. */

export type Outline = readonly (readonly [x: number, y: number])[];

const mm = (n: number) => n.toFixed(5);

/** A point `r` from the middle at `deg` degrees, counter-clockwise from x. */
export const polar = (r: number, deg: number): [number, number] =>
  [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];

/**
 * A `<mesh>` asset: the outline (counter-clockwise) in the xy plane, `half` thick to both sides.
 * Every point of the outline must be visible from the middle point. MuJoCo collides with its convex hull.
 */
export function plate(name: string, outline: Outline, half: number, middle: readonly [number, number] = [0, 0]): string {
  const n = outline.length, vertex: string[] = [], face: string[] = [];
  const add = (x: number, y: number, z: number) => vertex.push(`${mm(x)} ${mm(y)} ${mm(z)}`);
  for (const z of [half, -half]) {
    for (const [x, y] of outline) add(x, y, z);
    add(...middle, z);
  }
  const under = n + 1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face.push(`${n} ${i} ${j}`, `${under + n} ${under + j} ${under + i}`, `${i} ${under + i} ${under + j}`, `${i} ${under + j} ${j}`);
  }
  return `<mesh name="${name}" vertex="${vertex.join(' ')}" face="${face.join(' ')}"/>`;
}

/** Invisible capsules along an outline, `r` thick and inside it: the surface that touches other parts. */
export function rim(outline: Outline, r: number, attributes: string, closed = true): string {
  let xml = '';
  for (let i = closed ? 0 : 1; i < outline.length; i++) {
    const [x0, y0] = outline.at(i - 1)!, [x1, y1] = outline[i];
    const k = 1 - r / Math.hypot(x0, y0), l = 1 - r / Math.hypot(x1, y1);
    xml += `<geom type="capsule" group="3" size="${r}" mass="0" fromto="${mm(x0 * k)} ${mm(y0 * k)} 0 ${mm(x1 * l)} ${mm(y1 * l)} 0" ${attributes}/>`;
  }
  return xml;
}
