import { CylinderGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '@kit';

const UP = new Vector3(0, 1, 0);

/** A line through many points, drawn as one mesh. */
export class Path extends InstancedMesh<CylinderGeometry, MeshBasicMaterial> {
  private readonly most: number;
  private readonly mid = new Vector3();
  private readonly dir = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly m = new Matrix4();

  constructor(most: number, radius: number, color: number) {
    super(new CylinderGeometry(radius, radius, 1, 6), new MeshBasicMaterial({ color }), most);
    this.most = most;
    this.count = 0;
    this.frustumCulled = false;
  }

  empty(): void { this.count = 0; }

  /** Adds a piece from a to b. Full means the piece is left out. */
  piece(a: Vec3, b: Vec3): void {
    if (this.count === this.most) return;
    this.dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const long = Math.max(1e-6, this.dir.length());
    this.turn.setFromUnitVectors(UP, this.dir.divideScalar(long));
    this.mid.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    this.setMatrixAt(this.count++, this.m.compose(this.mid, this.turn, this.size.set(1, long, 1)));
    this.instanceMatrix.needsUpdate = true;
  }
}
