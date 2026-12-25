import { along, battery, beam, clamp, cross, defineLesson, during, ease, mix, num, rover, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { roverAbove } from './learn-l7b-follow.ts';

const FOG = '#8d93a3', FREE = '#f5f6fa', WALL = '#27304f';
const SQUARE = 0.05, REACH = 7.4; // metres of one map square, and squares that the lidar sees: 37 cm

/** A room as the robot learns it: when it has seen each square, counted in squares driven along a way. */
class Explored {
  readonly cols: number;
  readonly rows: number;
  /** Squares driven when each one was first seen; Infinity for never. */
  readonly first: Float32Array;
  readonly length: number;
  private readonly room: readonly string[];
  private readonly way: readonly P[];

  /** `known` are places where the robot has looked around before. Places count in squares from the top left. */
  constructor(room: readonly string[], way: readonly P[], known: readonly P[] = []) {
    this.room = room;
    this.way = way;
    this.cols = room[0].length;
    this.rows = room.length;
    this.first = new Float32Array(this.cols * this.rows).fill(Infinity);
    let length = 0;
    for (let i = 1; i < way.length; i++) length += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]);
    this.length = length;
    for (const spot of known) this.look(spot, 0);
    for (let d = 0; d <= length; d += 0.25) this.look(this.at(d), d);
  }
  wall(col: number, row: number): boolean { return this.room[row]?.[col] !== '.'; }
  /** The place after driving `d` squares. */
  at(d: number): [number, number] { return along(this.way, d / this.length); }
  private look([x, y]: P, d: number): void {
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * TAU;
      for (let r = 0; r < REACH; r += 0.3) {
        const col = Math.floor(x + r * Math.cos(a)), row = Math.floor(y + r * Math.sin(a)), k = row * this.cols + col;
        if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) break;
        this.first[k] = Math.min(this.first[k], d);
        if (this.wall(col, row)) break;
      }
    }
  }
  /** Squares that are new after `d` squares of driving. */
  fresh(d: number): number { return this.first.reduce((n, first) => n + +(first > 0 && first <= d), 0); }
  share(d: number): number {
    let all = 0, seen = 0;
    for (const first of this.first) if (first < Infinity) { all++; seen += +(first <= d); }
    return seen / all;
  }
  /** Draws the map as it is after `d`, with squares of `size` around the middle x, y. New squares can be green. */
  draw(p: Pen, x: number, y: number, size: number, d: number, tint = false): void {
    const { cols, rows, first } = this, x0 = x - ((cols - 1) * size) / 2, y0 = y + ((rows - 1) * size) / 2, seen = (col: number, row: number) => first[row * cols + col] <= d;
    p.box(x, y, cols * size + 0.16, rows * size + 0.16, { fill: FOG, round: 0.1 });
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      if (!seen(col, row)) continue;
      const wall = this.wall(col, row), inside = col > 0 && row > 0 && col < cols - 1 && row < rows - 1;
      const edge = !wall && inside && !(seen(col - 1, row) && seen(col + 1, row) && seen(col, row - 1) && seen(col, row + 1));
      p.box(x0 + col * size, y0 - row * size, size * 0.94, size * 0.94, { fill: edge ? 'goal' : wall ? WALL : tint && first[row * cols + col] > 0 ? '#c5e8d2' : FREE, thick: 0, round: 0 });
    }
  }
  /** Where the robot is in the picture, and its heading. */
  spot(x: number, y: number, size: number, d: number): [number, number, number] {
    const [cx, cy] = this.at(d), [ax, ay] = this.at(Math.min(this.length, d + 0.6)), [bx, by] = this.at(Math.max(0, Math.min(this.length, d + 0.6) - 1.2));
    return [x + (cx - this.cols / 2) * size, y - (cy - this.rows / 2) * size, Math.atan2(by - ay, ax - bx)];
  }
}

const HALL = [
  '######################', '#......#.............#', '#......#.............#', '#......#.............#', '#......#......####...#', '#......#......#......#', '#.............#......#', '#.............#......#',
  '#......#......#......#', '#......#......####...#', '#......#.............#', '####.###.............#', '#......#.............#', '#......#......#......#', '#.............#......#', '#.............#......#', '#......#......#......#', '######################',
];
const WAKE = new Explored(HALL, [[3.5, 3.5], [3.5, 7], [10.5, 7], [10.5, 12.5], [15.5, 12.5]]);
// A long room: the left part is known, the rover stands at its far end.
const ROOM = [
  '######################', '#.........#..........#', '#.........#..........#', '#....................#', '#....................#', '#....................#', '#.........#..........#', '#.........#####..#####', '#.........#..........#', '######################',
];
const TRIP = new Explored(ROOM, [[2.6, 4.5], [15.8, 4.5]], [[2.6, 4.5], [4.5, 3], [4.5, 7], [6.5, 4.5]]);
// Eight little rooms along a floor, seen in two orders. Each door is an edge.
const FLOOR = [
  '###############################', '#.......#.......#......#......#', '#.......#.......#......#......#', '#.......#.......#......#......#', '###.########.#######.######.###', '#.............................#', '#.............................#', '#.............................#',
  '###.########.#######.######.###', '#.......#.......#......#......#', '#.......#.......#......#......#', '#.......#.......#......#......#', '###############################',
];
const DOORS = [3.5, 12.5, 20.5, 27.5], up = (x: number): P[] => [[x, 6.5], [x, 3.4], [x, 6.5]], down = (x: number): P[] => [[x, 6.5], [x, 9.6], [x, 6.5]];
const START: P = [7.5, 6.5];
const NEAR_FIRST = new Explored(FLOOR, [START, ...[0, 1, 2, 3].flatMap((i) => (i % 2 ? [...down(DOORS[i]), ...up(DOORS[i])] : [...up(DOORS[i]), ...down(DOORS[i])]))]);
const ZIGZAG = new Explored(FLOOR, [START, ...up(DOORS[3]), ...up(DOORS[0]), ...down(DOORS[2]), ...up(DOORS[1]), ...down(DOORS[3]), ...down(DOORS[0]), ...up(DOORS[2]), ...down(DOORS[1])]);
const CHARGE = NEAR_FIRST.length * 1.12; // squares of driving in the battery

// The squares of the second step: known ones, a wall, and the unknown on the right.
const CLOSE = ['.....??', '.....??', '....???', '.##..??', '.....??'], S = 1.62;

export default defineLesson({
  symbols: {
    g: { name: 'gain', unit: 'per metre' },
    n: { name: 'new squares', color: 'goal' },
    d: { name: 'drive', color: 'energy', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'A search robot enters a building that nobody has mapped. Its laser shows what is near, and everything else stays grey.',
      alt: 'From above, a building covered in grey squares. A rover drives through it, and around it the squares turn white for floor and dark for walls.',
      seconds: 10,
      still: 5,
      draw(p, t) {
        const size = 0.51, d = ease(t, 0.8, 9.2) * WAKE.length, [x, y, yaw] = WAKE.spot(0, 0, size, d), beamAt = t * 5;
        p.mat();
        WAKE.draw(p, 0, 0, size, d);
        for (let i = 0; i < 10; i++) {
          const a = beamAt + (i / 10) * TAU;
          let r = 0;
          const [cx, cy] = WAKE.at(d);
          while (r < REACH && !WAKE.wall(Math.floor(cx + r * Math.cos(a)), Math.floor(cy - r * Math.sin(a)))) r += 0.2;
          p.line([[x, y], [x + r * size * Math.cos(a), y + r * size * Math.sin(a)]], 'signal', { width: 0.04, alpha: 0.5 });
        }
        roverAbove(p, x, y, yaw, 1.25, { mood: 'happy' });
      },
    },
    {
      say: 'The map itself says where to go next. A white square beside a grey one is a {goal:frontier}: there the known world ends.',
      alt: 'A few big map squares. A frame visits the white ones and looks at their four neighbours. Each white square with a grey neighbour turns green. Together they make a green edge.',
      seconds: 10,
      still: 9,
      draw(p, t) {
        const spots: [number, number][] = [];
        CLOSE.forEach((line, row) => [...line].forEach((c, col) => { if (c === '.' && col > 0 && row > 0 && row < 4) spots.push([col, row]); }));
        const at = (col: number, row: number): [number, number] => [(col - 3) * S, (2 - row) * S];
        const now = Math.min(spots.length - 1, Math.floor(clamp(t - 0.5, 0, 9) / 0.62)), all = t > 0.5 + spots.length * 0.62;
        const unknown = (col: number, row: number) => CLOSE[row]?.[col] === '?', edge = (col: number, row: number) => unknown(col + 1, row) || unknown(col - 1, row) || unknown(col, row + 1) || unknown(col, row - 1);
        p.mat();
        CLOSE.forEach((line, row) => [...line].forEach((c, col) => {
          const k = spots.findIndex(([a, b]) => a === col && b === row), done = k >= 0 ? k < now || (k === now && t - 0.5 - now * 0.62 > 0.3) || all : all;
          p.box(...at(col, row), S * 0.94, S * 0.94, { fill: c === '?' ? FOG : c === '#' ? WALL : done && edge(col, row) ? 'goal' : FREE, thick: c === '#' ? 0.16 : 0, round: 0.08 });
        }));
        for (const [col, row] of [[5.5, 1], [6, 3]]) p.text('?', ...at(col, row), { size: 0.9, color: 'white' });
        if (t > 0.5 && !all) {
          const [col, row] = spots[now], [x, y] = at(col, row);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.arrow(x + dx * 0.35, y + dy * 0.35, dx * 0.95, dy * 0.95, unknown(col + dx, row - dy) ? 'danger' : 'signal', { width: 0.2 });
          const h = S / 2;
          p.line([[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h], [x - h, y - h]], 'signal', { width: 0.13 });
        }
        if (all) p.label('frontier', ...at(4, 0), 'goal', 'left');
      },
    },
    {
      say: 'Drag the robot along. Where all is white, it learns {n:nothing new}. Close to the green edge, every bit of the way pays.',
      alt: 'A long room, half of it white, half grey. The player drags the rover to the right. In the white part nothing changes; near the green edge many new squares appear, tinted green.',
      seconds: 4,
      still: 2,
      drag: { d: { label: 'Drive', min: 0.1, max: 0.65, value: 0.15, step: 0.01, at: ({ d }) => { const [x, y] = TRIP.spot(0, 1.4, 0.51, d / SQUARE); return [x, y]; } } },
      numbers: ({ d }) => { const n = TRIP.fresh(d / SQUARE); return { n, g: n / d }; },
      formula: 'g = n / d',
      twice: 'Twice the {d:drive} for the same squares: half the gain. The battery pays for every metre.',
      draw(p, t, { d, n }) {
        const size = 0.51, x0 = TRIP.spot(0, 1.4, size, 0)[0], [x, y] = TRIP.spot(0, 1.4, size, d / SQUARE);
        p.mat();
        TRIP.draw(p, 0, 1.4, size, d / SQUARE, true);
        p.bleed(() => p.arc(x, y, REACH * size * (0.25 + 0.75 * ((t * 0.5) % 1)), 0, TAU, 'signal', { width: 0.05, alpha: 0.35 * (1 - ((t * 0.5) % 1)) }));
        p.line([[x0, y], [x, y]], 'energy', { width: 0.2 });
        p.disc(x0, y, 0.16, { fill: 'energy', thick: 0 });
        roverAbove(p, x, y, 0, 1.75, { mood: n > 0 ? 'happy' : 'worried' });
        p.label(`${num(d, 2)} m`, (x0 + x) / 2 - 0.4, y - 0.75, 'energy', 'down');
        // Every new square lands on the heap below.
        for (let i = 0; i < n; i++) p.box(-5.15 + (i % 24) * 0.448, -4.3 + Math.floor(i / 24) * 0.448, 0.4, 0.4, { fill: 'goal', thick: 0.02, round: 0.04 });
        p.label(`${n} new`, 0, -2, 'goal', 'up');
      },
    },
    {
      say: 'Here are two orders in the same building, with the same {energy:battery}. Driving back and forth between far edges runs it empty.',
      alt: 'Two maps of the same floor with eight small rooms. In the upper one the rover does the near rooms first and maps everything. In the lower one it runs to and fro, and its battery is empty too early.',
      seconds: 11,
      still: 10.6,
      draw(p, t) {
        const size = 0.335, d = ease(t, -1.5, 11) * CHARGE * 1.02;
        p.mat();
        for (const [map, y, good] of [[NEAR_FIRST, 2.35, true], [ZIGZAG, -2.35, false]] as const) {
          const gone = Math.min(d, CHARGE, map.length), [x, ry, yaw] = map.spot(-0.55, y, size, gone), empty = gone >= CHARGE, full = gone >= map.length;
          map.draw(p, -0.55, y, size, gone);
          const trail = Array.from({ length: 80 }, (_, i) => map.spot(-0.55, y, size, (i / 79) * gone)).map(([a, b]): P => [a, b]);
          p.line(trail, 'energy', { width: 0.07 });
          roverAbove(p, x, ry, yaw, 0.95, { mood: empty ? 'dizzy' : 'happy' });
          battery(p, 5.35, y, { size: 1.9, charge: clamp(1 - gone / CHARGE) });
          if (full) p.label('all mapped', -0.55, y - 2, 'goal', 'up');
          else if (empty) p.label(`empty: ${num(100 * map.share(gone))} % mapped`, -0.55, y - 2, 'danger', 'up');
          if (full) tick(p, 5.35, y + 1.6, (d - map.length) / 8, 0.42);
          if (empty && !good) cross(p, 5.35, y + 1.6, (d - CHARGE) / 6 + 0.1, 0.42);
        }
      },
    },
    {
      say: 'Robots map caves and ruins like this. In the game, look for a green edge, then ask what the way there costs.',
      alt: 'A cave cut open from the side. A rover with a lamp drives in, and the rock, the hanging stones and a second hall appear out of the grey.',
      seconds: 9,
      still: 6,
      draw(p, t) {
        const x = mix(-4.6, 2.7, ease(t, 0.3, 8.4)), front = x + 2.7, y = -2.6;
        const roof = (a: number) => 2.1 + 0.9 * Math.sin(a * 0.9 + 0.6) + 0.35 * Math.sin(a * 2.7), ground = (a: number) => y - 0.12 - 0.1 * Math.sin(a * 3);
        p.bleed(() => {
          p.box(0, 0, 40, 30, { fill: FOG, thick: 0, round: 0 });
          const xs = Array.from({ length: 100 }, (_, i) => mix(-18, front, i / 99));
          // Inside: lit up to the front of the beam.
          p.shape([[-18, 15], [front, 15], [front, -15], [-18, -15]], { fill: '#5b5f78', thick: 0 });
          p.shape([...xs.map((a): P => [a, roof(a)]), ...xs.map((a): P => [a, ground(a)]).reverse()], { fill: '#fbf4dd', thick: 0 });
          for (const [a, long] of [[-3.4, 1.1], [-2.7, 0.6], [0.4, 1.4], [1.2, 0.8], [3.4, 1.2], [4.6, 0.7]]) {
            if (a + 0.3 < front) p.shape([[a - 0.3, roof(a) + 0.35], [a + 0.3, roof(a) + 0.35], [a, roof(a) - long]], { fill: '#5b5f78', thick: 0.04 });
          }
          p.line([[front, roof(front)], [front, ground(front)]], 'goal', { width: 0.22 });
        });
        beam(p, x + 0.8, y + 1.7, 0.1, 1.9, 0.9, 'player', 0.3);
        rover(p, x, y, { size: 2.6, mood: 'happy' });
        for (const [a, b] of [[4.9, 0.4], [5.2, -1.6]]) if (front < a - 0.4) p.text('?', a, b, { size: 0.9, color: 'white' });
        p.fade(during(t, 0.8, 6), () => p.label('frontier', front, roof(front) + 0.2, 'goal', 'up'));
      },
    },
  ],
  live: {
    formula: 'g = n / d',
    every: 0.3,
    say: ({ left }) => `Battery for {d:${num(left, 1)} m} more.`,
  },
  won: ({ driven, all, trips, best }) => `${num(all)} squares with {d:${num(driven, 1)} m} of driving, in ${num(trips)} trips. Your best one found {n:${num(best)}} per metre, because it went straight to an edge with much unknown behind it.`,
});
