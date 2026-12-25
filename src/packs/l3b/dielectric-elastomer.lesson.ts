import { chance, clamp, cross, defineLesson, during, ease, face, mix, num, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';

const FILM = 66 / 6 ** 2; // N/m for each kV², the film of the game
const RUBBER = '#eadfce';
const GROWS = 0.0158; // share of area that a side of the film gains for each kV², measured in the game

/** A charge: plus or minus. */
function charge(p: Pen, x: number, y: number, sign: 1 | -1, r = 0.27): void {
  p.disc(x, y, r, { fill: sign > 0 ? 'electric' : 'graphite', thick: 0.03 });
  p.line([[x - 0.55 * r, y], [x + 0.55 * r, y]], 'white', { width: 0.3 * r });
  if (sign > 0) p.line([[x, y - 0.55 * r], [x, y + 0.55 * r]], 'white', { width: 0.3 * r });
}

/** The film cut open: the same amount of rubber, `wide` times as wide and so as much thinner. */
function slab(p: Pen, x: number, y: number, w: number, h: number, wide: number, charges: number): void {
  const a = (w * wide) / 2, b = h / wide / 2;
  p.box(x, y, 2 * a, 2 * b, { fill: RUBBER, round: 0.12 });
  for (let i = 1; i < 8; i++) p.line([[x - a + (2 * a * i) / 8, y - b], [x - a + (2 * a * i) / 8, y + b]], '#b9ab95', { width: 0.05 });
  p.line([[x - a, y], [x + a, y]], '#b9ab95', { width: 0.05 });
  for (const s of [1, -1] as const) {
    p.bar([x - a, y + s * (b + 0.1)], [x + a, y + s * (b + 0.1)], 0.2, { fill: s > 0 ? 'electric' : 'graphite', thick: 0.03 });
    for (let i = 0; i < charges; i++) charge(p, x + 2 * a * ((i + 0.5) / charges - 0.5), y + s * (b + 0.48), s);
  }
}

/** The film from the front, with the eye at `dx` from the middle. `k` is how full of charge the left side is. */
function sheet(p: Pen, dx: number, k: number, half = 4.1): void {
  p.box(0, 0, 2 * half + 1, 2 * half + 1, { fill: 'shell', round: 0.3 });
  p.box(0, 0, 2 * half, 2 * half, { fill: RUBBER, round: 0, thick: 0 });
  const disc = 1.35, corner = (sx: number, sy: number): P => [dx + sx * 0.75 * disc, sy * 0.75 * disc];
  p.area([[-half, half], corner(-1, 1), corner(-1, -1), [-half, -half]], 'electric', 0.12 + 0.6 * k);
  // Threads printed on the film show where it stretches.
  for (let i = 1; i < 10; i++) {
    const u = -1 + i / 5, bend = (v: number): P => [u * half + dx * (1 - Math.abs(u)) * (1 - v * v), v * half];
    p.line(Array.from({ length: 13 }, (_, j) => bend(-1 + j / 6)), 'signal', { width: 0.045, alpha: 0.3 });
    p.line([[-half, u * half], [half, u * half]], 'signal', { width: 0.045, alpha: 0.3 });
  }
  p.disc(dx, 0, disc, { fill: 'graphite' });
  p.disc(dx, 0, 0.8 * disc, { fill: 'shell', thick: 0.04 });
  face(p, dx, 0, 1.5, k > 0.3 ? 'happy' : 'calm', dx);
}

/** The outline of a glass or rubber lens, `fat` wide in the middle. */
const lens = (x: number, high: number, fat: number): P[] => Array.from({ length: 40 }, (_, i) => [x + fat * Math.cos((i / 40) * TAU), high * Math.sin((i / 40) * TAU)]);

export default defineLesson({
  symbols: {
    V: { name: 'voltage', color: 'electric', unit: 'kV', digits: 1 },
    c: { name: 'film', digits: 1 },
    s: { name: 'spread', color: 'force', unit: 'N/m' },
  },
  steps: [
    {
      say: 'Some soft robots have rubber muscles that electric charge drives. Plus and minus {electric:charges} pull on each other, like a balloon and your hair.',
      alt: 'A robot with a tuft of hair. A balloon rubs over it, and when the balloon rises the hair stands up towards it.',
      seconds: 7,
      still: 4.8,
      draw(p, t) {
        const rub = during(t, 0.6, 2.8), up = ease(t, 2.8, 3.8) - ease(t, 6.2, 6.9), x = 0.2 + rub * 0.9 * Math.sin(t * 9), y = mix(0.45, 2.6, up), charged = ease(t, 0.8, 2.6) * (1 - ease(t, 6.2, 6.9));
        p.floor(-4.6);
        p.box(0, -4, 5.2, 1.2, { fill: 'shell', round: 0.5 });
        p.box(0, -3.1, 1.2, 0.8, { fill: 'graphite' });
        for (let i = 0; i < 17; i++) {
          const k = i / 8 - 1, root: P = [1.9 * k, -0.35 - 0.25 * k * k], side = Math.sign(k) || 1, wave = 0.12 * Math.sin(t * 5 + i);
          const lie: P = [root[0] + side * 1.1, root[1] - 0.25], stand: P = [mix(root[0], x, 0.45) + wave, 1.05 - 0.5 * Math.abs(k)];
          const tip: P = [mix(lie[0], stand[0], up), mix(lie[1], stand[1], up)], bow: P = [mix(root[0] + side * 0.4, root[0], up), mix(root[1] + 0.35, (root[1] + stand[1]) / 2, up)];
          p.line([root, [(root[0] + 2 * bow[0] + tip[0]) / 4, (root[1] + 2 * bow[1] + tip[1]) / 4], tip], '#7a4a2c', { width: 0.12 });
          if (i % 4 === 2 && charged > 0.5) charge(p, ...tip, 1, 0.24);
        }
        for (const s of [-1, 1]) p.box(s * 2.75, -1.6, 0.5, 1.1, { fill: 'graphite', round: 0.15 });
        p.box(0, -1.6, 5, 2.6, { fill: 'shell', round: 0.6 });
        face(p, 0, -1.65, 3.7, up > 0.5 ? 'happy' : 'calm', x * 0.5);
        p.line([[x, y + 0.2], [x + 1.6, 4.7]], 'graphite', { width: 0.06 });
        p.disc(x, y + 0.75, 1.25, { fill: 'rose' });
        for (let i = 0; i < 5; i++) if (charged > 0.2 * i) charge(p, x - 0.8 + 0.4 * i, y + 0.1 - 0.18 * (2 - Math.abs(i - 2)), -1, 0.22);
        if (up > 0.6) p.label('pull', x + 2.1, 1.2, 'force', 'right');
        if (up > 0.6) p.arrow(x + 1.75, 0.6, 0, 1.2, 'force', { width: 0.26 });
      },
    },
    {
      say: 'Put plus and minus on the two faces of a rubber film. They {force:squeeze} it thin, and the rubber can only escape sideways.',
      alt: 'A thick slab of rubber cut open. Plus charges gather on top and minus charges below. The slab gets thin and wide.',
      seconds: 7,
      still: 4.5,
      draw(p, t) {
        const k = ease(t, 1.6, 3.4) - ease(t, 5.8, 6.8), n = Math.round(7 * clamp((t - 0.4) / 1.2) * (1 - ease(t, 5.6, 6.6))), wide = 1 + 0.42 * k;
        p.mat();
        slab(p, 0, 0.3, 6.6, 2.6, wide, n);
        const b = 1.3 / wide;
        for (const x of [-1.9, 1.9]) for (const s of [1, -1]) p.arrow(x, 0.3 + s * (b + 2.4), 0, -s * 1.35 * k, 'force', { width: 0.36 });
        for (const s of [1, -1]) {
          p.line([[s * 3.3, -1.7], [s * 3.3, 2.3]], 'white', { width: 0.07, dash: true });
          p.arrow(s * 3.4, -2.6, s * 1.3 * k, 0, 'signal', { width: 0.3 });
        }
        p.label(k > 0.5 ? 'thinner, and wider' : 'rubber film, cut open', 0, -3.3, 'signal', 'down');
      },
    },
    {
      say: 'Pull the corner. The charge on both faces grows with the {V:voltage}, so the {s:spread} grows with its square.',
      alt: 'A square whose side is the voltage. Dragging its corner fills more tiles, and the film above gets wider and thinner.',
      drag: { V: { label: 'Voltage', min: 1, max: 5.4, value: 1.5, step: 0.1, at: ({ V }) => [-3.3 + 0.94 * V, -4.5 + 0.94 * V] } },
      numbers: ({ V }) => ({ c: FILM, s: FILM * V * V }),
      formula: 's = c * V^2',
      twice: 'Twice the {V:voltage}: four times the {s:spread}.',
      seconds: 3,
      draw(p, t, { V, s }) {
        const u = 0.94, x = -3.3, y = -4.5, side = V * u, grow = 1 + GROWS * V * V;
        p.mat();
        slab(p, 0, 3.2, 5.6, 1.05, grow, Math.round(2 * V));
        for (const d of [1, -1]) p.arrow(d * (2.8 * grow + 0.15), 3.2, d * (s * 0.024 + 0.05 * Math.sin(t * TAU / 1.5)), 0, 'force', { width: 0.34 });
        p.box(x + 2.7 * u, y + 2.7 * u, 5.4 * u + 0.2, 5.4 * u + 0.2, { fill: 'white', round: 0.1 });
        for (let i = 0; i < V - 0.01; i++) for (let j = 0; j < V - 0.01; j++) {
          const w = Math.min(1, V - i) * u, h = Math.min(1, V - j) * u;
          p.box(x + i * u + w / 2, y + j * u + h / 2, Math.max(0.02, w - 0.07), Math.max(0.02, h - 0.07), { fill: 'force', round: 0.06, thick: 0.03 });
        }
        p.measure([x, y], [x, y + side], `${num(V, 1)} kV`, 'electric', { off: 0.35, side: 'left' });
        p.label(`${num(V, 1)} × ${num(V, 1)} = ${num(V * V, 1)} tiles`, x + side + 0.2, y + 0.4, 'force', 'right');
      },
    },
    {
      say: 'Now hold the film in a frame and charge only its left side. That side grows, so it {force:pushes} the eye away.',
      alt: 'An eye in the middle of a square film. The left side fills with charge and gets bigger. The eye moves to the right, not to the left.',
      seconds: 7,
      still: 4,
      draw(p, t) {
        const k = ease(t, 1, 3) - ease(t, 5.6, 6.8), dx = 1.05 * k;
        p.mat();
        sheet(p, dx, k);
        if (k > 0.1) p.arrow(dx - 1.45 - 1.7 * k, 0, 1.6 * k, 0, 'force', { width: 0.4 });
        p.line([[0, -4], [0, -2.6]], 'signal', { width: 0.08, dash: true });
        if (k > 0.3) p.measure([0, -3], [dx, -3], '', 'signal');
        if (k > 0.3) p.label('grows', -2.8, 2.4, 'electric', 'up');
        if (k > 0.6) cross(p, -2.6, -2.2, t - 2.6, 0.36);
        if (k > 0.6) p.label('not pulled here', -2.6, -2.7, 'danger', 'down');
      },
    },
    {
      say: 'Soft lenses focus like this, without a sound. When you play, watch the {V:voltage}: too much burns a hole in the film.',
      alt: 'Rays of light go through a soft lens. As the film around it grows, the lens gets fat and the rays meet exactly on the sensor.',
      seconds: 8,
      still: 4,
      draw(p, t) {
        const k = track(t, [[0, 0], [1, 0], [3.4, 1], [6, 1], [7.4, 0]]), X = -1.2, fat = mix(0.55, 1.1, k), high = mix(3, 2.6, k), sensor = 4.2, focus = X + mix(9.5, sensor - X, k);
        p.mat();
        for (const y of [-1.8, -0.9, 0, 0.9, 1.8]) {
          const at = y * (1 - (sensor - X) / (focus - X));
          p.line([[-5.6, y], [X, y], [sensor, at]], '#ffe9a8', { width: 0.13 });
        }
        for (const s of [1, -1]) {
          p.shape([[X - 0.28, s * high], [X + 0.28, s * high], [X + 0.28, s * 4.1], [X - 0.28, s * 4.1]], { fill: RUBBER, round: 0.05 });
          p.area([[X - 0.28, s * high], [X + 0.28, s * high], [X + 0.28, s * 4.1], [X - 0.28, s * 4.1]], 'electric', 0.15 + 0.75 * k);
          p.box(X, s * 4.25, 1.4, 0.4, { fill: 'graphite' });
          p.arrow(X + 0.8, s * 3.9, 0, -s * 1.1 * k, 'force', { width: 0.28 });
        }
        p.shape(lens(X, high, fat), { fill: '#cfe4f5' });
        p.box(sensor + 0.2, 0, 0.4, 6.4, { fill: 'graphite' });
        const blur = 1.8 * Math.abs(1 - (sensor - X) / (focus - X));
        p.bar([sensor, -blur], [sensor, blur], 0.24, { fill: k > 0.95 ? 'goal' : '#ffe9a8', thick: 0.02 });
        for (let i = 0; i < 9; i++) p.disc(-5.4 + ((t * 1.6 + i * 1.13 + chance(i)) % 4), -1.8 + 0.9 * (i % 5), 0.09, { fill: 'white', thick: 0 });
        p.label(k > 0.9 ? 'sharp' : 'blurred', sensor - 0.2, -3.6, k > 0.9 ? 'goal' : 'danger', 'left');
        p.label('film', X - 0.4, 3.4, 'electric', 'left');
      },
    },
  ],
  live: { formula: 's = c * V^2' },
  won: ({ most, kv }) => `Your strongest charge was {V:${num(kv, 1)} kV}: a {s:spread} of ${num(most)} N/m. At half that voltage the film would have spread with only ${num(most / 4)} N/m.`,
});
