import { clamp, defineLesson, ease, face, mix, num, robot, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { Rng } from '../../core/rng.ts';
import { FUTURES, Futures, POINTS } from './l6-models-futures.ts';

// The planner of the game itself, in a room of its own: metres, `K` units for one of them.
const K = 6, GROUND = -4.3, HOME = { x: -0.72, z: 0.2 }, GOAL = { x: 0.72, z: 0.3 }, HALF = 0.04, GAP = 0.24;
const at = (x: number, z: number): [number, number] => [x * K, GROUND + z * K];
const gateAt = (z: number) => ({ x: 0, half: HALF, low: z - GAP, high: z + GAP });

interface Fan { lines: { path: P[]; crash: boolean }[]; best: P[]; crash: boolean; next: { x: number; z: number; vx: number; vz: number; ax: number } }
/** All futures of one plan, as the game draws them, and where its first `follow` seconds lead. */
function look(brain: Futures, s: Fan['next'], gap: number, horizon: number, age: number, follow = 0.1): Fan {
  brain.think(s.x, s.z, s.vx, s.vz, s.ax, GOAL.x, GOAL.z, gateAt(gap), horizon, age);
  const path = (i: number): P[] => [at(s.x, s.z), ...Array.from({ length: POINTS }, (_, k) => at(brain.paths[2 * (i * POINTS + k)], brain.paths[2 * (i * POINTS + k) + 1]))];
  const lines = Array.from({ length: 56 }, (_, n) => Math.floor((n * FUTURES) / 56)).map((i) => ({ path: until(path(i), gap), crash: brain.hits[i] === 1 }));
  const next = { ...s };
  for (let t = 0; t < follow - 1e-9; t += 0.01) {
    next.ax += (brain.push(0, t) - next.ax) * 0.13;
    next.vx += next.ax * 0.01;
    next.vz += brain.push(1, t) * 0.01;
    next.x += next.vx * 0.01;
    next.z += next.vz * 0.01;
  }
  return { lines, best: path(brain.best), crash: brain.hits[brain.best] === 1, next };
}
/** A path up to the wall, the ground or the edge of the picture. */
function until(path: P[], gap: number): P[] {
  const hits = ([x, y]: P) => Math.abs(x) < (HALF + 0.03) * K && Math.abs(y - at(0, gap)[1]) > (GAP - 0.05) * K;
  const end = path.findIndex((point) => hits(point) || !inside(point));
  return end < 0 ? path : path.slice(0, end + (hits(path[end]) && inside(path[end]) ? 1 : 0));
}
const inside = ([x, y]: P) => Math.abs(x) < 5.9 && y > GROUND + 0.05 && y < 4.8;

const REST = { ...HOME, vx: 0, vz: 0, ax: 0 }, seen = new Map<number, Fan>();
/** The fan of a drone at rest, once for every length of look. */
function first(horizon: number): Fan {
  const key = Math.round(horizon * 10);
  let fan = seen.get(key);
  if (!fan) {
    const brain = new Futures(new Rng(3));
    look(brain, REST, 0.78, key / 10, 0);
    seen.set(key, fan = look(brain, REST, 0.78, key / 10, 0));
  }
  return fan;
}
/** A flight in which the drone plans anew every 0.25 s. */
let flown: Fan[] | undefined;
function flight(): Fan[] {
  if (flown) return flown;
  const brain = new Futures(new Rng(5));
  flown = [];
  for (let i = 0, s = REST; i < 9; i++) { const fan = look(brain, s, 0.78, 1.5, i ? 0.25 : 0, 0.25); flown.push(fan); s = fan.next; }
  return flown;
}

function drone(p: Pen, [x, y]: P, tilt = 0, mood: 'happy' | 'calm' | 'worried' | 'dizzy' = 'calm', scale = 1): void {
  p.at(x, y, { turn: -tilt, scale }, () => {
    for (const s of [-1, 1]) { p.bar([0, 0.1], [0.85 * s, 0.22], 0.14, { fill: 'graphite' }); p.box(0.85 * s, 0.4, 0.95, 0.08, { fill: 'steel', round: 0.04 }); }
    p.box(0, 0, 1, 0.68, { fill: 'shell', round: 0.18 });
    face(p, 0, 0.03, 0.7, mood);
  });
}
/** The wall with its gap around height `z`. */
function wall(p: Pen, z: number, alpha = 1): void {
  const [, low] = at(0, z - GAP), [, high] = at(0, z + GAP), w = 2 * HALF * K;
  p.fade(alpha, () => {
    p.box(0, (GROUND + low) / 2, w, low - GROUND, { fill: 'sky', round: 0.05 });
    p.box(0, (4.9 + high) / 2, w, 4.9 - high, { fill: 'sky', round: 0.05 });
    for (const y of [low, high]) p.box(0, y, w + 0.14, 0.16, { fill: 'wood', round: 0.04 });
  });
}
const target = (p: Pen) => { p.fade(0.5, () => p.disc(...at(GOAL.x, GOAL.z), 0.75, { fill: 'goal' })); };
/** The first part of a path, `k` from 0 to 1. */
const part = (path: readonly P[], k: number) => path.slice(0, Math.max(1, Math.ceil(path.length * clamp(k))));
function fan(p: Pen, { lines, best }: Fan, k: number, alpha = 1): void {
  for (const { path, crash } of lines) p.line(part(path, k), crash ? 'danger' : 'white', { width: crash ? 0.045 : 0.08, alpha: alpha * (crash ? 0.5 : 1) });
  p.line(part(best, k), 'goal', { width: 0.2, alpha });
}

/** Seconds for one plan, the rule of the game. */
const thinking = (ahead: number) => Math.min(0.02 + 0.6 * ahead ** 4, 0.65 * ahead);

export default defineLesson({
  symbols: {
    v: { name: 'speed of the gap', color: 'velocity', unit: 'm/s', digits: 1 },
    t_plan: { name: 'time per plan', color: 'signal', unit: 's', digits: 2 },
    d: { name: 'gap moves', color: 'danger', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'A drone that flies fast must see a crash coming. This one imagines hundreds of futures: {danger:red} ones crash, and the {goal:green} one ends best.',
      alt: 'A drone stands in front of a wall with a gap. Many thin lines grow out of it: red ones run into the wall, white ones do not, and a thick green one goes through the gap to the goal.',
      seconds: 7,
      still: 4.8,
      draw(p, t) {
        p.floor(GROUND);
        target(p);
        wall(p, 0.78);
        fan(p, first(1.7), ease(t, 0.8, 4));
        drone(p, at(HOME.x, HOME.z), 0, t > 4 ? 'happy' : 'calm');
        if (t < 1.2) p.label('what if...?', ...at(HOME.x, HOME.z + 0.16), 'signal', 'up');
      },
    },
    {
      say: 'It flies only the {velocity:first bit} of the best future. Then it drops that plan and imagines new futures from where it is now.',
      alt: 'The drone follows a short blue piece of the green line. Then a new bundle of futures grows from its new place, and again it follows only the first piece, until it is through the gap.',
      seconds: 11,
      still: 5.4,
      draw(p, t) {
        const plans = flight(), beat = 1.15, i = Math.min(plans.length - 1, Math.floor(t / beat)), k = i === plans.length - 1 ? clamp((t - i * beat) / beat) : t / beat - i;
        p.floor(GROUND);
        target(p);
        wall(p, 0.78);
        const now = plans[i], [x0, y0] = now.best[0], go = ease(k, 0.55, 1), steps = POINTS * (0.25 / 1.5), first = now.best.slice(0, Math.round(steps) + 1);
        fan(p, now, ease(k, 0, 0.35), 1 - 0.55 * ease(k, 0.4, 0.6));
        for (let j = 0; j < i; j++) p.line(plans[j].best.slice(0, Math.round(steps) + 1), 'velocity', { width: 0.24 });
        for (let j = 0; j <= i; j++) p.disc(...plans[j].best[0], 0.15, { fill: 'velocity' });
        if (k > 0.4) p.line(first, 'velocity', { width: 0.24 });
        const [x1, y1] = at(now.next.x, now.next.z);
        drone(p, [mix(x0, x1, go), mix(y0, y1, go) + 0.35], clamp((x1 - x0) * 0.12, -0.3, 0.3), 'calm', 0.85);
        p.label(k < 0.45 ? 'imagine' : 'fly the first bit', -3.7, 4.2, k < 0.45 ? 'goal' : 'velocity', 'down');
      },
    },
    {
      say: 'How far should it look? If too short, it sees no way past the wall. Further is better, but the {t_plan:thinking} takes longer.',
      alt: 'A slider sets how far the drone looks ahead. With a short look all lines end before the wall. With a long look a green line goes through the gap, but a clock shows a long time for each plan.',
      seconds: 4,
      still: 3,
      drag: { ahead: { label: 'Look ahead', min: 0.3, max: 2, value: 0.4, step: 0.1, unit: 's', digits: 1, at: ({ ahead }) => [-5 + 2.6 * ahead, -4.55] } },
      rule: 'Try many futures, keep the best, do its first bit, repeat. That is model predictive control: MPC.',
      draw(p, t, { ahead }) {
        const plan = first(ahead), wait = thinking(ahead), through = plan.best[plan.best.length - 1][0] > 0.4;
        p.floor(GROUND);
        target(p);
        wall(p, 0.78);
        fan(p, plan, ease(t, 0.1, 1.6));
        drone(p, at(HOME.x, HOME.z), 0, through ? 'happy' : 'worried');
        // The clock: one round is a second.
        const [x, y] = [-4.3, 3.2], hand = Math.min(wait, t % (wait + 0.4));
        p.disc(x, y, 1, { fill: 'white' });
        if (hand > 0.005) p.area([[x, y], ...Array.from({ length: 41 }, (_, i): P => { const a = TAU * (0.25 - (hand * i) / 40); return [x + 0.86 * Math.cos(a), y + 0.86 * Math.sin(a)]; })], 'signal', 0.8);
        p.label(`thinks ${num(wait, 2)} s`, x + 0.95, y, 'signal', 'right');
        p.label(through ? 'a way through!' : 'no way in sight', 3.6, 2.2, through ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'While it {t_plan:thinks}, the world {v:moves on}. After a long thought, the drone still aims at where the gap {danger:was}.',
      alt: 'The gap in a wall moves up while the drone thinks. After a short thought the gap is almost where the drone saw it. After a long thought the gap is far away, and the drone hits the wall.',
      seconds: 9,
      still: 7.3,
      numbers(_, t) {
        const t_plan = t < 4 ? 0.1 : 0.9, v = 0.5;
        return { v, t_plan, d: v * t_plan };
      },
      formula: 'd = v * t_plan',
      twice: 'Twice the {t_plan:thinking}: the gap gets twice as far away.',
      draw(p, t, { v, t_plan: wait, d }) {
        // Slowed down three times, so that a short thought can be seen at all.
        const quick = t < 4, s = quick ? t : t - 4, think = wait * 3, past = clamp((s - 0.7) / think), old = 0.5, z = old + d * past;
        const go = ease(s, 0.7 + think, 0.7 + think + 1.1), crash = !quick && go >= 0.4, k = crash ? 0.4 : go;
        p.floor(GROUND);
        wall(p, z);
        const [, y0] = at(0, old), [, y1] = at(0, z);
        for (const side of [-GAP, GAP]) p.line([[-1.5, y0 + side * K], [1.5, y0 + side * K]], 'signal', { width: 0.07, dash: true });
        if (past < 1) p.arrow(0.9, y1 - 0.4, 0, 0.8 + v, 'velocity', { width: 0.28 });
        drone(p, [mix(-3.9, 3.4, k), y0], go > 0 && !crash ? 0.25 : 0, crash ? 'dizzy' : 'calm', 1.1);
        if (s > 0.7 && past < 1) p.label('thinking...', -3.9, y0 + 0.8, 'signal', 'up');
        if (past > 0.05) {
          if (d * past > 0.12) p.line([[1.3, y0], [1.3, y1]], 'danger', { width: 0.12 });
          if (!quick || go < 0.4) p.label(`${num(d * past, 2)} m`, 1.3, (y0 + y1) / 2, 'danger', 'right');
        }
        p.label(quick ? 'short thought' : 'long thought', -3.8, 4.4, quick ? 'goal' : 'danger', 'down');
        if (quick) tick(p, 3.4, 1.4, s - 2.4, 0.5);
      },
    },
    {
      say: 'Walking robots do this for every step: they plan a few, take one, and plan again. In the game, you say how {player:far ahead} to look.',
      alt: 'A robot walks from left to right. Pale green footprints show its next four steps. A ball rolls in, and at the next step the footprints lead over a new way around it.',
      seconds: 8,
      still: 4.6,
      draw(p, t) {
        p.floor(-3.9);
        const step = 1.28, n = Math.floor(t / 1), k = ease(t - n, 0.35, 1), x = -3.9 + step * (n * 0.75 + 0.75 * k);
        const block = t > 2 ? 1.7 : 99;
        const height = (at_: number) => (Math.abs(at_ - block) < 0.75 ? 0.95 : 0);
        if (t > 2) { const drop = ease(t, 2, 2.5); p.bleed(() => p.box(1.7, mix(5.5, -3.45, drop * drop), 1.4, 0.9, { fill: 'stone', round: 0.1 })); }
        for (let i = 1; i <= 4; i++) {
          const fx = -3.9 + step * 0.75 * (n + i);
          if (fx < 5.4) p.fade(1 - 0.17 * i, () => p.box(fx, -3.8 + height(fx), 0.75, 0.2, { fill: 'goal', round: 0.1 }));
        }
        const lift = height(x) || 0, hop = Math.sin(Math.PI * k) * 0.35;
        robot(p, x, -3.9 + mix(height(-3.9 + step * 0.75 * n), height(-3.9 + step * 0.75 * (n + 1)), k) + hop * (lift ? 1.2 : 0.6), { size: 5, mood: 'calm', look: 0.7, lean: -0.05 });
        p.label(t > 2.2 && t < 4 ? 'something new: new plan' : 'plan 4 steps, take 1', 0, 4.2, t > 2.2 && t < 4 ? 'danger' : 'goal', 'down');
      },
    },
  ],
  live: {
    formula: 'd = v * t_plan',
    every: 0.3,
    say: ({ v }) => (v < 0.02 ? 'The gap stands still: there is time to think.' : 'That far the gap moves before the next plan.'),
  },
  won: ({ far, near, most }) => `At the high, still wall it looked {player:${num(far, 1)} s} ahead and found a way over. At the moving one only {player:${num(near, 1)} s}: the gap moved at most ${num(100 * most)} cm between two plans.`,
});
