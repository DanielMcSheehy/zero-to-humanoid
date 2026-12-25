import { axes, clamp, crate, defineLesson, ease, mix, num, robot, rope, spring, track } from '@lesson';
import type { P, Pen } from '@lesson';

const SOFT = 100; // N/m, one spring of the game: 1 N for every centimetre
const WEIGHT = 10; // N, stretches it by 10 cm

/** A spring that swings a little before it hangs still. `s` seconds after the weight was let go. */
const settle = (s: number) => (s <= 0 ? 0 : 1 - Math.exp(-3.5 * s) * Math.cos(11 * s));

/** The cup on its spring. Picture and graph share their x: 16 units for a metre, no stretch at x = -3.2. */
const WALL = -5.1, FREE = -3.2, WIDE = 16;
function cup(p: Pen, stretch: number, y: number, springs: number): number {
  const x = FREE + stretch * WIDE;
  p.box(0.1, y - 0.85, 10.8, 0.25, { fill: 'shell', round: 0.1 });
  p.box(WALL - 0.2, y, 0.5, 1.9, { fill: 'graphite' });
  for (let i = 0; i < springs; i++) spring(p, [WALL, y + (springs > 1 ? 0.34 - 0.68 * i : 0)], [x - 0.15, y + (springs > 1 ? 0.34 - 0.68 * i : 0)], { turns: 8, width: springs > 1 ? 0.5 : 0.7 });
  p.box(x, y, 0.36, 1.4, { fill: 'steel', round: 0.1 });
  return x;
}
/** The graph below it: its zero lies exactly under the relaxed cup. */
const graphOf = (p: Pen, y: number, h: number, top: number, marksY: readonly number[]) =>
  axes(p, { x: 0.07, y, w: 8.24, h, from: [0, 0], to: [44, top], names: ['stretch, cm', 'force, N'], marksX: [0, 10, 20, 30], marksY });

export default defineLesson({
  symbols: {
    F: { name: 'force', color: 'force', unit: 'N' },
    n: { name: 'springs' },
    k: { name: 'stiffness', unit: 'N/cm', digits: 1, times: 0.01 },
    x: { name: 'stretch', color: 'signal', unit: 'cm', times: 100 },
  },

  steps: [
    {
      say: 'Some robot joints measure force with a spring, because a spring is so regular: each {F:weight} you hang up pulls it down by the same {x:step}.',
      alt: 'A robot hangs three equal weights on a spring, one by one. A ruler shows 10, 20 and 30 centimetres.',
      seconds: 9,
      still: 7.6,
      draw(p, t) {
        const top = 4.3, x0 = -0.7, gone = ease(t, 8.3, 8.8), hung = [1.2, 3.2, 5.2];
        const down = hung.reduce((sum, at) => sum + settle(t - at), 0) * (1 - gone), end = top - 2.2 - down * 1.15;
        p.floor(-4.4);
        p.box(-0.9, top + 0.15, 5.6, 0.35, { fill: 'graphite' });
        p.box(-3.1, 0.2, 1.5, 6.6, { fill: 'shell', round: 0.2 });
        for (let i = 0; i <= 3; i++) {
          const y = top - 2.2 - i * 1.15, seen = i === 0 ? 1 : ease(t, hung[i - 1] + 0.7, hung[i - 1] + 1) * (1 - gone);
          p.line([[-2.75, y], [-2.35, y]], 'signal', { width: 0.08 });
          p.text(`${i * 10}`, -3.3, y, { size: 0.55 });
          p.fade(seen, () => p.line([[-2.3, y], [x0 - 0.1, y]], 'signal', { width: 0.06, dash: true }));
          if (i > 0) p.fade(seen, () => p.label(`${i * WEIGHT} N`, -3.9, y, 'force', 'left'));
        }
        p.text('cm', -3.1, 2.95, { size: 0.45 });
        spring(p, [x0, top], [x0, end], { turns: 9, width: 0.8 });
        p.disc(x0, end, 0.16, { fill: 'graphite' });
        // The robot brings the next weight, then goes for another one.
        const turn = hung.findIndex((at) => t < at + 0.5), at = turn < 0 ? 99 : hung[turn], home: P = [1.9, -2.7], slot = (i: number) => end - 0.55 - i * 0.86;
        const k = turn < 0 ? 0 : ease(t, at - 1, at - 0.1) * (1 - ease(t, at, at + 0.5)), below = slot(Math.max(0, turn));
        const hand: P = [mix(home[0], x0 + 0.75, k), mix(home[1], below, k)];
        for (let i = 0; i < 3; i++) {
          if (t >= hung[i]) p.fade(1 - gone, () => {
            if (i === 0) rope(p, [[x0, end], [x0, slot(0)]], 0.08);
            p.box(x0, slot(i), 1.35, 0.78, { fill: 'brass', round: 0.14 });
            p.text(`${WEIGHT} N`, x0, slot(i), { size: 0.45 });
          });
        }
        robot(p, 3.4, -4.4, { size: 5, mood: t > 6 && t < 8.3 ? 'happy' : 'calm', look: -0.8, left: hand });
        if (turn >= 0 && t < at) {
          p.box(hand[0] - 0.75, hand[1], 1.35, 0.78, { fill: 'brass', round: 0.14 });
          p.text(`${WEIGHT} N`, hand[0] - 0.75, hand[1], { size: 0.45 });
        }
      },
    },
    {
      say: 'Pull the cup. {x:Stretch} and {F:force} grow together, so the graph is a straight line.',
      alt: 'A cup on a spring, and a graph right below it. The further the cup is pulled, the longer the orange arrow and the higher the point on a straight line.',
      drag: { x: { label: 'Stretch', min: 0, max: 0.4, value: 0.06, step: 0.01, at: ({ x }) => [FREE + x * WIDE, 2.3] } },
      numbers: ({ x }) => ({ F: SOFT * x }),
      draw(p, t, { x, F }) {
        p.floor(1.45);
        const at = cup(p, x, 2.3, 1), graph = graphOf(p, -1.95, 5.1, 48, [0, 10, 20, 30, 40]), [gx, gy] = graph.at(x * 100, F);
        graph.line([[0, 0], [40, 40]], 'force', { width: 0.07, dash: true, alpha: 0.4 });
        graph.under((a) => a, 'force', 0.15, 0, x * 100);
        graph.curve((a) => a, 'force', { until: x * 100, width: 0.15 });
        p.line([[at, 1.3], [gx, gy]], 'signal', { width: 0.06, dash: true });
        p.disc(gx, gy, 0.2, { fill: 'force' });
        const pull = F * 0.09 * (1 + 0.02 * Math.sin(t * 9));
        p.arrow(at, 3.6, -pull, 0, 'force', { width: 0.34 });
        p.label(`${num(F)} N`, at, 3.6, 'force', 'right');
        p.label(`${num(x * 100)} cm`, gx, gy, 'signal', 'right');
      },
    },
    {
      say: 'The same {F:weight} hangs on one spring and on two. Side by side, each spring carries half, so it {x:stretches} only half as far.',
      alt: 'Two equal boxes of 30 newtons are let go. On one spring the box stops at 30 centimetres. On two springs side by side it stops at 15 centimetres.',
      seconds: 7,
      still: 5,
      draw(p, t) {
        const top = 4.3, long = 2, cm = 0.13, fall = settle((t - 0.9) * 0.8) * (1 - ease(t, 6.2, 6.8));
        p.floor(-4.5);
        p.box(0, top + 0.15, 11, 0.35, { fill: 'graphite' });
        p.line([[-5.4, top - long], [5.4, top - long]], 'signal', { width: 0.06, dash: true });
        // What one would guess for both: the stretch of one spring.
        p.line([[-1.6, top - long - 30 * cm], [5.4, top - long - 30 * cm]], 'danger', { width: 0.06, dash: true, alpha: 0.6 * ease(t, 2.4, 3) * (1 - ease(t, 6.2, 6.6)) });
        for (const [x, n] of [[-3, 1], [2.6, 2]] as const) {
          const stretch = (30 / n) * fall, end = top - long - stretch * cm;
          for (let i = 0; i < n; i++) {
            const sx = x + (n > 1 ? i * 1.3 - 0.65 : 0);
            spring(p, [sx, top], [sx, end], { turns: 8, width: 0.7 });
            p.arrow(sx + (i || n < 2 ? 0.75 : -0.75), end - 0.1, 0, Math.max(0, stretch) * 0.075, 'force', { width: 0.3 });
          }
          p.box(x, end - 0.1, n > 1 ? 2.1 : 0.9, 0.22, { fill: 'graphite', round: 0.08 });
          crate(p, x, end - 0.98, 1.55, '30 N');
          if (t > 2.4 && t < 6.2) {
            const side = n > 1 ? 1 : -1;
            p.measure([x + side * 1.75, end], [x + side * 1.75, top - long], `${num(stretch)} cm`, 'signal', { side: n > 1 ? 'right' : 'left' });
            p.label(n > 1 ? '15 N + 15 N' : '30 N', x + (n > 1 ? 0 : 0.75), end + (30 / n) * 0.075, 'force', n > 1 ? 'up' : 'right');
          }
        }
      },
    },
    {
      say: '{k:Stiffness} is the {F:force} for every centimetre of {x:stretch}. A stiffer spring makes the line steeper, and so does a second spring.',
      alt: 'A graph of force against stretch. The line of two springs climbs twice as steeply as the line of one spring.',
      seconds: 10,
      still: 8.4,
      formula: 'F = n * k * x',
      twice: 'Twice the {x:stretch}: twice the {F:force}. Twice as many {n:springs}: twice the {F:force} too.',
      numbers: (_, t) => {
        const two = t >= 4.6, x = 0.01 * Math.round(30 * (two ? ease(t, 5, 7.6) : ease(t, 0.4, 3)));
        const n = two ? 2 : 1;
        return { n, k: SOFT, x, F: n * SOFT * x };
      },
      draw(p, _, { n, k, x, F }) {
        const two = n > 1;
        p.floor(2.35);
        const at = cup(p, x, 3.2, n), graph = graphOf(p, -1.55, 6.3, 68, [0, 30, 60]);
        if (two) graph.line([[0, 0], [30, 30]], 'force', { width: 0.1, alpha: 0.45 });
        if (two) p.label('one spring', ...graph.at(30, 30), 'force', 'right');
        graph.curve((a) => (a * n * k) / 100, 'force', { until: x * 100, width: 0.17 });
        const [gx, gy] = graph.at(x * 100, F);
        p.line([[at, 2.2], [gx, gy]], 'signal', { width: 0.06, dash: true });
        p.disc(gx, gy, 0.22, { fill: 'force' });
        p.arrow(at, 4.45, -F * 0.055, 0, 'force', { width: 0.3 });
        p.label(`${num(F)} N`, gx, gy, 'force', 'left');
      },
    },
    {
      say: 'A spring in a robot joint tells by its {x:stretch} how hard the robot pulls. In the game, say first where a load will stop.',
      alt: 'A robot pulls a heavy box with a rope. A magnifier shows the spring inside its arm: the harder the pull, the longer the spring.',
      seconds: 7,
      still: 3.2,
      draw(p, t) {
        const k = track(t, [[0.4, 0], [1.8, 0.5], [2.4, 0.5], [3.4, 1], [4.6, 1], [6.4, 0]]), hand: P = [-1.7 - 0.15 * k, -1.7], lens: P = [1.3, 1.9];
        p.floor(-4.2);
        rope(p, [hand, [2.7, -2.5]], 0.12);
        crate(p, 3.8, -3.1, 2.2, '8 kg');
        robot(p, -3.6 - 0.2 * k, -4.2, { size: 4.8, lean: 0.12 * k, mood: k > 0.7 ? 'worried' : 'calm', look: 0.8, right: hand });
        p.arrow(-0.9, -1.35, -2.4 * k, 0, 'force', { width: 0.3 });
        p.line([[-2.25, -1.3], [lens[0] - 1.9, lens[1] - 1.4]], 'graphite', { width: 0.08 });
        p.disc(...lens, 2.5, { fill: 'graphite' });
        p.disc(...lens, 2.28, { fill: 'sky', thick: 0 });
        const end = lens[0] - 0.2 + 1.3 * k;
        p.window(...lens, 2.28, () => {
          p.box(lens[0] - 2.2, lens[1], 1.5, 1.5, { fill: 'graphite', round: 0.1 });
          spring(p, [lens[0] - 1.45, lens[1]], [end, lens[1]], { turns: 6, width: 0.9 });
          p.box(end + 1.2, lens[1], 2.4, 0.5, { fill: 'graphite', round: 0.1 });
          p.box(end + 0.05, lens[1], 0.3, 1.3, { fill: 'graphite', round: 0.1 });
        });
        p.measure([lens[0] - 0.2, lens[1] - 1], [Math.max(end, lens[0] - 0.19), lens[1] - 1], k > 0.05 ? `${num(3 * k, 1)} cm` : '', 'signal', { side: 'down' });
        p.label(`${num(27 * clamp(k))} N`, -1.7, -1.2, 'force', 'up');
      },
    },
  ],

  live: {
    formula: 'F = n * k * x',
    say: ({ n, weight, left }) => (left ? `Weight: {F:${num(weight)} N}, on ${n === 1 ? 'one spring' : 'two springs'}.` : 'All four stopped in the ring.'),
  },
  won: ({ n, k, weight, set }) => `The last ${num(weight)} N hung on ${n} springs of ${num(k / 100)} N/cm: ${num(weight)} ÷ ${num((n * k) / 100)} = ${num((weight * 100) / n / k)} cm. You said {x:${num(set * 100)} cm}. There the {F:springs} pull up as hard as the weight pulls down.`,
});
