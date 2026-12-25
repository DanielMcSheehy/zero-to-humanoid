import { DEG, TAU, defineLesson, during, ease, head, motor, num, robot, rope, sweat } from '@lesson';
import type { P, Pen } from '@lesson';

const WEIGHT = 240, HAND = 60; // N: the big robot with its basket, and the most that the small robot can pull, as in the game
const STEP = 0.95, GRIP = 2.9, TOP = 3.7, REST = -0.6; // x from strand to strand and of the hand's rope; heights of the wheels
const strand = (i: number) => GRIP - i * STEP; // 0 is the hand's strand, 1 to 6 carry the basket

interface Tackle { n: number; lift?: number; hand: number; mood: 'happy' | 'calm' | 'worried'; pull?: number; name?: string }
/** One rope with `n` strands on the basket. The hand's end hangs at the height `hand`. */
function tackle(p: Pen, { n, lift = 0, hand, mood, pull = 0, name = `${WEIGHT} N` }: Tackle): void {
  const low = REST + lift, middle = (strand(1) + strand(n)) / 2;
  p.bar([strand(6) - 0.6, TOP + 0.75], [GRIP + 0.6, TOP + 0.75], 0.34, { fill: 'graphite' });
  for (let i = 1; i <= n; i++) p.bar([strand(i - 0.5), i % 2 ? TOP : low], [strand(i - 0.5), i % 2 ? TOP + 0.75 : low - 0.55], 0.14, { fill: 'iron' });
  const path: P[] = [[GRIP, hand]];
  for (let i = 1; i <= n; i++) {
    const over = i % 2 === 1, y = over ? TOP : low, r = (STEP / 2) * (over ? 1 : -1);
    p.disc(strand(i - 0.5), y, STEP / 2 - 0.05, { fill: 'brass' });
    p.disc(strand(i - 0.5), y, 0.1, { fill: 'graphite', thick: 0.02 });
    for (let k = 0; k <= 8; k++) path.push([strand(i - 0.5) + Math.abs(r) * Math.cos((k / 8) * Math.PI), y + r * Math.sin((k / 8) * Math.PI)]);
  }
  path.push([strand(n), n % 2 ? low - 0.5 : TOP + 0.6]);
  rope(p, path, 0.12);
  // The basket: a bar for the wheels, two ropes and a floor. The big robot sits below the middle of the strands.
  for (const x of [middle - 1.5, middle + 1.5]) p.line([[x, low - 0.6], [x, low - 3.2]], 'sky', { width: 0.16 });
  p.bar([strand(6) - 0.2, low - 0.6], [strand(1) + 0.3, low - 0.6], 0.24, { fill: 'sky' });
  head(p, middle, low - 2.15, 1.75, mood);
  p.box(middle, low - 3.3, 3.4, 0.34, { fill: 'wood' });
  p.text(name, middle, low - 3.3, { size: 0.36 });
  if (pull > 0.02) for (let i = 1; i <= n; i++) p.arrow(strand(i), low + 0.75, 0, pull * 1.5, 'force', { width: 0.26 });
}

export default defineLesson({
  symbols: {
    F: { name: 'your pull', color: 'force', unit: 'N' },
    W: { name: 'weight', color: 'force', unit: 'N' },
    n: { name: 'strands' },
    s: { name: 'rope', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    h: { name: 'height', color: 'signal', unit: 'cm', times: 100, digits: 1 },
  },
  steps: [
    {
      say: 'A small robot that pulls with {F:60 N} cannot lift a big one that weighs {W:240 N}. Four small ones can, because each takes a quarter.',
      alt: 'One small robot pulls on a basket with a big robot, and nothing moves. Three friends join in, each on a rope of their own, and the basket goes up.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const lift = 0.9 * (ease(t, 4.6, 6) - ease(t, 7.4, 8)), xs = [-1.2, 1.2, -3.6, 3.6], low = -1.15 + lift, pulls = xs.map((_, i) => (i === 0 ? ease(t, 0.3, 0.6) : ease(t, 2.5 + 0.55 * i, 2.8 + 0.55 * i)));
        p.floor(-4.4);
        p.box(0, 2.55, 10.6, 0.35, { fill: 'graphite' });
        xs.forEach((x, i) => {
          const pull = pulls[i], alone = i === 0 && t < 3;
          // A rope that nobody pulls hangs in a bow.
          const line: P[] = Array.from({ length: 13 }, (_, k) => [x + 0.35 * (1 - pull) * Math.sin((k / 12) * TAU), 2.5 + (low - 2.5) * (k / 12)]);
          rope(p, line, 0.11);
          head(p, x, 3.35, 1.05, alone && pull > 0.5 ? 'worried' : lift > 0.1 ? 'happy' : 'calm');
          if (alone && pull > 0.5) sweat(p, x, 4.05, t);
          p.arrow(x, 0.55, 0, 1.45 * pull, 'force', { width: 0.28 });
          if (pull > 0.5) p.label('60 N', x, 1.2, 'force', x < 0 ? 'left' : 'right');
        });
        p.bar([-3.9, low], [3.9, low], 0.26, { fill: 'sky' });
        for (const x of [-1.8, 1.8]) p.line([[x, low], [x, low - 2.9]], 'sky', { width: 0.16 });
        head(p, 0, low - 1.7, 2.1, lift > 0.1 ? 'happy' : 'calm');
        p.box(0, low - 3, 4, 0.34, { fill: 'wood' });
        p.text('240 N', 0, low - 3, { size: 0.36 });
      },
    },
    {
      say: 'One long rope can stand in for the other three. It pulls equally hard all along, so each strand gives the basket the same {F:60 N}.',
      alt: 'One rope runs over and under wheels, with four strands on the basket. A small robot pulls its end. Four equal arrows appear, one on each strand.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const lift = 0.62 * (ease(t, 3.2, 6) - ease(t, 7.2, 8)), hand = 1.9 - 4 * lift, pull = ease(t, 0.4, 0.8);
        p.floor(-4.4);
        tackle(p, { n: 4, lift, hand, mood: lift > 0.05 ? 'happy' : 'calm' });
        for (let i = 1; i <= 4; i++) p.arrow(strand(i), REST + lift + 0.75, 0, 1.5 * ease(t, 0.7 + 0.45 * i, 1 + 0.45 * i), 'force', { width: 0.26 });
        robot(p, 4.5, -4.4, { size: 4.3, mood: 'happy', look: -0.8, left: [GRIP, hand] });
        p.arrow(GRIP - 0.35, hand - 0.1, 0, -1.5 * pull, 'force', { width: 0.26 });
        if (pull > 0.5) p.label('60 N', GRIP + 0.2, 2.7, 'force', 'right');
        if (t > 2.9) p.label('4 × 60 N = 240 N', strand(4) - 0.2, REST + lift + 1.5, 'force', 'left');
      },
    },
    {
      say: 'Choose how many {n:strands} carry the basket. They share the {W:weight}, and your hand pulls just one share.',
      alt: 'A yellow knob on the upper beam adds strands to the basket. With one, two or three the small robot cannot lift it. From four on, it goes up.',
      seconds: 5,
      still: 3,
      drag: { n: { label: 'Strands on the basket', min: 1, max: 6, value: 1, step: 1, at: ({ n }) => [strand(n), 4.45] } },
      numbers: ({ n }) => ({ W: WEIGHT, F: WEIGHT / n }),
      formula: 'F = W / n',
      twice: 'Twice the {n:strands}: half the {F:pull}.',
      draw(p, t, { n, F }) {
        const can = F <= HAND, lift = can ? 0.5 * (ease(t, 0.6, 2.2) - ease(t, 4.2, 5)) : 0, hand = 1.9 - n * lift, pull = (can ? F / HAND : 1) * during(t, 0.2, 4.9, 0.3);
        p.floor(-4.4);
        tackle(p, { n, lift, hand, mood: can ? 'happy' : 'calm', pull });
        robot(p, 4.5, -4.4, { size: 4.3, mood: can ? 'happy' : 'worried', look: -0.8, left: [GRIP, hand] });
        if (!can) sweat(p, 4.5, 0.1, t);
        p.arrow(GRIP + 0.4, hand - 0.1, 0, -1.5 * pull, 'force', { width: 0.26 });
        p.label(can ? `${num(F)} N is enough` : `needs ${num(F)} N, has ${HAND}`, 3.4, 2.7, can ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'The price is {s:rope}. To lift the basket by 10 cm, every single strand must get 10 cm shorter.',
      alt: 'The basket rises by ten centimetres. The hand pulls down four pieces of rope, each as long as the rise of the basket.',
      seconds: 8,
      still: 5.6,
      formula: 's = n * h',
      numbers: (_, t) => {
        const h = 0.1 * (ease(t, 0.8, 5) - ease(t, 7.3, 8));
        return { h, n: 4, s: 4 * h };
      },
      draw(p, _, { h, s }) {
        const unit = 13, lift = h * unit, start = 2.4, hand = start - s * unit;
        p.floor(-4.4);
        tackle(p, { n: 4, lift: lift - 0.35, hand, mood: 'happy' });
        for (let i = 0; i < 4; i++) {
          const from = start - i * lift;
          if (lift > 0.1) p.line([[GRIP, from - 0.04], [GRIP, from - lift + 0.04]], i % 2 ? 'stone' : 'signal', { width: 0.3 });
        }
        for (let i = 1; i <= 4; i++) if (lift > 0.1) p.line([[strand(i), REST - 0.35 + 0.1], [strand(i), REST - 0.35 + lift]], i % 2 ? 'signal' : 'stone', { width: 0.24, alpha: 0.4 });
        p.bar([GRIP - 0.4, hand], [GRIP + 0.4, hand], 0.3, { fill: 'brass' });
        if (lift < 0.15) return;
        p.measure([GRIP + 0.75, start], [GRIP + 0.75, hand], `${num(100 * s, 1)} cm`, 'signal', { side: 'right' });
        const foot = REST - 0.35 - 3.47;
        p.measure([strand(4) - 0.9, foot], [strand(4) - 0.9, foot + lift], `${num(100 * h, 1)} cm`, 'signal', { side: 'left' });
      },
    },
    {
      say: 'A crane lifts tons with a small motor and a lot of rope. In the game, look at both: how heavy the load is and how high it must go.',
      alt: 'A crane lifts a heavy crate on four strands. Its small winch spins fast and the rope runs quickly, while the crate rises slowly.',
      seconds: 7,
      still: 3.5,
      draw(p, t) {
        const up = 0.42 * t, x = 2.1, hook = -1.7 + up, drum = 0.55, turn = (4 * up) / drum, gap = 0.34;
        p.floor(-4.4);
        p.box(-3.9, -0.6, 0.9, 7.6, { fill: 'sky' });
        for (let i = 0; i < 7; i++) p.line([[-4.25, -4 + i], [-3.55, -3 + i], [-4.25, -3 + i]], 'white', { width: 0.07 });
        p.box(0.2, 3.45, 10.4, 0.55, { fill: 'sky' });
        p.box(-3.9, 4.1, 0.5, 0.8, { fill: 'sky' });
        p.box(-3.9, -4.2, 2.6, 0.5, { fill: 'graphite' });
        p.box(x, 3.05, 1.9, 0.5, { fill: 'graphite' });
        const path: P[] = [[-2.3, 1.75], [-2.3, 2.95], [x + 1.5 * gap, 2.95]];
        for (let i = 0; i < 4; i++) {
          const sx = x + (1.5 - i) * gap;
          path.push(i % 2 ? [sx, hook] : [sx, 2.95], i % 2 ? [sx, 2.95] : [sx, hook]);
        }
        rope(p, path, 0.09);
        // White marks run along with the rope: four times as fast as the load.
        for (let i = 0; i < 4; i++) p.disc(-2.1 + (((i - 4 * up) % 4) + 4) % 4, 2.95, 0.1, { fill: 'white', thick: 0 });
        p.box(x, hook, 1.6, 0.6, { fill: 'brass' });
        p.line([[x, hook - 0.3], [x, hook - 0.8]], 'graphite', { width: 0.2 });
        p.box(x, hook - 1.7, 3.4, 1.8, { fill: 'stone' });
        motor(p, -2.3, 1.2, drum, turn);
        p.label('winch: fast', -2.3, 0.6, 'velocity', 'down');
        p.twist(-2.3, 1.2, 0.95, 160 * DEG, 120 * DEG, 'velocity', { width: 0.2 });
        p.arrow(4.5, hook - 2.1, 0, 0.8, 'velocity', { width: 0.24 });
        p.label('load: slow', 4.6, hook - 2.1, 'velocity', 'down');
      },
    },
  ],
  live: { formula: 's = n * h', say: ({ W, left }) => (left > 0 ? `Load: {W:${num(W)} N}. Your hand: {F:60 N} at most.` : 'All robots are up.') },
  won: ({ W, shared }) => `The last robot: ${shared} strands shared {W:${num(W)} N}, so your hand pulled only {F:${num(W / shared)} N}. The price: ${shared} cm of rope for each cm of height.`,
});
