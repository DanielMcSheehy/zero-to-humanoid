import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '@kit';

const Z = new Vector3(0, 0, 1);
const tube = (radius: number) => new CylinderGeometry(radius, radius, 1, 28).rotateX(Math.PI / 2).translate(0, 0, 0.5);

/** A hydraulic cylinder, drawn between two joints: a barrel of fixed length and a rod that slides out of it. */
export class CylinderVisual extends Group {
  private readonly rod: Mesh;
  private readonly paint: MeshStandardMaterial;
  private readonly length: number;
  private readonly dir = new Vector3();
  private readonly turn = new Quaternion();

  constructor(length: number, radius: number) {
    super();
    this.length = length;
    this.paint = new MeshStandardMaterial({ color: 0x565d70, roughness: 0.4, metalness: 0.3 });
    const steel = new MeshStandardMaterial({ color: 0xd5dbe6, roughness: 0.2, metalness: 0.85 });
    const barrel = new Mesh(tube(radius), this.paint), cap = new Mesh(tube(radius * 1.2), steel);
    this.rod = new Mesh(tube(radius * 0.5), steel);
    barrel.scale.z = length;
    cap.scale.z = 0.018;
    cap.position.z = length - 0.012;
    for (const part of [barrel, cap, this.rod]) part.castShadow = true;
    this.add(barrel, cap, this.rod);
  }

  /** Places the closed end at `a` and the end of the rod at `b`. */
  set(a: Vec3, b: Vec3, color: number): void {
    const far = this.dir.set(b.x - a.x, b.y - a.y, b.z - a.z).length();
    this.position.set(a.x, a.y, a.z);
    this.quaternion.copy(this.turn.setFromUnitVectors(Z, this.dir.divideScalar(far)));
    this.rod.position.z = this.length * 0.9;
    this.rod.scale.z = Math.max(0.01, far - this.length * 0.9);
    this.paint.color.setHex(color);
  }
}
