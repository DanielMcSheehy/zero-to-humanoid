import { BufferAttribute, BufferGeometry, CapsuleGeometry, LatheGeometry, SphereGeometry, Vector2 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** A box with soft edges that catch the light. Half sizes, like MuJoCo. */
export function softBox(x: number, y: number, z: number): BufferGeometry {
  const radius = Math.min(0.012, Math.min(x, y, z) * 0.45);
  return new RoundedBoxGeometry(2 * x, 2 * y, 2 * z, 3, radius);
}

/** A cylinder along z with a small chamfer. */
export function softCylinder(r: number, h: number, segments = 40): BufferGeometry {
  const b = Math.min(0.006, r * 0.3, h * 0.45), e = b * 0.15;
  const half = [[0, h], [r - b - e, h], [r - b, h], [r - b * 0.3, h - b * 0.3], [r, h - b], [r, h - b - e]];
  const profile = [...half.map(([x, y]) => new Vector2(x, -y)), ...half.reverse().map(([x, y]) => new Vector2(x, y))];
  return new LatheGeometry(profile, segments).rotateX(Math.PI / 2);
}

export const capsule = (r: number, h: number) => new CapsuleGeometry(r, 2 * h, 8, 28).rotateX(Math.PI / 2);
export const ellipsoid = (x: number, y: number, z: number) => new SphereGeometry(1, 40, 28).rotateX(Math.PI / 2).scale(x, y, z);

export function triangles(position: Float32Array, normal?: Float32Array): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  if (normal) g.setAttribute('normal', new BufferAttribute(normal, 3));
  else g.computeVertexNormals();
  return g;
}

/** A coil of unit length along z, to stretch between two points. */
export function coil(turns: number, radius: number, wire: number): BufferGeometry {
  const steps = turns * 14, sides = 6;
  const position = new Float32Array((steps + 1) * sides * 3), normal = new Float32Array(position.length), index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = t * turns * 2 * Math.PI, r = radius * Math.min(1, 12 * t, 12 * (1 - t));
    for (let j = 0; j < sides; j++) {
      const b = (j / sides) * 2 * Math.PI, k = 3 * (i * sides + j);
      normal.set([Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)], k);
      position.set([(r + wire * Math.cos(b)) * Math.cos(a), (r + wire * Math.cos(b)) * Math.sin(a), t + wire * Math.sin(b)], k);
      if (i < steps) {
        const p = i * sides + j, q = i * sides + ((j + 1) % sides);
        index.push(p, p + sides, q, q, p + sides, q + sides);
      }
    }
  }
  const g = triangles(position, normal);
  g.setIndex(index);
  return g;
}
