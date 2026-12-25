import { axes, clamp, defineLesson, ease, mix, noise, num, rover, track } from '@lesson';
import type { P, Pen } from '@lesson';

const ROAD = -3;

/** A pin in the road: "the robot is here", says somebody. */
function pin(p: Pen, x: number, color: 'velocity' | 'signal' | 'goal', text: string, height: number): void {
  p.line([[x, ROAD], [x, ROAD + height]], color, { width: 0.12 });
  p.disc(x, ROAD + height, 0.24, { fill: color, thick: 0.04 });
  p.label(text, x, ROAD + height + 0.15, color, 'up');
}
/** The best guess: a green ghost of the rover, as in the game. */
const ghost = (p: Pen, x: number, alpha = 0.55) => p.fade(alpha, () => rover(p, x, ROAD, { size: 3, fill: 'goal' }));

// What the filter does with 80 GPS dots, for any trust. Metres off the true place.
const DOTS = 80, GAP = 1 / 8, CREEP = 0.08, SPREAD = 0.2;
function track80(trust: number): { misses: P[]; typical: number } {
  let off = 0, sum = 0;
  const misses: P[] = [[0, 0]];
  for (let i = 0; i < DOTS; i++) {
    off += CREEP * GAP;
    off += trust * (SPREAD * noise(i, 4) - off);
    sum += off * off;
    misses.push([(i + 1) * GAP, off * 100]);
  }
  return { misses, typical: Math.sqrt(sum / DOTS) };
}

const bell = (x: number, middle: number, spread: number) => Math.exp(-((x - middle) ** 2) / (2 * spread ** 2)) / spread;

export default defineLesson({
  symbols: {
    x: { name: 'best guess', color: 'goal', unit: 'm', digits: 2 },
    p: { name: 'prediction', color: 'velocity', unit: 'm', digits: 2 },
    z: { name: 'GPS', color: 'signal', unit: 'm', digits: 2 },
    K: { name: 'trust', color: 'player', unit: '%', times: 100 },
    gap: { name: 'gap to the dot', color: 'signal', unit: 'cm', times: 100 },
    fix: { name: 'correction', color: 'goal', unit: 'cm', times: 100 },
  },

  steps: [
    {
      say: 'A delivery robot must know where it is. Its {p:wheel count} is smooth but slowly drifts away. The {z:GPS} does not drift, but it jumps.',
      alt: 'A rover drives along a road. A blue pin, the wheel count, slides further and further ahead of it. Dark GPS dots jump around the rover.',
      seconds: 8,
      still: 6.5,
      draw(p, t) {
        const at = -4.2 + 0.85 * t, count = at + 0.32 * t;
        p.floor(ROAD);
        rover(p, at, ROAD, { size: 3 });
        const last = Math.floor(t * 4);
        for (let i = Math.max(0, last - 9); i <= last; i++) {
          const born = i / 4, x = clamp(-4.2 + 0.85 * born + noise(i, 11), -5.6, 5.6), fresh = 1 - (last - i) / 10;
          p.fade(fresh, () => p.disc(x, 1.6 + 1.1 * (1 - ease(t, born, born + 0.12)), 0.14 + 0.12 * fresh, { fill: 'signal', thick: 0.03 }));
          if (i === last) p.label('GPS', x, 1.9, 'signal', 'up');
        }
        pin(p, count, 'velocity', 'wheel count', 3.6);
        p.text('?', at, ROAD + 3.1, { size: 1 });
      },
    },
    {
      say: 'First {p:predict}: move the guess as far as the wheels rolled. Then {x:correct}: when a {z:GPS} dot lands, go part of the way to it.',
      alt: 'A green ghost rover slides forward with the wheels. A GPS dot lands further ahead. The ghost moves a quarter of the way towards it.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const from = -3.8, guess = track(t, [[0.6, from], [2.4, -0.6], [4.8, -0.6], [5.9, 0.4]]), dot = 3.4, dotY = mix(4.5, 1.2, ease(t, 3, 3.5) ** 2);
        p.floor(ROAD);
        ghost(p, guess, 0.85);
        p.label('best guess', guess, ROAD - 0.35, 'goal', 'down');
        if (t < 3) p.arrow(from, ROAD + 3.2, Math.max(0.001, guess - from), 0, 'velocity', { width: 0.3, alpha: 1 - ease(t, 2.7, 3) });
        if (t > 0.9 && t < 2.8) p.label('1. predict', (from + guess) / 2, ROAD + 3.5, 'velocity');
        if (t > 3) {
          p.disc(dot, dotY, 0.3, { fill: 'signal' });
          p.label('GPS', dot, dotY + 0.3, 'signal');
        }
        if (t > 3.7) {
          p.fade(ease(t, 3.7, 4), () => p.line([[-0.6, 1.2], [dot - 0.4, 1.2]], 'signal', { width: 0.07, dash: true }));
          p.arrow(-0.6, 1.2, Math.max(0.001, guess + 0.6), 0, 'goal', { width: 0.34 });
          if (t > 4.6) p.label('2. correct: a quarter of the gap', 0.2, 0.9, 'goal', 'down');
        }
      },
    },
    {
      say: 'Trust only the wheels, and the guess drifts off. Trust only the GPS, and it shakes. Find the calm place in between.',
      alt: 'A graph of how far the best guess is off over ten seconds, with the jumping GPS dots. With no trust in GPS the line drifts away, with full trust it jumps like the dots, in between it stays near zero.',
      seconds: 10,
      still: 9.9,
      drag: { K: { label: 'Trust in the GPS', min: 0, max: 1, value: 1, step: 0.01, at: ({ K }) => [mix(-3.6, 3.6, K), -4.1] } },
      draw(p, t, { K }) {
        const { misses, typical } = track80(K), graph = axes(p, { x: 0, y: 1, w: 11.4, h: 7.2, from: [0, -50], to: [10, 50], names: ['time', 'cm off'], marksY: [-40, 0, 40] });
        graph.band(-10, 10);
        for (let i = 0; i < DOTS; i++) graph.dot((i + 1) * GAP, clamp(SPREAD * 100 * noise(i, 4), -48, 48), 'signal', 0.07);
        const line = misses.map(([a, b]): P => [a, clamp(b, -50, 50)]);
        graph.line(line, 'goal', { width: 0.13 });
        const [x, y] = graph.at(...line[Math.min(DOTS, Math.floor(t / GAP))]);
        p.disc(x, y, 0.2, { fill: 'goal' });
        p.label(`usually ${num(typical * 100)} cm off`, 0, 3.6, typical < 0.1 ? 'goal' : 'danger', 'up');
        p.line([[-3.6, -4.1], [3.6, -4.1]], '#aab4c8', { width: 0.2 });
        p.label('wheels', -4.1, -4.1, 'velocity', 'left');
        p.label('GPS', 4.1, -4.1, 'signal', 'right');
      },
    },
    {
      say: 'The gap runs from the {p:prediction} to the {z:GPS} dot. The {K:trust} says how much of that gap the guess should close.',
      alt: 'A ruler. The prediction is at 2.00 metres and the GPS dot at 2.40. With 25 percent trust the best guess moves to 2.10, with 50 percent to 2.20.',
      seconds: 8,
      still: 6.6,
      formula: 'x = p + K * (z - p)',
      twice: 'Twice the {K:trust}: twice as big a step towards the dot. 100 % would believe the GPS alone.',
      numbers: (_, t) => {
        const K = mix(0.25, 0.5, ease(t, 3.4, 4.6) - ease(t, 7.4, 7.9));
        return { p: 2, z: 2.4, K, x: 2 + K * 0.4 };
      },
      draw(p, _, { x, K }) {
        const at = (metres: number) => -4.4 + (metres - 1.95) * 18, a = at(2), b = at(2.4), top = 0.9;
        p.floor(-1.6);
        for (let i = 0; i <= 10; i++) {
          const m = 1.95 + i * 0.05, long = i % 2 === 1;
          p.line([[at(m), -1.6], [at(m), long ? -2.2 : -1.95]], 'white', { width: 0.06 });
          if (long) p.text(`${m.toFixed(1)} m`, at(m), -2.6, { size: 0.42 });
        }
        p.box((a + b) / 2, top, b - a, 0.8, { fill: 'white', round: 0.1 });
        const go = Math.max(0.01, (b - a) * K);
        p.box(a + go / 2, top, go, 0.8, { fill: 'player', round: 0.1, thick: 0 });
        p.text(`${Math.round(K * 100)} %`, a + go / 2, top, { size: 0.5 });
        p.line([[a, -1.6], [a, 2.4]], 'velocity', { width: 0.12 });
        p.line([[b, -1.6], [b, 2.4]], 'signal', { width: 0.12 });
        p.disc(b, 2.4, 0.26, { fill: 'signal' });
        p.disc(a, 2.4, 0.26, { fill: 'velocity' });
        p.label('prediction', a, 2.6, 'velocity');
        p.label('GPS', b, 2.6, 'signal');
        p.line([[at(x), -1.6], [at(x), top - 0.5]], 'goal', { width: 0.16 });
        p.disc(at(x), -1.6, 0.32, { fill: 'goal' });
        p.label('best guess', at(x), -3, 'goal', 'down');
      },
    },
    {
      say: 'A narrow hill is a sure sensor, a wide hill a noisy one. The {x:best guess} stays near the narrow one. In the game, you are the filter.',
      alt: 'Two hills show where the wheels and the GPS believe the robot is. In a storm the GPS hill gets wide, on ice the wheel hill does. The green best guess always moves to the narrow hill, and is sharper than both.',
      seconds: 9,
      still: 2,
      draw(p, t) {
        const ice = ease(t, 3.6, 4.8) - ease(t, 8, 9), a = mix(0.55, 1.5, ice), b = mix(1.5, 0.55, ice), left = -1.7, right = 1.7, K = a ** 2 / (a ** 2 + b ** 2), best = mix(left, right, K), sharp = Math.sqrt((a * a * b * b) / (a * a + b * b));
        const base = -3, tall = 2.6, hill = (middle: number, spread: number): P[] => Array.from({ length: 61 }, (_, i): P => [-5.7 + i * 0.19, base + tall * bell(-5.7 + i * 0.19, middle, spread)]);
        p.floor(base);
        for (const [middle, spread, color] of [[left, a, 'velocity'], [right, b, 'signal'], [best, sharp, 'goal']] as const) {
          const points = hill(middle, spread);
          p.area([[-5.7, base], ...points, [5.7, base]], color, color === 'goal' ? 0.35 : 0.16);
          p.line(points, color, { width: color === 'goal' ? 0.16 : 0.1 });
        }
        p.label('wheels', left - a * 0.7, base + (tall / a) * 0.72, 'velocity', 'left');
        p.label('GPS', right + b * 0.7, base + (tall / b) * 0.72, 'signal', 'right');
        p.label('best guess', best, base + tall / sharp, 'goal', 'up');
        p.label(ice < 0.5 ? 'Storm: the GPS jumps' : 'Ice: the wheels slip', 0, 3.4, ice < 0.5 ? 'signal' : 'velocity');
      },
    },
  ],

  live: {
    formula: 'K * gap = fix',
    every: 0.5,
    say: () => 'Give less trust to the one that is noisy now.',
  },
  won: ({ storm, ice }) => `You trusted the GPS {K:${num(storm * 100)} %} in the storm and {K:${num(ice * 100)} %} on ice, so the noisy one always counted less. A Kalman filter works this out for every reading.`,
});
