import { Color, InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry } from 'three';

/** Many small glowing balls that show through everything: sound, radar echoes, position fixes. */
export class Dots {
  readonly mesh: InstancedMesh<SphereGeometry, MeshBasicMaterial>;
  private readonly place = new Matrix4();
  private readonly color = new Color();

  constructor(count: number, radius: number, opacity = 1) {
    this.mesh = new InstancedMesh(new SphereGeometry(radius, 14, 10), new MeshBasicMaterial({ transparent: true, opacity, depthTest: false, toneMapped: false }), count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    for (let i = 0; i < count; i++) this.set(i, 0, 0, 0, 0, 0xffffff);
  }

  /** `size` 0 hides a dot; `flat` squeezes it along y. */
  set(i: number, x: number, y: number, z: number, size: number, color: number, flat = 1): void {
    this.mesh.setMatrixAt(i, this.place.makeScale(size, size * flat, size * Math.min(1, flat)).setPosition(x, y, z));
    this.mesh.setColorAt(i, this.color.setHex(color));
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
  }
}
