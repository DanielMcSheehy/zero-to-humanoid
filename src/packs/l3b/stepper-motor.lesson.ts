import { clamp, cross, defineLesson, face, num, TAU, tick } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { coilRing, magnet } from './learn-l3b-electric.ts';

const EIGHTH = TAU / 8, STEP = 0.02; // the motor of the game: 8 coils, and a belt that moves 20 mm for each step

/** The motor: a magnet in a ring of eight coils, and only one coil is on. Both numbers count steps. */
function stepper(p: Pen, x: number, y: number, r: number, count: number, real: number): void {
  p.disc(x, y, r, { fill: 'graphite', thick: 0.14 });
  p.disc(x, y, r * 0.58, { fill: 'white', thick: 0 });
  coilRing(p, x, y, r * 0.78, 8, r * 0.3, (i) => (i === ((count % 8) + 8) % 8 ? 1 : 0));
  magnet(p, x, y, r * 1.1, r * 0.27, real * EIGHTH);
  p.disc(x, y, r * 0.12, { fill: 'steel' });
}

/** The trolley of the game with its face, hanging on the belt at x, y. */
function trolley(p: Pen, x: number, y: number, mood: 'happy' | 'calm' | 'dizzy', block = false): void {
  p.box(x, y + 0.1, 1.35, 1, { fill: 'shell', round: 0.2 });
  face(p, x, y + 0.12, 1, mood);
  p.shape([[x - 0.3, y - 0.4], [x + 0.3, y - 0.4], [x, y - 0.85]], { fill: 'brass', round: 0.06 });
  if (block) p.box(x, y + 1, 1.2, 0.75, { fill: 'iron', round: 0.08 });
}

/** The lit coil goes on to the next step, and the magnet swings after it. */
const click = (t: number, every: number) => {
  const n = Math.floor(t / every), k = t - n * every;
  return { count: n, real: n - Math.exp(-9 * k) * Math.cos(22 * k) };
};

/** A run of the motor: how far the coils and the magnet are after each hundredth of a second. */
function run(steps: number, inertia: number, speed: number): { count: number; real: number }[] {
  const all: { count: number; real: number }[] = [];
  let sent = 0, angle = 0, spin = 0;
  for (let i = 0; i < 6000; i++) {
    if (i % 10 === 0) all.push({ count: Math.floor(sent), real: angle / EIGHTH });
    const rate = sent < steps ? speed : 0;
    sent = Math.min(steps, sent + rate * 0.001);
    // The pull of the lit coil, as in the game. Fast steps leave the current less time to rise.
    spin += (((0.4 / (1 + (rate / 60) ** 2)) * Math.sin(Math.floor(sent) * EIGHTH - angle) - 0.0125 * spin) / inertia) * 0.001;
    angle += spin * 0.001;
  }
  return all;
}
const FAR = 24, SLOW = 5; // steps to the cup, and how much slower the picture runs
const LIGHT = 0.0012, HEAVY = 0.0039; // kg·m², the trolley alone, and with a block of 4 kg
const RUSHED = run(FAR, LIGHT, 28), FAST = run(FAR, HEAVY, 24), STEADY = run(FAR, HEAVY, 14);
const during = (all: typeof RUSHED, t: number, slow = SLOW) => all[Math.round(clamp((t / slow) * 100, 0, all.length - 1))];

function belt(p: Pen, x0: number, x1: number, y: number): void {
  for (const dy of [-0.3, 0.3]) p.line([[x0, y + dy], [x1, y + dy]], 'graphite', { width: 0.1 });
  p.disc(x1, y, 0.36, { fill: 'brass' });
}

export default defineLesson({
  symbols: {
    N: { name: 'steps', color: 'electric' },
    s: { name: 'one step', unit: 'mm', times: 1000 },
    x: { name: 'way', color: 'signal', unit: 'mm', times: 1000 },
  },
  steps: [
    {
      say: 'Click, click, click. The one {N:lit coil} pulls the magnet round and holds it. Light the next coil: one step further.',
      alt: 'A bar magnet inside eight coils. One coil glows at a time, and the magnet snaps from coil to coil. A counter goes up.',
      seconds: 8,
      still: 2.7,
      draw(p, t) {
        const { count, real } = click(t, 1);
        p.mat();
        stepper(p, 0, 0, 4.5, count, real);
        p.label(`step ${count + 1} of 8`, 4.3, -4.2, 'electric', 'up');
      },
    },
    {
      say: 'A belt turns {N:steps} into {x:way}. So count to the cup! The motor needs no sensor to know where it is.',
      alt: 'A stepper motor drives a trolley on a belt above a ruler. The player sets the number of steps, and the trolley stands as many times 20 millimetres away.',
      seconds: 4,
      still: 2,
      drag: { N: { label: 'Steps', min: 0, max: 20, value: 5, step: 1, at: ({ N }) => [-3.6 + 0.42 * N, 2.35] } },
      numbers: ({ N }) => ({ s: STEP, x: N * STEP }),
      formula: 'x = N * s',
      twice: 'Twice the {N:steps}: twice the {x:way}. The size of a step is built in.',
      draw(p, t, { N, x }) {
        const at = (n: number) => -3.6 + 0.42 * n, cup = at(14), there = N === 14, y = 1.1;
        p.floor(-3);
        belt(p, -4.6, 5.3, y);
        stepper(p, -4.5, y, 1.45, N, N);
        // One mark for each step, a long one for every fifth.
        for (let n = 0; n <= 20; n++) p.line([[at(n), -1.05], [at(n), n % 5 ? -1.3 : -1.55]], n <= N && N > 0 ? 'electric' : 'graphite', { width: 0.07 });
        p.line([[at(0), -1.05], [at(20), -1.05]], 'graphite', { width: 0.07 });
        p.shape([[cup - 0.65, -1.75], [cup - 0.45, -3], [cup + 0.45, -3], [cup + 0.65, -1.75]], { fill: 'goal', round: 0.08 });
        trolley(p, at(N), y, there ? 'happy' : 'calm');
        if (N > 1) p.measure([at(0), -0.6], [at(N), -0.6], '', 'signal');
        p.disc(at(N), there ? Math.max(-2.2, -0.1 - 2.4 * Math.max(0, (t % 2) - 0.6) ** 2) : -0.1, 0.2, { fill: 'steel' });
        p.label(`${num(1000 * x)} mm`, at(N) - (N > 9 ? 0.6 : 0), -0.75, 'signal', N > 9 ? 'left' : 'right');
        p.label('280 mm', cup, -3.2, 'goal', 'down');
      },
    },
    {
      say: 'Rush it, and the magnet falls behind the {N:coils}. It misses steps, but the {N:count} goes on. Nobody notices!',
      alt: 'In slow motion the lit coil runs round quickly. The magnet follows, falls behind and swings back. The count reaches 24, the magnet only 16.',
      seconds: 7,
      still: 6.4,
      draw(p, t) {
        const { count, real } = during(RUSHED, t), lost = count - real > 4.5;
        p.mat();
        stepper(p, -1.9, 0.2, 3.75, count, real);
        for (const [i, name, steps, color] of [[0, 'count', count, 'electric'], [1, 'real', Math.max(0, real), 'signal']] as const) {
          const x = 3.2 + 1.7 * i;
          p.box(x, 0, 1.15, 6.6, { fill: 'white', round: 0.16 });
          if (steps > 0.2) p.box(x, -3.1 + 0.125 * steps, 0.8, 0.25 * steps, { fill: color, round: 0.1, thick: 0.04 });
          p.label(name, x, -3.45, color, 'down');
          p.label(num(steps), x, 3.3, color, 'up');
        }
        if (lost) cross(p, 4.05, 0.3 + 0.2 * Math.sin(t * 5), 1, 0.6);
      },
    },
    {
      say: 'A heavy load follows slowly. Take the {goal:slowest speed} that is still in time, and the magnet makes every {N:step}.',
      alt: 'Two trolleys with heavy blocks. The upper one gets 24 steps a second and stays short of its mark. The lower one gets 14 and stops at the mark.',
      seconds: 9,
      still: 8.6,
      draw(p, t) {
        const at = (n: number) => -3.3 + 0.3 * n;
        p.mat();
        for (const [all, y, color, name] of [[FAST, 2.7, 'danger', '24 steps a second'], [STEADY, -2.1, 'goal', '14 steps a second']] as const) {
          const { count, real } = during(all, t, 4), end = t > 7.6, right = Math.abs(all[all.length - 1].real - FAR) < 0.6;
          p.line([[at(FAR), y - 1.5], [at(FAR), y + 1.6]], 'white', { width: 0.1, dash: true });
          belt(p, -4.7, 5.3, y - 0.2);
          stepper(p, -4.6, y - 0.2, 1.15, count, real);
          trolley(p, at(real), y - 0.2, end ? (right ? 'happy' : 'dizzy') : 'calm', true);
          if (end) (right ? tick : cross)(p, at(FAR) + 0.2, y + 1.55, t - 7.6, 0.5);
          p.label(name, -2.6, y - 1.5, color, 'down');
        }
      },
    },
    {
      say: '3D printers count like this. Miss one {N:step}, and every layer after it sits wrong. In the game, work out the steps and dare a speed.',
      alt: 'A 3D printer builds a tower layer by layer. After a jerk in the middle, all higher layers sit to the right.',
      seconds: 9,
      still: 8.4,
      draw(p, t) {
        const layer = Math.min(9, Math.floor(t / 0.85)), k = (t / 0.85) % 1, high = 0.52, bad = 5;
        const shift = (i: number) => (i >= bad ? 0.75 : 0), busy = t < 8.5;
        const width = (i: number) => 3.6 - 0.12 * i, top = -3 + layer * high;
        const x = (busy ? (layer % 2 ? 1 - k : k) - 0.5 : 0.5) * width(layer) + shift(layer);
        p.floor(-3.9);
        for (const side of [-1, 1]) p.box(side * 4.7, 0.2, 0.6, 8.2, { fill: 'graphite', round: 0.15 });
        p.box(0, 4.2, 10, 0.7, { fill: 'graphite', round: 0.15 });
        p.box(0, -3.45, 7.4, 0.4, { fill: 'steel', round: 0.1 });
        for (let i = 0; i <= layer; i++) {
          const now = i === layer && busy, w = width(i) * (now ? k : 1), left = i % 2 ? 1 : 0;
          if (w < 0.1) continue;
          const mid = now ? (left ? width(i) / 2 - w / 2 : w / 2 - width(i) / 2) : 0;
          p.box(mid + shift(i), -3 + i * high, w, high - 0.04, { fill: (i >= bad ? 'rose' : 'mint') as Paint, round: 0.2, thick: 0.04 });
        }
        p.box(0, top + 1.75, 9, 0.24, { fill: 'steel', round: 0.1 });
        const head: P = [x, top + 1.75];
        trolley(p, ...head, layer >= bad ? 'dizzy' : 'happy');
        if (layer === bad && k < 0.9) p.label('one step missed', 2.4, 3.2, 'danger', 'up');
        else if (t > 5.2) p.arrow(-2.7, -3 + bad * high, 0.75, 0, 'danger', { width: 0.26 });
      },
    },
  ],
  live: {
    formula: 'x = N * s',
    say: ({ lost, sent, rate }) => (lost > 0 ? `{danger:${num(lost)} steps missed.} The count does not know.` : sent > 0 ? `{N:${num(sent)} steps} at ${num(rate)} a second: ${num(sent / rate, 1)} s.` : 'No sensor: nobody checks the {N:count}.'),
  },
  won: ({ sent, rate, kg, x }) => `With ${num(kg)} kg on top you took ${num(rate)} steps a second, slow enough for the magnet to follow. So {N:${num(sent)} steps} really were {x:${num(1000 * x)} mm}, and nobody had to measure.`,
});
