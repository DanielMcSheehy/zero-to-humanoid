import { MATERIALS } from '../viz/palette.ts';
import type { Look } from '../viz/palette.ts';

export interface BenchOptions {
  /** Physics step in seconds. Default 0.002. */
  timestep?: number;
  /** Default "0 0 -9.81". */
  gravity?: string;
  /** Default true: the mat at z = 0, a geom named "floor". */
  floor?: boolean;
  floorFriction?: number;
  /** MuJoCo workspace per challenge. Raise it only when MuJoCo reports a full arena. Default "4M". */
  memory?: string;
}

const materials = Object.entries<Look>(MATERIALS)
  .map(([name, m]) => `<material name="${name}" rgba="${[(m.color >> 16) & 255, (m.color >> 8) & 255, m.color & 255].map((c) => (c / 255).toFixed(3)).join(' ')} ${m.opacity ?? 1}"/>`)
  .join('');

/**
 * Wraps MJCF sections (`<worldbody>`, `<actuator>`, `<equality>`, ...) into a complete model with the
 * shared materials, a floor and sensible defaults. Angles in the XML are degrees, as MuJoCo defaults.
 */
export function bench(sections: string, options: BenchOptions = {}): string {
  const { timestep = 0.002, gravity = '0 0 -9.81', floor = true, floorFriction = 1, memory = '4M' } = options;
  return `<mujoco>
<option timestep="${timestep}" gravity="${gravity}" integrator="implicitfast"/>
<size memory="${memory}"/>
<asset>${materials}</asset>
${floor ? `<worldbody><geom name="floor" type="plane" size="0 0 1" friction="${floorFriction} 0.005 0.0001"/></worldbody>` : ''}
${sections}
</mujoco>`;
}
