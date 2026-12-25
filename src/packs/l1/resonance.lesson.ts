import { axes, clamp, defineLesson, during, ease, flag, gripper, head, mix, num, rover, TAU } from '@lesson';
import type { P, Pen } from '@lesson';

const G = 9.81;
const STEP = 0.01; // s

// 1. A rover in a dip. Its motor is too weak to climb out in one go.
const DEEP = 0.115, RIM = 4.1, OWN = TAU / 1.9, WEAK = 0.46, ROCK = 2.6;
const ground = (x: number) => DEEP * Math.min(Math.abs(x), RIM) ** 2;
const drive: { x: number; push: number }[] = (() => {
  const all: { x: number; push: number }[] = [];
  let x = 0, v = 0;
  for (let t = 0; t < 12; t += STEP) {
    const out = x > RIM, push = t < 0.5 || out ? 0 : t < ROCK || v >= 0 ? 1 : -1;
    v += (out ? -9 * v : OWN * OWN * (WEAK * push - x) - 0.25 * v) * STEP;
    x += v * STEP;
    all.push({ x: Math.min(x, 4.5), push });
  }
  return all;
})();

// 2. A swing whose pushes come at the lowest point: each one makes it 1 step wider, or 1 step less wide.
const BEAT = 1.6, FIRST = 0.5;
const PUSHES = [0, 1, 2, 3.5, 4.5].map((beats) => FIRST + beats * BEAT);
const wide = (t: number) => PUSHES.reduce((n, at, i) => (t < at ? n : n + (i < 3 ? 1 : -1)), 0);
// 0.8 kg on 0.64 m of rope. A push of 2 N for 0.2 s changes the speed by 0.5 m/s: the ways and energies follow from that.
const WAYS = [0.05, 0.15, 0.25, -0.25, -0.15], LINE = 0.64, ROPE = 5.2;

/** The robot on its swing. `long` is from the beam to the seat. */
function swing(p: Pen, pivot: P, long: number, angle: number, size: number, mood: 'calm' | 'happy' | 'dizzy', push = 0): void {
  p.at(...pivot, { turn: angle }, () => {
    for (const side of [-0.55, 0.45]) p.line([[0, 0], [side * size, -long]], 'graphite', { width: 0.09 });
    p.at(0, -long, { scale: size }, () => {
      p.box(0, 0, 1.6, 0.2, { fill: 'wood', round: 0.08 });
      p.bar([0.3, 0.25], [1.15, 0.2], 0.24, { fill: 'steel' });
      p.box(1.2, 0.3, 0.24, 0.46, { fill: 'rubber', round: 0.08 });
      p.box(-0.72, 0.62, 0.55, 0.5, { fill: 'graphite', round: 0.1 });
      if (push > 0.05) for (const [i, y] of [0, 0.22, -0.2].entries()) p.fade(push * 0.8, () => p.disc(-1.25 - i * 0.28, 0.62 + y, 0.2 - i * 0.03, { fill: 'white', thick: 0.02 }));
      p.box(0, 0.65, 1, 1, { fill: 'shell', round: 0.2 });
      head(p, 0.05, 1.65, 0.85, mood, 0.6);
    });
  });
}

// 3. Pushes in any rhythm. The swing is 0.7 m long and takes 1.7 s.
const LONG = 0.7, LAST = 12;
/** The angle at every hundredth of a second, when a push of 0.2 s comes every `every` seconds. */
function pushed(every: number): number[] {
  const all: number[] = [];
  let a = 0, v = 0;
  for (let i = 0; i <= LAST / STEP; i++) {
    all.push(a);
    v += (-(G / LONG) * Math.sin(a) - 0.12 * v + ((i * STEP) % every < 0.2 ? 3.2 : 0)) * STEP;
    a += v * STEP;
  }
  return all;
}
const highest = (all: readonly number[]) => (Math.max(...all.map(Math.abs)) * 360) / TAU;
const CURVE: P[] = Array.from({ length: 76 }, (_, i) => [0.8 + i * 0.025, highest(pushed(0.8 + i * 0.025))]);
const reach = (every: number) => {
  const i = clamp((every - 0.8) / 0.025, 0, 74.999), k = Math.floor(i);
  return mix(CURVE[k][1], CURVE[k + 1][1], i - k);
};
const GRAPH = { x: 0, y: -2.5, w: 11.4, h: 4.6, from: [0.7, 0], to: [2.8, 60], names: ['push every, s', 'swing, °'], marksX: [1, 1.5, 2], marksY: [0, 30, 60] } as const;

// 5. A bending arm whose foot shakes: first slowly, then in the arm's own rhythm of 0.9 s.
const shaken: { foot: number; bend: number }[] = (() => {
  const all: { foot: number; bend: number }[] = [], own = TAU / 0.9;
  let bend = 0, v = 0, phase = 0;
  for (let t = 0; t < 10; t += STEP) {
    const rate = t < 4 ? TAU / 2.7 : own, size = 0.16 * ease(t, 0, 0.6) * (1 - ease(t, 8.4, 8.8));
    phase += rate * STEP;
    const foot = size * Math.sin(phase);
    v += (-own * own * bend - 0.7 * v + rate * rate * foot) * STEP;
    bend += v * STEP;
    all.push({ foot, bend });
  }
  return all;
})();
const at = <T>(all: readonly T[], t: number): T => all[clamp(Math.round(t / STEP), 0, all.length - 1)];

export default defineLesson({
  symbols: {
    E: { name: 'energy', color: 'energy', unit: 'J', digits: 2 },
    F: { name: 'push', color: 'force', unit: 'N', digits: 1 },
    s: { name: 'distance', color: 'signal', unit: 'cm', times: 100 },
  },

  steps: [
    {
      say: 'Small {force:pushes} in the right rhythm add up. They help this weak rover out of a dip, but they can also shake a robot arm until it breaks.',
      alt: 'A rover in a dip drives at the slope and gets stuck low. Then it rocks to and fro, a little higher every time, until it is out.',
      seconds: 10.5,
      still: 6.2,
      draw(p, t) {
        const { x, push } = at(drive, t), low = -2.9, slope = Math.abs(x) < RIM ? Math.atan(2 * DEEP * x) : 0;
        const hill: P[] = [];
        for (let i = 0; i <= 80; i++) hill.push([-8 + i * 0.2, low + ground(-8 + i * 0.2)]);
        p.bleed(() => p.shape([[-8, -9], ...hill, [8, -9]], { fill: 'card', thick: 0.12 }));
        flag(p, 5.1, low + ground(6));
        // The highest places so far.
        let best = 0;
        for (let s = 0; s < t; s += 0.02) best = Math.max(best, Math.abs(at(drive, s).x));
        if (t > 0.6 && best < RIM) for (const side of [-1, 1]) p.line([[side * best - 0.5, low + ground(best) + 2.3], [side * best + 0.5, low + ground(best) + 2.3]], 'goal', { width: 0.12, alpha: side < 0 && t < ROCK + 1 ? 0 : 0.9 });
        p.at(x, low + ground(x), { turn: slope }, () => {
          rover(p, 0, 0, { size: 2, wheels: -x / 0.36, mood: x > RIM ? 'happy' : t > 1.4 && t < ROCK ? 'worried' : 'calm' });
          p.arrow(push * 0.2, 2.2, push * 1.5, 0, 'force', { width: 0.34 });
        });
        p.label(x > RIM ? 'out!' : t < ROCK ? 'pushing one way: stuck' : 'pushing with the motion', 0, 2.6, x > RIM ? 'goal' : t < ROCK ? 'danger' : 'force', 'up');
      },
    },
    {
      say: 'Push {velocity:with the motion}, and the swing gains {E:energy}. The same push against the motion takes {E:energy} away.',
      alt: 'A robot on a swing. Three pushes with the motion fill a store with 9 blocks of energy. Two pushes against the motion take most of them out again.',
      seconds: 9.2,
      still: 4,
      formula: 'E = F * s',
      twice: 'Twice the {s:distance} during the {F:push}: twice the {E:energy}. Backwards counts as minus.',
      numbers: (_, t) => {
        const last = PUSHES.findLastIndex((from) => t >= from), s = last < 0 ? 0 : WAYS[last];
        return { E: 2 * s, F: 2, s };
      },
      draw(p, t) {
        const n = wide(t), rate = TAU / BEAT, a = 0.2 * n * Math.sin(rate * (t - FIRST)), v = 0.2 * n * Math.cos(rate * (t - FIRST)), pivot: P = [-1.8, 4];
        const i = PUSHES.findIndex((from) => t > from - 0.12 && t < from + 0.7), push = i < 0 ? 0 : during(t, PUSHES[i] - 0.12, PUSHES[i] + 0.35, 0.1), wrong = i > 2;
        p.floor(-3.7);
        p.box(pivot[0], 4.1, 6.5, 0.3, { fill: 'shell' });
        swing(p, pivot, ROPE, a, 1.05, n > 2 ? 'happy' : wrong ? 'dizzy' : 'calm', push);
        const x = pivot[0] + ROPE * Math.sin(a), y = pivot[1] - ROPE * Math.cos(a);
        p.arrow(x, y - 0.55, v * 3.6 * Math.cos(a), v * 3.6 * Math.sin(a), 'velocity', { width: 0.3 });
        if (push > 0) p.arrow(Math.max(-5.7, x - 3), y + 0.65, 1.4 * push, 0, 'force', { width: 0.36, alpha: push });
        // The way of the last push, on the ground, and its blocks: 0.1 J each. The store holds 1, 4, 9 of them.
        const last = PUSHES.findLastIndex((from) => t >= from), way = last < 0 ? 0 : WAYS[last];
        if (last >= 0) p.measure([pivot[0], -3.2], [pivot[0] + (way * ROPE) / LINE, -3.2], `${num(way * 100)} cm`, 'signal', { side: way > 0 ? 'right' : 'left' });
        p.box(4.1, -0.9, 3, 5.4, { fill: 'shell', round: 0.25 });
        for (let k = 0; k < n * n; k++) p.box(3.25 + (k % 3) * 0.85, -2.95 + Math.floor(k / 3) * 0.85, 0.76, 0.76, { fill: 'energy', round: 0.1, thick: 0.05 });
        p.label('energy', 4.1, 1.8, 'energy', 'up');
        if (i >= 0) p.label(`${wrong ? 'takes' : 'gives'} ${num(Math.abs(way) * 20)} block${way === 0.05 ? '' : 's'}`, 4.1, 3.2, wrong ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'Choose how often to {force:push}. The pushes only add up when they come close to the swing\'s own rhythm.',
      alt: 'A robot on a swing above a graph. The graph shows how high the swing gets for every rhythm of pushes: low everywhere, with one tall peak at its own rhythm.',
      seconds: 12,
      still: 11.6,
      drag: { every: { label: 'A push every', min: 0.8, max: 2.6, value: 1.1, step: 0.05, unit: 's', digits: 2, at: ({ every }) => onGraph(every, reach(every)) } },
      numbers: ({ every }) => ({ high: reach(every) }),
      draw(p, t, { every, high }) {
        const a = at(pushed(every), t), pivot: P = [0, 4.7], long = 3.6, on = during(t % every, -0.05, 0.3, 0.05);
        p.floor(0.05);
        p.box(0, 4.75, 5, 0.25, { fill: 'shell' });
        for (const way of [-1, 1]) p.line([pivot, [pivot[0] + way * (long + 0.2) * Math.sin(high / 57.3), pivot[1] - (long + 0.2) * Math.cos(high / 57.3)]], 'goal', { width: 0.07, dash: true });
        swing(p, pivot, long, a, 0.72, high > 30 ? 'happy' : 'calm', on);
        const x = pivot[0] + long * Math.sin(a), y = pivot[1] - long * Math.cos(a);
        p.arrow(x - 2.2, y + 0.45, 1.1 * on, 0, 'force', { width: 0.3, alpha: on });
        p.label(`up to ${num(high)}°`, 5.6, 3.6, high > 30 ? 'goal' : 'danger', 'left');
        const graph = axes(p, GRAPH);
        graph.under(reach, 'goal', 0.16, 0.8, 2.6);
        graph.line(CURVE, 'goal', { width: 0.13 });
        p.line([graph.at(every, 0), graph.at(every, high)], 'force', { width: 0.08, dash: true });
      },
    },
    {
      say: 'The {signal:length} sets the rhythm: a long swing takes more time. How wide it swings hardly matters.',
      alt: 'A swing of 0.40 metres next to one of 1.60 metres. Blocks below count the time: two swings of the short one take as long as one of the long one.',
      seconds: 10.15,
      still: 9.9,
      rule: 'Four times the {signal:length}: twice the time for one swing. The weight does not matter.',
      draw(p, t) {
        p.floor(-2.35);
        p.box(0, 4.6, 10.6, 0.3, { fill: 'shell' });
        for (const [x, L, y, fill] of [[-3.8, 0.4, -3.25, 'brass'], [1.2, 1.6, -4.2, 'sky']] as const) {
          const T = TAU * Math.sqrt(L / G), a = 0.24 * Math.cos((TAU * t) / T), long = L * 3.9;
          const end: P = [x + long * Math.sin(a), 4.45 - long * Math.cos(a)];
          p.line([[x, 4.45], end], 'graphite', { width: 0.09 });
          p.disc(...end, 0.5, { fill });
          p.disc(x, 4.45, 0.14, { fill: 'graphite' });
          p.measure([x + (L > 1 ? 2.7 : 1.2), 4.45 - long], [x + (L > 1 ? 2.7 : 1.2), 4.45], `${num(L, 2)} m`, 'signal', { side: 'right' });
          // One block for every full swing.
          for (let i = 0; i * T < t; i++) {
            const from = i * T, until = Math.min(t, from + T);
            p.box(-5.07 + (from + until) / 2, y, Math.max(0.03, until - from - 0.08), 0.72, { fill, round: 0.1, thick: 0.04 });
            if (until - from > T * 0.95) p.text(`${num(T, 1)} s`, -5.07 + (from + until) / 2, y, { size: 0.42 });
          }
        }
      },
    },
    {
      say: 'A slim robot arm has a rhythm of its own, and a motor that shakes in that rhythm can break it. In the game, watch the {velocity:blue arrow}.',
      alt: 'The foot of a slim robot arm shakes a little. In a slow rhythm the arm stays calm. In its own rhythm the same small shaking makes the top swing wider and wider.',
      seconds: 9.4,
      still: 7.8,
      draw(p, t) {
        const { foot, bend } = at(shaken, t), low = -3.3, tall = 6.1, own = t > 4;
        p.floor(-4.1);
        p.box(foot, low - 0.35, 3, 0.9, { fill: 'graphite', round: 0.25 });
        const arm: P[] = [];
        for (let i = 0; i <= 20; i++) arm.push([foot + bend * (i / 20) ** 2, low + (tall * i) / 20 - 0.03 * bend * bend * (i / 20) ** 2]);
        const tip = arm[20], turn = Math.PI / 2 - (2 * bend) / tall;
        gripper(p, tip[0], tip[1], turn, 0.7, 1.5);
        p.line(arm, '#7ea6cf', { width: 0.62 });
        p.line(arm, 'sky', { width: 0.46 });
        p.disc(...tip, 0.36, { fill: 'graphite' });
        p.disc(foot, low, 0.5, { fill: 'graphite' });
        let far = 0;
        for (let s = Math.max(0, t - 1); s < t; s += 0.02) far = Math.max(far, Math.abs(at(shaken, s).bend));
        if (far > 0.1) p.measure([-far, 4.6], [far, 4.6], '', own ? 'danger' : 'goal');
        p.arrow(foot * 9 > 0 ? 1.8 : -1.8, low - 0.35, foot * 9, 0, 'signal', { width: 0.34 });
        p.label(own ? 'its own rhythm' : 'slow rhythm', -3.8, 0.6, own ? 'danger' : 'goal', 'up');
        p.label('same small shaking', 3.8, low + 0.6, 'signal', 'up');
      },
    },
  ],

  live: {
    formula: 'E = F * s',
    say: ({ puffs, s }) => (puffs === 0 ? 'Which way do you move right now?' : s < 0 ? 'This puff went {danger:against} the motion.' : 'This puff went {goal:with} the motion.'),
  },
  won: ({ puffs, helped, best }) => `${helped} of your ${puffs} puffs went {velocity:with the motion}. Even the best gave only {E:${num(best, 2)} J}, but in the rhythm of the swing they added up to 45°.`,
});

/** Where a point of the graph of the third step lies in the picture: as in `axes`. */
function onGraph(a: number, b: number): [number, number] {
  const { x, y, w, h, from, to } = GRAPH, x0 = x - w / 2 + 0.85, x1 = x + w / 2 - 0.35, y0 = y - h / 2 + 0.75, y1 = y + h / 2 - 0.72;
  return [mix(x0, x1, (a - from[0]) / (to[0] - from[0])), mix(y0, y1, (b - from[1]) / (to[1] - from[1]))];
}
