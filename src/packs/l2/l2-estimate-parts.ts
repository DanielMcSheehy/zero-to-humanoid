import { CircleGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Shape, ShapeGeometry, SphereGeometry } from 'three';
import { QUANTITY } from '@kit';
import type { Quantity } from '@kit';

/** Many equal marks in one draw call: flat discs on the ground, or small balls. */
export class Dots extends InstancedMesh {
  private readonly m = new Matrix4();

  constructor(count: number, radius: number, color: Quantity, { flat = false, opacity = 1 } = {}) {
    super(
      flat ? new CircleGeometry(radius, 10) : new SphereGeometry(radius, 14, 10),
      new MeshBasicMaterial({ color: QUANTITY[color], transparent: opacity < 1, opacity, depthWrite: opacity === 1 }),
      count,
    );
    this.instanceMatrix.setUsage(DynamicDrawUsage);
    this.frustumCulled = false;
    for (let i = 0; i < count; i++) this.put(i, 0, 0, 0, 0);
  }

  put(i: number, x: number, y: number, z: number, scale = 1): void {
    this.setMatrixAt(i, this.m.makeScale(scale, scale, scale).setPosition(x, y, z));
    this.instanceMatrix.needsUpdate = true;
  }
}

/** A filled bell curve in the x-z plane with spread 1 and height 1. Scale x by the spread and z by the height. */
export function bell(color: Quantity, opacity: number): Mesh {
  const shape = new Shape().moveTo(-3, 0);
  for (let i = 0; i <= 60; i++) {
    const x = -3 + i / 10;
    shape.lineTo(x, Math.exp((-x * x) / 2));
  }
  const geometry = new ShapeGeometry(shape.lineTo(3, 0)).rotateX(Math.PI / 2);
  return new Mesh(geometry, new MeshBasicMaterial({ color: QUANTITY[color], transparent: true, opacity, depthWrite: false, side: 2 }));
}
