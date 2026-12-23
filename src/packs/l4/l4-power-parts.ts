import { CylinderGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { QUANTITY } from '@kit';
import type { Context, Quantity } from '@kit';

type Viz = Context<{}>['viz'];
export type Path = readonly (readonly [x: number, y: number, z: number])[];

/** For the parts of a machine that are only there to be looked at: `class="art"`. */
export const ART = '<default><default class="art"><geom contype="0" conaffinity="0" mass=".01"/></default></default>';

/** A copper wire along a path, as MJCF geoms of class `art`. */
export function wire(path: Path, material = 'brass', r = 0.005): string {
  let xml = '';
  for (let i = 1; i < path.length; i++) xml += `<geom class="art" type="capsule" size="${r}" fromto="${path[i - 1].join(' ')} ${path[i].join(' ')}" material="${material}"/>`;
  return xml;
}

/** Beads of charge on a wire. They stand still without current and move along the path with it. */
export class Flow {
  private readonly mesh: InstancedMesh;
  private readonly path: Path;
  private readonly gap: number;
  private shift = 0;

  constructor(viz: Viz, path: Path, { gap = 0.055, size = 0.011, color = 'electric' as Quantity } = {}) {
    let total = 0;
    for (let i = 1; i < path.length; i++) total += span(path, i);
    const count = Math.max(1, Math.round(total / gap));
    this.path = path;
    this.gap = total / count;
    this.mesh = viz.add(new InstancedMesh(new SphereGeometry(size, 12, 8), new MeshStandardMaterial({ color: QUANTITY[color], emissive: QUANTITY[color], emissiveIntensity: 0.35, roughness: 0.4 }), count));
    this.mesh.frustumCulled = false;
    const one = new Matrix4();
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, one);
    this.draw();
  }
  /** Call in `step`: metres that the beads move, negative for backwards. */
  move(metres: number): void {
    this.shift = (((this.shift + metres) % this.gap) + this.gap) % this.gap;
  }
  /** Call in `frame`. */
  draw(): void {
    const { path, mesh } = this, { array } = mesh.instanceMatrix;
    let part = 1, before = 0, length = span(path, 1);
    for (let i = 0; i < mesh.count; i++) {
      const s = i * this.gap + this.shift;
      while (s > before + length && part < path.length - 1) {
        before += length;
        length = span(path, ++part);
      }
      const k = Math.min(1, (s - before) / length), a = path[part - 1], b = path[part];
      for (let axis = 0; axis < 3; axis++) array[16 * i + 12 + axis] = a[axis] + (b[axis] - a[axis]) * k;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}
const span = (path: Path, i: number) => Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]);

/** An upright column that shows how much charge something holds. */
export class Tank {
  readonly mesh: Mesh<CylinderGeometry, MeshStandardMaterial>;
  private readonly height: number;
  constructor(viz: Viz, x: number, y: number, z: number, radius: number, height: number, color: Quantity = 'electric') {
    this.height = height;
    this.mesh = viz.add(new Mesh(new CylinderGeometry(radius, radius, 1, 24).translate(0, 0.5, 0).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: QUANTITY[color], roughness: 0.4 })));
    this.mesh.position.set(x, y, z);
    this.set(1);
  }
  /** From 0, empty, to 1, full. */
  set(level: number, color?: number): void {
    this.mesh.scale.z = Math.max(0.01, level) * this.height;
    if (color !== undefined) this.mesh.material.color.setHex(color);
  }
}
