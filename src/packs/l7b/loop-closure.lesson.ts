import { axes, cross, defineLesson, during, ease, mix, noise, num, swing, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { relax } from './l7b-localize-graph.ts';
import { compose, seenFrom, turned } from './l7b-localize-rover.ts';
import type { Pose } from './l7b-localize-rover.ts';
import { scan, sides, topRover } from './learn-l7b-localize.ts';

// The left block of the game, in metres: 26 steps of 10 cm around it. One wheel is 1.8 % smaller than the robot believes.
const CORNERS: P[] = [[0, -0.3], [0.35, -0.3], [0.35, 0.3], [-0.35, 0.3], [-0.35, -0.3], [0, -0.3]];
const BLOCK = [0.2, 0.15] as const, OUTER = [0.55, 0.5] as const, WALLS = [...sides(0, 0, ...BLOCK), ...sides(0, 0, ...OUTER)];
const STEPS = 26, WEAR = 0.018, TRACK = 0.088, RAYS = 12;
/** Where the rover really is after `far` metres. */
function truly(far: number): Pose {
  let i = 1, left = far;
  for (; i < CORNERS.length - 1; i++) {
    const long = Math.hypot(CORNERS[i][0] - CORNERS[i - 1][0], CORNERS[i][1] - CORNERS[i - 1][1]);
    if (left <= long + 1e-9) break;
    left -= long;
  }
  const [a, b] = [CORNERS[i - 1], CORNERS[i]], yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return { x: a[0] + left * Math.cos(yaw), y: a[1] + left * Math.sin(yaw), yaw };
}
const zero = (): Pose => ({ x: 0, y: 0, yaw: 0 });
const TRUE = Array.from({ length: STEPS + 1 }, (_, i) => truly(i * 0.1));
/** What the wheels say: every step a little too long, and turned a little too far. */
const MOVES = TRUE.slice(1).map((to, i) => {
  const step = seenFrom(TRUE[i], to, zero()), far = Math.hypot(step.x, step.y);
  return { x: step.x * (1 + WEAR / 2), y: step.y * (1 + WEAR / 2), yaw: turned(step.yaw + (WEAR * far) / TRACK) };
});
const DRAWN = MOVES.reduce<Pose[]>((all, step) => [...all, compose(all[all.length - 1], step, zero())], [{ ...TRUE[0] }]);
const VIEWS = TRUE.map(({ x, y, yaw }) => {
  const { angles, ranges } = scan(WALLS, x, y, yaw, RAYS, 0.6);
  return angles.flatMap((a, k): P[] => (ranges[k] < 0.6 ? [[ranges[k] * Math.cos(a), ranges[k] * Math.sin(a)]] : []));
});
/** The map after one more link: place `a` sees the last place at `at`. */
function linked(a: number, at: Pose): Pose[] {
  const places = DRAWN.map((q) => ({ ...q }));
  relax(places, [...MOVES.map((step, i) => ({ a: i, b: i + 1, at: step, xy: 0.01, yaw: 0.04 })), { a, b: STEPS, at, xy: 0.008, yaw: 0.02 }]);
  return places;
}
const between = (a: Pose, b: Pose, k: number): Pose => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), yaw: a.yaw + turned(b.yaw - a.yaw) * k });
const END = seenFrom(DRAWN[0], DRAWN[STEPS], zero()), pulls = new Map<number, Pose[]>();
/** The map while the end is pulled back to the start, 0 to 1. */
function pulled(k: number): Pose[] {
  const known = pulls.get(k) ?? linked(0, between(END, { x: 0, y: 0, yaw: 0 }, k));
  pulls.set(k, known);
  return known;
}
const MENDED = pulled(1), WRONG = linked(13, zero()); // the middle of the upper way looks just like the middle of the lower one
const off = (map: readonly Pose[], i: number) => Math.hypot(map[i].x - TRUE[i].x, map[i].y - TRUE[i].y);

const U = 7.4, at = ([x, y]: P): P => [x * U, y * U + 0.1];
function world(p: Pen, alpha = 1): void {
  p.fade(alpha, () => {
    p.box(...at([0, 0]), 2 * BLOCK[0] * U, 2 * BLOCK[1] * U, { fill: 'sky' });
    for (const s of [-1, 1]) {
      p.box(...at([0, s * (OUTER[1] + 0.02)]), 2 * OUTER[0] * U + 0.6, 0.3, { fill: 'sky' });
      p.box(...at([s * (OUTER[0] + 0.02), 0]), 0.3, 2 * OUTER[1] * U + 0.6, { fill: 'sky' });
    }
  });
}
/** The map of the robot: its trail, and the walls as it saw them from each place. */
function sketch(p: Pen, map: readonly Pose[], count = map.length, color: 'signal' | 'danger' = 'signal'): void {
  for (let i = 0; i < count; i++) for (const [x, y] of VIEWS[i]) {
    const q = compose(map[i], { x, y, yaw: 0 }, zero());
    p.disc(...at([q.x, q.y]), 0.075, { fill: color, thick: 0 });
  }
  p.line(map.slice(0, count).map(({ x, y }) => at([x, y])), 'signal', { width: 0.08 });
  for (let i = 0; i < count; i++) p.disc(...at([map[i].x, map[i].y]), 0.14, { fill: 'signal', thick: 0 });
}
const place = ({ x, y }: Pose): P => at([x, y]);

// Step 2: one place, seen twice.
const LOOK = scan(WALLS, 0, -0.3, 0, 48, 0.6);
const seen = (seed: number): P[] => LOOK.angles.flatMap((a, i): P[] => {
  const r = LOOK.ranges[i] + 0.006 * noise(i, seed);
  return LOOK.ranges[i] < 0.6 ? [[r * Math.cos(a), r * Math.sin(a)]] : [];
});
const THEN = seen(3), NOW = seen(5);

export default defineLesson({
  symbols: {
    E: { name: 'gap', color: 'danger', unit: 'cm', times: 100 },
    n: { name: 'steps' },
    d: { name: 'share of each step', color: 'goal', unit: 'mm', times: 1000 },
  },
  steps: [
    {
      say: 'This robot maps a block, but one wheel is a little smaller than it believes. So the map it draws bends more and more.',
      alt: 'A rover drives once around a block and comes back to its start. The dotted map it draws on the way bends inwards, so on the map it does not come back.',
      seconds: 10,
      still: 9.4,
      draw(p, t) {
        const far = 2.6 * ease(t, 0.5, 7.6), here = truly(Math.min(2.599, far)), count = Math.floor(far / 0.1 + 1e-6) + 1, end = ease(t, 7.8, 8.4);
        p.mat();
        world(p, 0.75);
        sketch(p, DRAWN, count);
        topRover(p, place(here), here.yaw, { size: 0.95, mood: end > 0 ? 'worried' : 'calm' });
        if (end > 0) {
          p.fade(end, () => {
            p.line([place(TRUE[0]), place(DRAWN[STEPS])], 'danger', { width: 0.14, dash: true });
            p.disc(...place(DRAWN[STEPS]), 0.24, { fill: 'danger' });
            p.label('it is here', place(TRUE[0])[0] - 0.5, place(TRUE[0])[1], 'signal', 'left');
            p.label('its map says: here', ...place(DRAWN[STEPS]), 'danger', 'up');
          });
        }
      },
    },
    {
      say: 'Then the lidar sees walls that it knows. Lay the old view and the new one on top of each other: they fit, so this is the same place.',
      alt: 'Two round windows show dots of walls around a rover: the first view and the view now. They slide together and all dots fall onto each other.',
      seconds: 7,
      still: 5.6,
      draw(p, t) {
        const k = ease(t, 2, 3.8), scale = 5.4;
        p.mat();
        for (const [side, view, color] of [[-1, THEN, 'signal'], [1, NOW, 'player']] as const) {
          const x = side * 2.95 * (1 - k), y = 0.2, r = mix(2.6, 3.7, k);
          p.fade(side > 0 ? 1 - 0.999 * k : 1, () => {
            p.disc(x, y, r + 0.14, { fill: 'graphite' });
            p.disc(x, y, r, { fill: '#eef1ea', thick: 0 });
          });
          for (const [vx, vy] of view) p.disc(x + vx * scale * mix(0.8, 1.05, k), y + vy * scale * mix(0.8, 1.05, k), 0.12, { fill: color, thick: 0.02 });
          topRover(p, [x, y], 0, { size: 1.1, mood: k === 1 ? 'happy' : 'calm' });
          if (k < 0.1) p.label(side < 0 ? 'first time' : 'now', x, -3.2, color, 'down');
        }
        if (k === 1) {
          tick(p, 3.6, 3.4, t - 3.9, 0.55);
          p.label('the same place', 0, -4, 'goal', 'down');
        }
      },
    },
    {
      say: 'So the end of the trail belongs to its start. Pull it there, and watch how all the other places and the walls follow.',
      alt: 'The bent map with a yellow knob on the end of its trail. Pulling it back to the start moves all places a little, until the dotted walls lie straight on the real ones.',
      seconds: 3,
      drag: { k: { label: 'Pulled back', min: 0, max: 1, value: 0, step: 0.02, unit: '%', times: 100, at: ({ k }) => place(pulled(Math.round(k * 50) / 50)[STEPS]) } },
      draw(p, t, { k }) {
        const map = pulled(Math.round(k * 50) / 50), gap = Math.hypot(map[STEPS].x - map[0].x, map[STEPS].y - map[0].y);
        p.mat();
        world(p, 0.55);
        sketch(p, map);
        if (gap > 0.02) p.line([place(map[STEPS]), place(map[0])], 'danger', { width: 0.12, dash: true });
        p.spot(...place(map[0]), 0.6, (t / 3) % 1, 'goal');
        p.disc(...place(map[0]), 0.26, { fill: 'goal', thick: 0.04 });
        p.label(gap > 0.02 ? `gap ${num(100 * gap)} cm` : 'closed: the walls line up', 0, 0.1, gap > 0.02 ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'Many small errors grew into one big {E:gap}. Now every step takes back its {d:share}, not only the last one.',
      alt: 'A graph of how far each place of the map is off. The red line grows step by step to the gap at step 26. When the loop closes, the whole line sinks and turns green.',
      seconds: 9,
      still: 8,
      formula: 'E / n = d',
      twice: 'Twice the {E:gap}: twice the {d:share}, on average. Twice the steps for the same gap: half.',
      numbers(_, t) {
        const n = Math.max(1, Math.round(STEPS * ease(t, 0.3, 3.6)));
        return { n, E: off(DRAWN, n), d: off(DRAWN, n) / n };
      },
      draw(p, t, { n, E }) {
        const mend = ease(t, 5, 6.4), line = (map: readonly Pose[], end: number) => Array.from({ length: end + 1 }, (_, i): P => [i, 100 * off(map, i)]);
        p.mat();
        const graph = axes(p, { x: 0, y: 0, w: 11.4, h: 8.8, from: [0, 0], to: [27, 25], names: ['step', 'place is off, cm'], marksX: [0, 10, 20], marksY: [0, 10, 20] });
        p.fade(mix(1, 0.3, mend), () => {
          graph.line(line(DRAWN, n), 'danger', { width: 0.13 });
          for (const [i, y] of line(DRAWN, n)) graph.dot(i, y, 'danger', 0.12);
        });
        if (mend > 0) {
          const now = line(DRAWN, STEPS).map(([i, y]): P => [i, mix(y, 100 * off(MENDED, i), mend)]);
          for (const [i, y] of now) if (i % 2 === 0 && mend < 1 && mend > 0) p.arrow(...graph.at(i, 100 * off(DRAWN, i)), 0, graph.at(i, y)[1] - graph.at(i, 100 * off(DRAWN, i))[1], 'goal', { width: 0.12, alpha: 0.5 });
          graph.line(now, 'goal', { width: 0.15 });
          for (const [i, y] of now) graph.dot(i, y, 'goal', 0.13);
        }
        const [x, y] = graph.at(n, 100 * E);
        if (t < 5) p.label(`gap ${num(100 * E)} cm`, x, y - 0.1, 'danger', 'down');
        else if (mend === 1) p.label('all steps mended together', ...graph.at(13, 1.5), 'goal', 'up');
      },
    },
    {
      say: 'Robot vacuums close loops too, but one wrong link crumples the whole map. When you play, ask whether the rover has truly been here before.',
      alt: 'Two places on opposite sides of the block look alike. A red link joins them by mistake, and the whole dotted map crumples.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const k = ease(t, 2.6, 4.6), map = DRAWN.map((q, i) => between(q, WRONG[i], k)), a = place(map[13]), b = place(map[STEPS]);
        p.mat();
        world(p, 0.4);
        sketch(p, map);
        p.line([a, b], 'danger', { width: 0.16, dash: k < 1, alpha: ease(t, 1.2, 1.8) });
        for (const q of [a, b]) p.disc(...q, 0.28, { fill: 'danger', thick: 0.04 });
        p.fade(during(t, 0.3, 2.8), () => {
          p.label('looks like this', a[0], a[1] + 0.3, 'danger', 'up');
          p.label('this place', b[0], b[1] - 0.3, 'danger', 'down');
        });
        if (k === 1) {
          cross(p, 0, 3.4, t - 4.7, 0.6 + 0.03 * swing(t, 2));
          p.label('one wrong link', 0, -3.4, 'danger', 'down');
        }
      },
    },
  ],
  live: {
    formula: 'E / n = d',
    every: 0.4,
    say: ({ picked, d }) => (picked ? (d > 0.03 ? 'So much, for a step of only 10 cm?' : 'Do both views show the same walls?') : 'The knob marks no old place yet.'),
  },
  won: ({ gap0, steps0, gap1, steps1 }) => `You joined two true pairs. A {E:gap} of ${num(100 * gap0)} cm was shared out over ${num(steps0)} steps, and one of ${num(100 * gap1)} cm over ${num(steps1)}. So the walls are straight, with no kink at the end.`,
});
