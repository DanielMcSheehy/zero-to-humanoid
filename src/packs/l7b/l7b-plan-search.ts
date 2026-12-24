import { WALL } from './l7b-plan-map.ts';
import type { GridMap, Spot } from './l7b-plan-map.ts';

/** Searches on a grid that advance one cell at a time, so that the player can watch them think. */

const DIAGONAL = Math.SQRT2;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Moves between neighbouring cells. A diagonal needs both cells beside it free, or the robot would clip a corner. */
export class Moves {
  private readonly map: GridMap;
  /** Filled by `from`: `count` neighbours, and the length of the move to each, in cells. */
  readonly cells = new Int32Array(8);
  readonly lengths = new Float64Array(8);
  count = 0;

  constructor(map: GridMap) { this.map = map; }

  from(i: number): this {
    const { cols, rows, data } = this.map, col = i % cols, row = Math.floor(i / cols);
    this.count = 0;
    for (let k = 0; k < 8; k++) {
      const [dc, dr] = STEPS[k], c = col + dc, r = row + dr;
      if (c < 0 || r < 0 || c >= cols || r >= rows || data[r * cols + c] === WALL) continue;
      if (dc && dr && (data[row * cols + c] === WALL || data[r * cols + col] === WALL)) continue;
      this.cells[this.count] = r * cols + c;
      this.lengths[this.count++] = dc && dr ? DIAGONAL : 1;
    }
    return this;
  }

  /** The length of the shortest way between two cells when nothing is in between. */
  straight(a: number, b: number): number {
    const { cols } = this.map;
    const dc = Math.abs((a % cols) - (b % cols)), dr = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
    return Math.max(dc, dr) + (DIAGONAL - 1) * Math.min(dc, dr);
  }
}

/**
 * A*. `guess` is what the search believes one cell of the remaining way costs: 0 makes it Dijkstra, and more than the
 * real price per cell makes it fast but blind to the cheapest way.
 */
export class AStar {
  readonly cost: Float64Array;
  readonly via: Int32Array;
  readonly closed: Uint8Array;
  readonly open: number[] = [];
  /** Cells looked at so far. */
  looked = 0;
  done = false;
  readonly start: number;
  readonly goal: number;
  private readonly moves: Moves;
  private readonly price: (cell: number) => number;
  private readonly guess: number;

  constructor(map: GridMap, start: number, goal: number, guess: number, price: (cell: number) => number = () => 1) {
    this.moves = new Moves(map);
    this.start = start;
    this.goal = goal;
    this.guess = guess;
    this.price = price;
    this.cost = new Float64Array(map.size).fill(Infinity);
    this.via = new Int32Array(map.size).fill(-1);
    this.closed = new Uint8Array(map.size);
    this.cost[start] = 0;
    this.open.push(start);
  }

  /** Looks at the most promising open cell and returns it, or -1 when there is nothing left to look at. */
  step(): number {
    const { open, cost, via, closed, moves, goal, guess } = this;
    if (this.done || open.length === 0) return -1;
    let best = 0, least = Infinity;
    for (let k = 0; k < open.length; k++) {
      const total = cost[open[k]] + guess * moves.straight(open[k], goal) - 1e-6 * cost[open[k]]; // on a tie: the deeper one
      if (total < least) [best, least] = [k, total];
    }
    const cell = open[best];
    open[best] = open[open.length - 1];
    open.pop();
    closed[cell] = 1;
    this.looked++;
    if (cell === goal) {
      this.done = true;
      return cell;
    }
    moves.from(cell);
    for (let k = 0; k < moves.count; k++) {
      const next = moves.cells[k], price = cost[cell] + (moves.lengths[k] * (this.price(cell) + this.price(next))) / 2;
      if (price >= cost[next] - 1e-9) continue;
      cost[next] = price;
      via[next] = cell;
      if (closed[next]) closed[next] = 0; // a guess that is too high can close a cell too early
      if (!open.includes(next)) open.push(next);
    }
    return cell;
  }
}

/** The cells from the start of a finished search to its goal. */
export function cellsOf({ via, goal }: Pick<AStar, 'via' | 'goal'>): number[] {
  const cells: number[] = [];
  for (let i = goal; i >= 0; i = via[i]) cells.unshift(i);
  return cells;
}

/** Turns cells into points in the world and drops the points in the middle of straight lines. */
export function spotsOf(map: GridMap, cells: readonly number[]): Spot[] {
  return cells.filter((cell, k) => k === 0 || k === cells.length - 1 || cells[k + 1] - cell !== cell - cells[k - 1])
    .map((cell) => ({ x: map.x(cell), y: map.y(cell) }));
}

/**
 * D* Lite (Koenig and Likhachev, 2002, the optimized version). It searches from the goal back to the robot and keeps
 * its numbers. After a change of the map it only repairs the cells whose way to the goal has changed.
 */
export class DStarLite {
  /** Cost to the goal: as settled (`g`), and as the neighbours say it should be (`rhs`). */
  readonly g: Float64Array;
  readonly rhs: Float64Array;
  /** Cells looked at since `looked` was last set to 0. */
  looked = 0;
  start: number;
  readonly goal: number;
  private readonly map: GridMap;
  private readonly moves: Moves;
  private readonly around: Moves;
  private readonly open: number[] = [];
  private readonly key1: Float64Array;
  private readonly key2: Float64Array;
  private readonly waiting: Uint8Array;
  private last: number;
  private km = 0;

  constructor(map: GridMap, start: number, goal: number) {
    this.map = map;
    this.moves = new Moves(map);
    this.around = new Moves(map);
    this.start = this.last = start;
    this.goal = goal;
    this.g = new Float64Array(map.size).fill(Infinity);
    this.rhs = new Float64Array(map.size).fill(Infinity);
    this.key1 = new Float64Array(map.size);
    this.key2 = new Float64Array(map.size);
    this.waiting = new Uint8Array(map.size);
    this.rhs[goal] = 0;
    this.enter(goal);
  }

  /** The robot is here now and these cells of the map have changed. */
  changed(robot: number, cells: readonly number[]): void {
    const { map } = this;
    this.start = robot;
    this.km += this.moves.straight(this.last, robot);
    this.last = robot;
    // Moves past a wall corner depend on it too, so its neighbours are all checked again.
    for (const cell of cells) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const col = (cell % map.cols) + dc, row = Math.floor(cell / map.cols) + dr;
      if (col >= 0 && row >= 0 && col < map.cols && row < map.rows) this.update(row * map.cols + col);
    }
  }

  /** Looks at one cell and returns it, or -1 when the way from the robot to the goal is known. */
  step(): number {
    const { open, g, rhs, key1, key2, start } = this;
    let top = -1;
    for (let k = 0; k < open.length; k++) if (top < 0 || this.before(open[k], open[top])) top = k;
    if (top < 0) return -1;
    const cell = open[top], near = Math.min(g[start], rhs[start]), late = key1[cell] - near - this.km;
    const nearer = late < -EPS || (Math.abs(late) <= EPS && key2[cell] < near - EPS);
    if (g[start] === rhs[start] && !nearer) return -1;
    const key = key1[cell];
    this.looked++;
    this.leave(cell);
    const least = Math.min(g[cell], rhs[cell]), now = least + this.moves.straight(this.start, cell) + this.km;
    if (key < now - EPS) this.enter(cell); // its key was from before the robot moved
    else if (g[cell] > rhs[cell]) {
      g[cell] = rhs[cell];
      this.updateAround(cell);
    } else {
      g[cell] = Infinity;
      this.update(cell);
      this.updateAround(cell);
    }
    return cell;
  }

  /** The cells from the robot to the goal, always downhill; empty when there is no way. */
  path(): number[] {
    const { g, moves, goal } = this, cells = [this.start];
    for (let cell = this.start; cell !== goal && cells.length <= this.map.size;) {
      moves.from(cell);
      let best = -1, least = Infinity;
      for (let k = 0; k < moves.count; k++) {
        const total = moves.lengths[k] + g[moves.cells[k]];
        if (total < least - EPS) [best, least] = [moves.cells[k], total];
      }
      if (best < 0) return [];
      cells.push(cell = best);
    }
    return cells;
  }

  private updateAround(cell: number): void {
    const { around } = this;
    around.from(cell);
    for (let k = 0; k < around.count; k++) this.update(around.cells[k]);
  }

  private update(cell: number): void {
    const { g, rhs, moves, goal } = this;
    if (cell !== goal) {
      let least = Infinity;
      if (this.map.data[cell] !== WALL) {
        moves.from(cell);
        for (let k = 0; k < moves.count; k++) least = Math.min(least, moves.lengths[k] + g[moves.cells[k]]);
      }
      rhs[cell] = least;
    }
    if (this.waiting[cell]) this.leave(cell);
    if (g[cell] !== rhs[cell]) this.enter(cell);
  }

  private enter(cell: number): void {
    const least = Math.min(this.g[cell], this.rhs[cell]);
    this.key1[cell] = least + this.moves.straight(this.start, cell) + this.km;
    this.key2[cell] = least;
    this.waiting[cell] = 1;
    this.open.push(cell);
  }

  private leave(cell: number): void {
    const { open } = this;
    open[open.indexOf(cell)] = open[open.length - 1];
    open.pop();
    this.waiting[cell] = 0;
  }

  private before(a: number, b: number): boolean {
    const d = this.key1[a] - this.key1[b];
    return d < -EPS || (d <= EPS && this.key2[a] < this.key2[b]);
  }
}
const EPS = 1e-9;
