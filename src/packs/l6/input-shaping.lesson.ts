import { axes, clamp, DEG, defineLesson, during, ease, face, num, onAxes, robot, TAU } from '@lesson';
import type { Axes, P, Pen } from '@lesson';

// The crane of the game: every step is 0.28 m in 0.45 s.
const G = 9.81, HOP = 0.45, HALF = 0.28, DT = 0.005;
const moved = (t: number) => { const k = clamp(t / HOP); return HALF * k * k * (3 - 2 * k); };
const push = (t: number) => (t <= 0 || t >= HOP ? 0 : ((6 - (12 * t) / HOP) / HOP ** 2) * HALF);

/** The swing after one step, in radians, for a rope of `length` metres. Forwards is positive. */
function swingOf(length: number): (t: number) => number {
  const angles = [0];
  for (let i = 1, a = 0, w = 0; i < 2400; i++) angles.push((a += (w += ((-G * a - push(i * DT)) / length) * DT) * DT));
  return (t) => angles[Math.round(clamp(t / DT, 0, angles.length - 1))];
}
const ROPE = 0.7, swing = swingOf(ROPE), LONG_WAIT = Math.PI * Math.sqrt(ROPE / G);

/** The graph with step 2 on its lower edge. */
const SWING: Axes = { x: 0, y: -1.95, w: 11.6, h: 5.1, from: [0, -55], to: [5, 55], names: ['time', 'swing, cm'], marksY: [-40, 0, 40] };

interface Hang { rail: number; length: number; angle: number; size?: number; mood?: 'happy' | 'calm' | 'worried' | 'dizzy' }
/** The trolley on its rail, the rope and the crate. Returns the middle of the crate. */
function crane(p: Pen, x: number, { rail, length, angle, size = 1, mood = 'calm' }: Hang): [number, number] {
  const load: [number, number] = [x + length * Math.sin(angle), rail - length * Math.cos(angle)];
  p.line([[x, rail], load], 'graphite', { width: 0.09 });
  p.box(x, rail + 0.25, 1.7 * size, 0.8 * size, { fill: 'shell', round: 0.18 });
  face(p, x, rail + 0.25, 0.95 * size, mood);
  p.at(...load, { turn: angle, scale: size }, () => {
    p.box(0, 0, 1.4, 1.1, { fill: 'wood', round: 0.1 });
    for (const y of [-0.27, 0.27]) p.box(0, y, 1.4, 0.16, { fill: 'mint', round: 0, thick: 0 });
  });
  return load;
}
const rail = (p: Pen, y: number) => p.bleed(() => p.box(0, y + 0.25, 16, 0.26, { fill: 'steel', round: 0.1 }));

/** The way of a print head round two corners. With `ripple` it rings after each one. */
function printed(length: number, ripple: number): P[] {
  const side = 3.6, points: P[] = [];
  for (let s = 0; s <= length; s += 0.05) {
    const leg = Math.min(2, Math.floor(s / side)), d = s - leg * side, wave = leg === 0 ? 0 : ripple * Math.exp(-d / 1.1) * Math.sin(d * 7.5);
    points.push(leg === 0 ? [-side / 2, -side / 2 + d] : leg === 1 ? [-side / 2 + d, side / 2 + wave] : [side / 2 + wave, side / 2 - d]);
  }
  return points;
}

export default defineLesson({
  symbols: {
    s_1: { name: 'swing of step 1', color: 'velocity', unit: 'cm', times: 100 },
    s_2: { name: 'swing of step 2', color: 'energy', unit: 'cm', times: 100 },
    s: { name: 'swing you see', color: 'signal', unit: 'cm', times: 100 },
    t_wait: { name: 'half a swing', color: 'goal', unit: 's', digits: 2 },
    L: { name: 'rope length', color: 'signal', unit: 'm', digits: 2 },
    g: { name: 'gravity', unit: 'm/s²', digits: 2 },
  },
  steps: [
    {
      say: 'One quick move, and the crane has arrived. But its load swings on and on, and the robot has to wait before it can unload it.',
      alt: 'A crane carries a crate across in one move and stops. The crate keeps swinging above a robot that wants to take it.',
      seconds: 8,
      still: 5.1,
      draw(p, t) {
        const s = t - 0.8, x = -2.6 + 9.3 * moved(s), angle = 1.45 * swing(s);
        p.floor(-4.3);
        rail(p, 4);
        const [lx] = crane(p, x, { rail: 4, length: 4.2, angle, mood: s > 1.2 ? 'dizzy' : 'calm' });
        robot(p, 3.5, -4.3, { size: 3.7, mood: s > 1.2 ? 'worried' : 'happy', look: clamp((lx - 2) / 1.5, -1, 0.2), left: [2, -1.9], right: [4.8, -1.9] });
        p.box(0.02, -3.9, 2.3, 0.8, { fill: 'stone', round: 0.1 });
        if (s > 0.5) p.label(`crane has stood still for ${num(s - 0.45, 1)} s`, -2.4, -1.7, 'signal', 'down');
      },
    },
    {
      say: 'Cut the move into two steps. Each one starts {s_1:its own} {s_2:swing}, and the two add up. Shift step 2 until little is left.',
      alt: 'A crane makes two steps. A graph shows the blue swing of the first step, the pink swing of the second, and their dark sum. Half a swing apart, the dark line goes flat.',
      seconds: 5,
      still: 4.2,
      drag: { wait: { label: 'Step 2 comes after', min: 0.2, max: 1.7, value: 0.25, step: 0.05, unit: 's', digits: 2, at: ({ wait }) => [onAxes(SWING)(0.3 + wait, 0)[0], -4.35] } },
      numbers({ wait }, t) {
        const s_1 = ROPE * swing(t - 0.3), s_2 = ROPE * swing(t - 0.3 - wait);
        return { s_1, s_2, s: s_1 + s_2 };
      },
      formula: 's_1 + s_2 = s',
      draw(p, t, { wait, s }) {
        const one = (x: number) => 100 * ROPE * swing(x - 0.3), two = (x: number) => 100 * ROPE * swing(x - 0.3 - wait);
        p.floor(-10);
        rail(p, 4.1);
        crane(p, -1.4 + 4.6 * (moved(t - 0.3) + moved(t - 0.3 - wait)), { rail: 4.1, length: 2.9, angle: s / ROPE, size: 0.8 });
        const graph = axes(p, SWING);
        graph.curve(one, 'velocity', { width: 0.09 });
        graph.curve(two, 'energy', { width: 0.09 });
        graph.curve((x) => one(x) + two(x), 'signal', { width: 0.19, until: t });
        graph.dot(t, 100 * s, 'signal', 0.2);
        let left = 0;
        for (let x = 0; x < 2; x += 0.02) left = Math.max(left, Math.abs(one(0.8 + wait + x) + two(0.8 + wait + x)));
        p.label(`left over: ${num(left)} cm`, 4.4, 1.35, left < 12 ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'In slow motion: half a swing after step 1, the load runs ahead. The crane steps after it, and both stop together.',
      alt: 'In slow motion, the crane steps, the load lags behind and then swings ahead. The crane steps again, comes to rest right above the load, and the load hangs still.',
      seconds: 9,
      still: 4.9,
      draw(p, t) {
        const s = (t - 0.8) / 4.2, two = s - LONG_WAIT, x = -2.8 + 9.6 * (moved(s) + moved(two)), angle = swing(s) + swing(two), done = two > HOP;
        p.floor(-4.3);
        rail(p, 4);
        p.line([[2.58, 3.6], [2.58, -4.1]], 'goal', { width: 0.07, dash: true });
        // Where the load was, in equal times.
        for (let i = 0; i * 0.05 < s && i < 40; i++) {
          const b = i * 0.05, a = swing(b) + swing(b - LONG_WAIT);
          p.disc(-2.8 + 9.6 * (moved(b) + moved(b - LONG_WAIT)) + 5.4 * Math.sin(a), 4 - 5.4 * Math.cos(a) - 1, 0.07, { fill: 'signal', thick: 0 });
        }
        const [lx, ly] = crane(p, x, { rail: 4, length: 5.4, angle, size: 1.1, mood: done ? 'happy' : 'calm' });
        const now = (from: number, to: number) => during(t, from, to, 0.2), start = 0.8 + 4.2 * LONG_WAIT;
        p.fade(now(0.8, 2.6), () => { p.label('step 1', x, 3.4, 'velocity', 'right'); p.label('load lags behind', lx, ly - 1, 'signal', 'down'); });
        p.fade(now(3.1, start), () => p.label('load runs ahead', lx, ly - 1, 'signal', 'down'));
        p.fade(now(start, start + 1.7), () => p.label('step 2', x, 3.4, 'energy', 'left'));
        if (done) p.label('both still', lx, ly - 1, 'goal', 'down');
      },
    },
    {
      say: 'How long is {t_wait:half a swing}? A heavier load changes nothing. Only the {L:rope} counts, and a long one swings slowly.',
      alt: 'Two crates swing side by side, one on a short rope and one on a rope four times as long. A strip of time below each shows that the long one takes twice as long for half a swing.',
      seconds: 8.02,
      still: 4.35,
      numbers(_, t) {
        const L = t < 4.01 ? 0.25 : 1;
        return { L, g: G, t_wait: Math.PI * Math.sqrt(L / G) };
      },
      formula: 't_wait = pi * sqrt(L / g)',
      twice: 'Four times the {L:rope}: only twice the {t_wait:time}.',
      draw(p, t) {
        p.floor(-10);
        const all = [[-3, 0.25, t < 4.01], [2.4, 1, t >= 4.01]] as const;
        for (const [x, , mine] of all) if (mine) p.box(x, 0.65, 4.6, 7.2, { fill: 'white', round: 0.3, thick: 0 });
        rail(p, 4);
        for (const [x, L] of all) {
          const half = Math.PI * Math.sqrt(L / G), angle = 20 * DEG * Math.cos((TAU * t) / (2 * half)), long = 4.9 * L;
          const [lx, ly] = [x + long * Math.sin(angle), 3.6 - long * Math.cos(angle)];
          p.line([[x, 3.6], [lx, ly]], 'graphite', { width: 0.1 });
          p.disc(x, 3.75, 0.2, { fill: 'graphite' });
          p.at(lx, ly, { turn: angle, scale: 0.75 }, () => { p.box(0, 0, 1.4, 1.1, { fill: 'wood', round: 0.1 }); p.box(0, 0, 1.4, 0.2, { fill: 'mint', round: 0, thick: 0 }); });
          p.label(`${num(L, 2)} m`, x, -2.45, 'signal', 'up');
          // One block of the strip for every half swing.
          const y = x < 0 ? -3.35 : -4.3;
          p.box(0, y, 11.4, 0.66, { fill: 'white', round: 0.15 });
          for (let i = 0; i * half < t; i++) {
            const from = i * half, to = Math.min(t, from + half), w = (to - from) * 1.39;
            if (w > 0.08) p.box(-5.57 + from * 1.39 + w / 2, y, w - 0.06, 0.46, { fill: i % 2 ? 'mint' : 'goal', round: 0.08, thick: 0 });
            if (to - from > 0.49) p.text('½', -5.57 + (from + half / 2) * 1.39, y, { size: 0.4 });
          }
        }
      },
    },
    {
      say: '3D printers step like this to print sharp corners. In the game the {L:rope} changes and there is no clock, so watch the load swing.',
      alt: 'Two print heads each draw a line round two corners. The left one shakes after every corner and leaves ripples. The right one leaves a clean line.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        p.mat();
        const length = 10.6 * ease(t, 0.4, 6.6);
        for (const [x, ripple] of [[-3, 0.34], [3, 0]] as const) {
          p.at(x, 0.4, {}, () => {
            p.box(0, 0, 4.9, 4.9, { fill: 'graphite', round: 0.25 });
            const line = printed(length, ripple);
            if (line.length > 1) p.line(line, 'rose', { width: 0.26 });
            const [hx, hy] = line[line.length - 1];
            p.box(hx, hy + 0.25, 0.9, 1, { fill: 'shell', round: 0.14 });
            p.disc(hx, hy, 0.2, { fill: 'brass' });
          });
          p.label(ripple ? 'one jerk: ripples' : 'two small steps: clean', x, -2.7, ripple ? 'danger' : 'goal', 'down');
        }
      },
    },
  ],
  live: {
    formula: 's_1 + s_2 = s',
    say: ({ waiting }) => (waiting > 0.5 ? 'Which way does the load swing now?' : 'Two swings that point against each other cancel.'),
  },
  won: ({ last }) => `Four times you timed the second step so that its {s_2:swing} cancelled the {s_1:first} one. At the end only {s:${num(100 * last)} cm} were left.`,
});
