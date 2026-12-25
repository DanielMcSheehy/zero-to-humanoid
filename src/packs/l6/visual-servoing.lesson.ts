import { axes, clamp, cross, defineLesson, ease, face, mix, num, robot, TAU, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const LATE = 0.47; // s, the slow camera link of the game

/** The part of the game: a small pink cube, from above. */
const cube = (p: Pen, x: number, y: number, size: number, turn = 0) => {
  p.box(x, y, size, size, { fill: 'rose', turn, round: 0.12 });
  p.box(x, y, size * 0.6, size * 0.6, { fill: '#f1c9cd', turn, round: 0.1, thick: 0 });
};
/** The hand from the side: the camera at `x`, `y` looks straight down, and the suction cup hangs below it. */
function eye(p: Pen, x: number, y: number, table: number, seen: 'signal' | 'goal' = 'signal', cone = 1.9): void {
  p.bleed(() => {
    p.area([[x, y], [x - cone, table], [x + cone, table]], seen, 0.14);
    for (const side of [-1, 1]) p.line([[x, y], [x + side * cone, table]], seen, { width: 0.05, alpha: 0.6 });
  });
  p.box(x, y + 0.35, 1.3, 0.85, { fill: 'graphite', round: 0.2 });
  p.disc(x, y - 0.05, 0.34, { fill: 'steel' });
  p.disc(x, y - 0.05, 0.2, { fill: '#1b2036', thick: 0 });
}

/** The offset over time when every picture is late: it moves by what was true a moment ago. Starts at 8 cm. */
const answers = new Map<number, number[]>();
function late(K: number): number[] {
  let e = answers.get(K);
  if (e) return e;
  e = [0.08];
  const dt = 0.01, wait = Math.round(LATE / dt);
  for (let i = 0; i < 600; i++) e.push(clamp(e[i] - K * dt * (i < wait ? 0.08 : e[i - wait]), -0.4, 0.4));
  answers.set(K, e);
  return e;
}

export default defineLesson({
  symbols: {
    v: { name: 'hand speed', color: 'velocity', unit: 'cm/s', digits: 1, times: 100 },
    K: { name: 'gain', unit: '/s', digits: 1 },
    e: { name: 'off centre', color: 'signal', unit: 'cm', digits: 1, times: 100 },
  },
  steps: [
    {
      say: 'A robot seldom knows exactly where a part lies. With a camera in its hand, it just moves until the part is in the {goal:middle} of the picture.',
      alt: 'The view from a camera above a table. A pink cube lies off to one side. The view slides until the cube sits in the green ring. The cube hops away, and the view follows again.',
      seconds: 9,
      still: 5.2,
      draw(p, t) {
        const spots: P[] = [[3.4, 2.2], [-0.4, -0.9], [3.7, 1.3]], at = (axis: 0 | 1) => {
          let c = 0;
          for (const [i, from] of [0.5, 4, 7.2].entries()) if (t > from) c = mix(c, spots[i][axis], 1 - Math.exp(-1.7 * (Math.min(t, [4, 7.2, 9][i]) - from)));
          return c;
        };
        const cx = at(0), cy = at(1), hop = t < 4 ? 0 : t < 7.2 ? 1 : 2, before = spots[Math.max(0, hop - 1)], now = spots[hop], k = hop === 0 ? 1 : ease(t, [0, 3.6, 6.8][hop] + 0.4, [0, 3.6, 6.8][hop] + 0.75);
        const x = mix(before[0], now[0], k) - cx, y = mix(before[1], now[1], k) - cy, off = Math.hypot(x, y);
        p.bleed(() => p.box(0, 0, 40, 40, { fill: '#7f93d6', round: 0, thick: 0 }));
        p.bleed(() => {
          for (let i = -12; i <= 12; i++) {
            p.line([[i * 1.5 - cx, -20], [i * 1.5 - cx, 20]], 'white', { width: 0.05, alpha: 0.4 });
            p.line([[-20, i * 1.5 - cy], [20, i * 1.5 - cy]], 'white', { width: 0.05, alpha: 0.4 });
          }
        });
        p.bleed(() => {
          p.disc(-2.6 - cx, 1.9 - cy, 0.7, { fill: 'brass' });
          p.box(0.8 - cx, -3.6 - cy, 1.7, 1, { fill: 'steel' });
        });
        cube(p, x, y, 1.7, 0.2);
        p.arc(0, 0, 1.35, 0, TAU, off < 0.5 ? 'goal' : 'white', { width: 0.12 });
        if (off > 0.5) p.line([[0, 0], [x, y]], 'signal', { width: 0.11 });
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.line([[sx * 5.6, sy * 3.6], [sx * 5.6, sy * 4.5], [sx * 4.7, sy * 4.5]], 'white', { width: 0.14 });
        p.label(off < 0.5 ? 'there!' : 'off centre', off < 0.5 ? 0 : x, off < 0.5 ? 1.5 : y + 1.1, off < 0.5 ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'Far {e:off centre}, the hand goes {v:fast}. Nearly there, it goes {v:slow}. It never asks where the part is, only where it is in the picture.',
      alt: 'From the side, a camera hand above a table and a cube to its right. A dark line shows how far off the cube is, a blue arrow the speed. As the line shrinks, so does the arrow, and the hand stops above the cube.',
      seconds: 8,
      still: 1.6,
      formula: 'v = K * e',
      twice: 'Twice as far {e:off centre}: twice the {v:speed}. So it slows down by itself.',
      numbers(_, t) {
        const e = 0.2 * Math.exp(-Math.max(0, t - 0.8)) * (1 - ease(t, 7.6, 8)) + 0.2 * ease(t, 7.6, 8);
        return { K: 1, e, v: e };
      },
      draw(p, _, { e, v }) {
        const M = 19, part = 1.9, table = -3.2, x = part - e * M;
        p.floor(table);
        eye(p, x, 1.3, table, e < 0.02 ? 'goal' : 'signal', 4.2);
        p.line([[x, 0.8], [x, table]], 'white', { width: 0.07, dash: true });
        cube(p, part, table + 0.5, 1);
        p.arrow(x, 3, v * 20, 0, 'velocity', { width: 0.36 });
        p.label(`${num(100 * v, 1)} cm/s`, x, 3.25, 'velocity', 'up');
        if (e > 0.012) p.measure([x, table], [part, table], `${num(100 * e, 1)} cm`, 'signal', { off: -0.75, side: 'down' });
        else p.label('in the middle', part, table - 0.5, 'goal', 'down');
      },
    },
    {
      say: 'Now the part {v:moves}. To keep up, the hand needs the same speed, and it gets that only by staying a little {e:behind}.',
      alt: 'Two belts carry a cube at the same speed, each followed by a camera hand. The hand with gain 1 trails 8 centimetres behind its cube, the hand with gain 2 only 4.',
      seconds: 6,
      still: 4,
      draw(p, t) {
        const M = 20, pace = 0.08, go = Math.max(0, t - 0.8), part = -4.6 + pace * go * M;
        p.mat();
        for (const [K, y] of [[1, 2.2], [2, -2.3]] as const) {
          const e = (pace / K) * (1 - Math.exp(-K * go)), x = part - e * M;
          p.box(0, y, 11, 2.6, { fill: 'stone', round: 0.2 });
          p.bleed(() => { for (let i = 0; i < 12; i++) { const a = -6 + ((i + ((go * pace * M) % 1)) % 12); if (Math.abs(a) < 5.3) p.line([[a, y - 1.1], [a, y + 1.1]], 'white', { width: 0.06, alpha: 0.35 }); } });
          cube(p, part, y, 1);
          p.arrow(part + 0.75, y, 1.25, 0, 'velocity', { width: 0.26 });
          p.arc(x, y, 0.95, 0, TAU, 'graphite', { width: 0.16 });
          p.line([[x - 0.3, y], [x + 0.3, y]], 'graphite', { width: 0.1 });
          p.line([[x, y - 0.3], [x, y + 0.3]], 'graphite', { width: 0.1 });
          if (e > 0.01) p.measure([x, y - 0.95], [part, y - 0.95], `${num(100 * e)} cm behind`, 'signal', { off: -0.35, side: 'down' });
          p.label(`gain ${K}`, -4.6, y + 1.2, 'signal', 'up');
        }
      },
    },
    {
      say: 'More gain helps, but a picture takes time: this robot sees what was true half a second ago. Move the gain and compare.',
      alt: 'A graph of how far the part is off centre. With a small gain the line creeps to the middle. With a large gain it shoots past again and again, further each time.',
      seconds: 7,
      still: 6.9,
      rule: 'Late pictures need a low gain: keep gain × delay well below 1.',
      drag: { K: { label: 'Gain', min: 0.4, max: 5, value: 4, step: 0.2, at: ({ K }) => [mix(-4.2, 4.2, (K - 0.4) / 4.6), -4.2] } },
      draw(p, t, { K }) {
        const all = late(K), now = Math.min(5, Math.max(0, t - 0.7)), at = (s: number) => all[Math.max(0, Math.round(s * 100))], e = at(now), old = at(now - LATE), M = 26;
        const show = (v: number) => clamp(v, -0.17, 0.17) * M;
        p.mat();
        p.line([[-4.2, -4.2], [4.2, -4.2]], 'white', { width: 0.12 });
        // Above: the table, seen in the frame of the part. The ring is the hand.
        p.box(0, 3.1, 11.4, 2.5, { fill: '#e6eaf5', round: 0.25 });
        cube(p, 0, 3.1, 1);
        p.fade(0.35, () => p.arc(-show(old), 3.1, 0.85, 0, TAU, 'signal', { width: 0.12 }));
        p.arc(-show(e), 3.1, 0.85, 0, TAU, 'graphite', { width: 0.18 });
        const speed = K * old;
        p.arrow(-show(e), 3.1, clamp(-show(e) + clamp(speed * 9, -2, 2), -5.5, 5.5) + show(e), 0, 'velocity', { width: 0.26 });
        if (Math.abs(e - old) > 0.02) p.label('what it sees', -show(old), 3.9, 'signal', 'up');
        const graph = axes(p, { x: 0, y: -0.9, w: 11.4, h: 5, from: [0, -20], to: [5, 20], names: ['time, s', 'off centre, cm'], marksX: [0, 1, 2, 3, 4], marksY: [-8, 0, 8] });
        graph.band(-2, 2);
        graph.line(Array.from({ length: 101 }, (_, i): P => [(now * i) / 100, clamp(100 * at((now * i) / 100), -18, 18)]), 'signal', { width: 0.14 });
        graph.dot(now, clamp(100 * e, -18, 18), 'signal');
        const wild = Math.max(...all.slice(300, 500).map(Math.abs)) > 0.02, swings = Math.min(...all.slice(0, 500)) < -0.02;
        if (now > 3) {
          p.label(!wild ? 'calm' : swings ? 'swings past, again and again' : 'too slow', ...graph.at(2.7, 18), wild ? 'danger' : 'goal', 'up');
          (wild ? cross : tick)(p, 4.9, 1, now - 3, 0.4);
        }
      },
    },
    {
      say: 'Drones that film you and robots that pick fruit steer like this. In the game, watch whether it lags or swings.',
      alt: 'A drone with a camera flies above a running robot and keeps it in the middle of its view, a little behind.',
      seconds: 8,
      still: 3,
      draw(p, t) {
        const run = (s: number) => track(s, [[0, -2.8], [3.4, 2.6], [4.6, 2.6], [7.8, -2.8]]), x = run(t), g = -3.6;
        let follow = -2.8;
        for (let i = 0; i < t * 50; i++) follow += (run(i / 50) - follow) * 0.04;
        const tilt = clamp((x - follow) * -0.16, -0.3, 0.3);
        p.floor(g);
        p.area([[follow, 2.4], [follow - 2, g], [follow + 2, g]], 'signal', 0.13);
        robot(p, x, g, { size: 3.6, mood: 'happy', look: Math.sign(run(t + 0.05) - x) * 0.8, lean: -(run(t + 0.05) - x) * 0.9 });
        p.at(follow, 3, { turn: tilt }, () => {
          p.bar([-2, 0.35], [2, 0.35], 0.2, { fill: 'graphite' });
          for (const side of [-1, 1]) {
            p.box(side * 2, 0.62, 1.7 * Math.abs(Math.cos(t * 31 + side)) + 0.15, 0.1, { fill: 'steel', thick: 0 });
            p.disc(side * 2, 0.42, 0.18, { fill: 'graphite' });
          }
          p.box(0, 0.25, 1.9, 0.95, { fill: 'shell', round: 0.3 });
          face(p, 0, 0.3, 1.1, 'happy');
          p.disc(0, -0.4, 0.3, { fill: 'graphite' });
        });
        p.arrow(follow, 4.6, clamp((x - follow) * 1.3, -2.2, 2.2), 0, 'velocity', { width: 0.26 });
      },
    },
  ],
  live: {
    formula: 'v = K * e',
    every: 0.25,
    say: ({ delay, pace, left }) => (left > 0 ? `Pictures ${num(delay, 1)} s old.${pace > 0 ? ` The part moves at {v:${num(100 * pace)} cm/s}.` : ''}` : 'All parts are in the box.'),
  },
  won: ({ calm, quick, run }) => `With pictures half a second old, a gain of ${num(calm, 1)} was calm enough. The fast part ran at {v:${num(100 * run)} cm/s}: a gain of ${num(quick, 1)} kept the hand only {e:${num((100 * run) / quick, 1)} cm} behind.`,
});
