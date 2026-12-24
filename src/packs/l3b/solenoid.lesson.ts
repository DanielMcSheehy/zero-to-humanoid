import { axes, clamp, DEG, defineLesson, during, ease, head, mix, num, robot, spring, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';

const COIL = 14 * 0.037 ** 2; // N·m², the coil of the game: 14 N at 3.7 cm
const NEAR = 0.037, FAR = 0.087; // metres between the rod and the coil, pulled in and hanging out
const pull = (gap: number) => COIL / gap ** 2;

/** Way of the rod in the game after the power comes on, in steps of 1 ms: pull against spring, weight and damping. */
const WAY = (() => {
  const way = [0], h = 1e-4, mass = 0.06;
  for (let i = 1, y = 0, v = 0; y < FAR - NEAR; i++) {
    v += ((pull(FAR - y) - 22 * (y + 0.025) - 0.5 * v - 9.81 * mass) / mass) * h;
    y = Math.min(FAR - NEAR, y + v * h);
    if (i % 10 === 0 || y === FAR - NEAR) way.push(y);
  }
  return way;
})();
const wayAt = (ms: number) => WAY[Math.min(WAY.length - 1, Math.max(0, Math.floor(ms)))];

/** A coil cut open, lying down: two stacks of wire around a bore, and an iron stop at its left end. x is the face of that stop. */
function coilCut(p: Pen, x: number, y: number, on: number, long = 3.6): void {
  const n = Math.round(long / 0.46);
  p.box(x + long / 2 - 0.5, y, long + 1.5, 3.5, { fill: 'graphite', round: 0.25 });
  p.box(x + long / 2, y, long + 0.9, 1.25, { fill: '#e6ebf2', thick: 0, round: 0 });
  p.box(x - 0.45, y, 0.9, 1.25, { fill: 'iron', round: 0.05, thick: 0.03 });
  for (const side of [-1, 1]) for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) {
    const at: P = [x + ((i + 0.5) * long) / n, y + side * (0.88 + row * 0.44)];
    p.disc(...at, 0.2, { fill: '#b06a3b', thick: 0 });
    if (on > 0.02) p.fade(on, () => p.disc(...at, 0.2, { fill: 'electric', thick: 0 }));
  }
}

/** The iron rod. x is its tip on the left. */
const rod = (p: Pen, x: number, y: number, long: number) => p.box(x + long / 2, y, long, 0.95, { fill: 'steel', round: 0.1 });

export default defineLesson({
  symbols: {
    F: { name: 'pull', color: 'force', unit: 'N', digits: 1 },
    g: { name: 'gap', color: 'signal', unit: 'cm', digits: 1, times: 100 },
    C: { name: 'coil strength', color: 'electric', unit: 'N·cm²', times: 1e4 },
  },
  steps: [
    {
      say: 'Click, and the door is open. Inside an electric lock there is no motor, only a {electric:coil of wire} and an iron rod.',
      alt: 'A robot stands at a closed door. In the wall, cut open, a coil lights up and pulls a rod out of the door. The door swings open and the robot rolls in.',
      seconds: 8,
      still: 3.4,
      draw(p, t) {
        const on = during(t, 1.8, 7.3, 0.15), back = 1.5 * (ease(t, 1.9, 2.1) - ease(t, 7.3, 7.5)), open = ease(t, 2.5, 3.6), walk = ease(t, 3.8, 5.2);
        const left = -2.3, wide = 3.5, swing = wide * Math.cos(open * 76 * DEG), low = -3.8, high = 3.6;
        p.floor(low);
        p.box(0, 4.1, 11.6, 1, { fill: 'stone', round: 0.1 });
        p.box(3.65, 0, 4.3, 7.6, { fill: 'stone', round: 0.1 });
        p.box(left + wide / 2, -0.1, wide, 7.4, { fill: '#fff1cf', thick: 0, round: 0 });
        if (walk > 0) robot(p, mix(-4.2, -0.35, walk), low + 0.05, { size: 4.6, mood: 'happy', look: 0.5 });
        p.shape([[left, low], [left + swing, low - 0.35 * open], [left + swing, high - 0.35 * open], [left, high]], { fill: 'sky' });
        p.disc(left + swing * 0.84, -1.3, 0.17, { fill: 'brass' });
        if (walk <= 0) robot(p, -4.2, low + 0.05, { size: 4.6, mood: open > 0.4 ? 'happy' : 'calm', look: 0.7, right: t > 1.1 && t < 2.1 ? [-3, 0.4] : undefined });
        p.box(3.65, 0.6, 3.7, 3.3, { fill: 'graphite', round: 0.2 });
        p.box(2.15, 0.6, 1.3, 0.7, { fill: '#e6ebf2', thick: 0, round: 0 });
        p.at(3.2, 0.6, { scale: 0.62 }, () => coilCut(p, 0.6, 0, on, 2.76));
        p.box(1.95 + back, 0.6, 2.5, 0.5, { fill: 'steel', round: 0.08 });
        p.label(on > 0.5 ? 'power on' : 'power off', 3.6, 2.4, 'electric', 'up');
        if (t > 2.6 && t < 5.2) tick(p, 3.6, -2.2, t - 2.6, 0.7);
      },
    },
    {
      say: '{electric:Current on}: the coil turns into a magnet and {F:pulls} the iron rod in. Current off: a spring pushes the rod back out.',
      alt: 'A coil cut open. With current, field lines appear around it and the rod jumps in. Without current, the lines vanish and a spring pushes the rod out again.',
      seconds: 6,
      still: 2.6,
      draw(p, t) {
        const on = during(t, 1, 3.6, 0.12), inside = ease(t, 1.15, 1.5) - ease(t, 3.6, 4), x = -3.6, y = 0.2, tip = mix(x + 3.3, x + 0.15, inside);
        p.mat();
        coilCut(p, x, y, on);
        for (const [a, b, way] of [[3, 0.95, 1], [3.5, 1.7, 1], [3, 0.95, -1], [3.5, 1.7, -1]] as const) {
          const loop = Array.from({ length: 49 }, (_, i): P => [x + 1.8 + a * Math.cos((i * TAU) / 48) * 0.72, y + way * (1.35 + 0.35 * b) + b * 1.05 * Math.sin((i * TAU) / 48)]);
          p.fade(on * 0.85, () => p.line(loop, 'white', { width: 0.08, dash: true }));
        }
        spring(p, [x + 4.15, y], [tip + 5.6, y], { turns: 6, width: 1.5 });
        rod(p, tip, y, 6);
        p.box(tip + 5.7, y, 0.35, 1.9, { fill: 'graphite', round: 0.08 });
        if (t > 1 && t < 3.6) p.arrow(tip + 5.4, y - 2, -2.6, 0, 'force', { width: 0.4 });
        if (t > 1 && t < 3.6) p.label('coil pulls', tip + 4.1, y - 2.2, 'force', 'down');
        if (t > 3.6 && t < 5.4) p.arrow(tip + 3.2, y - 2, 1.3, 0, 'force', { width: 0.26 });
        if (t > 3.6 && t < 5.4) p.label('spring pushes', tip + 3.8, y - 2.2, 'force', 'down');
        p.label(on > 0.5 ? 'on' : 'off', x + 1.8, 3.6, 'electric', 'up');
      },
    },
    {
      say: 'A magnet reaches only a short way. Push the rod towards the coil, close the {g:gap}, and feel how the {F:pull} shoots up.',
      alt: 'A rod in front of a coil can be dragged closer. The orange pull arrow grows from 2.5 to 14 newtons, and a curve below climbs steeply.',
      seconds: 3,
      drag: { g: { label: 'Gap', min: NEAR, max: FAR, value: FAR, step: 0.001, at: ({ g }) => [-3.4 + g * 80 + 1.1, 1.9] } },
      numbers: ({ g }) => ({ C: COIL, F: pull(g) }),
      formula: 'F = C / g^2',
      twice: 'Twice the {g:gap}: only a quarter of the {F:pull}.',
      draw(p, t, { g, F }) {
        const x = -3.4, y = 1.9, tip = x + g * 80;
        p.mat();
        coilCut(p, x, y, 0.85 + 0.15 * Math.sin(t * TAU));
        p.bleed(() => rod(p, tip, y, 9 - tip));
        p.arrow(tip - 0.05, y, -F * 0.2, 0, 'force', { width: 0.5 });
        p.line([[tip, y + 0.5], [tip, 4.2]], 'signal', { width: 0.06, dash: true });
        p.measure([x, 4.1], [tip, 4.1], `${num(g * 100, 1)} cm`, 'signal', { side: 'up' });
        const graph = axes(p, { x: 0, y: -2.7, w: 11, h: 4, from: [3.7, 0], to: [9, 15], names: ['gap, cm', 'pull, N'], marksX: [4, 6, 8], marksY: [0, 5, 10] });
        graph.curve((a) => pull(Math.max(NEAR, a / 100)), 'force');
        graph.dot(g * 100, F, 'force', 0.22);
        p.label(`${num(F, 1)} N`, ...graph.at(g * 100, F), 'force', g < 0.05 ? 'right' : 'up');
      },
    },
    {
      say: 'That is why it clicks. In slow motion: a lazy start, then every hundredth of a second a bigger jump, and a snap at the end.',
      alt: 'Seven pictures of the rod below each other, 10 milliseconds apart. First it hardly moves, in the last one it jumps the longest way.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const ms = clamp((t - 0.6) / 5.4) * 60.9, x = -3.6, unit = 100 * 1.12;
        p.mat();
        p.box(x - 0.6, 0.1, 1.1, 8.6, { fill: 'iron', round: 0.15 });
        for (let i = 0; i <= 6; i++) {
          const y = 3.7 - i * 1.2, now = i === Math.min(6, Math.floor(ms / 10)), at = Math.min(ms, i * 10), tip = x + (FAR - NEAR - wayAt(now && i < 6 ? ms : i === 6 ? ms : at)) * unit + 0.05;
          if (ms < i * 10 - 0.01 && !(i === 6 && now)) continue;
          p.bleed(() => p.box(tip + 4, y, 8, 0.72, { fill: 'steel', round: 0.1 }));
          if (i > 0) {
            const before = x + (FAR - NEAR - wayAt((i - 1) * 10)) * unit + 0.05;
            p.line([[before, y + 0.85], [before, y - 0.3]], 'white', { width: 0.07, dash: true });
            if (before - tip > 0.12) p.box((before + tip) / 2, y, before - tip, 0.4, { fill: 'velocity', round: 0.05, thick: 0 });
          }
          if (i % 2 === 0) p.label(`${i * 10} ms`, 4.9, y, 'signal', 'left');
        }
        if (t > 6) p.label('click!', x + 0.4, -4.15, 'velocity', 'left');
      },
    },
    {
      say: 'Pinball kickers and valves live from this snap. In the game you build locks: the longer the bolt, the wider the gap at the start.',
      alt: 'A pinball rolls down a slope. As it touches the kicker, a coil lights up, a rod snaps up and the ball flies away.',
      seconds: 5,
      still: 2.35,
      draw(p, t) {
        const hit = 2, k = clamp(t / hit), up = Math.max(0, t - hit), on = during(t, hit - 0.12, hit + 0.45, 0.08), kick = 0.8 * (ease(t, hit - 0.04, hit + 0.04) - ease(t, hit + 0.4, hit + 0.7));
        const ball: P = up > 0 ? [0.1 + 1.6 * up, -0.55 + 7.2 * up - 1.4 * up * up] : [-4.4 + 4.5 * k * k, 2.1 - 2.65 * k * k];
        p.mat();
        p.at(-2.5, 0.72, { turn: Math.atan2(-2.65, 4.5) }, () => p.box(0, -0.12, 5.2, 0.3, { fill: 'wood' }));
        p.box(3.4, 0.2, 1.6, 0.3, { fill: 'wood', turn: 32 * DEG });
        for (const [x, y] of [[-1.6, 3.4], [3.9, 3]] as const) {
          p.disc(x, y, 0.75, { fill: 'rose' });
          p.disc(x, y, 0.42, { fill: 'white', thick: 0 });
        }
        p.at(0.1, -3.2, { turn: 90 * DEG, scale: 0.62 }, () => {
          coilCut(p, -1.7, 0, on);
          rod(p, -0.9 + kick / 0.62, 0, 4.1);
        });
        p.box(0.1, -1.05 + kick, 0.95, 0.24, { fill: 'graphite', round: 0.1 });
        p.bleed(() => p.disc(...ball, 0.45, { fill: 'steel' }));
        if (on > 0.4) p.label('snap!', 1.2, -1.4, 'electric', 'right');
        head(p, -4.2, -2.6, 1.6, up > 0 && up < 2.4 ? 'happy' : 'calm', up > 0 ? 0.3 : 0.8);
      },
    },
  ],
  live: {
    formula: 'F = C / g^2',
    say: ({ testing }) => (testing ? 'The test of this coil. How far does it beat the spring?' : 'Watch the {g:gap} close and the {F:pull} grow.'),
  },
  won: ({ longest, pull: start, against }) => `Your longest gap was {g:${num(longest * 100, 1)} cm}. Even there the coil pulled {F:${num(start, 1)} N} against a spring of {F:${num(against, 1)} N}. Once the bolt moved, the pull grew and it snapped in.`,
});
