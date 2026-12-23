import { Color, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Shape, ShapeGeometry, SphereGeometry, Vector3 } from 'three';

/** Pass these to `viz.add()`. Each draws everything it holds in one call to the graphics card. */

const UP = new Vector3(0, 0, 1), ONE = new Vector3(1, 1, 1);

/** Many small balls, each with its own colour. */
export class Dots extends InstancedMesh<SphereGeometry, MeshStandardMaterial> {
  private readonly m = new Matrix4();
  private readonly tint = new Color();

  constructor(max: number, radius: number) {
    super(new SphereGeometry(radius, 14, 10), new MeshStandardMaterial({ roughness: 0.5 }), max);
    this.frustumCulled = false;
    for (let i = 0; i < max; i++) this.setColorAt(i, this.tint.setHex(0xffffff));
    this.count = 0;
  }

  set(i: number, x: number, y: number, z: number, color: number): void {
    this.setMatrixAt(i, this.m.makeTranslation(x, y, z));
    this.setColorAt(i, this.tint.setHex(color));
    this.count = Math.max(this.count, i + 1);
    this.instanceMatrix.needsUpdate = this.instanceColor!.needsUpdate = true;
  }
}

/** Many flat arrows on the floor, one unit long before scaling, pointing along x and centred on their spot. */
export class Darts extends InstancedMesh<ShapeGeometry, MeshBasicMaterial> {
  private readonly m = new Matrix4();
  private readonly tint = new Color();
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  private readonly size = new Vector3();

  constructor(max: number, opacity = 0.8) {
    const shape = new Shape();
    shape.moveTo(-0.5, -0.09).lineTo(0.05, -0.09).lineTo(0.05, -0.27).lineTo(0.5, 0).lineTo(0.05, 0.27).lineTo(0.05, 0.09).lineTo(-0.5, 0.09);
    super(new ShapeGeometry(shape), new MeshBasicMaterial({ transparent: true, opacity, depthWrite: false }), max);
    this.frustumCulled = false;
    this.renderOrder = 1;
    for (let i = 0; i < max; i++) this.set(i, 0, 0, 0, 0, 0xffffff);
  }

  set(i: number, x: number, y: number, angle: number, length: number, color: number): void {
    this.size.copy(ONE).multiplyScalar(length);
    this.setMatrixAt(i, this.m.compose(this.at.set(x, y, 0.004), this.turn.setFromAxisAngle(UP, angle), this.size));
    this.setColorAt(i, this.tint.setHex(color));
    this.instanceMatrix.needsUpdate = this.instanceColor!.needsUpdate = true;
  }
}
