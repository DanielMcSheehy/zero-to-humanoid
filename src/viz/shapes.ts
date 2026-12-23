import { BufferAttribute, BufferGeometry, CapsuleGeometry, LatheGeometry, SphereGeometry, Vector2 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** A box with soft edges that catch the light. Half sizes, like MuJoCo. */
export function softBox(x: number, y: number, z: number): BufferGeometry {
  const radius = Math.min(0.012, Math.min(x, y, z) * 0.45);
  return new RoundedBoxGeometry(2 * x, 2 * y, 2 * z, 3, radius);
}

/** How many sides a circle of this radius (in metres) needs to look round: 16 at 8 mm, 40 from 5 cm on. */
const sides = (r: number) => Math.max(16, Math.min(40, 4 * Math.round(10 * Math.sqrt(r / 0.05))));

/** A cylinder along z with a small chamfer. */
export function softCylinder(r: number, h: number, segments = sides(r)): BufferGeometry {
  const b = Math.min(0.006, r * 0.3, h * 0.45), e = b * 0.15;
  const half = [[0, h], [r - b - e, h], [r - b, h], [r - b * 0.3, h - b * 0.3], [r, h - b], [r, h - b - e]];
  const profile = [...half.map(([x, y]) => new Vector2(x, -y)), ...half.reverse().map(([x, y]) => new Vector2(x, y))];
  return new LatheGeometry(profile, segments).rotateX(Math.PI / 2);
}

export const capsule = (r: number, h: number) => new CapsuleGeometry(r, 2 * h, Math.min(8, sides(r) / 4), Math.min(28, sides(r))).rotateX(Math.PI / 2);
export const ellipsoid = (x: number, y: number, z: number, n = sides(Math.max(x, y, z))) => new SphereGeometry(1, n, 0.7 * n).rotateX(Math.PI / 2).scale(x, y, z);

export function triangles(position: Float32Array, index: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A coil of unit length along z, to stretch between two points. */
export function coil(turns: number, radius: number, wire: number): BufferGeometry {
  const steps = turns * 14, sides = 6;
  const position = new Float32Array((steps + 1) * sides * 3), index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = t * turns * 2 * Math.PI, r = radius * Math.min(1, 12 * t, 12 * (1 - t));
    for (let j = 0; j < sides; j++) {
      const b = (j / sides) * 2 * Math.PI, k = 3 * (i * sides + j);
      position.set([(r + wire * Math.cos(b)) * Math.cos(a), (r + wire * Math.cos(b)) * Math.sin(a), t + wire * Math.sin(b)], k);
      if (i < steps) {
        const p = i * sides + j, q = i * sides + ((j + 1) % sides);
        index.push(p, p + sides, q, q, p + sides, q + sides);
      }
    }
  }
  return triangles(position, index);
}
