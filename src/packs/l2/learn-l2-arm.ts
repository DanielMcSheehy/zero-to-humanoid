import { num } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

/** Drawing parts that several lessons about frames and arms share. */

export interface TableLook {
  /** Size of one number, and of its cell. */
  size?: number; w?: number; h?: number;
  digits?: number;
  /** Colour behind a cell, or nothing. */
  tint?(row: number, col: number): Paint | undefined;
}

/** A matrix on a white card, between square brackets. x, y is its middle. Returns the middle of a cell. */
export function table(p: Pen, x: number, y: number, rows: readonly (readonly (number | string)[])[], { size = 0.52, w = 1.5, h = 0.95, digits = 2, tint }: TableLook = {}): (row: number, col: number) => [number, number] {
  const n = rows.length, m = rows[0].length, wide = m * w, high = n * h;
  const at = (row: number, col: number): [number, number] => [x + (col - (m - 1) / 2) * w, y - (row - (n - 1) / 2) * h];
  p.box(x, y, wide + 0.7, high + 0.5, { fill: 'white', round: 0.25 });
  rows.forEach((row, r) => row.forEach((value, c) => {
    const [cx, cy] = at(r, c), color = tint?.(r, c);
    if (color) p.area([[cx - w / 2 + 0.05, cy - h / 2], [cx + w / 2 - 0.05, cy - h / 2], [cx + w / 2 - 0.05, cy + h / 2], [cx - w / 2 + 0.05, cy + h / 2]], color, 0.3);
    p.text(typeof value === 'number' ? num(value, digits) : value, cx, cy, { size });
  }));
  for (const side of [-1, 1]) {
    const bx = x + side * (wide / 2 + 0.14), top = y + high / 2 + 0.06, low = y - high / 2 - 0.06;
    p.line([[bx - side * 0.2, top], [bx, top], [bx, low], [bx - side * 0.2, low]], 'ink', { width: 0.07 });
  }
  return at;
}

/** Where a turn by `a` puts the point `x, y`, moved to `from` and drawn `size` times as large. */
export const turned = (from: P, a: number, x: number, y: number, size = 1): [number, number] =>
  [from[0] + size * (x * Math.cos(a) - y * Math.sin(a)), from[1] + size * (x * Math.sin(a) + y * Math.cos(a))];

/** x and y of a frame, in the quiet red and green of the arm kit. */
export function frame(p: Pen, at: P, a: number, size = 1.3, names = true): void {
  for (const [turn, color, name] of [[0, '#d9858c', 'x'], [Math.PI / 2, '#74bd9b', 'y']] as const) {
    p.arrow(...at, size * Math.cos(a + turn), size * Math.sin(a + turn), color, { width: 0.2 });
    if (names) p.text(name, ...turned(at, a + turn, size + 0.32, 0), { size: 0.46 });
  }
  p.disc(...at, 0.15, { fill: 'graphite', thick: 0.03 });
}
