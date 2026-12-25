import { defineLesson, during, ease, num } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { BUG, bug, bugHome, walker, weight } from './learn-l7a-legs.ts';

/** Legs in the order left front, mid, rear, right front, mid, rear: every second one belongs to the same team. */
const TEAM = [0, 1, 0, 1, 0, 1] as const;
const FILLS: readonly Paint[] = TEAM.map((team) => (team ? 'rose' : 'sky'));
const S = BUG.stride;
const none = [false, false, false, false, false, false];

/** Metres from the weight, `x` ahead of the middle of the feet, to the nearest edge of the triangle of the blue team. Below 0 it is outside. */
const inside = (x: number) => ((BUG.home / 2 - Math.abs(x)) * 2 * BUG.y) / Math.hypot(BUG.home, 2 * BUG.y);

/** Feet of a robot that has walked `moves` moves for a long time, with `n` legs in the air in each of them. */
function gait(moves: number, n: number): { u: number[]; lifted: boolean[] } {
  const groups = 6 / n, d = S / (groups - 1), j = Math.floor(moves), k = moves - j, soft = k * k * (3 - 2 * k);
  const group = (i: number) => (n === 3 ? TEAM[i] : n === 2 ? (i < 3 ? i : (i + 1) % 3) : [0, 2, 4, 3, 5, 1][i]);
  const u: number[] = [], lifted: boolean[] = [];
  for (let i = 0; i < 6; i++) {
    const since = (((j - group(i) - 1) % groups) + groups) % groups, swings = since === groups - 1, from = S / 2 - since * d;
    u.push(swings ? from + S * soft : from - d * soft);
    lifted.push(swings && k > 0);
  }
  return { u, lifted };
}

/** The green area between feet that stand, given in units. */
function patch(p: Pen, feet: readonly P[], color: Paint = 'goal'): void {
  p.area(feet, color, 0.35);
  p.line([...feet, feet[0]], color, { width: 0.1 });
}

export default defineLesson({
  symbols: {
    d: { name: 'distance per move', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    S: { name: 'stride', unit: 'cm', times: 100 },
    n: { name: 'legs up' },
    f: { name: 'feet down' },
  },
  steps: [
    {
      say: 'On rough ground, a robot may have to stop at any moment. Halt these two in the middle of a step: one falls, and the other just stands there.',
      alt: 'A two-legged and a six-legged robot walk. Both freeze in the middle of a step. The one with two legs falls over, the one with six legs stands.',
      seconds: 7,
      still: 5.4,
      draw(p, t) {
        const stop = 2.7, floor = -3.4, time = Math.min(t, stop), phase = time / 0.8, k = phase % 1, odd = Math.floor(phase) % 2 === 1, fall = Math.max(0, t - stop - 0.4), size = 6;
        const x = 0.09 * Math.sinh(3 * (k - 0.5)) / Math.sinh(1.5), swing: P = [-0.2 + 0.4 * ease(k, 0, 1), 0.06 * Math.sin(Math.PI * k)], stand: P = [0, 0];
        const lean = Math.min(1.45, 0.05 * (Math.cosh(2.6 * fall) - 1)), X = -0.3;
        p.floor(floor);
        p.at(X, floor, { scale: size, turn: -lean }, () => walker(p, x, odd ? [swing, stand] : [stand, swing], lean > 0.15 ? 'dizzy' : t > stop ? 'worried' : 'calm'));
        side(p, -3.6, floor, 6.8, phase, lean > 0.5 ? 'happy' : 'calm');
        if (t > stop) p.label('stop!', 2.6, 2.4, 'signal', 'up');
        if (t > stop + 0.6) p.label('three feet still stand', -3.6, floor + 2, 'goal', 'up');
      },
    },
    {
      say: 'Three feet hold up a whole {goal:area}, and two only a line. Drag the weight across it, and find out where the robot tips.',
      alt: 'The robot from above. Its three standing feet make a green triangle. When the weight leaves the triangle, the triangle turns red and the robot tips.',
      drag: { x: { label: 'Weight ahead', min: -0.16, max: 0.16, value: 0.15, step: 0.01, unit: 'cm', times: 100, at: ({ x }) => [x * 13 - 0.4, 0] } },
      rule: 'Weight above the area between the standing feet: it stands, even without moving. {danger:Outside}: it tips.',
      seconds: 4,
      still: 2,
      draw(p, t, { x }) {
        const m = inside(x), ok = m > 0, X = -0.4, size = 13, tip = ok ? 0 : ease(t, 0.5, 1.6) * 0.035 * Math.sign(x), u = TEAM.map((team) => (team ? 0.03 : 0) - x);
        const feet = [0, 2, 4].map((i): P => { const [a, b] = bugHome(i); return [X + a * size, b * size]; });
        p.mat();
        p.at(X, 0, { scale: size }, () => p.fade(0.8, () => bug(p, x + tip, 0, u.map((v) => v - tip), TEAM.map((team) => team === 1), FILLS, ok ? 'calm' : 'dizzy')));
        patch(p, feet, ok ? 'goal' : 'danger');
        weight(p, X + (x + tip) * size, 0, 0.5);
        p.label(ok ? `${num(100 * m)} cm inside` : `${num(-100 * m)} cm outside: it tips`, 0, 4.5, ok ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'Two teams take turns. Three feet {goal:stand and push} while three swing ahead. Before they swap, all six are down.',
      alt: 'The robot walks across the mat, seen from above. The blue legs and the pink legs take turns to make a green triangle under the weight.',
      seconds: 8,
      still: 1.2,
      draw(p, t) {
        // Each move takes 1.6 s, then all feet stand for 0.4 s.
        const j = Math.floor(t / 2), k = Math.min(1, (t - 2 * j) / 1.6), { u } = gait(j + Math.min(k, 0.9999), 3), size = 9.6, team = j % 2;
        const soft = k * k * (3 - 2 * k), x = -0.25 + S * (j + soft), up = TEAM.map((g) => g === team && k < 1);
        p.mat();
        const feet = TEAM.flatMap((g, i): P[] => { const [a, b] = bugHome(i); return g === team ? [] : [[(x + a + u[i]) * size, b * size]]; });
        p.at(0, 0, { scale: size }, () => bug(p, x, 0, u, up, FILLS, 'happy'));
        patch(p, feet);
        weight(p, x * size, 0, 0.42);
        p.label(k < 1 ? 'three down, three up' : 'all six down', 0, 4.5, k < 1 ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'With more legs up, fewer stand, but each push is longer. In the game, look at the green area before each move.',
      alt: 'Three robots race. The one that lifts one leg at a time creeps, with two it is faster, with three legs up it wins.',
      seconds: 9,
      still: 8.5,
      numbers: (_, t) => {
        const n = Math.min(3, 1 + Math.floor(t / 3));
        return { S, n, f: 6 - n, d: (S * n) / (6 - n) };
      },
      formula: 'd = S * n / f',
      twice: 'Three legs up instead of one: each move goes five times as {d:far}.',
      draw(p, t, { n: now }) {
        const size = 5.2, moves = Math.min(5, t / 1.7);
        p.mat();
        for (const n of [1, 2, 3]) {
          const y = 3.35 - (n - 1) * 3.2, d = (S * n) / (6 - n), { u, lifted } = gait(moves, n), k = moves % 1, x = -3.6 + size * d * (Math.floor(moves) + k * k * (3 - 2 * k));
          if (n === now) p.box(0, y, 11.4, 3, { fill: 'white', round: 0.3, thick: 0.05 });
          p.line([[-3.6, y], [x, y]], 'signal', { width: 0.12, alpha: 0.6 });
          p.at(x, y, { scale: size }, () => bug(p, 0, 0, u, moves < 5 ? lifted : none, FILLS));
          p.label(`${n} up: ${num(100 * d, 1)} cm`, 5.6, y, 'signal', 'left');
        }
      },
    },
  ],
  live: {
    say: ({ down, inside, push }) => (down < 3 ? 'Fewer than three feet: no area to stand on.' : `${down} down, weight ${num(Math.abs(inside))} cm {${inside < 0 ? 'danger:outside' : 'goal:inside'}}. This push: ${num(push)} cm.`),
  },
  won: ({ least, longest }) => `Your weight stayed at least {goal:${num(least, 1)} cm inside} the green area. And with only three feet down, one push moved you up to {d:${num(longest)} cm}.`,
});

/** The robot from its right side, walking on the spot. The far legs are drawn first. */
function side(p: Pen, x: number, floor: number, size: number, phase: number, mood: 'calm' | 'happy'): void {
  const { u, lifted } = gait(phase, 3), k = phase % 1, high = 0.06 * during(k, 0, 1, 0.3), body = 0.136;
  p.at(x, floor, { scale: size }, () => {
    const limb = (i: number) => {
      const hip: P = [(1 - (i % 3)) * BUG.hip, body], foot: P = [bugHome(i)[0] + u[i], 0.012 + (lifted[i] ? high : 0)], knee: P = [(hip[0] + foot[0]) / 2 + 0.02, body + 0.07];
      p.bar(hip, knee, 0.03, { fill: 'shell', thick: 0.006 });
      p.bar(knee, foot, 0.026, { fill: FILLS[i], thick: 0.006 });
      p.disc(...knee, 0.018, { fill: 'graphite', thick: 0.006 });
    };
    for (const i of [0, 1, 2]) limb(i);
    p.box(0, body, 0.38, 0.06, { fill: 'shell', round: 0.025, thick: 0.008 });
    p.box(0.23, body + 0.03, 0.11, 0.08, { fill: 'shell', round: 0.025, thick: 0.008 });
    p.box(0.245, body + 0.03, 0.075, 0.045, { fill: '#1b2036', round: 0.014, thick: 0 });
    for (const a of [-1, 1]) p.line(mood === 'happy' ? [[0.231 + a * 0.017, body + 0.026], [0.24 + a * 0.017, body + 0.037], [0.249 + a * 0.017, body + 0.026]] : [[0.24 + a * 0.017, body + 0.022], [0.24 + a * 0.017, body + 0.038]], '#8ff3ff', { width: 0.008 });
    for (const i of [3, 4, 5]) limb(i);
  });
}
