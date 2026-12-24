/*
 * The drawing kit for lessons: a small toy world in 2D. Everything is drawn anew for each moment, so a
 * picture is a pure function of time and of what the player drags.
 *
 * The picture is 12 wide and 10 high on every screen: x from -6 to 6, y from -5 to 5, y up. Angles are
 * radians, counter-clockwise. Wider or taller screens show a little more of the background.
 */
import { LEVEL_COLOR, MATERIALS, QUANTITY, css } from '../viz/palette.ts';
import type { MaterialName, Quantity } from '../viz/palette.ts';
import { TAU, clamp } from './time.ts';

export const WIDTH = 12, HEIGHT = 10;
export type P = readonly [x: number, y: number];
/** A material of the game, a quantity, or a colour such as '#8ff3ff'. */
export type Paint = MaterialName | Quantity | 'ink' | 'white' | (string & {}) | number;
export type Side = 'up' | 'down' | 'left' | 'right';

export interface Solid {
  fill?: Paint;
  /** Radians, around its own middle. */
  turn?: number;
  /** Corner radius. */
  round?: number;
  /** Thickness of the toy. 0 is a flat print. Default 0.1. */
  thick?: number;
}
export interface Stroke { width?: number; dash?: boolean; alpha?: number }

/** The part of a 2D canvas that lessons use. The proof passes its own, which measures instead of drawing. */
export type Ink = Pick<CanvasRenderingContext2D,
  'beginPath' | 'closePath' | 'moveTo' | 'lineTo' | 'arc' | 'arcTo' | 'fill' | 'stroke' | 'fillRect' | 'clip' | 'save' | 'restore' | 'setLineDash' | 'fillText' | 'strokeText' | 'measureText' | 'createLinearGradient' | 'createRadialGradient'
  | 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'lineCap' | 'lineJoin' | 'globalAlpha' | 'font' | 'textAlign' | 'textBaseline'>;

export interface Chip { text: string; color: Quantity; x: number; y: number; w: number; h: number; side: Side; alpha: number }

const INK = '#1f2743';
const EDGE = 3; // pixels between a label and the edge of the picture
const FONT = "'Fredoka Variable', system-ui, sans-serif", BODY = "'Atkinson Hyperlegible Next Variable', system-ui, sans-serif";
const AWAY: Record<Side, P> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const SIDES: Record<Side, readonly Side[]> = { up: ['up', 'down', 'right', 'left'], down: ['down', 'up', 'right', 'left'], left: ['left', 'up', 'down', 'right'], right: ['right', 'up', 'down', 'left'] };

const SPIN_MOST = 5; // radians: more would run through the shaft

export function paint(name: Paint): string {
  if (typeof name === 'number') return css(name);
  if (name in MATERIALS) return css(MATERIALS[name as MaterialName].color);
  if (name in QUANTITY) return css(QUANTITY[name as Quantity]);
  return name === 'ink' ? INK : name === 'white' ? '#ffffff' : name;
}

const shades = new Map<string, string>();
/** Mixes a colour with white (k above 0) or with ink (k below 0). */
export function shade(color: string, k: number): string {
  const key = `${color}${k}`;
  let mixed = shades.get(key);
  if (!mixed) {
    const a = parseInt(color.slice(1), 16), b = k > 0 ? 0xffffff : 0x1b2240, share = Math.abs(k);
    const part = (s: number) => Math.round(((a >> s) & 255) * (1 - share) + ((b >> s) & 255) * share);
    mixed = css((part(16) << 16) | (part(8) << 8) | part(0));
    if (shades.size > 500) shades.clear();
    shades.set(key, mixed);
  }
  return mixed;
}

export class Pen {
  ctx!: Ink;
  /** Size of the canvas and of one unit, in CSS pixels. */
  width = 0;
  height = 0;
  unit = 1;
  /** Colour of the level, for mats and floors. */
  level = LEVEL_COLOR[0] as number;
  readonly chips: Chip[] = [];
  /** Colours of the quantities that this picture shows. The proof compares them with the formula. */
  readonly used = new Set<Paint>();
  /** Set by the page while the picture moves: labels then slide out of each other's way instead of jumping. */
  glide: { x: number; y: number }[] | undefined;
  /** True inside `bleed` and while the background is drawn: may run off the picture. */
  bleeding = false;

  // Where the current group stands: a turn, a scale and a shift, in pixels.
  private cos = 1;
  private sin = 0;
  private x0 = 0;
  private y0 = 0;
  /** Shift in pixels, for shadows and sides. */
  private dy = 0;
  private top = Infinity;
  private bottom = -Infinity;
  private alpha = 1;

  /** Starts a picture. The page and the proof call it. */
  begin(ctx: Ink, width: number, height: number, level: number): void {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
    this.level = level;
    this.unit = Math.min(width / WIDTH, height / HEIGHT);
    this.cos = this.unit;
    this.sin = 0;
    this.x0 = width / 2;
    this.y0 = height / 2;
    this.alpha = 1;
    this.dy = 0;
    this.bleeding = false;
    this.chips.length = 0;
    this.used.clear();
    ctx.globalAlpha = 1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }
  /** Places and draws the labels, on top of everything. */
  end(): void {
    this.place();
    for (const chip of this.chips) this.chip(chip);
  }

  // Coordinates

  /** Pixels per unit in the current group. */
  get scale(): number { return Math.hypot(this.cos, this.sin); }
  /** From picture to pixels. */
  px(x: number, y: number): number { return this.x0 + this.cos * x - this.sin * y; }
  py(x: number, y: number): number { return this.y0 - this.sin * x - this.cos * y; }
  /** From pixels to the picture. */
  point(px: number, py: number): [x: number, y: number] { return [(px - this.width / 2) / this.unit, (this.height / 2 - py) / this.unit]; }

  /** Draws something in its own coordinates, moved to x, y, turned and scaled. */
  at(x: number, y: number, how: { turn?: number; scale?: number }, draw: () => void): void {
    const { cos, sin, x0, y0 } = this, { turn = 0, scale = 1 } = how, c = Math.cos(turn) * scale, s = Math.sin(turn) * scale;
    this.x0 = this.px(x, y);
    this.y0 = this.py(x, y);
    this.cos = cos * c - sin * s;
    this.sin = sin * c + cos * s;
    draw();
    Object.assign(this, { cos, sin, x0, y0 });
  }
  /** Draws something see-through. `k` from 0 (not there) to 1. */
  fade(k: number, draw: () => void): void {
    if (k <= 0.01) return;
    const { alpha } = this;
    this.alpha = alpha * Math.min(1, k);
    this.ctx.globalAlpha = this.alpha;
    draw();
    this.alpha = alpha;
    this.ctx.globalAlpha = alpha;
  }
  /** For what leaves the picture on purpose, such as a road. Everything else must stay inside. */
  bleed(draw: () => void): void {
    const was = this.bleeding;
    this.bleeding = true;
    draw();
    this.bleeding = was;
  }
  /** Draws only inside a round window. */
  window(x: number, y: number, r: number, draw: () => void): void {
    this.ctx.save();
    this.trace(() => this.circle(x, y, r));
    this.ctx.clip();
    draw();
    this.ctx.restore();
    this.ctx.globalAlpha = this.alpha;
  }

  // Paths

  private move(x: number, y: number): void { this.ctx.moveTo(this.px(x, y), this.see(this.py(x, y))); }
  private to(x: number, y: number): void { this.ctx.lineTo(this.px(x, y), this.see(this.py(x, y))); }
  private see(y: number): number {
    if (y < this.top) this.top = y;
    if (y > this.bottom) this.bottom = y;
    return y + this.dy;
  }
  private circle(x: number, y: number, r: number): void {
    const px = this.px(x, y), py = this.py(x, y), size = r * this.scale;
    this.see(py - size);
    this.see(py + size);
    this.ctx.moveTo(px + size, py + this.dy);
    this.ctx.arc(px, py + this.dy, size, 0, TAU);
  }
  private outline(points: readonly P[], closed: boolean): void {
    points.forEach(([x, y], i) => (i === 0 ? this.move(x, y) : this.to(x, y)));
    if (closed) this.ctx.closePath();
  }
  /** Corners with a radius, whichever way the group is turned. */
  private rounded(points: readonly P[], r: number): void {
    const n = points.length, last = points[n - 1], size = r * this.scale;
    this.move((last[0] + points[0][0]) / 2, (last[1] + points[0][1]) / 2);
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[(i + 1) % n];
      this.see(this.py(a[0], a[1]));
      this.ctx.arcTo(this.px(a[0], a[1]), this.py(a[0], a[1]) + this.dy, this.px((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), this.py((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) + this.dy, size);
    }
    this.ctx.closePath();
  }
  private trace(path: () => void): void {
    this.top = Infinity;
    this.bottom = -Infinity;
    this.ctx.beginPath();
    path();
  }
  private use(name: Paint): string {
    if (name in QUANTITY && this.alpha > 0.2) this.used.add(name);
    return paint(name);
  }
  /** One plastic or metal part: a soft shadow, a darker side and a face with light from above. */
  private solid(fill: Paint, thick: number, path: () => void): void {
    const { ctx } = this, color = this.use(fill), depth = thick * this.scale;
    if (depth > 0) {
      this.dy = depth * 2;
      this.trace(path);
      ctx.fillStyle = 'rgb(31 39 67 / 0.13)';
      ctx.fill();
      this.dy = depth;
      this.trace(path);
      ctx.fillStyle = shade(color, -0.34);
      ctx.fill();
      this.dy = 0;
    }
    this.trace(path);
    if (depth > 0 && Number.isFinite(this.top + this.bottom)) {
      const g = ctx.createLinearGradient(0, this.top, 0, this.bottom + 0.01), metal = fill === 'steel' || fill === 'brass' || fill === 'iron';
      g.addColorStop(0, shade(color, metal ? 0.5 : 0.22));
      if (metal) {
        g.addColorStop(0.42, color);
        g.addColorStop(0.5, shade(color, -0.12));
      }
      g.addColorStop(1, metal ? shade(color, 0.15) : color);
      ctx.fillStyle = g;
    } else ctx.fillStyle = color;
    ctx.fill();
  }

  // Shapes

  disc(x: number, y: number, r: number, { fill = 'shell', thick = 0.1 }: Solid = {}): void {
    this.solid(fill, thick, () => this.circle(x, y, r));
  }
  /** x and y are its middle. */
  box(x: number, y: number, w: number, h: number, { fill = 'shell', turn = 0, round = 0.12, thick = 0.1 }: Solid = {}): void {
    const r = Math.min(round, w / 2, h / 2), corners: P[] = [[w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2], [-w / 2, h / 2]];
    this.at(x, y, { turn }, () => this.solid(fill, thick, () => this.rounded(corners, r)));
  }
  /** A round-ended bar between two points. */
  bar(a: P, b: P, width: number, { fill = 'steel', thick = 0.08 }: Solid = {}): void {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, length + width, width, { fill, thick, round: width / 2, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) });
  }
  /** Any closed outline. */
  shape(points: readonly P[], { fill = 'shell', thick = 0.1, round = 0 }: Solid = {}): void {
    this.solid(fill, thick, () => (round > 0 ? this.rounded(points, round) : this.outline(points, true)));
  }
  /** A see-through area, for "how much": the space under a curve, a region that is allowed. */
  area(points: readonly P[], color: Paint, alpha = 0.25): void {
    this.fade(alpha, () => {
      this.trace(() => this.outline(points, true));
      this.ctx.fillStyle = paint(color);
      this.ctx.fill();
    });
    if (color in QUANTITY && this.alpha > 0.2) this.used.add(color);
  }
  line(points: readonly P[], color: Paint = 'signal', { width = 0.09, dash = false, alpha = 1 }: Stroke = {}): void {
    if (points.length < 2) return;
    this.stroke(color, width, dash, alpha, () => this.outline(points, false));
  }
  /** Part of a circle, from one angle to another. */
  arc(x: number, y: number, r: number, from: number, to: number, color: Paint = 'signal', { width = 0.09, dash = false, alpha = 1 }: Stroke = {}): void {
    this.stroke(color, width, dash, alpha, () => {
      const n = Math.max(2, Math.ceil(Math.abs(to - from) * 12));
      for (let i = 0; i <= n; i++) {
        const a = from + ((to - from) * i) / n, px = x + r * Math.cos(a), py = y + r * Math.sin(a);
        if (i === 0) this.move(px, py);
        else this.to(px, py);
      }
    });
  }
  private stroke(color: Paint, width: number, dash: boolean, alpha: number, path: () => void): void {
    const { ctx } = this;
    this.fade(alpha, () => {
      ctx.strokeStyle = this.use(color);
      ctx.lineWidth = Math.max(1.2, width * this.scale);
      if (dash) ctx.setLineDash([width * 1.6 * this.scale, width * 2.6 * this.scale]);
      this.trace(path);
      ctx.stroke();
      if (dash) ctx.setLineDash([]);
    });
  }

  // Quantities

  /** An arrow from x, y by dx, dy. A short one gets thinner, so that it still is an arrow. Too short to see is not drawn. */
  arrow(x: number, y: number, dx: number, dy: number, color: Paint, { width = 0.2, alpha = 1 }: Stroke = {}): void {
    const length = Math.hypot(dx, dy);
    if (!(length > 0.06)) {
      if (Number.isNaN(length)) this.line([[x, y], [x + dx, y + dy]], color);
      return;
    }
    const w = Math.min(width, length * 0.3) / 2, neck = length - w * 4;
    const points: P[] = [[0, w], [neck, w], [neck, w * 2.5], [length, 0], [neck, -w * 2.5], [neck, -w], [0, -w]];
    this.fade(alpha, () => this.at(x, y, { turn: Math.atan2(dy, dx) }, () => this.solid(color, 0.05, () => this.outline(points, true))));
  }
  /** A bent arrow around a point: a torque or a turning speed. `sweep` below 0 is clockwise. */
  twist(x: number, y: number, r: number, from: number, sweep: number, color: Paint = 'torque', how: Stroke = {}): void { this.bent(x, y, r, r, from, sweep, color, how); }
  /**
   * The same around an upright shaft that is seen from the side: in front of it, and open behind it. `sweep` above 0 moves
   * the front to the right. For a shaft that lies, turn it with `at`.
   */
  spin(x: number, y: number, r: number, sweep: number, color: Paint = 'torque', how: Stroke = {}): void {
    const most = clamp(sweep, -SPIN_MOST, SPIN_MOST);
    this.bent(x, y, r, r * 0.34, -TAU / 4 - most / 2, most, color, how);
  }
  private bent(x: number, y: number, rx: number, ry: number, from: number, sweep: number, color: Paint, { width = 0.2, alpha = 1 }: Stroke): void {
    if (Math.abs(sweep) < 0.05) return;
    const way = Math.sign(sweep), w = Math.min(width, rx * Math.abs(sweep) * 0.3) / 2, end = from + sweep;
    // Back from the tip by the length of the head, along the bend.
    let neck = end;
    for (let left = w * 4; left > 1e-6;) {
      const pace = Math.hypot(rx * Math.sin(neck), ry * Math.cos(neck)), step = Math.min(0.02, left / pace);
      neck -= way * step;
      left -= pace * step;
    }
    const on = (a: number, d: number): P => {
      const nx = ry * Math.cos(a), ny = rx * Math.sin(a), long = Math.hypot(nx, ny);
      return [x + rx * Math.cos(a) + (d * nx) / long, y + ry * Math.sin(a) + (d * ny) / long];
    };
    const n = Math.max(2, Math.ceil(Math.abs(neck - from) * 10));
    const outer: P[] = [], inner: P[] = [];
    for (let i = 0; i <= n; i++) {
      const a = from + ((neck - from) * i) / n;
      outer.push(on(a, w));
      inner.unshift(on(a, -w));
    }
    this.fade(alpha, () => this.solid(color, 0.05, () => this.outline([...outer, on(neck, w * 2.5), on(end, 0), on(neck, -w * 2.5), ...inner], true)));
  }
  /** A dimension line with end marks, and its length as a label. `off` moves it sideways from the two points. */
  measure(a: P, b: P, text: string, color: Quantity = 'signal', { off = 0, side = 'up' as Side } = {}): void {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / length, ny = (b[0] - a[0]) / length;
    const p: P = [a[0] + nx * off, a[1] + ny * off], q: P = [b[0] + nx * off, b[1] + ny * off], tick = 0.16;
    this.line([p, q], color, { width: 0.07 });
    for (const [x, y] of [p, q]) this.line([[x - nx * tick, y - ny * tick], [x + nx * tick, y + ny * tick]], color, { width: 0.07 });
    if (text) this.label(text, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, color, side);
  }
  /** A light ring that says "look here". `k` from 0 to 1 is one pulse. */
  spot(x: number, y: number, r: number, k = 0.5, color: Paint = 'player'): void {
    this.stroke(color, 0.1, false, 0.9 * (1 - k), () => this.circle(x, y, r * (0.7 + 0.5 * k)));
  }

  // Words

  /** A white chip with a coloured rim next to a point. Chips make room for each other and stay in the picture. */
  label(text: string, x: number, y: number, color: Quantity = 'signal', side: Side = 'up'): void {
    if (!text || this.alpha < 0.05) return;
    const size = this.type, gap = size * 0.55;
    this.ctx.font = `600 ${size}px ${BODY}`;
    const w = this.ctx.measureText(text).width + size * 1.1, h = size * 1.62, [ax, ay] = AWAY[side];
    if (this.alpha > 0.2) this.used.add(color);
    this.chips.push({ text, color, side, w, h, alpha: this.alpha, x: this.px(x, y) + ax * (w / 2 + gap), y: this.py(x, y) + ay * (h / 2 + gap) });
  }
  /** Plain text printed on something. Keep it for a letter or a number; words belong into labels. */
  text(text: string, x: number, y: number, { size = 0.5, color = 'ink' as Paint, align = 'center' as 'left' | 'center' | 'right' } = {}): void {
    const { ctx } = this;
    ctx.font = `600 ${Math.max(11, size * this.scale)}px ${FONT}`;
    ctx.fillStyle = this.use(color);
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, this.px(x, y), this.py(x, y));
  }
  /** Size of the letters in labels, in pixels: readable on a phone, not huge on a desk. */
  get type(): number { return clamp(this.unit * 0.33, 13, 21); }

  private place(): void {
    const { chips, glide } = this;
    for (let i = 0; i < chips.length; i++) {
      const chip = chips[i], { x: wishX, y: wishY } = chip;
      this.settle(chip, i);
      if (!glide) continue;
      const x = chip.x - wishX, y = chip.y - wishY, now = (glide[i] ??= { x, y });
      now.x += (x - now.x) * 0.2;
      now.y += (y - now.y) * 0.2;
      chip.x = wishX + now.x;
      chip.y = wishY + now.y;
    }
  }
  /** One of the first `n` chips that is in the way. */
  private blocker({ x, y, w, h }: Chip, n: number): Chip | undefined {
    for (let i = 0; i < n; i++) {
      const other = this.chips[i];
      if (Math.abs(other.x - x) < (other.w + w) / 2 + 2 && Math.abs(other.y - y) < (other.h + h) / 2 + 2) return other;
    }
    return undefined;
  }
  private inside(chip: Chip): boolean {
    const { x, y } = chip;
    chip.x = clamp(x, chip.w / 2 + EDGE, Math.max(chip.w / 2 + EDGE, this.width - chip.w / 2 - EDGE));
    chip.y = clamp(y, chip.h / 2 + EDGE, Math.max(chip.h / 2 + EDGE, this.height - chip.h / 2 - EDGE));
    return chip.x === x && chip.y === y;
  }
  /** Moves a chip out of the way of the first `n`, to the side it asks for if there is room. */
  private settle(chip: Chip, n: number): void {
    this.inside(chip);
    const { x, y } = chip;
    for (const side of SIDES[chip.side]) {
      chip.x = x;
      chip.y = y;
      const [ax, ay] = AWAY[side];
      let other = this.blocker(chip, n);
      // Just far enough to get past the one in the way, then look again.
      for (let turn = 0; other && turn < 6; turn++, other = this.blocker(chip, n)) {
        if (ax) chip.x = other.x + ax * ((other.w + chip.w) / 2 + 3);
        else chip.y = other.y + ay * ((other.h + chip.h) / 2 + 3);
      }
      if (this.inside(chip) && !other) return;
    }
  }
  private chip({ text, color, x, y, w, h, alpha }: Chip): void {
    const { ctx } = this, size = this.type, r = h * 0.42;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x, y - h / 2);
    ctx.arcTo(x + w / 2, y - h / 2, x + w / 2, y, r);
    ctx.arcTo(x + w / 2, y + h / 2, x, y + h / 2, r);
    ctx.arcTo(x - w / 2, y + h / 2, x - w / 2, y, r);
    ctx.arcTo(x - w / 2, y - h / 2, x, y - h / 2, r);
    ctx.closePath();
    ctx.fillStyle = 'rgb(255 255 255 / 0.95)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, size * 0.13);
    ctx.strokeStyle = paint(color);
    ctx.stroke();
    ctx.font = `600 ${size}px ${BODY}`;
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + size * 0.06);
    ctx.globalAlpha = this.alpha;
  }

  // Backgrounds

  /** The cutting mat seen from above, one square per unit: for machines that lie on the table. */
  mat(): void {
    this.bleed(() => {
      const color = shade(css(this.level), 0.18), w = Math.min(this.width / this.unit, 16) - 0.5, h = this.height / this.unit - 0.6;
      this.box(0, 0.05, w, h, { fill: color, round: 0.4, thick: 0.1 });
      const x = Math.floor(w / 2 - 0.3), y = Math.floor(h / 2 - 0.2);
      for (let i = -x; i <= x; i++) this.line([[i, -y], [i, y]], 'white', { width: i % 5 ? 0.02 : 0.045, alpha: i % 5 ? 0.3 : 0.45 });
      for (let i = -y; i <= y; i++) this.line([[-x, i], [x, i]], 'white', { width: i % 5 ? 0.02 : 0.045, alpha: i % 5 ? 0.3 : 0.45 });
    });
  }
  /** The table seen from the side: things stand on the line `y`. */
  floor(y = -3.5): void {
    this.bleed(() => {
      const { ctx } = this, left = this.px(-40, 0), color = shade(css(this.level), 0.1), line = this.py(0, y), lip = 0.28 * this.unit;
      ctx.fillStyle = color;
      ctx.fillRect(left, line, 80 * this.unit, lip);
      ctx.fillStyle = shade(color, -0.3);
      ctx.fillRect(left, line + lip, 80 * this.unit, 0.1 * this.unit);
      ctx.fillStyle = shade(css(this.level), 0.62);
      ctx.fillRect(left, line + lip + 0.1 * this.unit, 80 * this.unit, this.height);
    });
  }
}
