import { axes, clamp, cross, defineLesson, ease, mix, num, robot, swing, tick, wire } from '@lesson';
import type { P, Pen } from '@lesson';

const FULL = 3.3, BITS = 4, STEPS = 2 ** BITS, STEP = FULL / STEPS; // volts, as in the game
const SENSOR = 2.35, READ = Math.floor(SENSOR / STEP); // 11
const GREY = '#c3cad8';

/** What a sensor says while a joint moves, in volts. */
const joint = (t: number) => 1.72 + 0.95 * Math.sin(t * 0.8 - 1.2) + 0.32 * Math.sin(t * 1.9);
const stairs = (step: number, from: number, to: number, every: number): P[] => {
  const line: P[] = [];
  for (let a = from; a < to - 1e-6; a += every) {
    const level = Math.floor(joint(a) / step) * step;
    line.push([a, level], [Math.min(to, a + every), level]);
  }
  return line;
};

// Two ways to find the number: every step in turn, and the half of what is left.
const ONE_BY_ONE = Array.from({ length: READ + 1 }, (_, i) => i + 1), HALVES = [8, 12, 10, 11];
const ASK = 0.78; // s for one question
function ladder(p: Pen, x: number, asks: readonly number[], t: number): boolean {
  const asked = clamp(Math.floor((t - 0.4) / ASK + 0.45), 0, asks.length), at = Math.floor((t - 0.4) / ASK), low = -4.1, h = 0.47;
  let from = 0, to = STEPS;
  for (let i = 0; i < asked; i++) if (asks[i] <= READ) from = Math.max(from, asks[i]); else to = Math.min(to, asks[i]);
  const found = to - from === 1;
  for (let i = 0; i < STEPS; i++) {
    const open = i >= from && i < to;
    p.box(x, low + (i + 0.5) * h, 2.2, h - 0.08, { fill: open ? (found ? 'goal' : 'sky') : GREY, round: 0.08, thick: open ? 0.05 : 0 });
    if (found && open) p.text(String(i), x, low + (i + 0.5) * h, { size: 0.42, color: 'white' });
  }
  if (!found && at >= 0 && at < asks.length) {
    const y = low + asks[at] * h;
    p.line([[x - 1.45, y], [x + 1.45, y]], 'signal', { width: 0.14 });
    p.label(`${asks[at]}?`, x + (x < 0 ? -1.45 : 1.45), y, 'signal', x < 0 ? 'left' : 'right');
  }
  return found;
}

// The balance: a voltage pushes on one side, weights stand on the other.
const PLAN = [{ w: 8, stays: true }, { w: 4, stays: false }, { w: 2, stays: true }, { w: 1, stays: true }];
const TURN = 1.9; // s for one weight
/** 1 while weight `i` stands on the pan, and between 0 and 1 on its way. */
const there = (i: number, t: number) => ease(t, 0.3 + i * TURN, 0.8 + i * TURN) * (PLAN[i].stays ? 1 : 1 - ease(t, 1.7 + i * TURN, 2.1 + i * TURN));

export default defineLesson({
  symbols: {
    U: { name: 'full range', color: 'electric', unit: 'V', digits: 1 },
    n: { name: 'bits' },
    s: { name: 'one step', unit: 'V', digits: 2 },
    N: { name: 'number', color: 'signal' },
    V: { name: 'weighed voltage', color: 'electric', unit: 'V', digits: 2 },
  },

  steps: [
    {
      say: 'A robot\'s sensors answer in {V:voltage}, smooth as a hill, but its chip only knows whole {N:numbers}. An ADC turns the hill into stairs.',
      alt: 'A smooth voltage curve is drawn. Dark stairs follow it, and under each stair a whole number appears.',
      seconds: 9,
      still: 8.6,
      draw(p, t) {
        p.mat();
        const now = clamp(t - 0.4, 0, 8), graph = axes(p, { x: 0, y: 1, w: 11.4, h: 7, from: [0, 0], to: [8, FULL], names: ['', 'volts'], marksY: [0, 1, 2, 3] });
        graph.curve(joint, 'electric', { until: Math.max(0.02, now), width: 0.16 });
        if (now > 0) graph.line(stairs(STEP, 0, now, 1), 'signal', { width: 0.1 });
        for (let i = 0; i < 8; i++) {
          const k = ease(now, i, i + 0.3), [x] = graph.at(i + 0.5, 0);
          p.fade(k, () => {
            p.box(x, -3.7 - 0.4 * (1 - k), 1.08, 1.08, { fill: 'signal', round: 0.2 });
            p.text(String(Math.floor(joint(i) / STEP)), x, -3.7 - 0.4 * (1 - k), { size: 0.62, color: 'white' });
          });
        }
        p.disc(...graph.at(now, joint(now)), 0.2, { fill: 'electric' });
        p.label('sensor', ...graph.at(now, joint(now)), 'electric', now > 6 ? 'left' : 'up');
      },
    },
    {
      say: 'The chip can only ask the {V:voltage}: "At least this high?" A question can rule out one step, or, asked in the middle, half of them.',
      alt: 'Two ladders of 16 steps. On the left the question climbs one step at a time and needs 12 questions. On the right each question rules out half, and four are enough.',
      seconds: 11,
      still: 4.2,
      draw(p, t) {
        p.mat();
        const level = -4.1 + (SENSOR / STEP) * 0.47;
        const slow = ladder(p, -2.75, ONE_BY_ONE, t), quick = ladder(p, 2.75, HALVES, t);
        p.line([[-1.45, level], [1.45, level]], 'electric', { width: 0.12, dash: true });
        p.label(`${SENSOR} V`, 0, level, 'electric', 'down');
        const count = (n: number) => clamp(Math.floor((t - 0.4) / ASK) + 1, 0, n);
        p.label(`one by one: ${count(ONE_BY_ONE.length)}`, -2.75, 3.6, slow ? 'goal' : 'signal', 'up');
        p.label(`by halves: ${count(HALVES.length)}`, 2.75, 3.6, quick ? 'goal' : 'signal', 'up');
        tick(p, 0, 2.7, quick && !slow ? t - 0.4 - 3.55 * ASK : 0, 0.55);
      },
    },
    {
      say: 'Each question gives one {n:bit}. Every further bit cuts all the steps in two, so the stairs follow the hill more closely. Add some.',
      alt: 'A smooth curve and the stairs that the chip sees. With one bit there are two coarse steps, with six bits the stairs almost cover the curve.',
      seconds: 6,
      drag: { n: { label: 'Bits', min: 1, max: 6, value: 1, step: 1, at: ({ n }) => [mix(-3.4, 3.4, (n - 1) / 5), -4] } },
      numbers: ({ n }) => ({ U: FULL, s: FULL / 2 ** n }),
      formula: 's = U / 2^n',
      twice: 'One bit more: twice as many steps, each half as high. 12 bits make 4,096 steps.',
      draw(p, t, { n, s }) {
        p.mat();
        const graph = axes(p, { x: 0, y: 1.1, w: 11.4, h: 7, from: [0, 0], to: [8, FULL], names: ['', 'volts'], marksY: [0, FULL] });
        for (let i = 1; i < 2 ** n; i++) graph.line([[0, i * s], [8, i * s]], '#dfe5ef', { width: 0.05 });
        const line = stairs(s, 0, 8, 0.1), now = (t / 6) * 8;
        graph.curve(joint, 'electric', { width: 0.18 });
        graph.line(line, 'signal', { width: 0.12 });
        p.disc(...graph.at(now, joint(now)), 0.2, { fill: 'electric' });
        p.disc(...graph.at(now, Math.floor(joint(now) / s) * s), 0.2, { fill: 'signal' });
        p.label(`${2 ** n} steps`, 3.6, 3.2, 'signal', 'up');
        p.line([[-3.4, -4], [3.4, -4]], '#c9b7dd', { width: 0.2 });
        p.text('1', -4.3, -4, { size: 0.6, color: 'white' });
        p.text('6', 4.3, -4, { size: 0.6, color: 'white' });
      },
    },
    {
      say: 'The chip weighs the voltage against pieces of 8, 4, 2 and 1 steps, each half the one before. What fits stays and adds up to the {N:number}.',
      alt: 'A balance. A voltage pushes the left pan down. Weights of 8, 4, 2 and 1 are tried on the right pan. 4 is too much and goes back. 8, 2 and 1 stay.',
      seconds: 10,
      still: 8.4,
      numbers: (_, t) => {
        const N = PLAN.reduce((sum, { w }, i) => sum + (there(i, t) > 0.95 ? w : 0), 0);
        return { N, s: STEP, V: N * STEP };
      },
      formula: 'V = N * s',
      draw(p, t, { N, V }) {
        // The heavier side sinks; it follows the weights a little late.
        const load = PLAN.reduce((sum, { w }, i) => sum + there(i, t) * w, 0), tilt = clamp((SENSOR / STEP - load) * 0.07, -0.16, 0.16), pivot: P = [0, 2.6], arm = 3.4;
        const end = (side: number): P => [side * arm * Math.cos(tilt), pivot[1] + side * arm * Math.sin(tilt)], left = end(-1), right = end(1), low = 2.9;
        p.floor(-4.1);
        p.bar([0, -4], pivot, 0.34, { fill: 'shell' });
        p.box(0, -3.9, 2.4, 0.4, { fill: 'graphite' });
        for (const [x, y] of [left, right]) {
          p.line([[x - 1.6, y - low], [x, y], [x + 1.6, y - low]], 'graphite', { width: 0.07 });
          p.box(x, y - low - 0.12, 3.7, 0.24, { fill: 'steel' });
        }
        p.bar(left, right, 0.3, { fill: 'brass' });
        p.disc(...pivot, 0.36, { fill: 'graphite' });
        p.arrow(left[0], left[1] - low + 2.1, 0, -2, 'electric', { width: 0.4 });
        p.label(`${SENSOR} V`, left[0], left[1] - low - 0.3, 'electric', 'down');
        PLAN.forEach(({ w }, i) => {
          const k = there(i, t), size = 0.55 + 0.17 * Math.sqrt(w) * 1.25, home: P = [[-2.6, 2.1, 3.4, 4.5][i], -4.05 + size / 2];
          const on: P = [right[0] + [-1.15, 0.05, 0.05, 0.95][i], right[1] - low + size / 2];
          p.box(mix(home[0], on[0], k), mix(home[1], on[1], k) + 1.2 * Math.sin(Math.PI * k), size, size, { fill: 'iron', round: 0.12 });
          p.text(String(w), mix(home[0], on[0], k), mix(home[1], on[1], k) + 1.2 * Math.sin(Math.PI * k), { size: 0.5, color: 'white' });
        });
        const kept = PLAN.filter((_, i) => there(i, t) > 0.95).map(({ w }) => w);
        if (N > 0) p.label(kept.length > 1 ? `${kept.join(' + ')} = ${N}` : `${N}`, 0, 3.1, 'signal', 'up');
        if (N > 0) p.label(`${num(V, 2)} V`, right[0], right[1] - low - 0.3, 'electric', 'down');
        if (t > 0.9 + TURN && t < 1.7 + TURN) cross(p, right[0], 3.9, t - 0.9 - TURN, 0.55);
        tick(p, right[0], 3.9, t - 7.3, 0.55);
      },
    },
    {
      say: 'Fingertips, joint angles, the battery: a robot reads every analog sensor with an ADC. In the game you are the chip and can only compare.',
      alt: 'A robot moves its arm. Wires from its joint, its battery and its fingertip run into a chip marked ADC, and numbers come out.',
      seconds: 6,
      still: 2.5,
      draw(p, t) {
        const k = swing(t, 6), hand: P = [-1.9 + 0.5 * k, 0.2 + 2.6 * k];
        p.floor(-4.2);
        robot(p, -3.7, -4.2, { size: 6.3, mood: 'happy', look: 0.6, right: hand });
        const ways: P[][] = [[hand, [0.3, 2.6], [1.7, 2.6]], [[-2.35, -0.72], [0.3, 0.2], [1.7, 0.2]], [[-3.1, -1.7], [0.3, -2.2], [1.7, -2.2]]];
        const volts = [1.1 + 0.9 * Math.sin((t * Math.PI) / 3) ** 2, 0.6 + 2 * k, 2.45 - 0.1 * k];
        ways.forEach((way, i) => {
          wire(p, way, { flow: t * 0.35, beads: 5 });
          p.box(3.1, way[1][1], 2.6, 1.7, { fill: 'rubber', round: 0.12 });
          p.text('ADC', 3.1, way[1][1], { size: 0.6, color: 'white' });
          p.text(String(Math.floor(volts[i] / STEP)), 5.2, way[1][1], { size: 0.95 });
        });
        p.label('fingertip', 1.1, 3.4, 'electric', 'up');
        p.label('joint angle', 1.1, 0.5, 'electric', 'up');
        p.label('battery', 1.1, -2.6, 'electric', 'down');
      },
    },
  ],

  live: { formula: 'V = N * s', say: ({ open, asks }) => `Steps still possible: ${num(open)}. Comparisons left: ${num(asks)}.` },
  won: ({ a, b, c, d, value }) => `In the last round your answers left ${[a, b, c, d].filter((x) => x > 0).map((x) => num(x)).join(', ')} of 16 steps. The one that stayed is {N:${num(value)}}: {V:${num(value * STEP, 2)} V} and a bit.`,
});
