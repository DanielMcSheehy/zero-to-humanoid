import { axes, clamp, cross, defineLesson, ease, mix, num, onAxes, tick, track } from '@lesson';
import type { Axes, Mood, P, Pen } from '@lesson';
import { cup, housing, stream, tryAll } from './learn-l8b-stick.ts';

// The numbers of the game, for a whole cloth of eleven strips.
const PULL = 0.77; // N at 1 kV
const DENIM = { weight: 5.4, sparks: 4.1 };
const FADE = 2.5; // s

const FLOOR = -3.4;
const JEANS = '#6f8fc4';

/** The electric plate: a white tray whose lower side has strips. `on` from 0 to 1 is their glow. */
function plate(p: Pen, x: number, y: number, on: number, { w = 5.6, mood = 'calm' as Mood, face = true } = {}): void {
  if (face) housing(p, x, y + 0.45, { w: 1.7, h: 1.1, mood });
  p.box(x, y + 0.27, w, 0.5, { fill: 'shell', round: 0.08 });
  const n = Math.round(w / 0.4);
  for (let i = 0; i < n; i++) {
    const cx = x + ((i + 0.5) / n - 0.5) * (w - 0.2);
    p.box(cx, y + 0.08, 0.2, 0.14, { fill: 'steel', round: 0.02, thick: 0 });
    if (on > 0.02) p.fade(on, () => p.box(cx, y + 0.08, 0.2, 0.14, { fill: i % 2 ? 'electric' : 'graphite', round: 0.02, thick: 0 }));
  }
}

/** A cloth of 5.2 along points. */
function sheet(p: Pen, points: readonly P[], fill = '#e8b4b8'): void {
  p.line(points.map(([x, y]): P => [x, y - 0.08]), '#00000022', { width: 0.26 });
  p.line(points, fill, { width: 0.24 });
}
const flat = (x: number, y: number, w = 5.2): P[] => Array.from({ length: 27 }, (_, i) => [x + (i / 26 - 0.5) * w, y]);
/** The same length of cloth in folds: `k` from 0, flat, to 1. */
const folds = (x: number, y: number, k: number, w = 5.2): P[] => Array.from({ length: 27 }, (_, i) => {
  const u = i / 26 - 0.5;
  return [x + u * w * (1 - 0.72 * k), y + k * (i % 2 ? 0.75 : 0.1) * (1 - 1.1 * Math.abs(u))];
});

/** Plus or minus. */
function sign(p: Pen, x: number, y: number, plus: boolean, r = 0.2): void {
  p.disc(x, y, r, { fill: plus ? 'electric' : 'graphite', thick: 0 });
  p.line([[x - 0.5 * r, y], [x + 0.5 * r, y]], 'white', { width: 0.3 * r });
  if (plus) p.line([[x, y - 0.5 * r], [x, y + 0.5 * r]], 'white', { width: 0.3 * r });
}

const GRAPH: Axes = { x: 0, y: -2.9, w: 11, h: 3.8, from: [0, 0], to: [5.4, 18], names: ['kV', 'pull, N'], marksX: [1, 2, 3, 4], marksY: [5, 10] };
const TIME: Axes = { x: 0, y: -3.2, w: 11, h: 3.2, from: [0, 0], to: [10, 4.4], names: ['time', 'charge, kV'], marksY: [0, 2, 4] };

export default defineLesson({
  symbols: {
    F: { name: 'pull', color: 'force', unit: 'N', digits: 1 },
    c: { name: 'pad', unit: 'N/kV²', digits: 2 },
    V: { name: 'charge', color: 'electric', unit: 'kV', digits: 1 },
  },
  steps: [
    {
      say: 'A sewing robot must pick up cloth and keep it flat. Fingers crumple it, and a cup sucks air right through. A plate full of {electric:charge} holds it.',
      alt: 'Two fingers pinch a cloth and crumple it. A suction cup lands on it, but air streams through the threads. An electric plate lifts it flat.',
      seconds: 10.5, still: 9.6,
      draw(p, t) {
        const now = Math.min(2, Math.floor(t / 3.5)), s = t - now * 3.5, y = track(s, [[0, 6.5], [0.8, 0], [1.6, 0], [2.6, 2.4], [3, 2.4], [3.5, now === 2 ? 2.4 : 6.5]]), held = s > 1.2, base = FLOOR + 0.16;
        p.floor(FLOOR);
        if (now === 0) {
          const k = ease(s, 1, 1.5) * (1 - ease(s, 3.1, 3.5));
          sheet(p, folds(0, base + (held ? y * (1 - ease(s, 3, 3.5)) : 0), k));
          p.bleed(() => {
            housing(p, 0, base + 2.1 + y, { w: 3, mood: s > 1.5 ? 'worried' : 'calm' });
            for (const side of [-1, 1]) p.box(side * mix(1.15, 0.72, ease(s, 1, 1.4)), base + 1 + y, 0.35, 2.2, { fill: 'graphite', round: 0.1 });
          });
        } else if (now === 1) {
          sheet(p, flat(0, base));
          for (const x of [-0.5, 0, 0.5]) if (s > 0.9 && s < 2) stream(p, [[x * 1.6, base - 0.35], [x, base + 0.2], [x * 0.5, base + 0.9]], s, 4, 0.1);
          p.bleed(() => cup(p, 0, base + 0.14 + y, 1.1, s > 1.5 ? 'worried' : 'calm'));
        } else {
          sheet(p, flat(0, base + (held ? y : 0)));
          p.bleed(() => plate(p, 0, base + 0.15 + y, ease(s, 0.9, 1.2), { mood: s > 1.5 ? 'happy' : 'calm' }));
        }
        if (now === 2) tick(p, 4.6, 1.8, s - 2, 0.6);
        else cross(p, 4.6, 1.8, s - 1.6, 0.6);
      },
    },
    {
      say: 'Under a thin skin lie strips, {electric:plus} next to minus. They turn the tiny charges inside the cloth, so that plus and minus {F:pull} together.',
      alt: 'The plate cut open, with plus and minus strips. In the cloth below lie pairs of a plus and a minus, every way round. When the strips are charged, all pairs turn, and arrows pull the cloth up to the plate.',
      seconds: 8, still: 5,
      draw(p, t) {
        const on = ease(t, 1.4, 2) - ease(t, 7.3, 7.9), turned = ease(t, 1.6, 3) - ease(t, 7.4, 8), near = ease(t, 2.8, 3.8) - ease(t, 7.4, 8), pitch = 2.2, skin = 1.2, y = mix(-2.6, -0.75, near);
        p.mat();
        p.bleed(() => p.box(0, 11.3, 14, 20, { fill: 'shell', round: 0 }));
        for (let i = 0; i < 5; i++) {
          const x = (i - 2) * pitch, plus = i % 2 === 0;
          p.box(x, 2, 1.6, 0.75, { fill: 'steel', round: 0.08, thick: 0 });
          p.fade(on, () => p.box(x, 2, 1.6, 0.75, { fill: plus ? 'electric' : 'graphite', round: 0.08, thick: 0 }));
          if (on > 0.3) p.fade(on, () => p.text(plus ? '+' : '\u2212', x, 2, { size: 0.8, color: 'white' }));
        }
        p.bleed(() => p.box(0, skin + 0.1, 14, 0.12, { fill: '#c9a86a', round: 0, thick: 0 }));
        p.bleed(() => p.box(0, y, 14, 2.5, { fill: '#e8b4b8', round: 0 }));
        for (let i = 0; i < 5; i++) for (const row of [0, 1]) {
          // Each pair turns until its other sign is next to the strip.
          const x = (i - 2) * pitch, wild = (i * 2.3 + row * 1.9) % 6.28, want = i % 2 === 0 ? -Math.PI / 2 : Math.PI / 2, turn = mix(wild, want + (wild > 3.5 ? 2 * Math.PI : 0), turned), cy = y + 0.55 - row * 1.1, d = 0.3;
          sign(p, x + d * Math.cos(turn), cy + d * Math.sin(turn), true, 0.22);
          sign(p, x - d * Math.cos(turn), cy - d * Math.sin(turn), false, 0.22);
        }
        if (turned > 0.5) for (let i = 0; i < 4; i++) p.arrow((i - 1.5) * pitch, y - 0.7, 0, 1.5 * turned, 'force', { width: 0.3 });
        p.label('plate', -4.6, 3.4, 'signal', 'up');
        p.label('cloth', -4.6, y - 1.2, 'signal', 'down');
      },
    },
    {
      say: 'These jeans are heavy. Find a {V:voltage} that holds them. With too little they drop. With too much, a spark jumps and the {V:charge} is gone.',
      alt: 'A plate holds a cloth, above a graph of the pull. With little voltage the cloth lies on the table. In the middle it hangs flat. At the top a spark jumps through it.',
      seconds: 4, still: 2,
      drag: { U: { label: 'Voltage', min: 0, max: 5, value: 1, step: 0.1, unit: 'kV', digits: 1, at: ({ U, F }) => onAxes(GRAPH)(U, F) } },
      numbers: ({ U }) => {
        const V = U > DENIM.sparks ? 0 : U;
        return { V, c: PULL, F: PULL * V * V };
      },
      formula: 'F = c * V^2',
      twice: 'Twice the {V:voltage}: four times the {F:pull}.',
      draw(p, t, { U, F }) {
        const sparks = U > DENIM.sparks, holds = !sparks && F > DENIM.weight, y = 2.2, low = -0.3;
        p.floor(-0.55);
        sheet(p, holds ? flat(0, y - 0.15 + 0.03 * Math.sin((t / 4) * Math.PI * 2)) : folds(0, low, 0.45), JEANS);
        plate(p, 0, y, sparks ? 0 : clamp(U / 4), { mood: holds ? 'happy' : 'worried' });
        if (holds) for (let i = 0; i < 4; i++) p.arrow((i - 1.5) * 1.3, y - 0.45 - F * 0.13, 0, F * 0.13, 'force', { width: 0.26 });
        if (sparks && t % 1 < 0.6) for (const x of [-1.2, 0.9]) p.line([[x, y], [x + 0.25, y - 0.6], [x - 0.1, y - 0.9], [x + 0.2, y - 1.7]], 'danger', { width: 0.12 });
        const graph = axes(p, GRAPH);
        graph.under(() => 18, 'danger', 0.18, DENIM.sparks, 5.4);
        graph.curve((v) => PULL * v * v, 'force', { until: DENIM.sparks });
        graph.line([[0, DENIM.weight], [5.4, DENIM.weight]], 'signal', { width: 0.07, dash: true });
        p.label('jeans 5.4 N', ...graph.at(0.95, DENIM.weight), 'signal', 'up');
        p.label(sparks ? 'spark!' : holds ? `${num(F, 1)} N: holds` : `${num(F, 1)} N: too weak`, 4, 2.6, sparks || !holds ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'After you switch off, the {V:charge} leaks away slowly. If you lift too soon, the cloth comes along. If you wait, it stays flat.',
      alt: 'A plate lays a cloth on the table twice, above a graph of its charge. The first time it rises at once and drags the cloth up, and it drops in a heap. The second time it waits until the charge has faded, and the cloth stays flat.',
      seconds: 11, still: 9.4,
      draw(p, t) {
        const second = t >= 4.5, s = second ? t - 4.5 : t, off = 0.6, charge = s < off ? 4 : 4 * Math.exp(-(s - off) / FADE), leave = second ? off + 2.8 : off + 0.4, y = -0.75 + 1.7 * ease(s, leave, leave + 1), low = -1.05;
        p.floor(-1.35);
        const drag = second ? 0 : ease(s, leave, leave + 1);
        // One edge comes loose, the other hangs on the plate until the charge is too weak for the weight. Then all of it drops in a heap.
        const weak = off + FADE * Math.log(4 / Math.sqrt(DENIM.weight / PULL)), fall = second ? 0 : ease(s, weak, weak + 0.35), heap = folds(-0.4, low, 0.6);
        sheet(p, second ? flat(0, low) : flat(0, low).map(([x, z], i): P => {
          const u = clamp((26 - i) / 14);
          const hangs: P = [mix(x, x * (1 - 0.35 * (1 - u)) - 0.4 * (1 - u), drag), mix(z, mix(low + (i % 2 ? 0.45 : 0), y - 0.2, ease(u, 0, 1)), drag)];
          return [mix(hangs[0], heap[i][0], fall), mix(hangs[1], heap[i][1], fall)];
        }), JEANS);
        plate(p, 0, y, charge / 4, { mood: s < leave + 0.6 ? 'calm' : second ? 'happy' : 'worried' });
        const graph = axes(p, TIME);
        graph.curve((x) => (x < off * 1.5 ? 4 : 4 * Math.exp(-(x / 1.5 - off) / FADE)), 'electric', { until: s * 1.5 });
        graph.dot(s * 1.5, charge, 'electric');
        p.label(`${num(charge, 1)} kV`, ...graph.at(s * 1.5, charge), 'electric', 'right');
        p.label(s < off ? 'on' : 'off', -4.4, 1.6, s < off ? 'electric' : 'signal', 'up');
        if (second) tick(p, 4.7, 1.8, s - leave - 0.9, 0.55);
        else cross(p, 4.7, 1.8, s - leave - 0.9, 0.55);
      },
    },
    {
      say: 'It suits cloth, paper and thin foil, but a brick is far too heavy for it. In the game, watch how much {V:charge} is left.',
      alt: 'An electric plate tries four things. It lifts a cloth, a sheet of paper and a foil. A brick stays on the table.',
      seconds: 10.4, still: 9.4,
      draw(p, t) {
        const high = 0.3, thin = (fill: string) => (q: Pen, x: number, y: number) => q.box(x, y + 0.15, 2.1, 0.26, { fill, round: 0.05, thick: 0.04 });
        tryAll(p, t, [
          { name: 'cloth', holds: true, draw: thin('#e8b4b8') },
          { name: 'paper', holds: true, draw: thin('#ffffff') },
          { name: 'foil', holds: true, draw: thin('steel') },
          { name: 'brick', holds: false, high: 1.3, draw: (q, x, y) => q.box(x, y + 0.65, 2.1, 1.3, { fill: '#b9604f', round: 0.06 }) },
        ], -3, high, (x, y, on, mood) => plate(p, x, y, on, { w: 2.4, mood }));
      },
    },
  ],
  live: { formula: 'F = c * V^2', say: ({ weight, cloth }) => (weight > 0 ? `This ${['silk', 'cotton', 'denim'][cloth]} weighs ${num(weight, 1)} N.` : '') },
  won: ({ cotton, denim, release }) => `Denim is five times as heavy as cotton, but {V:${num(denim, 1)} kV} after {V:${num(cotton, 1)} kV} was enough: the pull grows with voltage squared. The plate left when only {V:${num(release, 1)} kV} was left: too little to lift the cloth.`,
});
