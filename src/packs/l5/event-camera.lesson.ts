import { axes, clamp, defineLesson, ease, head, mix, noise, num, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { rgb, screen } from './learn-l5-vision.ts';

const CHANGE = 0.12; // a pixel reports when its light changed by this share, as in the game
const DARK = [24, 30, 54] as const, UP = [255, 255, 255] as const, DOWN = [64, 160, 255] as const; // the event picture of the game
/** Colour of an event pixel: k from -1, just darker, over 0, silent, to 1, just brighter. */
function spark(k: number): string {
  const to = k > 0 ? UP : DOWN, a = Math.min(1, Math.abs(k));
  return rgb(mix(DARK[0], to[0], a), mix(DARK[1], to[1], a), mix(DARK[2], to[2], a));
}

/** A machine of the game on its rubber feet. x, y is the middle of its box. */
function machine(p: Pen, x: number, y: number, size: number, fill: 'mint' | 'sky' | 'rose' | 'wood', foot = x): void {
  for (const side of [-1, 1]) p.box(foot + side * 0.32 * size, y - 0.75 * size, 0.2 * size, 0.6 * size, { fill: 'rubber', round: 0.04 });
  p.box(x, y, 1.2 * size, size, { fill, round: 0.12 * size });
  p.disc(x, y - 0.02 * size, 0.3 * size, { fill: 'graphite', thick: 0.03 });
  p.disc(x, y - 0.02 * size, 0.12 * size, { fill: 'steel', thick: 0 });
}

/** The light that falls on the pixel of step 3: a soft shadow comes and goes. */
const light = (t: number) => 200 - 70 * ease(t, 0.8, 2.6) + 90 * ease(t, 4.4, 6.6) - 20 * ease(t, 7.2, 8.4);
/** Every report of that pixel until the end: when, and the light it then remembers. */
const REPORTS = (() => {
  const found = [{ at: 0, light: light(0), up: true }];
  for (let i = 1; i <= 900; i++) {
    const now = light(i / 100), { light: before } = found[found.length - 1];
    if (Math.abs(now - before) > CHANGE * before) found.push({ at: i / 100, light: now, up: now > before });
  }
  return found;
})();

// What the camera of step 4 looks at: machines side by side, forever. Everything in pixels.
const COLS = 44, ROWS = 20, GAP = 15;
/** Brightness of the scene, column and row counted from the middle one. The machine in the middle is `shift` off its place. */
function scene(x: number, y: number, shift: number): number {
  const k = Math.round(x / GAP), dx = x - k * GAP - (k === 0 ? shift : 0), d = Math.hypot(dx, y);
  if (y > 8) return 90; // the shelf
  if (Math.abs(dx) < 4.6 && Math.abs(y) < 4) return d < 1 ? 190 : d < 2.6 ? 60 : 150;
  return y >= 4 && Math.abs(Math.abs(x - k * GAP) - 2.6) < 0.9 ? 40 : 215;
}

export default defineLesson({
  symbols: {
    L: { name: 'light now', color: 'velocity' },
    L_0: { name: 'light before' },
    c: { name: 'change', color: 'signal', unit: '%', times: 100 },
    v: { name: 'camera speed', color: 'velocity', unit: 'cm/s' },
  },
  steps: [
    {
      say: 'This machine shakes 30 times a second. A robot\'s camera also takes 30 pictures a second, so they all look {danger:the same} and nothing seems wrong.',
      alt: 'A shaking machine, slowed down, next to the wave of its motion. A normal camera takes one picture per swing, always at the same spot, so all its pictures are equal.',
      seconds: 8, still: 7.2,
      draw(p, t) {
        const wave = (s: number) => Math.sin(s * TAU / 1.6 + 0.9);
        p.floor(-0.6);
        machine(p, -4.2 + 0.42 * wave(t), 1.7, 1.75, 'mint', -4.2);
        const graph = axes(p, { x: 1.75, y: 2.05, w: 7.7, h: 4.6, from: [0, -1.5], to: [8, 1.5], names: ['time', 'where it is'] });
        graph.curve(wave, 'velocity', { until: t, points: 200 });
        for (let i = 0; i < 5; i++) {
          const shot = 0.4 + i * 1.6, fresh = 1 - ease(t, shot, shot + 0.5);
          if (t < shot) break;
          graph.now(shot);
          graph.dot(shot, wave(shot), 'danger', 0.18);
          const x = -4.75 + i * 2.38;
          p.box(x, -3, 2.15, 2.5, { fill: 'white', round: 0.1 });
          p.box(x, -2.85, 1.85, 1.9, { fill: '#c9cede', round: 0, thick: 0 });
          machine(p, x + 0.2 * wave(shot), -2.6, 0.85, 'mint', x);
          p.fade(fresh, () => p.box(x, -3, 2.15, 2.5, { fill: 'white', round: 0.1, thick: 0 }));
        }
        graph.dot(t, wave(t), 'velocity', 0.14);
        if (t > 3.8) p.label('always the same spot', ...graph.at(5, 1.4), 'danger', 'up');
      },
    },
    {
      say: 'An event camera takes no pictures. Each pixel waits, and reports only when it gets {velocity:darker} or brighter.',
      alt: 'A dark ball moves over a grid of large pixels. On the event camera only the pixels at its edges light up: blue in front, white behind.',
      seconds: 6, still: 2.1,
      draw(p, t) {
        const cols = 13, rows = 13, ball = (s: number): P => [6.5 + 3.4 * Math.sin((s * TAU) / 6), 6.5 + 2.2 * Math.sin((s * TAU) / 3)];
        const seen = (c: number, r: number, [x, y]: P) => clamp(2.6 - Math.hypot(c + 0.5 - x, r + 0.5 - y) + 0.5), now = ball(t), before = ball(t - 0.16), wide = 5.3;
        p.mat();
        screen(p, -2.95, 0.2, wide, cols, rows, (c, r) => { const k = 225 - 150 * seen(c, r, now); return rgb(k, k, k); });
        screen(p, 2.95, 0.2, wide, cols, rows, (c, r) => spark((seen(c, r, before) - seen(c, r, now)) * 1.6));
        p.label('normal camera', -2.95, 3.15, 'signal', 'up');
        p.label('event camera', 2.95, 3.15, 'signal', 'up');
        p.label('darker', 1.6, -2.85, 'velocity', 'down');
        p.label('brighter', 4.3, -2.85, 'signal', 'down');
      },
    },
    {
      say: 'Watch one pixel. It remembers the {L_0:light} of its last report. When the light has {c:changed} by 12 %, it reports again and remembers that.',
      alt: 'A graph of the light on one pixel. A band lies around the remembered value. Whenever the curve leaves the band, a mark appears below and the band jumps to the new value.',
      seconds: 9, still: 6.2,
      formula: 'c = (L - L_0) / L_0',
      twice: 'In light {velocity:twice} as bright it also takes twice the difference. So it works by day and by night.',
      numbers(_, t) {
        const L = light(t), L_0 = REPORTS.findLast((r) => r.at <= t)!.light;
        return { L, L_0, c: (L - L_0) / L_0 };
      },
      draw(p, t, { L, L_0 }) {
        const graph = axes(p, { x: 0, y: 0.75, w: 11.6, h: 7.6, from: [0, 90], to: [9, 260], names: ['time', 'light on the pixel'], marksY: [100, 150, 200] });
        REPORTS.forEach((r, i) => {
          if (r.at > t) return;
          const end = Math.min(t, REPORTS[i + 1]?.at ?? 9), low = r.light * (1 - CHANGE), high = r.light * (1 + CHANGE);
          p.area([graph.at(r.at, low), graph.at(end, low), graph.at(end, high), graph.at(r.at, high)], 'signal', 0.16);
          graph.line([[r.at, r.light], [end, r.light]], 'signal', { width: 0.06, dash: true });
          if (i === 0) return;
          const [x] = graph.at(r.at, 0), pop = 1 - ease(t, r.at, r.at + 0.5);
          p.box(x, -4, 0.24, 1, { fill: r.up ? 'white' : '#40a0ff', round: 0.06, thick: 0.03 });
          graph.dot(r.at, r.light, 'signal', 0.13 + 0.15 * pop);
        });
        graph.curve(light, 'velocity', { until: t, width: 0.13 });
        graph.dot(t, L, 'velocity', 0.19);
        const [x, y] = graph.at(t, L), change = (L - L_0) / L_0;
        p.label(`${change > 0 ? '+' : ''}${num(100 * change)} %`, x, y, 'signal', t > 6 ? 'down' : 'right');
        p.label('calls', -5.6, -4, 'signal', 'right');
      },
    },
    {
      say: 'Slow your camera down. While it {v:moves}, every edge in sight changes. At rest, only what moves by itself still glows.',
      alt: 'The picture of an event camera that slides past a row of machines. All outlines glow. When the camera stops, everything goes dark except one shaking machine.',
      drag: { v: { label: 'Camera speed', min: 0, max: 10, value: 8, step: 1, at: ({ v }) => [-4 + 0.8 * v, -4.2] } },
      draw(p, t, { v }) {
        const slide = (s: number) => v * s * 0.7, shake = (s: number) => 0.7 * Math.sin(s * 9), step = 0.1, tremble = Math.floor(t * 12);
        p.mat();
        screen(p, 0, 1.2, 11, COLS, ROWS, (col, row) => {
          const x = col + 0.5 - COLS / 2, y = row + 0.5 - 9;
          // A call glows for a moment. A pixel sees the light of its whole square, so it notices a part of a pixel of motion.
          for (let ago = 0; ago < 3; ago++) {
            const s = t - ago * step;
            let now = 0, before = 0;
            for (const part of [-0.4, -0.2, 0, 0.2, 0.4]) {
              now += scene(x + part + slide(s), y, shake(s));
              before += scene(x + part + slide(s - step), y, shake(s - step));
            }
            const change = (now - before) / before;
            if (Math.abs(change) > CHANGE) return spark(Math.sign(change) * (1 - 0.3 * ago));
          }
          return spark(noise(col + COLS * row, tremble) > 3 ? 0.8 : 0);
        });
        p.line([[-4, -4.2], [4, -4.2]], 'white', { width: 0.2 });
        p.label(v === 0 ? 'camera at rest' : `camera: ${num(v)} cm/s`, 0, -2.1, 'velocity', 'down');
      },
    },
    {
      say: 'The reports come within microseconds, so a drone can dodge a ball. In the game, watch what glows when your camera {velocity:rests}.',
      alt: 'A ball flies towards a drone. The normal camera shows it at a few places only. The event camera draws an unbroken trail, and the drone dips out of the way.',
      seconds: 6, still: 3.4,
      draw(p, t) {
        const fly = clamp((t - 0.7) / 3.2), from: P = [-5.3, 1.1], x = mix(from[0], 6.6, fly), path = (at: number) => 1.1 + 2.2 * (1 - ((at + 0.2) / 5.4) ** 2), dodge = ease(t, 1.7, 2.5) - ease(t, 4.8, 5.8);
        p.bleed(() => p.box(0, 0, 40, 16, { fill: '#232a45', round: 0, thick: 0 }));
        p.floor(-4);
        p.bleed(() => {
          for (let i = 0; i < 90; i++) {
            const at = mix(from[0], x, i / 90), side = i % 2 ? 1 : -1;
            p.disc(at + 0.12 * noise(i), path(at) + side * 0.4 + 0.06 * noise(i, 2), 0.08, { fill: side > 0 ? 'velocity' : 'white', thick: 0 });
          }
          // One picture every half second of this slow motion.
          for (let shot = 0.9; shot < Math.min(t, 3.8); shot += 0.95) {
            const at = mix(from[0], 6.6, clamp((shot - 0.7) / 3.2));
            p.arc(at, path(at), 0.6, 0, TAU, 'rose', { width: 0.09 });
          }
          if (fly < 1) p.disc(x, path(x), 0.45, { fill: 'rose' });
        });
        const dx = 3.1, dy = path(3.1) - 0.2 - 3.4 * dodge + 0.08 * Math.sin(t * 5);
        p.box(dx, dy + 0.62, 3, 0.16, { fill: 'graphite', round: 0.08 });
        for (const side of [-1, 1]) {
          p.box(dx + side * 1.45, dy + 0.8, 0.14, 0.4, { fill: 'graphite', round: 0.04 });
          p.box(dx + side * 1.45, dy + 1.02, 1.5 * Math.abs(Math.cos(t * 23 + side)) + 0.2, 0.1, { fill: 'steel', round: 0.05, thick: 0 });
        }
        head(p, dx, dy, 1.15, t > 1.5 && t < 2.6 ? 'worried' : t > 2.6 ? 'happy' : 'calm', -1);
        p.label('normal: a few pictures', -3.4, -1.5, 'signal', 'down');
        p.label('event: every bit of the way', -2.6, 4.2, 'velocity', 'up');
        tick(p, 5, 3.4, t - 4, 0.5);
      },
    },
  ],
  live: {
    formula: 'c = (L - L_0) / L_0',
    every: 0.4,
    say: ({ still }) => (still ? 'Your camera rests. The pixel that changed most:' : 'Your camera moves, so every edge changes.'),
  },
  won: ({ loud, quiet }) => `Camera at rest: ${quiet < 0 ? '' : `about ${num(quiet)} calls a second from healthy machines, `}${num(loud)} from the last loose one. That is how a tremble under 1 mm gave itself away.`,
});
