import { axes, chance, clamp, cross, DEG, defineLesson, during, ease, face, flag, num, TAU, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const G = 9.81, KG = 1, PARCEL = 0.06, DRAG = 3.2; // m/s², kg, N per m/s, as in the game
const W = KG * G;

interface Look { tilt?: number; left?: number; right?: number; mood?: 'happy' | 'calm' | 'worried' | 'dizzy'; parcel?: boolean; t?: number; air?: boolean }
/** The drone of the game from the side. `left` and `right` are the thrust of a pair, 1 is what it hovers with. */
function drone(p: Pen, x: number, y: number, size: number, { tilt = 0, left = 1, right = 1, mood = 'calm', parcel = false, t = 0, air = false }: Look = {}): void {
  p.at(x, y, { turn: -tilt, scale: size }, () => {
    if (air) [left, right].forEach((push, k) => {
      for (let i = 0; i < 9; i++) {
        const way = (t * (0.35 + 0.55 * push) + i / 9) % 1, side = k ? 1 : -1;
        p.bleed(() => p.fade(0.75 * (1 - way) * clamp(way * 8), () => p.disc(side * 0.95 + (chance(i + 9 * k) - 0.5) * 0.8, 0.1 - 1.5 * way * (0.35 + 0.65 * push), 0.07, { fill: 'white', thick: 0 })));
      }
    });
    if (parcel) {
      p.box(0, -0.52, 0.62, 0.52, { fill: 'wood', round: 0.05, thick: 0.03 });
      p.box(0, -0.52, 0.62, 0.13, { fill: 'rose', round: 0, thick: 0 });
    }
    p.box(0, -0.2, 0.24, 0.14, { fill: 'iron', round: 0.03, thick: 0.02 });
    p.bar([-0.95, 0.06], [0.95, 0.06], 0.11, { fill: 'graphite', thick: 0.03 });
    [left, right].forEach((push, k) => {
      const side = k ? 1 : -1, wide = 0.3 + 0.24 * Math.abs(Math.cos(t * (9 + 7 * push) + k));
      p.box(side * 0.95, 0.14, 0.15, 0.24, { fill: 'steel', round: 0.03, thick: 0.02 });
      p.box(side * 0.95, 0.29, 1.12, 0.05, { fill: '#cfd6e4', round: 0.02, thick: 0 });
      p.box(side * 0.95, 0.29, 2 * wide, 0.075, { fill: 'graphite', round: 0.03, thick: 0 });
    });
    p.box(0, 0, 0.78, 0.44, { fill: 'shell', round: 0.13, thick: 0.03 });
    face(p, 0, 0, 0.56, mood, clamp(tilt * 2, -1, 1));
  });
}
/** A point of the drone: along its arms and along its own "up". */
const on = (x: number, y: number, size: number, tilt: number, along: number, up: number): P => [x + size * (along * Math.cos(tilt) + up * Math.sin(tilt)), y + size * (up * Math.cos(tilt) - along * Math.sin(tilt))];

/** One hop over a wall, in slow motion: seconds and degrees of lean. It climbs, leans right, glides, leans left, comes down. */
const LEANS: readonly (readonly [number, number])[] = [[0, 0], [1.9, 0], [2.4, 26], [3.4, 26], [3.9, 0], [5.2, 0], [5.7, -26], [6.7, -26], [7.2, 0]];
const HOP = (() => {
  const path = [0];
  let v = 0;
  for (let i = 1; i <= 900; i++) {
    v += Math.tan(track(i / 100, LEANS) * DEG);
    path.push(path[i - 1] + v);
  }
  return path.map((x) => -4.3 + (8.6 * x) / path[900]);
})();
const height = (t: number) => track(t, [[0.4, -2.95], [2.9, 0.7], [4.5, 1.5], [6.2, 0.7], [8.6, -2.95]]);

export default defineLesson({
  symbols: {
    T: { name: 'thrust', color: 'force', unit: 'N', digits: 1 },
    a: { name: 'lean', color: 'signal', unit: '°', times: 1 / DEG },
    L: { name: 'lift', color: 'force', unit: 'N', digits: 1 },
  },

  steps: [
    {
      say: 'A drone flies because its propellers throw air down, and that {force:pushes} it up. None of them points sideways. How does it get to the flag?',
      alt: 'A drone hovers. White puffs of air stream down from its propellers, and orange arrows point up. A flag stands to the right, but no part of the drone points there.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const y = 0.9 + 0.12 * Math.sin((t / 6) * 2 * TAU), size = 2.6, x = -1.2;
        p.floor(-3.9);
        flag(p, 4.4, -3.9, 'goal');
        for (const side of [-1, 1]) p.arrow(...on(x, y, size, 0, side * 0.95, 0.42), 0, 2, 'force', { width: 0.3 });
        drone(p, x, y, size, { t, air: true, mood: t % 6 > 3 ? 'worried' : 'calm' });
        for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
          const k = (t * 0.8 + i / 4) % 1;
          p.fade(0.5 * (1 - k), () => p.disc(x + side * 2.6 + (i - 1.5) * (0.5 + 1.2 * k), -3.7 + 0.2 * k, 0.16, { fill: 'white', thick: 0 }));
        }
        p.label('air goes down', x, -1.9, 'signal', 'down');
        p.label('drone goes up', x, y + 2.6, 'force', 'up');
        p.text('?', 3.2, y, { size: 1.3 });
      },
    },
    {
      say: 'To go right, you might spin the right ones faster. But the {force:stronger side} rises, and the drone slides left. So the left ones must speed up.',
      alt: 'Two drones want to reach a flag on the right. The first speeds up its right propellers: that side rises and it slides left. The second speeds up its left propellers and slides right to the flag.',
      seconds: 6.5,
      still: 3.4,
      draw(p, t) {
        p.floor(-4.4);
        p.line([[-5.6, 0.1], [5.6, 0.1]], 'white', { width: 0.06, dash: true });
        for (const [y, way] of [[2.1, -1], [-2.4, 1]] as const) {
          // The push tilts it, then the flight computer lets both sides spin the same again.
          const boost = during(t, 0.8, 2.4, 0.3), tilt = way * 24 * DEG * ease(t, 1, 2.4), slide = way * 1.55 * Math.max(0, t - 1.6) ** 2 * 0.22, x = clamp(slide, -2.9, 2.9), gone = Math.abs(slide) >= 2.9;
          const left = 1 + 0.55 * boost * way, right = 1 - 0.55 * boost * way, size = 1.7;
          flag(p, 5, y - 0.7, 'goal');
          for (const [side, push] of [[-1, left], [1, right]] as const) {
            const [ax, ay] = on(x, y, size, tilt, side * 0.95, 0.42);
            p.arrow(ax, ay, 1.15 * push * Math.sin(tilt), 1.15 * push * Math.cos(tilt), 'force', { width: 0.24 });
          }
          drone(p, x, y, size, { t, tilt, left, right, air: true, mood: t < 2 ? 'calm' : way > 0 ? 'happy' : 'dizzy' });
          if (t < 2.6) p.label(way > 0 ? 'left faster' : 'right faster', way > 0 ? -1.9 : 1.9, y + 1.4, 'force', way > 0 ? 'left' : 'right');
          if (way < 0 && gone) cross(p, 0, y, t - 5, 0.6);
          if (way > 0 && gone) tick(p, 0, y, t - 5, 0.6);
        }
      },
    },
    {
      say: 'The {T:thrust} always points out of the top. When the drone {a:leans}, part of it pulls sideways. Only the upright part, the {L:lift}, holds the weight.',
      alt: 'A drone with one long arrow out of its top. The player leans it: the arrow splits into a part to the side and an upright part, which gets shorter than the weight.',
      seconds: 3,
      drag: { a: { label: 'Lean', min: 0, max: 60 * DEG, value: 5 * DEG, step: DEG, at: ({ a }) => [-2.6 + 5.4 * Math.sin(a), -1.5 + 5.4 * Math.cos(a)] } },
      numbers: ({ a }) => ({ T: W, L: W * Math.cos(a) }),
      formula: 'T * cos(a) = L',
      twice: 'Twice the {T:thrust}: twice the {L:lift}. A lean of 60° leaves just half of it.',
      draw(p, t, { a, T, L }) {
        const x = -2.6, y = -1.5, k = 5.4 / W, tip: P = [x + T * k * Math.sin(a), y + L * k];
        p.mat();
        p.arc(x, y, 5.4, 25 * DEG, 95 * DEG, 'white', { width: 0.06, dash: true });
        p.line([[x - 1.1, y + 5.4], [x + 5.8, y + 5.4]], 'signal', { width: 0.06, dash: true });
        if (a > 0.03) {
          p.line([[x, tip[1]], tip], 'force', { width: 0.06, dash: true });
          p.line([[tip[0], y], tip], 'force', { width: 0.06, dash: true });
          p.arrow(x, y, tip[0] - x, 0, 'force', { width: 0.24, alpha: 0.65 });
        }
        p.arrow(x, y, 0, L * k, 'force', { width: 0.4, alpha: 0.65 });
        p.arrow(x, y, tip[0] - x, tip[1] - y, 'force', { width: 0.34 });
        p.arrow(x, y, 0, -2.9, 'signal', { width: 0.2, alpha: 0.35 });
        drone(p, x, y, 1.7, { tilt: a, t, mood: L < 0.9 * W ? 'worried' : 'calm' });
        p.label(`lift ${num(L, 1)} N`, x, y + 0.62 * L * k, 'force', 'left');
        p.label(`weight ${num(W, 1)} N`, x + 5.4, y + 5.4, 'signal', 'up');
        if (a > 0.2) p.label('sideways', x + 0.75 * (tip[0] - x), y, 'force', 'down');
        const missing = W - L;
        if (missing > 0.2) p.label(`${num(missing, 1)} N short: it sinks`, x + 2, -4.2, 'danger', 'down');
        else p.label('holds its weight', x + 2, -4.2, 'goal', 'down');
      },
    },
    {
      say: 'This is one hop in many photos. The drone {signal:leans} to get going, glides on when it is level, and leans the other way to stop.',
      alt: 'A row of drone pictures along a flight over a wall. On the way up it leans to the right, above the wall it is level, and on the way down it leans to the left. Its thrust arrow leans with it.',
      seconds: 9.5,
      still: 9.2,
      draw(p, t) {
        const now = Math.min(9, t), size = 1.15;
        p.floor(-3.7);
        p.box(0, -2.3, 0.5, 2.8, { fill: 'wood', round: 0.08 });
        p.line(Array.from({ length: 1 + Math.floor(now / 0.1) }, (_, i): P => [HOP[10 * i], height(i / 10)]), 'velocity', { width: 0.07, dash: true });
        const shot = (s: number, alpha: number) => p.fade(alpha, () => {
          const tilt = track(s, LEANS) * DEG, x = HOP[Math.round(100 * s)], y = height(s);
          p.arrow(...on(x, y, size, tilt, 0, 0.25), 1.75 * Math.sin(tilt), 1.75 * Math.cos(tilt), 'force', { width: 0.26 });
          drone(p, x, y, size, { tilt, t: 0.4 + s });
        });
        for (const s of [0, 3.1, 4.55, 6, 8.6]) if (s < now - 0.05) shot(s, 0.5);
        if (now < 8.6) shot(now, 1);
        if (now > 2.8) p.label('lean: faster', -4, 3.1, 'signal', 'up');
        if (now > 4.3) p.label('level: glides on', 0, 3.6, 'velocity', 'up');
        if (now > 5.7) p.label('lean back: brakes', 3.9, 3.1, 'signal', 'up');
      },
    },
    {
      say: 'A parcel makes it heavier, and leaning costs lift. When you play, watch both lines: is the {L:lift} still above the {signal:weight}?',
      alt: 'A drone picks up a parcel. In the graph, the weight line steps up and the lift stays below, so the drone sinks. With more thrust the lift line rises above it and the drone climbs.',
      seconds: 9,
      still: 7.4,
      draw(p, t) {
        const heavy = t > 2, weight = (s: number) => (s > 2 ? (KG + PARCEL) * G : W), lift = (s: number) => W + 1.3 * ease(s, 4.4, 5) - 0.7 * ease(s, 7.8, 8.4);
        // Up and down by the lift that is left over, slowed by the air.
        let y = 0.1, v = 0;
        for (let s = 0; s < t; s += 0.05) {
          v += ((lift(s) - weight(s)) / 1.08 - DRAG * v) * 0.05;
          y += v * 0.05 * 1.5;
        }
        p.floor(-0.9);
        const x = 0, tall = 2.35 + y;
        drone(p, x, tall, 1.75, { t, parcel: heavy, left: lift(t) / W, right: lift(t) / W, air: true, mood: heavy && t < 4.6 ? 'worried' : 'happy' });
        p.arrow(x + 3, tall, 0, 0.22 * lift(t), 'force', { width: 0.3 });
        p.arrow(x + 3.7, tall, 0, -0.22 * weight(t), 'signal', { width: 0.3 });
        p.box(0, -3.05, 11.6, 3.5, { fill: 'white', round: 0.25 });
        const graph = axes(p, { x: 0, y: -3.05, w: 11.6, h: 3.5, from: [0, 8.6], to: [9, 12], names: ['time', 'N'], marksY: [10] });
        graph.curve(weight, 'signal', { until: t, points: 240 });
        graph.curve(lift, 'force', { until: t, points: 120 });
        p.label('weight', ...graph.at(Math.min(t, 8.2), weight(t)), 'signal', lift(t) > weight(t) ? 'down' : 'up');
        p.label('lift', ...graph.at(Math.min(t, 8.2), lift(t)), 'force', lift(t) > weight(t) ? 'up' : 'down');
        const free = lift(t) - weight(t);
        if (Math.abs(free) > 0.1) p.label(free > 0 ? 'climbs' : 'sinks', -2.6, tall, free > 0 ? 'goal' : 'danger', 'left');
        if (heavy) p.spot(x, tall - 0.9, 1, clamp((t - 2) / 0.8), 'signal');
      },
    },
  ],

  live: {
    formula: 'T * cos(a) = L',
    say: ({ L, weight }) => (L < weight - 0.05 ? `Weight {signal:${num(weight, 1)} N}: it sinks.` : L > weight + 0.05 ? `Weight {signal:${num(weight, 1)} N}: it climbs.` : `Weight {signal:${num(weight, 1)} N}: just held.`),
  },
  won: ({ most, spare, heavy }) => `You leaned up to {a:${num(most / DEG)}°}. A small part of the {T:thrust} pulled sideways, and ${num(100 * spare)} % still lifted. With the parcel it had to hold {signal:${num(heavy, 1)} N}.`,
});

