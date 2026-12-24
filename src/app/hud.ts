import { Vector3 } from 'three';
import type { Gauge, Hud } from '../core/hud.ts';
import type { Label } from '../viz/viz.ts';
import { h } from './dom.ts';
import { Text, colorOf, digitsOf, fixed } from './hud-parts.ts';
import { PlotView } from './hud-plot.ts';
import type { Stage } from './stage.ts';

const LABEL_H = 27;

class Chip {
  readonly el = h('div', { class: 'label' });
  private readonly text = new Text();
  private shownText = '';
  private color = '';
  private hidden = false;
  private x = NaN;
  private y = NaN;
  /** Rough size, so that chips can make room for each other without asking the page to measure. */
  width = 0;
  lift = 0;

  constructor() {
    this.el.append(this.text.node);
  }
  write({ text, color }: Label): void {
    if (text !== this.shownText) {
      this.shownText = text;
      this.text.set(text);
      this.width = text.length * 8 + 22;
    }
    if (color !== this.color) {
      this.color = color;
      this.el.style.setProperty('--c', colorOf(color));
    }
  }
  move(x: number, y: number): void {
    const px = Math.round(x * 2) / 2, py = Math.round(y * 2) / 2;
    if (px === this.x && py === this.y) return;
    this.x = px;
    this.y = py;
    this.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`;
  }
  hide(on: boolean): void {
    if (on === this.hidden) return;
    this.hidden = on;
    this.el.hidden = on;
    this.lift = 0;
  }
  fade(k: number): void {
    const o = k < 1 ? k.toFixed(2) : '';
    if (this.el.style.opacity !== o) this.el.style.opacity = o;
  }
}

/** Floating texts in the scene, drawn as crisp HTML. */
export class Labels {
  readonly el = h('div', { class: 'labels', 'aria-hidden': 'true' });
  private readonly chips: Chip[] = [];
  private readonly spots: { x: number; y: number; width: number }[] = [];
  private readonly at = new Vector3();

  sync(labels: readonly Label[], stage: Stage): void {
    while (this.chips.length < labels.length) {
      const chip = new Chip();
      this.chips.push(chip);
      this.spots.push({ x: 0, y: 0, width: 0 });
      this.el.append(chip.el);
    }
    let placed = 0;
    for (let i = 0; i < this.chips.length; i++) {
      const chip = this.chips[i], label = labels[i];
      if (!label || !label.visible || !label.text) {
        chip.hide(true);
        continue;
      }
      const p = stage.project(label.pos, this.at);
      if (p.z > 1 || p.x < -60 || p.x > stage.width + 60 || p.y < -40 || p.y > stage.height + 40) {
        chip.hide(true);
        continue;
      }
      chip.write(label);
      chip.hide(false);
      chip.fade(label.life / 0.4);
      const margin = chip.width / 2 + 6;
      const x = Math.min(Math.max(p.x, margin), stage.width - margin);
      chip.lift += (this.room(placed, x, p.y, chip.width) - chip.lift) * 0.25;
      const y = p.y + chip.lift;
      const spot = this.spots[placed++];
      spot.x = x;
      spot.y = y;
      spot.width = chip.width;
      chip.move(x, y);
    }
  }

  /** How far to move up so that the first `n` chips stay readable. */
  private room(n: number, x: number, y: number, width: number): number {
    let up = 0;
    for (let turn = 0; turn < 3; turn++) {
      let hit = false;
      for (let i = 0; i < n; i++) {
        const s = this.spots[i];
        if (Math.abs(s.x - x) > (s.width + width) / 2 || Math.abs(s.y - (y + up)) >= LABEL_H) continue;
        up = s.y - LABEL_H - y;
        hit = true;
      }
      if (!hit) break;
    }
    return up;
  }
}

class GaugeView {
  readonly el: HTMLElement;
  private readonly fill = h('i', { class: 'gauge-fill' });
  private readonly value = new Text();
  private gauge: Gauge;
  private readonly digits: number;
  private readonly zero: number;
  private k = NaN;
  private good = false;

  constructor(gauge: Gauge) {
    this.gauge = gauge;
    const { label, unit, min, max, color, digits, goal } = gauge.spec, share = (v: number) => Math.min(1, Math.max(0, (v - min) / (max - min)));
    this.digits = digits ?? digitsOf(min, max);
    this.zero = share(0);
    this.el = h('div', { class: 'gauge', style: `--c: ${colorOf(color)}` },
      h('span', { class: 'gauge-name' }, label), h('span', { class: 'gauge-value' }, h('b', { style: `display: inline-block; min-width: ${Math.max(fixed(min, this.digits).length, fixed(max, this.digits).length) - 1}ch` }, this.value.node), unit && ` ${unit}`),
      h('div', { class: 'gauge-bar' }, this.fill, goal && h('i', { class: 'gauge-goal', style: `left: ${share(goal[0]) * 100}%; width: ${(share(goal[1]) - share(goal[0])) * 100}%` })),
      goal && h('span', { class: 'sr-only' }, `Goal: ${goal[0]} to ${goal[1]}`));
  }
  use(gauge: Gauge): void {
    this.gauge = gauge;
  }
  draw(): void {
    const { value, spec: { min, max, goal } } = this.gauge;
    const known = Number.isFinite(value);
    this.value.set(known ? fixed(value, this.digits) : '–');
    const k = !known ? this.zero : Math.round(Math.min(1, Math.max(0, (value - min) / (max - min))) * 500) / 500;
    if (k !== this.k) {
      this.k = k;
      this.fill.style.transform = `translateX(${(Math.min(k, this.zero) * 100).toFixed(1)}%) scaleX(${Math.max(0.004, Math.abs(k - this.zero)).toFixed(3)})`;
    }
    const good = goal !== undefined && value >= goal[0] && value <= goal[1];
    if (good !== this.good) this.el.classList.toggle('good', (this.good = good));
  }
}

/** The plots and gauges beside the scene. */
export class Readouts {
  readonly el = h('aside', { class: 'readouts', 'aria-label': 'Readings', hidden: true });
  private plots: PlotView[] = [];
  private gauges: GaugeView[] = [];
  private shape = '';
  private readonly resizer = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) this.plots.find((p) => p.box === target)?.resize(contentRect.width, contentRect.height);
  });

  /** Shows a fresh Hud. The page elements stay when only the numbers are new. */
  use(hud: Hud): void {
    const shape = JSON.stringify([hud.plots.map((p) => p.spec), hud.gauges.map((g) => g.spec)]);
    if (shape === this.shape) {
      this.plots.forEach((view, i) => view.use(hud.plots[i]));
      this.gauges.forEach((view, i) => view.use(hud.gauges[i]));
      return;
    }
    this.shape = shape;
    this.resizer.disconnect();
    this.plots = hud.plots.map((p) => new PlotView(p));
    this.gauges = hud.gauges.map((g) => new GaugeView(g));
    this.el.replaceChildren(...this.gauges.map((g) => g.el), ...this.plots.map((p) => p.el));
    this.el.hidden = this.plots.length + this.gauges.length === 0;
    for (const p of this.plots) this.resizer.observe(p.box);
  }
  draw(now: number): void {
    for (const g of this.gauges) g.draw();
    for (const p of this.plots) p.draw(now);
  }
  dispose(): void {
    this.resizer.disconnect();
  }
}
