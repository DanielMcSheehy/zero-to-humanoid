import { clamp, cross, defineLesson, ease, mix, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { AStar, cellsOf } from './l7b-plan-search.ts';
import { gridFrom } from './l7b-plan-map.ts';
import { lengthOf, onWay, partOf, target, topRover } from './learn-l7b-plan.ts';

// --- Two ways to the goal: straight through the sand, or round on the road. One unit is one square of 10 cm.
const START: P = [-5, 0], GOAL_AT: P = [5, 0], SAND: P[] = [START, GOAL_AT], ROAD: P[] = [START, [-5, 3], [5, 3], GOAL_AT];
function ways(p: Pen, y: number, depth = 0.5): void {
  p.at(0, y, {}, () => {
    for (let i = 1; i < ROAD.length; i++) p.bar(ROAD[i - 1], ROAD[i], 1, { fill: 'stone', thick: 0.04 });
    p.bar(...(SAND as [P, P]), 1, { fill: 'wood', thick: 0.04 });
    for (let i = 0; i < 60 * depth; i++) p.disc(-4.4 + ((i * 3.77) % 8.8), 0.36 * Math.sin(i * 2.4), 0.05, { fill: '#a97f4c', thick: 0 });
  });
}

// --- Three junctions, each at the height of its number: a road can only lead up.
const height = (battery: number) => -3.9 + battery * 0.56;
const COLUMN = { start: -4.6, a: 0.4, b: -2.2, goal: 4.4 };
function junction(p: Pen, x: number, number: number, closed: boolean): void {
  p.disc(x, height(number), 0.56, { fill: closed ? 'signal' : 'white', thick: 0.06 });
  p.text(num(number), x, height(number), { size: 0.62, color: closed ? 'white' : 'ink' });
}
function road(p: Pen, x: number, from: number, x2: number, to: number, alpha = 1): void {
  p.line([[x, height(from)], [x2, height(to)]], 'stone', { width: 0.24, alpha });
}
/** The ink stands as high as the battery that is spent. */
const level = (p: Pen, battery: number) => p.area([[-6, height(0) - 0.7], [6, height(0) - 0.7], [6, height(battery)], [-6, height(battery)]], 'signal', 0.24);

// --- A town of tiles for the last picture, searched by the planner of the game.
const TOWN = gridFrom(['...............', '....###........', '......#...##...', '......#....#...', '...........#...', '..###......#...', '....#...####...', '....#..........', '...............'], 1);
const HOME = TOWN.at(-3, 0), GOAL = TOWN.at(6, 0), TILE = 0.76;
let flood: { cost: Float64Array; way: P[] } | undefined;
function town(): NonNullable<typeof flood> {
  if (flood) return flood;
  const search = new AStar(TOWN, HOME, GOAL, 0);
  while (!search.done) search.step();
  return (flood = { cost: search.cost, way: cellsOf(search).map((i): P => [TOWN.x(i) * TILE, TOWN.y(i) * TILE]) });
}

export default defineLesson({
  symbols: {
    n: { name: 'number there', color: 'signal' },
    c: { name: 'number here', color: 'signal' },
    r: { name: 'road price', color: 'energy' },
    d: { name: 'squares', digits: 0 },
    g: { name: 'per square', color: 'player', digits: 1 },
  },
  steps: [
    {
      say: 'A rover wants the path that costs the least battery. {signal:Ink} can find it: it runs fast on road, creeps through sand, and its first drop wins.',
      alt: 'Dark ink spreads from the start along two paths to the goal. The road is longer, but the ink there arrives first. It is still halfway through the sand.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const far = 3.2 * clamp(t - 0.8, 0, 5), there = t > 5.8;
        p.mat();
        ways(p, -1.6);
        p.at(0, -1.6, {}, () => {
          p.line(partOf(SAND, Math.max(0.01, far / 2.5)), 'signal', { width: 0.5 });
          p.line(partOf(ROAD, Math.max(0.01, far)), 'signal', { width: 0.5 });
          p.disc(...START, 0.35 + 0.35 * ease(t, 0.5, 1), { fill: 'signal', thick: 0 });
          if (t < 0.8) p.disc(START[0], mix(2.6, 0, (t / 0.8) ** 2), 0.3, { fill: 'signal', thick: 0 });
          target(p, ...GOAL_AT, 0.75);
          if (there) p.line(ROAD, 'goal', { width: 0.2, alpha: ease(t, 5.9, 6.3) });
        });
        p.label('road', 0, 2, 'signal', 'up');
        p.label('sand', 0, -2.2, 'signal', 'down');
        tick(p, 3.6, -0.1, t - 5.9, 0.6);
      },
    },
    {
      say: 'Each square of road costs 1. Change the {g:price of sand}, and see when the short cut pays off.',
      alt: 'The road is 16 squares long, the sand 10. Two bars show the battery each way needs. With shallow sand the short cut is cheaper, with deep sand the road.',
      drag: { g: { label: 'Battery per sand square', min: 1, max: 4, value: 3.5, step: 0.1, at: ({ r }) => [-5.2 + 0.24 * r, -3.7] } },
      numbers: ({ g }) => ({ g, d: 10, r: 10 * g }),
      formula: 'r = d * g',
      twice: 'Twice the {g:price} on the same way: twice the {r:battery}.',
      draw(p, t, { g, r }) {
        const sand = r < 16, way = sand ? SAND : ROAD, at = onWay(way, (t / 6) * lengthOf(way));
        p.mat();
        ways(p, 0.9, g / 4);
        p.at(0, 0.9, {}, () => {
          for (let i = 1; i < 10; i++) p.line([[i - 5, -0.42], [i - 5, 0.42]], 'white', { width: 0.05, alpha: 0.8 });
          p.line(way, 'goal', { width: 0.2 });
          target(p, ...GOAL_AT, 0.7);
          topRover(p, at.x, at.y, at.turn, 1.3);
        });
        p.label(`${num(g, 1)} per square`, 0, 1.4, 'player', 'up');
        for (const [y, length, wins, name] of [[-1.9, 16, !sand, 'road: 16 × 1 = 16'], [-3.7, r, sand, `sand: 10 × ${num(g, 1)} = ${num(r)}`]] as const) {
          p.box(-5.2 + 0.12 * length, y, 0.24 * length, 0.75, { fill: 'energy', round: 0.12 });
          p.label(name, Math.max(-3, -5.2 + 0.12 * length), y + 0.3, wins ? 'goal' : 'energy', 'up');
        }
      },
    },
    {
      say: 'The {n:number} is the battery it takes to get there, so every road leads up. An open number can still fall, but never below the {signal:ink}.',
      alt: 'Junctions hang at the height of their number while dark ink rises. When the ink reaches 6, a cheaper road lowers the next junction from 11 to 8, then the last one from 14 to 11.',
      seconds: 10,
      still: 4.6,
      formula: 'n = c + r',
      twice: 'A {r:road} twice as expensive adds twice as much to the number.',
      numbers: (_, t) => (t < 2.5 ? { c: 0, r: 11, n: 11 } : t < 5.5 ? { c: 6, r: 2, n: 8 } : { c: 8, r: 3, n: 11 }),
      draw(p, t) {
        const ink = track(t, [[0.4, 0], [2.2, 6], [4.4, 6], [5.2, 8], [7.4, 8], [8.6, 11]]), b = mix(11, 8, ease(t, 2.9, 3.7)), f = mix(14, 11, ease(t, 5.9, 6.7)), first = t > 2.5, second = t > 5.5;
        p.floor(height(0) - 0.7);
        level(p, ink);
        road(p, COLUMN.start, 0, COLUMN.a, 6);
        road(p, COLUMN.start, 0, COLUMN.b, 11, first ? 0.3 : 1);
        road(p, COLUMN.a, 6, COLUMN.goal, 14, second ? 0.3 : 1);
        if (first) p.line([[COLUMN.a, height(6)], [COLUMN.b, height(b)]], 'energy', { width: 0.2 });
        if (second) p.line([[COLUMN.b, height(8)], [COLUMN.goal, height(f)]], 'energy', { width: 0.2 });
        junction(p, COLUMN.start, 0, true);
        junction(p, COLUMN.a, 6, first);
        junction(p, COLUMN.b, Math.round(b), second);
        junction(p, COLUMN.goal, Math.round(f), t > 8.8);
        if (first && !second) p.label('road: 2', -0.7, height(7), 'energy', 'up');
        if (second) p.label('road: 3', 1.9, height(9.9), 'energy', 'down');
        if (first) p.label('final', COLUMN.a, height(6) - 0.65, 'signal', 'down');
        if (second) p.label('final', COLUMN.b, height(8) + 0.55, 'signal', 'up');
        if (t > 8.8) p.label('final', COLUMN.goal, height(11) + 0.55, 'signal', 'up');
      },
    },
    {
      say: 'If you close 11 while 6 is still open, you {danger:gamble}. The road to 8 turns up when that junction is already closed.',
      alt: 'The same junctions. This time 11 is closed first. Then the ink reaches 6 and a road shows that 8 was possible, but a red cross says it is too late.',
      seconds: 7,
      still: 5.6,
      draw(p, t) {
        const hand = ease(t, 0.3, 1.3), shut = t > 1.4, found = t > 3.8;
        p.floor(height(0) - 0.7);
        level(p, track(t, [[2, 0], [3.6, 6]]));
        road(p, COLUMN.start, 0, COLUMN.a, 6);
        road(p, COLUMN.start, 0, COLUMN.b, 11);
        if (found) {
          p.line([[COLUMN.a, height(6)], [mix(COLUMN.a, COLUMN.b, ease(t, 3.8, 4.6)), height(mix(6, 8, ease(t, 3.8, 4.6)))]], 'energy', { width: 0.2 });
          p.fade(ease(t, 4.4, 4.8), () => {
            p.arc(COLUMN.b, height(8), 0.56, 0, Math.PI * 2, 'energy', { width: 0.1, dash: true });
            p.text('8', COLUMN.b, height(8), { size: 0.62 });
          });
        }
        junction(p, COLUMN.start, 0, true);
        junction(p, COLUMN.a, 6, t > 3.7);
        junction(p, COLUMN.b, 11, shut);
        p.arc(COLUMN.b, height(11), 0.56 + 0.5 * (1 - hand), 0, Math.PI * 2, shut ? 'danger' : 'player', { width: 0.14 });
        if (shut) p.label('closed too early', COLUMN.b, height(11) + 0.6, 'danger', 'up');
        if (t > 4.8) p.label('too late', COLUMN.b, height(8) - 0.65, 'danger', 'down');
        cross(p, COLUMN.b + 1.1, height(11), t - 4.9, 0.45);
      },
    },
    {
      say: 'Route planners and Nav2 in ROS 2 think like this. In the game, you are the {signal:ink}: which junction does it reach next?',
      alt: 'A rover in a town of tiles. Dark ink spreads around it in all directions and around walls. When it reaches the goal, the cheapest path lights up in green.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const { cost, way } = town(), spent = 12.5 * clamp(t / 4.6), at = onWay(way, lengthOf(way) * ease(t, 5.2, 7.6));
        p.mat();
        for (let i = 0; i < TOWN.size; i++) {
          const x = TOWN.x(i) * TILE, y = TOWN.y(i) * TILE;
          if (TOWN.data[i]) p.box(x, y, TILE, TILE, { fill: 'sky', round: 0.08, thick: 0.12 });
          else p.box(x, y, TILE * 0.9, TILE * 0.9, { fill: cost[i] <= spent && cost[i] <= cost[GOAL] ? '#5a78b8' : 'white', round: 0.08, thick: 0 });
        }
        target(p, TOWN.x(GOAL) * TILE, TOWN.y(GOAL) * TILE, 0.45);
        if (t > 4.8) p.line(way, 'goal', { width: 0.2 });
        topRover(p, at.x, at.y, at.turn, 0.95);
      },
    },
  ],
  live: { formula: 'n = c + r', say: ({ open }) => (open === 0 ? 'No number is open.' : open === 1 ? 'One number is open.' : `${num(open)} numbers are open. They can still fall.`) },
  won: ({ goal, closed }) => `You closed ${num(closed)} junctions, lowest number first. When the goal's {n:${num(goal)}} was the lowest one left, every other way had to cost at least as much.`,
});
