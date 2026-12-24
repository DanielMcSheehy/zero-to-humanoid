import { clamp, cross, DEG, defineLesson, during, ease, face, gear, mix, num, TAU, tick } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

// The gears of the game: 2.5 cm of bar for every tooth. The big one has 20 teeth, the small one 10.
const TOOTH = 0.025, M = 16.5; // metres, and units of the picture for one metre
const PITCH = TOOTH * M, MODULE = PITCH / Math.PI;
const radius = (teeth: number) => (teeth * TOOTH) / TAU;

/** A toothed bar from x0 to x1 with a gap at `gap`. Its teeth point up, or down with `way` -1. */
function bar(p: Pen, x0: number, x1: number, y: number, gap: number, way = 1, fill: Paint = 'steel'): void {
  const points: P[] = [[x1, y - way * 0.62], [x0, y - way * 0.62], [x0, y - way * 1.1 * MODULE]];
  for (let i = Math.ceil((x0 - gap) / PITCH - 0.1); gap + (i + 0.9) * PITCH <= x1 + 0.01; i++) {
    for (const [dx, high] of [[0.17, -1.1], [0.36, 0.9], [0.64, 0.9], [0.83, -1.1]]) points.push([gap + (i + dx) * PITCH, y + way * high * MODULE]);
  }
  points.push([x1, y - way * 1.1 * MODULE]);
  p.shape(points, { fill });
}
/** A gear that has rolled `turns` to the right from `x0` on a bar at height `y`. One tooth points down at the start. */
function roll(p: Pen, x0: number, y: number, teeth: number, turns: number, fill: Paint = 'player'): P {
  const r = radius(teeth) * M, at: P = [x0 + turns * TAU * r, y + r];
  gear(p, ...at, teeth, MODULE, -90 * DEG - turns * TAU, { fill });
  return at;
}

export default defineLesson({
  symbols: {
    x: { name: 'way', color: 'signal', unit: 'cm', times: 100 },
    r: { name: 'radius', color: 'goal', unit: 'cm', times: 100, digits: 1 },
    n: { name: 'turns', color: 'velocity', digits: 2 },
  },

  steps: [
    {
      say: 'These fingers close in a straight line. But the motor inside can only {velocity:spin}. How does that work?',
      alt: 'A gripper closes on a ball and opens again. Its cover fades: one gear sits between two toothed bars. It spins and pushes the bars in opposite directions, each with a finger.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const closed = ease(t, 0.6, 2) - ease(t, 2.6, 3.6) + ease(t, 4.6, 6) - ease(t, 6.8, 7.8), s = 2 * closed, r = radius(20) * M, y = 1.7;
        p.floor(-4.4);
        p.disc(0, -3.5, 0.9, { fill: 'rose' });
        // The gear turns left: the lower bar goes right and the upper bar goes left.
        for (const way of [1, -1]) {
          const x = -way * (3.2 - s), rail = y - way * r;
          p.box(x, (rail - 3.9) / 2, 0.6, rail + 3.7, { fill: 'graphite', round: 0.2 });
          bar(p, Math.min(x - 0.3, x + way * 4.9), Math.max(x + 0.3, x + way * 4.9), rail, way * s, way);
        }
        gear(p, 0, y, 20, MODULE, -90 * DEG + s / r, { fill: 'player' });
        p.fade(1 - ease(t, 3.2, 4.2), () => {
          p.box(0, y, 7.6, 4.6, { fill: 'shell', round: 0.5 });
          face(p, 0, y + 0.2, 2.6, closed > 0.8 ? 'happy' : 'calm');
        });
        const show = ease(t, 3.8, 4.4), speed = during(t, 4.6, 6, 0.2) - during(t, 6.8, 7.8, 0.2);
        p.fade(show, () => {
          p.twist(0, y, 0.95, (90 - 60 * Math.sign(speed)) * DEG, 150 * DEG * speed, 'velocity', { width: 0.26 });
          p.arrow(-1.7, y - r - 1, 1.6 * speed, 0, 'velocity', { width: 0.26 });
          p.arrow(1.7, y + r + 0.95, -1.6 * speed, 0, 'velocity', { width: 0.26 });
        });
      },
    },
    {
      say: 'The gear rolls and leaves its rim on the bar, like tape. One {velocity:turn} lays down exactly one rim: here {x:50 cm}.',
      alt: 'A yellow gear with green tape around its rim rolls along a toothed bar. The tape peels off and lies flat. After one turn it is 50 centimetres long: a little more than three gears side by side.',
      seconds: 9,
      still: 7.6,
      draw(p, t) {
        const x0 = -4.1, y = -1.4, turns = ease(t, 0.8, 5), wide = 2 * radius(20) * M, r = wide / 2, len = turns * TAU * r;
        p.mat();
        bar(p, -5.8, 5.8, y, x0);
        const at = roll(p, x0, y, 20, turns);
        // What is still on the rim starts at the bar and goes round against the clock.
        if (turns < 1) p.arc(...at, r - 0.3, -90 * DEG, 270 * DEG - turns * TAU, 'goal', { width: 0.2 });
        if (len > 0) p.line([[x0, y - 0.4], [x0 + len, y - 0.4]], 'goal', { width: 0.24 });
        p.label(`${num(turns, 2)} turns`, at[0], at[1] + r, 'velocity', 'up');
        for (let i = 0; i < 4; i++) {
          p.fade(ease(t, 5.4 + 0.4 * i, 5.8 + 0.4 * i), () => {
            const from = x0 + i * wide, to = Math.min(x0 + TAU * r, from + wide);
            p.line([[from, y - 1.05], [to, y - 1.05]], i % 2 ? 'signal' : 'velocity', { width: 0.3 });
            if (i === 1) p.label('3.14 gears wide', x0 + 1.5 * wide, y - 1.2, 'signal', 'down');
          });
        }
        if (len > 0.5) p.measure([x0, 3.1], [x0 + len, 3.1], `${num((len / M) * 100)} cm`, 'signal');
      },
    },
    {
      say: 'Both gears get the same one {velocity:turn}. The small one has half the rim, so it only gets {x:half as far}.',
      alt: 'A big and a small gear roll one turn on two bars towards a ball. The big one arrives. The small one stops half way and needs a second turn.',
      seconds: 9,
      still: 4.6,
      draw(p, t) {
        const x0 = -4.1, one = ease(t, 0.6, 3), two = ease(t, 5.4, 7.4), high = 0.9, low = -3.2, end = x0 + 0.5 * M;
        p.mat();
        for (const y of [high, low]) {
          bar(p, -5.8, 5.8, y, x0);
          p.line([[end, y + 0.2], [end, y + 3.2]], 'goal', { width: 0.12, dash: true });
        }
        const big = roll(p, x0, high, 20, one), small = roll(p, x0, low, 10, one + two);
        p.label(`${num(one, 1)} turns`, big[0], big[1] + 1.6, 'velocity', one > 0.8 ? 'left' : 'up');
        p.label(`${num(one + two, 1)} turns`, small[0], small[1] + 0.8, 'velocity', 'up');
        if (t > 3) tick(p, 1.9, high + 1.4, t - 3, 0.55);
        if (t > 3.2 && t < 5.4) cross(p, small[0] + 1.6, low + 1.1, t - 3.2, 0.5);
        if (t > 7.4) tick(p, 2.8, low + 0.8, t - 7.4, 0.5);
      },
    },
    {
      say: 'Roll it yourself. The {x:way} is the rim, 2π times the {r:radius}, as often as the gear {n:turns}.',
      alt: 'A gear on a toothed bar with a ruler below. A yellow knob rolls the gear. The dark line of the way grows with the turns.',
      drag: { n: { label: 'Turns', min: 0, max: 1, value: 0.1, step: 0.05, digits: 2, at: ({ n }) => [-4.1 + n * 0.5 * M, -0.6 + radius(20) * M] } },
      numbers: ({ n }) => ({ r: radius(20), x: TAU * radius(20) * n }),
      formula: 'x = 2 pi * r * n',
      twice: 'Twice the {n:turns}, or twice the {r:radius}: twice the {x:way}.',
      draw(p, _, { n, x, r }) {
        const x0 = -4.1, y = -0.6, at = [x0 + x * M, y + r * M] as const;
        p.mat();
        bar(p, -5.8, 5.8, y, x0);
        p.box(0, y - 1.35, 11.6, 1.2, { fill: 'wood', round: 0.08 });
        for (let i = 0; i <= 10; i++) {
          p.line([[x0 + i * 0.05 * M, y - 0.76], [x0 + i * 0.05 * M, y - (i % 2 ? 1 : 1.2)]], 'ink', { width: 0.05 });
          if (i % 2 === 0) p.text(String(i * 5), x0 + i * 0.05 * M, y - 1.52, { size: 0.42 });
        }
        roll(p, x0, y, 20, n);
        p.line([[at[0], at[1]], [at[0] - Math.sin(n * TAU) * r * M, at[1] - Math.cos(n * TAU) * r * M]], 'goal', { width: 0.16 });
        if (x > 0) p.line([[x0, y - 0.45], [at[0], y - 0.45]], 'signal', { width: 0.26 });
        p.twist(...at, 1.75, 90 * DEG, -Math.max(0.0001, clamp(n * 300, 0, 300)) * DEG, 'velocity', { width: 0.2 });
        p.label(`${num(n, 2)} turns`, at[0], at[1] + 2, 'velocity', 'up');
        if (x > 0) p.label(`${num(100 * x)} cm`, (x0 + at[0]) / 2, y - 1.9, 'signal', 'down');
      },
    },
    {
      say: 'Printers, lifts and car steering slide this way. In the game, check first {x:how far} one turn of your gear goes.',
      alt: 'A robot head hangs from a cart. The gear of the cart rolls along a long toothed bar under the ceiling, and the cart carries a box from left to right.',
      seconds: 8,
      still: 2.6,
      draw(p, t) {
        const go = ease(t, 0.8, 3) - ease(t, 4.6, 6.8), x = mix(-3.4, 3.4, go), y = 3.2, r = radius(20) * M, held = t < 3.7, down = during(t, 3, 4.5, 0.6), gone = ease(t, 7.2, 7.9);
        p.floor(-4);
        bar(p, -5.8, 5.8, y, 0, -1);
        p.box(x, y - r, 1.5, 0.9 + 2 * r, { fill: 'shell', round: 0.3 });
        gear(p, x, y - r, 20, MODULE, 90 * DEG + x / r, { fill: 'player' });
        // The cart hangs under the bar and lets a gripper down.
        const hand = -1 - 1.55 * down;
        p.box(x, hand / 2, 0.34, 0.4 - hand, { fill: 'steel', round: 0.1 });
        const boxY = held ? hand - 1.05 : -3.35;
        p.fade(1 - gone, () => p.box(held ? x : 3.4, boxY, 1.3, 1.3, { fill: 'wood', round: 0.1 }));
        p.fade(gone, () => p.box(-3.4, -2.05, 1.3, 1.3, { fill: 'wood', round: 0.1 }));
        p.box(x, hand - 0.3, 1.7, 0.3, { fill: 'graphite', round: 0.1 });
        for (const side of [-1, 1]) p.box(x + side * (held || gone > 0 ? 0.76 : 0.95), hand - 0.8, 0.2, 1, { fill: 'graphite', round: 0.08 });
        const speed = during(t, 0.8, 3, 0.5) - during(t, 4.6, 6.8, 0.5);
        p.arrow(x + Math.sign(speed) * 1.1, -0.2, 1.7 * speed, 0, 'velocity', { width: 0.3 });
        p.twist(x, y - r, 0.85, (90 - 60 * Math.sign(speed)) * DEG, 200 * DEG * speed, 'velocity', { width: 0.24 });
      },
    },
  ],

  live: {
    formula: 'x = 2 pi * r * n',
    say: ({ ball, left }) => (left > 0 ? `The ball will drop at {x:${num(100 * ball)} cm}.` : 'All six balls are in the basket.'),
  },
  won: ({ last, C }) => `The last ball fell ${num(100 * Math.abs(last))} cm from the middle. That is ${num(Math.abs(last) / C, 2)} {n:turns} of the small gear, and only ${num(Math.abs(last) / C / 2, 2)} of the big one, with twice the rim.`,
});
