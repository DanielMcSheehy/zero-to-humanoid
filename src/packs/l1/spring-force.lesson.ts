import { axes, clamp, crate, cross, defineLesson, during, ease, face, mix, num, robot, rope, spring, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const SOFT = 90; // N/m, one spring of the game
const WEIGHT = 9; // N, stretches it by 10 cm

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

// The shot, in the measures of the game: the ball falls 0.35 m to the rim and 0.57 m to the floor.
const S = 6.5, REST = -2.6, BALL = 1.1, BUCKET = 1.75, FLOOR = BALL - 0.62 * S, SLOW = 4;
/** Speed of ball and cup, 0.57 kg, after a stretch of 0.2 m. */
const speed = (springs: number) => 0.2 * Math.sqrt((SOFT * springs) / 0.57);

export default defineLesson({
  symbols: {
    F: { name: 'force', color: 'force', unit: 'N' },
    k: { name: 'stiffness', unit: 'N/m' },
    x: { name: 'stretch', color: 'signal', unit: 'cm', times: 100 },
  },

  steps: [
    {
      say: 'Hang up {F:weight} after {F:weight}. Each one pulls the spring down by the same {x:step}.',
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
      say: 'Pull the cup. {x:Stretch} and {F:force} grow in step, so the line is straight.',
      alt: 'A cup on a spring, and a graph right below it. The further the cup is pulled, the longer the orange arrow and the higher the point on a straight line.',
      drag: { x: { label: 'Stretch', min: 0, max: 0.4, value: 0.06, step: 0.01, unit: 'm', digits: 2, at: ({ x }) => [FREE + x * WIDE, 2.3] } },
      numbers: ({ x }) => ({ k: SOFT, F: SOFT * x }),
      draw(p, t, { x, F }) {
        p.floor(1.45);
        const at = cup(p, x, 2.3, 1), graph = graphOf(p, -1.95, 5.1, 44, [0, 9, 18, 27, 36]), [gx, gy] = graph.at(x * 100, F);
        graph.line([[0, 0], [40, 36]], 'force', { width: 0.07, dash: true, alpha: 0.4 });
        graph.under((a) => a * 0.9, 'force', 0.15, 0, x * 100);
        graph.curve((a) => a * 0.9, 'force', { until: x * 100, width: 0.15 });
        p.line([[at, 1.3], [gx, gy]], 'signal', { width: 0.06, dash: true });
        p.disc(gx, gy, 0.2, { fill: 'force' });
        const pull = F * 0.1 * (1 + 0.02 * Math.sin(t * 9));
        p.arrow(at, 3.6, -pull, 0, 'force', { width: 0.34 });
        p.label(`${num(F)} N`, at, 3.6, 'force', 'right');
        p.label(`${num(x * 100)} cm`, gx, gy, 'signal', 'right');
      },
    },
    {
      say: 'A second spring beside the first adds its own {F:force}. Same {x:stretch}, and now the ball flies too far.',
      alt: 'One spring throws a ball into a bucket with 18 newtons. Two springs, stretched just as far, pull with 36 newtons, and the ball flies over the bucket.',
      seconds: 10,
      still: 6.6,
      draw(p, t) {
        const two = t >= 4.6, s = two ? t - 4.6 : t, count = two ? 2 : 1, off = s - 2.4, v = speed(count);
        const back = 0.2 * (off < 0 ? ease(s, 0.4, 1.5) : 1 - ease(off, 0, 0.3)), x = REST - back * S;
        p.floor(FLOOR);
        p.box(-3.5, BALL - 0.5, 3.1, 0.26, { fill: 'shell', round: 0.08 });
        for (const leg of [-4.6, -2.5]) p.box(leg, (BALL - 0.63 + FLOOR) / 2, 0.24, BALL - 0.63 - FLOOR, { fill: 'graphite', round: 0.05, thick: 0.04 });
        // The ball: it leaves the cup where the spring is relaxed, then falls.
        const tau = Math.max(0, (off - 0.2) / SLOW), end = two ? 0.341 : 0.3, fly = Math.min(tau, end), landed = tau >= end;
        const bx = off < 0.2 ? x + 0.05 : Math.min(REST + v * S * fly, two ? 6 : BUCKET + 0.25), by = BALL - 4.905 * S * fly * fly;
        if (two) for (let i = 1; i / 60 < 0.27; i++) p.disc(REST + (speed(1) * S * i) / 60, BALL - 4.905 * S * (i / 60) ** 2, 0.06, { fill: 'stone', thick: 0 });
        for (let i = 1; i / 60 < Math.min(fly, two ? 1 : 0.27); i++) p.disc(REST + (v * S * i) / 60, BALL - 4.905 * S * (i / 60) ** 2, 0.06, { fill: 'velocity', thick: 0 });
        // Springs run from the post to the cup. The second one lies beside the first.
        for (let i = 0; i < count; i++) spring(p, [REST + 0.45, BALL + 0.15 + i * 0.5], [x - 0.38, BALL + 0.15 + i * 0.5], { turns: 4, width: 0.42 });
        p.box(REST + 0.5, BALL + 0.15, 0.24, 1.1, { fill: 'iron', round: 0.08 });
        p.box(x - 0.45, BALL + 0.2, 0.22, 1.35, { fill: 'graphite', round: 0.08 });
        p.disc(bx + 0.02, by, 0.05 * S, { fill: 'steel' });
        // Bucket on its robot, as in the game.
        const rim = BALL - 0.35 * S;
        p.shape([[BUCKET - 0.72, FLOOR + 0.75], [BUCKET + 0.72, FLOOR + 0.75], [BUCKET + 0.92, rim], [BUCKET - 0.92, rim]], { fill: 'mint', round: 0.08 });
        p.box(BUCKET, FLOOR + 0.42, 1.5, 0.78, { fill: 'shell', round: 0.16 });
        face(p, BUCKET, FLOOR + 0.42, 0.95, landed ? (two ? 'worried' : 'happy') : 'calm');
        const force = SOFT * back, hold = during(s, 0.5, 2.5, 0.15);
        for (let i = 0; i < count; i++) p.arrow(-4.6 + i * force * 0.12, 3, force * 0.12, 0, 'force', { width: 0.36, alpha: hold });
        p.fade(hold, () => {
          p.label(two ? `${num(force)} N + ${num(force)} N` : `${num(force)} N`, -4.6 + force * 0.06 * count, 3.15, 'force', 'up');
          p.measure([x, BALL - 1.15], [REST, BALL - 1.15], `${num(back * 100)} cm`, 'signal', { side: 'down' });
        });
        p.label(two ? 'two springs' : 'one spring', BUCKET, 3.4, 'signal', 'up');
        if (landed && two) cross(p, BUCKET, 1.9, (tau - end) * SLOW, 0.6);
        if (landed && !two) tick(p, BUCKET, 1.9, (tau - end) * SLOW, 0.6);
      },
    },
    {
      say: '{k:Stiffness} says how steep the line is: the {F:force} for every metre of {x:stretch}. Two springs make it twice as steep.',
      alt: 'A graph of force against stretch. The line of two springs climbs twice as steeply as the line of one spring.',
      seconds: 10,
      still: 8.4,
      formula: 'F = k * x',
      twice: 'Twice the {x:stretch}: twice the {F:force}. Twice the {k:stiffness}: twice the {F:force} too.',
      numbers: (_, t) => {
        const two = t >= 4.6, x = 0.01 * Math.round(30 * (two ? ease(t, 5, 7.6) : ease(t, 0.4, 3)));
        const k = two ? 2 * SOFT : SOFT;
        return { k, x, F: k * x };
      },
      draw(p, _, { k, x, F }) {
        const two = k > SOFT;
        p.floor(2.35);
        const at = cup(p, x, 3.2, two ? 2 : 1), graph = graphOf(p, -1.55, 6.3, 62, [0, 27, 54]);
        if (two) graph.line([[0, 0], [30, 27]], 'force', { width: 0.1, alpha: 0.45 });
        if (two) p.label('one spring', ...graph.at(30, 27), 'force', 'right');
        graph.curve((a) => (a * k) / 100, 'force', { until: x * 100, width: 0.17 });
        const [gx, gy] = graph.at(x * 100, F);
        p.line([[at, 2.2], [gx, gy]], 'signal', { width: 0.06, dash: true });
        p.disc(gx, gy, 0.22, { fill: 'force' });
        p.arrow(at, 4.45, -F * 0.06, 0, 'force', { width: 0.3 });
        p.label(`${num(F)} N`, gx, gy, 'force', 'left');
      },
    },
    {
      say: 'Many robot joints hide a spring. Its {x:stretch} tells how hard the robot pulls. In the game, watch the {F:orange arrow}.',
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
    formula: 'F = k * x',
    say: ({ springs, away, left }) => (left ? `${springs === 1 ? 'One spring' : 'Two springs'}, bucket {x:${num(away * 100)} cm} away.` : 'All four balls are in.'),
  },
  won: ({ one, two }) => `For the same far bucket, one spring needed {x:${num(one * 100)} cm} and two only {x:${num(two * 100)} cm}. Double {k:stiffness} gives double {F:force} for every centimetre, so you pulled less.`,
});
