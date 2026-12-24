import type { Pen } from '@lesson';

/** Red, green, blue from 0 to 255 as a colour for the pen. */
export const rgb = (r: number, g: number, b: number) => `#${((Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).padStart(6, '0')}`;

/** A screen with a graphite rim, its middle at x, y. `color` is asked for each pixel, from the top left; the row sets the height. */
export function screen(p: Pen, x: number, y: number, w: number, cols: number, rows: number, color: (col: number, row: number) => string): void {
  const size = w / cols, h = size * rows, left = x - w / 2, top = y + h / 2;
  p.box(x, y, w + 0.36, h + 0.36, { fill: 'graphite', round: 0.2 });
  for (let row = 0; row < rows; row++) {
    // Neighbours of one colour are one box, a hair too large, so that no seam shows.
    for (let col = 0, from = 0, now = color(0, row); from < cols; from = col) {
      const paint = now;
      while (++col < cols && (now = color(col, row)) === paint);
      const right = Math.min(cols, col + 0.06), low = Math.min(rows, row + 1.06);
      p.box(left + ((from + right) / 2) * size, top - ((row + low) / 2) * size, (right - from) * size, (low - row) * size, { fill: paint, round: 0, thick: 0 });
    }
  }
}

/** A camera from the side. Its lens is at x, y and looks along `turn`. */
export function camera(p: Pen, x: number, y: number, { size = 1, turn = 0 } = {}): void {
  p.at(x, y, { scale: size, turn }, () => {
    p.box(-0.22, 0, 0.44, 0.72, { fill: 'graphite', round: 0.1 });
    p.box(-1.1, 0, 1.4, 1.15, { fill: 'shell', round: 0.22 });
    p.disc(-1.45, 0.28, 0.1, { fill: 'rose', thick: 0 });
  });
}
