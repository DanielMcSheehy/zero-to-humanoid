import { axes, chip, clamp, defineLesson, during, ease, mix, num, robot, TAU, wheel } from '@lesson';
import type { Paint, Pen } from '@lesson';

const LATE = 25; // ms: with longer passes the robot of the game cannot balance

/**
 * A robot on two wheels that gets a push after 0.1 s. Its chip looks once per pass and holds its answer until the next.
 * Returns the lean in degrees and what the chip believes, one value per millisecond.
 */
function balance(pass: number): { lean: number[]; seen: number[] } {
  const lean: number[] = [], seen: number[] = [];
  let x = 0.04, v = 0, push = 0, look = 0, clock = Infinity;
  for (let i = 0; i <= 800; i++) {
    if (i === 100) v += 6;
    if (++clock >= pass) {
      clock = 0;
      look = x;
      push = 900 * x + 70 * v;
    }
    if (Math.abs(x) < 1.4) {
      v += (50 * x - push) * 0.001;
      x += v * 0.001;
    }
    lean.push(x * 57.3);
    seen.push(look * 57.3);
  }
  return { lean, seen };
}

/** The robot of the game from the side, `lean` in degrees. */
function balancer(p: Pen, x: number, y: number, size: number, lean: number, mood: 'happy' | 'calm' | 'worried' | 'dizzy'): void {
  p.at(x, y, { scale: size }, () => {
    p.at(0, 0.5, { turn: -lean / 57.3 }, () => {
      p.bar([0, 0], [0, 1], 0.3, { fill: 'steel' });
      p.box(0, 1.75, 1.5, 1.7, { fill: 'shell', round: 0.25 });
      p.box(0.1, 1.95, 1.05, 0.66, { fill: '#1b2036', round: 0.17, thick: 0 });
      for (const s of [-0.2, 0.3]) {
        if (mood === 'dizzy') for (const k of [-1, 1]) p.line([[s - 0.09, 1.95 - 0.09 * k], [s + 0.09, 1.95 + 0.09 * k]], '#8ff3ff', { width: 0.08 });
        else p.line(mood === 'happy' ? [[s - 0.1, 1.9], [s, 2.03], [s + 0.1, 1.9]] : [[s, 1.87], [s, 2.03]], '#8ff3ff', { width: 0.11 });
      }
    });
    wheel(p, 0, 0.5, 0.5, -lean / 20);
  });
}

/** Blocks of time in a row, as on the board of the game. */
const MS = 0.142, X0 = -5.2;
function block(p: Pen, from: number, ms: number, y: number, fill: Paint): void {
  p.box(X0 + (from + ms / 2) * MS, y, Math.max(0.12, ms * MS - 0.08), 1.2, { fill, round: 0.1 });
}

export default defineLesson({
  symbols: {
    t_loop: { name: 'one pass', color: 'signal', unit: 'ms', times: 1000 },
    t_1: { name: 'balance', unit: 'ms', times: 1000 },
    t_2: { name: 'radio', unit: 'ms', times: 1000 },
    t_3: { name: 'camera', unit: 'ms', times: 1000 },
  },
  steps: [
    {
      say: 'Balance a broom on your hand, eyes open. Easy! Now look only {signal:once a second}. Between two looks, the broom does what it likes.',
      alt: 'Two robots balance a broom on one hand. The left one keeps its eyes open and corrects all the time. The right one opens its eyes only for moments, and its broom falls.',
      seconds: 7,
      still: 4.6,
      draw(p, t) {
        const beat = t % 1, blind = beat > 0.25, wild = (s: number) => 0.035 * Math.exp(0.62 * s) * Math.sin(1.1 * s + 0.4) * (1 + 0.12 * Math.sin(s * TAU)), lost = 5;
        const leans = [0.05 * Math.sin(t * 3.1) + 0.03 * Math.sin(t * 7), t < lost ? wild(t) : wild(lost) + Math.sign(wild(lost)) * 1.3 * Math.min(1, (t - lost) * 1.1) ** 2];
        p.floor(-4.2);
        leans.forEach((lean, i) => {
          const x = i ? 2.9 : -3.1, hand = x + 1.35 + clamp(lean * 1.4, -0.5, 0.5), y = 0.35, fallen = i === 1 && t > lost + 0.6;
          robot(p, x - 0.4, -4.2, { size: 4.8, mood: fallen ? 'dizzy' : i ? 'worried' : 'happy', right: [hand, y] });
          if (i && blind && !fallen) {
            p.box(x - 0.4, -4.2 + 3.08 * 1.2, 1.24, 0.78, { fill: '#1b2036', round: 0.2, thick: 0 });
            for (const s of [-0.28, 0.28]) p.line([[x - 0.4 + s - 0.13, -0.52], [x - 0.4 + s + 0.13, -0.52]], '#8ff3ff', { width: 0.09 });
          }
          p.at(hand, y + 0.1, { turn: -lean }, () => {
            p.bar([0, 0], [0, 3], 0.17, { fill: 'wood' });
            p.box(0, 3.35, 1.05, 0.7, { fill: 'brass', round: 0.12 });
          });
          p.label(i ? (blind ? 'eyes shut' : 'look!') : 'looks all the time', x - 0.6, -4.5, i ? (blind ? 'danger' : 'goal') : 'goal', 'down');
        });
      },
    },
    {
      say: 'A microcontroller is a small computer with one loop: read the sensors, think, drive the motors. And again. One round is one {t_loop:pass}.',
      alt: 'A ring with three stations: read, think, drive. A bright dot runs round and lights each station in turn. In the middle stands a robot on two wheels.',
      seconds: 6,
      still: 2.2,
      draw(p, t) {
        const R = 3.35, turn = t / 1.5, k = turn % 1, dot = 90 - 360 * k;
        p.mat();
        p.arc(0, -0.1, R, 0, TAU, 'graphite', { width: 0.7 });
        p.arc(0, -0.1, R, (90 * Math.PI) / 180, (dot * Math.PI) / 180, 'electric', { width: 0.24 });
        balancer(p, 0, -2.1, 1.35, 5 * Math.sin(turn * TAU), 'happy');
        ['read', 'think', 'drive'].forEach((name, i) => {
          const a = ((90 - 120 * (i + 0.5)) * Math.PI) / 180, on = Math.floor(k * 3) === i, x = R * Math.cos(a), y = -0.1 + R * Math.sin(a);
          p.disc(x, y, on ? 1.3 : 1.1, { fill: on ? 'electric' : 'shell' });
          p.text(name, x, y, { size: 0.58, color: on ? 'white' : 'ink' });
        });
        p.disc(R * Math.cos((dot * Math.PI) / 180), -0.1 + R * Math.sin((dot * Math.PI) / 180), 0.32, { fill: 'white' });
        p.label(`pass ${Math.floor(turn) + 1}`, -5.4, 4, 'signal', 'right');
        p.label('really 500 a second', 5.4, 4, 'signal', 'left');
      },
    },
    {
      say: 'The chip looks once per {t_loop:pass}, then drives on that old {electric:picture}. A push comes. How long may a pass be? Try it.',
      alt: 'A graph of the real lean of a robot, and a staircase of what its chip sees. With short passes the stairs follow the curve and the robot stands. With long passes they lag, the swings grow, and it falls.',
      seconds: 6,
      still: 5,
      drag: { t_loop: { label: 'One pass', min: 0.004, max: 0.06, value: 0.056, step: 0.004, at: ({ t_loop }) => [-4.6 + (t_loop / 0.06) * 9.2, -4.2] } },
      draw(p, t, { t_loop }) {
        const { lean, seen } = balance(Math.round(t_loop * 1000)), now = Math.min(800, Math.round(t * 160)), at = lean[now], down = Math.abs(at) > 50;
        p.mat();
        balancer(p, 0, 0.9, 1.15, clamp(at, -78, 78), down ? 'dizzy' : Math.abs(at) > 12 ? 'calm' : 'happy');
        const graph = axes(p, { x: 0, y: -1.4, w: 11.2, h: 4.2, from: [0, -24], to: [0.8, 24], names: ['0.8 s', 'lean'], marksY: [0] });
        const steps: [number, number][] = [], real: [number, number][] = [];
        for (let i = 0; i <= now; i++) {
          if (Math.abs(lean[i]) > 24) break;
          real.push([i / 1000, lean[i]]);
          if (i > 0 && seen[i] !== seen[i - 1]) steps.push([i / 1000, clamp(seen[i - 1], -24, 24)]);
          steps.push([i / 1000, clamp(seen[i], -24, 24)]);
        }
        // A short stroke at every look.
        for (let i = 0; i <= 800; i += Math.round(t_loop * 1000)) graph.line([[i / 1000, -24], [i / 1000, -20]], 'electric', { width: 0.06 });
        graph.line(real, 'signal', { width: 0.13 });
        graph.line(steps, 'electric', { width: 0.1 });
        p.label('really', -5.4, 3.9, 'signal', 'right');
        p.label('chip looks', -5.4, 2.8, 'electric', 'right');
        p.label(down ? 'it fell' : now > 500 ? 'it stands' : 'push!', 2.2, 3.6, down ? 'danger' : now > 500 ? 'goal' : 'signal', 'right');
        p.line([[-4.6, -4.2], [4.6, -4.2]], 'steel', { width: 0.24 });
      },
    },
    {
      say: 'Every job in the loop adds its own time. The {t_loop:pass} is as long as all of them together, and balancing has to wait.',
      alt: 'Blocks of time slide into a row: balance 2, radio 8, camera 60 milliseconds. With the camera block the row reaches far past a red line at 25 milliseconds, and the robot below falls.',
      seconds: 9,
      still: 6.6,
      numbers: (_, t) => {
        const t_1 = 0.002, t_2 = t > 1.8 ? 0.008 : 0, t_3 = t > 4.2 ? 0.06 : 0;
        return { t_1, t_2, t_3, t_loop: t_1 + t_2 + t_3 };
      },
      formula: 't_loop = t_1 + t_2 + t_3',
      twice: 'Twice as long a {t_loop:pass}: half as many looks in a second.',
      draw(p, t, { t_loop }) {
        const radio = ease(t, 1.2, 1.8), camera = ease(t, 3.4, 4.2), y = 1.4, ms = t_loop * 1000, fall = t > 4.6 ? -Math.min(82, 3 * Math.exp((t - 4.6) * 2.6)) : 3 * Math.sin(t * 4);
        p.mat();
        p.box(0, y, 11.2, 1.9, { fill: 'graphite', round: 0.2 });
        block(p, 0, 2, y, 'mint');
        block(p, 2, 8, mix(3.7, y, radio), 'sky');
        block(p, 10, 60, mix(3.7, y, camera), 'rose');
        p.text('camera 60', X0 + 40 * MS, mix(3.7, y, camera), { size: 0.5 });
        p.text('8', X0 + 6 * MS, mix(3.7, y, radio), { size: 0.5 });
        p.line([[X0 + LATE * MS, y - 1.3], [X0 + LATE * MS, y + 1.3]], 'danger', { width: 0.13 });
        p.label('too late', X0 + LATE * MS, y - 1.3, 'danger', 'down');
        balancer(p, 3.6, -4.4, 1.05, fall, fall < -60 ? 'dizzy' : 'happy');
        p.measure([X0, -0.95], [X0 + ms * MS, -0.95], '', 'signal');
        p.label(`${num(ms)} ms`, -5.2, -1.3, 'signal', 'down');
        p.label(`${num(1000 / ms)} looks a second`, -5.2, -2.7, 'signal', 'down');
      },
    },
    {
      say: 'A humanoid has one in every joint, with only {goal:short jobs} inside. Slow thinking runs elsewhere. In the game, add up the ms before you run it.',
      alt: 'A humanoid robot with a small fast blinking chip at each joint. Lines join them to one big slow chip beside it.',
      seconds: 6,
      still: 2.5,
      draw(p, t) {
        const wave = 0.8 * Math.sin((t / 6) * TAU * 2), right: [number, number] = [0.6, 1.8 + wave];
        p.floor(-4.3);
        robot(p, -2.4, -4.3, { size: 7.4, mood: 'happy', right, left: [-5.1, -1.9] });
        const joints: [number, number][] = [[-4, -0.25], [-0.8, -0.25], right, [-5.1, -1.9], [-3.05, -2.4], [-1.75, -2.4]];
        joints.forEach(([x, y], i) => {
          const on = Math.floor(t * 12 + i * 0.7) % 2 === 0;
          p.box(x, y, 0.72, 0.72, { fill: 'rubber', round: 0.08 });
          p.disc(x, y, 0.19, { fill: on ? 'electric' : 'iron', thick: 0 });
        });
        p.line([[3.9, 0.2], [3.9, -3.2], [-1.4, -3.2], [-1.75, -2.75]], 'brass', { width: 0.08 });
        chip(p, 3.9, 1.2, 'big brain', { w: 3.2, h: 2, legs: 6 });
        p.disc(5.1, 1.8, 0.16, { fill: during(t % 3, 0, 0.6, 0.1) > 0.5 ? 'electric' : 'iron', thick: 0 });
        p.label('10 thoughts a second', 3.8, 2.6, 'signal', 'up');
        p.label('1000 looks a second', 3.8, -1.7, 'goal', 'down');
      },
    },
  ],
  live: {
    formula: 't_loop = t_1 + t_2 + t_3',
    say: ({ t_loop, plan, over }) => (over ? 'All five programs ran.' : plan ? 'It only balances now. Add up A, B and C first.' : `${num(1 / t_loop)} looks a second. It needs ${1000 / LATE} at least.`),
  },
  won: ({ longest, camera }) => `Every program you ran took ${num(longest)} ms or less, so the chip looked at the lean at least ${Math.floor(1000 / longest)} times a second. And the camera still got up to ${num(camera)} ms for a sharp picture.`,
});
