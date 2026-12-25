import { axes, chance, clamp, defineLesson, ease, mix, num, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { distance } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';
import { Tree } from './l7b-plan-tree.ts';
import { between, lengthOf, onWay, target, topRover } from './learn-l7b-plan.ts';

// --- The tree of the game grows by itself here, with random points. Metres.
const HALF = { x: 1, y: 0.42 }, FROM: Spot = { x: -0.85, y: -0.25 }, TO: Spot = { x: 0.85, y: 0.25 }, REACH = 0.4, POINTS = 500;
const WALLS: Box[] = [{ x: -0.35, y: -0.17, hx: 0.05, hy: 0.25 }, { x: 0.3, y: 0.17, hx: 0.05, hy: 0.25 }];
interface Moment { points: number; length: number; way: Spot[]; twigs: [Spot, Spot][] }
let history: Moment[] | undefined;
/** RRT until it finds a way, then RRT* for the rest of the points. Kept every 10 points. */
function moments(): Moment[] {
  if (history) return history;
  history = [];
  const tree = new Tree(WALLS, HALF, 0.05), { nodes } = tree;
  tree.plant(FROM);
  let goal = -1;
  for (let k = 0; k < POINTS; k++) {
    const dart = goal < 0 && k % 12 === 11 ? TO : { x: (2 * chance(2 * k, 14) - 1) * HALF.x, y: (2 * chance(2 * k + 1, 14) - 1) * HALF.y };
    if (goal < 0) {
      const made = tree.grow(dart, 0.2);
      if (made >= 0 && distance(nodes[made], TO) < 1e-6) goal = made;
    } else {
      const near = nodes[tree.nearest(dart)], far = distance(near, dart), share = Math.min(1, 0.2 / far), spot = { x: mix(near.x, dart.x, share), y: mix(near.y, dart.y, share) };
      const via = tree.bestParent(spot, REACH);
      if (via >= 0) {
        const made = tree.add(spot, via);
        for (let i = 1; i < made; i++) if (tree.shorter(i, nodes[made], nodes[made].cost, REACH)) tree.rewire(i, made);
      }
    }
    if (goal >= 0 && (history.length === 0 || k % 10 === 0)) {
      history.push({ points: k + 1, length: nodes[goal].cost, way: tree.path(goal).map(({ x, y }) => ({ x, y })), twigs: nodes.slice(1).map(({ x, y, via }) => [{ x, y }, { x: nodes[via].x, y: nodes[via].y }]) });
    }
  }
  return history;
}
function room(p: Pen, size: number, y: number, { way, twigs }: Moment, bad: boolean): P[] {
  const at = (s: Spot): P => [s.x * size, s.y * size + y];
  p.box(0, y, 2 * HALF.x * size + 0.2, 2 * HALF.y * size + 0.2, { fill: 'white', round: 0.15, thick: 0.05 });
  for (const [a, b] of twigs) p.line([at(a), at(b)], 'signal', { width: 0.04, alpha: 0.45 });
  for (const w of WALLS) p.box(w.x * size, w.y * size + y, 2 * w.hx * size, 2 * w.hy * size, { fill: 'sky', round: 0.06 });
  const line = way.map(at);
  p.line(line, bad ? 'danger' : 'goal', { width: 0.2 });
  target(p, ...at(TO), 0.42);
  return line;
}

// --- Three points and a new one. One metre is 5 units.
const M = 5, ROOT: P = [-4.6, -1.6], BEND: P = [-1.2, 3.4], LEAF: P = [4.4, 0.2];
const metres = (a: P, b: P) => between(a, b) / M, OLD = metres(ROOT, BEND) + metres(BEND, LEAF);
function knot(p: Pen, at: P, name: string, color: 'signal' | 'goal' | 'player' | 'danger', side: 'up' | 'down' | 'left' | 'right', fill: 'signal' | 'player' = 'signal'): void {
  p.disc(...at, 0.26, { fill, thick: 0.04 });
  p.label(name, at[0], at[1], color, side);
}

export default defineLesson({
  symbols: {
    s: { name: 'saved', color: 'goal', unit: 'cm', times: 100 },
    L: { name: 'old path', color: 'danger', unit: 'm', digits: 2 },
    c: { name: 'path to the point', color: 'player', unit: 'm', digits: 2 },
    d: { name: 'last bit', color: 'signal', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'RRT stops at the first path it finds. Random points make it {danger:crooked}, and the rover wastes time and battery on every bend.',
      alt: 'A rover follows a zigzag path around two walls. A counter shows the metres it has driven. A shorter green path through the same room lights up below its number.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const first = moments()[0], last = moments()[moments().length - 1], size = 5.4;
        p.mat();
        const way = room(p, size, 1.2, first, true), far = lengthOf(way) * ease(t, 0.4, 6), at = onWay(way, far), whole = lengthOf(way);
        const y = [-2.6, -3.8], unit = 10 / whole;
        topRover(p, at.x, at.y, at.turn, 1);
        p.box(-5.3 + (far * unit) / 2, y[0], Math.max(0.02, far * unit), 0.6, { fill: 'danger', round: 0.1 });
        p.label(`${num(far / size, 2)} m`, Math.min(3.8, -5.3 + far * unit), y[0], 'danger', 'right');
        const best = last.length * size * unit;
        p.box(-5.3 + best / 2, y[1], best, 0.6, { fill: 'goal', round: 0.1 });
        p.label(`possible: ${num(last.length, 2)} m`, -5.3 + best * 0.5, y[1], 'goal', 'down');
      },
    },
    {
      say: 'RRT* goes on. A {player:new point} joins where its path from the start is shortest. Then its neighbours switch to it if that is {goal:shorter} for them.',
      alt: 'Three points with their metres from the start. A new yellow point drops in and joins the start. Then the last point lets go of its old branch and hangs on to the new point, and its number falls.',
      seconds: 9,
      still: 7.8,
      draw(p, t) {
        const spot: P = [0.3, -0.7], joined = ease(t, 1.6, 2.4), swap = ease(t, 4.8, 5.8), c = metres(ROOT, spot), fresh = c + metres(spot, LEAF);
        p.mat();
        p.line([ROOT, BEND], 'signal', { width: 0.2 });
        p.line([BEND, LEAF], 'danger', { width: 0.2, alpha: 1 - 0.8 * swap });
        if (t > 1.2) p.line([ROOT, [mix(ROOT[0], spot[0], joined), mix(ROOT[1], spot[1], joined)]], 'player', { width: 0.2 });
        if (t > 3.2 && t < 5) p.line([spot, LEAF], 'goal', { width: 0.12, dash: true });
        if (swap > 0) p.line([spot, [mix(spot[0], LEAF[0], swap), mix(spot[1], LEAF[1], swap)]], 'goal', { width: 0.26 });
        topRover(p, ...ROOT, 0.2, 1.3);
        knot(p, BEND, `${num(metres(ROOT, BEND), 2)} m`, 'signal', 'up');
        knot(p, LEAF, `${num(swap > 0.5 ? fresh : OLD, 2)} m`, swap > 0.5 ? 'goal' : 'danger', 'up');
        const drop = ease(t, 0.4, 1);
        if (t > 0.4) knot(p, [spot[0], spot[1] + 1.2 * (1 - drop)], joined > 0.9 ? `${num(c, 2)} m` : 'new', 'player', 'down', 'player');
        p.label(t < 3.2 ? '1. join by the shortest path' : swap < 0.9 ? `2. ${num(fresh, 2)} m is less: switch!` : 'the branch has moved', -0.4, -3.4, t < 3.2 ? 'player' : 'goal', 'down');
      },
    },
    {
      say: 'Move the {c:new point}. See when the path through it beats the {L:old path}, and where it {s:saves} most.',
      alt: 'The old path bends far up. A yellow point slides up and down between the start and the end. The path through it is shortest when it lies almost on the straight line.',
      drag: { y: { label: 'New point, up or down', min: -0.7, max: 0.9, value: 0.8, step: 0.02, unit: 'm', digits: 2, at: ({ y }) => [0.3, y * M] } },
      numbers({ y }) {
        const spot: P = [0.3, y * M], c = metres(ROOT, spot), d = metres(spot, LEAF);
        return { L: OLD, c, d, s: OLD - (c + d) };
      },
      formula: 's = L - (c + d)',
      twice: 'If the path to the point grows twice as long, nothing is saved. Then no branch switches.',
      draw(p, t, { y, s }) {
        const spot: P = [0.3, y * M], good = s > 0.005;
        p.mat();
        p.line([ROOT, BEND, LEAF], 'danger', { width: 0.2, alpha: good ? 0.45 : 1 });
        p.line([ROOT, spot], 'player', { width: 0.22 });
        p.line([spot, LEAF], 'signal', { width: 0.22 });
        p.disc(...BEND, 0.24, { fill: 'signal', thick: 0.04 });
        target(p, ...LEAF, 0.45);
        p.disc(...ROOT, 0.24, { fill: 'signal', thick: 0.04 });
        const at = onWay([ROOT, spot, LEAF], ease(t, 0, 6) * lengthOf([ROOT, spot, LEAF]));
        topRover(p, at.x, at.y, at.turn, 1.2);
        p.label(`old path ${num(OLD, 2)} m`, 1.6, 2.5, 'danger', 'right');
        p.label(good ? `saves ${num(s * 100)} cm` : 'longer: no switch', -3, -3.6, good ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'A new point can only help. The path gets {goal:shorter}, quickly at first, then slowly. The more time RRT* has, the better its path.',
      alt: 'Above, a tree fills a room and its path gets straighter. Below, a curve of the length of the path falls step by step and flattens out near the shortest one.',
      seconds: 9,
      still: 8.6,
      draw(p, t) {
        const all = moments(), now = all[Math.min(all.length - 1, Math.floor(clamp((t - 0.6) / 6.6) * all.length))], top = Math.ceil(all[0].length * 5) / 5, low = 1.8;
        p.mat();
        room(p, 5.2, 2.1, now, now === all[0]);
        const graph = axes(p, { x: 0, y: -2.7, w: 11, h: 4.2, from: [0, low], to: [POINTS, top], names: ['points', 'metres'], marksX: [0, 250], marksY: [low, top] });
        graph.line(all.filter((m) => m.points <= now.points).flatMap((m, i, list): P[] => (i ? [[m.points, list[i - 1].length], [m.points, m.length]] : [[m.points, m.length], [m.points, m.length]])), 'goal', { width: 0.14 });
        graph.dot(now.points, now.length, 'goal', 0.2);
        p.label(`${num(now.length, 2)} m`, ...graph.at(now.points, now.length), 'goal', now.points > 380 ? 'up' : 'right');
      },
    },
    {
      say: 'The best path lies like a string pulled tight around the walls. In the game you place the points: where would the string touch?',
      alt: 'A slack string runs in waves around two walls from the rover to the goal. A hand pulls it and it gets straight, held only by the walls.',
      seconds: 8,
      still: 3.4,
      draw(p, t) {
        const tight = ease(t, 1.6, 5.4), a: P = [-4.8, -2.6], z: P = [4.8, 2.6], n = 60;
        const hold: P[] = [a, [-2.95, 0.95], [-1.65, 0.95], [1.35, -0.95], [2.65, -0.95], z], whole = lengthOf(hold);
        const string = Array.from({ length: n + 1 }, (_, i): P => {
          const k = i / n, { x, y } = onWay(hold, k * whole), slack = (1 - tight) * Math.sin(k * Math.PI);
          return [x, y + slack * Math.cos(k * Math.PI) * (2.1 + 0.7 * Math.sin(k * 40))];
        });
        p.mat();
        p.box(-2.3, -1.75, 1.1, 5.2, { fill: 'sky' });
        p.box(2, 1.75, 1.1, 5.2, { fill: 'sky' });
        p.line(string, 'goal', { width: 0.17 });
        topRover(p, a[0] - 0.2, a[1] - 0.3, 1, 1.2);
        target(p, ...z, 0.5);
        p.arrow(z[0], z[1] + 0.6, 0.35 * tight, 1.1 * tight, 'force', { width: 0.3 });
        p.label(tight < 0.95 ? 'pull' : 'tight', 0, 4, 'force', 'up');
        tick(p, 0, -3.8, t - 5.6, 0.5);
      },
    },
  ],
  live: { formula: 's = L - (c + d)', say: ({ s, reach }) => (!reach ? 'No branch in reach.' : s > 0.005 ? '{s:Shorter} through your point: it would switch.' : 'Not shorter: no branch would switch.') },
  won: ({ first, last, points }) => `${num(points)} points cut the path from {L:${num(first, 2)} m} to {s:${num(last, 2)} m}. Branches switched to them, and everything behind those branches got shorter too.`,
});
