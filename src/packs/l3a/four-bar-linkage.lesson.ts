import { chance, cross, DEG, defineLesson, during, ease, head, num, TAU, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { anchor, joint, link, polar } from './learn-l3a-linkages.ts';

const CRANK = 0.1, ROD = 0.25; // metres, as in the game; the long rod is two of them

interface Leg { a: P; b: P; foot: P }
/** The leg of the game in metres, seen from its motor: end of the crank, middle joint and foot. */
function leg(turn: number, pin: P): Leg {
  const a = polar(CRANK, turn), b = joint(a, pin, ROD);
  return { a, b, foot: [2 * b[0] - a[0], 2 * b[1] - a[1]] };
}
const path = (pin: P): P[] => Array.from({ length: 73 }, (_, i) => leg(i * 5 * DEG, pin).foot);

/** Draws the leg with one metre as `size` units and its motor at x, y. Returns the way from metres to the picture. */
function drawLeg(p: Pen, x: number, y: number, size: number, { a, b, foot }: Leg, pin: P): (at: P) => P {
  const on = ([u, w]: P): P => [x + u * size, y + w * size], wide = 0.026 * size;
  anchor(p, on(pin), 0.036 * size);
  link(p, on(pin), on(b), 'mint', wide);
  p.box(x, y, 0.11 * size, 0.11 * size, { fill: 'graphite', round: 0.02 * size });
  link(p, on(a), on(foot), 'steel', wide);
  link(p, on([0, 0]), on(a), 'brass', wide);
  p.disc(...on(b), wide * 0.36, { fill: 'graphite', thick: 0.02 });
  p.disc(...on(foot), 0.028 * size, { fill: 'rubber' });
  return on;
}

// The wiper: a crank of 1.4, a link of 4, a rocker of 2, and 4 between the fixed pins.
const WIPE = { crank: 1.4, link: 4, rocker: 2, gap: 4 };
function wiper(turn: number): { a: P; b: P } {
  const a = polar(WIPE.crank, turn), [x, y] = joint([a[0], -a[1]], [WIPE.gap, 0], WIPE.link, WIPE.rocker);
  return { a, b: [x, -y] }; // the joint above the line between the pins
}

const FAR = 0.36; // where the pin of step 3 starts, in metres from the motor

export default defineLesson({
  symbols: {
    a: { name: 'crank to pin', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    b: { name: 'pin to foot', color: 'velocity', unit: 'cm', times: 100, digits: 1 },
    c: { name: 'long rod', unit: 'cm', times: 100 },
    gap: { name: 'gap', color: 'signal', unit: 'cm', times: 100 },
  },

  steps: [
    {
      say: 'A motor goes {velocity:round and round}, but wipers, robot knees and grippers must swing to and fro. A few hinged bars turn one motion into the other.',
      alt: 'A robot looks through the wet window of its car. Below the window a motor turns a crank, and a wiper swings left and right over the glass.',
      seconds: 6,
      still: 1.2,
      draw(p, t) {
        const m: P = [-3, -2.6], w: P = [m[0] + WIPE.gap, m[1]], { a, b } = wiper((t / 6) * 3 * TAU);
        const swing = Math.atan2(b[1], b[0] - WIPE.gap) - 11 * DEG, tip: P = [w[0] + 6 * Math.cos(swing), w[1] + 6 * Math.sin(swing)];
        p.floor(-4.4);
        p.box(0, 0.1, 11.4, 9, { fill: 'shell', round: 0.9 });
        p.box(0.6, 1.5, 9.6, 5.3, { fill: '#8fa9c9', round: 0.5, thick: 0 });
        head(p, 0.9, 1.1, 2.7, t % 2 < 1 ? 'calm' : 'happy', Math.cos(swing));
        for (let i = 0; i < 26; i++) {
          const x = -3.9 + 9 * chance(i), y = 3.8 - ((chance(i, 2) * 4.6 + t * 1.5) % 4.5);
          p.line([[x, y], [x - 0.08, y - 0.34]], '#dcecfb', { width: 0.1 });
        }
        p.box(0, -2.75, 10.6, 2.7, { fill: 'iron', round: 0.3, thick: 0 });
        p.bar(w, tip, 0.2, { fill: 'graphite' });
        p.bar([w[0] + 1.9 * Math.cos(swing), w[1] + 1.9 * Math.sin(swing)], tip, 0.32, { fill: 'rubber' });
        link(p, w, [m[0] + b[0], m[1] + b[1]], 'mint');
        link(p, [m[0] + a[0], m[1] + a[1]], [m[0] + b[0], m[1] + b[1]]);
        link(p, m, [m[0] + a[0], m[1] + a[1]], 'brass', 0.4);
        p.twist(...m, 0.75, 100 * DEG, 290 * DEG, 'velocity', { width: 0.16 });
        p.label('motor', m[0] - 0.9, m[1], 'velocity', 'left');
      },
    },
    {
      say: 'There are four of them: crank, link, rocker, and the {signal:gap} between the two fixed pins. None of them ever changes its length.',
      alt: 'The mechanism alone. One after the other, the short crank, the long link, the rocker and the gap between the fixed pins light up with their lengths, while the crank keeps turning.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const s = 1.45, m: P = [-2.8, -0.9], w: P = [m[0] + WIPE.gap * s, m[1]], { a, b } = wiper((t / 8) * 2 * TAU + 0.6);
        const A: P = [m[0] + a[0] * s, m[1] + a[1] * s], B: P = [m[0] + b[0] * s, m[1] + b[1] * s], now = Math.floor(t / 2);
        p.mat();
        anchor(p, m, 0.6);
        anchor(p, w, 0.6);
        const glow = (from: P, to: P, i: number) => { if (now === i) p.line([from, to], 'goal', { width: 1, alpha: 0.75 * during(t, 2 * i, 2 * i + 2) }); };
        glow(m, A, 0);
        glow(A, B, 1);
        glow(B, w, 2);
        glow(m, w, 3);
        p.line([m, w], 'signal', { width: 0.14, dash: true });
        link(p, w, B, 'mint', 0.46);
        link(p, A, B, 'steel', 0.46);
        link(p, m, A, 'brass', 0.46);
        p.label(['1 crank: 14 cm', '2 link: 40 cm', '3 rocker: 20 cm', '4 gap: 40 cm'][now], 0, 3.3, 'goal', 'up');
        p.label('one motor', m[0], m[1] - 2.7, 'velocity', 'down');
        p.twist(...m, 2.6, 200 * DEG, 130 * DEG, 'velocity', { width: 0.2 });
      },
    },
    {
      say: 'Let one bar run on, and its end draws a {velocity:path}. Now change a single length, the {gap:gap}, and the path gets a new shape.',
      alt: 'A leg with a motor, a yellow pin and a foot that draws a closed blue curve. Pin far from the motor: a small round curve. Pin close to it: a long flat one, quite unlike the dashed copy that is only shifted.',
      seconds: 5,
      still: 1.6,
      drag: { gap: { label: 'Gap between the pins', min: 0.14, max: 0.36, value: FAR, step: 0.01, at: ({ gap }) => [-1.9 + gap * 12.4, 2.4] } },
      draw(p, t, { gap }) {
        const pin: P = [gap, 0], pose = leg((t / 5) * 2 * TAU, pin), now = path(pin);
        p.mat();
        const on = (at: P): P => [-1.9 + at[0] * 12.4, 2.4 + at[1] * 12.4];
        p.line(now.map(on), 'velocity', { width: 0.17 });
        if (FAR - gap > 0.025) {
          p.line(path([FAR, 0]).map(([x, y]): P => on([x + gap - FAR, y])), 'white', { width: 0.1, dash: true });
          p.label('only shifted', ...on([gap + 0.05, -0.25]), 'danger', 'right');
        }
        p.line([on([0, 0]), on(pin)], 'signal', { width: 0.12, dash: true });
        drawLeg(p, -1.9, 2.4, 12.4, pose, pin);
        p.label('real path', ...on([gap, -0.49]), 'velocity', 'down');
      },
    },
    {
      say: 'Three lengths here are equal, so their ends lie on one circle. That is why crank, pin and foot always make a {goal:square corner}.',
      alt: 'A pale circle around the middle joint runs through the end of the crank, the pin and the foot. The lines from the pin to the crank and to the foot meet at a right angle all the time.',
      seconds: 9,
      still: 3.4,
      formula: 'a^2 + b^2 = c^2',
      twice: 'The crank swings {a:away from the pin}: the {b:foot} comes closer to it. The corner stays square.',
      numbers: (_, t) => {
        const pin: P = [0.22, 0.05], { a, foot } = leg((t / 9) * TAU, pin);
        return { a: Math.hypot(a[0] - pin[0], a[1] - pin[1]), b: Math.hypot(foot[0] - pin[0], foot[1] - pin[1]), c: 2 * ROD };
      },
      draw(p, t, { a, b }) {
        const pin: P = [0.22, 0.05], pose = leg((t / 9) * TAU, pin), size = 13, x = -3.2, y = 2.5;
        const on = (at: P): P => [x + at[0] * size, y + at[1] * size], P0 = on(pin), A = on(pose.a), F = on(pose.foot);
        p.mat();
        p.bleed(() => {
          p.disc(...on(pose.b), ROD * size, { fill: '#ffffff40', thick: 0 });
          p.arc(...on(pose.b), ROD * size, 0, TAU, 'white', { width: 0.08 });
        });
        p.line(path(pin).map(on), 'velocity', { width: 0.07, dash: true });
        drawLeg(p, x, y, size, pose, pin);
        p.line([A, P0], 'signal', { width: 0.2 });
        p.line([P0, F], 'velocity', { width: 0.2 });
        const u: P = [(A[0] - P0[0]) / a / size, (A[1] - P0[1]) / a / size], w: P = [(F[0] - P0[0]) / b / size, (F[1] - P0[1]) / b / size], k = 0.8;
        p.line([[P0[0] + k * u[0], P0[1] + k * u[1]], [P0[0] + k * (u[0] + w[0]), P0[1] + k * (u[1] + w[1])], [P0[0] + k * w[0], P0[1] + k * w[1]]], 'goal', { width: 0.16 });
        p.label(`a ${num(100 * a)} cm`, (A[0] + P0[0]) / 2, (A[1] + P0[1]) / 2 + 0.2, 'signal', 'up');
        p.label(`b ${num(100 * b)} cm`, (F[0] + P0[0]) / 2, (F[1] + P0[1]) / 2, 'velocity', 'right');
      },
    },
    {
      say: 'If the gap is too long, the motor jams. If the pin goes up, the {velocity:path} tips. Look at both when you play: shape and tip.',
      alt: 'The same leg with its bars laid out below. With a short gap the motor turns. The gap grows until shortest and longest bar are longer than the other two. Then the rods lie in one line and the motor sticks.',
      seconds: 9,
      still: 8,
      rule: 'Shortest + longest bar must be less than the other two together. Only then can the motor go all the way round.',
      draw(p, t) {
        // With a gap of 45 cm the rods are stretched out, 50 cm, when the crank stands at 114.6 degrees.
        const gap = track(t, [[0, 0.2], [4, 0.2], [5.2, 0.45], [8.6, 0.45], [9, 0.2]]), stuck = t > 6.6 && t < 8.6;
        const turn = t < 4 ? (t / 4) * 2 * TAU : 114 * DEG * (ease(t, 5.2, 6.6) - ease(t, 8.6, 9)) + (stuck ? 0.012 * Math.sin(t * 40) - 0.012 : 0);
        const pin: P = [gap, 0], size = 9.6;
        p.mat();
        if (t < 4) p.line(path(pin).map(([x, y]): P => [-2.7 + x * size, 3.2 + y * size]), 'velocity', { width: 0.12 });
        const on = drawLeg(p, -2.7, 3.2, size, leg(turn, pin), pin);
        p.line([on([0, 0]), on(pin)], 'signal', { width: 0.1, dash: true });
        tick(p, -4.6, 1.2, t < 4 ? t - 1 : 0, 0.55);
        if (stuck) cross(p, -4.6, 1.2, t - 6.6, 0.55);
        const s = 17, left = -4.9, bar = (x: number, y: number, long: number, fill: string, name: string) => {
          p.box(left + (x + long / 2) * s, y, long * s - 0.06, 0.8, { fill, round: 0.12 });
          p.text(name, left + (x + long / 2) * s, y, { size: 0.42, color: fill === 'signal' ? 'white' : 'ink' });
        };
        const long = Math.max(gap, ROD), other = Math.min(gap, ROD);
        bar(0, -2.6, CRANK, 'brass', '10');
        if (gap > ROD) bar(CRANK, -2.6, gap, 'signal', num(100 * gap));
        else bar(CRANK, -2.6, ROD, 'steel', '25');
        bar(0, -3.7, ROD, 'mint', '25');
        if (gap > ROD) bar(ROD, -3.7, ROD, 'steel', '25');
        else bar(ROD, -3.7, other, 'signal', num(100 * gap));
        const over = CRANK + long > ROD + other + 0.001;
        p.label(over ? 'top is longer: it jams' : 'top is shorter: it turns', 3.2, -2.05, over ? 'danger' : 'goal', 'up');
      },
    },
  ],

  live: {
    formula: 'a^2 + b^2 = c^2',
    every: 0.3,
    say: ({ gap, tip }) => `Gap {gap:${num(100 * gap)} cm}, tipped by ${num(tip / DEG)}°.`,
  },
  won: ({ short, long, low, high }) => `Same motor, same rods, five {velocity:paths}. You moved one pin: the {gap:gap} went from ${num(100 * short)} to ${num(100 * long)} cm for the shapes, and its line tipped from ${num(low / DEG)}° to ${num(high / DEG)}° for the tilt.`,
});
