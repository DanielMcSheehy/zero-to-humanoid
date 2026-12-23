import { DoubleSide, DynamicDrawUsage, Euler, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3, Color } from 'three';
import type { Object3D } from 'three';

const COUNT = 260, LIFE = 5.5, FLOATS = 11;
const COLORS = [0xffc21a, 0xff6a13, 0x1fae63, 0x1487ff, 0x8a4dff, 0xf0479a, 0xffffff];

/** Paper confetti in the scene itself: it catches the light, casts shadows and lands on the mat. */
export class Confetti {
  readonly mesh: InstancedMesh;
  /** Per piece: position, velocity, angles, spin, size. */
  private readonly p = new Float32Array(COUNT * FLOATS);
  private readonly unit: number;
  private age = 0;
  private readonly m = new Matrix4();
  private readonly at = new Vector3();
  private readonly turn = new Euler();
  private readonly quat = new Quaternion();
  private readonly size = new Vector3();

  /** `unit` is the size of the scene in metres: how high the pieces fly. */
  constructor(parent: Object3D, center: Vector3, unit: number) {
    this.unit = unit;
    this.mesh = new InstancedMesh(new PlaneGeometry(1, 0.62), new MeshStandardMaterial({ side: DoubleSide, roughness: 0.55 }), COUNT);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    const color = new Color(), { p } = this;
    for (let i = 0; i < COUNT; i++) {
      const o = i * FLOATS, side = i % 2 ? 1 : -1, a = Math.random() * 2 * Math.PI, out = Math.random();
      p[o] = center.x + side * unit * 0.8;
      p[o + 1] = center.y + (Math.random() - 0.5) * unit * 0.1;
      p[o + 2] = 0.02 * unit;
      p[o + 3] = unit * (-side * Math.random() * 1.7 + Math.cos(a) * out * 0.6);
      p[o + 4] = unit * Math.sin(a) * out;
      p[o + 5] = unit * (1.9 + Math.random() * 2.2);
      p[o + 6] = Math.random() * 6;
      p[o + 7] = Math.random() * 6;
      p[o + 8] = (Math.random() - 0.5) * 16;
      p[o + 9] = (Math.random() - 0.5) * 16;
      p[o + 10] = unit * (0.03 + Math.random() * 0.02);
      this.mesh.setColorAt(i, color.setHex(COLORS[i % COLORS.length]));
    }
    this.move(0);
    parent.add(this.mesh);
  }

  /** Returns false when it is over. */
  move(dt: number): boolean {
    const { p, unit, m, at, turn, quat, size } = this;
    this.age += dt;
    const g = 2.5 * unit, drag = Math.exp(-1.8 * dt), shrink = Math.min(1, Math.max(0, (LIFE - this.age) / 0.6));
    for (let i = 0; i < COUNT; i++) {
      const o = i * FLOATS;
      p[o + 5] = (p[o + 5] - g * dt) * drag;
      p[o + 3] *= drag;
      p[o + 4] *= drag;
      const floor = 0.002 + (i % 7) * 0.0002;
      if (p[o + 2] > floor || p[o + 5] > 0) {
        p[o] += (p[o + 3] + Math.sin(this.age * 5 + i) * unit * 0.07) * dt;
        p[o + 1] += p[o + 4] * dt;
        p[o + 2] += p[o + 5] * dt;
        p[o + 6] += p[o + 8] * dt;
        p[o + 7] += p[o + 9] * dt;
      }
      if (p[o + 2] <= floor && p[o + 5] <= 0) {
        p[o + 2] = floor;
        p[o + 6] = p[o + 7] = 0;
      }
      size.setScalar(p[o + 10] * shrink);
      this.mesh.setMatrixAt(i, m.compose(at.set(p[o], p[o + 1], p[o + 2]), quat.setFromEuler(turn.set(p[o + 6], p[o + 7], i)), size));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    return this.age < LIFE;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
    this.mesh.dispose();
  }
}
