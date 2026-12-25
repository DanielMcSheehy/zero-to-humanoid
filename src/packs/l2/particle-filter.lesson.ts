import { TAU, axes, chance, cross, defineLesson, ease, face, mix, noise, num, rings, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const M = 6.2; // units of the picture for one metre
const HALF: P = [0.85, 0.5], DOUBT = 0.045; // the lawn and the doubt of the game, in metres
const near = (off: number) => Math.exp(-0.5 * (off / DOUBT) ** 2);

/** A small robot from above, with an antenna. */
function listener(p: Pen, [x, y]: P, mood: 'calm' | 'happy' | 'worried' = 'calm'): void {
  p.disc(x, y, 0.52, { fill: 'graphite' });
  p.disc(x, y + 0.03, 0.4, { fill: 'shell', thick: 0.05 });
  face(p, x, y - 0.06, 0.6, mood);
}
/** What everybody looks for: a lost phone that rings. */
function phone(p: Pen, x: number, y: number, t: number): void {
  p.box(x, y, 0.42, 0.72, { fill: 'graphite', round: 0.1 });
  p.box(x, y + 0.03, 0.32, 0.5, { fill: 'sky', round: 0.04, thick: 0 });
  rings(p, x, y, t, { r: 0.9, color: 'signal' });
}
function lawn(p: Pen): void {
  p.mat();
  for (const s of [-1, 1]) {
    p.box(0, s * (HALF[1] * M + 0.1), HALF[0] * 2 * M + 0.4, 0.2, { fill: 'wood', round: 0.06 });
    p.box(s * (HALF[0] * M + 0.1), 0, 0.2, HALF[1] * 2 * M + 0.4, { fill: 'wood', round: 0.06 });
  }
}
const on = ([x, y]: P): P => [x * M, y * M];
const far = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const inside = ([x, y]: P) => Math.abs(x) < HALF[0] && Math.abs(y) < HALF[1];

/** One round of the filter: heavy guesses are copied, light ones die out. */
function draw(guesses: readonly P[], fits: (g: P) => number, count: number): { from: P; to: P }[] {
  const weights = guesses.map(fits), total = weights.reduce((a, b) => a + b, 0);
  let sum = 0, i = -1;
  return Array.from({ length: count }, (_, k) => {
    while (sum <= ((k + 0.5) / count) * total && i < guesses.length - 1) sum += weights[++i];
    const from = guesses[i], to: P = [from[0] + 0.012 * noise(k, 21), from[1] + 0.012 * noise(k, 22)];
    return { from, to: inside(to) ? to : from };
  });
}
const SPREAD: P[] = Array.from({ length: 4000 }, (_, i): P => [(2 * chance(i, 3) - 1) * HALF[0], (2 * chance(i, 5) - 1) * HALF[1]]);
const dust = (p: Pen, points: readonly P[], r = 0.085) => { for (const [x, y] of points) p.disc(x * M, y * M, r, { fill: 'signal', thick: 0 }); };

const LOST: P = [0.32, 0.34], FIRST: P = [-0.6, 0]; // the phone and the first place to listen
const HEARD = far(FIRST, LOST);
const SOWN = SPREAD.slice(0, 380), GROWN = draw(SOWN, (g) => near(far(g, FIRST) - HEARD), 300);

/** The way of step 3: along the line of the first place, then away from it. */
const CORNER = 0.76, END = 1.14;
const path = (u: number): P => (u < CORNER ? [FIRST[0] + u, 0] : [FIRST[0] + CORNER, CORNER - u]);
function second(u: number): { cloud: P[]; size: number; halves: boolean } {
  const here = path(u), heard = far(here, LOST);
  const cloud = draw(SPREAD, (g) => near(far(g, FIRST) - HEARD) * near(far(g, here) - heard), 260).map(({ to }) => to);
  const x = cloud.reduce((s, g) => s + g[0], 0) / cloud.length, y = cloud.reduce((s, g) => s + g[1], 0) / cloud.length;
  const below = cloud.filter((g) => g[1] < -0.12).length, between = cloud.filter((g) => Math.abs(g[1]) < 0.12).length;
  return { cloud, size: Math.sqrt(cloud.reduce((s, g) => s + (g[0] - x) ** 2 + (g[1] - y) ** 2, 0) / cloud.length), halves: below > 12 && below < 240 && between < 24 };
}

// Step 5: two rooms that look the same, and a corridor. The robot really wakes up in the right one.
const ROOMS = [-3, 1.6], DOOR = -0.4;
const HOUSE = Array.from({ length: 240 }, (_, i): P => [-5.2 + 10.4 * chance(i, 31), -3.9 + 7.7 * chance(i, 32)]);

export default defineLesson({
  symbols: {
    e: { name: 'miss', color: 'danger', unit: 'cm', times: 100, digits: 1 },
    s: { name: 'doubt', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    w: { name: 'weight', color: 'goal', unit: '%', times: 100 },
  },

  steps: [
    {
      say: 'One reading often leaves many places open. The robot hears how far away a phone rings, but not where. It may be anywhere on this ring.',
      alt: 'A robot on a lawn, seen from above. A ring around it shows the distance it hears. A question mark wanders along the ring. The robot digs at one place and finds nothing.',
      seconds: 8,
      still: 3.4,
      draw(p, t) {
        const here = on([-0.2, -0.08]), r = 0.38 * M, grown = ease(t, 0.4, 1.4), turn = track(t, [[1.6, 0.4], [4.6, 2.6]]), hole: P = [here[0] + r * Math.cos(2.6), here[1] + r * Math.sin(2.6)], lost: P = [here[0] + r * Math.cos(-0.5), here[1] + r * Math.sin(-0.5)], go = ease(t, 4.8, 6);
        lawn(p);
        p.arc(...here, r * grown, 0, TAU, 'signal', { width: 0.12, dash: true });
        if (t < 1.8) p.measure(here, [here[0] + r * grown, here[1]], '0.38 m', 'signal');
        for (let i = 0; i < 3; i++) if (t > 1.6 && t < 4.8) p.text('?', here[0] + r * Math.cos(turn + i * 2.1), here[1] + r * Math.sin(turn + i * 2.1), { size: 0.9 });
        if (go > 0.9) p.disc(...hole, 0.55, { fill: 'rubber', thick: 0 });
        cross(p, hole[0], hole[1] + 0.95, t - 6.1, 0.45);
        listener(p, [mix(here[0], hole[0] + 0.9, go), mix(here[1], hole[1] - 0.2, go)], t > 6 ? 'worried' : 'calm');
        if (t > 6.5) phone(p, ...lost, t);
      },
    },
    {
      say: 'So scatter many guesses and ask each one: if the phone were here, would it sound this far away? Good guesses are copied, bad ones go.',
      alt: 'Hundreds of dots lie all over the lawn. A ring lands on them. Dots far from the ring shrink and vanish. Dots on the ring split into many.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const here = on(FIRST), out = ease(t, 0.8, 2), kill = ease(t, 2.4, 3.6), split = ease(t, 4, 5.4);
        lawn(p);
        if (t < 4) for (const [i, g] of SOWN.entries()) {
          const w = near(far(g, FIRST) - HEARD), r = 0.1 * mix(ease(t, 0, 0.2 + 0.5 * chance(i, 8)), 1.6 * Math.sqrt(w), kill);
          if (r > 0.02) p.disc(g[0] * M, g[1] * M, r, { fill: 'signal', thick: 0 });
        }
        else dust(p, GROWN.map(({ from, to }): P => [mix(from[0], to[0], split), mix(from[1], to[1], split)]), 0.095);
        p.window(0, 0, 9, () => p.arc(...here, HEARD * M * out, -0.62, 0.62, 'signal', { width: 0.1, dash: true, alpha: 0.7 }));
        listener(p, here);
        p.label(t < 2.4 ? 'guesses everywhere' : t < 4 ? 'bad guesses go' : 'good guesses get copies', 0, -4.1, 'signal', 'down');
      },
    },
    {
      say: 'One place to listen is not enough. Drag the robot along its way and listen again. Which second place leaves the smallest cloud?',
      alt: 'The robot has listened on the left. As its second place moves along the line, the arc of guesses breaks into two clouds. When it leaves the line, one of the two clouds disappears.',
      seconds: 3,
      drag: { u: { label: 'Driven so far', min: 0, max: END, value: 0.05, step: 0.01, unit: 'm', digits: 2, at: ({ u }) => on(path(u)) } },
      draw(p, t, { u }) {
        const { cloud, size, halves } = second(u), here = path(u), small = size < 0.09;
        lawn(p);
        p.line([on(path(0)), on(path(CORNER)), on(path(END))], 'white', { width: 0.08, dash: true });
        p.window(0, 0, 9, () => {
          p.bleed(() => {
            for (const from of [FIRST, here]) {
              const r = far(from, LOST) * M, arc = Array.from({ length: 80 }, (_, i): P => [from[0] * M + r * Math.cos((i / 79) * TAU), from[1] * M + r * Math.sin((i / 79) * TAU)]);
              for (let i = 1; i < 80; i++) if (arc[i].every((v, k) => Math.abs(v) < HALF[k] * M) && arc[i - 1].every((v, k) => Math.abs(v) < HALF[k] * M)) p.line([arc[i - 1], arc[i]], 'signal', { width: 0.06, alpha: 0.35 });
            }
          });
        });
        dust(p, cloud, 0.08 + 0.01 * Math.sin((t / 3) * TAU));
        p.fade(0.5, () => listener(p, on(FIRST)));
        p.disc(...on(here), 0.75, { fill: 'graphite' });
        p.label('1st', FIRST[0] * M, 0.7, 'signal');
        p.label(`${halves ? 'two clouds' : small ? 'one small cloud' : 'one long cloud'}: ${num(100 * size)} cm`, 0, 3.4, small ? 'goal' : 'danger');
      },
    },
    {
      say: 'A guess that {e:misses} the ring by a little keeps most of its {w:weight} and gets many copies. Far off, there is almost nothing left.',
      alt: 'One guess slides away from the ring. A graph shows its weight. At the ring it keeps 10 of 10 copies, at 4.5 centimetres 6, at 9 centimetres 1.',
      seconds: 9,
      still: 4.2,
      formula: 'w = exp(-1 / 2 * (e / s)^2)',
      twice: 'Twice the {e:miss}, 9 cm instead of 4.5: the {w:weight} falls from 61 % to 14 %.',
      numbers: (_, t) => {
        const e = track(t, [[0.8, 0], [2.8, DOUBT], [4.6, DOUBT], [6.4, 2 * DOUBT], [8.2, 2 * DOUBT], [9, 0]]);
        return { e, s: DOUBT, w: near(e) };
      },
      draw(p, _, { e, w }) {
        const zoom = 38, ring = -2.6, y = 3.2, x = ring + e * zoom;
        p.mat();
        p.arc(ring - 14, y, 14, -0.1, 0.1, 'signal', { width: 0.14, dash: true });
        listener(p, [-4.9, y]);
        p.line([[-4.3, y], [ring, y]], 'signal', { width: 0.07 });
        p.label('the ring', ring, y - 1.35, 'signal', 'left');
        if (e > 0.004) p.line([[ring, y], [x, y]], 'danger', { width: 0.14 });
        p.disc(x, y, 0.24, { fill: 'signal' });
        if (e > 0.012) p.label(`${num(100 * e, 1)} cm`, (ring + x) / 2, y + 0.15, 'danger');
        const copies = Math.round(10 * w);
        for (let i = 0; i < 10; i++) p.fade(i < copies ? 1 : 0.2, () => p.disc(x + 0.85 + 0.42 * (i % 5), y + 0.21 - 0.42 * Math.floor(i / 5), 0.16, { fill: i < copies ? 'goal' : 'white', thick: i < copies ? 0.04 : 0 }));
        const graph = axes(p, { x: 0, y: -1.7, w: 11, h: 5.6, from: [0, 0], to: [14, 100], names: ['miss, cm', 'weight, %'], marksX: [4.5, 9], marksY: [14, 61, 100] });
        graph.under((cm) => 100 * near(cm / 100), 'goal', 0.16);
        graph.curve((cm) => 100 * near(cm / 100), 'goal');
        const top = graph.at(100 * e, 100 * w), foot = graph.at(100 * e, 0);
        p.line([foot, top], 'danger', { width: 0.07, dash: true });
        p.disc(...top, 0.22, { fill: 'goal' });
        p.label(`${num(100 * w)} %`, ...top, 'goal', 'right');
      },
    },
    {
      say: 'A robot finds its place in a house this way. Two rooms look the same, so there are two clouds. In the game, count the clouds before you dig.',
      alt: 'The plan of a house with two equal rooms above a corridor. Guesses gather in both rooms. The robot drives out of its room and meets the end of the corridor. Only the cloud that fits this stays.',
      seconds: 9,
      still: 4,
      draw(p, t) {
        const room = ease(t, 1, 2.2), down = ease(t, 4, 5.6), aside = ease(t, 5.6, 7), last = ease(t, 6.2, 7.2), dx = 2.4 * aside, dy = -4.1 * down;
        p.mat();
        p.box(0, -0.05, 11.2, 8.4, { fill: 'white', round: 0.1, thick: 0.04 });
        const wall = (a: P, b: P) => p.bar(a, b, 0.2, { fill: 'graphite', thick: 0.05 });
        for (const [a, b] of [[[-5.5, -4.1], [5.5, -4.1]], [[-5.5, 4], [5.5, 4]], [[-5.5, -4.1], [-5.5, 4]], [[5.5, -4.1], [5.5, 4]], [[-0.7, DOOR], [-0.7, 4]], [[3.9, DOOR], [3.9, 4]], [[-5.5, DOOR], [-3.7, DOOR]], [[-2.3, DOOR], [0.9, DOOR]], [[2.3, DOOR], [5.5, DOOR]]] as [P, P][]) wall(a, b);
        for (const [i, home] of HOUSE.entries()) {
          const right = i % 2 === 0, x = ROOMS[right ? 1 : 0] + 0.42 * noise(i, 41) + dx, y = 2 + 0.42 * noise(i, 42) + dy;
          const alpha = right ? 1 : 1 - last;
          p.fade(0.85 * alpha, () => p.disc(mix(home[0], x, room), mix(home[1], y, room), 0.08, { fill: 'signal', thick: 0 }));
        }
        listener(p, [ROOMS[1] + dx, 2 + dy], t > 7.2 ? 'happy' : 'calm');
        if (t > 2.2 && t < 4.2) for (const x of ROOMS) p.label('here?', x, 3, 'signal');
        if (t > 6 && t < 7.4) p.label('a wall ahead?', ROOMS[1] + dx - 0.5, -1.2, 'signal');
        if (last < 1) cross(p, ROOMS[0] + dx, 2 + dy, t - 6.4, 0.45);
        tick(p, ROOMS[1] + dx, -0.9, t - 7.6, 0.45);
      },
    },
  ],

  live: {
    formula: 'w = exp(-1 / 2 * (e / s)^2)',
    every: 0.4,
    say: ({ fresh, size }) => (fresh ? 'No ring yet, so every guess is as good.' : size > 0.12 ? 'For a guess in the middle of all others.' : 'For a guess in the middle of the cloud.'),
  },
  won: ({ rings, widest }) => `${rings} rings were enough for three moles. Each one removed the guesses that did not fit, until all clouds were smaller than {s:${num(Math.ceil(100 * widest))} cm}. Only then was it safe to dig in the middle.`,
});
