import { crate, cross, DEG, defineLesson, ease, mix, num, robot, swing, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

/** A wedge under a plank: its tip is at x, y. */
function pivot(p: Pen, x: number, y: number, h: number): void {
  p.shape([[x - h * 0.55, y - h], [x + h * 0.55, y - h], [x, y]], { fill: 'steel', round: 0.12 });
}
const LONG = 1.5, U = 6.6; // m, the plank of the game, and units for one metre
const LOAD = 90, HAND = 60; // N, a load that is not in the game, and the player's hand

export default defineLesson({
  symbols: {
    F: { name: 'pull', color: 'force', unit: 'N' },
    b: { name: 'your side', color: 'signal', unit: 'm', digits: 2 },
    W: { name: 'load', color: 'force', unit: 'N' },
    a: { name: 'load side', color: 'signal', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'With a lever, a weak motor can lift a heavy load. This small robot lifts one three times its weight, once that one sits {a:close} to the middle.',
      alt: 'Two robots on a seesaw. Far out, the big one sits on the ground. When it slides towards the middle, the small robot sinks and lifts it.',
      seconds: 8, still: 6.6,
      draw(p, t) {
        const d = track(t, [[1.6, 3.7], [4.6, 1]]), side = 1 - 2 * ease(-d, -1.75, -1.05), floor = -4, h = 1.5, turn = 15 * DEG * side; // they balance at 4.2 / 3 = 1.4
        p.floor(floor);
        pivot(p, 0, floor + h, h);
        p.at(0, floor + h + 0.1, { turn }, () => {
          p.box(0, 0, 11, 0.3, { fill: 'wood', round: 0.12 });
          robot(p, -d, 0.15, { size: 4.6, mood: side > 0 ? 'calm' : 'worried', look: 0.8 });
          robot(p, 4.2, 0.15, { size: 2.6, mood: side > 0 ? 'worried' : 'happy', look: -0.8 });
          p.label('30 kg', -d, 5.2, 'signal', 'up');
          p.label('10 kg', 4.2, 3.1, 'signal', 'up');
        });
        tick(p, 3.6, 3.2, t - 5.2, 0.6);
      },
    },
    {
      say: 'The help has a price. A quarter of the {F:force} is enough here, but your hand has to go four times as {b:far} as the load.',
      alt: 'A lever with its pivot close to the load. The hand pushes with 10 newtons and moves 40 centimetres, the load of 40 newtons rises 10 centimetres.',
      seconds: 6, still: 3,
      draw(p, t) {
        const k = swing(t, 6), floor = -4, h = 2.35, px = -2.95, y = floor + h, a = 1.9, b = 7.6, up = 14 * DEG, turn = mix(up, -up, k), end = (r: number, s: number): P => [px + r * Math.cos(s), y + r * Math.sin(s)];
        p.floor(floor);
        pivot(p, px, y, h);
        p.bar(end(-a - 0.5, turn), end(b + 0.3, turn), 0.34, { fill: 'wood' });
        const load = end(-a, turn), hand = end(b, turn);
        crate(p, load[0], load[1] + 0.92, 1.5, '40 N', turn);
        p.disc(...hand, 0.36, { fill: 'graphite' });
        p.arc(px, y, b + 0.75, up, turn, 'signal', { width: 0.14 });
        p.arc(px, y, a + 0.85, 180 * DEG + up, 180 * DEG + turn, 'signal', { width: 0.14 });
        p.arrow(hand[0], hand[1] + 1.35, 0, -0.9, 'force', { width: 0.34 });
        p.label('10 N', hand[0] - 0.2, hand[1] + 1.1, 'force', 'left');
        p.label(`hand: ${num(40 * k)} cm`, hand[0] - 0.4, hand[1] + 1.5, 'signal', 'up');
        p.label(`load: ${num(10 * k)} cm`, load[0] + 0.4, load[1] + 1.8, 'signal', 'up');
      },
    },
    {
      say: 'You can pull with {F:60 N}. A pivot close to the load makes it light, but then it hardly rises. Get it over the {goal:green line}.',
      alt: 'A plank with a load of 90 newtons on a yellow pivot. Pivot far from the load: too heavy. Very close: the load stays below the green line.',
      seconds: 5, still: 3.4,
      drag: { a: { label: 'Pivot to load', min: 0.2, max: 1.1, value: 0.95, step: 0.01, unit: 'm', digits: 2, at: ({ a }) => [-LONG * U / 2 + a * U, -3.1] } },
      numbers: ({ a }) => ({ b: LONG - a, W: LOAD, F: (LOAD * a) / (LONG - a) }),
      draw(p, t, { a, b, F }) {
        const floor = -4, h = 2.2, level = floor + h, left = -LONG * U / 2, px = left + a * U, light = F <= HAND, move = ease(t, 0.7, 2.6) - ease(t, 4.4, 4.9);
        const turn = -(light ? Math.asin(Math.min(1, (h - 0.2) / (b * U))) : 0.012 * Math.sin(t * 40)) * move, goal = level + 0.9 + 0.17;
        const on = (r: number): P => [px + r * Math.cos(turn), level + r * Math.sin(turn)], load = on(-a * U), hand = on(b * U), high = load[1] + 0.17 >= goal - 0.02, done = t > 2.4 && t < 4.5;
        p.floor(floor);
        p.box(left, floor + (h - 0.2) / 2, 1.1, h - 0.2, { fill: 'stone', round: 0.08 });
        p.line([[left - 0.9, goal], [left + 2.2, goal]], 'goal', { width: 0.14 });
        pivot(p, px, level - 0.1, h - 0.1);
        p.bar(load, hand, 0.34, { fill: 'wood' });
        crate(p, load[0], load[1] + 0.82, 1.3, '90 N', turn);
        p.disc(...hand, 0.34, { fill: 'graphite' });
        p.arrow(hand[0], hand[1] + 0.4 + 1.8 * move, 0, -1.8 * move, 'force', { width: 0.36 });
        p.label(`needs ${num(F)} N`, hand[0], hand[1] + 2.3, 'force', 'up');
        if (done) p.label(!light ? 'Too heavy' : high ? 'Light and high enough' : 'Light, but too low', 0, 3.9, light && high ? 'goal' : 'danger', 'up');
        if (done && light && high) tick(p, 0, 3.1, t - 2.4, 0.5);
        else if (done) cross(p, 0, 3.1, t - 2.4, 0.5);
      },
    },
    {
      say: 'Multiply {F:crates} by {b:steps}. Four crates at step 1 balance two crates at step 2, or a single one at step 4.',
      alt: 'A balanced plank. Left, four crates one step from the pivot. Right, first two crates at step two, then one crate at step four.',
      seconds: 8, still: 6.6,
      formula: 'F * b = W * a',
      twice: 'Twice as {b:far} out: half the {F:pull} lifts the same load.',
      numbers: (_, t) => (t < 4 ? { F: 20, b: 0.2, W: 40, a: 0.1 } : { F: 10, b: 0.4, W: 40, a: 0.1 }),
      draw(p, t, { F, b, a }) {
        const step = 1.55, px = -1.6, floor = -4, h = 1.9, y = floor + h, size = 1.2, move = ease(t, 3.75, 4.25), turn = 1.6 * DEG * Math.sin((t - 3.6) * 7) * Math.exp(-Math.max(0, t - 4) * 1.5) * ease(t, 3.6, 3.9);
        p.floor(floor);
        pivot(p, px, y - 0.15, h - 0.15);
        p.at(px, y, { turn }, () => {
          p.box(2.25, 0, 9.3, 0.34, { fill: 'wood', round: 0.1 });
          for (let i = -1; i <= 4; i++) if (i !== 0) p.text(String(Math.abs(i)), i * step, -0.6, { size: 0.5 });
          for (let i = 0; i < 4; i++) crate(p, -step, 0.17 + size * (i + 0.5), size - 0.05, '10 N');
          crate(p, step * mix(2, 4, move), 0.17 + size / 2, size - 0.05, '10 N');
          p.fade(1 - ease(t, 3.4, 3.8), () => crate(p, step * 2, 0.17 + size * 1.5 + 1.5 * ease(t, 3.4, 3.8), size - 0.05, '10 N'));
        });
        p.label(`${num(F)} N`, px + step * mix(2, 4, move), y + (t < 3.8 ? 2.7 : 1.5), 'force', 'up');
        p.label('40 N', px - step, y + 5.1, 'force', 'up');
        p.measure([px, y - 1.1], [px + step * mix(2, 4, move), y - 1.1], `${num(b, 1)} m`, 'signal', { side: 'down' });
        p.measure([px - step, y - 1.1], [px, y - 1.1], `${num(a, 1)} m`, 'signal', { side: 'down' });
      },
    },
    {
      say: 'A robot\'s elbow is a lever too: the hand goes far and fast, so the motor near the joint must pull hard. In the game, watch force and height.',
      alt: 'A robot arm bends at the elbow. A motor pulls 5 centimetres from the elbow with 140 newtons. The hand, 35 centimetres out, lifts 20 newtons and moves much further.',
      seconds: 6, still: 0.1,
      draw(p, t) {
        const turn = 38 * DEG * swing(t, 6) - 4 * DEG, elbow: P = [-3.6, -1.6], on = (r: number): P => [elbow[0] + r * Math.cos(turn), elbow[1] + r * Math.sin(turn)], pull = on(1.15), hand = on(8.05);
        p.floor(-4.2);
        p.bar([elbow[0], 4.3], elbow, 0.95, { fill: 'shell' });
        p.bar([pull[0] - 0.1, 3.6], [pull[0], 1.5], 0.62, { fill: 'graphite' });
        p.bar([pull[0], 1.6], pull, 0.22, { fill: 'steel' });
        p.bar(elbow, hand, 0.62, { fill: 'sky' });
        p.disc(...elbow, 0.62, { fill: 'graphite' });
        p.disc(...pull, 0.2, { fill: 'steel' });
        crate(p, hand[0] - 0.3, hand[1] + 1.02, 1.4, '20 N', turn);
        p.arrow(pull[0] + 0.75, pull[1] + 0.5, 0, 2.6, 'force', { width: 0.4 });
        p.label('motor 140 N', pull[0] + 1.1, pull[1] + 2.2, 'force', 'right');
        p.measure(elbow, pull, '', 'signal', { off: -0.85 });
        p.label('5 cm', pull[0] + 0.3, pull[1] - 0.8, 'signal', 'right');
        p.measure(elbow, hand, '35 cm', 'signal', { off: -1.5, side: 'down' });
      },
    },
  ],
  live: { formula: 'F * b = W * a', say: ({ ratio }) => `You can pull {F:60 N}. 1 cm down lifts the ball ${num(ratio, 1)} cm.` },
  won: ({ last_a, last_b, last_W }) => `For the last ball the pivot was {a:${num(last_a, 2)} m} from it and {b:${num(last_b, 2)} m} from your hand. So {W:${num(last_W)} N} took only {F:${num((last_W * last_a) / last_b)} N}, but your hand went ${num(last_b / last_a, 1)} times as far.`,
});
