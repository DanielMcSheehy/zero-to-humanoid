import { DEG, defineLesson, num, robot, TAU } from '@lesson';
import type { P, Pen } from '@lesson';
import { polar } from './learn-l3a-linkages.ts';

const PAPER = 0.26; // m/s, the speed of the paper in the game

/** Wheel, pin and slot. One metre is `size` units. Returns the pin. */
function yoke(p: Pen, x: number, y: number, size: number, r: number, turn: number): P {
  const [dx, dy] = polar(r * size, turn), slot = 0.15 * size;
  for (const side of [-1, 1]) p.bar([x + side * 0.165 * size, y - 0.17 * size], [x + side * 0.165 * size, y + 0.17 * size], 0.014 * size, { fill: 'steel' });
  p.disc(x, y, 0.148 * size, { fill: 'sky' });
  p.bar([x, y], [x + dx, y + dy], 0.022 * size, { fill: 'graphite' });
  p.disc(x, y, 0.018 * size, { fill: 'graphite', thick: 0 });
  for (const side of [-1, 1]) {
    p.box(x, y + dy + side * 0.021 * size, 2 * slot + 0.02 * size, 0.017 * size, { fill: 'brass', round: 0.004 * size });
    p.box(x + side * 0.165 * size, y + dy, 0.032 * size, 0.06 * size, { fill: 'brass', round: 0.006 * size });
  }
  p.disc(x + dx, y + dy, 0.0125 * size, { fill: 'graphite', thick: 0.02 });
  return [x + dx, y + dy];
}

/** Ink on running paper: the newest point is at the left, `x`. `long` is the length of one wave. */
function wave(p: Pen, x: number, y: number, width: number, high: number, long: number, turn: number, alpha = 1): void {
  p.line(Array.from({ length: 81 }, (_, i): P => { const u = (width * i) / 80; return [x + u, y + high * Math.sin(turn - (u / long) * TAU)]; }), 'signal', { width: 0.14, alpha });
}

export default defineLesson({
  symbols: {
    y: { name: 'height', color: 'signal', unit: 'mm', times: 1000 },
    r: { name: 'pin distance', color: 'player', unit: 'mm', times: 1000 },
    a: { name: 'wheel angle', color: 'velocity', unit: '°', times: 180 / Math.PI },
    T: { name: 'time per wave', color: 'signal', unit: 's', digits: 2 },
    n: { name: 'wheel speed', color: 'velocity', unit: 'rpm' },
  },

  steps: [
    {
      say: 'The pin runs in a circle. {velocity:Sideways} it slides along the slot, for nothing. Only its {signal:up and down} lifts the robot.',
      alt: 'A pin on a turning wheel sits in a level slot. It slides from side to side in the slot, and moves the slot up and down. A robot rides on top of it.',
      seconds: 6,
      still: 0.8,
      draw(p, t) {
        const turn = (t / 6) * 2 * TAU, size = 13, r = 0.085, y = -2.4, lift = r * size * Math.sin(turn);
        p.floor(-4.7);
        p.box(0, y + lift + 1.7, 0.34, 2.8, { fill: 'steel', round: 0.1 });
        const [px, py] = yoke(p, 0, y, size, r, turn);
        p.box(0, y + lift + 3.1, 3.6, 0.3, { fill: 'brass', round: 0.12 });
        robot(p, 0, y + lift + 3.25, { size: 2.5, mood: 'happy' });
        const vx = -Math.sin(turn), vy = Math.cos(turn);
        p.arrow(px, py, 1.5 * vx, 0, 'velocity', { width: 0.26 });
        p.arrow(2.85, y + lift - 0.85 * vy, 0, 1.7 * vy, 'signal', { width: 0.4 });
        p.label('slides', -2.4, y + lift, 'velocity', 'left');
        p.label('moves it', 3.2, y + lift, 'signal', 'right');
      },
    },
    {
      say: 'So the {signal:height} is like the shadow of the pin, with a lamp at the side. On running paper the shadow draws a smooth wave.',
      alt: 'A lamp shines on the wheel from the left. The shadow of the pin moves up and down on the edge of a sheet of paper that runs to the right, and leaves a smooth wave.',
      seconds: 7.2,
      still: 5.6,
      draw(p, t) {
        const size = 16, r = 0.11, x = -2.1, y = 0, turn = (t / 2.4) * TAU, high = r * size, edge = 0.75, long = 3.1, [px, py] = [x + high * Math.cos(turn), y + high * Math.sin(turn)];
        p.mat();
        p.box(3.2, y, 5.1, 6.2, { fill: 'white', round: 0.15 });
        p.disc(x, y, 0.148 * size, { fill: 'sky' });
        p.arc(x, y, high, 0, TAU, 'white', { width: 0.06 });
        p.area([[-5.2, py + 0.2], [px, py + 0.2], [px, py - 0.2], [-5.2, py - 0.2]], '#ffe9a8', 0.9);
        p.area([[px, py + 0.2], [edge, py + 0.2], [edge, py - 0.2], [px, py - 0.2]], 'signal', 0.35);
        p.bar([x, y], [px, py], 0.32, { fill: 'graphite' });
        p.disc(px, py, 0.26, { fill: 'graphite' });
        p.disc(-5.25, py, 0.42, { fill: '#ffd873' });
        const drawn = Math.min(4.9, (t / 2.4) * long);
        p.line([[edge, y], [5.6, y]], '#c4cad8', { width: 0.05 });
        wave(p, edge, y, drawn, high, long, turn);
        p.disc(edge, py, 0.24, { fill: 'signal' });
        p.label('shadow', edge, py, 'signal', py > 0 ? 'up' : 'down');
      },
    },
    {
      say: 'Pull the pin out. The wave gets {r:taller}, but not longer: one turn of the wheel is still one wave.',
      alt: 'The wheel, the slot and the paper. A yellow knob on the crest of the wave makes it taller. The pin moves outwards by the same distance, and the waves keep their length.',
      seconds: 4.8,
      still: 0.6,
      drag: { r: { label: 'Pin from centre', min: 0.02, max: 0.13, value: 0.03, step: 0.005, at: ({ r }) => [5, r * 19] } },
      numbers: ({ r }, t) => {
        const a = ((t / 2.4) * TAU) % TAU;
        return { a, y: r * Math.sin(a) };
      },
      formula: 'y = r * sin(a)',
      twice: 'Twice the {r:pin distance}: twice the {y:height}, at every moment. The highest point is r itself.',
      draw(p, _, { r, a }) {
        const size = 19, x = -2.2, edge = 1.5, long = 2.1;
        p.mat();
        p.box(3.65, 0, 4.3, 6.6, { fill: 'white', round: 0.15 });
        p.line([[edge, 0], [5.7, 0]], '#c4cad8', { width: 0.05 });
        const [px, py] = yoke(p, x, 0, size, r, a);
        p.bar([x + 0.17 * size, py], [edge, py], 0.2, { fill: 'steel' });
        p.line([[edge, r * size], [5.4, r * size]], 'player', { width: 0.07, dash: true });
        wave(p, edge, 0, 4.1, r * size, long, a);
        p.disc(edge, py, 0.2, { fill: 'graphite' });
        p.line([[x, 0], [px, py]], 'player', { width: 0.16 });
        p.arc(x, 0, 0.75, 0, a, 'velocity', { width: 0.14 });
        p.measure([3.1, 0], [3.1, r * size], `${num(1000 * r)} mm`, 'signal', { side: 'down' });
      },
    },
    {
      say: 'Is a {n:faster wheel} a taller wave? No. The pin goes just as high, only more often: the wave gets {T:shorter}.',
      alt: 'Two machines with the same pin distance, one above the other. The lower wheel turns twice as fast. Its wave is just as high, but half as long.',
      seconds: 9.6,
      still: 7,
      formula: 'T = 60 / n',
      twice: 'Twice the {n:wheel speed}: half the {T:time per wave}. In 60 seconds the wheel turns n times.',
      numbers: (_, t) => ({ n: t < 4.8 ? 25 : 50, T: t < 4.8 ? 2.4 : 1.2 }),
      draw(p, t, { n }) {
        const size = 11.4, r = 0.11, x = -3.8, edge = -1.3, unit = PAPER * size;
        p.mat();
        ([[2.35, 25], [-2.35, 50]] as const).forEach(([y, rpm]) => {
          const turn = (t * rpm * TAU) / 60, T = 60 / rpm, high = r * size, on = n === rpm;
          p.box(2.1, y, 7.1, 3.7, { fill: 'white', round: 0.15 });
          p.line([[edge, y], [5.6, y]], '#c4cad8', { width: 0.05 });
          for (const side of [-1, 1]) p.line([[edge, y + side * high], [5.6, y + side * high]], 'goal', { width: 0.05, dash: true });
          const [, py] = yoke(p, x, y, size, r, turn);
          p.bar([x + 0.17 * size, py], [edge, py], 0.16, { fill: 'steel' });
          wave(p, edge, y, 6.8, high, T * unit, turn);
          p.disc(edge, py, 0.17, { fill: 'graphite' });
          p.twist(x, y, 0.95, 60 * DEG, rpm * 0.055, 'velocity', { width: 0.2 });
          p.label(`${rpm} rpm: ${num(T, 1)} s`, 3, y - high - 0.1, on ? 'velocity' : 'signal', 'down');
        });
      },
    },
    {
      say: 'Shake tables test robots with such soft waves. In the game, look at a wave twice: how tall is it, and how long?',
      alt: 'A robot stands on a table that a pin and an upright slot push to and fro. The movement is soft, without any jerk, and the robot sways a little.',
      seconds: 6,
      still: 1.5,
      draw(p, t) {
        const turn = (t / 6) * 2 * TAU, w: P = [-3.4, -2.2], reach = 1.05, [dx, dy] = polar(reach, turn), x = 2.1 + dx;
        p.floor(-4.2);
        p.box(2.1, -3, 6.6, 0.4, { fill: 'iron', round: 0.1 });
        for (const side of [-1.6, 1.6]) p.disc(2.1 + side + dx / 2, -2.5, 0.32, { fill: 'steel' });
        p.box(x, -2.05, 4.6, 0.42, { fill: 'brass', round: 0.12 });
        p.bar([w[0] + dx + 0.3, -2.2], [x - 2.2, -2.2], 0.24, { fill: 'steel' });
        robot(p, x, -1.78, { size: 5.6, lean: 0.09 * Math.cos(turn - 0.7), mood: Math.abs(dx) > 0.75 ? 'worried' : 'calm' });
        p.disc(...w, 1.6, { fill: 'sky' });
        p.bar(w, [w[0] + dx, w[1] + dy], 0.3, { fill: 'graphite' });
        for (const side of [-1, 1]) p.box(w[0] + dx + side * 0.3, w[1], 0.2, 3, { fill: 'brass', round: 0.06 });
        p.disc(w[0] + dx, w[1] + dy, 0.2, { fill: 'graphite' });
        p.arrow(x, 4.4, -1.6 * Math.sin(turn), 0, 'velocity', { width: 0.34 });
      },
    },
  ],

  live: {
    formula: 'y = r * sin(a)',
    say: ({ n, T }) => (T > 0 ? `{n:${num(n)} rpm}: one wave takes {T:${num(T, 2)} s}.` : 'The wheel stands still: no wave.'),
  },
  won: ({ r1, n1, r2, n2 }) => `First {r:${num(1000 * r1)} mm} at {n:${num(n1)} rpm}, then {r:${num(1000 * r2)} mm} at {n:${num(n2)} rpm}. The pin only made the wave ${r2 > r1 ? 'taller' : 'flatter'}. The speed only made it ${n2 > n1 ? 'shorter' : 'longer'}: ${num(60 / n2, 2)} s for one turn, one wave.`,
});
