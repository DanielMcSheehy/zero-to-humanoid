import { Color, CylinderGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '@kit';

const UP = new Vector3(0, 1, 0);

/** Many straight pieces, each with its own colour, drawn as one mesh: curves, paths and fans of futures. */
export class Lines extends InstancedMesh<CylinderGeometry, MeshBasicMaterial> {
  private readonly most: number;
  private readonly mid = new Vector3();
  private readonly dir = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly m = new Matrix4();
  private readonly tone = new Color();

  constructor(most: number) {
    super(new CylinderGeometry(1, 1, 1, 6), new MeshBasicMaterial(), most);
    this.most = most;
    this.instanceMatrix.setUsage(DynamicDrawUsage);
    for (let i = 0; i < most; i++) this.setColorAt(i, this.tone);
    this.count = 0;
    this.frustumCulled = false;
  }

  empty(): void { this.count = 0; }

  /** Adds a piece from a to b. When it is full, the piece is left out. */
  piece(a: Vec3, b: Vec3, radius: number, color: number): void {
    if (this.count === this.most) return;
    const i = this.count++;
    this.dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const long = Math.max(1e-6, this.dir.length());
    this.turn.setFromUnitVectors(UP, this.dir.divideScalar(long));
    this.mid.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    this.setMatrixAt(i, this.m.compose(this.mid, this.turn, this.size.set(radius, long, radius)));
    this.setColorAt(i, this.tone.setHex(color));
    this.instanceMatrix.needsUpdate = true;
    this.instanceColor!.needsUpdate = true;
  }
}
