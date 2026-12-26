import type { P, Pen } from '@lesson';

/** The bend of one joint: a dashed line straight on, and an arc from there to the next link. */
export function bend(p: Pen, at: P, from: number, by: number, r = 1.05, color: 'signal' | 'danger' = 'signal'): void {
  p.line([at, [at[0] + (r + 0.6) * Math.cos(from), at[1] + (r + 0.6) * Math.sin(from)]], 'white', { width: 0.08, dash: true });
  p.twist(...at, r, from, by, color, { width: 0.14 });
}
