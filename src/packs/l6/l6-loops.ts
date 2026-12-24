import { face, TAU } from '@lesson';
import type { Mood, P, Pen } from '@lesson';

/** Pen on paper: the newest value stands at `x`, older ones move away to the right, `speed` units a second. */
export function paper(p: Pen, values: readonly number[], dt: number, now: number, at: (value: number) => number, { x, until = 6.6, speed = 1.2, color = 'signal' as const }: { x: number; until?: number; speed?: number; color?: 'signal' }): void {
  const last = Math.min(values.length - 1, Math.floor(now / dt)), line: P[] = [];
  for (let i = last; i >= 0; i -= 2) {
    const px = x + (now - i * dt) * speed;
    if (px > until) break;
    line.push([px, at(values[i])]);
  }
  p.bleed(() => p.line(line, color, { width: 0.13 }));
}

/** The hovering robot of the game from the front. x, y is its middle. `size` 1 is 4 units wide. */
export function hover(p: Pen, x: number, y: number, { on = false, t = 0, mood = 'calm' as Mood, crate = false, size = 1 } = {}): void {
  p.at(x, y, { scale: size }, () => {
    p.bar([-1.45, 0], [1.45, 0], 0.2, { fill: 'sky' });
    for (const side of [-1, 1]) {
      p.box(side * 1.45, 0.2, 0.14, 0.4, { fill: 'steel', round: 0.04, thick: 0.03 });
      const wide = on ? 0.55 : 0.12 + 0.43 * Math.abs(Math.cos(t * 5));
      p.fade(on ? 0.55 : 1, () => p.box(side * 1.45, 0.42, 2 * wide, 0.12, { fill: 'graphite', round: 0.05, thick: 0.02 }));
      // Air that the running fan blows down.
      if (on) for (let i = 0; i < 3; i++) {
        const k = (t * 2.2 + i / 3) % 1;
        p.fade(0.8 * (1 - k), () => p.disc(side * 1.45 + 0.22 * Math.sin(i * 2.1 + side), -0.25 - 1.1 * k, 0.09 + 0.1 * k, { fill: 'white', thick: 0 }));
      }
    }
    p.box(0, 0, 1.35, 1.1, { fill: 'shell', round: 0.2 });
    face(p, 0, 0.05, 1.05, mood);
    p.box(0, 0.62, 1.4, 0.12, { fill: 'mint', round: 0.04, thick: 0.03 });
    if (crate) p.box(0, 1.08, 0.95, 0.8, { fill: 'card', round: 0.06 });
  });
}

/** A round dial with an order (green, wide) and what comes of it (coloured, thin). Both from -1 to 1. */
export function dial(p: Pen, x: number, y: number, r: number, told: number, does: number, color: 'signal' | 'velocity' | 'electric'): void {
  const tip = (share: number, length: number): P => {
    const a = TAU / 4 - 2.2 * Math.max(-1, Math.min(1, share));
    return [x + r * length * Math.cos(a), y + r * length * Math.sin(a)];
  };
  p.disc(x, y, r, { fill: 'white' });
  p.arc(x, y, r * 0.93, 0, TAU, color, { width: r * 0.1 });
  p.line([[x, y], tip(told, 0.72)], 'goal', { width: r * 0.24 });
  p.line([[x, y], tip(does, 0.8)], color, { width: r * 0.1 });
  p.disc(x, y, r * 0.12, { fill: 'graphite', thick: 0.02 });
}
