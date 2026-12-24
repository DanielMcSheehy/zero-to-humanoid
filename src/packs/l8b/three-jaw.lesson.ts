import { cross, DEG, defineLesson, ease, face, mix, num, robot, sweat, TAU, tick } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { disc } from './l8b-finger-pictures.ts';

// The brass wheel of the game: how heavy, how far off it lies, and full speed.
const MASS = 0.42, OFF = 0.009, FAST = 27;

const THREE = [90 * DEG, 210 * DEG, 330 * DEG], TWO = [0, 180 * DEG];

/** The hand from above. Every jaw stands `open` from the middle and points to it. */
function chuck(p: Pen, x: number, y: number, angles: readonly number[], open: number, { size = 3.9, turn = 0, wide = 0.7, fill = 'sky' as Paint } = {}, inside?: () => void): void {
  p.disc(x, y, size, { fill: 'graphite' });
  p.disc(x, y, size * 0.93, { fill: 'iron', thick: 0 });
  p.at(x, y, { turn }, () => {
    for (const a of angles) p.bar([0.5 * Math.cos(a), 0.5 * Math.sin(a)], [size * 0.86 * Math.cos(a), size * 0.86 * Math.sin(a)], 0.24, { fill: 'graphite', thick: 0 });
  });
  inside?.();
  p.at(x, y, { turn }, () => {
    for (const a of angles) p.box((open + 0.45) * Math.cos(a), (open + 0.45) * Math.sin(a), 0.9, wide, { fill, turn: a, round: 0.08 });
  });
  p.line([[x - 0.18, y], [x + 0.18, y]], 'white', { width: 0.06 });
  p.line([[x, y - 0.18], [x, y + 0.18]], 'white', { width: 0.06 });
}

/** Where jaws at `open` have pushed a round thing that first lay at `at`. No jaw pushes it any further than it must. */
function pushed(at: P, r: number, angles: readonly number[], open: number): [number, number] {
  let [x, y] = at;
  for (let round = 0; round < 40; round++) {
    for (const a of angles) {
      const over = x * Math.cos(a) + y * Math.sin(a) + r - open;
      if (over <= 0) continue;
      x -= over * Math.cos(a);
      y -= over * Math.sin(a);
    }
  }
  return [x, y];
}

const corners = (n: number, r: number, from = 0): P[] => Array.from({ length: n }, (_, i): P => [r * Math.cos(from + (i * TAU) / n), r * Math.sin(from + (i * TAU) / n)]);

export default defineLesson({
  symbols: {
    F: { name: 'shaking force', color: 'force', unit: 'N', digits: 1 },
    m: { name: 'mass', unit: 'kg', digits: 2 },
    e: { name: 'off centre', color: 'danger', unit: 'mm', digits: 1, times: 1000 },
    w: { name: 'turning speed', color: 'velocity', unit: 'rad/s', sign: 'ω' },
  },
  steps: [
    {
      say: 'This wheel is clamped a little {e:off the middle}. When it spins, its weight swings around and shakes the whole robot.',
      alt: 'A robot holds up a spinning wheel. The wheel sits off its axle, wobbles, and the robot shakes from side to side.',
      seconds: 6, still: 3.2,
      draw(p, t) {
        const turn = 2 * TAU * (t / 6) ** 1.6 * 2.5, k = ease(t, 0.3, 3), shake = 0.22 * k * Math.cos(turn), rise = 0.1 * k * Math.sin(turn), at: P = [0.2 + shake, 1.2 + rise], e = 0.55;
        p.floor(-4.2);
        robot(p, -3.4 + 0.6 * shake, -4.2, { size: 5, mood: k > 0.5 ? 'dizzy' : 'calm', look: 0.8, right: [at[0] - 1.1, at[1] - 0.3] });
        if (k > 0.5) sweat(p, -3.4, 0.2, t);
        p.bar([at[0] - 1.2, at[1]], at, 0.4, { fill: 'steel' });
        disc(p, at[0] + e * Math.cos(turn), at[1] + e * Math.sin(turn), 2.3, turn);
        p.disc(...at, 0.2, { fill: 'white' });
        p.arrow(at[0], at[1], 3.6 * k * Math.cos(turn), 3.2 * k * Math.sin(turn), 'force', { width: 0.32 });
        p.label('axle', at[0], at[1] - 0.1, 'signal', 'down');
        p.label('the pull goes round', 2.9, -3.3, 'force', 'down');
      },
    },
    {
      say: 'Two jaws push from left and right, so the wheel is centred that way. But nothing pushes it from front to back.',
      alt: 'From above, two jaws close on a wheel that lies off the middle. It slides to the middle from left to right, but stays too far to the back.',
      seconds: 6, still: 4.6,
      draw(p, t) {
        const r = 1.5, open = mix(2.9, r, ease(t, 0.8, 3) - ease(t, 5.4, 6)), at: P = [-0.9, 0.95], [x, y] = pushed(at, r, TWO, open);
        p.mat();
        chuck(p, 0, 0, TWO, open, { wide: 2.4 }, () => disc(p, x, y, r, 0.8));
        for (const side of [-1, 1]) p.arrow(side * (open + 2.4), 0, -side * 1.4, 0, 'force', { width: 0.3 });
        if (t > 3) p.measure([0, 0], [0, y], '9 mm off', 'danger', { side: 'right' });
        cross(p, 4.9, 3.7, t - 3.4, 0.6);
        if (t > 3 && t < 5.4) p.label('left to right: centred', -2.6, -3.9, 'goal', 'down');
      },
    },
    {
      say: 'Now close three jaws, all tied together. Whoever touches first pushes, until all three touch. That fits in one place only.',
      alt: 'Three jaws close from all around on a wheel that lies to one side. One jaw after the other touches and pushes it, until it sits exactly in the middle.',
      seconds: 3, still: 1.5,
      drag: { closed: { label: 'Close the jaws', min: 0, max: 1, value: 0.1, step: 0.05, unit: '%', times: 100, at: ({ o }) => [(o + 0.75) * Math.cos(-30 * DEG), (o + 0.75) * Math.sin(-30 * DEG)] } },
      numbers: ({ closed }) => {
        const o = 2.9 - 1.4 * closed, [x, y] = pushed([0.55, 1.05], 1.5, THREE, o);
        return { o, x, y, off: Math.hypot(x, y) };
      },
      draw(p, t, { o, x, y, off }) {
        const r = 1.5, there = off < 0.02;
        p.mat();
        chuck(p, 0, 0, THREE, o, {}, () => disc(p, x, y, r, 0.8));
        THREE.forEach((a) => {
          const touches = x * Math.cos(a) + y * Math.sin(a) + r > o - 0.01, beat = 0.12 * Math.sin((t / 3) * 2 * TAU);
          if (touches) p.arrow((o + 2.1 + beat) * Math.cos(a), (o + 2.1 + beat) * Math.sin(a), -1.5 * Math.cos(a), -1.5 * Math.sin(a), 'force', { width: 0.3 });
        });
        if (!there) p.line([[0, 0], [x, y]], 'danger', { width: 0.12 });
        p.disc(x, y, 0.13, { fill: there ? 'goal' : 'danger', thick: 0 });
        p.label(there ? 'in the middle' : `${num(off * 7.5)} mm off`, -3.9, -3.9, there ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'The {F:shake} grows with how far {e:off} the wheel sits, and with the {w:speed} times itself. In the middle there is none.',
      alt: 'A wheel spins slowly off centre with a short orange arrow, then twice as fast with an arrow four times as long. Then it sits in the middle, and the arrow is gone.',
      seconds: 9, still: 5.2,
      formula: 'F = m * e * w^2',
      twice: 'Twice as {w:fast}: four times the {F:shake}. Twice as far off: only twice.',
      numbers: (_, t) => {
        const w = t < 3 ? FAST / 2 : FAST, e = t < 6 ? OFF : 0;
        return { m: MASS, e, w, F: MASS * e * w * w };
      },
      draw(p, t, { e, w, F }) {
        const s = t % 3, turn = w * s * 0.14, x = -1.2, y = 0.5, off = e * 70, u = 1.35;
        p.mat();
        p.disc(x, y, 3.1, { fill: 'graphite' });
        disc(p, x + off * Math.cos(turn), y + off * Math.sin(turn), 2, turn);
        p.arrow(x, y, F * u * Math.cos(turn), F * u * Math.sin(turn), 'force', { width: 0.36 });
        p.disc(x, y, 0.16, { fill: 'white', thick: 0 });
        p.twist(x, y, 3.5, 200 * DEG, w * 3.6 * DEG, 'velocity', { width: 0.24 });
        p.line([[x, y], [x + off * Math.cos(turn), y + off * Math.sin(turn)]], 'danger', { width: 0.12 });
        p.label(['half speed', 'full speed', 'in the middle'][Math.min(2, Math.floor(t / 3))], -1.2, -3.4, t < 6 ? 'velocity' : 'goal', 'down');
        p.box(4.4, -3.4 + F * u * 0.75, 1, Math.max(0.12, F * u * 1.5), { fill: 'force', round: 0.06 });
        p.label(`${num(F, 1)} N`, 4.4, -3.4 + F * u * 1.5, 'force', 'up');
      },
    },
    {
      say: 'Right for anything round, and for six-sided nuts. Wrong for square bars. In the game: watch where the wheel moves as the jaws close.',
      alt: 'Three jaws close on a round wheel and on a six-sided nut, and hold both in the middle. On a square bar the third jaw finds only an edge, and it sits off the middle.',
      seconds: 9, still: 8.4,
      draw(p, t) {
        p.mat();
        (['round', 'nut', 'square'] as const).forEach((name, i) => {
          const s = t - 0.3 - i * 2.4, x = [-3.1, 3.1, 0][i], y = [2.1, 2.1, -2.5][i], k = ease(s, 0.3, 1.5), good = i < 2;
          const open = mix(1.75, good ? 1.05 : 1.306, k), at: [number, number] = good ? pushed([0.35 * (1 - 2 * i), 0.4], 1.05, THREE, open) : [0, mix(-0.3, 0.256, k)];
          chuck(p, x, y, THREE, open, { size: 2.25, wide: 0.45 }, () => {
            if (name === 'round') disc(p, x + at[0], y + at[1], 1.05, 0.8);
            else {
              p.at(x + at[0], y + at[1], {}, () => p.shape(name === 'nut' ? corners(6, 1.05 / Math.cos(30 * DEG), 0) : corners(4, 1.05 * Math.SQRT2, 45 * DEG), { fill: name === 'nut' ? 'steel' : 'wood', round: 0.06 }));
              if (name === 'nut') p.disc(x + at[0], y + at[1], 0.5, { fill: 'graphite', thick: 0 });
            }
          });
          p.text(name, [-4.9, 5.1, -3.4][i], [-0.4, -0.4, -3.7][i], { size: 0.5 });
          if (good) tick(p, x + (i ? 2.05 : -2.05), y + 1.8, s - 1.6, 0.45);
          else cross(p, x + 2.6, y + 1.4, s - 1.6, 0.45);
          face(p, x, y - 1.75, 0.4, s < 1.6 ? 'calm' : good ? 'happy' : 'worried');
        });
      },
    },
  ],
  live: { formula: 'F = m * e * w^2', every: 0.2, say: ({ jaws }) => (jaws > 2 ? 'Three jaws push from all around.' : 'Two jaws push from left and right only.') },
  won: ({ worst, m, w }) => `Three jaws pushed every wheel to the middle, at most ${num(worst * 1000, 1)} mm off. So nothing pulled at {w:${num(w)} rad/s}. With 9 mm {e:off centre} it would have been {F:${num(m * OFF * w * w, 1)} N}, round and round.`,
});
