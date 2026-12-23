import { Quaternion, Vector3 } from 'three';
import type { EqualityRef, Point, Sim } from '@kit';

const RAD = Math.PI / 180;

/** Which way a tool points. Tilt: 0 down, 90 level, 180 up. Turn: 0 to the right, 90 away from the viewer. Degrees. */
export function pointing(tilt: number, turn: number, out: Vector3): Vector3 {
  const s = Math.sin(tilt * RAD);
  return out.set(s * Math.cos(turn * RAD), s * Math.sin(turn * RAD), -Math.cos(tilt * RAD));
}

export const quatText = (q: Quaternion): string => `${q.w.toFixed(5)} ${q.x.toFixed(5)} ${q.y.toFixed(5)} ${q.z.toFixed(5)}`;

/** A round tube of flat walls, open at the top of its own z, with its floor at `pos`. */
export function tube(name: string, pos: Point, open: Vector3, inner: number, depth: number, material: string): string {
  const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), open), n = 10, wall = 0.004, r = inner + wall;
  let walls = '';
  for (let i = 0; i < n; i++) {
    const a = (360 / n) * i;
    walls += `<geom type="box" size="${wall} ${(r * Math.tan(Math.PI / n) + 0.002).toFixed(4)} ${depth / 2}" pos="${(r * Math.cos(a * RAD)).toFixed(4)} ${(r * Math.sin(a * RAD)).toFixed(4)} ${depth / 2}" euler="0 0 ${a}" material="${material}"/>`;
  }
  return `<body name="${name}" pos="${pos.join(' ')}" quat="${quatText(quat)}">
    <geom name="${name}_lamp" type="cylinder" size="${r + 0.012} .008" pos="0 0 -.008" material="graphite"/>${walls}
  </body>`;
}

const EQ_DATA = 12; // numbers per constraint in this MuJoCo build

/** Switches a weld on with its two bodies held exactly as they are now. Correct for any weld, not only the model's first. */
export function weldNow(sim: Sim, weld: EqualityRef, a: Vector3, aQuat: Quaternion, b: Vector3, bQuat: Quaternion): void {
  const { eq_data } = sim.model, at = EQ_DATA * weld.id, back = aQuat.clone().invert();
  const place = b.clone().sub(a).applyQuaternion(back), turn = back.multiply(bQuat);
  [0, 0, 0, place.x, place.y, place.z, turn.w, turn.x, turn.y, turn.z].forEach((x, i) => { eq_data[at + i] = x; });
  sim.data.eq_active[weld.id] = 1;
}
