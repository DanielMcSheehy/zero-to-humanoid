import { chance, clamp, DEG, defineLesson, during, ease, head, mix, noise, num, TAU, axes } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

const LAMBDA = 0.0039; // m, the wave of a 77 GHz car radar

/** The radar box: a dark case with a light window, looking to the right. */
function radar(p: Pen, x: number, y: number, size = 1): void {
  p.at(x, y, { scale: size }, () => {
    p.box(0, 0, 1, 1.9, { fill: 'graphite', round: 0.16 });
    p.box(0.42, 0, 0.26, 1.4, { fill: 'sky', round: 0.08, thick: 0.03 });
  });
}
const ball = (p: Pen, x: number, y: number, r = 0.5) => p.disc(x, y, r, { fill: 'rose' });
/** A wave from x0 to x1. `at` is how far it has moved to the right. */
function wave(p: Pen, x0: number, x1: number, y: number, long: number, high: number, at: number, color: Paint, width = 0.12, alpha = 1): void {
  if (x1 - x0 < 0.1) return;
  const n = Math.ceil((x1 - x0) / 0.08);
  p.line(Array.from({ length: n + 1 }, (_, i): P => {
    const x = x0 + ((x1 - x0) * i) / n;
    return [x, y + high * Math.sin(((x - at) / long) * TAU)];
  }), color, { width, alpha });
}

export default defineLesson({
  symbols: {
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 2 },
    f: { name: 'beats', color: 'energy', unit: 'Hz' },
    w: { name: 'wavelength', color: 'signal', unit: 'mm', digits: 1, times: 1000, sign: 'λ' },
  },
  steps: [
    {
      say: 'A self-driving car must know what reaches it first. So must this robot: the near ball looks urgent, but the far one is {v:faster}.',
      alt: 'Two balls roll towards a robot at different speeds. The far, fast ball overtakes the near, slow one and crosses the line first.',
      seconds: 6, still: 3.9,
      draw(p, t) {
        const go = Math.max(0, t - 0.8), line = -3.1, slow = Math.max(line, 0.6 - 0.8 * go), fast = Math.max(line, 5.1 - 2.5 * go), hit = fast === line;
        p.mat();
        p.line([[line, -4.2], [line, 4.2]], 'white', { width: 0.16 });
        head(p, -4.6, 0, 1.6, hit ? 'dizzy' : 'worried', hit ? -0.6 : 0.8);
        ball(p, slow, 1.9, 0.62);
        ball(p, fast, -1.9, 0.62);
        if (slow > line) p.arrow(slow - 0.75, 1.9, -0.8, 0, 'velocity', { width: 0.3 });
        if (!hit) p.arrow(fast - 0.75, -1.9, Math.max(-2.5, line - fast + 0.75), 0, 'velocity', { width: 0.3 });
        p.label('near, slow', Math.max(slow, -1.9), 2.6, 'signal', 'up');
        p.label(hit ? 'here first!' : 'far, fast', clamp(fast, -1.9, 4.3), -2.6, hit ? 'danger' : 'signal', 'down');
      },
    },
    {
      say: 'In fog, tiny drops throw {danger:light} back, and a camera is blind. A {w:radio wave} is much longer than a drop and goes right through.',
      alt: 'Light dots bounce off a bank of fog. Below, a radio wave passes through the same fog, reaches a ball and comes back.',
      seconds: 8, still: 5.6,
      draw(p, t) {
        p.mat();
        const top = 2.2, low = -2.2, ballX = 4.6;
        ball(p, ballX, top, 0.7);
        ball(p, ballX, low, 0.7);
        for (let i = 0; i < 25; i++) p.fade(0.34, () => p.disc(-0.6 + (i % 5) * 0.85 + 0.3 * noise(i, 2) * 0.5 + 0.12 * Math.sin(t + i), 3.7 - Math.floor(i / 5) * 1.5 + 0.2 * noise(i, 5), 0.95, { fill: 'white', thick: 0 }));
        for (let i = 0; i < 70; i++) p.disc(-1 + 4.3 * chance(i, 3), -4 + 8 * chance(i, 8), 0.05, { fill: 'stone', thick: 0 });
        // Light: many small dots that turn round at a drop
        for (let i = 0; i < 16; i++) {
          const s = ((t * 0.32 + i / 16) % 1) * 9, depth = 3.7 + 1.3 * chance(i, 4), y = top + 0.9 * (chance(i, 6) - 0.5), back = s - depth, a = (chance(i, 7) - 0.5) * 70 * DEG;
          const at: P = back < 0 ? [-4.3 + s, y] : [-4.3 + depth - back * Math.cos(a), y + back * Math.sin(a)];
          if (at[0] > -4.2 && Math.abs(at[1]) < 4.3 && at[1] > 0.3) p.disc(...at, 0.11, { fill: 'danger', thick: 0 });
        }
        // Radio: out, then back
        const c = 3.4, reach = Math.min(ballX - 0.7, -4.2 + c * t), away = 8.1 / c, home = Math.max(-4.2, ballX - 0.7 - c * Math.max(0, t - away));
        wave(p, -4.2, reach, low + 0.35, 1.25, 0.32, c * t, 'signal', 0.14);
        if (t > away) wave(p, home, ballX - 0.7, low - 0.55, 1.25, 0.24, -c * t, 'signal', 0.09);
        p.box(-4.9, top, 1.1, 1.5, { fill: 'graphite', round: 0.2 });
        p.disc(-4.5, top, 0.3, { fill: 'danger', thick: 0.03 });
        radar(p, -4.9, low);
        p.label('laser sees fog', -3.4, 3.3, 'danger', 'up');
        p.label(t > 2 * away ? 'radar sees the ball' : 'radar', -3.4, -3.5, 'signal', 'down');
      },
    },
    {
      say: 'Radar even feels {v:speed}. The ball runs into the waves, so the echo comes back {v:squeezed}. The faster the ball, the tighter the waves.',
      alt: 'Wave crests leave a radar evenly spaced. They bounce off a ball that comes closer, and return closer together.',
      seconds: 7, still: 3.4,
      draw(p, t) {
        // Every crest flies at `c`, meets the moving ball, and flies back. The ball is drawn far too fast, or nobody would see it.
        const c = 2.6, v = 0.62, beat = 0.5, from = -4.3, start = 4.9, at = start - v * t;
        p.mat();
        for (let k = -9; k * beat < t; k++) {
          const born = k * beat, out = from + c * (t - born), meet = (start - 0.6 - from + c * born) / (c + v), home = start - 0.6 - v * meet - c * (t - meet);
          if (out < at - 0.6) p.line([[out, 0.35], [out, 2.1]], 'signal', { width: 0.16 });
          else if (home > from + 0.1) p.line([[home, -0.35], [home, -2.1]], 'velocity', { width: 0.16 });
        }
        p.line([[from, 0], [at, 0]], 'white', { width: 0.04, dash: true });
        radar(p, -4.9, 0, 1.4);
        ball(p, at, 0, 0.85);
        p.arrow(at - 0.1, 0, -1.5, 0, 'velocity', { width: 0.34 });
        const even = c * beat, tight = (even * (c - v)) / (c + v);
        p.measure([-3, 2.65], [-3 + even, 2.65], 'out: even', 'signal');
        p.measure([-3, -2.65], [-3 + tight, -2.65], 'back: squeezed', 'velocity', { side: 'down' });
      },
    },
    {
      say: 'Radar mixes the echo with the wave it sends. The two drift apart and beat. Count the {f:beats}, and you know the {v:speed}.',
      alt: 'A ball with a speed arrow. Below, a graph of ten milliseconds: the faster the ball, the more beats fit in.',
      seconds: 5, still: 4,
      drag: { v: { label: 'Ball speed', min: 0, max: 1.5, value: 0.2, step: 0.05, at: ({ v }) => [3.7 - 0.9 - 2.4 * v, 2.6] } },
      numbers: ({ v }) => ({ v, w: LAMBDA, f: (2 * v) / LAMBDA }),
      formula: 'f = 2 * v / w',
      twice: 'Twice the {v:speed}: twice the {f:beats}. The 2 is there because the distance shrinks out and back.',
      draw(p, t, { v, f }) {
        p.mat();
        const long = 0.9, wide = 5.6;
        wave(p, -4.2, 3, 0.95, long, 0.26, t * 1.2, 'signal', 0.1);
        p.measure([-3.2, 1.45], [-3.2 + long, 1.45], '3.9 mm', 'signal');
        radar(p, -4.9, 1.9, 1.3);
        ball(p, 3.9, 2.1, 0.95);
        if (v > 0) p.arrow(2.9, 2.6, -2.4 * v, 0, 'velocity', { width: 0.34 });
        p.label(`${num(v, 2)} m/s`, 3.9, 3.1, 'velocity', 'up');
        const graph = axes(p, { x: 0, y: -2.35, w: 11.6, h: wide * 0.82, from: [0, -1.25], to: [10, 1.25], names: ['time, ms', 'echo × sent wave'], marksX: [0, 5] });
        graph.curve((ms) => Math.cos(TAU * f * ms * 0.001), 'energy', { until: 10 * ease(t, -1.5, 1.6), points: 240, width: 0.13 });
        p.label(v > 0 ? `${num(f * 0.01, 1)} beats in 10 ms` : 'no beats: it stands still', 3, -0.75, 'energy', 'up');
      },
    },
    {
      say: 'Only {v:speed along the beam} counts. A ball that crosses it gives no beats. In the game, a near ball is not always the next one.',
      alt: 'A ball rolls past a radar. The arrow along the beam is long while the ball comes closer, shrinks to nothing as it passes, then points away.',
      seconds: 8, still: 1.6,
      draw(p, t) {
        const from: P = [0, -3.2], x = mix(-4.9, 4.9, t / 8), y = 1.5, dx = x - from[0], dy = y - from[1], far = Math.hypot(dx, dy), full = 2.4;
        const along = (-dx / far) * full; // above 0: it comes closer
        p.mat();
        p.line([from, [x, y]], 'signal', { width: 0.08, dash: true, alpha: 0.6 });
        p.at(...from, { turn: 90 * DEG }, () => radar(p, 0, 0, 1.2));
        p.line([[-5.3, y], [5.3, y]], 'white', { width: 0.05, dash: true });
        ball(p, x, y, 0.7);
        if (x < 3.4) p.arrow(x, y, full, 0, 'graphite', { width: 0.2, alpha: 0.75 });
        p.arrow(x, y, (-dx / far) * along, (-dy / far) * along, 'velocity', { width: 0.36 });
        p.label(along > 0.5 ? `comes ${num(along / full, 1)} m/s` : along < -0.5 ? `leaves ${num(-along / full, 1)} m/s` : 'across: no speed', clamp(x, -3.5, 3.5), y + 0.95 + 1.5 * during(t, 5, 8.6, 1), 'velocity', 'up');
        p.label('radar', 0.9, -3.4, 'signal', 'right');
      },
    },
  ],
  live: {
    formula: 'f = 2 * v / w',
    every: 0.3,
    say: ({ radar }) => (radar ? 'The fastest echo. No beats: it stands still.' : 'The laser gets no beats out of the fog.'),
  },
  won: ({ best }) => (best > 0 ? `Radar felt the fastest ball at {v:${num(best, 2)} m/s} through the fog: {f:${num((2 * best) / LAMBDA)} beats} a second. That is why you met the faster ball first, even when it was farther away.`
    : 'You never switched to radar, so every ball came out of the fog as a surprise. Radar feels each {v:speed} before you see the ball.'),
});
