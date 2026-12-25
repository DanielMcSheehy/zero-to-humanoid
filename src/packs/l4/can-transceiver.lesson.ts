import { TAU, axes, chip, cross, defineLesson, ease, mix, motor, num, rings, robot, tick } from '@lesson';
import type { P, Pen } from '@lesson';

// Volts on a real CAN bus: both wires rest at 2.5 V. For a bar, one goes to 3.5 V and the other to 1.5 V.
const REST = 2.5, HIGH = 3.5, LOW = 1.5;
const BITS = [1, 0, 1, 1, 0, 0, 1, 0];
/** 0 to 1: how far the message is open at time `s`, one bit a second, with soft corners. */
function open(s: number): number {
  const i = Math.floor(s), now = BITS[((i % 8) + 8) % 8], before = BITS[(((i - 1) % 8) + 8) % 8];
  return mix(before, now, ease(s - i, 0, 0.16));
}
/** The noise of a motor, in volts, as in the game: up to about 1.7 times its strength. */
const buzz = (s: number) => Math.sin(5.1 * s) + 0.7 * Math.sin(8.3 * s + 1);

/** A row of bars for the bits: right ones dark, wrong ones red. */
function row(p: Pen, y: number, x: (bit: number) => number, bits: readonly number[], until: number, truth: readonly number[] = bits): void {
  const w = (x(1) - x(0)) * 0.86;
  for (let i = 0; i < 8; i++) {
    if (i + 0.5 > until) continue;
    const right = bits[i] === truth[i];
    p.box(x(i + 0.5), y - (bits[i] ? 0 : 0.27), w, bits[i] ? 0.7 : 0.16, { fill: right ? 'signal' : 'danger', round: 0.08, thick: 0.05 });
  }
}

export default defineLesson({
  symbols: {
    H: { name: 'high wire', color: 'electric', unit: 'V', digits: 1 },
    L: { name: 'low wire', color: 'electric', unit: 'V', digits: 1 },
    n: { name: 'noise', color: 'danger', unit: 'V', digits: 1 },
    d: { name: 'gap', color: 'signal', unit: 'V', digits: 1 },
  },

  steps: [
    {
      say: 'A robot\'s motors disturb the wires beside them. This wire carries a message until a big motor starts, and its {n:noise} makes bits arrive wrong.',
      alt: 'A graph of the voltage on one wire. It follows the bars of a message until a motor starts below. Then the line shakes across the dashed limit, and two of the bars that arrive are red.',
      seconds: 9,
      still: 8.7,
      draw(p, t) {
        const s = Math.min(8, t), loud = (x: number) => ease(x, 3, 3.6), volts = (x: number) => open(x) + 0.75 * loud(x) * buzz(x);
        p.mat();
        const graph = axes(p, { x: 0, y: 0.95, w: 11.4, h: 3.9, from: [0, -1.35], to: [8, 2.4], marksY: [0, 1] });
        const x = (bit: number) => graph.at(bit, 0)[0];
        graph.line([[0, 0.5], [8, 0.5]], 'signal', { width: 0.06, dash: true });
        graph.curve(volts, 'electric', { until: Math.max(0.03, s), width: 0.13, points: 200 });
        p.disc(...graph.at(s, volts(s)), 0.17, { fill: 'electric' });
        p.box(0.25, 3.95, 11, 1.05, { fill: 'white', round: 0.15 });
        row(p, 3.95, x, BITS, 9);
        p.box(0.25, -1.95, 11, 1.05, { fill: 'white', round: 0.15 });
        row(p, -1.95, x, BITS.map((_, i) => (volts(i + 0.55) > 0.5 ? 1 : 0)), s, BITS);
        p.label('sent', -4.6, 3.35, 'signal', 'down');
        p.label('arrived', -4.4, -2.5, 'signal', 'down');
        const on = loud(t);
        motor(p, 1.6, -3.7, 0.75, -t * 14 * on);
        if (on > 0.3) {
          rings(p, 1.6, -3.4, t, { r: 1.9, color: 'danger', from: 0.15 * TAU, to: 0.35 * TAU });
          p.label('noise', 2.7, -3.7, 'danger', 'right');
        }
      },
    },
    {
      say: 'A CAN transceiver sends each bit on two wires at once. It pushes one up and the other down, and the {d:gap} between them is the message.',
      alt: 'A chip drives two wires that run to the right. For a bar it pushes the upper wire up and the lower one down, and a gap travels along them. In between, both lie together.',
      seconds: 8,
      still: 3.4,
      draw(p, t) {
        const left = -2.6, right = 5.4, speed = 2.1, a: P[] = [], b: P[] = [];
        const y = (volts: number) => (volts - REST) * 2.3 + 0.3;
        for (let i = 0; i <= 120; i++) {
          const x = mix(left, right, i / 120), k = open(t + 8 - (x - left) / speed);
          a.push([x, y(REST + k) + 0.07]);
          b.push([x, y(REST - k) - 0.07]);
        }
        const now = open(t + 8);
        p.mat();
        p.area([...a, ...[...b].reverse()], 'white', 0.75);
        p.line(a, 'electric', { width: 0.16 });
        p.line(b, 'electric', { width: 0.16 });
        for (const volts of [HIGH, REST, LOW]) p.line([[left - 0.25, y(volts)], [left, y(volts)]], 'white', { width: 0.1 });
        chip(p, -4.4, 0.3, 'CAN', { w: 2.4, h: 5.6, legs: 2 });
        if (now > 0.4) {
          p.arrow(left - 0.1, 0.55, 0, 1.75 * now, 'electric', { width: 0.32 });
          p.arrow(left - 0.1, 0.05, 0, -1.75 * now, 'electric', { width: 0.32 });
        }
        p.text(`${num(REST + now, 1)} V`, -4.4, 2.55, { size: 0.55, color: 'white' });
        p.text(`${num(REST - now, 1)} V`, -4.4, -1.95, { size: 0.55, color: 'white' });
        // The middle of a bar on its way: bit 0 leaves the chip at t = 0.
        const from = left + speed * (t - 0.58), at = from < right - 0.7 ? from : left + speed * (t - 3.08);
        if (at > left + 0.8 && at < right - 0.6) p.measure([at, y(LOW)], [at, y(HIGH)], 'gap: 2 V', 'signal', { side: 'right' });
        p.label('high wire', 3.6, 3.1, 'electric', 'up');
        p.label('low wire', 3.6, -2.5, 'electric', 'down');
      },
    },
    {
      say: 'Now you make the {n:noise}. The wires lie side by side, so you push both alike. One wire alone reads wrong, but the {d:gap} stays the same.',
      alt: 'Two wires with bars between them. Dragging the noise shifts both wires up together. The bars read from one wire turn red, the bars read from the gap stay right.',
      seconds: 8,
      still: 4,
      drag: { n: { label: 'Noise', min: 0, max: 3, value: 1.8, step: 0.1, at: ({ n }) => [5.2, voltsAt(REST + n)] } },
      numbers: () => ({ H: HIGH, L: LOW, d: HIGH - LOW }),
      formula: '(H + n) - (L + n) = d',
      twice: 'Twice the {n:noise}: still the same {d:gap}, because it cancels out.',
      draw(p, t, { n, d }) {
        const x = (bit: number) => mix(-5.3, 4.3, bit / 8), a: P[] = [], b: P[] = [], y = voltsAt;
        p.mat();
        p.box(-0.2, 1.6, 11, 6.2, { fill: 'white', round: 0.2 });
        for (let i = 0; i <= 200; i++) {
          const s = i / 25, k = open(s + 8);
          a.push([x(s), y(REST + k + n)]);
          b.push([x(s), y(REST - k + n)]);
        }
        p.area([...a, ...[...b].reverse()], 'signal', 0.16);
        p.line([[-5.3, y(3)], [4.3, y(3)]], 'signal', { width: 0.06, dash: true });
        p.line(a, 'electric', { width: 0.14 });
        p.line(b, 'electric', { width: 0.14 });
        if (Math.abs(n) > 0.25) p.arrow(4.55, y(REST), 0, y(n) - y(0), 'danger', { width: 0.32 });
        p.measure([x(3), y(LOW + n)], [x(3), y(HIGH + n)], `${num(d, 1)} V`, 'signal', { side: 'right' });
        for (const [k, bits] of [BITS.map((bit) => (REST + bit + n > 3 ? 1 : 0)), BITS].entries()) {
          const at = -2.35 - 1.5 * k, wrong = bits.some((bit, i) => bit !== BITS[i]);
          p.box(-1.7, at, 8, 1.05, { fill: 'white', round: 0.15 });
          row(p, at, (bit) => mix(-5.45, 2.1, bit / 8), bits, (t / 8) * 12, BITS);
          p.label(k ? 'from the gap' : 'from one wire', 2.45, at, wrong ? 'danger' : 'goal', 'right');
        }
      },
    },
    {
      say: 'This works only when the {n:noise} hits both wires alike. So the pair is twisted, and each wire takes its turn next to the motor.',
      alt: 'Two straight wires above a motor: the near one catches more noise than the far one. Then the wires twist around each other, and both catch the same.',
      seconds: 9,
      still: 7.6,
      draw(p, t) {
        const k = ease(t, 3.4, 5.2), left = -5.4, right = 5.4, a: P[] = [], b: P[] = [];
        const lift = (x: number) => mix(0.75, 0.75 * Math.cos(((x - left) * TAU) / 3.6), k);
        for (let i = 0; i <= 160; i++) {
          const x = mix(left, right, i / 160);
          a.push([x, 0.2 + lift(x)]);
          b.push([x, 0.2 - lift(x)]);
        }
        p.floor(-4.2);
        rings(p, 0, -2.4, t, { r: 4.2, every: 0.8, color: 'danger', from: 0.06 * TAU, to: 0.44 * TAU });
        p.box(0, -3.9, 3.4, 0.6, { fill: 'graphite' });
        motor(p, 0, -2.8, 0.95, -t * 14);
        // Whoever is on top at this place is drawn last.
        for (let i = 0; i < 160; i += 4) {
          const over = Math.sin((((i + 2) / 160) * (right - left) * TAU) / 3.6) > 0, pair: [P[], string][] = [[a, 'brass'], [b, 'iron']];
          for (const [line, fill] of over ? pair : pair.reverse()) p.line(line.slice(i, i + 5), fill, { width: 0.3 });
        }
        const far = mix(1, 1.6, k), near = mix(2.2, 1.6, k), shake = 0.85 + 0.15 * Math.sin(t * 9);
        for (const [x, volts, name, fill] of [[-2.9, far, 'wire 1', 'brass'], [2.9, near, 'wire 2', 'iron']] as const) {
          p.box(x, 3.1, 3.7, 1, { fill: 'white', round: 0.15 });
          p.box(x - 1.65 + 0.7 * volts * shake, 3.1, 1.4 * volts * shake, 0.6, { fill: 'danger', thick: 0, round: 0.1 });
          p.box(x - 2.15, 3.1, 0.35, 1, { fill, round: 0.1 });
          p.label(name, x, 3.7, 'signal', 'up');
        }
        if (k < 0.02 && t > 0.9) cross(p, -0.25, 3.1, t - 0.9, 0.42);
        tick(p, -0.25, 3.1, t - 5.2, 0.42);
      },
    },
    {
      say: 'One twisted pair passes every joint of a robot, and dozens of motor drivers listen to it. In the game, read what the two wires tell you.',
      alt: 'A robot with one pair of wires that runs from its chest past all its joints. A message travels along, and the drivers light up one after another.',
      seconds: 7,
      still: 5.6,
      draw(p, t) {
        p.floor(-4.4);
        robot(p, 0, -4.4, { size: 8.6, mood: t > 5.4 ? 'happy' : 'calm', left: [-3.6, 0.4], right: [3.6, 0.4] });
        const way: P[] = [[-3.6, -0.6], [-3.6, 0.4], [-2.5, -0.9], [-1.85, 0.35], [0, -0.2], [1.85, 0.35], [2.5, -0.9], [3.6, 0.4], [3.6, -0.6]];
        const drivers: P[] = [[-3.6, 0.4], [-2.5, -0.9], [-1.85, 0.35], [1.85, 0.35], [2.5, -0.9], [3.6, 0.4], [-0.8, -2.6], [0.8, -2.6]];
        for (const off of [-0.09, 0.09]) {
          p.line(way.map(([x, y]): P => [x + off, y + off]), off > 0 ? 'brass' : 'iron', { width: 0.11 });
          for (const side of [-1, 1]) p.line([[off, -0.2 + off], [side * 0.8 + off, -1.4 + off], [side * 0.8 + off, -2.6]], off > 0 ? 'brass' : 'iron', { width: 0.11 });
        }
        chip(p, 0, -0.2, 'CAN', { w: 1.5, h: 0.9, legs: 3 });
        drivers.forEach(([x, y]) => {
          const far = Math.abs(x) + Math.abs(y), lit = ease(t, 0.7 + far * 0.75, 1 + far * 0.75) * (1 - ease(t, 6.5, 6.9));
          p.disc(x, y, 0.42, { fill: 'graphite' });
          p.disc(x, y, 0.27, { fill: lit > 0.5 ? 'goal' : 'iron', thick: 0 });
          if (lit > 0.02 && lit < 1) p.spot(x, y, 0.6, lit, 'goal');
        });
        p.label('motor driver', 3.7, 0.9, 'signal', 'up');
        p.label('two wires', -3.7, -0.9, 'signal', 'down');
      },
    },
  ],

  live: { formula: '(H + n) - (L + n) = d', say: () => 'What the motor measured at the last bit.' },
  won: ({ worst }) => `Noise moved the wires by up to {n:${num(worst, 1)} V}, more than the bars did. But it moved both alike. You read only the {d:gap}, so every bit was right.`,
});

/** Height of a voltage in the picture of the third step. */
function voltsAt(volts: number): number {
  return mix(-1.35, 4.45, (volts - 0.9) / 6);
}
