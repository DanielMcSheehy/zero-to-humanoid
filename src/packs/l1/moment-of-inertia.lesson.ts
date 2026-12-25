import { clamp, DEG, defineLesson, motor, num, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';

const TWIST = 0.45; // N·m, both motors of the game
const ARM = 0.016; // kg·m², the arm of the game without a weight
const polar = (from: P, r: number, a: number): [number, number] => [from[0] + r * Math.cos(a), from[1] + r * Math.sin(a)];

/** A hammer from above. The hand is at 0, 0 and holds it `grip` units below its head. */
function hammer(p: Pen, grip: number): void {
  p.bar([0, grip - 4.1], [0, grip], 0.34, { fill: 'wood' });
  p.box(0, grip, 1.9, 0.85, { fill: 'iron', round: 0.14 });
  p.box(0.82, grip, 0.26, 0.98, { fill: 'steel', round: 0.08 });
}
/** The hand, and an arm that comes from below. */
function hand(p: Pen, x: number, y: number): void {
  p.bleed(() => p.bar([x, -7], [x, y - 0.9], 0.8, { fill: 'sky' }));
  p.disc(x, y - 0.75, 0.52, { fill: 'graphite' });
}

const S = 10; // units for a metre in the third step
const HUB: P = [0, -2.7];
const spin = (r: number) => TWIST / (ARM + r * r); // rad/s², for 1 kg

const TILE = 1.6, LEFT = -4.4, TOP = 3.3; // the fourth step: a tile is 10 cm wide

export default defineLesson({
  symbols: {
    I: { name: 'inertia', unit: 'kg·m²', digits: 3 },
    I_arm: { name: 'arm alone', unit: 'kg·m²', digits: 3 },
    m: { name: 'mass', unit: 'kg' },
    r: { name: 'distance', color: 'signal', unit: 'm', digits: 2 },
    T: { name: 'twist', color: 'torque', unit: 'N·m', digits: 2 },
  },

  steps: [
    {
      say: 'An arm with its weight far out is slow to start and hard to stop. A hammer is the same: held by its end, it hardly turns when you {T:twist} it.',
      alt: 'Two hands twist equal hammers to and fro. The hammer held at the end of its handle hardly turns. The one held close to its head turns far.',
      seconds: 6,
      still: 0.75,
      draw(p, t) {
        const beat = Math.sin((TAU * t) / 3), y = -1.6;
        p.mat();
        // Same twist, same rhythm: the angle goes with 1 / inertia, here 1 to 14. At each end the twist turns it back.
        for (const [x, grip, wide] of [[-3, 3.9, 0.05], [2.9, 0.6, 0.68]] as const) {
          hand(p, x, y);
          p.at(x, y, { turn: grip > 1 ? -wide * beat : Math.PI - wide * beat }, () => hammer(p, grip));
          p.box(x, y, 0.95, 0.62, { fill: 'graphite', round: 0.25 });
          p.twist(x, y, 1.25, (beat > 0 ? 65 : 115) * DEG, beat * 100 * DEG, 'torque', { width: 0.3 });
          p.label(grip > 1 ? 'held at the end' : 'held near the head', x, -3.6, 'signal', 'down');
        }
      },
    },
    {
      say: 'Twice as far out, a weight travels twice the {velocity:distance}, so it {force:pushes back} twice as hard, and on twice the {r:lever}. That makes 2 × 2 = 4.',
      alt: 'An arm with two equal weights speeds up. The outer weight travels twice as far as the inner one, and pushes back twice as hard, at twice the distance.',
      seconds: 7,
      still: 5,
      draw(p, t) {
        const hub: P = [-4.3, -3.2], a = 8 * DEG + 54 * DEG * clamp(t / 5) ** 2, near = 4, far = 8, start = 8 * DEG, gone = t < 5.05 ? 1 : 0.35;
        p.mat();
        p.line([hub, polar(hub, 8.4, start)], 'white', { width: 0.06, dash: true });
        for (const r of [near, far]) p.arc(...hub, r, start, Math.max(a, start + 0.002), 'velocity', { width: 0.26 });
        p.bar(hub, polar(hub, 8.3, a), 0.34, { fill: 'steel' });
        motor(p, ...hub, 0.75, a);
        for (const [r, k] of [[near, 1], [far, 2]] as const) {
          const [x, y] = polar(hub, r, a);
          p.disc(x, y, 0.55, { fill: 'iron' });
          p.text('1 kg', x, y, { size: 0.36, color: 'white' });
          p.arrow(x + 0.55 * Math.sin(a), y - 0.55 * Math.cos(a), k * 0.85 * Math.sin(a), -k * 0.85 * Math.cos(a), 'force', { width: 0.32, alpha: gone });
        }
        if (t > 1.6) {
          p.label('distance × 1', ...polar(hub, near, start + (a - start) * 0.25), 'velocity', 'right');
          p.label('distance × 2', ...polar(hub, far, start + (a - start) * 0.25), 'velocity', 'right');
        }
        if (t > 3) p.label('push × 2', ...polar(hub, far - 0.5, a - 14 * DEG), 'force', 'left');
      },
    },
    {
      say: 'The motor and the 1 kg weight stay the same. Slide the weight and count the ghosts: there is one for every tenth of a second.',
      alt: 'A motor swings an arm with a weight through half a turn. Pale copies show it every tenth of a second: few when the weight is close in, many when it is far out.',
      seconds: 3,
      still: 2.6,
      drag: { r: { label: 'Distance of the weight', min: 0.07, max: 0.45, value: 0.42, step: 0.01, unit: 'm', digits: 2, at: ({ r }) => [HUB[0] + r * S, HUB[1]] } },
      numbers: ({ r }) => ({ half: Math.sqrt(TAU / spin(r)) }),
      draw(p, t, { r, half }) {
        const s = Math.min(half, Math.max(0, t - 0.3)), a = 0.5 * spin(r) * s * s, weight = (angle: number, how: { fill: 'iron' | 'white' }) => {
          p.bar(HUB, polar(HUB, 4.6, angle), 0.24, { fill: how.fill === 'white' ? 'white' : 'steel', thick: how.fill === 'white' ? 0 : 0.08 });
          p.disc(...polar(HUB, r * S, angle), 0.52, { fill: how.fill, thick: how.fill === 'white' ? 0 : 0.1 });
        };
        p.mat();
        for (let i = 0; i * 0.1 <= half; i++) p.fade(i * 0.1 <= s ? 0.62 : 0.24, () => weight(0.5 * spin(r) * (i * 0.1) ** 2, { fill: 'white' }));
        weight(a, { fill: 'iron' });
        motor(p, ...HUB, 0.62, a);
        if (s < half) p.twist(...HUB, 1.15, 20 * DEG, 130 * DEG, 'torque', { width: 0.28 });
        p.label(`half a turn: ${num(half, 1)} s`, 0, 3.4, 'signal', 'up');
        p.measure([HUB[0], HUB[1] - 1.1], [HUB[0] + r * S, HUB[1] - 1.1], `${num(r, 2)} m`, 'signal', { side: 'down' });
      },
    },
    {
      say: '{I:Inertia} is how hard an arm is to spin up. For 1 kg, draw a square as wide as the {r:distance} and count tiles.',
      alt: 'A weight slides out along an arm. Below it a square of tiles is as wide as the distance: 1, 4, 9, then 16 tiles.',
      seconds: 9,
      still: 7.6,
      formula: 'I = m * r^2',
      twice: 'Twice the {r:distance}: four times the {I:inertia}. Twice the {m:mass}: only twice.',
      numbers: (_, t) => {
        const r = track(t, [[0.6, 0.1], [1.2, 0.2], [2.8, 0.2], [3.4, 0.3], [5, 0.3], [5.6, 0.4], [8.3, 0.4], [8.9, 0.1]]);
        return { m: 1, r, I: r * r };
      },
      draw(p, _, { r }) {
        const side = r * 10 * TILE, n = Math.ceil(r * 10 - 0.001), x = LEFT + side;
        p.mat();
        for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
          const w = Math.min(TILE, side - i * TILE), h = Math.min(TILE, side - k * TILE);
          if (w > 0.12 && h > 0.12) p.box(LEFT + i * TILE + w / 2, TOP - 0.3 - k * TILE - h / 2, w - 0.08, h - 0.08, { fill: i < 2 && k < 2 ? 'steel' : 'sky', round: 0.1, thick: 0.05 });
        }
        p.bar([LEFT, TOP], [LEFT + 4.4 * TILE, TOP], 0.3, { fill: 'steel' });
        motor(p, LEFT, TOP, 0.55, 0);
        p.disc(x, TOP, 0.62, { fill: 'iron' });
        p.text('1 kg', x, TOP, { size: 0.4, color: 'white' });
        p.measure([LEFT, TOP + 0.95], [x, TOP + 0.95], `${num(r, 2)} m`, 'signal');
        const tiles = r * r * 100;
        if (Math.abs(tiles - Math.round(tiles)) < 0.02) p.label(`${Math.round(tiles)} × 0.01 kg·m²`, x + 0.1, TOP - 0.3 - side / 2, 'signal', 'right');
      },
    },
    {
      say: 'This is why robots carry heavy motors close to the body. When you play, every kilogram has its square on the mat: compare before you swing.',
      alt: 'Two robot legs swing with the same twist. The one with its motor at the hip swings far and fast. The one with its motor at the foot hardly moves.',
      seconds: 5,
      still: 0.65,
      draw(p, t) {
        const beat = Math.sin((TAU * t) / 2.5), y = 2.5;
        p.floor(-4.3);
        for (const [x, at, wide] of [[-3, 0, 0.5], [3, 1, 0.08]] as const) {
          p.box(x, y + 1, 3, 2, { fill: 'shell', round: 0.35 });
          p.box(x, y + 1.15, 1.7, 0.8, { fill: 'mint', round: 0.2, thick: 0 });
          p.at(x, y, { turn: wide * beat }, () => {
            p.bar([0, 0], [0, -2.9], 0.62, { fill: 'sky' });
            p.bar([0, -2.9], [0, -5.4], 0.5, { fill: 'sky' });
            p.disc(0, -2.9, 0.36, { fill: 'graphite' });
            p.box(0.25, -5.7, 1.2, 0.5, { fill: 'rubber', round: 0.18 });
            motor(p, 0, at ? -4.7 : -0.1, 0.62, 0);
          });
          p.twist(x, y - 0.1, 1.45, (beat > 0 ? -40 : -140) * DEG, -beat * 100 * DEG, 'torque', { width: 0.3 });
          p.label(at ? 'motor at the foot' : 'motor at the hip', x, 4.4, at ? 'danger' : 'goal', 'up');
        }
      },
    },
  ],

  live: {
    formula: 'I = I_arm + m * r^2',
    say: ({ kg_a, a, kg_b, b, left }) => (left ? `Partner: ${kg_a} kg at ${num(a * 100)} cm${kg_b ? `, ${kg_b} kg at ${num(b * 100)} cm` : ''}.` : 'Three matches.'),
  },
  won: ({ m, mine, kg_a, a }) => `The partner’s ${kg_a} kg at ${num(a * 100)} cm: ${kg_a} × ${num(a, 2)}² = ${num(kg_a * a * a, 3)}. Your ${m} kg at ${num(mine * 100)} cm: ${m} × ${num(mine, 2)}² = ${num(m * mine * mine, 3)}. About the same {I:inertia}, so both arms turned alike.`,
});
