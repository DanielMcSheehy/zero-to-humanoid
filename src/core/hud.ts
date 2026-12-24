import type { Quantity } from '../viz/palette.ts';

export interface PlotSpec {
  label: string;
  unit?: string;
  min: number;
  max: number;
  /** Width of the visible window in simulated seconds. */
  seconds?: number;
  /** Up to four lines, in the order you pass them to `push`. */
  lines: readonly { label: string; color: Quantity }[];
  /** Green band to aim for. */
  goal?: readonly [number, number];
  /** `false` leaves out all numbers: for curves drawn above each other, where only the shape and the moment count. */
  numbers?: boolean;
}
export interface GaugeSpec {
  label: string;
  unit?: string;
  min: number;
  max: number;
  color: Quantity;
  digits?: number;
  goal?: readonly [number, number];
}

const RATE = 60;

/** A live plot. Call `push` once per physics step; it keeps 60 samples per simulated second. */
export class Plot {
  readonly spec: PlotSpec;
  readonly capacity: number;
  readonly data: Float32Array[];
  /** Index of the next sample, and how many are filled. */
  head = 0;
  count = 0;
  /** Vertical marks, such as "pushed here", as sample numbers, and their colours. */
  readonly marks = new Float64Array(64).fill(-1);
  readonly markColors = new Array<Quantity | undefined>(64).fill(undefined);
  total = 0;
  private markHead = 0;
  private wait = 0;
  private readonly every: number;

  constructor(spec: PlotSpec, dt: number) {
    this.spec = spec;
    this.capacity = Math.round((spec.seconds ?? 6) * RATE);
    this.data = spec.lines.map(() => new Float32Array(this.capacity));
    this.every = 1 / RATE / dt;
  }
  push(a: number, b = 0, c = 0, d = 0): void {
    if (--this.wait > 0) return;
    this.wait += this.every;
    const { data, head } = this;
    data[0][head] = a;
    if (data.length > 1) data[1][head] = b;
    if (data.length > 2) data[2][head] = c;
    if (data.length > 3) data[3][head] = d;
    this.head = (head + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);
    this.total++;
  }
  /** Draws a vertical line at the current moment. Give it a colour to tell kinds apart, such as 'goal' and 'danger'. */
  mark(color?: Quantity): void {
    this.marks[this.markHead] = this.total;
    this.markColors[this.markHead] = color;
    this.markHead = (this.markHead + 1) % this.marks.length;
  }
}

export class Gauge {
  readonly spec: GaugeSpec;
  value: number;
  constructor(spec: GaugeSpec) {
    this.spec = spec;
    this.value = spec.min;
  }
  set(value: number): void {
    this.value = value;
  }
}

/** The numbers beside the scene. The page draws what is in here; tests ignore it. */
export class Hud {
  readonly plots: Plot[] = [];
  readonly gauges: Gauge[] = [];
  private readonly dt: number;
  constructor(dt: number) {
    this.dt = dt;
  }
  plot(spec: PlotSpec): Plot {
    const plot = new Plot(spec, this.dt);
    this.plots.push(plot);
    return plot;
  }
  gauge(spec: GaugeSpec): Gauge {
    const gauge = new Gauge(spec);
    this.gauges.push(gauge);
    return gauge;
  }
}
