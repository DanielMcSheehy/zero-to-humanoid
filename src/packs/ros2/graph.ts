import { clamp, cross, wire } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

/** The colour of these lessons, for whatever is ROS 2 itself. */
export const ROS: Paint = '#a65f6c';

interface NodeLook { w?: number; h?: number; fill?: Paint; /** 0 is switched off, 1 is running. */ on?: number; size?: number }
/** A running program: a box with its name and a lamp. */
export function node(p: Pen, [x, y]: P, name: string, { w = 2.9, h = 1.1, fill = 'shell', on = 1, size = 0.44 }: NodeLook = {}): void {
  p.box(x, y, w, h, { fill: on > 0.5 ? fill : 'stone', round: 0.25 });
  p.disc(x - w / 2 + 0.33, y, 0.13, { fill: on > 0.5 ? 'goal' : 'graphite', thick: 0 });
  p.text(name, x + 0.17, y, { size });
}

/** A topic: a name that nodes send to and listen to. */
export function topic(p: Pen, [x, y]: P, name: string, w = 2.4): void {
  p.box(x, y, w, 0.86, { fill: 'signal', round: 0.43 });
  p.text(name, x, y, { size: 0.44, color: 'white' });
}

/** Messages on their way along a line. `flow` counts how often a message has gone all the way. */
export const flow = (p: Pen, points: readonly P[], flow: number | undefined, color: Paint = 'signal', beads = 3): void => wire(p, points, { color: '#8d97ad', width: 0.09, bead: color, beads, flow });

/** One message at the share `k` of a straight way. Nothing before 0 and after 1. */
export function message(p: Pen, a: P, b: P, k: number, color: Paint = 'signal', r = 0.24): void {
  if (k > 0 && k < 1) p.disc(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, r, { fill: color, thick: 0.05 });
}

/** A white card with lines of text. */
export function card(p: Pen, x: number, y: number, w: number, lines: readonly string[], { size = 0.4, title = '' } = {}): void {
  const row = size * 1.55, h = (lines.length + (title ? 1.25 : 0)) * row + 0.45, top = y + h / 2 - 0.22 - row / 2;
  p.box(x, y, w, h, { fill: 'white', round: 0.22 });
  if (title) p.text(title, x - w / 2 + 0.35, top, { size: size * 1.05, align: 'left', color: ROS });
  lines.forEach((line, i) => p.text(line, x - w / 2 + 0.35, top - (i + (title ? 1.25 : 0)) * row, { size, align: 'left' }));
}

/** A black window with lines of text, as on a robot developer's screen. */
export function terminal(p: Pen, x: number, y: number, w: number, h: number, lines: readonly string[], size = 0.38): void {
  p.box(x, y, w, h, { fill: '#1b2036', round: 0.2 });
  p.box(x, y + h / 2 - 0.2, w, 0.4, { fill: 'iron', round: 0.2, thick: 0 });
  lines.forEach((line, i) => p.text(line, x - w / 2 + 0.3, y + h / 2 - 0.8 - i * size * 1.6, { size, align: 'left', color: '#d9e4ff' }));
}

/** Something that stopped working. */
export const broken = (p: Pen, [x, y]: P, t: number): void => cross(p, x, y, t, 0.5);

/** x and y arrows of a frame, from its zero point. */
export function frame(p: Pen, [x, y]: P, turn: number, name: string, { size = 1.3, color = 'signal' as 'signal' | 'velocity' | 'electric' } = {}): void {
  p.arrow(x, y, size * Math.cos(turn), size * Math.sin(turn), color, { width: 0.14 });
  p.arrow(x, y, -size * Math.sin(turn), size * Math.cos(turn), color, { width: 0.14 });
  p.disc(x, y, 0.16, { fill: color, thick: 0 });
  if (name) p.label(name, x, y, color, 'down');
}

/** A line that grows from its first point, 0 to 1. */
export function growing(p: Pen, a: P, b: P, k: number, color: Paint, dash = false): void {
  const s = clamp(k);
  if (s > 0.01) p.line([a, [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]], color, { width: 0.1, dash });
}

/** The rover from above, looking along `turn`. */
export function fromAbove(p: Pen, x: number, y: number, turn: number, size = 1): void {
  p.at(x, y, { turn, scale: size }, () => {
    for (const side of [-1, 1]) for (const end of [-1, 1]) p.box(end * 0.48, side * 0.62, 0.55, 0.22, { fill: 'rubber', round: 0.08 });
    p.box(0, 0, 1.6, 1.05, { fill: 'shell', round: 0.25 });
    p.box(0.55, 0, 0.3, 0.62, { fill: '#1b2036', round: 0.1, thick: 0 });
    p.disc(0, 0, 0.27, { fill: 'graphite' });
  });
}
