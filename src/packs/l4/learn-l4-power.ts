import type { Pen } from '@lesson';

/** Drawing parts that the lessons about power share. */

/** Grey puffs that rise from something that burned. `k` from 0 to 1 is how much. */
export function smoke(p: Pen, x: number, y: number, t: number, k = 1): void {
  for (let i = 0; i < 5; i++) {
    const age = (t * 0.6 + i / 5) % 1;
    p.fade(k * 0.75 * (1 - age), () => p.disc(x + 0.35 * Math.sin(i * 2.4 + age * 3), y + age * 1.7, 0.18 + 0.3 * age, { fill: '#7d869b', thick: 0 }));
  }
}

/** Wavy lines of warm air above something hot. `k` from 0 to 1 makes them longer. */
export function warmth(p: Pen, x: number, y: number, t: number, k: number, width = 1): void {
  if (k < 0.03) return;
  for (let i = -1; i <= 1; i++) {
    const line = Array.from({ length: 13 }, (_, j): [number, number] => [x + i * width * 0.4 + 0.1 * Math.sin(j * 0.9 - t * 6 + i), y + (j / 12) * (0.3 + 0.9 * k)]);
    p.line(line, 'energy', { width: 0.09, alpha: Math.min(1, 0.3 + k) });
  }
}
