import { axes, defineLesson, ease, face, mix, num } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { DOG, dog, goose, trotting, weight } from './learn-l7a-legs.ts';

const WEIGHT = 12.5 * 9.81; // N
const OMEGA = Math.sqrt(9.81 / DOG.h); // how fast it tips, 1/s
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
  },
  steps: [
    {
      say: 'Robot dogs trot to be quick. In slow motion, two feet are always in the air: front left with rear right, then the other two.',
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
      say: 'Even a good line is a little off. Seen along it, the lean starts slowly and then {danger:runs away}. The feet must change before that.',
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
      say: 'The dog {velocity:runs} after its weight, and that is how you steer it. In the game a goose lands on it. Watch where the weight goes.',
      alt: 'A trotting dog shifts its body ahead of its feet and starts to run. It shifts back and stays. Then a goose lands on its shoulders, the weight moves ahead, and it runs again.',
      seconds: 10,
      still: 8.6,
      draw(p, t) {
        const size = 12, floor = -3.4, X = -0.4, body = 0.05 * (ease(t, 1, 1.6) - ease(t, 3.4, 4)), land = 6.4, load = ease(t, land, land + 1), share = (3 / 15.6) * load;
        const lead = body + share * 0.21, way = (ran(t)) % 1.2, phase = t / 0.6, gait = trotting(phase, 0.04 + 0.7 * lead).map(([x, y]): P => [x - body, y]);
        p.floor(floor);
        p.bleed(() => { for (let i = -3; i < 7; i++) p.box((i * 0.3 - (way % 0.3)) * size, floor - 0.14, 1, 0.12, { fill: 'white', thick: 0, round: 0.05 }); });
        const mark = Array.from({ length: 25 }, (_, i): P => [X + 0.5 * Math.cos((i * Math.PI) / 12), floor + 0.13 * Math.sin((i * Math.PI) / 12)]), ok = lead < 0.012;
        p.line(mark, ok ? 'goal' : 'danger', { width: 0.13 });
        p.at(X, floor, { scale: size }, () => {
          const k = ease(t, land - 1.6, land), far = 1 - k;
          dog(p, body, gait, PAIRS, t > land + 0.4 ? 'worried' : 'calm');
          if (k > 0) goose(p, body + 0.09 + 0.2 * far, DOG.hip + 0.115 + 0.08 * far, k < 1 || load < 1 ? Math.sin(t * 22) : -0.35);
          p.line([[body + share * 0.21, 0], [body + share * 0.21, DOG.h]], ok ? 'goal' : 'danger', { width: 0.01, dash: true });
          weight(p, body + share * 0.21, DOG.h, 0.036);
        });
        if (lead > 0.012) p.arrow(X + 4.6, floor + 3.2, 28 * lead, 0, 'velocity', { width: 0.34 });
        p.label(ok ? 'above the ring: it stays' : t < 4 ? 'body ahead: it runs' : 'goose ahead: it runs', X, floor - 0.4, ok ? 'goal' : 'danger', 'down');
      },
    },
  ],
  live: {
    formula: 'T = W * d',
    every: 0.3,
    say: ({ pair, ahead }) => {
      if (pair === 0) return 'Four feet on the floor: nothing tips.';
      if (pair < 3) return 'The line runs far from the weight.';
      return Math.abs(ahead) < 1.5 ? 'Weight {goal:on the ring}: it stays.' : `Weight ${num(Math.abs(ahead))} cm {danger:${ahead > 0 ? 'ahead' : 'behind'}}: it runs to the ${ahead > 0 ? 'right' : 'left'}.`;
    },
  },
  won: ({ moved, mean }) => `The goose moved your weight by {d:${num(100 * moved)} cm}. You shifted the body against it, so the line ran only {d:${num(100 * mean, 1)} cm} from the weight on average.`,
});

/** How far the dog of the last step has run after `t` seconds, for the floor that passes below it. */
function ran(t: number): number {
  const first = Math.max(0, Math.min(t, 3.8) - 1.3) * 0.5, second = Math.max(0, t - 6.9) * 0.45;
  return first + second;
}
