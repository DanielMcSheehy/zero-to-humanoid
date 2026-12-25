import { axes, clamp, cross, defineLesson, ease, mix, num, robot, TAU, tick, track } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

const STIFF = 2500; // N/m, a rather stiff arm that holds a height
const GAIN = 12; // per second: the force controller of the game
const WANTED = 8; // N

/** The hand from the side: it comes down from above and presses with its round rubber palm. `y` is the lowest point. */
function palm(p: Pen, x: number, y: number, fill: Paint = 'rubber', top = 14, size = 1): void {
  p.bleed(() => p.bar([x, y + 1.1 * size], [x, Math.max(y + 2.2 * size, top)], 0.55 * size, { fill: 'sky' }));
  p.at(x, y, { scale: size }, () => {
    p.box(0, 1.35, 1, 0.45, { fill: 'graphite', round: 0.1 });
    p.disc(0, 0.6, 0.6, { fill });
  });
}
function egg(p: Pen, x: number, y: number, cracked: boolean): void {
  const at = (a: number, k = 1): P => [x + 0.82 * k * Math.cos(a), y + 1.05 + (Math.sin(a) > 0 ? 1.15 : 1.05) * k * Math.sin(a)];
  if (!cracked) return p.shape(Array.from({ length: 40 }, (_, i) => at((i / 40) * TAU)), { fill: 'card' });
  p.shape([[x - 1.9, y + 0.02], [x - 1.2, y + 0.24], [x + 1.3, y + 0.24], [x + 2, y + 0.02]], { fill: '#fff8e4', round: 0.1, thick: 0.03 });
  p.disc(x + 1, y + 0.36, 0.42, { fill: 'brass', thick: 0.05 });
  const teeth: P[] = Array.from({ length: 7 }, (_, i): P => [x + 0.82 - (i * 1.64) / 6, y + (i % 2 ? 0.62 : 0.95)]);
  p.shape([...teeth, ...Array.from({ length: 13 }, (_, i) => at(Math.PI + (i / 12) * Math.PI))], { fill: 'card' });
}

/** The felt push of step 3, in real seconds: it starts too light, then the back rises by 3 mm in no time. */
const RISE = 0.62;
const felt = (s: number) => (s < RISE ? WANTED - 7 * Math.exp(-GAIN * s) : WANTED + (6.5 - 7 * Math.exp(-GAIN * RISE)) * Math.exp(-GAIN * (s - RISE)));

export default defineLesson({
  symbols: {
    c: { name: 'correction', unit: 'N/s' },
    K: { name: 'gain', unit: '/s' },
    w: { name: 'wanted push', color: 'goal', unit: 'N' },
    F: { name: 'felt push', color: 'force', unit: 'N', digits: 1 },
    h: { name: 'height', color: 'signal', unit: 'cm', digits: 1, times: 100 },
  },
  steps: [
    {
      say: 'A robot that only knows {h:height} cannot touch an egg gently. 3 mm too high, and its hand feels nothing. 3 mm too low, and the egg breaks.',
      alt: 'A hand comes down to an egg and stops just above it: nothing is touched. It goes up, comes down a little lower, and the egg breaks.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const G = -4.1, top = G + 2.2 * 1.9, y = track(t, [[0.3, 2.2], [1.6, top + 0.22], [3, top + 0.22], [3.8, 2.2], [4.6, 2.2], [5.3, top - 0.6]]), broken = t > 5.02;
        p.floor(G);
        p.at(-1.9, G, { scale: 1.9 }, () => egg(p, 0, 0, broken));
        palm(p, -1.9, y, 'rubber', 14, 1.5);
        if (t > 1.6 && t < 3.2) {
          p.measure([-0.4, top], [-0.4, top + 0.22], '3 mm too high', 'signal', { side: 'right' });
          p.label('0 N', -3.2, top + 0.9, 'force', 'left');
        }
        if (broken) {
          p.arrow(-3.8, 1.2, 0, -2.4, 'force', { width: 0.4 });
          p.label('far too much', -3.8, 1.3, 'force', 'up');
          p.label('3 mm too low', -0.2, 0.4, 'signal', 'right');
        }
        robot(p, 3.9, G, { size: 5.2, mood: broken ? 'dizzy' : 'calm', look: -0.8 });
      },
    },
    {
      say: 'Lift the back and let it sink. The left hand holds its {h:height}, the right hand holds its {F:push}.',
      alt: 'Two hands on one soft back. When the back rises, the left hand stays and its push shoots up. When it sinks, the left hand loses touch. The right hand rides along with 8 newtons.',
      seconds: 4,
      still: 2,
      drag: { h: { label: 'Height of the back', min: -0.012, max: 0.012, value: 0.009, step: 0.001, at: ({ h }) => [0, -1.9 + 90 * h] } },
      numbers: ({ h }) => ({ F: Math.max(0, WANTED + STIFF * h) }),
      draw(p, t, { h, F }) {
        const M = 90, y = -1.9 + h * M, rest = -1.9, throb = 1 + 0.03 * Math.sin((t / 4) * 3 * TAU);
        // The back gives way a little under each hand; the left hand stays at its height.
        const left = F > 0 ? Math.min(y - 0.08, rest - 0.1) : rest - 0.1, dent = (x: number, at: number, deep: number) => deep * Math.exp(-((x - at) ** 2) / 0.5);
        const back = Array.from({ length: 61 }, (_, i): P => { const x = -6.6 + i * 0.22; return [x, y - dent(x, -3, Math.max(0, y - left)) - dent(x, 3, 0.1)]; });
        p.floor(-4.4);
        p.bleed(() => p.shape([[-6.6, -4.4], ...back, [6.6, -4.4]], { fill: 'card' }));
        p.line([[-5.6, rest], [5.6, rest]], 'signal', { width: 0.05, dash: true, alpha: 0.6 });
        palm(p, -3, left);
        palm(p, 3, y - 0.1);
        for (const [x, push, foot, name] of [[-3, F, left, 'holds its height'], [3, WANTED, y - 0.1, 'holds its push']] as const) {
          p.arrow(x - 1.25, foot + 0.4 + push * 0.09, 0, -push * 0.09 * throb, 'force', { width: 0.34 });
          p.label(push > 0 ? `${num(push)} N` : 'no touch', x - 1.25, foot + 0.55 + push * 0.09, push > 25 || push === 0 ? 'danger' : 'force', 'up');
          p.label(name, x, -3.6, x < 0 ? 'signal' : 'force', 'down');
        }
      },
    },
    {
      say: 'The right hand feels its {F:push}, compares it with the {w:wanted} one, and presses a bit more or less, many times a second.',
      alt: 'A graph of the felt push. It starts far below the green line and closes in, first fast, then slowly. When the back rises the push jumps above the line and sinks back to it.',
      seconds: 10,
      still: 1.6,
      formula: 'c = K * (w - F)',
      twice: 'Twice the gap to the {w:wanted push}: twice as fast a correction. No gap, no correction.',
      numbers(_, t) {
        const F = felt(clamp((t - 0.6) / 7.4, 0, 1.25));
        return { K: GAIN, w: WANTED, F, c: GAIN * (WANTED - F) };
      },
      draw(p, t, { F, w }) {
        const s = clamp((t - 0.6) / 7.4, 0, 1.25), up = 0.35 * ease(s, RISE - 0.015, RISE + 0.015), gap = w - F, base = 0.5;
        p.floor(-4.6);
        p.bleed(() => p.shape([[-6.6, -0.9], [-6.6, base + up - 0.3], [-3.2, base + up], [6.6, base + up - 0.9], [6.6, -0.9]], { fill: 'card', round: 0.2 }));
        const lift = 0.1 * clamp(gap / 7, -1, 1), y = base + up - 0.12 + lift;
        palm(p, -3.2, y);
        p.arrow(-4.6, y + 0.3 + F * 0.13, 0, -F * 0.13, 'force', { width: 0.34 });
        p.label(`${num(F, 1)} N`, -4.6, y + 0.45 + F * 0.13, 'force', 'up');
        if (Math.abs(gap) > 0.3) p.arrow(-1.9, y + 1.6, 0, -Math.sign(gap) * (0.5 + Math.abs(gap) * 0.17), 'velocity', { width: 0.3 });
        p.label(gap > 0.3 ? 'too light: press' : gap < -0.3 ? 'too hard: ease off' : 'just right', -1.2, y + 1.7, Math.abs(gap) > 0.3 ? 'velocity' : 'goal', 'right');
        const graph = axes(p, { x: 0, y: -2.75, w: 11.4, h: 4, from: [0, 0], to: [1.25, 16], names: ['time, s', 'push, N'], marksX: [0, 0.5, 1], marksY: [0, 8, 16] });
        graph.line([[0, w], [1.25, w]], 'goal', { width: 0.09, dash: true });
        graph.line(Array.from({ length: 121 }, (_, i): P => [(i / 120) * s, felt((i / 120) * s)]), 'force', { width: 0.14 });
        const [x, bottom] = graph.at(s, F), [, line] = graph.at(s, w);
        p.line([[x, bottom], [x, line]], 'velocity', { width: 0.14 });
        graph.dot(s, F, 'force');
      },
    },
    {
      say: 'In the air there is nothing to feel, so a hand that wants {F:push} sinks until it hits something. First it must go close by {h:height}.',
      alt: 'Two hands above a back. The left one switches to push control high in the air, races down and bangs into the back. The right one goes down gently and switches when it touches.',
      seconds: 8,
      still: 3.2,
      draw(p, t) {
        const y = -2, fall = clamp((t - 1) / 0.7) ** 2, hit = t > 1.7, left = mix(2, y - 0.1, fall) + (hit ? 0.5 * Math.exp(-3 * (t - 1.7)) * Math.abs(Math.sin(6 * (t - 1.7))) : 0);
        const right = mix(2, y - 0.08, ease(t, 1, 4.6)), on = t > 5;
        p.floor(-4.4);
        p.bleed(() => p.shape([[-6.6, -4.4], [-6.6, y - 0.5], [-3, y], [0, y + 0.15], [3, y], [6.6, y - 0.5], [6.6, -4.4]], { fill: 'card', round: 1 }));
        palm(p, -3, left);
        palm(p, 3, right);
        for (const [x, foot, force] of [[-3, left, t > 0.9], [3, right, on]] as const) p.label(force ? 'by push' : 'by height', x, foot + 2.5, force ? 'force' : 'signal', x < 0 ? 'left' : 'right');
        if (t > 1 && !hit) p.arrow(-1.7, left + 1.6, 0, -1.7, 'velocity', { width: 0.34 });
        if (t > 1.4 && t < 4.6) p.arrow(4.3, right + 1.1, 0, -0.6, 'velocity', { width: 0.24 });
        if (hit) p.fade(1 - ease(t, 3.8, 4.4), () => {
          for (let i = 0; i < 7; i++) {
            const a = (i / 6) * Math.PI, k = ease(t, 1.7, 2.1);
            p.line([[-3 + (0.8 + 0.3 * k) * Math.cos(a), y + 0.1 + (0.8 + 0.3 * k) * Math.sin(a)], [-3 + (1 + 0.9 * k) * Math.cos(a), y + 0.1 + (1 + 0.9 * k) * Math.sin(a)]], 'force', { width: 0.12 });
          }
        });
        if (hit) cross(p, -3, -3.4, t - 1.8, 0.5);
        if (on) {
          p.arrow(1.7, y + 1.1, 0, -1, 'force', { width: 0.3 });
          tick(p, 3, -3.4, t - 5.2, 0.5);
        }
      },
    },
    {
      say: 'Robots that sand, wipe or massage hold the {F:push} and let the {h:height} follow. In the game, a back breathes.',
      alt: 'A robot wipes along a wavy surface. The line of its height goes up and down like the surface, the line of its push stays flat.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const wave = (x: number) => -2.7 + 0.75 * Math.sin(x * 0.9) + 0.3 * Math.sin(x * 2.1 + 1), x = mix(-4.6, 3, ease(t, 0.3, 7.4)), y = wave(x) - 0.06;
        const done = Array.from({ length: 60 }, (_, i) => -4.6 + ((x + 4.6) * i) / 59);
        p.floor(-4.6);
        p.bleed(() => p.shape([[-6.6, -4.6], ...Array.from({ length: 61 }, (_, i): P => [-6.6 + i * 0.22, wave(-6.6 + i * 0.22)]), [6.6, -4.6]], { fill: 'stone' }));
        p.line(done.map((a): P => [a, wave(a) + 0.02]), 'mint', { width: 0.16 });
        p.box(-0.8, 3.3, 9.2, 2.6, { fill: 'white', round: 0.25 });
        p.line(done.map((a): P => [a, 3.8 + 0.5 * (wave(a) + 2.7)]), 'signal', { width: 0.13 });
        p.line(done.map((a): P => [a, 2.45]), 'force', { width: 0.16 });
        p.label('height', 3.9, 3.8, 'signal', 'right');
        p.label('push', 3.9, 2.45, 'force', 'right');
        p.box(-0.7, 1.35, 10.4, 0.26, { fill: 'steel', round: 0.1 });
        palm(p, x, y, 'mint', 1.6);
        p.box(x, 1.35, 1.1, 0.7, { fill: 'graphite', round: 0.14 });
        p.arrow(x - 1.1, y + 1.5, 0, -1.2, 'force', { width: 0.3 });
      },
    },
  ],
  live: {
    formula: 'c = K * (w - F)',
    every: 0.3,
    say: ({ need, rising }) => (need > 0 ? `This muscle needs {w:${num(need)} N}. The back ${rising ? 'rises' : 'sinks'}.` : 'Both muscles are green.'),
  },
  won: ({ ride, mean }) => `On the last muscle the hand went {h:${num(100 * ride, 1)} cm} up and down with the back, and still pushed with {F:${num(mean, 1)} N}. The height followed, the push held.`,
});
