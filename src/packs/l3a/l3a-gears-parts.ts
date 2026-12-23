import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Mesh, MeshStandardMaterial, Path, Shape } from 'three';
import type { BodyRef, MaterialName } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';

/**
 * Drawn teeth for the machines of this batch. The physics only knows hinges with exact ratios.
 * Gears face the viewer (their axis is y). Angles count counter-clockwise as the viewer sees them,
 * and tooth 0 points right at angle 0.
 */
const TAU = 2 * Math.PI;

export const paintOf = (name: MaterialName) => {
  const { color, roughness, metalness } = MATERIALS[name];
  return new MeshStandardMaterial({ color, roughness, metalness });
};

export function solid(geometry: BufferGeometry, material: MaterialName): Mesh {
  const mesh = new Mesh(geometry, paintOf(material));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Tooth outline in the plane, with holes that make the turning visible. */
function outline(teeth: number, radius: number, holes: number): Shape {
  const module = (2 * radius) / teeth, tip = radius + 0.9 * module, root = radius - 1.1 * module, half = TAU / teeth / 4;
  const shape = new Shape();
  for (let i = 0; i < teeth; i++) {
    const mid = (i / teeth) * TAU;
    for (const [r, a] of [[root, -1.5], [radius, -0.95], [tip, -0.45], [tip, 0.45], [radius, 0.95], [root, 1.5]] as const) {
      const x = r * Math.cos(mid + a * half), y = r * Math.sin(mid + a * half);
      if (i === 0 && a === -1.5) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
  }
  shape.closePath();
  for (let i = 0; i < holes; i++) {
    const a = ((i + 0.5) / holes) * TAU, hole = new Path();
    hole.absarc(0.58 * root * Math.cos(a), 0.58 * root * Math.sin(a), Math.min(0.22 * root, (1.1 * root) / holes), 0, TAU, true);
    shape.holes.push(hole);
  }
  return shape;
}

export function gear(teeth: number, radius: number, width: number, material: MaterialName, holes = radius > 0.06 ? 5 : 3): Mesh {
  const geometry = new ExtrudeGeometry(outline(teeth, radius, holes), { depth: width, bevelEnabled: false, curveSegments: 10 });
  return solid(geometry.translate(0, 0, -width / 2).rotateX(Math.PI / 2), material);
}

/** Bevel gear around z: the wide face at z = 0, teeth narrowing towards the cone's tip at z = `apex`. */
export function bevelGear(teeth: number, radius: number, apex: number, material: MaterialName, holes = 0): Mesh {
  const geometry = new ExtrudeGeometry(outline(teeth, radius, holes), { depth: 1, bevelEnabled: false, curveSegments: 10 });
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = 0.32 * p.getZ(i);
    p.setXYZ(i, p.getX(i) * (1 - t), p.getY(i) * (1 - t), apex * t);
  }
  geometry.computeVertexNormals();
  return solid(geometry, material);
}

/** A straight toothed bar along x with its pitch line at z = 0 and a gap at x = 0. */
export function rack(length: number, pitch: number, width: number, material: MaterialName): Mesh {
  const module = pitch / Math.PI, n = Math.floor(length / pitch / 2), shape = new Shape();
  shape.moveTo(-(n + 0.25) * pitch, -3.2 * module);
  shape.lineTo((n + 0.25) * pitch, -3.2 * module);
  for (let i = n - 1; i >= -n; i--) {
    for (const [dx, z] of [[0.87, -1.1], [0.62, 0.9], [0.38, 0.9], [0.13, -1.1]] as const) shape.lineTo((i + dx) * pitch, z * module);
  }
  shape.lineTo(-(n + 0.25) * pitch, -1.1 * module);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  return solid(geometry.translate(0, 0, -width / 2).rotateX(Math.PI / 2), material);
}

/** A screw along x: one thread, `pitch` metres per turn, thread top at the bottom (-z) when x = 0 and unturned. */
export function worm(length: number, radius: number, pitch: number, material: MaterialName): Mesh {
  const along = Math.ceil((length / pitch) * 14), around = 40, position = new Float32Array(3 * (along + 1) * (around + 1)), index: number[] = [];
  const depth = 0.36 * pitch;
  for (let i = 0, k = 0; i <= along; i++) {
    const x = (i / along - 0.5) * length;
    for (let j = 0; j <= around; j++, k += 3) {
      const a = (j / around) * TAU, phase = Math.cos(TAU * (x / pitch) - a);
      const r = i === 0 || i === along ? 0 : radius + depth * Math.min(1, Math.max(-1, 1.6 * phase));
      position.set([x, -r * Math.sin(a), -r * Math.cos(a)], k);
      if (i < along && j < around) {
        const p = i * (around + 1) + j, q = p + around + 1;
        index.push(p, p + 1, q, q, p + 1, q + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3)).setIndex(index).computeVertexNormals();
  const mesh = solid(geometry, material);
  (mesh.material as MeshStandardMaterial).side = 2;
  return mesh;
}

export const follow = (mesh: Mesh, body: BodyRef) => {
  mesh.position.copy(body.pos);
  mesh.quaternion.copy(body.quat);
};
