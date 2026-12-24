import type { P, Paint, Pen } from '@lesson';

/** Drawing parts that the lessons about wheels share. Everything is seen from above; forward is along x. */

export const polar = (r: number, a: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];

/** A tyre from above. `rolled` is the way it has rolled: its tread runs along with it. */
export function tyre(p: Pen, x: number, y: number, long: number, { turn = 0, rolled = 0, wide = long * 0.36, hub = 'steel' as Paint } = {}): void {
  p.at(x, y, { turn }, () => {
    p.box(0, 0, long, wide, { fill: 'rubber', round: wide * 0.32, thick: 0.06 });
    // The tread sits on a round tyre: evenly spread around it, and closer together towards the ends.
    for (let i = 0; i < 8; i++) {
      const a = ((((i * Math.PI) / 4 + (2 * rolled) / long) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      if (a > Math.PI - 0.25 || a < 0.25) continue;
      const tx = -Math.cos(a) * long * 0.5;
      p.line([[tx, -wide * 0.34], [tx, wide * 0.34]], '#5a6278', { width: long * 0.045 });
    }
    p.box(0, 0, long * 0.2, wide * 1.04, { fill: hub, round: 0.03, thick: 0 });
  });
}

/** Points along an arc around `c`, for ink and paths. */
export const arcPoints = (c: P, r: number, from: number, to: number, n = 40): P[] =>
  Array.from({ length: n + 1 }, (_, i): P => { const [x, y] = polar(r, from + ((to - from) * i) / n); return [c[0] + x, c[1] + y]; });
