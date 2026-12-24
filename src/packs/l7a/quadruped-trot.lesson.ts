import { axes, defineLesson, ease, face, mix, num, track } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { DOG, dog, trotting, weight } from './learn-l7a-legs.ts';

const WEIGHT = 12.6 * 9.81; // N, dog and tray
const OMEGA = Math.sqrt(9.81 / DOG.h); // how fast it tips, 1/s
const SPEED = 0.5; // m/s
/** Legs that swing together have the same colour. */
const PAIRS: readonly Paint[] = ['sky', 'rose', 'rose', 'sky'];
const M = 19; // units for one metre, seen from above
const FIXED: P = [DOG.x, -DOG.y]; // the front right foot
const LEFT = 2 * DOG.x; // way of the second foot along the left side, then on across the rear

/** The second standing foot, `s` metres from the front left corner around the dog. */
const second = (s: number): P => (s < LEFT ? [DOG.x - s, DOG.y] : [-DOG.x, DOG.y - (s - LEFT)]);
/** From the line through both feet to the weight, as a vector. */
function gap(s: number): P {
  const [bx, by] = second(s), dx = bx - FIXED[0], dy = by - FIXED[1], long = Math.hypot(dx, dy), side = (dy * FIXED[0] - dx * FIXED[1]) / long;
  return [(-dy / long) * side, (dx / long) * side];
}
const off = (s: number) => Math.hypot(...gap(s));
const NAMES: readonly (readonly [number, string])[] = [[0, 'front left'], [LEFT, 'rear left'], [LEFT + 2 * DOG.y, 'rear right']];

/** The dog from above, looking to the right, in units. Its feet are drawn by the step. */
function back(p: Pen, x: number, y: number, feet: readonly P[]): void {
  // The two legs in the air hang under their hips, the other two reach for their feet.
  for (const a of [-1, 1]) for (const b of [-1, 1]) p.bar([x + a * DOG.x * M, y + b * 0.9], [x + a * DOG.x * M, y + b * 1.6], 0.62, { fill: 'graphite' });
  for (const [fx, fy] of feet) p.bar([x + Math.max(-1, Math.min(1, fx / (DOG.x * M))) * DOG.x * M, y + Math.sign(fy) * 0.9], [fx - 0.5, fy], 0.5, { fill: 'shell' });
  p.box(x, y, 8.6, 2.1, { fill: 'shell', round: 0.7 });
  p.box(x + 5, y, 1.5, 1.7, { fill: 'shell', round: 0.4 });
  p.box(x + 5.55, y, 0.28, 1.1, { fill: '#1b2036', round: 0.1, thick: 0 });
}

export default defineLesson({
  symbols: {
    T: { name: 'tipping torque', color: 'torque', unit: 'N·m', digits: 1 },
    W: { name: 'weight', unit: 'N' },
    d: { name: 'distance', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    L: { name: 'step length', color: 'signal', unit: 'cm', times: 100 },
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 1 },
    f: { name: 'steps per second', unit: '/s', digits: 1 },
  },
  steps: [
    {
      say: 'Watch a trotting dog in slow motion. Two feet are always in the air: front left with rear right, then the other two.',
      alt: 'A robot dog trots on the spot while the floor runs by. The two blue legs swing together, then the two pink ones.',
      seconds: 6,
      still: 0.75,
      draw(p, t) {
        const phase = t / 1.5, step = 0.167, size = 12.4, floor = -3.1, even = Math.floor(phase) % 2 === 0;
        p.floor(floor);
        p.bleed(() => { for (let i = -2; i < 9; i++) p.box((i * 0.167 - (phase % 4) * step) * size, floor - 0.14, 1, 0.12, { fill: 'white', thick: 0, round: 0.05 }); });
        p.at(-0.5, floor, { scale: size }, () => dog(p, 0, trotting(phase, step), PAIRS, 'happy'));
        p.label(even ? 'front left + rear right up' : 'front right + rear left up', 0, floor - 0.4, 'signal', 'down');
      },
    },
    {
      say: 'Two feet hold you up only along the {goal:line} between them. Weight beside that line {T:tips} the dog. Move the second foot.',
      alt: 'The dog from above. A line joins its two standing feet. The further it runs from the weight in the middle, the longer the violet arrow of the tipping torque.',
      drag: { s: { label: 'Second foot', min: 0, max: 0.64, value: 0.64, step: 0.02, at: ({ s }) => { const [x, y] = second(s); return [x * M - 0.5, y * M]; }, text: (s) => NAMES.find(([at]) => Math.abs(at - s) < 0.011)?.[1] ?? (s < LEFT ? 'left side' : 'behind') } },
      numbers: ({ s }) => ({ W: WEIGHT, d: off(s), T: WEIGHT * off(s) }),
      formula: 'T = W * d',
      twice: 'Twice the {d:distance} from the line: it {T:tips} twice as hard.',
      seconds: 4,
      still: 2.4,
      draw(p, t, { s, d, T }) {
        const X = -0.5, [gx, gy] = gap(s), foot = second(s), good = d < 0.012, tip = ease(t, 0.6, 2.4) * 0.35 * (d / 0.19);
        const a: P = [X + FIXED[0] * M, FIXED[1] * M], b: P = [X + foot[0] * M, foot[1] * M], c: P = [X - gx * M, -gy * M];
        p.mat();
        for (const [x, y] of [a, b]) p.disc(x, y, 0.62, { fill: 'graphite', thick: 0.12 });
        // The body slides away from the line as it tips.
        const n = d > 0 ? [gx / d, gy / d] : [0, 0], x = X + n[0] * tip * 2.4, y = n[1] * tip * 2.4;
        p.fade(0.62, () => back(p, x, y, [FIXED, foot].map(([fx, fy]): P => [fx * M, fy * M])));
        p.line([a, b], good ? 'goal' : 'danger', { width: 0.2 });
        weight(p, x, y, 0.42);
        if (d > 0.012) {
          p.line([c, [X, 0]], 'signal', { width: 0.09 });
          p.arrow(x, y, n[0] * T * 0.13, n[1] * T * 0.13, 'torque', { width: 0.36 });
          p.label(`${num(100 * d)} cm`, d < 0.04 ? 0.6 : (c[0] + X) / 2, d < 0.04 ? 0.9 : c[1] / 2, 'signal', d < 0.04 ? 'right' : Math.abs(gx) > Math.abs(gy) ? 'down' : 'left');
        }
        p.label(good ? 'nothing tips' : `tips: ${num(T)} N·m`, 1.2, 4.4, good ? 'goal' : 'torque', 'up');
      },
    },
    {
      say: 'Even a good line is a little off. Seen along it, the lean starts slowly, then {danger:runs away}. Change feet before that.',
      alt: 'The dog seen along the line balances on one point and leans more and more. A curve shows the lean. New feet land in time once, and too late once.',
      seconds: 9,
      still: 7.4,
      draw(p, t) {
        // First the other feet land after 0.2 s, then only after 0.5 s: about ten times slower.
        const quick = t < 3.4, time = quick ? Math.min(t / 10, 0.2) : Math.min((t - 3.4) / 8, 0.5), lean = (s: number) => 1.5 * Math.cosh(OMEGA * s);
        const caught = quick && t > 2, cm = caught ? mix(lean(0.2), 0, ease(t, 2.1, 2.9)) : lean(time), size = 15, floor = -3.9, X = -1.9;
        const angle = Math.asin(Math.min(0.85, cm / 100 / DOG.h));
        p.floor(floor);
        const caughtBy = (k: number) => p.fade(k, () => p.bar([X - 0.3, floor + 3.6], [X - 0.75, floor + 0.3], 0.42, { fill: 'sky' }));
        if (caught) caughtBy(ease(t, 2, 2.2));
        p.at(X, floor, { turn: angle }, () => {
          p.bar([0, 0.3], [0, 3.6], 0.42, { fill: 'rose' });
          p.disc(0, 0.25, 0.28, { fill: 'rubber' });
          p.box(0, 4.95, 2.5, 1.9, { fill: 'shell', round: 0.4 });
          face(p, 0, 5.25, 1.3, cm > 9 ? 'dizzy' : 'calm');
          weight(p, 0, DOG.h * size, 0.36);
        });
        const graph = axes(p, { x: 2.9, y: 0.7, w: 5.8, h: 6.6, from: [0, 0], to: [0.55, 17], names: ['s', 'lean, cm'], marksX: [0, 0.2, 0.4], marksY: [0, 5, 10, 15] });
        graph.curve(lean, 'signal', { until: time });
        graph.dot(time, lean(time), quick ? 'goal' : 'danger', 0.2);
        if (caught) p.label('new feet: caught', ...graph.at(0.25, 5), 'goal');
        else if (!quick) p.label(cm > 9 ? 'too late' : 'waiting', ...graph.at(0.24, 11), 'danger', 'up');
      },
    },
    {
      say: 'At the same speed, slower steps are {L:longer} steps. In the game, keep the ball up, and count your steps on the way back.',
      alt: 'Two dogs run equally fast. The upper one makes many short steps, the lower one half as many, each twice as long.',
      seconds: 9,
      still: 8.4,
      numbers: (_, t) => {
        const f = t < 4.5 ? 5 : 2.5;
        return { v: SPEED, f, L: SPEED / f };
      },
      formula: 'L = v / f',
      twice: 'Half as many {f:steps per second}: each one is twice as {L:long}.',
      draw(p, t, { f }) {
        for (const [y, rate, from] of [[0.6, 5, 0], [-4.1, 2.5, 4.5]] as const) {
          const way = track(t, [[from + 0.2, 0], [from + 3.4, 1.2]]), step = SPEED / rate, size = 5.7, X = -3.9, done = way / step, on = rate === f;
          p.fade(on || t > from ? 1 : 0.35, () => {
            p.box(0, y - 0.22, 11.4, 0.44, { fill: 'mint', round: 0.15 });
            for (let i = 1; i <= Math.round(1.2 / step); i++) if (done >= i - 0.01) p.box(X + i * step * size, y - 0.2, 0.17, 0.5, { fill: 'signal', round: 0.06, thick: 0 });
            p.at(X + way * size, y, { scale: size }, () => dog(p, 0, way > 0 && way < 1.2 ? trotting(done, step, 0.04) : trotting(0, 0, 0), PAIRS, 'happy'));
            p.label(`${num(Math.round(done))} steps`, -4.6, y + 3.1, 'signal', 'up');
          });
          if (done > 1.2 && way < 1.2) p.arrow(X + way * size + 0.9, y + 3.3, 1.8, 0, 'velocity', { width: 0.26 });
        }
      },
    },
  ],
  live: {
    formula: 'T = W * d',
    say: ({ L }) => `At this beat, each step is {L:${num(100 * L)} cm} long.`,
  },
  won: ({ d, L, used }) => `Your weight stayed about {d:${num(100 * d, 1)} cm} from the line, so it hardly tipped. And steps of {L:${num(100 * L)} cm} brought you back in ${num(used)}.`,
});
