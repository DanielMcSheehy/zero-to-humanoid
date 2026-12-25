import { clamp, defineLesson, ease, mix, num, swing, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { block, lengthOf, onWay, target, topRover } from './learn-l7b-plan.ts';

/** Rooms of tiles. Only steps to the four neighbours count here, so that every number is whole. */
interface Room { cols: number; rows: readonly string[]; goal: number }
const ROOM: Room = { cols: 10, rows: ['...#......', '......#...', '...#..#...', '...#..#...', '...#......', '...#..#...'], goal: 28 };
const LANE: Room = { cols: 11, rows: ['...#...#...', '...#...#...', '...........', '...#...#...', '...#...#...', '...........'], goal: 32 };
const SPEED = 40; // tiles per second, as in the game

function neighbours({ cols, rows }: Room, i: number): number[] {
  const c = i % cols;
  return [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols].filter((k) => k >= 0 && k < cols * rows.length);
}
const fields = new Map<string, number[]>();
/** Steps to the goal from every tile, Infinity in walls. `shut` is the tile under the crate. */
function steps(room: Room, shut = -1): number[] {
  const key = `${room.cols} ${shut}`;
  let field = fields.get(key);
  if (field) return field;
  field = Array.from<number>({ length: room.cols * room.rows.length }).fill(Infinity);
  field[room.goal] = 0;
  const queue = [room.goal];
  for (const i of queue) for (const k of neighbours(room, i)) {
    if (field[k] < Infinity || k === shut || room.rows[Math.floor(k / room.cols)][k % room.cols] === '#') continue;
    field[k] = field[i] + 1;
    queue.push(k);
  }
  fields.set(key, field);
  return field;
}
function downhill(room: Room, field: number[], from: number): number[] {
  const way = [from];
  while (field[way[way.length - 1]] > 0) way.push(neighbours(room, way[way.length - 1]).reduce((a, b) => (field[b] < field[a] ? b : a)));
  return way;
}
const place = ({ cols, rows }: Room, i: number, size: number, y = 0): [number, number] => [((i % cols) - (cols - 1) / 2) * size, ((rows.length - 1) / 2 - Math.floor(i / cols)) * size + y];

/** `paint` tells the colour of a tile, or nothing for one without a number yet. The way lies under the numbers. */
function tiles(p: Pen, room: Room, field: number[], size: number, y: number, paint: (i: number) => 'white' | 'signal' | undefined, way: readonly P[] = []): void {
  field.forEach((_, i) => {
    const [x, at] = place(room, i, size, y), wall = room.rows[Math.floor(i / room.cols)][i % room.cols] === '#', fill = paint(i);
    p.box(x, at, size * 0.92, size * 0.92, { fill: wall ? 'sky' : (fill ?? '#dfe5ef'), round: 0.08, thick: wall ? 0.12 : 0 });
  });
  p.line(way, 'goal', { width: 0.5 * size, alpha: 0.35 });
  field.forEach((n, i) => {
    const [x, at] = place(room, i, size, y), fill = paint(i);
    if (fill && n < Infinity && i !== room.goal) p.text(num(n), x, at, { size: 0.46, color: fill === 'signal' ? 'white' : 'ink' });
  });
  target(p, ...place(room, room.goal, size, y), size * 0.42);
}
const centres = (room: Room, way: number[], size: number, y: number): P[] => way.map((i) => place(room, i, size, y));
const changed = (room: Room, shut: number): number[] => steps(room, shut).flatMap((n, i) => (n !== steps(room)[i] && i !== shut ? [i] : []));

const SHUT = 46, HOME = 20;

export default defineLesson({
  symbols: {
    h: { name: 'this cell', color: 'signal' },
    a: { name: 'one side', color: 'signal' },
    b: { name: 'other side', color: 'signal' },
    n: { name: 'cells', color: 'signal' },
    v: { name: 'cells per second', unit: '/s' },
    t: { name: 'standing still', color: 'danger', unit: 's', digits: 2 },
  },
  steps: [
    {
      say: 'In a busy hall, a plan is soon out of date. This rover counts the {h:steps} from the goal to every cell, then rolls to ever lower numbers.',
      alt: 'Numbers spread over the floor from the goal, one more with every cell. Then the rover drives from 12 down to 0.',
      seconds: 9,
      still: 6.4,
      draw(p, t) {
        const field = steps(ROOM), reached = 16 * clamp((t - 0.3) / 3.4), way = downhill(ROOM, field, HOME), at = onWay(centres(ROOM, way, 1.12, 0), 12 * 1.12 * ease(t, 4.2, 8.6));
        p.mat();
        tiles(p, ROOM, field, 1.12, 0, (i) => (field[i] <= reached ? 'white' : undefined), t > 3.8 ? centres(ROOM, way, 1.12, 0) : []);
        topRover(p, at.x, at.y, at.turn, 1.05);
      },
    },
    {
      say: 'A crate drops in the way. The rover could count everything again, but only the {n:dark cells} need a new number.',
      alt: 'A crate lands on a cell. Six cells whose shortest path led through it turn dark and get higher numbers. All other cells keep theirs.',
      seconds: 7,
      still: 5,
      draw(p, t) {
        const down = ease(t, 0.8, 1.5), before = steps(ROOM), after = steps(ROOM, SHUT), wrong = changed(ROOM, SHUT).sort((a, b) => after[a] - after[b]), done = wrong.slice(0, Math.floor(clamp((t - 1.9) / 2.4) * wrong.length + 0.001));
        const [x, y] = place(ROOM, SHUT, 1.12, 0.4);
        p.mat();
        tiles(p, ROOM, before.map((n, i) => (done.includes(i) ? after[i] : n)), 1.12, 0.4, (i) => (t > 1.5 && wrong.includes(i) ? 'signal' : 'white'));
        topRover(p, ...place(ROOM, HOME, 1.12, 0.4), 0, 1.05);
        p.fade(0.2 + down, () => block(p, x, y + 2.4 * (1 - down), 1.0 + 0.3 * (1 - down)));
        if (t > 2) p.label(`${done.length} of ${before.filter((n) => n < Infinity).length - 1} cells repaired`, 0, -3.5, 'signal', 'down');
      },
    },
    {
      say: 'The repair is easy. A cell asks its {a:neighbours}, takes the lowest number and adds one step. Then the next cell asks.',
      alt: 'A big cell between two neighbours, 4 and 7. It shows 5. When a crate makes the left neighbour jump to 9, the cell asks again and shows 8.',
      seconds: 8,
      still: 5.6,
      formula: 'h = min(a, b) + 1',
      twice: 'Only the lowest neighbour counts. The other one may double, and nothing changes.',
      numbers(_, t) {
        const a = t > 2.4 ? 9 : 4;
        return { a, b: 7, h: Math.min(a, 7) + 1 };
      },
      draw(p, t, { a, b, h }) {
        const down = ease(t, 1.3, 2.1), settled = t < 2.4 || t > 4.2, left = a < b;
        p.mat();
        const tile = (x: number, size: number, n: string, dark: boolean) => {
          p.box(x, 0, size, size, { fill: dark ? 'signal' : 'white', round: 0.25 });
          p.text(n, x, 0, { size: 1.5, color: dark ? 'white' : 'ink' });
        };
        tile(-3.9, 2.7, num(a), t > 2.4);
        tile(3.9, 2.7, num(b), false);
        tile(0, 3.4, settled ? num(h) : '?', t > 4.2);
        if (settled) p.arrow(left ? -1.7 : 1.7, 2.2, left ? -1.6 : 1.6, 0, 'goal', { width: 0.32 });
        p.label(settled ? `lowest is ${Math.min(a, b)}, plus 1` : 'ask again', 0, 2.7, settled ? 'goal' : 'danger', 'up');
        p.fade(down, () => block(p, -3.9, mix(4.4, 3, down), 1.7));
        if (t > 2.4) p.label('path blocked: 4 became 9', -2.6, -1.7, 'danger', 'down');
      },
    },
    {
      say: 'Move the {player:crate} along the lane. The rover {t:stands still} for as long as it takes to repair the {n:dark cells}.',
      alt: 'A room with two walls. With the crate in the gap near the goal most cells change, near the rover only a few. Two bars compare the wait with counting everything again.',
      drag: { c: { label: 'Crate, cells from rover', min: 1, max: 9, value: 7, step: 1, at: ({ c }) => [(c - 5) * 1.04, 1.5 + 0.5 * 1.04] } },
      numbers({ c }) {
        const n = changed(LANE, 22 + c).length;
        return { n, v: SPEED, t: n / SPEED };
      },
      formula: 't = n / v',
      twice: 'Twice the {n:cells} to repair: the rover {t:stands still} twice as long.',
      draw(p, time, { c, n, t }) {
        const shut = 22 + c, field = steps(LANE, shut), wrong = changed(LANE, shut), all = steps(LANE).filter((x) => x < Infinity).length - 1, size = 1.04;
        p.mat();
        const way = centres(LANE, downhill(LANE, field, 22), size, 1.5);
        tiles(p, LANE, field, size, 1.5, (i) => (wrong.includes(i) ? 'signal' : 'white'), way);
        block(p, ...place(LANE, shut, size, 1.5), size * 0.94, 'calm', 'player');
        topRover(p, ...way[0], 0, 1);
        const run = clamp(time / 4);
        for (const [y, count, color, name] of [[-2.7, n, 'danger', `repair: ${num(t, 2)} s`], [-4, all, 'steel', `count all again: ${num(all / SPEED, 2)} s`]] as const) {
          const long = 0.1 * count;
          p.box(-5.5 + long / 2, y, long, 0.7, { fill: 'white', round: 0.1, thick: 0.03 });
          p.box(-5.5 + (long * run) / 2 + 0.02, y, Math.max(0.04, long * run), 0.7, { fill: color, round: 0.1, thick: 0 });
          p.label(name, -5.5 + long, y, color === 'danger' ? 'danger' : 'signal', 'right');
        }
      },
    },
    {
      say: 'People and boxes move all day, but robots that repair their plan hardly stop. In the game you hold the {player:crate}: watch what turns blue.',
      alt: 'A hall from above, where other machines cross. A crate slides onto the path of a rover. It stops for a moment, the middle part of its path is drawn anew, and it drives around.',
      seconds: 8,
      still: 4.4,
      draw(p, t) {
        const put = ease(t, 0.9, 1.9), thinking = t > 2 && t < 3.1, fixed = t > 3, y = -1.4;
        const old: P[] = [[-5, y], [5, y]], fresh: P[] = [[-5, y], [-1.6, y], [-0.6, y - 1.9], [1.8, y - 1.9], [2.8, y], [5, y]];
        const at = onWay(fixed ? fresh : old, track(t, [[0, 0], [2, 1.9], [3.1, 1.9], [7.6, lengthOf(fresh)]]));
        p.mat();
        for (const [x, from, to, period] of [[-3.6, 3.8, 0.9, 4], [3.9, 0.9, 3.8, 8]] as const) {
          const k = swing(t, period);
          p.line([[x, 3.8], [x, 0.9]], 'white', { width: 0.12, dash: true, alpha: 0.7 });
          block(p, x, mix(from, to, k), 1.2, 'happy');
        }
        p.line(old, 'goal', { width: 0.22, alpha: fixed ? 0.25 : 1 });
        if (fixed) {
          p.line(fresh, 'goal', { width: 0.22 });
          p.line(fresh.slice(1, 5), 'signal', { width: 0.26, alpha: 1 - 0.8 * ease(t, 4.6, 6) });
        }
        target(p, 5, y, 0.5);
        block(p, 0.6, mix(2.6, y, put), 1.7, 'calm', 'player');
        topRover(p, at.x, at.y, at.turn, 1.5);
        if (thinking) p.label('repairing', at.x, at.y + 0.7, 'danger', 'up');
        if (fixed && t < 6) p.label('only this part is new', 0.6, y - 2.2, 'signal', 'down');
      },
    },
  ],
  live: { formula: 't = n / v', say: ({ scratch }) => (scratch ? 'From scratch: it counts every cell.' : 'Repair: only what changed.') },
  won: ({ stood, cells, plans, full }) => `The map changed ${num(plans)} times on the way. Planning again took ${num(cells)} cells in all, so the rover {t:stood still} for ${num(stood, 1)} s. One full count was ${num(full)} cells.`,
});
