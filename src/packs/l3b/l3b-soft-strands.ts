import { BufferAttribute, BufferGeometry, CylinderGeometry, DynamicDrawUsage, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { Vec3 } from '@kit';

const Z = new Vector3(0, 0, 1);
const dir = new Vector3(), end = new Vector3();

/** Turns and stretches a unit-long, z-aligned object so that it reaches from a to b. Returns the length. */
function reach(object: Mesh, a: Vec3, b: Vec3): number {
  object.position.set(a.x, a.y, a.z);
  dir.copy(end.set(b.x, b.y, b.z)).sub(object.position);
  const length = Math.max(1e-6, dir.length());
  object.quaternion.setFromUnitVectors(Z, dir.divideScalar(length));
  return length;
}

/** A straight wire or cable whose colour can change, for example with heat. */
export class Rod {
  readonly object: Mesh<BufferGeometry, MeshStandardMaterial>;
  constructor(radius: number, color: number, metalness = 0.6) {
    this.object = new Mesh(new CylinderGeometry(radius, radius, 1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5), new MeshStandardMaterial({ color, metalness, roughness: 0.4 }));
    this.object.castShadow = true;
  }
  set(a: Vec3, b: Vec3): void {
    this.object.scale.z = reach(this.object, a, b);
  }
}

export interface StrandsSpec {
  /** One entry per strand: which way it winds, and where it starts, in turns. */
  strands: readonly { way: 1 | -1; start: number }[];
  color: number;
  /** Points along each strand. */
  segments?: number;
  /** Radius at both ends as a share of the radius in the middle: 1 is a plain helix. */
  neck?: number;
}

const SIDES = 6;

/** Threads wound around a common axis: a braid, or two twisted strings. `set` reshapes them without allocating. */
export class Strands {
  readonly object: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly spec: StrandsSpec;
  private readonly segments: number;
  private readonly position: Float32Array;
  private readonly normal: Float32Array;

  constructor(spec: StrandsSpec) {
    this.spec = spec;
    this.segments = spec.segments ?? 60;
    const row = this.segments + 1, n = spec.strands.length * row * SIDES, index: number[] = [];
    this.position = new Float32Array(3 * n);
    this.normal = new Float32Array(3 * n);
    for (let s = 0; s < spec.strands.length; s++) {
      for (let i = 0; i < this.segments; i++) {
        for (let j = 0; j < SIDES; j++) {
          const p = (s * row + i) * SIDES + j, q = (s * row + i) * SIDES + ((j + 1) % SIDES);
          index.push(p, q, p + SIDES, q, q + SIDES, p + SIDES);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.position, 3).setUsage(DynamicDrawUsage));
    geometry.setAttribute('normal', new BufferAttribute(this.normal, 3).setUsage(DynamicDrawUsage));
    geometry.setIndex(index);
    this.object = new Mesh(geometry, new MeshStandardMaterial({ color: spec.color, roughness: 0.55 }));
    this.object.castShadow = true;
    this.object.frustumCulled = false;
  }

  /** `radius` is from the axis to the middle of a thread, `wire` the radius of the thread itself. */
  set(a: Vec3, b: Vec3, radius: number, wire: number, turns: number): void {
    const { strands, neck = 1 } = this.spec, { segments, position, normal } = this;
    const length = reach(this.object, a, b);
    let k = 0;
    for (let s = 0; s < strands.length; s++) {
      const { way, start } = strands[s], sweep = 2 * Math.PI * turns * way;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments, r = radius * bulge(t, neck), angle = 2 * Math.PI * start + sweep * t;
        const c = Math.cos(angle), d = Math.sin(angle);
        // The cross-section is spanned by the outward direction and the one square to it and to the thread.
        const along = Math.hypot(r * sweep, length), flat = length / along, up = (-r * sweep) / along;
        for (let j = 0; j < SIDES; j++, k += 3) {
          const u = Math.cos((2 * Math.PI * j) / SIDES), w = Math.sin((2 * Math.PI * j) / SIDES);
          normal[k] = u * c - w * flat * d;
          normal[k + 1] = u * d + w * flat * c;
          normal[k + 2] = w * up;
          position[k] = r * c + wire * normal[k];
          position[k + 1] = r * d + wire * normal[k + 1];
          position[k + 2] = length * t + wire * normal[k + 2];
        }
      }
    }
    const { attributes } = this.object.geometry;
    attributes.position.needsUpdate = attributes.normal.needsUpdate = true;
  }
}

/** Radius along a tube that is tied at both ends, as a share of its middle. */
export function bulge(t: number, neck: number): number {
  return neck + (1 - neck) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 6));
}
