import { DEG, cross, defineLesson, ease, head, mix, num, robot, rope, swing, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { link } from './l8a-parallel-lesson.ts';

// The two masts of the game, in metres, and the camera that hangs between them.
const WIDE = 0.75, TOP = 1.25, WEIGHT = 19.6, LIMIT = 60; // N
const U = 6.4, FLOOR = -4.3;
const on = ([x, z]: P): P => [x * U, FLOOR + z * U];
const DRUMS: readonly P[] = [[-WIDE, TOP], [WIDE, TOP]];

/** Where the camera hangs with two ropes of these lengths. A rope that is too long to be tight holds nothing. */
function hang(left: number, right: number): P {
  const x = (left * left - right * right) / (4 * WIDE), out = Math.max(-WIDE, Math.min(WIDE, x));
  const long = out === WIDE ? right : left;
  return [out, TOP - Math.sqrt(Math.max(0, long * long - (out + (out === WIDE ? -WIDE : WIDE)) ** 2))];
}
/** What the two ropes pull, in newtons, when the camera hangs still at `x`, `z`. */
function pulls([x, z]: P): [number, number] {
  const down = TOP - z, a = Math.hypot(x + WIDE, down), b = Math.hypot(WIDE - x, down);
  return [(WEIGHT * a * (WIDE - x)) / (2 * WIDE * down), (WEIGHT * b * (WIDE + x)) / (2 * WIDE * down)];
}

/** A camera with a face. The ropes end at x, y. */
function camera(p: Pen, [x, y]: P, mood: 'happy' | 'calm' | 'worried' = 'calm'): void {
  p.box(x, y - 0.95, 0.4, 0.34, { fill: 'graphite', round: 0.08 });
  p.disc(x, y - 0.42, 0.46, { fill: 'shell' });
  p.at(x, y - 0.42, { scale: 0.62 }, () => {
    p.box(0, 0, 1, 0.62, { fill: '#1b2036', round: 0.17, thick: 0 });
    for (const side of [-1, 1]) p.line(mood === 'worried' ? [[side * 0.13, 0.1], [side * 0.3, -0.05]] : [[side * 0.23, -0.08], [side * 0.23, 0.08]], '#8ff3ff', { width: 0.12 });
  });
  p.disc(x, y, 0.13, { fill: 'brass', thick: 0.03 });
}
/** Masts, winches, ropes and camera. A slack rope hangs down in a bow. */
function rig(p: Pen, left: number, right: number, mood?: 'happy' | 'calm' | 'worried'): P {
  const at = hang(left, right), hook = on(at);
  p.floor(FLOOR);
  DRUMS.forEach((drum, i) => {
    const [x, y] = on(drum), side = i === 0 ? -1 : 1, spare = [left, right][i] - Math.hypot(at[0] - drum[0], at[1] - drum[1]);
    p.box(x + side * 0.24, (y + FLOOR) / 2, 0.26, y - FLOOR, { fill: 'steel' });
    p.box(x + side * 0.24, FLOOR + 0.14, 1.1, 0.28, { fill: 'graphite' });
    const sag = Math.sqrt(Math.max(0, 0.375 * Math.hypot(at[0] - drum[0], at[1] - drum[1]) * spare)) * U;
    rope(p, Array.from({ length: 21 }, (_, k): P => [mix(x, hook[0], k / 20), Math.max(FLOOR + 0.08, mix(y, hook[1], k / 20) - 4 * sag * (k / 20) * (1 - k / 20))]), 0.11);
    p.disc(x, y, 0.36, { fill: 'brass' });
    p.disc(x, y, 0.12, { fill: 'graphite', thick: 0.02 });
  });
  camera(p, hook, mood);
  return hook;
}
/** An arrow along a rope from the camera to a winch: 1 unit is 12 N. */
function pull(p: Pen, hook: P, drum: P, force: number): void {
  const [x, y] = on(drum), dx = x - hook[0], dy = y - hook[1], d = Math.hypot(dx, dy);
  p.arrow(...hook, (dx / d) * force / 12, (dy / d) * force / 12, 'force', { width: 0.24 });
}
const HANDLE = 0.62; // the handle hangs this much lower than the rope is long
const cm = (m: number) => `${num(100 * m)} cm`;

export default defineLesson({
  symbols: {
    L: { name: 'left rope', color: 'player', unit: 'cm', times: 100 },
    R: { name: 'right rope', color: 'player', unit: 'cm', times: 100 },
    F: { name: 'pull', color: 'force', unit: 'N' },
    W: { name: 'weight', color: 'force', unit: 'N' },
    a: { name: 'rope angle', color: 'signal', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'To film every kick, a stadium camera must cross the whole pitch. An arm that long would be a {danger:slow crane}. Two ropes do it with ease.',
      alt: 'A long heavy crane arm swings a camera behind a rolling ball and comes too late. Then a camera on two ropes flies along right above the ball.',
      seconds: 10, still: 8.2,
      draw(p, t) {
        const ropes = t >= 5, s = ropes ? t - 5 : t, ball = track(s, [[0.2, -2.6], [1.6, 2.4], [2.4, 2.4], [3.8, -2.2], [5, -2.6]]), x = ropes ? ball : track(s, [[0.5, -2.6], [4.4, 1.6], [5, 1.8]]);
        if (ropes) {
          const z = 0.62, hook: P = [x / U, z];
          rig(p, Math.hypot(hook[0] + WIDE, TOP - z), Math.hypot(WIDE - hook[0], TOP - z), 'happy');
          tick(p, 0, 4.1, s - 1, 0.6);
        } else {
          p.floor(FLOOR);
          const base: P = [-4.6, 2.6], knee: P = [(base[0] + x) / 2 - 0.4, 3.9], hand: P = [x, 0.1];
          p.box(base[0], (base[1] + FLOOR) / 2, 1.5, base[1] - FLOOR, { fill: 'shell', round: 0.25 });
          link(p, base, knee, 'iron', 0.85);
          link(p, knee, hand, 'iron', 0.65);
          camera(p, hand, 'worried');
          if (s > 1.2) cross(p, 4.6, 3.6, s - 1.2, 0.6);
        }
        robot(p, -3.5, FLOOR, { size: 1.9, look: 0.8 });
        robot(p, 3.5, FLOOR, { size: 1.9, look: -0.8 });
        p.disc(ball, FLOOR + 0.3, 0.3, { fill: 'rose' });
      },
    },
    {
      say: 'A rope can {force:pull} but never push. Let out the left one, and the camera sinks to the right, until that rope is {danger:slack} and holds nothing.',
      alt: 'The left rope gets longer and longer. The camera swings down until it hangs straight below the right mast. Now the left rope hangs in a bow, and its orange arrow is gone.',
      seconds: 9, still: 6,
      draw(p, t) {
        const left = 1 + 0.86 * (ease(t, 0.6, 5.2) - ease(t, 7.4, 8.9)), right = 0.7, hook = rig(p, left, right, left > 1.68 ? 'worried' : 'calm'), at = hang(left, right), forces = pulls(at), slack = at[0] === WIDE;
        DRUMS.forEach((drum, i) => { if (forces[i] > 1) pull(p, hook, drum, forces[i]); });
        p.arrow(hook[0], hook[1] - 1.1, 0, -WEIGHT / 12, 'force', { width: 0.24 });
        p.label('weight', hook[0], hook[1] - 1.1 - WEIGHT / 12, 'force', 'down');
        const middle: P = [(on(DRUMS[0])[0] + hook[0]) / 2, slack ? -0.6 : (on(DRUMS[0])[1] + hook[1]) / 2];
        p.label(slack ? 'slack: 0 N' : `${num(forces[0])} N`, ...middle, slack ? 'danger' : 'force', 'down');
      },
    },
    {
      say: 'Slide the yellow handles. One rope alone lets the camera swing on an {signal:arc}. On both, it hangs where the arcs cross.',
      alt: 'Two yellow handles on the masts wind the ropes in and out. An arc around each winch shows where its rope lets the camera go. The camera hangs where the two arcs cross.',
      drag: {
        L: { label: 'Left rope', min: 0.78, max: 1.24, value: 1.2, step: 0.01, at: ({ L }) => [-WIDE * U - 0.24, FLOOR + (L - HANDLE + 0.12) * U] },
        R: { label: 'Right rope', min: 0.78, max: 1.24, value: 0.8, step: 0.01, at: ({ R }) => [WIDE * U + 0.24, FLOOR + (R - HANDLE + 0.12) * U] },
      },
      rule: 'Two rope lengths, one place. The weight of the camera keeps both ropes tight.',
      draw(p, t, { L, R }) {
        const hook = rig(p, L, R);
        p.bleed(() => {
          p.arc(...on(DRUMS[0]), L * U, -88 * DEG, -4 * DEG, 'signal', { width: 0.07, alpha: 0.75 });
          p.arc(...on(DRUMS[1]), R * U, 184 * DEG, 268 * DEG, 'signal', { width: 0.07, alpha: 0.75 });
        });
        p.spot(...hook, 0.75, (t * 0.7) % 1, 'goal');
        [L, R].forEach((length, i) => {
          const [x, y] = on(DRUMS[i]);
          p.label(cm(length), mix(x, hook[0], 0.4), mix(y, hook[1], 0.4) + 0.15, 'player', 'up');
        });
      },
    },
    {
      say: 'Lift the camera. Flat ropes pull {a:sideways} and hardly up, so they must {F:pull} far harder to hold the same {W:weight}.',
      alt: 'A yellow knob lifts the camera. As the two ropes get flatter, their orange arrows grow from 13 newtons to more than 50, though the camera always weighs 20.',
      drag: { a: { label: 'Rope angle', min: 10 * DEG, max: 50 * DEG, value: 46 * DEG, step: DEG, at: ({ a }) => on([0, TOP - WIDE * Math.tan(a)]) } },
      numbers: ({ a }) => ({ W: WEIGHT, F: WEIGHT / (2 * Math.sin(a)) }),
      formula: 'F = W / (2 * sin(a))', twice: 'Twice the {W:weight}: twice the {F:pull}. Quite flat ropes would need endless pull.',
      draw(p, _, { a, F }) {
        const long = WIDE / Math.cos(a), hook = rig(p, long, long, F > 0.7 * LIMIT ? 'worried' : 'calm'), [x, y] = on(DRUMS[0]);
        for (const drum of DRUMS) pull(p, hook, drum, F);
        p.arrow(hook[0], hook[1] - 1.1, 0, -WEIGHT / 12, 'force', { width: 0.24 });
        p.line([[x, y], [x + 2.6, y]], 'signal', { width: 0.07, dash: true });
        p.arc(x, y, 2, -a, 0, 'signal', { width: 0.1 });
        p.label(`${num(a / DEG)}°`, x + 2, y + 0.1, 'signal', 'up');
        p.label(`${num(F)} N`, hook[0] + (F / 12) * Math.cos(a) + 0.1, hook[1] + (F / 12) * Math.sin(a) + (F > 25 ? -0.4 : 0), 'force', F > 25 ? 'down' : 'right');
        p.label(`${num(WEIGHT)} N`, hook[0], hook[1] - 1.1 - WEIGHT / 12, 'force', 'down');
      },
    },
    {
      say: 'Real ones use four ropes to cover a stadium. In the game two are enough: watch where the arcs cross, and how hard they {F:pull}.',
      alt: 'A stadium from above. Four ropes from the corners hold one small camera, which follows a player from goal to goal while the ropes get longer and shorter.',
      seconds: 9, still: 3,
      draw(p, t) {
        const s = (t / 9) * 2 * Math.PI, at: P = [2.9 * Math.sin(s), 1.5 * Math.sin(2 * s)], corners: P[] = [[-5, 3.7], [5, 3.7], [5, -3.7], [-5, -3.7]];
        p.mat();
        p.box(0, 0, 8.4, 5.6, { fill: 'mint', round: 0.2 });
        p.line([[0, 2.7], [0, -2.7]], 'white', { width: 0.08 });
        p.arc(0, 0, 0.95, 0, 2 * Math.PI, 'white', { width: 0.08 });
        for (const side of [-1, 1]) p.line([[side * 4.1, 0.9], [side * 3.3, 0.9], [side * 3.3, -0.9], [side * 4.1, -0.9]], 'white', { width: 0.08 });
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05 + 0.4 * Math.sin(s + i);
          p.disc(at[0] * 0.7 + 1.5 * Math.cos(a), at[1] * 0.6 + 1.1 * Math.sin(a), 0.2, { fill: i % 2 ? 'sky' : 'rose' });
        }
        for (const corner of corners) {
          rope(p, [corner, at], 0.09);
          p.disc(...corner, 0.42, { fill: 'brass' });
          p.disc(...corner, 0.15, { fill: 'graphite', thick: 0.02 });
        }
        head(p, at[0], at[1], 0.95, 'happy', Math.cos(s));
        p.fade(0.5 + 0.5 * swing(t, 3), () => p.label('camera', at[0], at[1] - 0.55, 'goal', 'down'));
      },
    },
  ],
  live: {
    every: 0.25,
    say: ({ F1, F2, slack }) => (slack ? 'One rope is slack: it holds {danger:nothing}.' : `They pull {F:${num(F1)} N} and {F:${num(F2)} N} to hold up ${num(WEIGHT)} N.`),
  },
  won: ({ low, high, a1, a2 }) => `Low down, a pull of ${num(low)} N was enough. High up your ropes hung flat, at {a:${num(a1)}°} and {a:${num(a2)}°}, and it took {F:${num(high)} N} to hold the same camera of ${num(WEIGHT)} N.`,
});
