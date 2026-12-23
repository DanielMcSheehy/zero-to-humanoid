import type { Box, Spot } from './l7b-plan-map.ts';
import { compose, seenFrom, turned } from './l7b-localize-rover.ts';
import type { Base, Pose } from './l7b-localize-rover.ts';

const FINE = 0.025, HEADINGS = 72; // the table of expected ranges: metres and steps per turn
const BLUR = 0.03, OUTLIER = 0.05, TRUST = 0.5; // metres, share of odd beams, weight of one beam
const BIN = 0.1; // metres, for counting how spread out the cloud is
const FEWEST = 500, COMPASS = 0.04; // guesses, radians
const WIDE = 0.05, SAFE = 2.33; // KLD sampling: allowed error, and its 99 % quantile

/** What the lidar should measure at every place of a known map. */
export class RangeTable {
  readonly cols: number;
  readonly rows: number;
  readonly halfX: number;
  readonly halfY: number;
  readonly boxes: readonly Box[];
  readonly reach: number;
  private readonly far: Float32Array;

  constructor(boxes: readonly Box[], halfX: number, halfY: number, reach: number) {
    this.boxes = boxes;
    this.halfX = halfX;
    this.halfY = halfY;
    this.reach = reach;
    this.cols = Math.round((2 * halfX) / FINE);
    this.rows = Math.round((2 * halfY) / FINE);
    this.far = new Float32Array(this.cols * this.rows * HEADINGS);
    const near: Box[] = [];
    for (let cell = 0; cell < this.cols * this.rows; cell++) {
      const x = ((cell % this.cols) + 0.5) * FINE - halfX, y = (Math.floor(cell / this.cols) + 0.5) * FINE - halfY;
      near.length = 0;
      for (const b of boxes) if (Math.abs(b.x - x) < b.hx + reach && Math.abs(b.y - y) < b.hy + reach) near.push(b);
      for (let k = 0; k < HEADINGS; k++) {
        const angle = (k * 2 * Math.PI) / HEADINGS;
        this.far[cell * HEADINGS + k] = cast(near, x, y, Math.cos(angle), Math.sin(angle), reach);
      }
    }
  }

  at(x: number, y: number, angle: number): number {
    const col = Math.floor((x + this.halfX) / FINE), row = Math.floor((y + this.halfY) / FINE);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return 0;
    const k = Math.round((angle / (2 * Math.PI)) * HEADINGS) % HEADINGS;
    return this.far[(row * this.cols + col) * HEADINGS + (k < 0 ? k + HEADINGS : k)];
  }
}

function cast(boxes: readonly Box[], x: number, y: number, dx: number, dy: number, reach: number): number {
  let near = reach;
  for (const b of boxes) {
    const x1 = (b.x - b.hx - x) / dx, x2 = (b.x + b.hx - x) / dx, y1 = (b.y - b.hy - y) / dy, y2 = (b.y + b.hy - y) / dy;
    const from = Math.max(Math.min(x1, x2), Math.min(y1, y2)), to = Math.min(Math.max(x1, x2), Math.max(y1, y2));
    if (to >= Math.max(0, from)) near = Math.min(near, Math.max(0, from));
  }
  return near;
}

interface Rng { next(): number; range(min: number, max: number): number; gauss(mean?: number, sigma?: number): number }
/** All guesses in one place of the map: their mean, and their share of the whole cloud. */
export interface Group extends Pose { share: number }

/**
 * Adaptive Monte Carlo localization: a cloud of possible poses that shrinks when the robot gets sure (KLD sampling).
 * A compass gives the heading.
 */
export class Cloud {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly yaw: Float64Array;
  count: number;
  /** One for every place that `placeOf` knows. */
  readonly groups: readonly Group[];
  private readonly next: readonly Float64Array[];
  private readonly weight: Float64Array;
  private readonly bins = new Set<number>();
  private readonly max: number;
  private readonly table: RangeTable;
  private readonly rng: Rng;
  private readonly placeOf: (x: number, y: number) => number;
  private readonly step: Pose = { x: 0, y: 0, yaw: 0 };
  private readonly tmp: Pose = { x: 0, y: 0, yaw: 0 };

  constructor(max: number, table: RangeTable, rng: Rng, places: number, placeOf: (x: number, y: number) => number) {
    this.max = this.count = max;
    this.table = table;
    this.rng = rng;
    this.placeOf = placeOf;
    this.groups = Array.from({ length: places }, () => ({ x: 0, y: 0, yaw: 0, share: 0 }));
    [this.x, this.y, this.yaw, this.weight] = Array.from({ length: 4 }, () => new Float64Array(max));
    this.next = Array.from({ length: 3 }, () => new Float64Array(max));
  }

  /** The same random places in every square of `size` metres, so bad luck cannot leave one of two look-alikes without guesses. */
  scatter(yaw: number, squares: readonly Readonly<Spot>[], size: number): void {
    const { rng, max } = this, each = Math.floor(max / squares.length);
    this.count = each * squares.length;
    for (let i = 0; i < each; i++) {
      const dx = rng.range(-size / 2, size / 2), dy = rng.range(-size / 2, size / 2), turn = yaw + rng.gauss(0, COMPASS);
      for (let k = 0; k < squares.length; k++) {
        const j = i * squares.length + k;
        this.x[j] = squares[k].x + dx;
        this.y[j] = squares[k].y + dy;
        this.yaw[j] = turn;
      }
    }
    this.sort();
  }

  /** The wheels say the robot went from pose `a` to pose `b`: every guess does the same. */
  move(a: Readonly<Pose>, b: Readonly<Pose>): void {
    const { rng, x, y, yaw, tmp } = this, step = seenFrom(a, b, this.step), slip = 0.04 * Math.hypot(step.x, step.y);
    for (let i = 0; i < this.count; i++) {
      tmp.x = x[i];
      tmp.y = y[i];
      tmp.yaw = yaw[i];
      compose(tmp, step, tmp);
      x[i] = tmp.x + rng.gauss(0, slip);
      y[i] = tmp.y + rng.gauss(0, slip);
      yaw[i] = tmp.yaw;
    }
    this.sort();
  }

  /** Guesses that expect this scan are copied, the others die out. */
  weigh({ ranges, angles }: Pick<Base, 'ranges' | 'angles'>): void {
    const { rng, table, weight, x, y, yaw } = this, { reach } = table;
    let total = 0;
    for (let i = 0; i < this.count; i++) {
      let log = 0;
      for (let k = 0; k < ranges.length; k++) {
        const off = (Math.min(reach, ranges[k]) - table.at(x[i], y[i], yaw[i] + angles[k])) / BLUR;
        log += Math.log(Math.exp(-0.5 * off * off) + OUTLIER);
      }
      total += weight[i] = Math.exp(TRUST * log);
    }
    this.bins.clear();
    for (let i = 0; i < this.count; i++) if (weight[i] * this.count > 0.1 * total) this.bins.add((Math.floor(x[i] / BIN) + 50) * 100 + Math.floor(y[i] / BIN) + 50);
    // Draw the next cloud with even strides; how many depends on how many places are still possible.
    const k = Math.max(2, this.bins.size) - 1, a = 2 / (9 * k);
    const want = Math.round(Math.min(this.max, Math.max(FEWEST, (k / (2 * WIDE)) * (1 - a + Math.sqrt(a) * SAFE) ** 3)));
    const [nx, ny, nyaw] = this.next, stride = total / want;
    let sum = weight[0], from = 0, mark = rng.next() * stride;
    for (let i = 0; i < want; i++, mark += stride) {
      while (sum < mark && from < this.count - 1) sum += weight[++from];
      nx[i] = x[from] + rng.gauss(0, 0.004);
      ny[i] = y[from] + rng.gauss(0, 0.004);
      nyaw[i] = yaw[from] + rng.gauss(0, 0.01);
    }
    this.count = want;
    x.set(nx);
    y.set(ny);
    yaw.set(nyaw);
    this.sort();
  }

  private sort(): void {
    const { groups, x, y, yaw, count } = this;
    for (const g of groups) g.x = g.y = g.yaw = g.share = 0;
    for (let i = 0; i < count; i++) {
      const g = groups[this.placeOf(x[i], y[i])];
      g.x += x[i];
      g.y += y[i];
      g.yaw += turned(yaw[i] - yaw[0]);
      g.share++;
    }
    for (const g of groups) {
      if (g.share === 0) continue;
      g.x /= g.share;
      g.y /= g.share;
      g.yaw = turned(yaw[0] + g.yaw / g.share);
      g.share /= count;
    }
  }
}
