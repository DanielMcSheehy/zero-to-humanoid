import { DEG, TAU, axes, clamp, cross, defineLesson, during, ease, face, head, limb, mix, num, onAxes, spring, tick } from '@lesson';
import type { P, Pen } from '@lesson';

// The massage arm of the game: shoulder to hand, the first force the bear wants, and how far its back moves with a breath.
const L = 0.42, WANT = 30, BREATH = 0.018, SECONDS = 3.2, BAND = 9;

const at = (x: number, y: number, r: number, a: number): [number, number] => [x + r * Math.cos(a), y + r * Math.sin(a)];
/** A flat spiral spring: its inner end turns with the motor, its outer end with the arm. */
function spiral(p: Pen, x: number, y: number, inner: number, outer: number, motor: number, arm: number, width: number): void {
  const points: P[] = [];
  for (let i = 0; i <= 120; i++) {
    const s = i / 120;
    points.push(at(x, y, mix(inner, outer, s), motor + s * (2 * TAU + arm - motor)));
  }
  p.line(points, '#7c869b', { width });
}
const oval = (x: number, y: number, rx: number, ry: number): P[] => Array.from({ length: 32 }, (_, i) => [x + rx * Math.cos((i / 32) * TAU), y + ry * Math.sin((i / 32) * TAU)]);

/** The knock of a landing at time `s` after the touch, in weights of the robot: once hard, once with a spring. */
const HARD = 7.5, hard = (s: number) => (s < 0 ? 0 : 1 + (HARD - 1) * Math.exp(-(((s - 0.1) / 0.06) ** 2)) - Math.exp(-s / 0.03));
const soft = (s: number) => (s < 0 ? 0 : 1 - Math.exp(-1.7 * s) * (Math.cos(4.2 * s) - 1.15 * Math.sin(4.2 * s)));

export default defineLesson({
  symbols: {
    F: { name: 'push', color: 'force', unit: 'N' },
    k: { name: 'stiffness', unit: 'N·m/rad' },
    a: { name: 'twist', color: 'signal', unit: 'rad', digits: 2 },
    L: { name: 'arm length', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'A robot that jumps down can break its own gears. The stiff leg takes one sharp {F:knock}. The leg with a spring spreads the landing out.',
      alt: 'Two one-legged robots fall next to each other. The stiff one stops dead, its force graph shoots up and a red cross appears. The other one sinks into a spring, and its graph is a low hill.',
      seconds: 7,
      still: 2.35,
      draw(p, t) {
        const ground = -1, land = 1.6, s = t - land, fall = 1.8 * (1 - clamp(t / land) ** 2);
        p.floor(ground);
        for (const [x, springy] of [[-3, false], [3, true]] as const) {
          const force = springy ? soft(s) : hard(s), sink = springy ? 0.42 * force : 0, foot = ground + 0.16 + fall, body = foot + 2.55 - sink;
          p.box(x, foot, 1.2, 0.32, { fill: 'graphite', round: 0.1 });
          p.bar([x, foot + 0.1], [x, springy ? foot + 0.95 : body - 0.4], 0.36, { fill: 'sky' });
          if (springy) {
            p.box(x, foot + 0.98, 0.95, 0.16, { fill: 'steel' });
            spring(p, [x, foot + 1.02], [x, body - 0.62], { turns: 5, width: 0.75 });
          }
          p.box(x, body - 0.35, 1.5, 0.6, { fill: 'graphite', round: 0.15 });
          p.box(x, body + 0.6, 1.9, 1.35, { fill: 'shell', round: 0.35 });
          face(p, x, body + 0.65, 1.4, s < 0 ? 'calm' : springy ? 'happy' : 'dizzy');
          if (s > 0) p.arrow(x + 1.35, body - 1.5, 0, 0.32 * force, 'force', { width: 0.3 });
          const graph = axes(p, { x, y: -3.2, w: 5.6, h: 3, from: [0, 0], to: [5.4, 8.5], names: ['time', 'force on the gears'] });
          graph.curve((q) => (springy ? soft(q - land) : hard(q - land)), 'force', { until: Math.max(0.03, Math.min(5.4, t)), width: 0.13, points: 150 });
        }
        p.label('stiff', -4.9, 0.2, 'danger', 'up');
        p.label('spring', 1.2, 0.2, 'goal', 'up');
        cross(p, -4.6, 1.8, s - 0.2, 0.5);
        tick(p, 4.9, 1.8, s - 1.6, 0.5);
      },
    },
    {
      say: 'The spring sits between motor and arm. Push the arm: the motor holds still, and the spring {a:twists}. That twist tells how hard you {F:push}.',
      alt: 'A motor cut open: a spiral spring joins its shaft to an arm. An orange arrow pushes the arm up, the shaft stays level, and the angle between them grows and shrinks together with the arrow.',
      seconds: 7,
      still: 3.5,
      draw(p, t) {
        const x = -2.9, y = -0.6, push = 40 * (ease(t, 0.6, 3) - ease(t, 4.2, 6.4)), twist = (push * L) / 45;
        p.mat();
        p.box(x, y, 5.2, 5.2, { fill: 'graphite', round: 0.9 });
        p.disc(x, y, 2.4, { fill: 'shell', thick: 0 });
        p.line([[x, y], [5.4, y]], 'signal', { width: 0.07, dash: true });
        p.bar(at(x, y, 2, twist), at(x, y, 7.4, twist), 0.7, { fill: 'sky' });
        p.disc(...at(x, y, 7.4, twist), 0.5, { fill: 'mint' });
        spiral(p, x, y, 0.55, 2, 0, twist, 0.17);
        p.disc(x, y, 0.62, { fill: 'brass' });
        p.line([[x, y], [x + 0.5, y]], 'white', { width: 0.14 });
        p.arc(x, y, 5.2, 0, Math.max(0.02, twist), 'signal', { width: 0.14 });
        const hand = at(x, y, 7.4, twist);
        p.arrow(hand[0], hand[1] - 0.6 - push * 0.055, 0, push * 0.055, 'force', { width: 0.4 });
        p.label('motor: still', x, y - 0.6, 'signal', 'down');
        if (push > 2) {
          p.label(`${num(twist / DEG)}° twist`, x + 5.2, y, 'signal', 'down');
          p.label(`${num(push)} N`, hand[0], hand[1] + 0.45, 'force', 'up');
        }
      },
    },
    {
      say: 'Press on a back that breathes. With a softer spring, the motor turns {a:further} for the same {F:push}, but each breath changes it less.',
      alt: 'A robot arm presses on a breathing bear. A graph shows the force with a green band. With a stiff spring the force swings far out of the band, with a soft one it stays inside, and the motor hand is turned further.',
      seconds: 2 * SECONDS,
      still: 0.8,
      drag: { k: { label: 'Spring', min: 20, max: 250, value: 250, step: 5, at: ({ k }) => [-3.6 + ((k - 20) / 230) * 7.2, -4.5] } },
      numbers: ({ k }, t) => {
        const F = WANT + ((k * BREATH) / L ** 2) * Math.sin((t / SECONDS) * TAU);
        return { L, F, a: (F * L) / k };
      },
      formula: 'F = k * a / L',
      twice: 'A spring half as stiff: twice the {a:twist} for the same {F:push}, and half the change at each breath.',
      draw(p, t, { k, F, a }) {
        const x = -3.9, y = 2.9, unit = 12, breath = BREATH * unit * Math.sin((t / SECONDS) * TAU), arm = Math.asin(breath / (L * unit)), hand = at(x, y, L * unit, arm);
        p.mat();
        // The bear lies under the hand; its back goes up and down.
        p.box(1.2, -0.72, 6.6, 0.3, { fill: 'wood' });
        const top = hand[1] - 1.05;
        p.shape(oval(1.1, (top - 0.55) / 2, 2.1, (top + 0.55) / 2), { fill: '#9e7354' });
        p.disc(3.65, 0.15, 0.78, { fill: '#9e7354' });
        for (const side of [-0.5, 0.5]) p.disc(3.65 + side, 0.82, 0.24, { fill: '#805a42' });
        const calm = Math.abs(F - WANT) < BAND || k * BREATH / L ** 2 < BAND;
        face(p, 3.65, 0.2, 0.95, calm ? 'happy' : 'worried');
        // Motor, spring and arm.
        p.box(x, y - 1.4, 1.7, 3.6, { fill: 'shell', round: 0.3 });
        p.disc(x, y, 1.15, { fill: 'graphite' });
        p.bar(at(x, y, 1, arm), hand, 0.42, { fill: 'sky' });
        p.bar(hand, [hand[0], hand[1] - 0.6], 0.34, { fill: 'graphite' });
        p.disc(hand[0], hand[1] - 0.68, 0.38, { fill: 'mint' });
        spiral(p, x, y, 0.3, 1, arm - a, arm, 0.05 + 0.11 * Math.sqrt(k / 250));
        p.disc(x, y, 0.32, { fill: 'brass' });
        p.line([[x, y], at(x, y, 1.45, arm - a)], 'player', { width: 0.2 });
        p.arc(x, y, 1.75, arm - a, arm, 'signal', { width: 0.12 });
        p.label(`${num(a / DEG)}° twist`, x + 1.7, y - 0.5, 'signal', 'right');
        p.arrow(hand[0], hand[1] + 0.35 + F * 0.024, 0, -F * 0.024, 'force', { width: 0.36 });
        const space = { x: 0, y: -2.6, w: 11.4, h: 3, from: [0, 0], to: [2 * SECONDS, 62], names: ['time', 'push, N'], marksY: [30, 60] } as const, graph = axes(p, space);
        graph.band(WANT - BAND, WANT + BAND);
        const wave = (q: number) => WANT + ((k * BREATH) / L ** 2) * Math.sin((q / SECONDS) * TAU);
        graph.curve(wave, 'force', { width: 0.08, dash: true });
        graph.curve(wave, 'force', { until: Math.max(0.05, t), width: 0.13 });
        p.disc(...onAxes(space)(t, F), 0.18, { fill: 'force' });
        p.label(`${num(F)} N`, hand[0] + 0.3, hand[1] + 0.9, 'force', 'right');
        p.line([[-3.6, -4.5], [3.6, -4.5]], 'white', { width: 0.12 });
        p.text('soft', -4.7, -4.52, { size: 0.45, color: 'white' });
        p.text('stiff', 4.7, -4.52, { size: 0.45, color: 'white' });
      },
    },
    {
      say: 'Legs with springs land softly, and arms with springs feel how hard they touch you. In the game, watch the {F:push} at every breath.',
      alt: 'A robot hops on two springy legs and lands softly each time. Next to it stands a small robot, and the big one pats its head. The orange arrow of the pat stays small.',
      seconds: 6,
      still: 3.4,
      draw(p, t) {
        const y = -4.2, k = (t / 2) % 1, air = k < 0.55 ? 4 * 0.55 * (k / 0.55) * (1 - k / 0.55) : 0, squash = k > 0.55 ? 0.55 * Math.sin(((k - 0.55) / 0.45) * Math.PI) : 0;
        const x = -2.6, foot = y + 0.2 + 0.75 * air, body = foot + 3 - squash;
        p.floor(y);
        for (const side of [-0.8, 0.8]) {
          p.box(x + side, foot, 1.05, 0.38, { fill: 'graphite', round: 0.12 });
          p.bar([x + side, foot + 0.1], [x + side, foot + 0.9], 0.32, { fill: 'shell' });
          spring(p, [x + side, foot + 0.9], [x + side, body - 0.9], { turns: 5, width: 0.62 });
        }
        p.box(x, body + 0.2, 2.7, 2.3, { fill: 'shell', round: 0.5 });
        p.box(x, body + 0.3, 1.7, 1.1, { fill: 'mint', round: 0.2, thick: 0 });
        head(p, x, body + 2.4, 1.75, 'happy', 0.5);
        limb(p, [x - 1.5, body + 0.9], [x - 2.4, body - 0.7], { link: 1.1, width: 0.5, bend: -1 });
        // The small friend: a soft pat on every landing.
        const small = 3.3, crown = y + 3.05;
        p.box(small, y + 0.9, 1.5, 1.6, { fill: 'sky', round: 0.4 });
        head(p, small, y + 2.35, 1.35, 'happy', -0.5);
        const pat = during(k, 0.5, 1, 0.12), hand: P = [small - 0.55, crown + 0.3 + 0.9 * (1 - pat)];
        limb(p, [x + 1.5, body + 0.9], hand, { link: 2.4, width: 0.5, bend: 1 });
        if (pat > 0.3) p.arrow(hand[0], hand[1] + 1.35, 0, -0.8 * pat, 'force', { width: 0.32 });
        p.label('soft landing', x, y - 0.1, 'goal', 'down');
      },
    },
  ],
  live: { formula: 'F = k * a / L' },
  won: ({ turned, swing, stiff }) => `The motor turned ${num(turned)}° against a soft spring, so a deep breath moved your {F:push} by only ${num(swing)} N. With the stiffest spring it would have jumped by ${num(stiff)} N.`,
});
