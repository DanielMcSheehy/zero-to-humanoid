import { chance, clamp, cross, defineLesson, ease, mix, num, robot, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { Tree } from './l7b-plan-tree.ts';
import type { TreeNode } from './l7b-plan-tree.ts';
import type { Box } from './l7b-plan-map.ts';
import { target, topRover } from './learn-l7b-plan.ts';

const STEP = 0.2; // metres: the longest branch, as in the game

interface Throw { dart: P; from: P; tip: P; node: number }
interface Growth { nodes: readonly TreeNode[]; throws: Throw[] }
/** The tree of the game, grown with `count` darts. It ends early when a branch comes within 5 cm of `goal`. */
function grow(half: P, walls: Box[], root: P, count: number, dart: (k: number) => P, goal?: P): Growth {
  const tree = new Tree(walls, { x: half[0], y: half[1] }, 0.05), throws: Throw[] = [];
  tree.plant({ x: root[0], y: root[1] });
  for (let k = 0; k < count; k++) {
    const [x, y] = dart(k), from = tree.nodes[tree.nearest({ x, y })], node = tree.grow({ x, y }, STEP);
    throws.push({ dart: [x, y], from: [from.x, from.y], tip: [tree.tip.x, tree.tip.y], node });
    if (goal && node >= 0 && Math.hypot(tree.tip.x - goal[0], tree.tip.y - goal[1]) < 0.05) break;
  }
  return { nodes: tree.nodes, throws };
}
const anywhere = (half: P, seed: number) => (k: number): P => [(2 * chance(2 * k, seed) - 1) * half[0], (2 * chance(2 * k + 1, seed) - 1) * half[1]];

const HALF: P = [0.95, 0.62], POCKET: P = [0.44, 0.6], GOAL: P = [0, 0.42];
const ROOM: Box[] = [{ x: 0, y: 0.12, hx: 0.25, hy: 0.025 }, { x: -0.25, y: 0, hx: 0.025, hy: 0.145 }, { x: 0.25, y: 0, hx: 0.025, hy: 0.145 }];
let grown: { open: Growth; aimed: Growth; free: Growth; poses: Growth } | undefined;
const trees = () => (grown ??= {
  open: grow(HALF, [], [0, 0], 170, anywhere(HALF, 5)),
  aimed: grow(POCKET, ROOM, [0, -0.3], 120, () => GOAL, GOAL),
  free: grow(POCKET, ROOM, [0, -0.3], 400, (k) => (k % 10 === 9 ? GOAL : anywhere(POCKET, 3)(k)), GOAL),
  poses: grow([1, 1], [], [-0.4, -0.5], 6, anywhere([0.95, 0.95], 26)),
});

/** The tree after `count` darts, and what the last dart does. `flight` runs from 0 to 1 while it flies and pulls. */
function draw(p: Pen, { nodes, throws }: Growth, size: number, count: number, flight = 1): void {
  const done = Math.min(throws.length, Math.floor(count));
  let last = 0;
  for (let k = 0; k < done; k++) {
    const { node } = throws[k];
    if (node < 0) continue;
    last = node;
  }
  for (let i = 1; i <= last; i++) {
    const { x, y, via } = nodes[i], a = nodes[via];
    p.line([[a.x * size, a.y * size], [x * size, y * size]], 'signal', { width: 0.11 });
    p.disc(x * size, y * size, 0.09, { fill: 'signal', thick: 0 });
  }
  if (done >= throws.length || flight >= 1) return;
  const { dart, from, tip } = throws[done], fall = ease(flight, 0, 0.35), pull = ease(flight, 0.5, 0.9), [dx, dy] = [dart[0] * size, dart[1] * size];
  if (flight > 0.35) p.line([[from[0] * size, from[1] * size], [dx, dy]], 'player', { width: 0.07, dash: true });
  p.line([[from[0] * size, from[1] * size], [mix(from[0], tip[0], pull) * size, mix(from[1], tip[1], pull) * size]], 'goal', { width: 0.2 });
  p.disc(dx, dy + 1.4 * (1 - fall), 0.2 + 0.12 * (1 - fall), { fill: 'player', thick: 0.05 });
}

// --- A small tree to throw one dart at. One metre is 10 units.
const M = 10, TWIGS: readonly (readonly [x: number, y: number, via: number])[] = [[-0.42, -0.22, -1], [-0.28, -0.08, 0], [-0.24, 0.115, 1], [-0.1, -0.16, 1], [0.1, -0.18, 3], [0.29, -0.12, 4]];
const WALL: Box = { x: 0.36, y: 0.03, hx: 0.12, hy: 0.03 }, HEIGHT = 0.27;
/** What one dart does to it: the nearest twig, how far away the dart is, and whether a wall stops the branch. */
function pull(x: number): { from: P; d: number; tip: P; stopped: boolean } {
  let from: P = [0, 0], d = Infinity;
  for (const [tx, ty] of TWIGS) if (Math.hypot(x - tx, HEIGHT - ty) < d) [from, d] = [[tx, ty], Math.hypot(x - tx, HEIGHT - ty)];
  const share = Math.min(1, STEP / d), tip: P = [mix(from[0], x, share), mix(from[1], HEIGHT, share)];
  const tree = new Tree([WALL], { x: 1, y: 1 }, 0.02);
  return { from, d, tip, stopped: !tree.free({ x: from[0], y: from[1] }, { x: tip[0], y: tip[1] }) };
}

// --- Who gets the next dart: the part of the floor that is nearer to this twig than to any other.
const FLOOR: P = [0.56, 0.4], TIPS: readonly (readonly [x: number, y: number, via: number])[] = [[-0.44, -0.26, -1], [-0.3, -0.13, 0], [-0.36, 0.05, 1], [-0.42, 0.22, 2], [-0.17, 0, 1], [-0.12, -0.2, 1], [0.05, -0.08, 5]];
function land(i: number): P[] {
  let shape: P[] = [[-FLOOR[0], -FLOOR[1]], [FLOOR[0], -FLOOR[1]], [FLOOR[0], FLOOR[1]], [-FLOOR[0], FLOOR[1]]];
  const [x, y] = TIPS[i];
  TIPS.forEach(([ox, oy], k) => {
    if (k === i) return;
    const side = ([px, py]: P) => (px - (x + ox) / 2) * (ox - x) + (py - (y + oy) / 2) * (oy - y); // below 0: nearer to us
    shape = shape.flatMap((a, n): P[] => {
      const b = shape[(n + 1) % shape.length], sa = side(a), sb = side(b), cut: P = [mix(a[0], b[0], sa / (sa - sb)), mix(a[1], b[1], sa / (sa - sb))];
      return sa <= 0 ? (sb <= 0 ? [a] : [a, cut]) : sb <= 0 ? [cut] : [];
    });
  });
  return shape;
}
const area = (shape: readonly P[]): number => Math.abs(shape.reduce((sum, [x, y], i) => sum + x * shape[(i + 1) % shape.length][1] - shape[(i + 1) % shape.length][0] * y, 0)) / 2;
const LANDS = TIPS.map((_, i) => land(i)), SHOWN = [1, 4, 6];

/** An arm in the last picture: across the square turns its shoulder, up the square bends its elbow. */
function pose([x, y]: P): [P, P, P] {
  const link = 1.152, shoulder: P = [-1.924, -0.08], turn = 0.5 + 0.9 * x, bend = 0.75 - 0.5 * y;
  const elbow: P = [shoulder[0] + link * Math.cos(turn), shoulder[1] + link * Math.sin(turn)];
  return [shoulder, elbow, [elbow[0] + link * Math.cos(turn - 2 * bend), elbow[1] + link * Math.sin(turn - 2 * bend)]];
}

export default defineLesson({
  symbols: {
    b: { name: 'new branch', color: 'signal', unit: 'cm', times: 100 },
    d: { name: 'distance to dart', color: 'player', unit: 'cm', times: 100 },
    s: { name: 'one step', unit: 'cm', times: 100 },
    w: { name: 'path free', color: 'danger' },
    P: { name: 'chance', color: 'goal', unit: '%', times: 100 },
    A: { name: 'its land', color: 'goal', unit: 'm²', digits: 2 },
    W: { name: 'whole floor', unit: 'm²', digits: 2 },
  },
  steps: [
    {
      say: 'A robot cannot check every spot of a floor, so RRT throws {player:darts}. The nearest branch grows one step towards each, and a tree fills the floor.',
      alt: 'Four yellow darts land one after the other on an empty floor, and each time the nearest point of a dark tree grows towards it. Then many darts follow quickly and the tree spreads everywhere.',
      seconds: 10,
      still: 5.4,
      draw(p, t) {
        const slow = 1.35, count = t < 4 * slow ? t / slow : 4 + 166 * clamp((t - 4 * slow) / 3.6) ** 1.5;
        p.mat();
        draw(p, trees().open, 5.9, count, t < 4 * slow ? count % 1 : 1);
        topRover(p, 0, 0, 0, 0.9);
        p.label(`${Math.max(1, Math.ceil(count))} ${count <= 1 ? 'dart' : 'darts'}`, 0, 4, 'player', 'up');
      },
    },
    {
      say: 'Move the {player:dart}. However far away it lands, the {b:branch} is never longer than one step, and it never goes through a wall.',
      alt: 'A small tree below a yellow dart that slides along the top. A dashed line leads to the nearest twig, which grows 20 centimetres towards it. Behind a wall the branch turns red.',
      drag: { x: { label: 'Dart', min: -0.52, max: 0.52, value: 0.08, step: 0.02, unit: 'cm', times: 100, at: ({ x }) => [x * M, HEIGHT * M + 1] } },
      numbers({ x }) {
        const { d, stopped } = pull(x), w = stopped ? 0 : 1;
        return { d, s: STEP, w, b: Math.min(d, STEP) * w };
      },
      formula: 'b = min(d, s) * w',
      twice: 'A dart {d:twice as far} away: still the same step. Free is 1. With a wall in the way it is {w:0}, so nothing grows.',
      draw(p, t, { x, d }) {
        const { from, tip, stopped } = pull(x), k = stopped ? 1 : 0.85 + 0.15 * Math.min(1, t), up = 1;
        p.mat();
        p.at(0, up, {}, () => {
          p.box(WALL.x * M, WALL.y * M, 2 * WALL.hx * M, 2 * WALL.hy * M, { fill: 'sky' });
          TWIGS.forEach(([tx, ty, via]) => { if (via >= 0) p.line([[TWIGS[via][0] * M, TWIGS[via][1] * M], [tx * M, ty * M]], 'signal', { width: 0.16 }); });
          TWIGS.forEach(([tx, ty]) => p.disc(tx * M, ty * M, 0.17, { fill: 'signal', thick: 0 }));
          p.line([[from[0] * M, from[1] * M], [x * M, HEIGHT * M]], 'player', { width: 0.09, dash: true });
          p.line([[from[0] * M, from[1] * M], [mix(from[0], tip[0], k) * M, mix(from[1], tip[1], k) * M]], stopped ? 'danger' : 'signal', { width: 0.26 });
          p.spot(from[0] * M, from[1] * M, 0.5, (t * 0.8) % 1, 'signal');
        });
        topRover(p, TWIGS[0][0] * M, TWIGS[0][1] * M + up, Math.PI / 4, 1.1);
        p.label(stopped ? 'wall: no branch' : `branch ${num(Math.min(d, STEP) * 100)} cm`, x < 0 ? 2 : -2.4, -2.9, stopped ? 'danger' : 'signal', 'down');
        p.label(`dart ${num(d * 100)} cm away`, x < 0 ? 2 : -2.4, -2.1, 'player', 'down');
      },
    },
    {
      say: 'It spreads well, because darts in the {A:green land} all pull the same branch. Beside empty floor that land is large, so it grows most.',
      alt: 'Every twig of a tree owns the floor nearest to it. A twig in the middle owns a small green patch. The outermost twig owns nearly half of the floor, and most darts land there.',
      seconds: 9,
      still: 7.5,
      numbers(_, t) {
        const i = SHOWN[Math.min(2, Math.floor(t / 3))], A = area(LANDS[i]), W = 4 * FLOOR[0] * FLOOR[1];
        return { i, A, W, P: A / W };
      },
      formula: 'P = A / W',
      twice: 'Twice the {A:empty floor} around a branch: twice the {P:chance} that it grows next.',
      draw(p, t, { i, P }) {
        p.mat();
        p.box(0, 0.4, 2 * FLOOR[0] * M, 2 * FLOOR[1] * M, { fill: 'white', round: 0.1, thick: 0.04 });
        p.at(0, 0.4, { scale: M }, () => {
          p.area(LANDS[i], 'goal', 0.5);
          for (const shape of LANDS) p.line([...shape, shape[0]], '#c3cbdb', { width: 0.004 });
          const seen = Math.floor(t * 9);
          for (let k = 0; k < seen; k++) p.disc((2 * chance(2 * k, 9) - 1) * FLOOR[0] * 0.97, (2 * chance(2 * k + 1, 9) - 1) * FLOOR[1] * 0.97, 0.011, { fill: 'player', thick: 0.002 });
          TIPS.forEach(([x, y, via]) => { if (via >= 0) p.line([[TIPS[via][0], TIPS[via][1]], [x, y]], 'signal', { width: 0.016 }); });
          TIPS.forEach(([x, y], k) => p.disc(x, y, k === i ? 0.026 : 0.015, { fill: k === i ? 'goal' : 'signal', thick: 0 }));
        });
        p.label(`chance ${num(P * 100)} %`, 3.4, -3.7, 'goal', 'down');
      },
    },
    {
      say: 'If you aim only at the goal, a wall stops you for ever. Darts all over the floor lead the tree around it.',
      alt: 'Two equal rooms with a goal behind a cup-shaped wall. On the left all darts fly at the goal and the tree stays stuck in the cup. On the right darts land everywhere, and the tree grows around the wall to the goal.',
      seconds: 9,
      still: 8.6,
      draw(p, t) {
        const { aimed, free } = trees(), size = 6.2, k = clamp(t / 6.5) ** 1.3 * free.throws.length, there = k >= free.throws.length;
        p.mat();
        for (const [x, tree, name] of [[-2.95, aimed, 'all at the goal'], [2.95, free, 'mostly anywhere']] as const) p.at(x, 0.3, {}, () => {
          p.box(0, 0, 2 * POCKET[0] * size + 0.2, 2 * POCKET[1] * size + 0.2, { fill: 'white', round: 0.15, thick: 0.05 });
          for (const b of ROOM) p.box(b.x * size, b.y * size, 2 * b.hx * size, 2 * b.hy * size, { fill: 'sky', round: 0.05 });
          target(p, GOAL[0] * size, GOAL[1] * size, 0.4);
          draw(p, tree, size, k);
          const now = Math.min(Math.floor(k), tree.throws.length - 1);
          for (let i = Math.max(0, now - 6); i <= now; i++) {
            const { dart, from, tip, node } = tree.throws[i];
            p.disc(dart[0] * size, dart[1] * size, 0.12, { fill: 'player', thick: 0.02 });
            if (node < 0) p.line([[from[0] * size, from[1] * size], [tip[0] * size, tip[1] * size]], 'danger', { width: 0.13 });
          }
          topRover(p, 0, -0.3 * size, Math.PI / 2, 0.8);
          p.label(name, 0, -4.1, tree === aimed ? 'danger' : 'goal', 'down');
          if (tree === aimed) cross(p, 0, 1.6, t - 3, 0.42);
          else if (there) tick(p, 0.9, GOAL[1] * size, t - 6.5, 0.42);
        });
      },
    },
    {
      say: 'For an arm, a {player:dart} is a whole pose, so nobody has to map millions of poses. When you play, watch where branches turn {danger:red}.',
      alt: 'A yellow dot lands in a square whose sides are the angles of shoulder and elbow. A yellow ghost arm shows that pose. A tree in the square grows one step towards the dot, and the arm of the robot moves the same step.',
      seconds: 9,
      still: 6.5,
      draw(p, t) {
        const { throws } = trees().poses, k = Math.min(throws.length - 1, Math.floor(t / 1.5)), { dart, from, tip } = throws[k], pull = ease(t % 1.5, 0.7, 1.3), now: P = [mix(from[0], tip[0], pull), mix(from[1], tip[1], pull)];
        p.floor(-3.6);
        const [shoulder, elbow, hand] = pose(dart);
        robot(p, -3.3, -3.6, { size: 6.4, look: 0.8, right: pose(now)[2], mood: 'happy' });
        p.fade(0.85 * ease(t % 1.5, 0, 0.3), () => {
          p.bar(shoulder, elbow, 0.3, { fill: 'player', thick: 0.03 });
          p.bar(elbow, hand, 0.3, { fill: 'player', thick: 0.03 });
          p.disc(...hand, 0.24, { fill: 'player', thick: 0.03 });
        });
        p.at(3.2, 0.2, {}, () => {
          p.box(0, 0, 4.9, 4.9, { fill: 'white', round: 0.2, thick: 0.05 });
          p.text('shoulder', 0, -2.15, { size: 0.4 });
          p.at(-2.15, 0, { turn: Math.PI / 2 }, () => p.line([[-1.6, 0], [1.6, 0]], '#c3cbdb', { width: 0.05 }));
          p.line([[-1.6, -1.85], [1.6, -1.85]], '#c3cbdb', { width: 0.05 });
          p.text('elbow', -1.45, 1.95, { size: 0.4 });
          draw(p, trees().poses, 1.75, k, (t % 1.5) / 1.5);
          p.disc(now[0] * 1.75, now[1] * 1.75, 0.17, { fill: 'sky', thick: 0.03 });
        });
        p.label('a dart is a pose', 3.2, 3.1, 'player', 'up');
      },
    },
  ],
  live: { formula: 'b = min(d, s) * w', every: 0.5, say: ({ used, lost }) => (used > 0 ? `${num(lost)} of ${num(used)} darts hit a wall.` : 'Every dart pulls the nearest branch.') },
  won: ({ used, lost }) => `${num(used)} darts, ${num(lost)} of them lost to walls. Random ones led the tree around the walls. Those at the goal paid off once the nearest branch had a clear path.`,
});
