import { axes, clamp, defineLesson, DEG, during, ease, head, mix, motor, num, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { dial } from './l6-loops.ts';

const LOOPS = [
  { name: 'position', color: 'signal', hz: 10, lazy: 1.1, full: 1.4 },
  { name: 'speed', color: 'velocity', hz: 30, lazy: 5.5, full: 4 },
  { name: 'current', color: 'electric', hz: 120, lazy: 11, full: 3 },
] as const;

// The motor and the three loops of the game, step by step.
const TINY = 0.0005, OHM = 1, HENRY = 0.05, KT = 0.5, INERTIA = 0.02, PER_AMP = 145 * HENRY, VOLTS = 4;
const within = (x: number, most: number) => clamp(x, -most, most);
type Needles = readonly (readonly [told: number, does: number])[];
/** What the three dials show, as shares of the dial, 100 times a second. The speed loop dozes between the two times. */
function joint(seconds: number, dozes: number, wakes: number): Needles[] {
  const frames: Needles[] = [], due = [0, 0, 0], told = [0, 0, 0];
  let angle = 0.62 * Math.sin(0.4), speed = 0.4, amps = 0, volts = 0;
  for (let i = 0; i < seconds / TINY; i++) {
    const t = i * TINY;
    told[0] = 0.62 * Math.sin(0.75 * t + 0.4) + 0.3 * Math.sin(1.3 * t);
    LOOPS.forEach(({ hz, lazy }, k) => {
      if ((due[k] -= TINY) > 0) return;
      due[k] += 1 / (k === 1 && t > dozes && t < wakes ? lazy : hz);
      if (k === 0) told[1] = within(5 * (told[0] - angle), 3);
      else if (k === 1) told[2] = within(((25 * INERTIA) / KT) * (told[1] - speed), 1.6);
      else volts = within(PER_AMP * (told[2] - amps) + OHM * amps + KT * speed, VOLTS);
    });
    amps += ((volts - OHM * amps - KT * speed) / HENRY) * TINY;
    speed += ((KT * amps - 0.01 * speed) / INERTIA) * TINY;
    angle += speed * TINY;
    if (i % 20 === 0) frames.push([angle, speed, amps].map((does, k) => [told[k] / LOOPS[k].full, does / LOOPS[k].full] as const));
  }
  return frames;
}
let shaken: Needles[] | undefined;

/** The current in the winding while the orders of the speed loop come 30 times a second, and the current loop looks `hz` times. */
const ORDERS = 30, SPAN = 0.4, order = (t: number) => 0.8 + 0.5 * Math.sin(16 * (Math.floor(t * ORDERS + 1e-6) / ORDERS));
function winding(hz: number): P[] {
  const line: P[] = [];
  let amps = 0.8, volts = 0, due = 0;
  for (let i = 0; i <= SPAN / TINY; i++) {
    const t = i * TINY;
    if ((due -= TINY) <= 0) {
      due += 1 / hz;
      volts = within(PER_AMP * (order(t) - amps) + OHM * amps, VOLTS);
    }
    amps += ((volts - OHM * amps) / HENRY) * TINY;
    if (i % 4 === 0) line.push([t * 1000, amps]);
  }
  return line;
}

/** A small slip of paper with an order on it. */
function slip(p: Pen, x: number, y: number, text: string): void {
  p.box(x, y, 1.75, 0.8, { fill: 'white', round: 0.1, turn: -0.06 });
  p.text(text, x, y, { size: 0.5, color: 'goal' });
}

export default defineLesson({
  symbols: {
    n: { name: 'looks per order', digits: 1 },
    f_in: { name: 'inner loop', color: 'electric', unit: 'Hz' },
    f_out: { name: 'outer loop', color: 'velocity', unit: 'Hz' },
  },

  steps: [
    {
      say: 'A robot joint must react quickly, so three controllers share the work: {signal:position} orders a speed, {velocity:speed} orders a {electric:current} for the motor.',
      alt: 'Three robot heads in a row called position, speed and current. A slip with an order goes from one to the next: 60 degrees a second, then 1.2 amperes. Then the motor at the end turns its pointer to the green mark.',
      seconds: 8,
      still: 3.1,
      draw(p, t) {
        const seats = [-4.4, -1.1, 2.2] as const, y = 0.4, turn = 90 * DEG - 70 * DEG * ease(t, 4.7, 6.6), shaft: P = [4.5, -2.4];
        p.floor(-4.4);
        p.label('order: 70° to the right', -4.4, 3.2, 'goal', 'up');
        LOOPS.forEach(({ name, color }, i) => {
          const busy = during(t, 0.4 + 1.4 * i, 1.8 + 1.4 * i, 0.2);
          p.box(seats[i], y - 1.5, 2.5, 1.7, { fill: 'wood', round: 0.15 });
          p.box(seats[i], y - 1.5, 2, 0.35, { fill: color, round: 0.1, thick: 0 });
          head(p, seats[i], y + 0.35 + 0.12 * busy, 1.75, busy > 0.5 ? 'happy' : 'calm', 0.6);
          p.label(name, seats[i], y - 2.4, color, 'down');
        });
        p.box(shaft[0], -3.9, 2.6, 0.9, { fill: 'graphite', round: 0.1 });
        motor(p, ...shaft, 1.05, 0);
        const tip = (a: number, r: number): P => [shaft[0] + r * Math.cos(a), shaft[1] + r * Math.sin(a)];
        p.disc(...tip(20 * DEG, 1.35), 0.2, { fill: 'goal' });
        p.bar(shaft, tip(turn, 1.35), 0.24, { fill: 'steel' });
        p.disc(...shaft, 0.24, { fill: 'brass' });
        // The order goes on, and is a new one at every desk.
        for (const [i, text] of ['60 °/s', '1.2 A'].entries()) {
          const from = 1.5 + 1.4 * i, k = ease(t, from, from + 0.8);
          if (t > from && t < from + 1.4) slip(p, mix(seats[i], seats[i + 1], k), y + 1.9 + 0.8 * Math.sin(k * Math.PI), text);
        }
        if (t > 4.3 && t < 6.9) p.line([[seats[2] + 1.25, y - 1.5], [shaft[0], y - 1.5], [shaft[0], shaft[1] + 1.1]], 'electric', { width: 0.16 });
      },
    },
    {
      say: 'The closer to the motor, the faster. {signal:Position} looks once, {velocity:speed} three times, {electric:current} twelve times. So each order is done before the next.',
      alt: 'Three rows of blocks over a tenth of a second: one long block for position, three for speed, twelve short ones for current. A pointer runs along and the blocks light up under it.',
      seconds: 7,
      still: 3.6,
      draw(p, t) {
        const left = -2.9, wide = 8.5, now = clamp((t - 0.3) / 6), x = left + wide * now;
        p.floor(-4.1);
        LOOPS.forEach(({ name, color, hz }, i) => {
          const y = 2.9 - i * 2.35, n = hz / 10;
          head(p, -4.6, y, 1.35, 'calm', 0.8);
          p.label(name, -4.6, y - 0.7, color, 'down');
          for (let k = 0; k < n; k++) {
            const w = wide / n, on = now * n >= k;
            p.box(left + (k + 0.5) * w, y, w - 0.12, 1.25, { fill: on ? color : 'white', round: 0.12, thick: on ? 0.08 : 0.03 });
            if (n < 12) p.text(String(k + 1), left + (k + 0.5) * w, y, { size: 0.6, color: on ? 'white' : 'stone' });
          }
        });
        p.line([[x, 3.9], [x, -2.8]], 'ink', { width: 0.1 });
        p.label('a tenth of a second', left + wide / 2, -3, 'signal', 'down');
      },
    },
    {
      say: 'The {goal:green} order changes 30 times a second. A {f_in:current loop} that looks too rarely pushes far too long. Make it faster.',
      alt: 'A graph with a green staircase of orders and a teal line of the real current. When the current loop looks 15 times a second the line swings wildly. From about 90 on it follows the stairs.',
      seconds: 6,
      still: 5.9,
      drag: { f_in: { label: 'Current loop', min: 15, max: 150, value: 15, step: 15, at: ({ f_in }) => [-4.6 + (9.2 * (f_in - 15)) / 135, -4.1] } },
      numbers: ({ f_in }) => ({ f_out: ORDERS, n: f_in / ORDERS }),
      formula: 'n = f_in / f_out',
      twice: 'Inner loop twice as fast: twice as many looks for each order. Robots use about 3 to 10.',
      draw(p, t, { f_in, n }) {
        const until = 1000 * SPAN * clamp(t / 5.2), graph = axes(p, { x: 0, y: 1.3, w: 11.4, h: 7, from: [0, -1.9], to: [1000 * SPAN, 3.5], names: ['0.4 seconds', 'current in A'], marksY: [0, 1, 2, 3] });
        p.floor(-4.1);
        const stairs: P[] = [];
        for (let k = 0; k < SPAN * ORDERS; k++) stairs.push([(1000 * k) / ORDERS, order(k / ORDERS)], [Math.min(1000 * SPAN, (1000 * (k + 1)) / ORDERS), order(k / ORDERS)]);
        graph.line(stairs, 'goal', { width: 0.34, alpha: 0.45 });
        for (let k = 0; k < SPAN * ORDERS; k++) graph.dot((1000 * k) / ORDERS, 3.3, 'velocity', 0.13);
        for (let k = 0; k < SPAN * f_in - 1e-6; k++) if ((1000 * k) / f_in <= until) graph.dot((1000 * k) / f_in, -1.65, 'electric', 0.1);
        const line = winding(f_in).filter(([a]) => a <= until).map(([a, b]): P => [a, clamp(b, -1.4, 3)]);
        graph.line(line, 'electric', { width: 0.14 });
        p.label('new orders', ...graph.at(400, 3.3), 'velocity', 'down');
        p.label('looks', ...graph.at(400, -1.65), 'electric', 'up');
        p.label(n < 2.5 ? 'shakes' : 'does as told', ...graph.at(60, 2.6), n < 2.5 ? 'danger' : 'goal', 'right');
        p.line([[-4.6, -4.1], [4.6, -4.1]], '#aab4c8', { width: 0.24 });
      },
    },
    {
      say: '{goal:Green} is the order, the thin needle is what happens. Here speed dozes off, and position shakes too, although its orders are good.',
      alt: 'The three dials of the game. First every coloured needle covers its green one. Then the speed loop dozes off: its needles part, and the needles of the position part as well. The current still follows its orders.',
      seconds: 10,
      still: 5.5,
      draw(p, t) {
        shaken ??= joint(11, 3, 8.2);
        const pairs = shaken[Math.floor((t + 0.5) * 100)], asleep = t > 2.5 && t < 7.7, x = [-3.95, 0, 3.95];
        p.floor(-4.2);
        for (const side of [-2, 2]) p.arrow(side - 0.3, 2.9, 0.75, 0, 'goal', { width: 0.3 });
        LOOPS.forEach(({ name, color }, i) => {
          p.bar([x[i], 0.8], [x[i], -4.1], 0.2, { fill: 'steel' });
          dial(p, x[i], 0.8, 1.85, pairs[i][0], pairs[i][1], color);
          p.label(name, x[i], 2.9, color, 'up');
        });
        head(p, x[1], -2.6, 1.5, asleep ? 'dizzy' : 'happy');
        head(p, x[0], -2.6, 1.5, asleep && t > 3.2 ? 'worried' : 'happy');
        head(p, x[2], -2.6, 1.5, 'happy');
        if (asleep) p.label('dozes', x[1], -3.3, 'danger', 'down');
      },
    },
    {
      say: 'Every joint of a robot arm runs these three, thousands of times a second. In the game, one of them keeps dozing off. Watch the needles.',
      alt: 'A robot arm with three joints writes a smooth line. Beside every joint three small lights blink, slow for position, fast for current.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        p.floor(-4);
        const a = track(t, [[0, 100], [3, 70], [6, 100]]) * DEG, b = track(t, [[0, -70], [3, -40], [6, -70]]) * DEG, base: P = [-3.6, -2.6], elbow: P = [base[0] + 3.7 * Math.cos(a), base[1] + 3.7 * Math.sin(a)], wrist: P = [elbow[0] + 3.4 * Math.cos(a + b), elbow[1] + 3.4 * Math.sin(a + b)];
        p.box(base[0], -3.4, 2.4, 1.2, { fill: 'shell', round: 0.2 });
        p.bar(base, elbow, 0.75, { fill: 'sky' });
        p.bar(elbow, wrist, 0.6, { fill: 'sky' });
        head(p, wrist[0] + 0.9, wrist[1] - 0.2, 1.3, 'happy', 0.5);
        for (const [i, [x, y]] of [base, elbow, wrist].entries()) {
          p.disc(x, y, 0.62, { fill: 'graphite' });
          LOOPS.forEach(({ color, hz }, k) => {
            const beat = (t * hz) / 12 + i * 0.3, on = beat - Math.floor(beat) < 0.5, q = 90 * DEG + (k * 120 * DEG);
            p.fade(on ? 1 : 0.3, () => p.disc(x + 0.32 * Math.cos(q), y + 0.32 * Math.sin(q), 0.18, { fill: color, thick: 0.02 }));
          });
        }
        p.label('position', 4.2, 4.2, 'signal', 'down');
        p.label('speed', 4.2, 3.2, 'velocity', 'down');
        p.label('current', 4.2, 2.2, 'electric', 'down');
      },
    },
  ],

  live: {
    every: 0.4,
    say: ({ speedAsked, speed }) => `Speed: the order is {goal:${num(speedAsked / DEG)}}, it runs {velocity:${num(speed / DEG)}} °/s.`,
  },
  won: ({ positionHz, speedHz, currentHz, wrong }) => `Awake, they look {signal:${num(positionHz)}}, {velocity:${num(speedHz)}} and {electric:${num(currentHz)}} times a second, so each order is done before the next one. You needed ${wrong === 0 ? 'no wrong tap' : wrong === 1 ? 'one wrong tap' : `${num(wrong)} wrong taps`} to find who dozed.`,
});
