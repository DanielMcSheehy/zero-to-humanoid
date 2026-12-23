import { Quaternion, Vector3 } from 'three';
import type { Sim } from '@kit';

/** Shared by the arms with closed chains and the polar arm. */
export const DEG = Math.PI / 180;
export type Triple = readonly [x: number, y: number, z: number];

/** `now`, moved towards `to` by at most `by`. */
export const ramp = (now: number, to: number, by: number): number => now + Math.max(-by, Math.min(by, to - now));
export const text = (p: Triple): string => p.map((n) => n.toFixed(5)).join(' ');
export const add = (a: Triple, b: Triple, k = 1): Triple => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];

/** No contacts unless a geom asks for them. */
export const GHOST = '<default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>';

/** A round bar between two points of a body. It touches nothing. */
export const bar = (a: Triple, b: Triple, size: number, material: string, mass: number): string =>
  `<geom class="ghost" type="capsule" size="${size}" fromto="${text(a)} ${text(b)}" mass="${mass}" material="${material}"/>`;
/** A pin that points at the player. */
export const pin = (at: Triple, size = 0.016, half = 0.03, material = 'graphite'): string =>
  `<geom class="ghost" type="cylinder" size="${size} ${half}" pos="${text(at)}" euler="90 0 0" mass=".01" material="${material}"/>`;

export interface Clamp { readonly active: boolean; close(): void; open(): void }
/**
 * A named weld between two bodies that holds them as they are when it closes. Not `sim.equality().active`:
 * that counts 11 numbers per constraint in `eq_data`, and MuJoCo 4.2 has 12.
 */
export function clamp(sim: Sim, name: string): Clamp {
  const { id } = sim.equality(name), a = sim.model.eq_obj1id[id], b = sim.model.eq_obj2id[id];
  const back = new Quaternion(), turn = new Quaternion(), offset = new Vector3();
  const read = (out: Quaternion, body: number) => {
    const { xquat } = sim.data, i = 4 * body;
    return out.set(xquat[i + 1], xquat[i + 2], xquat[i + 3], xquat[i]);
  };
  return {
    get active() { return sim.data.eq_active[id] === 1; },
    open() { sim.data.eq_active[id] = 0; },
    close() {
      const { eq_data } = sim.model, { xpos } = sim.data, k = (eq_data.length / sim.model.eq_type.length) * id;
      read(back, a).invert();
      offset.set(xpos[3 * b] - xpos[3 * a], xpos[3 * b + 1] - xpos[3 * a + 1], xpos[3 * b + 2] - xpos[3 * a + 2]).applyQuaternion(back);
      read(turn, b).premultiply(back);
      eq_data[k] = eq_data[k + 1] = eq_data[k + 2] = 0;
      eq_data[k + 3] = offset.x;
      eq_data[k + 4] = offset.y;
      eq_data[k + 5] = offset.z;
      eq_data[k + 6] = turn.w;
      eq_data[k + 7] = turn.x;
      eq_data[k + 8] = turn.y;
      eq_data[k + 9] = turn.z;
      sim.data.eq_active[id] = 1;
    },
  };
}
