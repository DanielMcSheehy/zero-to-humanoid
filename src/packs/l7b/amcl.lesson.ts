import { chance, cross, defineLesson, ease, mix, noise, num, robot, rover, swing, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { topRover } from './learn-l7b-localize.ts';

// A corridor of 12 m from the side, one unit for one metre, with three doors that look the same.
const DOORS = [-4.6, -2.2, 1.2], HALF = 0.62, TRUTH = 1;
const doorAt = (x: number) => DOORS.some((d) => Math.abs(d - x) < HALF);
/** Would a guess that started at `x` have seen the same as the robot, at every look on its way of `d` metres? */
const fitsUntil = (x: number, d: number) => Array.from({ length: Math.round(d * 10) + 1 }, (_, i) => i / 10).every((q) => doorAt(x + q) === doorAt(DOORS[TRUTH] + q));

function door(p: Pen, x: number, y: number, h = 2.6, w = 2 * HALF): void {
  p.box(x, y + h / 2, w + 0.24, h + 0.12, { fill: 'shell', round: 0.08, thick: 0.03 });
  p.box(x, y + h / 2 - 0.04, w, h - 0.06, { fill: 'wood', round: 0.05, thick: 0 });
  p.disc(x + w * 0.32, y + h * 0.48, 0.09 * w, { fill: 'brass', thick: 0 });
}
function corridor(p: Pen, y: number, h = 3.4): void {
  p.floor(y);
  p.bleed(() => p.box(0, y + h / 2, 11.8, h, { fill: '#dfe8f2', round: 0.05, thick: 0 }));
  for (const x of DOORS) door(p, x, y);
}
/** What the robot sees right now, in a round window. */
function view(p: Pen, x: number, y: number, r: number, sees: boolean): void {
  p.disc(x, y, r + 0.16, { fill: 'graphite' });
  p.window(x, y, r, () => p.bleed(() => {
    p.box(x, y, 2 * r, 2 * r, { fill: '#dfe8f2', thick: 0 });
    if (sees) door(p, x, y - r * 0.8, r * 1.5, r * 0.8);
    p.box(x, y - r * 0.95, 2 * r, r * 0.35, { fill: 'stone', thick: 0 });
  }));
}
const guess = (p: Pen, x: number, y: number, alpha = 1, mood: 'calm' | 'happy' | 'worried' = 'calm') => p.fade(alpha, () => rover(p, x, y, { size: 1.5, mood, fill: 'sky' }));

// Step 2: guesses all along the corridor. Those that do not stand at a door move over to a door as copies.
const SOWN = Array.from({ length: 150 }, (_, i) => -5.6 + 11.2 * ((i + chance(i, 4)) / 150));
const MOVES = SOWN.map((x, i) => ({ x, stays: doorAt(x), to: DOORS[i % 3] + 0.17 * noise(i, 9), h: 0.12 + 0.55 * chance(i, 12) }));

// Step 4: as in the game, 3000 guesses at first, then 500 are enough.
const FITS: [number, number][] = [[0, 24], [2, 4], [4.4, 2], [6.8, 1]]; // seconds, and rooms that fit
const fitAt = (t: number) => FITS.filter(([from]) => t >= from).pop()![1];

// Step 5: rooms from above. A bar on a side is a wall.
const SIZE = 2.7;
const COL = (c: number) => (c - 1.5) * SIZE, ROW = (r: number) => (r - 0.5) * SIZE + 0.2;
const BARS: [P, P][] = [[[0, 0], [4, 0]], [[0, 2], [4, 2]], [[0, 0], [0, 2]], [[4, 0], [4, 2]], [[2, 0], [2, 2]], [[3, 1], [4, 1]]];
const corner = ([c, r]: P): P => [(c - 2) * SIZE, (r - 1) * SIZE + 0.2];

export default defineLesson({
  symbols: {
    k: { name: 'rooms that fit', color: 'signal' },
    p: { name: 'chance of each', color: 'goal', unit: '%', times: 100 },
  },
  steps: [
    {
      say: 'A robot that has just been switched on does not know where it is. It sees a door, but its map shows three doors that look the same.',
      alt: 'A worried robot stands in front of a door. In its thought bubble is a map of a corridor with three equal doors. A question mark hops from door to door.',
      seconds: 6,
      still: 2.6,
      draw(p, t) {
        const awake = ease(t, 0.4, 0.8), hop = Math.floor(t / 0.9) % 3, map = (x: number) => 0.9 + x * 0.62;
        p.floor(-3.9);
        p.bleed(() => p.box(0, -1.4, 14, 5, { fill: '#dfe8f2', round: 0, thick: 0 }));
        door(p, -3.1, -3.9, 4.4, 2.3);
        robot(p, 0.4, -3.9, { size: 4.2, mood: awake < 1 ? 'dizzy' : 'worried', look: -0.8, right: [1.7, -0.6 + 0.2 * swing(t, 1.4)] });
        for (const [x, y, r] of [[1.3, 0.9, 0.16], [1.7, 1.35, 0.24]] as const) p.disc(x, y, r, { fill: 'white', thick: 0.03 });
        p.box(0.6, 3.15, 9.2, 2.7, { fill: 'white', round: 0.5 });
        p.line([[map(-6), 2.3], [map(6), 2.3]], 'graphite', { width: 0.14 });
        for (const x of DOORS) door(p, map(x), 2.35, 1.25, 0.7);
        p.text('?', map(DOORS[hop]), 3.98 + 0.12 * Math.sin((t / 0.9) * Math.PI) ** 2, { size: 0.75, color: 'signal' });
      },
    },
    {
      say: 'So it guesses everywhere at once. Each {k:guess} asks whether it would see a door from its place. Those that fit get copies, the rest go.',
      alt: 'Many small dots stand along a corridor with three doors. A window shows that the robot sees a door. Dots at bare wall vanish and copies gather in three heaps, one at each door.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const born = ease(t, 0.3, 1.4), gone = ease(t, 3, 4), copy = ease(t, 4.2, 5.4);
        corridor(p, 0.4);
        for (const { x, stays, to, h } of MOVES) {
          if (stays) p.disc(x, 0.4 + h, 0.1 * born, { fill: 'signal', thick: 0 });
          else if (copy > 0) p.fade(copy, () => p.disc(to, 0.4 + h, 0.1, { fill: 'signal', thick: 0 }));
          else p.fade(1 - gone, () => p.disc(x, 0.4 + h, 0.1 * born, { fill: t > 2.4 ? 'danger' : 'signal', thick: 0 }));
        }
        view(p, 0, -2.5, 1.45, true);
        p.label('the robot sees', -1.8, -2.5, 'signal', 'left');
        p.label(t < 2.4 ? 'guesses everywhere' : t < 4.2 ? 'no door here: gone' : 'three heaps: three places fit', 0.6, 4.2, t < 2.4 || t > 4.2 ? 'signal' : 'danger', 'up');
      },
    },
    {
      say: 'All guesses drive along, and each expects what stands at its own place. Drag the robot until only one guess can be right.',
      alt: 'Three light blue rovers stand at three doors and drive the same distance to the right. A window shows what the real robot sees. Rovers whose place did not match get a red cross.',
      seconds: 3,
      drag: { d: { label: 'Driven', min: 0, max: 4, value: 0.8, step: 0.1, unit: 'm', digits: 1, at: ({ d }) => [DOORS[0] + d, -0.55] } },
      draw(p, t, { d }) {
        const sees = doorAt(DOORS[TRUTH] + d), fits = DOORS.map((x) => fitsUntil(x, d)), left = fits.filter(Boolean).length;
        corridor(p, 0.4);
        DOORS.forEach((x, i) => {
          if (d > 0.05) p.arrow(x, 0.02, d, 0, 'velocity', { width: 0.2, alpha: fits[i] ? 0.9 : 0.35 });
          guess(p, x + d, 0.4, fits[i] ? 1 : 0.4, fits[i] && left === 1 ? 'happy' : 'calm');
        });
        p.window(0, 0, 8, () => DOORS.forEach((x, i) => { if (!fits[i]) cross(p, x + d, 2.45 + 0.06 * Math.sin((t / 3) * Math.PI * 2), 1, 0.4); }));
        view(p, 1.6, -2.7, 1.45, sees);
        p.label(sees ? 'robot sees a door' : 'robot sees bare wall', -0.2, -2.3, 'signal', 'left');
        p.label(left === 1 ? 'only one fits: found!' : `${left} guesses fit`, -0.2, -3.5, left === 1 ? 'goal' : 'signal', 'left');
      },
    },
    {
      say: 'Places that fit equally well share the {p:chance}. With fewer places left, AMCL also needs fewer guesses, so it saves work.',
      alt: 'A green bar is cut into equal pieces, one for each room that fits: 24 pieces, then four, two and one. The cloud of guesses shrinks from 3000 to 500.',
      seconds: 9,
      still: 3.4,
      formula: 'p = 1 / k',
      twice: 'Twice as many {k:rooms that fit}: half the {p:chance} for each.',
      numbers(_, t) {
        const k = fitAt(t);
        return { k, p: 1 / k };
      },
      draw(p, t, { k, p: share }) {
        const w = 10.6 / k, few = ease(t, 2, 2.8);
        p.mat();
        for (let i = 0; i < k; i++) {
          p.box(-5.3 + (i + 0.5) * w, 2.6, w - 0.08, 1.5, { fill: 'goal', round: 0.08 });
          if (k < 5) p.text(`${num(100 * share)} %`, -5.3 + (i + 0.5) * w, 2.6, { size: 0.8, color: 'white' });
        }
        p.label(k === 1 ? 'one room fits' : `${k} rooms fit`, 0, 3.5, 'signal', 'up');
        // One dot stands for ten guesses.
        for (let i = 0; i < 300; i++) {
          const from: P = [-5.3 + 10.6 * chance(i, 21), -3.6 + 4.4 * chance(i, 22)], heap = i % k, to: P = [-5.3 + (heap + 0.5) * w + Math.min(0.5, w / 5) * noise(i, 23), -1.2 + 0.5 * noise(i, 24)];
          const stays = i < 50;
          if (stays) p.disc(mix(from[0], to[0], few), mix(from[1], to[1], few), 0.1, { fill: 'signal', thick: 0 });
          else p.fade(1 - few, () => p.disc(...from, 0.1, { fill: 'signal', thick: 0 }));
        }
        p.label(few < 0.5 ? '3000 guesses' : '500 guesses', 0, -3.8, 'signal', 'down');
      },
    },
    {
      say: 'A lost robot with ROS 2 finds itself this way. In the game, compare the rooms next to each guess before you drive.',
      alt: 'Two rovers stand in two rooms that look the same. One step down, both see the same walls again. One step to the right one of the two has a wall below, and that guess is crossed out.',
      seconds: 10,
      still: 8.6,
      draw(p, t) {
        // Down, both rooms look alike again. To the right, only one of them has a wall below.
        const down = ease(t, 1.4, 2.4) - ease(t, 4, 5), right = ease(t, 5.6, 6.6), dead = ease(t, 7.4, 7.9);
        p.mat();
        p.box(...corner([2, 1]), 4 * SIZE, 2 * SIZE, { fill: 'white', round: 0.05, thick: 0 });
        for (const [a, b] of BARS) p.bar(corner(a), corner(b), 0.22, { fill: 'graphite', thick: 0.04 });
        for (let i = 0; i < 15; i++) p.box(...corner([i % 5, Math.floor(i / 5)]), 0.42, 0.42, { fill: 'graphite', round: 0.05, thick: 0.05 });
        if (right === 1) p.bar(corner([3, 1]), corner([4, 1]), 0.3, { fill: 'danger', thick: 0.04 });
        [0, 2].forEach((c, i) => {
          const x = COL(c) + SIZE * right, y = ROW(1) - SIZE * down;
          p.fade(i === 1 ? 1 - 0.65 * dead : 1, () => topRover(p, [x, y], right > 0 ? 0 : -Math.PI / 2, { size: 1.2, fill: 'sky', mood: i === 0 && t > 8 ? 'happy' : 'calm' }));
          (i === 1 ? cross : tick)(p, x + 0.8, y + 0.8, t - 7.4 - 0.4 * (1 - i), 0.4);
        });
        const said = t < 1.4 ? 'two guesses, equal rooms' : t < 5 ? 'down: equal rooms again' : t < 6.6 ? 'and to the right?' : 'right: one has a wall below';
        p.label(said, 0, 3.7, t < 6.6 ? 'signal' : 'danger', 'up');
      },
    },
  ],
  live: {
    formula: 'p = 1 / k',
    say: ({ k }) => (k > 6 ? 'No look yet: every room is as good.' : k > 1 ? 'Which way do their next rooms differ?' : 'Only one room fits. Found!'),
  },
  won: ({ fit, ways, told }) => (told === ways
    ? `Up to ${num(fit)} rooms looked alike. ${num(ways)} short drives told them apart, because each time you went where the guesses had to expect different walls.`
    : `Up to ${num(fit)} rooms looked alike. ${num(told)} of your ${num(ways)} drives ruled guesses out: only there did they expect different walls.`),
});
