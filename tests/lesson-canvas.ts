/** Inside of the picture on a desk of 1280x800 and on a phone of 390x844, in pixels. */
export const SIZES = { desk: [850, 720], phone: [390, 325] } as const;

/** Letters as wide as in the real font, a little on the safe side. */
const widthOf = (c: string) => (/[iljI.,:;'!|]/.test(c) ? 0.29 : /[ftr ()]/.test(c) ? 0.4 : /[mwMW%]/.test(c) ? 0.88 : /[A-Z0-9]/.test(c) ? 0.65 : 0.56);
const widths = new Map<string, number>();
function wide(text: string): number {
  let sum = 0;
  for (const c of text) {
    let w = widths.get(c);
    if (w === undefined) widths.set(c, w = widthOf(c));
    sum += w;
  }
  return sum;
}

/** What Pen writes: `#rrggbb` and `rgb(...)`, or a name. A colour of NaN is `#NaN`. */
const COLOR = /^(#[\da-f]{3}|#[\da-f]{6}|#[\da-f]{8}|rgb\([\d ./]+\)|[a-z]+)$/i;
const colors = new Set<string>();

/**
 * A canvas that draws nothing and notes what a real one would refuse. A real one throws on a negative radius and on a wrong
 * colour in a gradient, which stops the lesson. Everything else that is wrong it skips without a word, so a part is missing.
 */
export class Canvas {
  readonly problems = new Set<string>();
  lineCap = 'round';
  lineJoin = 'round';
  textAlign = 'left';
  textBaseline = 'middle';
  private stroked = '';
  private filled = '';
  private wide = 1;
  private seen = 1;
  private letters = '';
  private size = 10;
  private empty = true;

  get strokeStyle(): string { return this.stroked; }
  set strokeStyle(v: string) { this.stroked = this.color(v); }
  get fillStyle(): string { return this.filled; }
  set fillStyle(v: string) { this.filled = this.color(v); }
  get lineWidth(): number { return this.wide; }
  set lineWidth(v: number) { this.wide = this.sane(v, 'a line width'); }
  get globalAlpha(): number { return this.seen; }
  set globalAlpha(v: number) { this.seen = this.sane(v, 'an alpha'); }
  get font(): string { return this.letters; }
  set font(v: string) {
    if (v === this.letters) return;
    this.letters = v;
    this.size = this.sane(Number(/(\S+)px /.exec(v)?.[1]), 'letters');
  }
  protected get letterSize(): number { return this.size; }

  private color<T>(v: T): T {
    if (typeof v !== 'string' || colors.has(v)) return v; // a gradient has checked its own
    if (COLOR.test(v)) colors.add(v);
    else this.problems.add(`draws with the colour "${v}"`);
    return v;
  }
  private sane(v: number, what: string): number {
    if (!Number.isFinite(v)) this.problems.add(`draws with ${what} of ${v}`);
    return v;
  }
  private at(...xy: number[]): void {
    for (const v of xy) if (!Number.isFinite(v)) this.problems.add(`draws at ${v}`);
  }
  private radius(r: number, what: string): void {
    if (r < 0) this.problems.add(`draws ${what} of negative size, which a canvas refuses`);
    else this.sane(r, 'a radius');
  }
  beginPath(): void { this.empty = true; }
  closePath(): void {}
  moveTo(x: number, y: number): void {
    this.empty = false;
    this.at(x, y);
  }
  lineTo(x: number, y: number): void { this.at(x, y); }
  arc(x: number, y: number, r: number): void {
    this.at(x, y);
    this.radius(r, 'a disc');
  }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void {
    this.at(x1, y1, x2, y2);
    this.radius(r, 'a box or a round corner');
  }
  fill(): void {}
  stroke(): void { if (this.empty) this.problems.add('draws a line without points: is an angle NaN?'); }
  fillRect(x: number, y: number, w: number, h: number): void { this.at(x, y, w, h); }
  save(): void {}
  clip(): void {}
  restore(): void {}
  setLineDash(dash: number[]): void { for (const v of dash) this.sane(v, 'a dash'); }
  measureText(text: string): { width: number } { return { width: wide(text) * this.size }; }
  fillText(text: string, x: number, y: number): void {
    if (/NaN|undefined|Infinity/.test(text)) this.problems.add(`writes "${text}"`);
    this.at(x, y);
  }
  strokeText(): void {}
  private readonly gradient = { addColorStop: (at: number, color: string) => {
    if (!(at >= 0 && at <= 1)) this.problems.add(`has a gradient stop at ${at}`);
    this.color(color);
  } };
  createLinearGradient(...box: number[]) {
    this.at(...box);
    return this.gradient;
  }
  createRadialGradient(...circles: number[]) {
    this.at(...circles);
    this.radius(Math.min(circles[2], circles[5]), 'a gradient');
    return this.gradient;
  }
}
