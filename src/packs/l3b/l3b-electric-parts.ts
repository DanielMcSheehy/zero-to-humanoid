import type { Context } from '@kit';

type Viz = Context<Record<never, never>>['viz'];

export const TURN = 2 * Math.PI;

/** Repeats MJCF `n` times around a circle. `part` gets the index and the angle in radians. */
export function around(n: number, part: (i: number, angle: number) => string): string {
  let xml = '';
  for (let i = 0; i < n; i++) xml += part(i, (i * TURN) / n);
  return xml;
}

const IDLE = 0x6b7080, LIVE = 0x00c9b0;
const mix = (share: number, shift: number) => Math.round(((IDLE >> shift) & 255) * (1 - share) + ((LIVE >> shift) & 255) * share) << shift;

/** Paints a coil: grey without current, glowing teal at full current. `share` may be negative. */
export function lightCoil(viz: Viz, geom: string, share: number): void {
  const k = Math.min(1, Math.abs(share));
  viz.tint(geom, mix(k, 16) | mix(k, 8) | mix(k, 0), 0.35 * k);
}
