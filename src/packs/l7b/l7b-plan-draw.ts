import { CircleGeometry, Color, CylinderGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RingGeometry, Vector3 } from 'three';
import { QUANTITY } from '@kit';
import type { Quantity, Zone } from '@kit';
import type { GridMap, Spot } from './l7b-plan-map.ts';

/** Pass these to `viz.add()`. Both draw everything they hold in one call to the graphics card. */

const GONE = new Matrix4().makeScale(0, 0, 0);

/** One flat square per map cell, to colour what a planner has looked at. */
export class Tiles extends InstancedMesh<PlaneGeometry, MeshBasicMaterial> {
  private readonly map: GridMap;
  private readonly tint = new Color();
  private readonly m = new Matrix4();

  constructor(map: GridMap, z = 0.003, opacity = 0.75) {
    super(new PlaneGeometry(map.cell * 0.9, map.cell * 0.9), new MeshBasicMaterial({ transparent: true, opacity, depthWrite: false }), map.size);
    this.map = map;
    this.position.z = z;
    this.frustumCulled = false;
    this.renderOrder = 1;
    for (let i = 0; i < map.size; i++) this.setColorAt(i, this.tint.setHex(0xffffff));
    this.wipe();
  }

  /** `size` is the share of the cell that the square covers. */
  paint(i: number, color: number, size = 1): void {
    this.setMatrixAt(i, this.m.makeScale(size, size, 1).setPosition(this.map.x(i), this.map.y(i), 0));
    this.setColorAt(i, this.tint.setHex(color));
    this.instanceMatrix.needsUpdate = this.instanceColor!.needsUpdate = true;
  }

  wipe(): void {
    for (let i = 0; i < this.count; i++) this.setMatrixAt(i, GONE);
    this.instanceMatrix.needsUpdate = true;
  }
}

/** Many straight bars of one colour just above the floor: the branches of a tree, or a path. */
export class Bars extends InstancedMesh<CylinderGeometry, MeshStandardMaterial> {
  private readonly m = new Matrix4();
  private readonly mid = new Vector3();
  private readonly dir = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly width: number;
  private readonly z: number;

  constructor(max: number, color: Quantity, width = 0.005, z = 0.008) {
    const paint = { color: QUANTITY[color], emissive: QUANTITY[color], emissiveIntensity: 0.3, roughness: 0.5 };
    super(new CylinderGeometry(1, 1, 1, 8), new MeshStandardMaterial(paint), max);
    this.width = width;
    this.z = z;
    this.frustumCulled = false;
    this.wipe();
  }

  set(i: number, a: Readonly<Spot>, b: Readonly<Spot>, width = this.width): void {
    const { m, mid, dir, size, turn } = this;
    const length = dir.set(b.x - a.x, b.y - a.y, 0).length();
    if (length < 1e-6) return this.hide(i);
    turn.setFromUnitVectors(UP, dir.divideScalar(length));
    this.setMatrixAt(i, m.compose(mid.set((a.x + b.x) / 2, (a.y + b.y) / 2, this.z), turn, size.set(width, length + width, width)));
    this.instanceMatrix.needsUpdate = true;
  }

  /** Draws a whole path, one bar per leg. */
  path(spots: readonly Readonly<Spot>[]): void {
    this.wipe();
    for (let i = 1; i < spots.length; i++) this.set(i - 1, spots[i - 1], spots[i]);
  }

  hide(i: number): void {
    this.setMatrixAt(i, GONE);
    this.instanceMatrix.needsUpdate = true;
  }

  wipe(): void {
    for (let i = 0; i < this.count; i++) this.setMatrixAt(i, GONE);
    this.instanceMatrix.needsUpdate = true;
  }
}
const UP = new Vector3(0, 1, 0); // three.js cylinders stand along y

/** Puts a white target under a round goal zone that stands on the floor: green alone is lost on the green mat of this level. */
export function goalMark(zone: Zone, radius: number, half = 0.03): Zone {
  const plate = (shape: CircleGeometry | RingGeometry, color: number, up: number) => {
    const mesh = new Mesh(shape, new MeshBasicMaterial({ color }));
    mesh.position.z = up - half;
    zone.object.add(mesh);
  };
  plate(new CircleGeometry(radius, 40), 0xffffff, 0.0032);
  plate(new RingGeometry(radius * 0.72, radius, 40), QUANTITY.goal, 0.0036);
  return zone;
}
