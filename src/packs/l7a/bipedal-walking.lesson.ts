import { clamp, defineLesson, during, ease, head, mix, num } from '@lesson';
import type { P, Pen } from '@lesson';
import { BIPED, walker } from './learn-l7a-legs.ts';

const { h, omega } = BIPED;
const M = 8.6, FLOOR = -3.9; // units for one metre
const SLOW = 4; // every fall is shown four times slower
const SPEED = 0.8; // m/s in the second step, as fast as this robot can walk
const LANDS = 1.6; // seconds of the picture
const LEAN = 0.23; // m: farther out than this, the leg cannot hold the body any more

/** The catch point on the floor: a flat ring, as in the game. */
function ring(p: Pen, x: number, y = FLOOR): void {
  const points = Array.from({ length: 25 }, (_, i): P => [x + 0.5 * Math.cos((i * Math.PI) / 12), y + 0.14 * Math.sin((i * Math.PI) / 12)]);
  p.line(points, 'signal', { width: 0.13 });
}

/** Seconds after landing on a foot `p` m ahead until the leg cannot hold the body, and to which side it falls. */
function lost(p: number): { at: number; side: number } {
  for (let s = 0; s < 1.1; s += 0.01) {
    const x = after(p, s) - p;
    if (Math.abs(x) > LEAN && x * after(p, s, true) > 0) return { at: s, side: Math.sign(x) };
  }
  return { at: 9, side: 0 };
}
/** Where the body is (or how fast) `s` seconds after a foot has landed `p` metres ahead of it. */
function after(p: number, s: number, speed = false): number {
  const c = Math.cosh(omega * s), i = Math.sinh(omega * s);
  return speed ? SPEED * c - p * omega * i : p - p * c + (SPEED / omega) * i;
}

export default defineLesson({
  symbols: {
    d: { name: 'catch distance', color: 'signal', unit: 'cm', times: 100 },
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 2 },
    h: { name: 'body height', unit: 'm', digits: 2 },
    g: { name: 'gravity', unit: 'm/s²', digits: 1 },
  },
  steps: [
    {
      say: 'A humanoid falls a little with every step. In slow motion, its body tips over one foot and {danger:falls} ahead, until the next foot {goal:catches} it.',
      alt: 'A two-legged robot walks. Above each standing foot its body tips forward, then the other foot lands in front.',
      seconds: 6.4,
      still: 1.5,
      draw(p, t) {
        // The same step again and again: 0.4 s and 0.3 m, slowed down.
        const T = 0.4, S = 0.3, time = t / SLOW, n = Math.floor(time / T), s = time - n * T, k = s / T;
        const x = (S / 2) * Math.sinh(omega * (s - T / 2)) / Math.sinh((omega * T) / 2), cam = k * S - S / 2;
        const swing: P = [mix(-S, S, ease(k, 0.05, 0.95)), 0.07 * Math.sin(Math.PI * k)], stand: P = [0, 0];
        p.floor(FLOOR);
        p.bleed(() => { for (let i = -4; i < 6; i++) p.box((i * S - cam) * M, FLOOR - 0.14, 0.9, 0.12, { fill: 'white', thick: 0, round: 0.05 }); });
        p.at(-cam * M, FLOOR, { scale: M }, () => {
          walker(p, x, n % 2 ? [swing, stand] : [stand, swing], k > 0.6 ? 'worried' : 'calm');
          p.line([[0, 0.04], [x, h]], x > 0 ? 'danger' : 'goal', { width: 0.014, dash: true });
        });
        if (x > 0.05) p.arrow((x - cam) * M + 1, FLOOR + 0.66 * M, 14 * x, 0, 'danger', { width: 0.3 });
        p.label(x > 0 ? 'falling' : 'caught', (x - cam) * M + (x > 0 ? 1.6 : -1), FLOOR + 0.74 * M, x > 0 ? 'danger' : 'goal', x > 0 ? 'up' : 'left');
      },
    },
    {
      say: 'Now you put the foot down. The {d:ring} is the one place where the fall just runs out. Try to land short of it, and past it.',
      alt: 'A robot falls forward and puts a foot down where the yellow knob is. Short of a ring it falls on, on the ring it stands, past the ring it falls back.',
      drag: { p: { label: 'Foot ahead of body', min: 0, max: 0.38, value: 0.05, step: 0.01, unit: 'cm', times: 100, at: ({ p }) => [p * M - 1.7, FLOOR - 0.62] } },
      seconds: 6.5,
      still: 5,
      draw(pen, t, { p }) {
        const s = (t - LANDS) / SLOW, start = 0.21, fall = lost(p), held = Math.min(s, fall.at);
        const x = s < 0 ? start * Math.cosh(omega * s) + (SPEED / omega) * Math.sinh(omega * s) - start : after(p, held);
        const swing = ease(t, 0, LANDS), step = ease(t, LANDS + 0.3, LANDS + 1.7), near: P = [mix(-2 * start, p, swing), 0.09 * Math.sin(Math.PI * swing)];
        const tip = -fall.side * 0.36 * ease((s - fall.at) * SLOW, 0, 1.3), X = -1.7, right = Math.abs(p - 0.19) < 0.006;
        // Falling back, the other foot stays on the floor while everything turns around the new one.
        const c = Math.cos(tip), i = tip > 0 ? Math.sin(tip) : 0;
        const far: P = fall.side ? [p - (start + p) * (tip > 0 ? c : 1), (start + p) * i] : [mix(-start, p - 0.03, step), 0.05 * Math.sin(Math.PI * step)];
        pen.floor(FLOOR);
        pen.box(X + p * M + 0.1, FLOOR - 0.1, 1.4, 0.16, { fill: 'player', round: 0.08, thick: 0 });
        ring(pen, X + (SPEED / omega) * M);
        const draw = () => walker(pen, x, [near, far], tip ? 'dizzy' : s > 0.6 && right ? 'happy' : 'worried');
        pen.at(X + p * M, FLOOR, { scale: M, turn: tip }, () => pen.at(-p, 0, {}, draw));
        if (s < 0) pen.arrow(X + x * M + 1.1, FLOOR + 0.7 * M, 1.9, 0, 'velocity', { width: 0.3 });
        else if (s > 0.12) pen.label(right ? 'the fall runs out' : p < 0.19 ? 'short: it falls on' : 'too far: it falls back', 1.9, 4.4, right ? 'goal' : 'danger', 'right');
      },
    },
    {
      say: 'The body swings over its foot like a ball over a hill. To go faster, put the hill {d:further ahead}, so that the ball just reaches the top.',
      alt: 'A robot head on a pole rolls along an arc over the foot and stops exactly on top. More speed, and the foot stands further ahead.',
      drag: { v: { label: 'Speed', min: 0.1, max: 0.8, value: 0.2, step: 0.05, at: ({ v }) => [-2.4 + 5.2 * v, 3.9] } },
      numbers: ({ v }) => ({ h, g: 9.81, d: v * Math.sqrt(h / 9.81) }),
      formula: 'd = v * sqrt(h / g)',
      twice: 'Twice the {v:speed}: put the foot twice {d:as far} ahead.',
      seconds: 6,
      still: 1.6,
      draw(p, t, { v, d }) {
        const size = 12, floor = -3.7, from = -2.8, foot = from + d * size, R = h * size;
        const x = foot - d * size * Math.exp((-omega * Math.max(0, t - 0.8)) / SLOW), y = floor + Math.sqrt(R * R - (x - foot) ** 2);
        const y0 = floor + Math.sqrt(R * R - (from - foot) ** 2);
        p.floor(floor);
        const hill = Array.from({ length: 31 }, (_, i): P => { const a = (115 - (50 * i) / 30) * (Math.PI / 180); return [foot + R * Math.cos(a), floor + R * Math.sin(a)]; });
        p.area(hill, 'steel', 0.45);
        p.arc(foot, floor, R, 65 * (Math.PI / 180), 115 * (Math.PI / 180), 'steel', { width: 0.16 });
        p.line([[from, floor], [from, y0]], 'signal', { width: 0.05, dash: true, alpha: 0.6 });
        p.bar([foot, floor + 0.3], [x, y], 0.3, { fill: 'sky' });
        p.box(foot + 0.1, floor + 0.2, 1.6, 0.4, { fill: 'graphite', round: 0.18 });
        head(p, x, y, 1.15, t > 4 ? 'happy' : 'calm', 0.5);
        p.arrow(from, 3.9, 0.4 + 5.2 * v, 0, 'velocity', { width: 0.3 });
        p.measure([from, floor - 0.55], [foot, floor - 0.55], `${num(100 * d)} cm`, 'signal', { side: 'right' });
        p.measure([4.9, floor], [4.9, floor + R], `${num(h, 2)} m`, 'signal', { side: 'left' });
      },
    },
    {
      say: 'Push a standing robot, and its catch point runs away, so it steps there at once. In the game, a {d:ring} marks this point.',
      alt: 'A hand pushes a standing robot. A ring on the floor jumps ahead, the robot steps onto it and stands again.',
      seconds: 8,
      still: 2.7,
      draw(p, t) {
        // A push gives 0.35 m/s. The foot lands 0.26 s later, on the ring, which has moved on by then.
        const T = 0.26, r0 = 0.35 / omega, s = clamp((t - 1.4) / 8, 0, 9), there = r0 * Math.exp(omega * T), X = -1.5;
        const x = s < T ? r0 * Math.sinh(omega * s) : there - (there - r0 * Math.sinh(omega * T)) * Math.exp(-omega * (s - T));
        const mark = s < T ? r0 * Math.exp(omega * s) * ease(t, 1.1, 1.4) : there, k = clamp(s / T), b = ease(s, T + 0.05, T + 0.25);
        const push = during(t, 0.5, 1.7, 0.3), shove = x * M * (t < 1.7 ? 1 : 0);
        p.floor(FLOOR);
        ring(p, X + mark * M);
        p.at(X, FLOOR, { scale: M }, () => walker(p, x, [[there * k, 0.08 * Math.sin(Math.PI * k)], [there * b - 0.02, 0.04 * Math.sin(Math.PI * b)]], s > 0 && s < T ? 'worried' : s > 0.55 ? 'happy' : 'calm'));
        if (push > 0.05) p.arrow(X - 3.4 + shove, FLOOR + 0.7 * M, 2.4 * push, 0, 'force', { width: 0.34 });
        if (push > 0.5) p.label('push', X - 2.6, FLOOR + 0.76 * M, 'force');
        p.label('catch point', X + mark * M, FLOOR - 0.15, 'signal', 'down');
      },
    },
  ],
  live: {
    formula: 'd = v * sqrt(h / g)',
    every: 0.3,
    say: ({ off }) => (Math.abs(off) < 0.1 ? 'The next foot lands {d:on the ring}.' : `The next foot lands ${num(Math.abs(off), 1)} cm ${off > 0 ? 'short of' : 'past'} the {d:ring}.`),
  },
  won: ({ there, back }) => `Landing {d:${num(there, 1)} cm short} kept it falling to the right, ${num(-back, 1)} cm past sent it back. On the ring, each fall ran out.`,
});
