/*
 * Toy parts for lessons. Every one is `part(p, x, y, ...)`; make your own in the same way next to your lesson.
 * They look like the parts in the game: white shells, mint and sky plastic, graphite joints, a face on every robot.
 */
import type { Quantity } from '../viz/palette.ts';
import type { P, Paint, Pen } from './pen.ts';
import { TAU, clamp, ease } from './time.ts';

export type Mood = 'happy' | 'calm' | 'worried' | 'dizzy';

/** The black visor with two glowing eyes. `look` turns the eyes sideways, -1 to 1. */
export function face(p: Pen, x: number, y: number, size: number, mood: Mood = 'calm', look = 0): void {
  p.at(x, y, { scale: size }, () => {
    p.box(0, 0, 1, 0.62, { fill: '#1b2036', round: 0.17, thick: 0 });
    for (const side of [-1, 1]) {
      const ex = side * 0.23 + look * 0.09, glow = { width: 0.11 };
      if (mood === 'happy') p.line([[ex - 0.1, -0.05], [ex, 0.08], [ex + 0.1, -0.05]], '#8ff3ff', glow);
      else if (mood === 'worried') p.line([[ex - side * 0.08, 0.1], [ex + side * 0.07, -0.05]], '#8ff3ff', { width: 0.13 });
      else if (mood === 'dizzy') for (const t of [-1, 1]) p.line([[ex - 0.08, -0.08 * t], [ex + 0.08, 0.08 * t]], '#8ff3ff', { width: 0.08 });
      else p.line([[ex, -0.07], [ex, 0.07]], '#8ff3ff', { width: 0.14 });
    }
  });
}
export function head(p: Pen, x: number, y: number, size: number, mood: Mood = 'calm', look = 0): void {
  p.at(x, y, { scale: size }, () => {
    p.line([[0, 0.4], [0, 0.78]], 'graphite', { width: 0.07 });
    p.disc(0, 0.8, 0.09, { fill: 'mint', thick: 0.02 });
    for (const side of [-1, 1]) p.box(side * 0.66, 0, 0.18, 0.4, { fill: 'graphite', round: 0.06, thick: 0.05 });
    p.box(0, 0, 1.26, 1, { fill: 'shell', round: 0.2, thick: 0.09 });
    face(p, 0, 0, 0.98, mood, look);
  });
}

/** Two equal links from `a` to `b`: the elbow. `bend` 1 or -1 is the side it bends to. */
export function elbow(a: P, b: P, link: number, bend = 1): P {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.max(1e-6, Math.hypot(dx, dy)), up = Math.sqrt(Math.max(0, link * link - (d * d) / 4));
  return [(a[0] + b[0]) / 2 - (dy / d) * up * bend, (a[1] + b[1]) / 2 + (dx / d) * up * bend];
}
/** A sky-blue arm with a graphite elbow and hand, from shoulder to hand. It stretches when the hand is too far away. */
export function limb(p: Pen, shoulder: P, hand: P, { link = 1.1, width = 0.34, bend = 1, fill = 'sky' as Paint } = {}): void {
  const middle = elbow(shoulder, hand, link, bend);
  p.bar(shoulder, middle, width, { fill });
  p.bar(middle, hand, width, { fill });
  p.disc(middle[0], middle[1], width * 0.42, { fill: 'graphite', thick: 0.03 });
  p.disc(hand[0], hand[1], width * 0.66, { fill: 'graphite', thick: 0.05 });
}

export interface RobotLook {
  /** Its height. Default 4. */
  size?: number;
  mood?: Mood;
  /** Where it looks: -1 left, 1 right. */
  look?: number;
  /** Radians. */
  lean?: number;
  /** Where the hands are, in the coordinates of the picture. Default: hanging down. */
  left?: P;
  right?: P;
}
/** The small robot, from the front. x, y is the ground between its feet. */
export function robot(p: Pen, x: number, y: number, { size = 4, mood = 'calm', look = 0, lean = 0, left, right }: RobotLook = {}): void {
  const s = size / 4, c = Math.cos(-lean), n = Math.sin(-lean);
  /** From the picture to the robot's own coordinates. */
  const own = ([hx, hy]: P): P => [((hx - x) * c - (hy - y) * n) / s, ((hx - x) * n + (hy - y) * c) / s];
  p.at(x, y, { turn: lean, scale: s }, () => {
    for (const side of [-1, 1]) {
      p.bar([side * 0.36, 1.1], [side * 0.36, 0.3], 0.3, { fill: 'graphite' });
      p.box(side * 0.4, 0.16, 0.62, 0.32, { fill: 'shell', round: 0.12 });
    }
    p.box(0, 1.72, 1.5, 1.4, { fill: 'shell', round: 0.28 });
    p.box(0, 1.78, 1, 0.72, { fill: 'mint', round: 0.14, thick: 0 });
    p.box(0, 2.5, 0.4, 0.24, { fill: 'graphite', round: 0.05, thick: 0.04 });
    head(p, 0, 3.08, 1.02, mood, look);
    limb(p, [-0.86, 2.2], left ? own(left) : [-1.12, 0.95], { link: 0.72, bend: -1 });
    limb(p, [0.86, 2.2], right ? own(right) : [1.12, 0.95], { link: 0.72, bend: 1 });
  });
}
/** A small rover from the side, driving to the right. x, y is the ground under its middle; the wheels turn with x. */
export function rover(p: Pen, x: number, y: number, { size = 2, mood = 'calm' as Mood, fill = 'shell' as Paint, wheels = undefined as number | undefined } = {}): void {
  p.at(x, y, { scale: size / 2 }, () => {
    p.box(0, 0.62, 1.9, 0.5, { fill, round: 0.16 });
    p.box(0.05, 1.22, 1.06, 0.82, { fill, round: 0.18 });
    face(p, 0.1, 1.22, 0.84, mood, 0.5);
    for (const side of [-1, 1]) wheel(p, side * 0.62, 0.36, 0.36, wheels ?? -((x / (size / 2)) + side) / 0.36);
  });
}
export function wheel(p: Pen, x: number, y: number, r: number, turn = 0): void {
  p.disc(x, y, r, { fill: 'rubber', thick: 0.05 });
  p.disc(x, y, r * 0.62, { fill: 'steel', thick: 0 });
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * TAU) / 3;
    p.line([[x, y], [x + r * 0.5 * Math.cos(a), y + r * 0.5 * Math.sin(a)]], 'graphite', { width: r * 0.16 });
  }
}

/** Robot arm along points: base, joints, tip. `grip` 0 is open, 1 closed; leave it out for no gripper. */
export function arm(p: Pen, points: readonly P[], { width = 0.42, fill = 'sky' as Paint, grip = undefined as number | undefined } = {}): void {
  const n = points.length, tip = points[n - 1], before = points[n - 2];
  if (grip !== undefined) gripper(p, tip[0], tip[1], Math.atan2(tip[1] - before[1], tip[0] - before[0]), grip, width * 2);
  for (let i = 1; i < n; i++) p.bar(points[i - 1], points[i], width, { fill });
  for (let i = 0; i < n - 1; i++) {
    p.disc(points[i][0], points[i][1], width * 0.78, { fill: 'graphite' });
    p.disc(points[i][0], points[i][1], width * 0.34, { fill: 'steel', thick: 0 });
  }
}
/** Two fingers that point along `turn`. */
export function gripper(p: Pen, x: number, y: number, turn: number, closed: number, size = 0.9): void {
  p.at(x, y, { turn, scale: size }, () => {
    const gap = 0.12 + 0.3 * (1 - clamp(closed));
    p.box(0.25, 0, 0.3, 1, { fill: 'graphite', round: 0.08, thick: 0.06 });
    for (const side of [-1, 1]) p.box(0.72, side * gap, 0.72, 0.18, { fill: 'steel', round: 0.06, thick: 0.05 });
  });
}

/** A motor from the front: its shaft and the mark on it turn. */
export function motor(p: Pen, x: number, y: number, r: number, turn = 0): void {
  p.box(x, y, r * 2.2, r * 2.2, { fill: 'graphite', round: r * 0.35 });
  p.disc(x, y, r * 0.86, { fill: 'iron', thick: 0.03 });
  p.disc(x, y, r * 0.36, { fill: 'steel', thick: 0.05 });
  p.line([[x, y], [x + r * 0.7 * Math.cos(turn), y + r * 0.7 * Math.sin(turn)]], 'white', { width: r * 0.12 });
}
export function bolt(p: Pen, x: number, y: number, r: number, turn = 0, fill: Paint = 'brass'): void {
  p.disc(x, y, r * 1.35, { fill: 'steel', thick: 0.05 });
  p.shape(Array.from({ length: 6 }, (_, i): P => [x + r * Math.cos(turn + (i * TAU) / 6), y + r * Math.sin(turn + (i * TAU) / 6)]), { fill, round: r * 0.12, thick: 0.12 });
}

/**
 * A gear with its pitch circle at `teeth * module / 2`. Two gears with the same module mesh when their middles are
 * the sum of both pitch radii apart; `meshed` gives the angle of the second one.
 */
export function gear(p: Pen, x: number, y: number, teeth: number, module: number, turn = 0, { fill = 'brass' as Paint, hole = 0.2, mark = true } = {}): void {
  const r = (teeth * module) / 2, points: P[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = turn + (i * TAU) / teeth, step = TAU / teeth;
    for (const [part, out] of [[-0.31, -1.1], [-0.13, 0.9], [0.13, 0.9], [0.31, -1.1]]) points.push([x + (r + out * module) * Math.cos(a + part * step), y + (r + out * module) * Math.sin(a + part * step)]);
  }
  p.shape(points, { fill });
  p.disc(x, y, r * 0.62, { fill, thick: 0 });
  if (mark) p.disc(x + r * 0.44 * Math.cos(turn), y + r * 0.44 * Math.sin(turn), Math.max(0.07, r * 0.09), { fill: 'white', thick: 0 });
  p.disc(x, y, Math.min(hole, r * 0.4), { fill: 'graphite', thick: 0.03 });
}
/** Angle of a gear that is driven by a neighbour, for `at` = direction from the driver to it. Two outside gears turn against each other. */
export const meshed = (turn: number, teeth: number, own: number, at = 0) => -((turn - at) * teeth) / own + at + Math.PI + (own % 2 ? 0 : Math.PI / own);

/** A coil spring between two points, always the same wire: it opens when it is pulled. */
export function spring(p: Pen, a: P, b: P, { turns = 7, width = 0.5, color = 'steel' as Paint } = {}): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1e-6, ux = dx / length, uy = dy / length, end = Math.min(0.2, length * 0.1), points: P[] = [a];
  const n = turns * 12;
  for (let i = 0; i <= n; i++) {
    const along = end + ((length - 2 * end) * i) / n, side = Math.sin((i / n) * turns * TAU) * width * 0.5;
    points.push([a[0] + ux * along - uy * side, a[1] + uy * along + ux * side]);
  }
  points.push(b);
  p.line(points, color === 'steel' ? '#7c869b' : color, { width: 0.12 });
}
/** A rope or belt that hangs or runs straight, thin and dark. */
export const rope = (p: Pen, points: readonly P[], width = 0.1): void => p.line(points, 'graphite', { width });

/** A point part of the way along a line of points, 0 to 1. */
export function along(points: readonly P[], k: number): [number, number] {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  let left = clamp(k) * total;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i], length = Math.hypot(bx - ax, by - ay);
    if (left <= length || i === points.length - 1) {
      const s = length > 0 ? Math.min(1, left / length) : 0;
      return [ax + (bx - ax) * s, ay + (by - ay) * s];
    }
    left -= length;
  }
  return [points[0][0], points[0][1]];
}
/** A wire. With `flow`, beads run along it: turns of the whole wire so far, so `t * 0.2` is slow and `-t` runs backwards. */
export function wire(p: Pen, points: readonly P[], { color = 'graphite' as Paint, flow = undefined as number | undefined, beads = 6, bead = 'electric' as Paint, width = 0.12 } = {}): void {
  p.line(points, color, { width });
  if (flow !== undefined) for (let i = 0; i < beads; i++) p.disc(...along(points, (((flow + i / beads) % 1) + 1) % 1), width * 0.95, { fill: bead, thick: 0 });
}
/** `charge` from 0 to 1 fills it. */
export function battery(p: Pen, x: number, y: number, { size = 1.6, charge = 1 } = {}): void {
  p.at(x, y, { scale: size }, () => {
    p.box(0, 0.56, 0.26, 0.14, { fill: 'steel', round: 0.04, thick: 0 });
    p.box(0, 0, 0.62, 1, { fill: 'graphite', round: 0.1, thick: 0.06 });
    if (charge > 0.02) p.box(0, -0.4 + 0.4 * charge, 0.46, 0.8 * charge, { fill: charge < 0.2 ? 'danger' : 'electric', round: 0.05, thick: 0 });
    p.text('+', 0, 0.3, { size: 0.24, color: 'white' });
  });
}
export function resistor(p: Pen, x: number, y: number, { size = 1.4, turn = 0 } = {}): void {
  p.at(x, y, { turn, scale: size }, () => {
    p.line([[-0.75, 0], [0.75, 0]], 'steel', { width: 0.07 });
    p.box(0, 0, 0.9, 0.34, { fill: 'card', round: 0.14, thick: 0.05 });
    ['danger', 'iron', 'brass'].forEach((fill, i) => p.box(-0.22 + i * 0.2, 0, 0.08, 0.33, { fill: fill === 'danger' ? '#9c4a3c' : fill, round: 0, thick: 0 }));
  });
}
/** A chip with legs and its name. */
export function chip(p: Pen, x: number, y: number, name: string, { w = 2, h = 1.4, legs = 4 } = {}): void {
  for (let i = 0; i < legs; i++) {
    const lx = x + ((i + 0.5) / legs - 0.5) * w * 0.9;
    p.line([[lx, y - h / 2 - 0.2], [lx, y + h / 2 + 0.2]], 'steel', { width: 0.12 });
  }
  p.box(x, y, w, h, { fill: 'rubber', round: 0.1 });
  p.text(name, x, y, { size: 0.42, color: 'white' });
}
/** A coil around a core, glowing in the electric colour with `on` from 0 to 1. */
export function coil(p: Pen, x: number, y: number, { w = 1.6, h = 0.9, turn = 0, on = 0, turns = 6 } = {}): void {
  p.at(x, y, { turn }, () => {
    p.box(0, 0, w * 1.2, h * 0.6, { fill: 'iron', round: 0.05 });
    for (let i = 0; i < turns; i++) {
      const cx = ((i + 0.5) / turns - 0.5) * w;
      p.line([[cx - 0.05, -h / 2], [cx + 0.05, h / 2]], '#b06a3b', { width: (w / turns) * 0.72 });
      if (on > 0.02) p.line([[cx - 0.05, -h / 2], [cx + 0.05, h / 2]], 'electric', { width: (w / turns) * 0.4, alpha: on });
    }
  });
}

export function crate(p: Pen, x: number, y: number, size: number, text = '', turn = 0): void {
  p.at(x, y, { turn }, () => {
    p.box(0, 0, size, size, { fill: 'card', round: size * 0.08 });
    p.box(0, 0, size * 0.8, size * 0.8, { fill: 'wood', round: size * 0.05, thick: 0 });
    if (text) p.text(text, 0, 0, { size: size * 0.32 });
  });
}
/** A sensor beam: a cone from x, y along `turn`, `spread` radians wide. */
export function beam(p: Pen, x: number, y: number, turn: number, length: number, spread = 0.4, color: Paint = 'signal', alpha = 0.16): void {
  const points: P[] = [[x, y]];
  for (let i = 0; i <= 8; i++) points.push([x + length * Math.cos(turn + spread * (i / 8 - 0.5)), y + length * Math.sin(turn + spread * (i / 8 - 0.5))]);
  p.area(points, color, alpha);
}
/** Rings that run out from a point, for sound, radio, a tap. */
export function rings(p: Pen, x: number, y: number, t: number, { r = 1.5, every = 0.6, color = 'signal' as Paint, from = 0, to = TAU } = {}): void {
  for (let i = 0; i < 3; i++) {
    const k = ((t / every + i) % 3) / 3;
    p.arc(x, y, 0.1 + r * k, from, to, color, { width: 0.07, alpha: 1 - k });
  }
}
/** A chequered or plain flag that says "here". */
export function flag(p: Pen, x: number, y: number, color: Paint = 'goal'): void {
  p.line([[x, y], [x, y + 1.3]], 'graphite', { width: 0.08 });
  p.shape([[x + 0.04, y + 1.3], [x + 0.75, y + 1.05], [x + 0.04, y + 0.8]], { fill: color, thick: 0.05 });
}
/** Small drops of effort next to a head. */
export function sweat(p: Pen, x: number, y: number, t: number): void {
  for (const side of [-1, 1]) for (const i of [0, 1]) {
    const k = (t * 1.4 + i * 0.5) % 1;
    p.fade(1 - k, () => p.disc(x + side * (0.1 + k * 0.5), y + 0.35 * Math.sin(k * 3), 0.09, { fill: '#6db7e8', thick: 0 }));
  }
}
/** A green tick that pops up from `t` 0 on. */
export function tick(p: Pen, x: number, y: number, t: number, size = 0.5): void {
  if (t <= 0) return;
  const k = ease(t, 0, 0.18) * (1 + 0.25 * (1 - ease(t, 0.18, 0.35)));
  p.disc(x, y, size * k, { fill: 'goal', thick: 0.05 });
  p.line([[x - 0.45 * size * k, y], [x - 0.1 * size * k, y - 0.33 * size * k], [x + 0.45 * size * k, y + 0.35 * size * k]], 'white', { width: 0.2 * size });
}
export function cross(p: Pen, x: number, y: number, t = 1, size = 0.5): void {
  const k = size * ease(t, 0, 0.18);
  if (k <= 0) return;
  p.disc(x, y, k, { fill: 'danger', thick: 0.05 });
  for (const s of [-1, 1]) p.line([[x - 0.35 * k, y - 0.35 * k * s], [x + 0.35 * k, y + 0.35 * k * s]], 'white', { width: 0.2 * size });
}

export interface Axes {
  /** Middle and size of the card. */
  x: number; y: number; w: number; h: number;
  /** What the axes cover, in their own units. */
  from: P;
  to: P;
  /** Names at the ends of the axes, such as `time` and `error, cm`. */
  names?: readonly [x: string, y: string];
  /** Values with a number at the axis. */
  marksX?: readonly number[];
  marksY?: readonly number[];
}
/** From the units of a graph to the picture, without drawing it: for the knob of a drag that sits on its curve. */
export function onAxes({ x, y, w, h, from, to, names, marksX = [], marksY = [] }: Axes) {
  const x0 = x - w / 2 + (marksY.length > 0 ? 0.85 : 0.4), x1 = x + w / 2 - 0.35;
  const y0 = y - h / 2 + (marksX.length > 0 || names?.[0] ? 0.75 : 0.4), y1 = y + h / 2 - (names?.[1] ? 0.72 : 0.35);
  return (a: number, b: number): [number, number] => [x0 + ((a - from[0]) / (to[0] - from[0])) * (x1 - x0), y0 + ((b - from[1]) / (to[1] - from[1])) * (y1 - y0)];
}
/** A graph on a white card. Returns the way to draw in it: every point is in the units of the axes. */
export function axes(p: Pen, graph: Axes) {
  const { x, y, w, h, from, to, names, marksX = [], marksY = [] } = graph, at = onAxes(graph), [x0, y0] = at(...from), [x1, y1] = at(...to);
  p.box(x, y, w, h, { fill: 'white', round: 0.25 });
  for (const b of marksY) {
    p.line([[x0, at(0, b)[1]], [x1, at(0, b)[1]]], '#dfe5ef', { width: 0.03 });
    p.text(String(b).replace('-', '\u2212'), x0 - 0.14, at(0, b)[1], { size: 0.32, color: '#566080', align: 'right' });
  }
  for (const a of marksX) p.text(String(a).replace('-', '\u2212'), at(a, 0)[0], y0 - 0.3, { size: 0.32, color: '#566080' });
  p.line([[x0, y1], [x0, y0], [x1, y0]], '#8d97ad', { width: 0.05 });
  if (names) {
    p.text(names[0], x1, y0 - (marksX.length > 0 ? 0.3 : 0.32), { size: 0.34, color: '#566080', align: 'right' });
    p.text(names[1], x0, y1 + 0.34, { size: 0.34, color: '#566080', align: 'left' });
  }
  return {
    /** From the units of the axes to the picture, for labels and arrows. */
    at,
    /** The curve of `f`, up to `until`, so that it can grow with time. */
    curve(f: (a: number) => number, color: Quantity, { until = to[0], points = 80, width = 0.11, dash = false } = {}): void {
      const line: P[] = [], end = Math.min(until, to[0]);
      for (let i = 0; i <= points; i++) {
        const a = from[0] + ((end - from[0]) * i) / points;
        line.push(at(a, clamp(f(a), Math.min(from[1], to[1]), Math.max(from[1], to[1]))));
      }
      p.line(line, color, { width, dash });
    },
    line(points: readonly P[], color: Paint, how?: { width?: number; dash?: boolean; alpha?: number }): void { p.line(points.map(([a, b]) => at(a, b)), color, how); },
    /** The space under the curve of `f`. */
    under(f: (a: number) => number, color: Paint, alpha = 0.22, a0 = from[0], a1 = to[0]): void {
      const points: P[] = [at(a0, from[1])];
      for (let i = 0; i <= 60; i++) points.push(at(a0 + ((a1 - a0) * i) / 60, clamp(f(a0 + ((a1 - a0) * i) / 60), from[1], to[1])));
      points.push(at(a1, from[1]));
      p.area(points, color, alpha);
    },
    /** A band to aim for. */
    band(b0: number, b1: number, color: Paint = 'goal', alpha = 0.18): void { p.area([at(from[0], b0), at(to[0], b0), at(to[0], b1), at(from[0], b1)], color, alpha); },
    dot(a: number, b: number, color: Paint, r = 0.16): void { p.disc(...at(a, b), r, { fill: color, thick: 0.03 }); },
    /** A vertical line: now, or an event. */
    now(a: number, color: Paint = '#8d97ad'): void { p.line([at(a, from[1]), at(a, to[1])], color, { width: 0.05, dash: true }); },
  };
}
