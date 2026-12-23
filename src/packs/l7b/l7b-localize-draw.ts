import { CircleGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry } from 'three';
import { QUANTITY } from '@kit';
import type { Quantity } from '@kit';

/** Many equal marks in one draw call: balls, or flat discs. Pass it to `viz.add()`. */
export class Dots extends InstancedMesh {
  private readonly m = new Matrix4();

  constructor(max: number, radius: number, color: Quantity, { flat = false, opacity = 1, onTop = false } = {}) {
    super(flat ? new CircleGeometry(radius, 10) : new SphereGeometry(radius, 10, 8),
      new MeshBasicMaterial({ color: QUANTITY[color], transparent: true, opacity, depthWrite: !flat, depthTest: !onTop }), max);
    this.instanceMatrix.setUsage(DynamicDrawUsage);
    this.frustumCulled = false;
    this.renderOrder = onTop ? 4 : 3;
    this.wipe();
  }

  put(i: number, x: number, y: number, z: number, size = 1): void {
    this.setMatrixAt(i, this.m.makeScale(size, size, size).setPosition(x, y, z));
    this.instanceMatrix.needsUpdate = true;
  }

  wipe(): void { for (let i = 0; i < this.count; i++) this.put(i, 0, 0, 0, 0); }
}
