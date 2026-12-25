import { axes, clamp, cross, DEG, defineLesson, ease, face, mix, num, robot, sweat, swing, TAU, tick, track, wheel } from '@lesson';
import type { P, Pen } from '@lesson';

const G = 9.81, R = 0.075, SHIFT = 0.13; // m/s², metres: the wheels and the shelf of the game
const PARCEL = 0.35, MASS = 2.95; // kg
const HIGH = 0.194; // metres from the axle up to the centre of mass

/** Two kinds of a broom on a hand: x of the hand, its speed-up and the tilt, 100 times a second. Somebody nudges it now and then. */
const BROOM = ([false, true] as const).map((follow) => {
  const L = 1.1, path: { x: number; run: number; tilt: number }[] = [];
  let x = 0, v = 0, tilt = follow ? 0.3 : 0.05, spin = 0;
  for (let i = 0; i < 1000; i++) {
    // The hand runs further than the broom tips, and so gets under it. These numbers also bring it back to the middle.
    const run = follow ? 41 * tilt + 13 * spin + 2 * x + 4.1 * v : 0;
    path.push({ x, run, tilt });
    spin += (((G * Math.sin(tilt) - run * Math.cos(tilt)) / L) + (follow && i % 170 === 100 ? (i % 340 === 100 ? -95 : 95) : 0)) * 0.01;
    tilt = clamp(tilt + spin * 0.01, -1.75, 1.75);
    v += run * 0.01;
    x += v * 0.01;
  }
  return path;
});

/** The black and white mark of the centre of mass, as in the game. */
function mark(p: Pen, x: number, y: number, r = 0.36): void {
  p.disc(x, y, r, { fill: 'white', thick: 0.05 });
  for (const from of [0, Math.PI]) p.shape([[x, y], ...Array.from({ length: 9 }, (_, i): P => [x + r * Math.cos(from + (i * TAU) / 32), y + r * Math.sin(from + (i * TAU) / 32)])], { fill: 'signal', thick: 0 });
  p.arc(x, y, r, 0, TAU, 'signal', { width: 0.06 });
}

interface Look { lean?: number; parcel?: number; mood?: 'happy' | 'calm' | 'worried' | 'dizzy'; roll?: number }
/** The robot of the game from the side. x, y is the ground under its axle, one metre is `size` units. Returns the centre of mass and the axle. */
function balancer(p: Pen, x: number, y: number, size: number, { lean = 0, parcel = 0, mood = 'calm', roll = 0 }: Look = {}): { dot: P; axle: P; head: P } {
  const axle: P = [x, y + R * size], c = Math.cos(lean), s = Math.sin(lean), on = (mx: number, mz: number): P => [axle[0] + (mx * c + mz * s) * size, axle[1] + (mz * c - mx * s) * size];
  p.at(...axle, { turn: -lean, scale: size }, () => {
    p.box(0, 0.12, 0.1, 0.2, { fill: 'shell', round: 0.025, thick: 0.004 });
    p.box(0, 0.27, 0.07, 0.11, { fill: 'graphite', round: 0.012, thick: 0.004 });
    p.bar([0, 0.34], [0, 0.48], 0.016, { fill: 'steel', thick: 0.003 });
    p.box(0, 0.33, 0.36, 0.018, { fill: 'mint', round: 0.008, thick: 0.005 });
    p.box(parcel, 0.379, 0.08, 0.08, { fill: 'wood', round: 0.008, thick: 0.004 });
    p.box(parcel, 0.379, 0.08, 0.02, { fill: 'rose', round: 0, thick: 0 });
    p.box(0, 0.5, 0.11, 0.09, { fill: 'shell', round: 0.022, thick: 0.004 });
    face(p, 0, 0.5, 0.095, mood, 0.2);
  });
  wheel(p, ...axle, R * size, -roll / (R * size));
  return { dot: on((parcel * PARCEL) / MASS, HIGH), axle, head: on(0, 0.5) };
}
/** The plumb line from the axle upwards, and the mark. */
function plumb(p: Pen, { dot, axle }: { dot: P; axle: P }, ground: number): void {
  p.line([[axle[0], ground], [axle[0], dot[1] + 0.7]], 'signal', { width: 0.07, dash: true });
  mark(p, ...dot);
}

const ahead = (lean: number) => HIGH * Math.sin(lean), above = (lean: number) => R + HIGH * Math.cos(lean);

/** The drive of the graph, in slow motion: lean to go, stay upright, lean back to stop. */
const LEAN: readonly (readonly [number, number])[] = [[0.4, 0], [0.9, 8], [2.4, 8], [2.9, 0], [5.4, 0], [5.9, -8], [7.4, -8], [7.9, 0]];
const SLOW = 0.6;
const DRIVE = (() => {
  const path: { x: number; v: number }[] = [];
  let x = 0, v = 0;
  for (let i = 0; i <= 900; i++) {
    path.push({ x, v });
    const lean = track(i / 100, LEAN) * DEG;
    v += (G * ahead(lean) / above(lean)) * 0.01 * SLOW;
    x += v * 0.01 * SLOW;
  }
  return path;
})();

export default defineLesson({
  symbols: {
    a: { name: 'speed-up', color: 'acceleration', unit: 'm/s²', digits: 1 },
    g: { name: 'gravity', unit: 'm/s²', digits: 1 },
    d: { name: 'dot ahead', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    H: { name: 'dot height', unit: 'cm', times: 100 },
  },

  steps: [
    {
      say: 'A robot on two wheels balances like a broom on your hand. If you hold still, it falls. If you {acceleration:speed up after it}, it stays up.',
      alt: 'A robot holds a broom upright on one hand. With a still hand the broom tips over. When the hand speeds up to the side where the broom leans, the broom stays up.',
      seconds: 9,
      still: 3.25,
      draw(p, t) {
        const follows = t >= 3, { x, run, tilt } = BROOM[+follows][Math.floor(100 * (follows ? t - 3 : Math.min(2.4, t)))], base = -1.1, hand: P = [base + 1.75 + x * 3.2, -1.5], long = 4.9;
        const at = (k: number): P => [hand[0] + k * long * Math.sin(tilt), hand[1] + k * long * Math.cos(tilt)];
        p.floor(-4.4);
        robot(p, base + x * 3.2, -4.4, { size: 4.6, mood: follows ? 'happy' : tilt > 0.5 ? 'dizzy' : 'worried', look: 0.6, right: [hand[0], hand[1] - 0.12] });
        p.bleed(() => {
          p.bar(at(0), at(0.86), 0.17, { fill: 'wood' });
          p.at(...at(0.88), { turn: -tilt }, () => {
            for (let i = -4; i <= 4; i++) p.bar([i * 0.16, 0], [i * 0.24, 0.72], 0.13, { fill: 'brass', thick: 0.03 });
            p.box(0, 0, 1.5, 0.3, { fill: 'rose', round: 0.1 });
          });
        });
        // Its speed would often point the other way: only the speed-up goes where the broom leans.
        if (follows) p.arrow(hand[0], hand[1] - 0.75, clamp(run * 0.6, -3, 3), 0, 'acceleration', { width: 0.28 });
        p.label(follows ? 'hand speeds up after it' : 'hand stays', -3.4, 3.4, follows ? 'acceleration' : 'danger');
        if (!follows) cross(p, -3.9, 2.3, t - 2, 0.55);
        else tick(p, -3.9, 2.3, t - 5, 0.55);
      },
    },
    {
      say: 'Here the wheels are the hand. Tip the robot. When the {d:dot}, its centre of mass, is ahead of the axle, the wheels must {a:speed up}.',
      alt: 'A robot on two wheels with a mark at its centre of mass. The more the player tips it, the further the mark is ahead of the axle, and the longer the arrow for the speed-up of the wheels.',
      seconds: 4,
      still: 3.2,
      drag: { lean: { label: 'Lean', min: -12 * DEG, max: 12 * DEG, value: 3 * DEG, step: DEG, unit: '°', times: 1 / DEG, at: ({ lean }) => [12.4 * 0.6 * Math.sin(lean), -3.9 + 12.4 * (R + 0.6 * Math.cos(lean))] } },
      numbers: ({ lean }) => ({ d: ahead(lean), H: above(lean), a: (G * ahead(lean)) / above(lean) }),
      draw(p, t, { lean, d, a }) {
        // Slow motion, a quarter of the real speed.
        const s = t / 4, x = 0.5 * a * s * s * 12.4, y = -3.9;
        p.floor(y);
        p.bleed(() => { for (let i = -4; i < 6; i++) p.box(i * 2 - ((x % 2) + 2) % 2, y - 0.16, 0.7, 0.16, { fill: 'white', thick: 0, round: 0.05 }); });
        const seen = balancer(p, 0, y, 12.4, { lean, roll: x, mood: Math.abs(lean) > 7 * DEG ? 'worried' : 'calm' });
        plumb(p, seen, y);
        p.arrow(Math.sign(a) * 1.35, y + 0.5, a * 1.9, 0, 'acceleration', { width: 0.36 });
        p.label(Math.abs(d) < 0.001 ? 'above the axle' : `${num(Math.abs(100 * d), 1)} cm ${d > 0 ? 'ahead' : 'behind'}`, seen.dot[0] + 0.4, seen.dot[1], 'signal', 'right');
        p.label(Math.abs(a) < 0.01 ? 'no speed-up' : `${num(Math.abs(a), 1)} m/s²`, a < 0 ? -3.6 : 3.6, y + 1, 'acceleration', 'up');
      },
    },
    {
      say: 'Both triangles have the same slope. So the {d:lean} tells exactly how hard the wheels must {a:speed up} to hold it.',
      alt: 'Left, the robot leans, with a triangle from the wheel to the centre of mass. Right, a large triangle with gravity as its height and the speed-up as its width. Both lean by the same angle.',
      seconds: 8,
      still: 5.2,
      formula: 'a = g * d / H',
      twice: 'Dot twice as far {d:ahead}: the wheels must {a:speed up} twice as hard.',
      numbers: (_, t) => {
        const d = 0.02 + 0.02 * (ease(t, 2.4, 3.6) - ease(t, 7, 7.8)), H = R + Math.sqrt(HIGH * HIGH - d * d);
        return { g: G, d, H, a: (G * d) / H };
      },
      draw(p, _, { g, d, H, a }) {
        const y = -3.6, x = -3.3, size = 12, foot: P = [1.7, y], up = 0.62;
        p.floor(y);
        const seen = balancer(p, x, y, size, { lean: Math.asin(d / HIGH), mood: 'calm' }), [dx, dy] = seen.dot;
        p.area([[x, y], [x, dy], [dx, dy]], 'signal', 0.35);
        p.line([[x, y], [dx, dy]], 'signal', { width: 0.1 });
        p.line([[x, y], [x, dy + 0.5]], 'signal', { width: 0.06, dash: true });
        mark(p, dx, dy, 0.3);
        p.label(`${num(100 * d, 1)} cm`, dx + 0.3, dy, 'signal', 'right');
        p.measure([x - 1.5, y], [x - 1.5, dy], `${num(100 * H)} cm`, 'signal', { side: 'left' });
        const top = y + g * up, side = foot[0] + a * up * 2.4;
        // Drawn wider than high would be cheating: both sides share one scale, and the slope is the one of the body.
        p.area([foot, [foot[0], top], [foot[0] + a * up, top]], 'acceleration', 0.4);
        p.line([foot, [foot[0] + a * up, top]], 'signal', { width: 0.1 });
        p.arrow(foot[0], top, 0, -g * up, '#566080', { width: 0.24 });
        p.arrow(foot[0], top, a * up, 0, 'acceleration', { width: 0.34 });
        p.label('gravity 9.8 m/s²', foot[0] + 0.3, y + 2, 'signal', 'right');
        p.label(`${num(a, 1)} m/s²`, foot[0] + a * up, top, 'acceleration', side > 5 ? 'up' : 'right');
      },
    },
    {
      say: 'An upright robot need not stand still: it {velocity:rolls on}. To brake, the wheels must overtake the {d:dot}, so the robot leans back.',
      alt: 'The robot drives along a floor above a graph of its speed. Leaning forward, the speed climbs. Upright, it stays. Leaning back, it falls to zero.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        const { x, v } = DRIVE[Math.min(900, Math.floor(100 * t))], lean = track(t, LEAN) * DEG, y = -0.6, far = DRIVE[900].x, fast = 1.15, at = mix(-4.7, 3.5, x / far);
        p.floor(y);
        const seen = balancer(p, at, y, 7.6, { lean, roll: at, mood: Math.abs(lean) > 4 * DEG ? 'worried' : 'happy' });
        mark(p, ...seen.dot, 0.24);
        p.arrow(at + 0.9, y + 3, 1.9 * (v / fast), 0, 'velocity', { width: 0.26 });
        p.box(0, -2.95, 11.6, 3.7, { fill: 'white', round: 0.25 });
        const graph = axes(p, { x: 0, y: -2.95, w: 11.6, h: 3.7, from: [0, 0], to: [9, 1.35], names: ['time', 'speed'] });
        const parts = [[0.4, 2.9, 'acceleration'], [2.9, 5.4, 'goal'], [5.4, 7.9, 'acceleration']] as const;
        for (const [from, to, color] of parts) if (t > from) p.area([graph.at(from, 0), graph.at(Math.min(t, to), 0), graph.at(Math.min(t, to), 1.35), graph.at(from, 1.35)], color, 0.16);
        const line: P[] = [];
        for (let i = 0; i <= 100 * t && i <= 900; i += 6) line.push([i / 100, DRIVE[i].v]);
        line.push([Math.min(9, t), v]);
        if (line.length > 1) graph.line(line, 'velocity', { width: 0.13 });
        graph.dot(Math.min(9, t), v, 'velocity', 0.2);
        const now = t < 0.4 ? '' : t < 2.9 ? 'leans forward: faster' : t < 5.4 ? 'upright: rolls on' : t < 7.9 ? 'leans back: slower' : 'stands';
        p.label(now, clamp(at, -3.4, 3.4), y + 4.9, t < 2.9 || (t > 5.4 && t < 7.9) ? 'acceleration' : t < 5.4 ? 'velocity' : 'goal', 'up');
      },
    },
    {
      say: 'A heavy parcel moves the {d:dot} too. When you play it slides on the shelf, so watch the dot and not the body.',
      alt: 'The robot stands upright. The parcel on its shelf slides forward, the centre of mass moves ahead of the axle, and the wheels start to roll. Then the parcel slides back and the same happens the other way.',
      seconds: 9,
      still: 2.9,
      draw(p, t) {
        const parcel = SHIFT * track(t, [[0.8, 0], [2.2, 1], [4.4, 1], [5.6, 0], [6.4, -1], [8.4, -1], [9, 0]]), size = 13, y = -3.4, off = (parcel * PARCEL) / MASS;
        const roll = track(t, [[1.6, 0], [4.4, 1.6], [6, 1.6], [8.6, 0]]);
        p.floor(y);
        p.bleed(() => { for (let i = -4; i < 6; i++) p.box(i * 2 - roll, y - 0.16, 0.7, 0.16, { fill: 'white', thick: 0, round: 0.05 }); });
        const seen = balancer(p, 0, y, size, { parcel, roll, mood: Math.abs(off) > 0.006 ? 'worried' : 'calm' });
        plumb(p, seen, y);
        if (Math.abs(off) > 0.006) sweat(p, ...seen.head, t);
        p.arrow(Math.sign(off) * 1.35, y + 0.5, Math.abs(off) > 0.004 ? (G * off / (R + HIGH)) * 3.2 : 0, 0, 'acceleration', { width: 0.32 });
        p.label(Math.abs(off) < 0.004 ? 'balanced' : 'upright, but it tips', seen.dot[0] + (off < 0 ? -0.4 : 0.4), seen.dot[1], Math.abs(off) < 0.004 ? 'goal' : 'danger', off < 0 ? 'left' : 'right');
        p.spot(...seen.dot, 0.6, swing(t, 1.5), 'signal');
      },
    },
  ],

  live: {
    formula: 'a ~ g * d / H',
    every: 0.3,
    say: ({ d }) => (Math.abs(d) < 0.004 ? 'Dot above the axle: it neither speeds up nor brakes.' : `Dot ${d > 0 ? 'ahead' : 'behind'}: the push goes to the ${d > 0 ? 'right' : 'left'}.`),
  },
  won: ({ front, back }) => `With the parcel in front you stood still at ${num(front, 1)}°, with it at the back at ${num(back, 1)}°. The body leaned, but each time the {d:dot} was right above the axle.`,
});
