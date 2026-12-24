import type { Plot } from '../core/hud.ts';
import { QUANTITY, css } from '../viz/palette.ts';
import type { Quantity } from '../viz/palette.ts';
import { h } from './dom.ts';
import { Text, digitsOf, fixed } from './hud-parts.ts';

const PAD_TOP = 7, PAD_BOTTOM = 7, AXIS = 30;
const VALUES_MS = 120; // numbers that change every frame cannot be read
const PLAIN_MARK = 'rgb(39 48 79 / 0.55)';
const MARK_COLORS = Object.fromEntries(Object.entries(QUANTITY).map(([name, color]) => [name, css(color)])) as Record<Quantity, string>;

/** Draws a live plot of the last few seconds. */
export class PlotView {
  readonly el: HTMLElement;
  private readonly canvas = h('canvas', { 'aria-hidden': 'true' });
  private readonly g = this.canvas.getContext('2d')!;
  private readonly values: Text[];
  private plot: Plot;
  private readonly digits: number;
  private readonly colors: string[];
  private readonly ticks: { at: number; text: string }[];
  private width = 0;
  private height = 0;
  private ratio = 1;
  private drawn = -1;
  private valuesAt = 0;

  constructor(plot: Plot) {
    this.plot = plot;
    const { label, unit, lines, min, max, goal, numbers = true } = plot.spec;
    this.digits = digitsOf(min, max);
    this.colors = lines.map((l) => css(QUANTITY[l.color]));
    this.values = numbers ? lines.map(() => new Text()) : [];
    const tickAt = min < 0 && max > 0 ? [max, 0, min] : [max, min];
    this.ticks = tickAt.map((at) => ({ at, text: numbers ? String(+at.toFixed(2)) : '' }));
    this.el = h('figure', { class: 'plot' },
      h('figcaption', {}, h('span', { class: 'plot-name' }, label, unit && h('small', {}, unit)),
        h('span', { class: 'plot-legend' }, ...lines.map((l, i) => h('span', { class: 'plot-line', style: `--c: var(--${l.color})` }, lines.length > 1 && l.label, numbers && h('b', {}, this.values[i].node)))),
        goal && h('span', { class: 'sr-only' }, `Goal: ${goal[0]} to ${goal[1]}`)),
      this.canvas);
  }

  /** The same plot after a restart. */
  use(plot: Plot): void {
    this.plot = plot;
    this.drawn = -1;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.ratio = Math.min(3, devicePixelRatio);
    this.canvas.width = Math.round(width * this.ratio);
    this.canvas.height = Math.round(height * this.ratio);
    this.drawn = -1;
  }
  get box(): HTMLCanvasElement {
    return this.canvas;
  }

  draw(now: number): void {
    const { plot, width, height, g } = this;
    if (plot.total === this.drawn || width < 10) return;
    this.drawn = plot.total;
    const { data, capacity, count, head, spec, marks, markColors } = plot;
    const x0 = spec.numbers === false ? 4 : AXIS, w = width - x0 - 4, tall = height - PAD_TOP - PAD_BOTTOM, span = spec.max - spec.min;
    const y = (v: number) => PAD_TOP + (1 - (v - spec.min) / span) * tall;

    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    g.lineWidth = 1;
    g.strokeStyle = '#d5dbe8';
    g.fillStyle = '#566080';
    g.font = "500 11px 'Atkinson Hyperlegible Next Variable', system-ui, sans-serif";
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (const tick of this.ticks) {
      const at = Math.round(y(tick.at)) + 0.5;
      g.beginPath();
      g.moveTo(x0, at);
      g.lineTo(x0 + w, at);
      g.stroke();
      const crowded = tick.at === 0 && this.ticks.length === 3 && Math.min(at - y(spec.max), y(spec.min) - at) < 12;
      if (!crowded) g.fillText(tick.text, x0 - 5, at, AXIS - 6);
    }
    if (spec.goal) {
      const top = y(Math.min(spec.max, spec.goal[1])), size = Math.max(3, y(Math.max(spec.min, spec.goal[0])) - top);
      g.fillStyle = 'rgb(31 174 99 / 0.2)';
      g.fillRect(x0, top, w, size);
      g.fillStyle = 'rgb(31 174 99 / 0.75)';
      g.fillRect(x0, top, w, 1.5);
      g.fillRect(x0, top + size - 1.5, w, 1.5);
    }

    g.save();
    g.beginPath();
    g.rect(x0, 0, w, height);
    g.clip();
    const dx = w / (capacity - 1), start = x0 + w - (count - 1) * dx;
    for (let i = 0; i < marks.length; i++) {
      const ago = plot.total - marks[i];
      if (marks[i] < 0 || ago >= count) continue;
      const at = x0 + w - ago * dx, color = markColors[i];
      g.strokeStyle = color ? MARK_COLORS[color] : PLAIN_MARK;
      g.lineWidth = color ? 2 : 1.5;
      g.setLineDash(color ? SOLID : DASH);
      g.beginPath();
      g.moveTo(at, PAD_TOP);
      g.lineTo(at, height - PAD_BOTTOM);
      g.stroke();
    }
    g.setLineDash(SOLID);
    g.lineWidth = 2.4;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const first = (head - count + capacity) % capacity, lo = spec.min - span * 0.04, hi = spec.max + span * 0.04;
    for (let k = data.length - 1; k >= 0 && count > 0; k--) {
      const line = data[k];
      g.strokeStyle = this.colors[k];
      g.beginPath();
      for (let i = 0; i < count; i++) g.lineTo(start + i * dx, y(Math.min(hi, Math.max(lo, line[(first + i) % capacity]))));
      g.stroke();
      const v = line[(head - 1 + capacity) % capacity];
      g.fillStyle = this.colors[k];
      g.beginPath();
      g.arc(x0 + w - 2, y(Math.min(hi, Math.max(lo, v))), 3.5, 0, 7);
      g.fill();
    }
    g.restore();

    if (now - this.valuesAt < VALUES_MS || count === 0) return;
    this.valuesAt = now;
    for (let k = 0; k < this.values.length; k++) this.values[k].set(fixed(data[k][(head - 1 + capacity) % capacity], this.digits));
  }
}
const DASH = [3, 3], SOLID: number[] = [];
