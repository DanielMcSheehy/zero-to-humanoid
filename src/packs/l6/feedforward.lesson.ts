import { axes, defineLesson, DEG, ease, face, num, robot, TAU, track } from '@lesson';
import type { Mood, P, Pen } from '@lesson';

// The painting robot of the game: three waves in 4.8 seconds, and a feedback that stays weak. The brush to tune is another one than in the game: 2 kg, drag 6.
const LAP = 4.8, SWING = 0.14, OMEGA = (TAU * 3) / LAP, KEEP = 45, CALM = 1, SLACK = 0.016, TRUE_MASS = 2, TRUE_DRAG = 6, DT = 0.005;
const wave = (t: number) => -SWING * Math.cos(OMEGA * t), speed = (t: number) => SWING * OMEGA * Math.sin(OMEGA * t), gain = (t: number) => SWING * OMEGA ** 2 * Math.cos(OMEGA * t);

interface Lap { z: number[]; feedback: number[]; off: number }
/** One lap with a model that believes in this mass and drag. The brush really has `kg` and `slow`. */
function paint(mass: number, drag: number, kg = TRUE_MASS, slow = TRUE_DRAG): Lap {
  const lap: Lap = { z: [], feedback: [], off: 0 };
  let z = wave(0), vel = 0;
  // A quarter of a lap before the picture starts, so that it shows the steady state.
  for (let i = -LAP / 3 / DT; i <= LAP / DT; i++) {
    const t = i * DT, model = mass * gain(t) + drag * speed(t), feedback = KEEP * (wave(t) - z) + CALM * (speed(t) - vel);
    vel += ((model + feedback - slow * vel) / kg) * DT;
    z += vel * DT;
    if (i < 0) continue;
    lap.z.push(z);
    lap.feedback.push(feedback);
    lap.off = Math.max(lap.off, Math.abs(z - wave(t)));
  }
  return lap;
}
/** Rounded as on the screen, so that the sum adds up. */
const tenths = (x: number) => Math.round(10 * x) / 10;
const at = (values: readonly number[], t: number) => values[Math.min(values.length - 1, Math.max(0, Math.floor(t / DT)))];

const LEFT = -5.3, WIDE = 10.4, S = 9;
const across = (t: number) => LEFT + (WIDE * t) / LAP;
/** The wall with the green wave, what the brush has painted until now, and the robot under it. */
function wall(p: Pen, y: number, z: number[], t: number, floor: number, mood: Mood): P {
  p.box(0, y, 11.8, 4.9, { fill: 'shell', round: 0.15 });
  const n = 90, edge = (side: number): P[] => Array.from({ length: n + 1 }, (_, i): P => [across((LAP * i) / n), y + (wave((LAP * i) / n) + side * SLACK) * S]);
  p.area([...edge(1), ...edge(-1).reverse()], 'goal', 0.5);
  const x = across(t), brush: P = [x, y + at(z, t) * S], done: P[] = [];
  for (let s = 0; s <= t; s += 0.04) done.push([across(s), y + at(z, s) * S]);
  done.push(brush);
  p.line(done, 'signal', { width: 0.13 });
  p.bar([x, floor + 0.9], [x, y + 2.7], 0.16, { fill: 'steel' });
  p.box(x, floor + 0.55, 1.5, 0.85, { fill: 'shell', round: 0.2 });
  face(p, x, floor + 0.58, 0.85, mood);
  p.box(...brush, 0.55, 0.62, { fill: 'sky', round: 0.08 });
  p.disc(...brush, 0.16, { fill: 'player', thick: 0.03 });
  return brush;
}

/** A milk carton. The label says it is full. */
function carton(p: Pen, x: number, y: number, turn: number): void {
  p.at(x, y, { turn }, () => {
    p.box(0, 0.75, 1.2, 1.5, { fill: 'white', round: 0.06 });
    p.shape([[-0.6, 1.5], [0.6, 1.5], [0.35, 2], [-0.35, 2]], { fill: 'sky', round: 0.05 });
    p.box(0, 2.08, 0.8, 0.22, { fill: 'white', round: 0.04 });
    p.box(0, 0.7, 1.2, 0.62, { fill: 'sky', thick: 0, round: 0 });
    p.text('MILK', 0, 0.7, { size: 0.42 });
  });
}

export default defineLesson({
  symbols: {
    F: { name: 'model push', color: 'force', unit: 'N', digits: 1 },
    m: { name: 'mass', color: 'player', unit: 'kg', digits: 1 },
    a: { name: 'speeding up', color: 'acceleration', unit: 'm/s²', digits: 1 },
    b: { name: 'drag', color: 'player', digits: 1 },
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 1 },
  },

  steps: [
    {
      say: 'When you lift a milk carton, your arm {F:pushes} before it feels the weight. A robot can guess like that too. Here the second carton is empty.',
      alt: 'A robot lifts a full milk carton smoothly from a table. Then it lifts an empty one with the same strong push, and the carton shoots up over its head.',
      seconds: 9,
      still: 6.1,
      draw(p, t) {
        const empty = t >= 4.5, s = empty ? t - 4.5 : t, table = -1.6, x = 2.7, back = 1 - ease(s, 3.7, 4.4);
        const lift = (empty ? track(s, [[0, 0], [0.9, 0], [1.4, 3.6], [2, 2.7], [2.5, 3.1], [3.7, 3.1]]) : 1.9 * ease(s, 0.9, 2.4)) * back, y = table + lift, tip = empty ? 0.35 * ease(s, 1, 1.5) * back * Math.cos(s * 5) : 0;
        const push = ease(s, 0.6, 0.9) * (1 - ease(s, empty ? 1.3 : 2.1, empty ? 1.6 : 2.5));
        p.floor(-4.4);
        p.box(3.4, table - 0.2, 4.4, 0.4, { fill: 'wood', round: 0.1 });
        for (const leg of [1.7, 5.1]) p.bar([leg, table - 0.4], [leg, -4.3], 0.25, { fill: 'graphite' });
        carton(p, x, y, tip);
        robot(p, -1.6, -4.4, { size: 6.6, mood: empty && s > 1.1 && s < 3.7 ? 'dizzy' : 'calm', look: 0.8, right: [x - 0.7, y + 0.8] });
        p.arrow(x + 1.2, y + 0.3, 0.001, 2.4 * push, 'force', { width: 0.36 });
        if (push > 0.4) p.label('10 N', x + 1.4, y + 0.9, 'force', 'right');
        p.label(empty ? 'empty!' : 'full: 1 kg', 4.5, table - 0.9, empty ? 'danger' : 'signal', 'down');
      },
    },
    {
      say: '{signal:Feedback} cannot guess. It pushes only when the brush is already off the wave, so on a fast wave it is always too late.',
      alt: 'A robot paints a green wave on a wall. Its brush runs behind the wave all the time. A dark arrow pushes the brush towards the wave, long when the brush is far off.',
      seconds: 6,
      still: 3.3,
      draw(p, t) {
        const lap = paint(0, 0, 1, 8), s = Math.min(LAP, t * 0.85), y = 1.6, push = at(lap.feedback, s), want = y + wave(s) * S;
        p.floor(-3.9);
        const [x, z] = wall(p, y, lap.z, s, -3.9, 'worried');
        p.disc(x, want, 0.2, { fill: 'goal', thick: 0.03 });
        p.arrow(x + 0.55, z, 0.001, push * 0.42, 'signal', { width: 0.34 });
        p.label(`${num(100 * Math.abs(wave(s) - at(lap.z, s)))} cm off`, x + (x > 3 ? -0.4 : 0.8), z + push * 0.21, 'danger', x > 3 ? 'left' : 'right');
      },
    },
    {
      say: 'But the wave is known in advance. {a:Speeding up} a mass takes a push, and {v:moving} against drag takes a push. Add both, and push at once.',
      alt: 'Under the green wave a graph of the push. A cyan part is largest where the wave turns round, a blue part where it is steepest. The orange line is the sum of both.',
      seconds: 8,
      still: 2.3,
      formula: 'F = m * a + b * v',
      twice: 'Twice the {m:mass}: twice the push for {a:speeding up}. The {b:drag} part stays.',
      numbers(_, t) {
        const s = (LAP / 3) * (t / 4), a = tenths(gain(s)), v = tenths(speed(s));
        return { m: TRUE_MASS, b: TRUE_DRAG, a, v, F: TRUE_MASS * a + TRUE_DRAG * v };
      },
      draw(p, t, { a, v, F }) {
        const s = (LAP / 3) * (t / 4), y = 3, part = (k: number): P => [-4.85 + (k / (LAP * 2 / 3)) * 10.2, y + wave(k) * 9.5];
        p.floor(-4.8);
        p.line(Array.from({ length: 81 }, (_, i) => part((i / 80) * LAP * (2 / 3))), 'goal', { width: 0.34, alpha: 0.6 });
        const [x, z] = part(s), graph = axes(p, { x: 0, y: -1.95, w: 11.4, h: 5.2, from: [0, -6.5], to: [LAP * (2 / 3), 6.5], names: ['time', 'push in N'], marksY: [-5, 0, 5] });
        for (const [f, color] of [[(k: number) => TRUE_MASS * gain(k), 'acceleration'], [(k: number) => TRUE_DRAG * speed(k), 'velocity']] as const) {
          p.area([graph.at(0, 0), ...Array.from({ length: 61 }, (_, i): P => graph.at((s * i) / 60, f((s * i) / 60))), graph.at(s, 0)], color, 0.28);
          graph.curve(f, color, { until: s, width: 0.08 });
        }
        graph.curve((k) => TRUE_MASS * gain(k) + TRUE_DRAG * speed(k), 'force', { until: s, width: 0.17, points: 120 });
        p.disc(x, z, 0.3, { fill: 'player' });
        p.arrow(x, z, 0.001, F * 0.3, 'force', { width: 0.32 });
        const side = s < LAP / 3 ? 'right' : 'left';
        p.label(`speeding up ${num(TRUE_MASS * a, 1)} N`, ...graph.at(s, TRUE_MASS * a), 'acceleration', side);
        p.label(`drag ${num(TRUE_DRAG * v, 1)} N`, ...graph.at(s, TRUE_DRAG * v), 'velocity', side);
      },
    },
    {
      say: 'This brush weighs 2 kg, but the model does not know that. Set its mass. A good guess leaves almost nothing for the {signal:feedback}.',
      alt: 'The painting robot again, with a yellow knob for the mass in the model. With no mass the paint misses the wave. With 2 kilograms it covers the wave and the feedback column is empty. With 4 it misses again.',
      seconds: LAP,
      still: 4.7,
      drag: { guess: { label: 'Mass in the model', min: 0, max: 4, value: 0, step: 0.1, unit: 'kg', digits: 1, at: ({ guess }) => [-4.6 + 2.3 * guess, -4.35] } },
      draw(p, t, { guess }) {
        const lap = paint(guess, TRUE_DRAG), good = lap.off < SLACK, most = lap.feedback.reduce((x, f) => Math.max(x, Math.abs(f)), 0);
        p.floor(-3.4);
        p.line([[-4.6, -4.35], [4.6, -4.35]], '#aab4c8', { width: 0.24 });
        const [x, z] = wall(p, 2, lap.z, Math.min(t, LAP - 0.01), -3.4, good ? 'happy' : 'worried');
        const push = at(lap.feedback, t), model = guess * gain(t) + TRUE_DRAG * speed(t);
        if (t < LAP - 0.3) {
          p.arrow(x - 0.5, z, 0.001, model * 0.24, 'force', { width: 0.3 });
          p.arrow(x + 0.5, z, 0.001, push * 0.24, 'signal', { width: 0.3 });
        }
        p.label(`${num(100 * lap.off, 1)} cm off`, -4.4, -1.05, good ? 'goal' : 'danger', 'down');
        p.label(`feedback up to ${num(most, 1)} N`, 3.2, -1.05, 'signal', 'down');
      },
    },
    {
      say: 'Robot legs and fast arms push like this: {F:model} first, then {signal:feedback} for the small rest. Watch both arrows when you play.',
      alt: 'A robot arm swings a crate quickly between two green marks. A big orange turning arrow of the model does nearly everything, a small dark one of the feedback corrects a little.',
      seconds: 6,
      still: 0.7,
      draw(p, t) {
        const w = TAU / 3, swing = 38 * DEG, angle = 90 * DEG + swing * Math.cos(w * t), push = -Math.cos(w * t), base: P = [0, -3], hand: P = [5.1 * Math.cos(angle), base[1] + 5.1 * Math.sin(angle)];
        p.floor(-4.3);
        for (const side of [-1, 1]) {
          const a = 90 * DEG + side * swing;
          p.arc(...base, 6.5, a - 5 * DEG, a + 5 * DEG, 'goal', { width: 0.35 });
        }
        p.box(0, -3.6, 2.6, 1.4, { fill: 'shell', round: 0.25 });
        face(p, 0, -3.65, 1.2, 'happy', -0.8 * Math.cos(w * t));
        p.bar(base, hand, 0.7, { fill: 'sky' });
        p.disc(...base, 0.6, { fill: 'graphite' });
        p.at(...hand, { turn: angle - 90 * DEG }, () => {
          p.box(0, 0.45, 1.5, 1.3, { fill: 'card', round: 0.08 });
          p.box(0, 0.45, 1.2, 1, { fill: 'wood', round: 0.05, thick: 0 });
        });
        // Gravity is left to a balancer, as in the game: the push turns round with the acceleration.
        p.twist(...base, 2.1, 90 * DEG - 0.5 * push, push * 70 * DEG, 'force', { width: 0.42 });
        const rest = 0.1 * Math.sin(3 * w * t + 0.6);
        p.twist(...base, 3.2, 90 * DEG - rest / 2, rest * 1.6, 'signal', { width: 0.3 });
        p.label('model', -4.6, 0.4, 'force', 'down');
        p.label('feedback', 4.4, 0.4, 'signal', 'down');
      },
    },
  ],

  live: {
    formula: 'F = m * a + b * v',
    every: 0.3,
    say: ({ rest }) => `The feedback adds {signal:${num(rest, 1)} N}.`,
  },
  won: ({ m, b, most, spare }) => `With {m:${num(m, 1)} kg} and a drag of {b:${num(b, 1)}}, your model pushed up to {F:${num(most, 1)} N} at the right moment. For the feedback only {signal:${num(spare, 1)} N} were left.`,
});
