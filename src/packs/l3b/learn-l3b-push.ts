import type { P, Pen } from '@lesson';

/** Colour of a coil, as in the game: teal at +1, dark without current, white at -1. */
export function currentColor(k: number): string {
  const to = k > 0 ? [0, 0xa8, 0x96] : [0xf5, 0xf6, 0xfa], a = Math.min(1, Math.abs(k));
  return `#${[0x34, 0x3b, 0x52].map((dark, i) => Math.round(dark * (1 - a) + to[i] * a).toString(16).padStart(2, '0')).join('')}`;
}

interface Tube { w: number; h: number; piston: number; fluid: string; rod?: number; rodWidth?: number; thick?: number }
/** A standing cylinder, cut open. x is its middle, y its inner bottom, `piston` the height of what is trapped below. `rod` is the length above the piston. */
export function tube(p: Pen, x: number, y: number, { w, h, piston, fluid, rod = 0, rodWidth = w * 0.3, thick = 0.5 }: Tube): void {
  const wall = 0.2;
  p.box(x, y + h / 2, w, h, { fill: '#e6ebf2', thick: 0, round: 0.05 });
  p.box(x, y + piston / 2, w, piston, { fill: fluid, thick: 0, round: 0.02 });
  if (rod > 0) p.box(x, y + piston + thick + rod / 2, rodWidth, rod, { fill: 'steel', round: 0.05, thick: 0.03 });
  p.box(x, y + piston + thick / 2, w - 0.04, thick, { fill: 'graphite', round: 0.08, thick: 0.03 });
  for (const side of [-1, 1]) p.box(x + side * (w / 2 + wall / 2), y + h / 2, wall, h + wall, { fill: 'steel', round: 0.06, thick: 0.05 });
  p.box(x, y - wall / 2, w + 2 * wall, wall, { fill: 'steel', round: 0.06, thick: 0.05 });
}

export const OIL = '#e8b25a', AIR = '#cfe4f5';

/** An iron weight with a ring on top. x is its middle, y its foot. */
export function weight(p: Pen, x: number, y: number, w: number, h: number, text: string): void {
  p.arc(x, y + h + 0.12, 0.28, 0, Math.PI * 2, '#566080', { width: 0.14 });
  p.shape([[x - w / 2, y], [x + w / 2, y], [x + w * 0.4, y + h], [x - w * 0.4, y + h]], { fill: 'iron', round: 0.14 });
  p.text(text, x, y + h * 0.45, { size: 0.55, color: 'white' });
}

/** A round gauge. `share` from 0 to 1 turns the needle. */
export function dial(p: Pen, x: number, y: number, r: number, share: number, red = 2): void {
  const angle = (k: number) => (220 - 260 * k) * (Math.PI / 180), k = Math.min(1, Math.max(0, share));
  p.disc(x, y, r, { fill: 'graphite', thick: 0.08 });
  p.disc(x, y, r * 0.86, { fill: 'white', thick: 0 });
  p.arc(x, y, r * 0.68, angle(0), angle(Math.min(1, red)), 'force', { width: r * 0.12, alpha: 0.7 });
  if (red < 1) p.arc(x, y, r * 0.68, angle(red), angle(1), 'danger', { width: r * 0.16 });
  const tip: P = [x + r * 0.62 * Math.cos(angle(k)), y + r * 0.62 * Math.sin(angle(k))];
  p.line([[x, y], tip], 'ink', { width: r * 0.1 });
  p.disc(x, y, r * 0.13, { fill: 'graphite', thick: 0 });
}
