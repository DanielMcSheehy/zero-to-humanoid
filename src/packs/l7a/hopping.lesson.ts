import { axes, clamp, cross, defineLesson, ease, num, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { HOP, hopper } from './learn-l7a-legs.ts';

const { weight: W0, k: K, push: PUSH, work: PUSHED, kept: KEPT } = HOP;
const STANCE = 0.3; // s that the foot is on the floor

const squeezed = (E: number) => Math.sqrt((2 * E) / K);
/** How high the foot gets, m, after a landing that left `E` joules in the spring and a push of `W` joules. */
const height = (E: number, W: number) => Math.max(0.01, (E + W) / W0 - squeezed(E) - (W > 0 ? PUSH + 0.01 : 0));
const airtime = (h: number) => 2 * Math.sqrt((2 * h) / 9.81);

interface Pose { z: number; x: number; out: number }
/** The robot during one landing with `E` joules, `k` from 0 to 1, and then the hop. `W` is what the push gives. */
function landing(E: number, k: number, W: number): Pose {
  return { z: 0, x: squeezed(E) * Math.sin(Math.PI * k), out: W > 0 ? PUSH * clamp(2 * k - 1) : 0 };
}
const flying = (h: number, s: number): Pose => ({ z: Math.max(0, h - (9.81 / 2) * (s - airtime(h) / 2) ** 2), x: 0, out: 0 });

/** A push at every landing: the pose after `s` seconds. */
function bouncing(s: number): Pose & { n: number; h: number } {
  let E = 0, left = s;
  for (let n = 0; ; n++) {
    const h = height(E, PUSHED), air = airtime(h);
    if (left < STANCE) return { ...landing(E, left / STANCE, PUSHED), n, h };
    left -= STANCE;
    if (left < air) {
      const pose = flying(h, left);
      return { ...pose, out: PUSH * (1 - ease(left, 0, 0.2)), n, h };
    }
    left -= air;
    E = KEPT * (E + PUSHED);
  }
}

/** A stack of joules, `scale` units for one. Returns the top. */
function joules(p: Pen, x: number, y: number, w: number, E: number, color: 'energy' | 'signal' | 'force' | 'stone', scale: number, alpha = 1): number {
  const high = E * scale;
  if (high > 0.05) p.fade(alpha, () => p.box(x, y + high / 2, w, high - 0.05, { fill: color, round: 0.1, thick: 0.05 }));
  return y + high;
}

const BEFORE = 21; // J of the hop before the landing in the third step
const LOW = KEPT * BEFORE; // J that the spring holds then
const FIRST = airtime(height(LOW, PUSHED)); // the hop before is drawn as high as it can get with a push
const SKIPPED = 5; // the landing of the last step at which nobody pushes
const GOOD = (when: number) => when >= FIRST && when < FIRST + STANCE;

export default defineLesson({
  symbols: {
    A: { name: 'hop energy', color: 'signal', unit: 'J' },
    E: { name: 'spring', color: 'energy', unit: 'J' },
    W: { name: 'push', color: 'force', unit: 'J' },
  },
  steps: [
    {
      say: 'Both hopping robots have the same weak motor. One has a stiff leg. The other keeps each landing in a {E:spring}, so its hops add up.',
      alt: 'Two robots with one leg. The stiff one makes the same low hop again and again. The one with a spring hops higher each time until it rings a bell.',
      seconds: 8,
      still: 4.9,
      draw(p, t) {
        const s = Math.min(t, 7.6) / 1.75, size = 7.6, floor = -4.2, stiff = height(0, PUSHED), beat = STANCE + airtime(stiff), k = s % beat, spring = bouncing(s);
        const plain: Pose = k < STANCE ? { z: 0, x: 0, out: PUSH * clamp((2 * k) / STANCE - 1) } : { ...flying(stiff, k - STANCE), out: PUSH * (1 - ease(k, STANCE, beat)) };
        const bell = floor + (HOP.foot * 2 + HOP.leg + 0.27 + 0.3) * size, top = floor + (spring.z + HOP.foot + HOP.leg + 0.27 - spring.x + spring.out) * size, rung = spring.n >= 3 && s > 3;
        p.floor(floor);
        p.at(-2.8, floor, { scale: size }, () => hopper(p, plain.z, plain.x, plain.out, 'worried', false));
        p.at(2.6, floor, { scale: size }, () => hopper(p, spring.z, spring.x, spring.out, rung ? 'happy' : 'calm'));
        p.at(2.6, Math.max(bell, top - 0.02), { turn: rung ? 0.18 * Math.sin(t * 16) : 0 }, () => {
          p.disc(0, 0.62, 0.17, { fill: 'steel' });
          p.shape([[-0.62, 0.05], [-0.36, 0.55], [0.36, 0.55], [0.62, 0.05]], { fill: 'brass', round: 0.12 });
        });
        p.label('stiff leg', -2.8, floor - 0.35, 'signal', 'down');
        p.label('with a spring', 2.6, floor - 0.35, 'energy', 'down');
      },
    },
    {
      say: 'Here is one bounce, slowed down. A third of the energy is {danger:lost} as noise and heat. The {E:spring} keeps the rest, and the {W:push} refills it.',
      alt: 'The robot lands, its spring is squeezed, and it takes off again. A bar beside it turns from hop into spring, a part of it goes grey, then an orange part is added.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        // Falls until 2 s, lands until 4 s, waits, pushes until 6.4 s, then flies.
        const A = 26, E = KEPT * A, h = height(16, PUSHED), size = 8, floor = -4.2, down = ease(t, 2, 4), up = clamp((t - 5) / 1.4), half = airtime(h) / 2;
        const pose: Pose = t < 2 ? flying(h, half + (half * t) / 2) : t < 6.4 ? { z: 0, x: squeezed(E) * (t < 5 ? Math.sin((Math.PI / 2) * clamp((t - 2) / 2)) : Math.cos((Math.PI / 2) * up)), out: PUSH * up } : { ...flying(h, (half * (t - 6.4)) / 1.6), out: PUSH };
        const scale = 0.22, X = 3.2, base = -3.7;
        p.floor(floor);
        p.at(-2.2, floor, { scale: size }, () => hopper(p, pose.z, pose.x, pose.out, t > 6.4 ? 'happy' : 'calm'));
        if (up > 0 && up < 1) p.arrow(-1.2, floor + 2.6, 0, -1.7, 'force', { width: 0.36 });
        p.box(X, base + 3.6, 2.3, 7.6, { fill: 'white', round: 0.2 });
        const spring = E * down * (1 - up), lost = (A - E) * down;
        let y = joules(p, X, base, 1.8, A * (1 - down) + E * up, 'signal', scale);
        y = joules(p, X, y, 1.8, spring, 'energy', scale);
        y = joules(p, X, y, 1.8, PUSHED * up, 'force', scale);
        joules(p, X, y, 1.8, lost * (1 - ease(t, 4, 5)), 'stone', scale, 0.5);
        if (t < 2) p.label('hop: 26 J', X - 1, base + 2.6, 'signal', 'left');
        else if (t < 5) {
          p.label(`spring: ${num(E * down)} J`, X - 1, base + (A * (1 - down) + spring / 2) * scale, 'energy', 'left');
          if (t > 3 && t < 4.9) p.label(`lost: ${num(lost)} J`, X - 1, base + (A - lost / 2) * scale, 'danger', 'left');
        } else p.label(`push: ${num(PUSHED * up)} J`, X - 1, y - 0.6, 'force', 'left');
      },
    },
    {
      say: 'When should the motor push? Drag the moment along the bounce, and see how high the {A:next hop} goes.',
      alt: 'A curve shows one hop, a landing and the next hop. With the knob in the landing the push counts and the next hop is high. With the knob in the air the push is lost and the next hop is low.',
      drag: { when: { label: 'Moment of push', min: 0.1, max: 1.1, value: 0.25, step: 0.01, unit: 's', digits: 2, at: ({ when }) => curveAt(when, 0) } },
      numbers: ({ when }) => { // whole joules, so that the sum on the card is right as well
        const E = Math.round(LOW), W = GOOD(when) ? Math.round(PUSHED) : 0;
        return { E, W, A: E + W };
      },
      formula: 'A = E + W',
      seconds: 5,
      still: 4.4,
      draw(p, t, { when, W }) {
        const good = W > 0, end = FIRST + STANCE + airtime(height(LOW, W)), now = Math.min(end, t * 0.42), size = 5.4, floor = -4.4, h1 = height(LOW, PUSHED), h2 = height(LOW, W), s = now - FIRST;
        const graph = axes(p, GRAPH);
        const pose: Pose = s < 0 ? flying(h1, now) : s < STANCE ? landing(LOW, s / STANCE, W) : flying(h2, Math.min(s - STANCE, airtime(h2)));
        // A push in the air shoots the foot out for nothing.
        const pushes = Math.abs(now - when) < 0.1, kick = !good && pushes ? 0.6 : 0;
        p.floor(floor);
        p.area([graph.at(FIRST, -14), graph.at(FIRST + STANCE, -14), graph.at(FIRST + STANCE, 46), graph.at(FIRST, 46)], 'goal', 0.16);
        graph.curve((x) => bodyAt(x, W), 'signal', { until: Math.max(now, 0.02) });
        graph.curve((x) => bodyAt(x, W), 'signal', { until: end, dash: true, width: 0.05 });
        graph.dot(now, bodyAt(now, W), 'energy', 0.2);
        p.at(-4, floor, { scale: size }, () => hopper(p, Math.max(0, pose.z - PUSH * kick * 0.5), pose.x, good ? pose.out : PUSH * kick, good ? 'happy' : 'worried'));
        p.label(good ? 'on the floor: 10 J more' : 'in the air: no floor to push', 1.6, -2.7, good ? 'goal' : 'danger', 'down');
        if (good && s > STANCE / 2 && s < STANCE + 0.1) p.arrow(-3, floor + 2.2, 0, -1.4, 'force', { width: 0.3 });
        else if (!good && pushes) p.arrow(-3, floor + 2.6, 0, -0.5, 'force', { width: 0.3 });
        if (now > FIRST + STANCE + airtime(h2) / 2) (good ? tick : cross)(p, ...graph.at(FIRST + STANCE + airtime(h2) / 2, 100 * h2 + 9), (now - end + airtime(h2) / 2) * 2, 0.42);
      },
    },
    {
      say: 'Each landing hands back {E:64 %} of the hop, and each push adds the same 10 J. When you play, decide at every landing whether to push.',
      alt: 'Pink bars for the spring grow from landing to landing. An orange block of the same size is added on top of each. The total comes closer to a limit. Without a push, the last hop is lower.',
      seconds: 10,
      still: 8.8,
      numbers: (_, t) => {
        let A = PUSHED;
        for (let i = 1; i <= Math.floor(Math.min(t, 9.5) / 1.6); i++) A = KEPT * A + (i === SKIPPED ? 0 : PUSHED);
        return { A, E: KEPT * A };
      },
      formula: 'E = 0.64 * A',
      twice: 'Twice the {W:push} each time: in the end, hops with twice the {A:energy}.',
      draw(p, t) {
        const now = Math.floor(Math.min(t, 9.5) / 1.6), k = Math.min(t, 9.5) / 1.6 - now, floor = -4, scale = 0.24;
        p.floor(floor);
        const limit = floor + (PUSHED / (1 - KEPT)) * scale;
        p.line([[-5.6, limit], [5.6, limit]], 'signal', { width: 0.07, dash: true });
        p.label('loses as much as you push', 0, limit, 'signal', 'up');
        let A = 0;
        for (let i = 0; i <= now; i++) {
          const E = KEPT * A, x = -4.8 + i * 1.7, grown = i === now ? ease(k, 0, 0.35) : 1, pushed = i === SKIPPED ? 0 : i === now ? ease(k, 0.4, 0.75) : 1;
          const y = joules(p, x, floor, 1.35, E * grown, 'energy', scale), top = joules(p, x, y, 1.35, PUSHED * pushed, 'force', scale);
          if (i === now && k > (i === SKIPPED ? 0.4 : 0.8)) p.label(i === SKIPPED ? `no push: ${num(E)} J` : `hop ${i + 1}: ${num(E + PUSHED)} J`, x, top, 'signal', 'up');
          if (i > 0 && i === now && grown < 1) p.line([[x - 1.7, floor + A * scale], [x, floor + E * scale]], 'energy', { width: 0.07, dash: true });
          A = E + PUSHED;
        }
      },
    },
  ],
  live: {
    formula: 'A = E + W',
    say: ({ need, left }) => (left ? `This bell needs a hop of about {A:${num(need)} J}.` : 'All bells have rung.'),
  },
  won: ({ E, W, high }) => `The last push gave only {W:${num(W)} J}. The other {E:${num(E)} J} came back from the landing before. Together they took you {A:${num(high)} cm} high.`,
});

const GRAPH = { x: 1.6, y: 1.35, w: 8.4, h: 6.6, from: [0, -16] as P, to: [1.75, 48] as P, names: ['time', 'body, cm'] as const };
/** Height of the body in cm above where it stands, `x` seconds into the third step. */
function bodyAt(x: number, W: number): number {
  const s = x - FIRST, h2 = height(LOW, W);
  if (s < 0) return 100 * flying(height(LOW, PUSHED), x).z;
  if (s < STANCE) return -100 * squeezed(LOW) * Math.sin((Math.PI * s) / STANCE);
  return 100 * flying(h2, Math.min(s - STANCE, airtime(h2))).z;
}
/** The point of the curve where the player pushes. The same as `axes` computes it. */
function curveAt(when: number, W: number): [number, number] {
  const { x, y, w, h, from, to } = GRAPH, x0 = x - w / 2 + 0.4, x1 = x + w / 2 - 0.35, y0 = y - h / 2 + 0.75, y1 = y + h / 2 - 0.72;
  return [x0 + ((when - from[0]) / (to[0] - from[0])) * (x1 - x0), y0 + ((bodyAt(when, W) - from[1]) / (to[1] - from[1])) * (y1 - y0)];
}
