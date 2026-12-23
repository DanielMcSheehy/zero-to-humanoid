import { InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry } from 'three';

const BEADS = 110;

/** A flat spiral spring around y: the inner end turns with the motor, the outer end with the arm. */
export class SpiralSpring {
  readonly object: InstancedMesh<SphereGeometry, MeshStandardMaterial>;
  private readonly m = new Matrix4();
  private readonly inner: number;
  private readonly outer: number;
  private readonly turns: number;

  constructor(inner: number, outer: number, turns: number) {
    this.inner = inner;
    this.outer = outer;
    this.turns = turns;
    this.object = new InstancedMesh(new SphereGeometry(1, 10, 8), new MeshStandardMaterial({ color: 0xb9c1cf, metalness: 0.5, roughness: 0.35 }), BEADS);
    this.object.frustumCulled = false;
  }

  /** Angles in radians, clockwise for the viewer. `thick` is the wire's radius. */
  set(x: number, y: number, z: number, motor: number, arm: number, thick: number): void {
    for (let i = 0; i < BEADS; i++) {
      const s = i / (BEADS - 1), r = this.inner + (this.outer - this.inner) * s;
      const a = motor + s * (this.turns * 2 * Math.PI + arm - motor);
      this.object.setMatrixAt(i, this.m.makeScale(thick, 0.012, thick).setPosition(x + r * Math.cos(a), y, z - r * Math.sin(a)));
    }
    this.object.instanceMatrix.needsUpdate = true;
  }
}
