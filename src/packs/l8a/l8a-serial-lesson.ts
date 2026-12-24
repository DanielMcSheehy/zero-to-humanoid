import { BufferAttribute, BufferGeometry, DoubleSide, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial } from 'three';
import { arm, clamp } from '@lesson';
import type { P, Pen, Scene } from '@lesson';
import { QUANTITY } from '../../viz/palette.ts';

type Viz = Parameters<Scene['start']>[0]['viz'];

/** Where the elbow of two links is, on the way from `a` to `b`. `side` 1 is left of that way. The links must reach. */
export function elbowOf(a: P, b: P, l1: number, l2: number, side = 1): P {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
  const way = Math.atan2(dy, dx) + side * Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [a[0] + l1 * Math.cos(way), a[1] + l1 * Math.sin(way)];
}

export interface SixPose { shoulder: P; elbow: P; wrist: P; tip: P; a: number; b: number; c: number }
/**
 * The six-axis arm of the game from the side: 30 and 26 cm links, 20 cm from the wrist to the tip. `u` units are one metre.
 * Angles lean to the right from straight up, so a tool with `lean` 180 degrees points down. a, b, c: bend of shoulder, elbow, wrist.
 */
export function sixPose(shoulder: P, u: number, tip: P, lean: number, tool = 0.2): SixPose {
  const wrist: P = [tip[0] - u * tool * Math.sin(lean), tip[1] - u * tool * Math.cos(lean)];
  const elbow = elbowOf(shoulder, wrist, 0.3 * u, 0.26 * u);
  const a = Math.atan2(elbow[0] - shoulder[0], elbow[1] - shoulder[1]), ab = Math.atan2(wrist[0] - elbow[0], wrist[1] - elbow[1]);
  return { shoulder, elbow, wrist, tip, a, b: ab - a, c: lean - ab };
}
export function sixArm(p: Pen, { shoulder, elbow, wrist, tip }: SixPose, floor: number): void {
  p.box(shoulder[0], floor + 0.15, 2.1, 0.3, { fill: 'graphite' });
  p.box(shoulder[0], (shoulder[1] + floor) / 2, 1.1, shoulder[1] - floor, { fill: 'mint', round: 0.2 });
  p.bar(wrist, tip, 0.17, { fill: 'steel' });
  p.bar(wrist, [wrist[0] + 0.4 * (tip[0] - wrist[0]), wrist[1] + 0.4 * (tip[1] - wrist[1])], 0.4, { fill: 'shell' });
  p.disc(...tip, 0.2, { fill: 'brass', thick: 0.04 });
  arm(p, [shoulder, elbow, wrist], { width: 0.6 });
  p.disc(...wrist, 0.3, { fill: 'graphite' });
  p.disc(...wrist, 0.13, { fill: 'steel', thick: 0 });
}

/** The part of a volume that three motors can reach, as a see-through body. */
export interface Reach { set(map: (i: number, j: number, k: number, out: number[]) => void): void }
/** `map` turns three shares from 0 to 1, one per motor, into a point. Its box of shares becomes the body. */
export function reachBody(viz: Viz, opacity = 0.13): Reach {
  const n = 24, side = n + 1, index: number[] = [], shares: number[] = [];
  for (let face = 0; face < 6; face++) {
    const axis = face >> 1, start = face * side * side;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const s = [0, 0, 0];
      s[axis] = face & 1; s[(axis + 1) % 3] = i / n; s[(axis + 2) % 3] = j / n;
      shares.push(...s);
      if (i === n || j === n) continue;
      const at = start + i * side + j;
      index.push(at, at + 1, at + side, at + 1, at + side + 1, at + side);
    }
  }
  // Its twelve edges, as points of the same grid.
  const edges: number[] = [];
  for (let face = 0; face < 6; face++) for (let i = 0; i < n; i++) {
    const start = face * side * side;
    edges.push(start + i, start + i + 1, start + i * side, start + (i + 1) * side);
    if (face & 1) edges.push(start + n * side + i, start + n * side + i + 1, start + i * side + n, start + (i + 1) * side + n);
  }
  const place = new BufferAttribute(new Float32Array(shares.length), 3), geometry = new BufferGeometry();
  geometry.setAttribute('position', place).setIndex(index);
  const look = new MeshBasicMaterial({ color: QUANTITY.player, transparent: true, opacity, side: DoubleSide, depthWrite: false });
  const mesh = viz.add(new Mesh(geometry, look)), out = [0, 0, 0];
  const rim = viz.add(new LineSegments(new BufferGeometry().setAttribute('position', place).setIndex(edges), new LineBasicMaterial({ color: QUANTITY.player })));
  mesh.frustumCulled = rim.frustumCulled = false; // they change their shape
  return {
    set(map) {
      for (let i = 0; i < shares.length; i += 3) {
        map(shares[i], shares[i + 1], shares[i + 2], out);
        place.setXYZ(i / 3, out[0], out[1], out[2]);
      }
      place.needsUpdate = true;
    },
  };
}
