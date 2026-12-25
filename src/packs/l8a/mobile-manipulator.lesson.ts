import { cross, defineLesson, face, limb, num, tick, track, wheel } from '@lesson';
import type { Mood, P, Pen } from '@lesson';

// The wall of the game seen from the front, in metres; 7.4 units to a metre.
const U = 7.4, FLOOR = -4.15, SHOULDER = 0.39, REACH = 0.52, LOW = 0.52, HIGH = 0.85, END = 0.65;
const at = (x: number, z: number): P => [x * U, FLOOR + z * U];
/** Half of the stripe at height `z` that the circle covers. */
const span = (z: number) => Math.sqrt(REACH ** 2 - (z - SHOULDER) ** 2);

/** The wall with its stripe at height `z`, and what is painted of it. */
function wall(p: Pen, z: number, done: readonly (readonly [from: number, to: number])[]): void {
  p.floor(FLOOR);
  p.box(0, FLOOR + 0.52 * U, 1.56 * U, 1.02 * U, { fill: 'shell', round: 0.12 });
  p.box(...at(0, z), 2 * END * U, 0.72, { fill: '#cfe9d8', round: 0.05, thick: 0 });
  for (const [from, to] of done) if (to - from > 0.005) p.box(...at((from + to) / 2, z), (to - from) * U, 0.72, { fill: 'goal', round: 0.05, thick: 0 });
}
/** The arm on its cart, or bolted to the floor. Its hand goes towards `hand`, as far as the links are long. */
function machine(p: Pen, x: number, [hx, hz]: P, { wheels = true, mood = 'calm' as Mood, circle = 1 } = {}): void {
  const dx = hx - x, dz = hz - SHOULDER, d = Math.hypot(dx, dz), k = Math.min(1, REACH / d), hand = at(x + dx * k, SHOULDER + dz * k), shoulder = at(x, SHOULDER);
  p.bleed(() => p.arc(...shoulder, REACH * U, 0, 2 * Math.PI, 'signal', { width: 0.1, alpha: 0.75 * circle }));
  const [cx, low] = at(x, 0);
  if (wheels) {
    p.box(cx, low + 0.95, 2.9, 0.95, { fill: 'sky', round: 0.2 });
    for (const side of [-1, 1]) wheel(p, cx + side * 0.95, low + 0.42, 0.42, -cx / 0.42);
  } else p.box(cx, low + 0.6, 2.3, 1.2, { fill: 'graphite', round: 0.12 });
  p.box(cx, low + 1.95, 0.8, 1.6, { fill: 'mint', round: 0.15 });
  face(p, cx, low + 1.95, 0.72, mood);
  limb(p, shoulder, hand, { link: (REACH / 2) * U, width: 0.5, bend: dx < 0 ? 1 : -1 });
  p.disc(...shoulder, 0.34, { fill: 'graphite' });
  p.box(hand[0], hand[1], 0.34, 0.86, { fill: 'goal', round: 0.12 });
}

const SPOT = 0.4; // the hand in the drag step

export default defineLesson({
  symbols: {
    h: { name: 'hand', color: 'goal', unit: 'cm', times: 100 }, c: { name: 'cart', color: 'player', unit: 'cm', times: 100 },
    a: { name: 'arm', color: 'signal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'This wall is longer than the arm. A robot bolted to the floor can paint only what lies inside its {a:circle}.',
      alt: 'An arm bolted to the floor in front of a long wall paints the middle of a stripe. At the edge of its circle it is stretched out and cannot go on.',
      seconds: 10, still: 7,
      draw(p, t) {
        const s = span(LOW), x = track(t, [[0, 0], [0.8, 0], [3, s], [6, -s], [6.6, -s + 0.04], [7.1, -s], [7.6, -s + 0.04], [8.1, -s], [10, 0]]), right = track(t, [[0.8, 0], [3, s]]), left = track(t, [[3, 0], [4.5, 0], [6, -s]]);
        wall(p, LOW, [[left, right]]);
        machine(p, 0, [x, LOW], { wheels: false, mood: t > 6 && t < 9 ? 'worried' : 'calm' });
        cross(p, -4.6, 2.3, t - 6.2, 0.6);
      },
    },
    {
      say: 'Put it on wheels, and the {a:circle} comes along. The robot paints, drives and paints again, so a small arm does a wall of any length.',
      alt: 'The same arm on a cart paints the left part of the stripe, drives to the right and paints the rest.',
      seconds: 11, still: 9,
      draw(p, t) {
        const cart = track(t, [[0, -0.3], [4, -0.3], [6, 0.3]]), hand = track(t, [[0, -END], [0.6, -END], [3.6, 0], [6.4, 0], [9, END]]);
        wall(p, LOW, [[-END, hand]]);
        machine(p, cart, [hand, LOW], { mood: t > 9 ? 'happy' : 'calm' });
        if (t > 4 && t < 6) p.arrow(cart * U - 1, 2.9, 2, 0, 'player', { width: 0.3 });
        tick(p, 0, 2.6, t - 9.2, 0.6);
      },
    },
    {
      say: 'Drag the {c:cart}. The {h:hand} stays on its spot, because the {a:arm} makes up for what the wheels do, as long as it can reach.',
      alt: 'A yellow knob on the cart. The cart drives and the joints change, while the hand stays on a green spot, until the arm is fully stretched.',
      drag: { c: { label: 'Cart', min: -0.45, max: 0.55, value: -0.3, step: 0.05, at: ({ c }) => [c * U, FLOOR + 0.95] } },
      numbers: ({ c }) => ({ c, h: SPOT, a: SPOT - c }),
      formula: 'h = c + a', twice: 'Twice as far to go: the {a:arm} stays as long as it is, so the {c:cart} drives the rest.',
      seconds: 12, still: 1,
      draw(p, t, { c, h, a }) {
        const far = Math.abs(a) > span(LOW), [x, y] = at(h, LOW);
        wall(p, LOW, []);
        if (far) p.line([at(c + a * (REACH / Math.hypot(a, LOW - SHOULDER)), LOW), [x, y]], 'danger', { width: 0.14, dash: true });
        p.disc(x, y, 0.36, { fill: 'goal', thick: 0 });
        p.spot(x, y, 0.75, (t * 0.75) % 1, 'goal');
        machine(p, c, [h, LOW], { mood: far ? 'worried' : 'calm' });
        // Cart and arm, one after the other, reach as far as the hand is from the middle of the wall.
        p.measure([0, 2.7], [h * U, 2.7], `${num(100 * h)} cm`, 'goal', { side: 'up' });
        p.measure([0, 1.9], [c * U, 1.9], `${num(100 * c)} cm`, 'player', { side: 'down' });
        p.measure([c * U, 1.3], [h * U, 1.3], far ? 'too far' : `${num(100 * a)} cm`, far ? 'danger' : 'signal', { side: 'down' });
      },
    },
    {
      say: 'Warehouse and home robots work like this. In the game there is a high stripe too. How much of it does the {a:circle} cover?',
      alt: 'The circle covers a long piece of the low stripe. Then the stripe moves up, where the same circle covers only a short piece.',
      seconds: 12, still: 7.5,
      draw(p, t) {
        const z = track(t, [[0, LOW], [2.5, LOW], [5, HIGH], [10.8, HIGH], [12, LOW]]), s = span(z), x = 0.25 * Math.sin((t / 12) * 2 * Math.PI);
        wall(p, z, [[Math.max(-END, x - s), Math.min(END, x + s)]]);
        machine(p, x, [x + s * Math.sin(t * 1.6), z]);
      },
    },
  ],
  live: { formula: 'h = c + a', say: ({ span: s }) => (s > 0 ? `At this height the {a:arm} spans ${num(100 * s)} cm each way.` : 'Up here the {a:arm} reaches nothing.') },
  won: ({ drove, most }) => `The {c:cart} drove ${num(drove, 1)} m, and the {a:arm} never had to reach further than ${num(100 * most)} cm to a side. Wheels for the long distance, joints for the last bit: 1.3 m of wall, twice.`,
});
