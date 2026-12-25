import { clamp, defineLesson, ease, mix, num, robot, swing, wheel } from '@lesson';
import type { P, Pen } from '@lesson';
import { css, heat } from '../../viz/palette.ts';

const STIFF = 90, FULL = 1.1; // N/m of each feeler, and the push that is bright red, as in the game
const COLD = '#4a5270';
const glow = (push: number) => (push < 0.03 ? COLD : css(heat(push / FULL)));

/** How far a point is from a line of points. */
function away(x: number, y: number, line: readonly P[]): number {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], dx = bx - ax, dy = by - ay;
    const k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
    least = Math.min(least, Math.hypot(x - ax - k * dx, y - ay - k * dy));
  }
  return least;
}

/** A key in a square from -1 to 1: a ring to hold it, a shaft and two teeth. */
const BOW = Array.from({ length: 17 }, (_, i): P => [-0.42 + 0.36 * Math.cos((i / 8) * Math.PI), 0.36 * Math.sin((i / 8) * Math.PI)]);
const KEY: readonly (readonly P[])[] = [BOW, [[-0.06, 0], [0.8, 0]], [[0.78, 0], [0.78, -0.4]], [[0.4, 0], [0.4, -0.4]]];

/** The skin as the game shows it: one coloured tile for each feeler. */
function screen(p: Pen, x: number, y: number, size: number, n: number, push: (x: number, y: number) => number): void {
  const step = size / n;
  p.box(x, y, size + 0.3, size + 0.3, { fill: '#343b52', round: 0.15 });
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const u = ((c + 0.5) / n) * 2 - 1, v = 1 - ((r + 0.5) / n) * 2;
    p.box(x + (u * size) / 2, y + (v * size) / 2, step * 0.9, step * 0.9, { fill: glow(push(u, v)), round: 0.05, thick: 0 });
  }
}

// The second picture: a toy car from the side under the feelers. 1 mm is 0.09 units, feelers sit 13.5 mm apart, as in the game.
const MM = 0.09, GAP = 13.5 * MM, CAR = -3.2, TALL = 26;
const car = (mm: number) => { const a = Math.abs(mm); return a < 14 ? TALL : a < 24 ? TALL - (a - 14) * 0.7 : a < 45 ? TALL - 7 - (a - 24) * 0.12 : 0; };

export default defineLesson({
  symbols: {
    k: { name: 'stiffness', unit: 'N/m' },
    x: { name: 'dent', color: 'signal', unit: 'mm', times: 1000 },
    F: { name: 'push', color: 'force', unit: 'N', digits: 2 },
  },
  steps: [
    {
      say: 'When a robot\'s hand closes, its camera sees only fingers. It no longer knows what it is holding, or how. For that it needs a {goal:skin}.',
      alt: 'A robot looks at a big hand. The fingers close over a small thing, and it is hidden. A question mark appears.',
      seconds: 6,
      still: 4.6,
      draw(p, t) {
        const shut = ease(t, 1, 2.8) * (1 - ease(t, 5.5, 6)), at: P = [1.9, 0.3];
        p.floor(-4);
        robot(p, -3.7, -4, { size: 5.2, mood: shut > 0.8 ? 'worried' : 'calm', look: 0.9 });
        p.box(at[0], at[1], 4.6, 4.8, { fill: 'sky', round: 0.8 });
        p.box(at[0], at[1] - 3.3, 2, 2.4, { fill: 'graphite', round: 0.3 });
        p.at(...at, { scale: 1.6 }, () => {
          for (const line of KEY) p.line(line, 'brass', { width: 0.24 });
        });
        for (let i = 0; i < 4; i++) {
          const y = at[1] + 1.75 - i * 1.15, x = at[0] + 2.3, tip = mix(3.6, 0.2, ease(shut, i * 0.08, 0.76 + i * 0.08));
          p.bar([x, y], [mix(at[0] - 1.7, x + 1.2, tip / 3.6), y], 1.02, { fill: 'sky' });
        }
        if (shut > 0.95) p.text('?', at[0], at[1] + 0.05, { size: 2.2 });
      },
    },
    {
      say: 'This skin is a field of tiny feelers on springs. Press it on a toy car: the higher the car, the further a feeler goes in.',
      alt: 'Nine feelers in a pad, cut open. Pressed onto a toy car, the ones above its roof are pushed in most and turn red, the ones beside it stay blue.',
      seconds: 4,
      drag: { x: { label: 'Dent of the middle one', min: 0, max: 0.012, value: 0.002, step: 0.0005, at: ({ x }) => [5.1, CAR + (TALL + 27 - x * 1000) * MM] } },
      numbers: ({ x }) => ({ k: STIFF, F: STIFF * x }),
      formula: 'F = k * x',
      twice: 'Twice the {x:dent}: twice the {F:push}. So a dent can be read as a push.',
      draw(p, _, { x, F }) {
        // The pad comes down until the middle feeler, on the roof, is pushed in by x.
        const tips = TALL - x * 1000, pad = CAR + (tips + 27) * MM;
        p.floor(CAR);
        const roof: P[] = [];
        for (let mm = -45; mm <= 45; mm += 1.5) roof.push([mm * MM, CAR + car(mm) * MM]);
        p.shape([[-45 * MM, CAR + 0.5], ...roof, [45 * MM, CAR + 0.5]], { fill: 'brass' });
        for (const side of [-1, 1]) wheel(p, side * 27 * MM, CAR + 0.52, 0.52);
        p.box(0, pad, 9 * GAP, 1.1, { fill: 'shell', round: 0.2 });
        for (let i = -4; i <= 4; i++) {
          const dent = Math.max(0, car(i * 13.5) - tips), at = i * GAP, tip = CAR + (tips + dent) * MM, push = (STIFF * dent) / 1000;
          p.line([[at, tip + 0.2], [at, tip + 27 * MM + 0.7]], 'steel', { width: 0.2 });
          p.disc(at, tip + 0.22, 0.24, { fill: glow(push), thick: 0.04 });
          p.disc(at, tip + 27 * MM + 0.75, 0.3, { fill: glow(push), thick: 0.04 });
        }
        p.arrow(0, CAR + 2.2 - F * 1.3 - 0.1, 0, F * 1.3, 'force', { width: 0.34 });
        p.label(`${num(F, 2)} N`, 0.3, CAR + 1.3, 'force', 'right');
        p.label(`pushed in ${num(x * 1000, 1)} mm`, 0, pad + 1.5 + x * 1000 * MM, 'signal', 'up');
      },
    },
    {
      say: 'Seen from above, the pushes of all feelers make a picture. With few feelers it is a blob. With many, you can see a key.',
      alt: 'A square of coloured tiles. With 9 feelers there is only a blob, with 25 a rough shape, with 81 one can see a key.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const n = t < 2.2 ? 3 : t < 4.4 ? 5 : 9, size = 7.6, from = t < 2.2 ? 0 : t < 4.4 ? 2.2 : 4.4;
        const show = ease(t - from, 0, 0.5);
        p.mat();
        screen(p, 0, 0.4, size, n, (u, v) => {
          // The push on a feeler is the part of its tile that lies on the key.
          let on = 0;
          for (let i = 0; i < 25; i++) {
            const x = u + (((i % 5) - 2) / 5 / n) * 2, y = v + ((Math.floor(i / 5) - 2) / 5 / n) * 2;
            if (KEY.some((line) => away(x, y, line) < 0.14)) on++;
          }
          return show * Math.min(1, (on / 25) * 1.5) * FULL;
        });
        if (t > 6) p.at(0, 0.4, { scale: size / 2 }, () => p.fade(ease(t, 6, 6.6), () => { for (const line of KEY) p.line(line, 'white', { width: 0.045, dash: true }); }));
        p.label(`${n * n} feelers`, 0, -3.8, 'signal', 'down');
      },
    },
    {
      say: 'One number is not enough. Both things push with {F:12 N} in total, and only the picture tells the coin from the ring.',
      alt: 'Two pads are pressed onto a coin and onto a ring. Both have a total push of 12 newtons. The coin shows a filled circle, the ring a circle with a hole.',
      seconds: 6,
      still: 4,
      draw(p, t) {
        const down = ease(t, 0.6, 2) * (1 - ease(t, 5.4, 6)), n = 9;
        const coin = (u: number, v: number) => Math.hypot(u, v) < 0.72, ring = (u: number, v: number) => coin(u, v) && Math.hypot(u, v) > 0.42;
        p.mat();
        for (const [x, inside, name] of [[-3, coin, 'coin'], [3, ring, 'ring']] as const) {
          let on = 0;
          for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (inside(((c + 0.5) / n) * 2 - 1, ((r + 0.5) / n) * 2 - 1)) on++;
          screen(p, x, 1.1, 5, n, (u, v) => (inside(u, v) ? (down * 12) / on : 0));
          p.label(`total ${num(12 * down)} N`, x, -1.9, 'force', 'down');
          if (t > 2.2 && t < 5.5) p.label(`a ${name}`, x, 4, 'goal', 'up');
        }
      },
    },
    {
      say: 'With skin, a robot holds an egg without breaking it. In the game a blanket hides everything, so read the picture that the skin feels.',
      alt: 'Two robot fingers with skin close gently around an egg and lift it. Coloured tiles show where each finger touches.',
      seconds: 6,
      still: 3.6,
      draw(p, t) {
        const shut = ease(t, 0.4, 1.6) * (1 - ease(t, 5.4, 6)), up = 1.3 * ease(t, 1.9, 3) * (1 - ease(t, 4.2, 5.2)), y = -1.6 + up, x = 1.15 + 0.9 * (1 - shut);
        const egg = Array.from({ length: 40 }, (_, i): P => { const a = (i / 40) * 2 * Math.PI; return [1.3 * Math.cos(a) * (1 - 0.13 * Math.sin(a)), y + 1.7 * Math.sin(a)]; });
        p.floor(-3.4);
        p.box(0, y + 3.6, 6.4, 1, { fill: 'graphite', round: 0.3 });
        p.shape(egg, { fill: 'shell' });
        for (const side of [-1, 1]) {
          p.box(side * (x + 0.75), y + 1, 0.9, 5, { fill: 'sky', round: 0.4 });
          for (let i = 0; i < 9; i++) {
            const at = (i - 4) * 0.42, push = shut > 0.98 ? Math.max(0, 0.75 - 0.5 * at * at) * (0.9 + 0.1 * swing(t, 1)) : 0;
            p.box(side * (x + 0.18), y + at, 0.3, 0.36, { fill: glow(push), round: 0.06, thick: 0.03 });
          }
        }
        if (shut > 0.98) p.label('gentle: just enough', 0, -3.8, 'goal', 'down');
      },
    },
  ],
  live: {
    formula: 'F = k * x',
    say: ({ on }) => (on ? `${num(on)} of 81 feelers touch something.` : 'Nothing touches the skin now.'),
  },
  won: ({ presses, wrong, most }) => `You pressed ${num(presses)} times and took ${wrong ? 'one' : 'no'} wrong thing. No feeler knew more than its own push, {F:${num(most, 2)} N} at most, but 81 together draw a shape.`,
});
