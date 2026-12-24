import { face, TAU } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

type Mood = 'happy' | 'calm' | 'worried' | 'dizzy';

/** The rover of level 7 from above, nose along `turn`, with its lidar on top. `size` is its length. */
export function topRover(p: Pen, [x, y]: P, turn: number, { size = 1, mood = 'calm' as Mood, fill = 'shell' as Paint } = {}): void {
  p.at(x, y, { turn, scale: size }, () => {
    for (const side of [-1, 1]) p.box(-0.08, side * 0.42, 0.42, 0.17, { fill: 'rubber', round: 0.06, thick: 0.04 });
    p.box(0, 0, 1, 0.68, { fill, round: 0.2, thick: 0.06 });
    p.disc(0.36, 0, 0.07, { fill: 'mint', thick: 0 });
  });
  face(p, x, y, 0.62 * size, mood);
}

export type Wall = readonly [P, P];
/** The four sides of a box. */
export function sides(x: number, y: number, hx: number, hy: number): Wall[] {
  const c: P[] = [[x - hx, y - hy], [x + hx, y - hy], [x + hx, y + hy], [x - hx, y + hy]];
  return c.map((a, i) => [a, c[(i + 1) % 4]] as const);
}
/** How far a lidar beam gets before it meets a wall. */
export function ray(walls: readonly Wall[], x: number, y: number, angle: number, reach = Infinity): number {
  const ux = Math.cos(angle), uy = Math.sin(angle);
  let near = reach;
  for (const [[ax, ay], [bx, by]] of walls) {
    const ex = bx - ax, ey = by - ay, cross = ux * ey - uy * ex;
    if (Math.abs(cross) < 1e-9) continue;
    const far = ((ax - x) * ey - (ay - y) * ex) / cross, k = ((ax - x) * uy - (ay - y) * ux) / cross;
    if (far > 0 && far < near && k >= 0 && k <= 1) near = far;
  }
  return near;
}
/** A whole turn of the lidar: metres per beam. */
export const scan = (walls: readonly Wall[], x: number, y: number, yaw: number, rays: number, reach = Infinity) => {
  const angles = Array.from({ length: rays }, (_, i) => (i / rays) * TAU);
  return { angles, ranges: angles.map((a) => ray(walls, x, y, yaw + a, reach)) };
};
