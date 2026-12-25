import { axes, clamp, defineLesson, ease, mix, num, robot, tick } from '@lesson';
import type { P, Pen } from '@lesson';

/** A launcher as in the game, seen from the side. */
function launcher(p: Pen, x: number, y: number): void {
  p.bar([x, y + 0.9], [x + 0.75, y + 1.65], 0.62, { fill: 'iron' });
  p.box(x - 0.1, y + 0.45, 1.5, 0.9, { fill: 'shell', round: 0.18 });
  p.box(x - 0.1, y + 0.14, 1.8, 0.28, { fill: 'graphite', round: 0.08 });
}
function cup(p: Pen, x: number, y: number): void {
  p.shape([[x - 0.75, y + 1], [x - 0.6, y], [x + 0.6, y], [x + 0.75, y + 1]], { fill: 'brass', round: 0.08 });
}
/** The see-through red square between a dot and the line: it stands on the miss, to one side. */
function square(p: Pen, x: number, from: number, to: number, side = 1): void {
  const size = Math.abs(to - from);
  if (size < 0.03) return;
  p.area([[x, from], [x + side * size, from], [x + side * size, to], [x, to]], 'danger', 0.4);
  p.line([[x, from], [x, to]], 'danger', { width: 0.1 });
}

// Steps 2 and 3: a launcher with eight throws. Power 1 to 8, landing in centimetres. Not one of the two launchers of the game.
const LANDED = [20, 21, 48, 38, 63, 73, 69, 103], MIDDLE = 4.5, MEAN = LANDED.reduce((a, b) => a + b, 0) / 8;
const misses = (slope: number) => LANDED.map((cm, i) => cm - (MEAN + slope * (i + 1 - MIDDLE)));
const total = (slope: number) => misses(slope).reduce((sum, e) => sum + e * e, 0);
const BEST = LANDED.reduce((sum, cm, i) => sum + (cm - MEAN) * (i + 1 - MIDDLE), 0) / LANDED.reduce((sum, _, i) => sum + (i + 1 - MIDDLE) ** 2, 0);
/** The chart of both steps: one power is as wide as ten centimetres are high, so that a square is a square. */
const CM = 0.072, chart = (power: number, cm: number): P => [-5.2 + power * 0.92, -3.6 + cm * CM];

function dots(p: Pen, slope: number, shown = 8): void {
  misses(slope).forEach((e, i) => {
    if (i >= shown) return;
    const [x, y] = chart(i + 1, LANDED[i]);
    square(p, x, y - e * CM, y, e > 0 ? -1 : 1);
    p.disc(x, y, 0.17, { fill: 'signal', thick: 0.03 });
  });
}
const board = (p: Pen) => {
  p.box(-1.2, 0.35, 9.2, 8.6, { fill: 'white', round: 0.25 });
  p.line([chart(0.1, 108), chart(0.1, 2), chart(8.9, 2)], '#8d97ad', { width: 0.05 });
  p.text('where it lands', chart(0.1, 0)[0], 4.25, { size: 0.34, color: '#566080', align: 'left' });
  p.text('power', chart(4.5, 0)[0], -3.75, { size: 0.34, color: '#566080' });
};
const straight = (p: Pen, slope: number, color: 'player' | 'signal') => p.line([chart(0.4, MEAN + slope * (0.4 - MIDDLE)), chart(8.6, MEAN + slope * (8.6 - MIDDLE))], color, { width: 0.15 });

// Step 5: a hand that weighs. The sensor gives 6 units for every newton and a little for the empty hand.
const WEIGHTS = [2, 4, 6, 8], SIGNAL = [15, 27, 38, 51], RISE = 5.95, EMPTY = 3;

export default defineLesson({
  symbols: {
    S: { name: 'red area', color: 'danger', unit: 'cm²', times: 1e4 },
    a: { name: 'miss 1', color: 'signal', unit: 'cm', times: 100 },
    b: { name: 'miss 2', color: 'signal', unit: 'cm', times: 100 },
    c: { name: 'miss 3', color: 'signal', unit: 'cm', times: 100 },
    e: { name: 'biggest miss', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    A: { name: 'its square', color: 'danger', unit: 'cm²', times: 1e4 },
  },

  steps: [
    {
      say: 'A robot that relies on a single test will aim badly. Three throws with the same power land in three places, and none of them is quite right.',
      alt: 'A launcher throws three balls with the same power. They land at three different places around a cup. None goes in.',
      seconds: 7,
      still: 6.2,
      draw(p, t) {
        const y = -3, from: P = [-4, y + 1.7], places = [1.2, 4, -0.2];
        p.floor(y);
        cup(p, 2.4, y);
        places.forEach((x, i) => {
          const s = t - 0.4 - 1.7 * i, k = clamp(s / 1.1), at = (u: number): P => [mix(from[0], x, u), mix(from[1], y + 0.24, u) + 17 * u * (1 - u)];
          if (s < 0) return;
          p.line(Array.from({ length: 30 }, (_, j) => at((k * j) / 29)), 'signal', { width: 0.06, dash: true, alpha: s > 1.1 ? 0.35 : 0.8 });
          p.disc(...at(k), 0.24, { fill: 'rubber' });
          if (s > 1.1) p.label(['1st', '2nd', '3rd'][i], x, y - 0.35, 'signal', 'down');
        });
        launcher(p, -4.6, y);
        p.label('power 5', -4.6, y - 0.35, 'signal', 'down');
        if (t > 5.2) p.text('?', 2.4, y + 2, { size: 1.4 });
      },
    },
    {
      say: 'So throw with many powers and lay a line through the dots. Every {a:miss} becomes a {S:red square}, which makes big misses count for a lot.',
      alt: 'Eight dots appear on a chart. A line is laid through the first and the last dot. The misses in between grow into red squares. Then the line turns a little and the squares get smaller together.',
      seconds: 9,
      still: 5.4,
      draw(p, t) {
        // From the line through the first and the last dot to the best one.
        const ends = (LANDED[7] - LANDED[0]) / 7, k = ease(t, 6, 7.6), at = (power: number) => mix(LANDED[0] + ends * (power - 1), MEAN + BEST * (power - MIDDLE), k), grow = ease(t, 3.4, 4.8);
        p.floor(-4.3);
        p.at(1.2, 0, {}, () => {
          board(p);
          LANDED.forEach((cm, i) => {
            const [x, y] = chart(i + 1, cm), line = chart(i + 1, at(i + 1))[1], since = t - 0.2 - 0.2 * i;
            if (t > 2.4) {
              p.line([[x, y], [x, line]], 'danger', { width: 0.1 });
              p.fade(grow, () => square(p, x, line, y, y > line ? -1 : 1));
            }
            if (since > 0) p.disc(x, y, 0.17 * Math.min(1, since * 4), { fill: 'signal', thick: 0.03 });
          });
          if (t > 2) p.line([chart(0.4, at(0.4)), chart(mix(0.4, 8.6, ease(t, 2, 2.8)), at(mix(0.4, 8.6, ease(t, 2, 2.8))))], 'player', { width: 0.15 });
          if (t > 2.8 && t < 6) p.label('through two dots', ...chart(6.4, 26), 'signal');
          if (t > 7.6) p.label('close to all', ...chart(6.4, 26), 'goal');
        });
      },
    },
    {
      say: 'Turn the line. The big square on the right is all the red squares put together. How small can you get it?',
      alt: 'A chart with eight dots, a line with a yellow knob at its end, and red squares on the misses. A big red square on the right shows the total. It is smallest for one slope.',
      seconds: 4,
      drag: { slope: { label: 'Steepness', min: 5, max: 14, value: 5.5, step: 0.1, unit: 'cm', digits: 1, at: ({ slope }) => chart(8.6, MEAN + slope * (8.6 - MIDDLE)) } },
      draw(p, t, { slope }) {
        const sum = total(slope), side = Math.sqrt(sum) * CM, least = Math.sqrt(total(BEST)) * CM, good = sum < 1.12 * total(BEST);
        p.floor(-4.3);
        board(p);
        dots(p, slope);
        straight(p, slope, 'player');
        const x = 5.75, y = -4;
        p.box(x - side / 2, y + side / 2, side, side, { fill: 'danger', round: 0.05, thick: 0.04 });
        p.line([[x, y], [x - least, y], [x - least, y + least], [x, y + least], [x, y]], good ? 'goal' : 'white', { width: 0.1, alpha: 0.8 + 0.2 * Math.sin((t / 2) * Math.PI * 2) });
        p.label(`${num(sum)} cm²`, Math.min(4.6, x - side / 2), y + side + 0.1, good ? 'goal' : 'danger');
      },
    },
    {
      say: 'A line through two of the dots misses the third one badly: 36 cm². Share the misses, and the {S:red area} shrinks to 24.',
      alt: 'Three dots, two at height 0 and one at height 6. A line on the two lower dots leaves one red square of 36. Moved up by 2, it leaves squares of 4, 4 and 16: together 24.',
      seconds: 8,
      still: 5.4,
      formula: 'S = a^2 + b^2 + c^2',
      twice: 'Twice the {a:miss}: four times the area. So one far dot pulls hard at the line.',
      numbers: (_, t) => {
        const h = 0.02 * (ease(t, 2, 4) - ease(t, 7.2, 7.9));
        return { a: h, b: h, c: 0.06 - h, S: 2 * h ** 2 + (0.06 - h) ** 2 };
      },
      draw(p, _, { a, c, S }) {
        const cm = 0.78, base = -2.4, line = base + 100 * a * cm, xs = [-4.7, -2.4, 0.1], ys = [base, base, base + 6 * cm];
        p.floor(-4);
        p.box(0, 0.15, 11.6, 7.7, { fill: 'white', round: 0.25 });
        for (let i = 0; i <= 6; i += 2) {
          p.line([[-5.1, base + i * cm], [5.2, base + i * cm]], '#dfe5ef', { width: 0.04 });
          p.text(`${i}`, -5.4, base + i * cm, { size: 0.42, color: '#566080' });
        }
        xs.forEach((x, i) => {
          const miss = 100 * (i < 2 ? a : c), size = miss * cm;
          square(p, x, line, ys[i]);
          if (miss > 0.9) p.text(num(miss * miss), x + size / 2, (line + ys[i]) / 2, { size: i < 2 ? 0.5 : 0.9, color: 'danger' });
        });
        p.line([[-5.1, line], [5.2, line]], 'player', { width: 0.15 });
        xs.forEach((x, i) => p.disc(x, ys[i], 0.22, { fill: 'signal' }));
        p.label(`${num(1e4 * S)} cm²`, 3.6, base + 6 * cm + 0.1, S < 0.00245 ? 'goal' : 'danger');
        p.label(`${num(100 * c)} cm`, xs[2], (line + ys[2]) / 2, 'signal', 'left');
      },
    },
    {
      say: 'Robots calibrate scales, cameras and motors with such lines. The line then answers new questions. In the game: how much power for this cup?',
      alt: 'A robot holds an apple. Its hand gives a signal of 33. On a chart with four test weights and a line, the signal goes across to the line and down: the apple weighs 5 newtons.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const y = -4, lift = ease(t, 0.6, 1.8), hand: P = [-2.6, -1.2 + 1.2 * lift], reading = EMPTY + RISE * 5;
        p.floor(y);
        robot(p, -4.2, y, { size: 4.3, look: 0.6, mood: t > 6 ? 'happy' : 'calm', right: hand });
        p.disc(hand[0] + 0.1, hand[1] + 0.62, 0.45, { fill: 'rose' });
        p.line([[hand[0] + 0.1, hand[1] + 1], [hand[0] + 0.25, hand[1] + 1.3]], 'graphite', { width: 0.09 });
        const graph = axes(p, { x: 2.3, y: 0.4, w: 6.9, h: 7.6, from: [0, 0], to: [10, 60], names: ['weight, N', 'signal'], marksX: [2, 5] });
        graph.line([[0, EMPTY], [9.4, EMPTY + RISE * 9.4]], 'player', { width: 0.13 });
        WEIGHTS.forEach((w, i) => graph.dot(w, SIGNAL[i], 'signal', 0.17));
        const over = 5 * ease(t, 2.4, 3.8), down = ease(t, 4, 5.2);
        if (t > 2) graph.line([[0, reading], [over, reading], ...(down > 0 ? [[5, mix(reading, 0, down)] as const] : [])], 'goal', { width: 0.12 });
        if (t > 1.8) p.label(num(reading), ...graph.at(0, reading), 'signal', 'left');
        if (t > 5.2) p.label('5 N', ...graph.at(5, 0), 'goal', 'up');
        tick(p, -4.3, 2, t - 5.6, 0.5);
      },
    },
  ],

  live: {
    formula: 'e^2 = A',
    say: ({ S }) => (S > 0 ? `All eight squares together: {S:${num(1e4 * S)} cm²}.` : 'No line fits before there are dots.'),
  },
  won: ({ first, second }) => `Your lines left {S:${num(1e4 * first)}} and {S:${num(1e4 * second)} cm²} of red. No line met every dot, but with all misses small, it could tell the power for cups that you had never tried.`,
});
