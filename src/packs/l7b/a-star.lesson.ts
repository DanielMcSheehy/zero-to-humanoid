import { clamp, cross, defineLesson, DEG, ease, mix, num, rings, swing, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { AStar, cellsOf } from './l7b-plan-search.ts';
import { gridFrom } from './l7b-plan-map.ts';
import { lengthOf, onWay, target, topRover } from './learn-l7b-plan.ts';

// --- The harbour at night.
const HARBOUR: P[] = [[-4.6, 0.6], [-2.3, 3.5], [0.9, 3.5], [4.5, 0.6]];

// --- The planner of the game in a room of 15 x 9 cells.
const ROOM = gridFrom(['...............', '.........#.....', '.........#.....', '......####.....', '.........#.....', '.........####..', '.........#.....', '...............', '...............'], 1);
const HOME = ROOM.at(-4, 0), GOAL = ROOM.at(5, 0), CELL = 0.76, LIFT = 1.1;
interface Found { order: number[]; way: P[]; cost: number }
const found = new Map<number, Found>();
/** What A* does with this guess per cell. Every guess is searched once. */
function search(guess: number): Found {
  let result = found.get(guess);
  if (!result) {
    const planner = new AStar(ROOM, HOME, GOAL, guess), order: number[] = [];
    while (!planner.done) order.push(planner.step());
    found.set(guess, result = { order, way: cellsOf(planner).map((i): P => [ROOM.x(i) * CELL, ROOM.y(i) * CELL + LIFT]), cost: planner.cost[GOAL] });
  }
  return result;
}

const BASE: P = [-2.2, 1.4], AIM: P = [4.6, 1.4], SQUARE = 0.85;
/** A bar of battery: what is paid is solid, what is guessed is only a frame. */
function bill(p: Pen, x: number, y: number, unit: number, paid: number, guess: number): void {
  p.box(x + (paid * unit) / 2, y, paid * unit, 0.8, { fill: 'energy', round: 0.1 });
  if (guess * unit > 0.12) {
    p.box(x + (paid + guess / 2) * unit, y, guess * unit, 0.8, { fill: 'white', round: 0.1, thick: 0.04 });
    p.area([[x + paid * unit, y - 0.4], [x + (paid + guess) * unit, y - 0.4], [x + (paid + guess) * unit, y + 0.4], [x + paid * unit, y + 0.4]], 'player', 0.55);
  }
}

export default defineLesson({
  symbols: {
    f: { name: 'total', color: 'signal', digits: 1 },
    g: { name: 'paid so far', color: 'energy', digits: 1 },
    w: { name: 'guess per cell', color: 'player', digits: 1 },
    d: { name: 'cells to go', digits: 1 },
  },
  steps: [
    {
      say: 'To save time, a robot {w:guesses} how far the goal still is. It takes the straight line, because the real path is never shorter.',
      alt: 'A rover at night sees a lighthouse behind walls. A dashed line runs straight to it. The rover drives around the walls, and the path left is always longer than the line.',
      seconds: 8,
      still: 2.6,
      draw(p, t) {
        const whole = lengthOf(HARBOUR), far = whole * ease(t, 0.8, 7.2), at = onWay(HARBOUR, far), light = HARBOUR[3], left = whole - far, straight = Math.hypot(light[0] - at.x, light[1] - at.y);
        p.mat();
        p.box(0, 0.75, 11.4, 7.9, { fill: '#26304f', round: 0.3, thick: 0.05 });
        p.box(-1.6, 1, 0.7, 3.8, { fill: 'sky' });
        p.box(0.2, 0.4, 0.7, 4.4, { fill: 'sky' });
        p.box(3.5, 3.4, 0.7, 1.9, { fill: 'sky' });
        p.line([[at.x, at.y], light], 'player', { width: 0.12, dash: true });
        rings(p, ...light, t, { r: 1.3, every: 1.2, color: 'player' });
        target(p, ...light, 0.55);
        topRover(p, at.x, at.y, at.turn, 1.3);
        for (const [y, length, color, name] of [[-3.75, straight, 'player', 'straight'], [-4.5, left, 'energy', 'real path']] as const) {
          p.box(-5.6 + 0.29 * length, y, Math.max(0.02, 0.58 * length), 0.5, { fill: color, round: 0.08, thick: 0.04 });
          p.label(name, Math.min(3.6, -5.6 + 0.58 * length), y, color, 'right');
        }
      },
    },
    {
      say: 'Every cell gets a {f:total}: what is {g:paid so far} plus a guess for the rest. A* always looks at the lowest total next.',
      alt: 'A cell circles the start, always three cells away. Next to the goal side its total is 11, on the far side 14, because the guessed rest grows.',
      seconds: 8,
      still: 4,
      formula: 'f = g + w * d',
      twice: 'Twice as many {d:cells to go}: twice the guess, but the same {g:paid so far}.',
      numbers(_, t) {
        const a = 180 * DEG * swing(t, 8), d = Math.hypot(8 - 3 * Math.cos(a), 3 * Math.sin(a));
        return { g: 3, w: 1, d, f: 3 + d, a };
      },
      draw(p, _, { a, d, f }) {
        const cell: P = [BASE[0] + 3 * SQUARE * Math.cos(a), BASE[1] + 3 * SQUARE * Math.sin(a)], best = f < 8.6;
        p.mat();
        p.arc(...BASE, 3 * SQUARE, 0, Math.PI * 2, 'white', { width: 0.06, alpha: 0.7 });
        p.line([BASE, cell], 'energy', { width: 0.24 });
        p.line([cell, AIM], 'player', { width: 0.14, dash: true });
        p.box(...cell, 0.85, 0.85, { fill: best ? 'goal' : 'white', round: 0.1 });
        target(p, ...AIM, 0.6);
        topRover(p, ...BASE, a, 1.3);
        bill(p, -5.4, -3.4, 0.74, 3, d);
        p.label('paid 3', -4.3, -3.8, 'energy', 'down');
        p.label(`guess ${num(d, 1)}`, -3.2 + 0.37 * d, -3.8, 'player', 'down');
        p.label(best ? `total ${num(f, 1)}: look here first` : `total ${num(f, 1)}`, Math.min(2, -5.4 + 0.37 * f), -3, best ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'The blue cells were looked at. Without a guess, that is nearly all of them. Raise the {w:guess} slowly, and watch the path too.',
      alt: 'A room of cells with a wall and pockets. With no guess nearly all cells turn blue. With a guess of 1 only half do. With more, fewer still, but the path found is longer.',
      seconds: 5,
      still: 4.9,
      drag: { w: { label: 'Guess per cell', min: 0, max: 3, value: 0, step: 0.25, digits: 2, unit: '', at: ({ w }) => [mix(-4.5, 4.5, w / 3), -4] } },
      draw(p, t, { w }) {
        const { order, way, cost } = search(w), wave = t * 45, cheap = cost < search(0).cost + 0.01;
        p.mat();
        for (let i = 0; i < ROOM.size; i++) p.box(ROOM.x(i) * CELL, ROOM.y(i) * CELL + LIFT, CELL * 0.9, CELL * 0.9, { fill: ROOM.data[i] ? 'sky' : 'white', round: 0.07, thick: ROOM.data[i] ? 0.12 : 0 });
        // All of it is there at once, so that the knob answers at once. The wave shows the order.
        order.forEach((i, k) => p.box(ROOM.x(i) * CELL, ROOM.y(i) * CELL + LIFT, CELL * 0.9, CELL * 0.9, { fill: Math.abs(k - wave) < 5 ? '#27304f' : '#5a78b8', round: 0.07, thick: 0 }));
        p.line(way, cheap ? 'goal' : 'danger', { width: 0.22 });
        target(p, ROOM.x(GOAL) * CELL, ROOM.y(GOAL) * CELL + LIFT, 0.45);
        topRover(p, ROOM.x(HOME) * CELL, ROOM.y(HOME) * CELL + LIFT, 0, 0.95);
        p.label(`looked at ${order.length} cells`, -2.7, -2.4, 'signal', 'down');
        p.label(cheap ? `cheapest path: ${num(cost, 1)}` : `too long: ${num(cost, 1)}`, 3, -2.4, cheap ? 'goal' : 'danger', 'down');
        p.line([[-4.5, -4], [4.5, -4]], 'white', { width: 0.2 });
      },
    },
    {
      say: 'If you guess too high, the {goal:good path} looks expensive after a few cells. A* then never follows it, and takes a {danger:worse one}.',
      alt: 'Two paths to the goal. The red one costs 13. The green one really costs 10. When the guess per cell grows from 1 to 3, the total of the green path passes 13 and it is given up.',
      seconds: 8,
      still: 6,
      rule: 'Never guess more than the real price of a cell. Then the cheapest path cannot be missed.',
      draw(p, t) {
        const w = track(t, [[1.5, 1], [4.5, 3], [7.2, 3], [8, 1]]), total = 4 + 5 * w, missed = total > 13, x = -5.4, unit = 0.55;
        const good: P[] = [[-4.8, 1.8], [-2.7, 3.6], [2, 3.8], [4.6, 1.8]], bad: P[] = [[-4.8, 1.8], [-3, 0.1], [3.4, 0.1], [4.6, 1.8]], here = onWay(good, lengthOf(good) * 0.38);
        p.mat();
        p.box(0, 1.55, 3.6, 1.3, { fill: 'sky' });
        p.line(good, 'goal', { width: 0.24 });
        p.line(bad, 'danger', { width: 0.24, alpha: missed ? 1 : 0.45 });
        p.line([good[0], good[1], [here.x, here.y]], 'energy', { width: 0.24 });
        p.line([[here.x, here.y], good[3]], 'player', { width: 0.14, dash: true });
        target(p, ...good[3], 0.55);
        topRover(p, ...good[0], 0, 1.2);
        p.box(here.x, here.y, 0.7, 0.7, { fill: missed ? 'white' : 'goal', round: 0.1 });
        if (missed) cross(p, here.x, here.y, t - 3.2, 0.42);
        else tick(p, here.x, here.y, 1, 0.42);
        p.label(`guess ${num(w, 1)} per cell`, 3.2, 4, 'player', 'up');
        // The bills of both ways, and the line that A* compares with.
        p.box(x + 6.5 * unit, -3.9, 13 * unit, 0.8, { fill: 'danger', round: 0.1 });
        p.text('red path: 13', x + 6.5 * unit, -3.9, { size: 0.45, color: 'white' });
        bill(p, x, -2.5, unit, 4, 5 * w);
        p.line([[x + 13 * unit, -4.4], [x + 13 * unit, -1.7]], 'signal', { width: 0.08, dash: true });
        p.label(missed ? `green looks like ${num(total)}: skipped` : `green looks like ${num(total)}: go on`, -1.9, -2.1, missed ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'Warehouse robots plan many times a second, so fewer cells matter. When you play, the floor changes: what does one cell cost now?',
      alt: 'A rover drives over three floors: smooth, gravel and mud. The bar of battery for one cell grows from floor to floor.',
      seconds: 9,
      still: 4.5,
      draw(p, t) {
        const x = mix(-4.9, 4.9, clamp(t / 9)), zone = clamp(Math.floor((x + 6) / 4), 0, 2), sink = [0, 0.1, 0.28][zone];
        p.mat();
        p.box(0, 1.2, 11.6, 4, { fill: 'white', round: 0.3, thick: 0.05 });
        p.box(0, 1.2, 3.8, 3.8, { fill: 'stone', round: 0.1, thick: 0 });
        p.box(3.85, 1.2, 3.7, 3.8, { fill: '#a0713f', round: 0.1, thick: 0 });
        for (let i = 0; i < 46; i++) p.disc(-1.8 + ((i * 1.37) % 3.6), -0.5 + ((i * 0.83) % 3.4), 0.09, { fill: i % 2 ? 'steel' : '#737a8c', thick: 0.02 });
        for (const side of [-1, 1]) if (x > 2.1) p.line([[2.1, 1.2 + side * 0.48], [x, 1.2 + side * 0.48]], '#6f4a25', { width: 0.24 });
        topRover(p, x, 1.2 + sink * 0.2 * Math.sin(t * 24), 0.12 * sink * Math.sin(t * 17), 1.4);
        ['smooth', 'gravel', 'mud'].forEach((name, i) => {
          const cost = i + 1, on = i === zone, cx = -3.9 + 3.9 * i;
          p.fade(on ? 1 : 0.35, () => p.box(cx, -3.9 + cost * 0.35, 1.1, cost * 0.7, { fill: 'energy', round: 0.1 }));
          p.label(name, cx, 3.4, 'signal', 'up');
        });
        p.label('battery for one cell', -1.8, -1.7, 'energy');
      },
    },
  ],
  live: { formula: 'f = g + w * d', every: 0.3, say: ({ d, looked }) => (d > 0 || looked === 0 ? '{f:Lowest total} first.' : 'At the goal nothing is left to guess.') },
  won: ({ looked, all, price }) => `On gravel you guessed {w:${num(price, 1)}} per cell and looked at ${num(looked)} cells. With no guess it would have been ${num(all)}. And the guess was low enough to keep the cheap path.`,
});
