import { DEG, arm, defineLesson, ease, mix, num, sweat, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const LINKS = [0.36, 0.34] as const; // metres, as in the game
const PULL = 1.5 * 9.81; // N, the weight of the game

/** The arm of the game. The arrows say where the pen goes per radian of each joint, in metres. */
interface Pose { q: [P, P, P]; one: P; two: P }
function pose(base: P, u: number, a: number, b: number): Pose {
  const elbow: P = [base[0] + u * LINKS[0] * Math.cos(a), base[1] + u * LINKS[0] * Math.sin(a)];
  const pen: P = [elbow[0] + u * LINKS[1] * Math.cos(a + b), elbow[1] + u * LINKS[1] * Math.sin(a + b)];
  return { q: [base, elbow, pen], one: [-(pen[1] - base[1]) / u, (pen[0] - base[0]) / u], two: [-(pen[1] - elbow[1]) / u, (pen[0] - elbow[0]) / u] };
}
/** Joint angles that bring the pen to x, y, with the elbow up. */
function reach(base: P, u: number, [x, y]: P): [number, number] {
  const [l, m] = LINKS, dx = (x - base[0]) / u, dy = (y - base[1]) / u, b = -Math.acos(Math.max(-1, Math.min(1, (dx * dx + dy * dy - l * l - m * m) / (2 * l * m))));
  return [Math.atan2(dy, dx) - Math.atan2(m * Math.sin(b), l + m * Math.cos(b)), b];
}

function body(p: Pen, base: P, floor: number): void {
  p.box(base[0], (base[1] + floor) / 2 - 0.1, 0.9, base[1] - floor, { fill: 'mint', round: 0.2 });
}
function machine(p: Pen, { q }: Pose): void {
  arm(p, q, { width: 0.42 });
  p.disc(...q[2], 0.2, { fill: 'brass', thick: 0.05 });
}

export default defineLesson({
  symbols: {
    v: { name: 'pen speed', color: 'velocity', unit: 'm/s', digits: 2 }, w: { name: 'turning speed', sign: 'ω', unit: 'rad/s', digits: 2 }, r: { name: 'distance', color: 'signal', unit: 'm', digits: 2 },
    v_x: { name: 'across', color: 'player', digits: 2 }, v_z: { name: 'up', color: 'player', digits: 2 },
    a: { name: '1 across', color: 'velocity', digits: 2 }, c: { name: '1 up', color: 'velocity', digits: 2 }, b: { name: '2 across', color: 'velocity', digits: 2 }, d: { name: '2 up', color: 'velocity', digits: 2 },
    w_1: { name: 'joint 1', sign: 'ω_1', digits: 2 }, w_2: { name: 'joint 2', sign: 'ω_2', digits: 2 },
    T: { name: 'load on motor 1', color: 'torque', unit: 'N\u00b7m', digits: 1 }, F: { name: 'weight', color: 'force', unit: 'N', digits: 1 },
  },
  steps: [
    {
      say: 'A welding arm must move its tip along a straight seam, but each of its joints draws a {velocity:curve}. On a drawing toy, a knob draws a straight line.',
      alt: 'On the left a drawing toy with two knobs draws a line to the right and a line up. On the right an arm with two joints draws one curve with each joint.',
      seconds: 8, still: 6.6,
      draw(p, t) {
        const k = ease(t, 0.6, 3), m = ease(t, 3.6, 6);
        p.floor(-3.6);
        p.box(-3.5, 0.2, 4.6, 5, { fill: 'rose', round: 0.5 });
        p.box(-3.5, 0.85, 3.7, 2.9, { fill: 'white', round: 0.2, thick: 0 });
        const from: P = [-4.8, -0.1], x = from[0] + 2.4 * k, y = from[1] + 1.8 * m;
        p.line([from, [x, from[1]], [x, y]], 'velocity', { width: 0.14 });
        p.disc(x, y, 0.13, { fill: 'graphite', thick: 0 });
        for (const [kx, turn] of [[-5.1, k], [-1.9, m]] as const) {
          p.disc(kx, -1.55, 0.48, { fill: 'shell' });
          p.line([[kx, -1.55], [kx + 0.4 * Math.sin(turn * 5), -1.55 + 0.4 * Math.cos(turn * 5)]], 'graphite', { width: 0.1 });
        }
        const base: P = [1.2, -1.6], u = 7.4, a0 = 100 * DEG, b0 = -60 * DEG, a = a0 - 55 * DEG * k, b = b0 - 50 * DEG * m, now = pose(base, u, a, b), start = pose(base, u, a0, b0), corner = pose(base, u, a0 - 55 * DEG, b0);
        const angle = (from_: P, to: P) => Math.atan2(to[1] - from_[1], to[0] - from_[0]);
        body(p, base, -3.6);
        const a1 = angle(base, start.q[2]), r1 = Math.hypot(start.q[2][0] - base[0], start.q[2][1] - base[1]);
        p.arc(...base, r1, a1, a1 - 55 * DEG * k, 'velocity', { width: 0.14 });
        if (m > 0) p.arc(...corner.q[1], u * LINKS[1], angle(corner.q[1], corner.q[2]), angle(corner.q[1], corner.q[2]) - 50 * DEG * m, 'velocity', { width: 0.14 });
        machine(p, now);
        p.label('1', now.q[0][0], now.q[0][1] - 0.35, 'signal', 'down');
        p.label('2', now.q[1][0], now.q[1][1] + 0.35, 'signal', 'up');
      },
    },
    {
      say: 'Let only one joint turn. The pen sets off at a right angle to its line from that joint. The longer that line, the {v:faster} the pen.',
      alt: 'An arm holds a pen. First joint 1 turns, and a long blue arrow stands across the long line from joint 1 to the pen. Then joint 2 turns: a shorter line, a shorter arrow.',
      seconds: 9, still: 2.6,
      formula: 'v = w * r', twice: 'Twice the {r:distance} from the joint: twice the {v:speed} of the pen.',
      numbers(_, t) {
        const { one, two } = pose([0, 0], 1, 68 * DEG, -100 * DEG), second = t >= 4.5, r = Math.hypot(...(second ? two : one));
        return { second: second ? 1 : 0, w: 0.5, r, v: 0.5 * r };
      },
      draw(p, t, { second, r, v }) {
        const base: P = [-3.4, -2], u = 12, s = t % 4.5, wag = 13 * DEG * Math.sin((s / 4.5) * 2 * Math.PI) * ease(s, 0, 0.4) * (1 - ease(s, 4.1, 4.5));
        const a = 68 * DEG, b = -100 * DEG, rest = pose(base, u, a, b), now = pose(base, u, a + (second ? 0 : wag), b + (second ? wag : 0)), from = now.q[second ? 1 : 0], pen = now.q[2], J = second ? now.two : now.one;
        p.floor(-3.8);
        body(p, base, -3.8);
        const mid = Math.atan2(rest.q[2][1] - from[1], rest.q[2][0] - from[0]);
        p.arc(...from, r * u, mid - 26 * DEG, mid + 26 * DEG, 'white', { width: 0.08 });
        machine(p, now);
        p.line([from, pen], 'signal', { width: 0.1, dash: true });
        p.arrow(...pen, J[0] * 5.6, J[1] * 5.6, 'velocity', { width: 0.32 });
        const back = 0.28, l = r * u, ux = (from[0] - pen[0]) / l, uy = (from[1] - pen[1]) / l, nx = J[0] / r, ny = J[1] / r;
        p.line([[pen[0] + ux * back * 1.6, pen[1] + uy * back * 1.6], [pen[0] + (ux + nx) * back * 1.6, pen[1] + (uy + ny) * back * 1.6], [pen[0] + nx * back * 1.6, pen[1] + ny * back * 1.6]], 'signal', { width: 0.06 });
        p.twist(...from, 0.85, mid - 90 * DEG, 110 * DEG, 'signal', { width: 0.18 });
        p.label(`${num(r, 2)} m`, (from[0] + pen[0]) / 2, (from[1] + pen[1]) / 2, 'signal', second ? 'right' : 'down');
        p.label(`${num(v, 2)} m/s`, pen[0] + J[0] * 5.6, pen[1] + J[1] * 5.6, 'velocity', 'up');
      },
    },
    {
      say: 'When both turn, lay the arrows end to end. The table with both arrows as columns is the {a:Jacobian}. Pull the yellow arrow to change joint 2.',
      alt: 'Two blue arrows, one for each joint, are laid end to end. A yellow arrow from the pen to their end shows where the pen goes. It swings when the speed of joint 2 changes.',
      drag: { w_2: { label: 'Speed of joint 2', min: -0.55, max: 0.55, value: 0.1, step: 0.01, unit: 'rad/s', digits: 2, at: ({ w_2 }) => { const { q, one, two } = pose([-3.8, -1.7], 10.5, 85 * DEG, -120 * DEG); return [q[2][0] + 12 * (0.35 * one[0] + w_2 * two[0]), q[2][1] + 12 * (0.35 * one[1] + w_2 * two[1])]; } } },
      numbers({ w_2 }) {
        const { one: [a, c], two: [b, d] } = pose([0, 0], 1, 85 * DEG, -120 * DEG), w_1 = 0.35;
        return { a, b, c, d, w_1, w_2, v_x: a * w_1 + b * w_2, v_z: c * w_1 + d * w_2 };
      },
      formula: '[v_x; v_z] = [a, b; c, d] * [w_1; w_2]',
      draw(p, t, { a, b, c, d, w_1, w_2, v_x, v_z }) {
        const base: P = [-3.8, -1.7], now = pose(base, 10.5, 85 * DEG, -120 * DEG), pen = now.q[2], k = 12, mid: P = [pen[0] + k * a * w_1, pen[1] + k * c * w_1];
        p.floor(-3.4);
        body(p, base, -3.4);
        for (const [i, w] of [w_1, w_2].entries()) if (Math.abs(w) > 0.02) p.twist(...now.q[i], 0.8, i ? 20 * DEG : -40 * DEG, w * 3.4 * (1 + 0.05 * Math.sin(t * 5)), 'signal', { width: 0.17 });
        machine(p, now);
        p.arrow(...pen, k * a * w_1, k * c * w_1, 'velocity', { width: 0.26 });
        p.arrow(...mid, k * b * w_2, k * d * w_2, 'velocity', { width: 0.26 });
        p.arrow(...pen, k * v_x, k * v_z, 'player', { width: 0.3 });
        p.label('joint 1', (pen[0] + mid[0]) / 2, (pen[1] + mid[1]) / 2, 'velocity', 'left');
        if (Math.abs(w_2) > 0.08) p.label('joint 2', mid[0] + (k * b * w_2) / 2, mid[1] + (k * d * w_2) / 2, 'velocity', w_2 > 0 ? 'up' : 'right');
      },
    },
    {
      say: 'The table belongs to one pose. Move the arm, and the arrows turn. Fully stretched, both point the {danger:same way}, and one direction is gone.',
      alt: 'An arm moves through its poses. Its two arrows span a blue patch that changes all the time. When the arm is stretched, the arrows lie on one line and the patch is gone.',
      seconds: 9, still: 6.2,
      draw(p, t) {
        const base: P = [-4, -2.4], u = 8.6, a = track(t, [[0, 80], [2.4, 95], [5.4, 32], [7, 32], [9, 80]]) * DEG, b = -track(t, [[0, 100], [2.4, 60], [5.4, 0], [7, 0], [9, 100]]) * DEG, now = pose(base, u, a, b), pen = now.q[2], k = 4;
        const area = Math.abs(now.one[0] * now.two[1] - now.one[1] * now.two[0]), lost = area < 0.012, one: P = [pen[0] + k * now.one[0], pen[1] + k * now.one[1]], two: P = [pen[0] + k * now.two[0], pen[1] + k * now.two[1]];
        p.floor(-4);
        body(p, base, -4);
        p.area([pen, one, [one[0] + k * now.two[0], one[1] + k * now.two[1]], two], 'velocity', 0.25);
        machine(p, now);
        p.arrow(...pen, k * now.one[0], k * now.one[1], lost ? 'danger' : 'velocity', { width: 0.26 });
        p.arrow(...pen, k * now.two[0], k * now.two[1], lost ? 'danger' : 'velocity', { width: 0.26 });
        p.label('1', ...one, lost ? 'danger' : 'velocity', 'up');
        p.label('2', ...two, lost ? 'danger' : 'velocity', 'right');
        p.label(lost ? 'only this way' : 'any way is possible', 2.4, -2, lost ? 'danger' : 'goal', 'down');
      },
    },
    {
      say: 'It tells {T:loads} too. The taller arrow 1 is, the faster it lifts, and the harder a weight turns motor 1 back. In the game, you meet both.',
      alt: 'A weight hangs on the pen. With the arm stretched out, the violet load on motor 1 is large and the arm shakes. When the arm folds, arrow and load shrink, and the weight goes up.',
      seconds: 9, still: 6.4,
      formula: 'T = c * F',
      numbers(_, t) {
        const at: P = [mix(0.58, 0.3, ease(t, 2.6, 4.6)), mix(-0.18, 0.2, ease(t, 5, 7)) + 0.06 * ease(t, 2.6, 4.6)], [q1, q2] = reach([0, 0], 1, at), { one } = pose([0, 0], 1, q1, q2);
        return { q1, q2, c: one[1], F: PULL, T: one[1] * PULL };
      },
      draw(p, t, { q1, q2, c, T, F }) {
        const base: P = [-4, 0.4], u = 10.8, heavy = T > 0.46 * PULL, shake = heavy ? 0.006 * Math.sin(t * 45) : 0, now = pose(base, u, q1 + shake, q2), pen = now.q[2];
        p.floor(-4.6);
        body(p, base, -4.6);
        p.line([pen, [pen[0], pen[1] - 0.7]], 'graphite', { width: 0.08 });
        machine(p, now);
        p.box(pen[0], pen[1] - 1.15, 1.1, 0.95, { fill: 'iron', round: 0.12 });
        p.arrow(pen[0], pen[1] - 1.6, 0, -F / 12, 'force', { width: 0.26 });
        p.arrow(...pen, 0, c * 4.4, 'velocity', { width: 0.3 });
        p.label(`1 up: ${num(100 * c)} cm`, pen[0], pen[1] + c * 4.4, 'velocity', 'up');
        p.twist(...base, 1.25, -80 * DEG, (T / 9) * 180 * DEG, 'torque', { width: 0.28 });
        p.label(`${num(T, 1)} N\u00b7m`, base[0], base[1] - 1.3, 'torque', 'down');
        if (heavy) sweat(p, base[0], base[1] + 1.2, t);
        tick(p, 2.6, 3.4, t - 7, 0.6);
      },
    },
  ],
  live: {
    formula: 'v_z = c * w_1 + d * w_2',
    say: ({ carries, T, most, v_x }) => (carries ? `The weight: {T:${num(T, 1)} N\u00b7m} on motor 1. It has ${num(most, 1)}.` : `That is up. Across: ${num(v_x, 2)} m/s.`),
  },
  won: ({ c0, T0, c, T, most }) => `At the hook, arrow 1 was ${num(100 * c0)} cm tall: {T:${num(T0, 1)} N\u00b7m}, but motor 1 has only ${num(most, 1)}. Folded to ${num(100 * c)} cm, it took {T:${num(T, 1)} N\u00b7m}, and the motor could lift it.`,
});
