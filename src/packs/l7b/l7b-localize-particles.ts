import { inside } from './l7b-plan-map.ts';
import type { Box } from './l7b-plan-map.ts';
import { compose, seenFrom, turned } from './l7b-localize-rover.ts';
import type { Base, Pose } from './l7b-localize-rover.ts';

const FINE = 0.025, HEADINGS = 72; // the table of expected ranges: metres and steps per turn
const BLUR = 0.045, OUTLIER = 0.08, TRUST = 0.14; // metres, share of odd beams, weight of one beam
const BIN = 0.1, TURN_BIN = Math.PI / 12; // for counting how spread out the cloud is
const FEWEST = 1000, EARLY = 8; // guesses, and updates after a scatter that judge more mildly, while guesses are still rare
const WRONG_WAY = 0.3; // metres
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
    for (let i = 0; i < this.far.length; i++) {
      const angle = ((i % HEADINGS) * 2 * Math.PI) / HEADINGS, cell = Math.floor(i / HEADINGS);
      const x = ((cell % this.cols) + 0.5) * FINE - halfX, y = (Math.floor(cell / this.cols) + 0.5) * FINE - halfY;
      this.far[i] = cast(boxes, x, y, Math.cos(angle), Math.sin(angle), reach);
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

/** Adaptive Monte Carlo localization: a cloud of possible poses that shrinks when the robot gets sure (KLD sampling). */
export class Cloud {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly yaw: Float64Array;
  count: number;
  /** Middle of the biggest group. */
  readonly best: Pose = { x: 0, y: 0, yaw: 0 };
  /** Mean distance in metres of all guesses from `best`. Facing the other way counts as far off. */
  spread = 1;
  private age = 0;
  private readonly next: readonly Float64Array[];
  private readonly weight: Float64Array;
  private readonly bins = new Map<number, number>();
  private readonly max: number;
  private readonly table: RangeTable;
  private readonly rng: Rng;
  private readonly move: Pose = { x: 0, y: 0, yaw: 0 };
  private readonly tmp: Pose = { x: 0, y: 0, yaw: 0 };

  constructor(max: number, table: RangeTable, rng: Rng) {
    this.max = this.count = max;
    this.table = table;
    this.rng = rng;
    [this.x, this.y, this.yaw, this.weight] = Array.from({ length: 4 }, () => new Float64Array(max));
    this.next = Array.from({ length: 3 }, () => new Float64Array(max));
    this.scatter();
  }

  /**
   * Anywhere on the free floor, facing anywhere. Guesses come in pairs, half a turn apart around the middle of the map:
   * so bad luck cannot leave one of two places that look alike without guesses.
   */
  scatter(): void {
    const { rng, table: { halfX, halfY, boxes } } = this;
    this.count = this.max;
    this.age = 0;
    for (let i = 0; i < this.max; i++) {
      do {
        this.x[i] = rng.range(-halfX, halfX);
        this.y[i] = rng.range(-halfY, halfY);
      } while (boxes.some((b) => inside(b, this.x[i], this.y[i], 0.05)));
      this.yaw[i] = rng.range(-Math.PI, Math.PI);
      if (i + 1 >= this.max || boxes.some((b) => inside(b, -this.x[i], -this.y[i], 0.05))) continue;
      this.x[i + 1] = -this.x[i];
      this.y[i + 1] = -this.y[i];
      this.yaw[i + 1] = this.yaw[i] + Math.PI;
      i++;
    }
    this.judge();
  }

  /** The wheels say the robot went from pose `a` to pose `b`; then it made this scan. */
  update(a: Readonly<Pose>, b: Readonly<Pose>, { ranges, angles }: Pick<Base, 'ranges' | 'angles'>): void {
    const { rng, table, weight, x, y, yaw, tmp } = this, { reach } = table, move = seenFrom(a, b, this.move);
    const far = Math.hypot(move.x, move.y), slip = 0.004 + 0.12 * far, twist = 0.02 + 0.12 * Math.abs(move.yaw) + 0.4 * far;
    const trust = TRUST * Math.min(1, ++this.age / EARLY);
    let total = 0;
    for (let i = 0; i < this.count; i++) {
      tmp.x = x[i];
      tmp.y = y[i];
      tmp.yaw = yaw[i];
      compose(tmp, move, tmp);
      x[i] = tmp.x + rng.gauss(0, slip);
      y[i] = tmp.y + rng.gauss(0, slip);
      yaw[i] = tmp.yaw + rng.gauss(0, twist);
      let log = 0;
      for (let k = 0; k < ranges.length; k++) {
        const off = (Math.min(reach, ranges[k]) - table.at(x[i], y[i], yaw[i] + angles[k])) / BLUR;
        log += Math.log(Math.exp(-0.5 * off * off) + OUTLIER);
      }
      total += weight[i] = Math.exp(trust * log);
    }
    // Draw the next cloud with even strides; how many depends on how many places are still possible.
    const [nx, ny, nyaw] = this.next, want = this.wanted(), stride = total / want;
    let sum = weight[0], from = 0, mark = rng.next() * stride;
    for (let i = 0; i < want; i++, mark += stride) {
      while (sum < mark && from < this.count - 1) sum += weight[++from];
      nx[i] = x[from];
      ny[i] = y[from];
      nyaw[i] = yaw[from];
    }
    this.count = want;
    x.set(nx);
    y.set(ny);
    yaw.set(nyaw);
    this.judge();
  }

  private bin(i: number): number {
    return (Math.floor(this.x[i] / BIN) + 50) * 10000 + (Math.floor(this.y[i] / BIN) + 50) * 100 + Math.floor((turned(this.yaw[i]) + Math.PI) / TURN_BIN);
  }

  private wanted(): number {
    const k = Math.max(2, this.bins.size) - 1, a = 2 / (9 * k);
    return Math.round(Math.min(this.max, Math.max(FEWEST, (k / (2 * WIDE)) * (1 - a + Math.sqrt(a) * SAFE) ** 3)));
  }

  private judge(): void {
    const { bins, best, x, y, yaw, count } = this;
    bins.clear();
    let top = 0, most = 0;
    for (let i = 0; i < count; i++) {
      const bin = this.bin(i), n = (bins.get(bin) ?? 0) + 1;
      bins.set(bin, n);
      if (n > most) [top, most] = [i, n];
    }
    const cx = x[top], cy = y[top], cyaw = yaw[top];
    let n = 0, sx = 0, sy = 0, c = 0, s = 0;
    for (let i = 0; i < count; i++) {
      if (Math.hypot(x[i] - cx, y[i] - cy) > 0.15 || Math.cos(yaw[i] - cyaw) < 0.6) continue;
      n++;
      sx += x[i];
      sy += y[i];
      c += Math.cos(yaw[i]);
      s += Math.sin(yaw[i]);
    }
    best.x = sx / n;
    best.y = sy / n;
    best.yaw = Math.atan2(s, c);
    let sum = 0;
    for (let i = 0; i < count; i++) {
      sum += Math.hypot(x[i] - best.x, y[i] - best.y) + (Math.cos(yaw[i] - best.yaw) < 0 ? WRONG_WAY : 0);
    }
    this.spread = sum / count;
  }
}
