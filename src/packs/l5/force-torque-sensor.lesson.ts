import { DEG, TAU, arm, axes, clamp, defineLesson, during, ease, face, mix, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const GRIP = 0.05; // N·m of twist that the bit of the game passes on for each newton of push

/** A thin spoke from the ring at `a` to the hub at `b`. Both ends stay straight, so it bends like an S. */
function spoke(p: Pen, a: P, b: P, bent: number): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1;
  const points = Array.from({ length: 13 }, (_, i): P => {
    const k = i / 12, side = bent * (k * k * (3 - 2 * k) - k);
    return [a[0] + dx * k - (dy / length) * side, a[1] + dy * k + (dx / length) * side];
  });
  p.line(points, 'sky', { width: 0.36 });
  p.line(points, '#7ea6cc', { width: 0.1 });
}

interface Drive { bit: number; screw: number; out?: number; hop?: number; mood?: 'calm' | 'worried' | 'happy' }
/** A screwdriver hand on a screw, cut open from the side. x, y is where the head of the screw sits when it is tight. */
function driver(p: Pen, x: number, y: number, { bit, screw, out = 0, hop = 0, mood = 'calm' }: Drive): void {
  const top = y + out + 0.5, tip = top - 0.28 + hop, wide = (a: number) => 0.24 + 0.76 * Math.abs(Math.cos(a));
  p.box(x, y - 1.3, 3.4, 2.6, { fill: 'wood', round: 0.15 });
  p.bar([x, y + out], [x, y + out - 1.7], 0.42, { fill: 'steel', thick: 0 });
  for (let i = 0; i < 5; i++) p.line([[x - 0.3, y + out - 0.4 - i * 0.32], [x + 0.3, y + out - 0.25 - i * 0.32]], '#7c869b', { width: 0.08 });
  p.box(x, y + out + 0.25, 1.9, 0.5, { fill: 'brass', round: 0.12 });
  p.box(x, top - 0.12, 1.5 * wide(screw), 0.26, { fill: 'graphite', round: 0.02, thick: 0 }); // the slot, turning with the screw
  p.box(x, tip + 0.3, 1.36 * wide(bit), 0.6, { fill: 'steel', round: 0.04, thick: 0.03 });
  p.bar([x, tip + 0.6], [x, tip + 1.7], 0.36, { fill: 'steel' });
  p.box(x, tip + 2, 1.5, 0.42, { fill: 'sky', round: 0.1 }); // the sensor
  p.box(x, tip + 3, 1.9, 1.5, { fill: 'shell', round: 0.25 });
  face(p, x, tip + 3, 1.4, mood);
}

/** A twist around an upright shaft, seen from the side: the front of the bent arrow, wider for more twist. */
const around = (p: Pen, x: number, y: number, much: number) => p.twist(x, y + 2, 2.2, -90 * DEG - much * 0.42, much * 0.84, 'torque', { width: 0.28 });

const CARD = { x: 2.1, y: 0.2, w: 7.4, h: 7 };
/** From push and twist to the picture, exactly as `axes` places them in the card. */
const onCard = (F: number, T: number): P => [mix(CARD.x - CARD.w / 2 + 0.85, CARD.x + CARD.w / 2 - 0.35, F / 60), mix(CARD.y - CARD.h / 2 + 0.75, CARD.y + CARD.h / 2 - 0.72, T / 3)];

export default defineLesson({
  symbols: {
    F: { name: 'push', color: 'force', unit: 'N' },
    c: { name: 'grip', unit: 'm', digits: 2 },
    T_max: { name: 'most twist', color: 'torque', unit: 'N·m', digits: 2 },
  },
  steps: [
    {
      say: 'Without feeling in its wrist, a robot would break screws. Here a hub sits on thin spokes. A {F:push} bends them down, a {T_max:twist} bends them round.',
      alt: 'The sensor from the side and from above. First a push makes the hub sink and the spokes bend down. Then a twist turns the hub and the spokes bend sideways.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const push = during(t, 0.5, 3, 0.7) + ease(t, 5.4, 6.2) * (1 - ease(t, 7.6, 8)), twist = during(t, 3, 5.4, 0.7) + ease(t, 5.4, 6.2) * (1 - ease(t, 7.6, 8));
        const sink = 0.75 * push, a: P = [-3, 0], b: P = [3, 0], turn = -24 * DEG * twist;
        p.mat();
        // From the side
        for (const side of [-1, 1]) {
          spoke(p, [a[0] + side * 2, a[1]], [a[0] + side * 0.6, a[1] - sink], side * sink * 0.8);
          p.box(a[0] + side * 2.25, a[1], 0.7, 1.7, { fill: 'graphite', round: 0.12 });
        }
        p.box(a[0], a[1] - sink, 1.4, 0.9, { fill: 'steel', round: 0.12 });
        p.arrow(a[0], a[1] + 2.9 - sink, 0, -2.2 * push, 'force', { width: 0.36 });
        // From above
        p.arc(...b, 2.15, 0, TAU, 'graphite', { width: 0.6 });
        for (let i = 0; i < 3; i++) {
          const from = (90 + i * 120) * DEG, to = from + turn;
          spoke(p, [b[0] + 1.9 * Math.cos(from), b[1] + 1.9 * Math.sin(from)], [b[0] + 0.6 * Math.cos(to), b[1] + 0.6 * Math.sin(to)], -1.1 * twist);
        }
        p.at(...b, { turn }, () => {
          p.disc(0, 0, 0.8, { fill: 'steel' });
          p.box(0, 0, 1, 0.2, { fill: 'graphite', round: 0.05, thick: 0 });
        });
        p.twist(...b, 1.25, 150 * DEG, -2.4 * twist, 'torque', { width: 0.32 });
        p.text('from the side', a[0], -3, { size: 0.5, color: 'white' });
        p.text('from above', b[0], -3, { size: 0.5, color: 'white' });
        p.label(`${num(30 * push)} N`, a[0], 3, 'force', 'up');
        p.label(`${num(1.5 * twist, 1)} N·m`, b[0], 3, 'torque', 'up');
      },
    },
    {
      say: 'A robot must feel both. With a light {F:push}, the bit climbs out of the slot. Push firmly, and the screw turns.',
      alt: 'A screwdriver on a screw. With a light push the bit hops out of the slot again and again and the screw stays. With a firm push the screw turns in.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const firm = ease(t, 3.6, 4.2), bit = t * 5, light = firm < 0.5, y = -1.6;
        const run = clamp((t - 4.2) / 3.3), out = 0.7 * (1 - run), hop = light ? 0.42 * Math.abs(Math.sin(bit)) : 0;
        p.floor(-4.2);
        p.at(0, -4.2, { scale: 1.2 }, () => p.at(0, 4.2, {}, () => {
          driver(p, 0, y, { bit, screw: light ? 0.4 : bit, out, hop, mood: light ? 'worried' : 'happy' });
          p.arrow(-2.2, y + out + 3.6, 0, -mix(0.75, 2.6, firm), 'force', { width: 0.34 });
          p.label(light ? '10 N' : '35 N', -2.4, y + out + 2.6, 'force', 'left');
          around(p, 0, y + out + 1.2 + hop, mix(0.5, 1.75, firm));
          p.label(light ? 'it slips out' : 'it turns', 1.6, y + out + 0.5, light ? 'danger' : 'goal', 'right');
        }));
      },
    },
    {
      say: 'The {F:push} sets how much {T_max:twist} can pass before the bit slips. This screw takes 1.6 N·m to turn. Find the push that it needs.',
      alt: 'A screwdriver and a graph of twist against push. A straight line rises: every newton of push lets a bit more twist pass. Above 32 newtons the screw turns.',
      seconds: 4,
      drag: { F: { label: 'Push on the screw', min: 5, max: 55, value: 12, step: 1, at: ({ F, T_max }) => onCard(F, T_max) } },
      numbers: ({ F }) => ({ c: GRIP, T_max: GRIP * F }),
      formula: 'c * F = T_max',
      twice: 'Twice the {F:push}: twice the {T_max:twist} can pass. The grip belongs to this bit.',
      draw(p, t, { F, T_max }) {
        const turns = T_max >= 1.6, bit = t * TAU / 2, x = -3.9, y = -2;
        p.floor(-4.6);
        driver(p, x, y, { bit, screw: turns ? bit : 0.4, hop: turns ? 0 : 0.3 * Math.abs(Math.sin(bit)), mood: turns ? 'happy' : 'worried' });
        p.arrow(x - 1.5, y + 4.4, 0, -0.058 * F, 'force', { width: 0.32 });
        around(p, x, y + 1.35, T_max * 0.7);
        const graph = axes(p, { ...CARD, from: [0, 0], to: [60, 3], names: ['push, N', 'twist, N·m'], marksX: [0, 20, 40], marksY: [0, 1, 2, 3] });
        p.area([graph.at(0, 0), graph.at(60, 3), graph.at(60, 0)], 'torque', 0.13);
        p.line([graph.at(0, 1.6), graph.at(60, 1.6)], 'goal', { width: 0.08, dash: true });
        p.line([graph.at(0, 0), graph.at(60, 3)], 'torque', { width: 0.12 });
        p.line([graph.at(F, 0), graph.at(F, T_max)], 'force', { width: 0.1 });
        p.text('slips', ...graph.at(15, 2.4), { size: 0.55, color: 'danger' });
        p.text('holds', ...graph.at(48, 0.7), { size: 0.55, color: 'torque' });
        p.label(turns ? 'the screw turns' : 'the bit slips', x, y - 0.9, turns ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'A screw runs in easily. When its head sits, the {T_max:twist} shoots up. So the wrist feels when it is tight, and when it is too much.',
      alt: 'A screw turns in while a graph shows the twist: low and flat for three turns, then steep when the head touches the wood. The hand stops in the green band.',
      seconds: 8,
      still: 6.5,
      draw(p, t) {
        const turns = track(t, [[0.4, 0], [0.5, 0], [4.6, 3], [5.6, 3.31]]), twist = (n: number) => 0.35 + 4.7 * Math.max(0, n - 3), x = -3.9, y = -2;
        const bit = turns * TAU, done = t > 5.7;
        p.floor(-4.6);
        driver(p, x, y, { bit, screw: bit, out: 0.8 * (1 - clamp(turns / 3)), mood: done ? 'happy' : 'calm' });
        const graph = axes(p, { ...CARD, from: [0, 0], to: [4, 3], names: ['turns', 'twist, N·m'], marksX: [0, 1, 2, 3], marksY: [0, 1, 2, 3] });
        graph.band(1.6, 2);
        if (turns > 0) graph.curve(twist, 'torque', { until: turns, points: 160, width: 0.14 });
        graph.dot(turns, twist(turns), 'torque', 0.2);
        p.label(turns < 3 ? 'running in' : done ? 'tight' : 'the head sits', ...graph.at(Math.min(turns, 2.9), twist(turns)), done ? 'goal' : 'torque', turns < 3 ? 'up' : 'left');
        p.text('breaks', ...graph.at(1, 2.6), { size: 0.55, color: 'danger' });
        tick(p, x + 1.7, y + 1.2, t - 5.7, 0.5);
      },
    },
    {
      say: 'Robots also polish and plug in cables with this sense. In the game, watch {F:push} and {T_max:twist} together.',
      alt: 'A robot arm follows a wavy surface with a polishing pad. The orange arrow, its push, keeps the same length all the way.',
      seconds: 7,
      still: 2,
      draw(p, t) {
        const ground = (x: number) => -2.6 + 0.7 * Math.sin(x * 0.9), x = 0.5 - 2.5 * Math.cos((t / 7) * TAU), y = ground(x), slope = Math.atan(0.63 * Math.cos(x * 0.9));
        const up = (d: number): P => [x - d * Math.sin(slope), y + d * Math.cos(slope)], wrist = up(1.6), base: P = [-4.4, 2.2];
        const dx = wrist[0] - base[0], dy = wrist[1] - base[1], d = Math.hypot(dx, dy), high = Math.sqrt(Math.max(0, 4.3 ** 2 - d * d / 4));
        const elbow: P = [(base[0] + wrist[0]) / 2 - (dy / d) * high * 0.6, Math.min(4.2, (base[1] + wrist[1]) / 2 + (dx / d) * high * 0.6)];
        p.bleed(() => p.shape([[-20, -9], ...Array.from({ length: 81 }, (_, i): P => [-20 + i * 0.5, ground(-20 + i * 0.5)]), [20, -9]], { fill: 'sky' }));
        p.box(base[0], base[1] - 0.4, 1.8, 2, { fill: 'shell', round: 0.3 });
        face(p, base[0], base[1] - 0.6, 1.3, 'happy', 0.6);
        p.at(...up(0), { turn: slope }, () => {
          p.box(0, 0.2, 1.7, 0.36, { fill: 'rose', round: 0.1 });
          p.bar([0, 0.5], [0, 1.4], 0.4, { fill: 'steel' });
          p.box(0, 1.1, 1, 0.36, { fill: 'graphite', round: 0.08 }); // the sensor
        });
        arm(p, [[base[0], base[1] + 0.9], elbow, wrist], { width: 0.5 });
        const from = up(2.6);
        p.arrow(from[0] + 1.3, from[1], 2 * Math.sin(slope), -2 * Math.cos(slope), 'force', { width: 0.34 });
        p.label('always 10 N', from[0] + 1.4, from[1], 'force', 'up');
      },
    },
  ],
  live: {
    formula: 'c * F = T_max',
    say: ({ low, high }) => (high ? `Tight at {goal:${num(low, 1)} to ${num(high, 2).replace(/0$/, '')} N·m}.` : 'All screws are tight.'),
  },
  won: ({ steel, glass }) => `Steel needed at least 2 N·m: your {F:${num(steel)} N} let up to {T_max:${num(GRIP * steel, 1)} N·m} pass. On glass you stayed at {F:${num(glass)} N}, and it cracks at 34 N.`,
});
