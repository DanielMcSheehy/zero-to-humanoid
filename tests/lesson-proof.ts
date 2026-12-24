import { Vector3 } from 'three';
import type { MainModule } from '../src/core/mujoco.ts';
import type { Session } from '../src/core/session.ts';
import { parse, symbolsIn, wrongIn } from '../src/lesson/formula.ts';
import type { Lesson, Numbers, Step } from '../src/lesson/lesson.ts';
import { formulasOf, numbersOf, reachable, secondsOf, shareOf, valueAt, words } from '../src/lesson/lesson.ts';
import { Pen } from '../src/lesson/pen.ts';
import type { Ink, Paint } from '../src/lesson/pen.ts';
import { ScenePicture, framed } from '../src/lesson/scene.ts';
import { QUANTITY, css } from '../src/viz/palette.ts';

/*
 * What every lesson must do before a person looks at it. It returns all problems at once, each with a way out.
 */
const LIMITS = { say: 140, twice: 110, rule: 140, name: 18, label: 24, 'live.say': 60, won: 190 };
/** Inside of the picture on a desk of 1280x800 and on a phone of 390x844, in pixels. */
const SIZES = { desk: [850, 720], phone: [390, 325] } as const;
const TIMES = 12;

/** Letters as wide as in the real font, a little on the safe side. */
const wide = (text: string) => [...text].reduce((sum, c) => sum + (/[iljI.,:;'!|]/.test(c) ? 0.29 : /[ftr ()]/.test(c) ? 0.4 : /[mwMW%]/.test(c) ? 0.88 : /[A-Z0-9]/.test(c) ? 0.65 : 0.56), 0);

/** A canvas that measures instead of drawing. */
class Probe {
  strokeStyle = '';
  fillStyle = '';
  private wide = 1;
  private seen = 1;
  lineCap = 'round';
  lineJoin = 'round';
  font = '';
  textAlign = 'left';
  textBaseline = 'middle';
  /** Everything that was drawn, to tell two pictures apart. */
  readonly log: string[] = [];
  readonly problems = new Set<string>();
  private readonly pen: Pen;
  private readonly width: number;
  private readonly height: number;
  private path: number[] = [];
  private clips = 0;

  constructor(pen: Pen, width: number, height: number) {
    this.pen = pen;
    this.width = width;
    this.height = height;
  }
  // A canvas ignores a width or an alpha of NaN and draws on with the last one.
  get lineWidth(): number { return this.wide; }
  set lineWidth(v: number) { this.wide = this.sane(v, 'a line width'); }
  get globalAlpha(): number { return this.seen; }
  set globalAlpha(v: number) { this.seen = this.sane(v, 'an alpha'); }
  private sane(v: number, what: string): number {
    if (!Number.isFinite(v)) this.problems.add(`draws with ${what} of ${v}`);
    return v;
  }
  private point(...xy: number[]): void { this.path.push(...xy); }
  private inspect(what: string, points: number[]): void {
    if (points.some((v) => !Number.isFinite(v))) this.problems.add(`draws at ${points.find((v) => !Number.isFinite(v))}`);
    const free = this.pen.bleeding || this.clips > 0 || this.globalAlpha < 0.05, slack = 0.2 * this.pen.unit;
    for (let i = 0; i < points.length && !free; i += 2) {
      const [x, y] = this.pen.point(points[i], points[i + 1]);
      if (points[i] < -slack || points[i] > this.width + slack || points[i + 1] < -slack || points[i + 1] > this.height + slack) {
        this.problems.add(`something ${what} leaves the picture near x ${x.toFixed(1)}, y ${y.toFixed(1)}`);
        break;
      }
    }
    this.log.push(`${what} ${this.fillStyle} ${this.strokeStyle} ${this.globalAlpha.toFixed(2)} ${points.map((v) => v.toFixed(1)).join(' ')}`);
  }
  beginPath(): void { this.path = []; }
  closePath(): void {}
  moveTo(x: number, y: number): void { this.point(x, y); }
  lineTo(x: number, y: number): void { this.point(x, y); }
  arc(x: number, y: number, r: number): void { this.point(x - r, y - r, x + r, y + r); }
  arcTo(x1: number, y1: number, x2: number, y2: number): void { this.point(x1, y1, x2, y2); }
  fill(): void { this.inspect('filled', this.path); }
  stroke(): void {
    if (this.path.length === 0) this.problems.add('draws a line without points: is an angle NaN?');
    this.inspect('drawn', this.path);
  }
  fillRect(x: number, y: number, w: number, h: number): void { this.inspect('filled', [x, y, x + w, y + h]); }
  save(): void {}
  clip(): void { this.clips++; }
  restore(): void { this.clips = Math.max(0, this.clips - 1); }
  setLineDash(): void {}
  private size(): number { return Number(/([\d.]+)px/.exec(this.font)?.[1] ?? NaN); }
  measureText(text: string): { width: number } { return { width: wide(text) * this.size() }; }
  fillText(text: string, x: number, y: number): void {
    const w = this.measureText(text).width, from = this.textAlign === 'center' ? x - w / 2 : this.textAlign === 'right' ? x - w : x;
    if (/NaN|undefined|Infinity/.test(text)) this.problems.add(`writes "${text}"`);
    this.inspect(`written ("${text}")`, [from, y - this.size() / 2, from + w, y + this.size() / 2]);
  }
  strokeText(): void {}
  createLinearGradient(): { addColorStop(): void } { return { addColorStop() {} }; }
  createRadialGradient(): { addColorStop(): void } { return { addColorStop() {} }; }
}

/**
 * What the player may have dragged: nothing yet, and ten steps along every way. With two knobs, also both at once.
 * The start and the ends are looked at in every moment, the others in three.
 */
function drags(step: Step): { dragged: Numbers; few: boolean }[] {
  const all: { dragged: Numbers; few: boolean }[] = [{ dragged: {}, few: false }], ways = Object.entries(step.drag ?? {});
  for (const [key, d] of ways) for (let i = 0; i <= 10; i++) all.push({ dragged: { [key]: reachable(d, valueAt(d, i / 10)) }, few: i % 5 !== 0 });
  if (ways.length === 2) {
    const [[a, da], [b, db]] = ways, stops = [0, 0.2, 0.5, 0.8, 1];
    for (const i of stops) for (const k of stops) all.push({ dragged: { [a]: reachable(da, valueAt(da, i)), [b]: reachable(db, valueAt(db, k)) }, few: true });
  }
  return all;
}

export function checkLesson(lesson: Lesson, mj: MainModule): string[] {
  const wrong: string[] = [], { steps, symbols } = lesson;
  const text = (where: string, value: string | undefined, limit: number, least = 1) => {
    if (value === undefined) return;
    const parts = words(value), length = parts.reduce((n, part) => n + part.text.length, 0);
    if (length < least) wrong.push(`${where} is too short to say anything`);
    if (length > limit) wrong.push(`${where} has ${length} characters, the limit is ${limit}. Fix: let the picture say it`);
    for (const { key } of parts) if (key !== undefined && !(key in symbols) && !(key in QUANTITY)) wrong.push(`${where} colours a word with "${key}", which is no symbol and no quantity`);
    if (/[{}]/.test(parts.map((x) => x.text).join(''))) wrong.push(`${where} has a loose bracket: write {symbol:word}`);
  };
  if (steps.length < 3 || steps.length > 5) wrong.push(`there are ${steps.length} steps, there must be 3 to 5`);
  if (!steps.some((s) => s.drag)) wrong.push('the player can touch nothing. Fix: give one step a `drag`');
  if (!steps.some((s) => s.formula || s.rule)) wrong.push('there is no formula. Fix: give one step a `formula`, or a `rule` when no formula is honest');
  if (steps.some((s) => s.formula) && !steps.some((s) => s.twice)) wrong.push('nobody says what the formula means. Fix: add `twice`: what happens when one symbol doubles');
  if (!lesson.live.formula && !lesson.live.say) wrong.push('`live` is empty. Fix: give it a `formula` or a `say`');
  for (const [key, { name }] of Object.entries(symbols)) text(`the name of the symbol ${key}`, name, LIMITS.name);

  steps.forEach((step, i) => {
    const where = `step ${i + 1}`, seconds = secondsOf(step), node = step.formula ? parse(step.formula, symbols) : undefined;
    text(`${where}: say`, step.say, LIMITS.say, 20);
    text(`${where}: alt`, step.alt, 260, 20);
    text(`${where}: twice`, step.twice, LIMITS.twice, 10);
    text(`${where}: rule`, step.rule, LIMITS.rule, 10);
    if (seconds < 2 || seconds > 12) wrong.push(`${where} lasts ${seconds} s, it must be 2 to 12`);
    if ((step.draw === undefined) === (step.scene === undefined)) wrong.push(`${where} needs either \`draw\` or \`scene\``);
    if (Object.keys(step.drag ?? {}).length > 2) wrong.push(`${where} has more than two things to drag`);
    for (const [key, d] of Object.entries(step.drag ?? {})) {
      text(`${where}: label of ${key}`, d.label, LIMITS.label);
      if (!(d.min < d.max && d.value >= d.min && d.value <= d.max)) wrong.push(`${where}: "${key}" needs min < max and a start value between them`);
      if (d.log && !(d.min > 0)) wrong.push(`${where}: "${key}" has \`log\`, so its min must be above 0`);
      else if (d.log && Math.abs(shareOf(d, reachable(d, d.value)) - shareOf(d, d.value)) > 1e-9) wrong.push(`${where}: "${key}" has \`log\`, so its start value needs two significant digits`);
      if (step.draw && !d.at) wrong.push(`${where}: "${key}" has no \`at\`, so there is no yellow knob in the picture`);
      if (step.scene && !d.on) wrong.push(`${where}: "${key}" has no \`on\`, so there is no yellow knob in the picture. Fix: name a site of the MJCF that moves with it`);
    }

    const used = new Set<Paint>(), found = new Set<string>(), pictures = new Set<string>(), touched = new Set<string>();
    const scene = step.scene && new ScenePicture(mj, step.scene);
    try {
      for (const { dragged, few } of drags(step)) for (let k = 0; k < TIMES; k += few ? 5 : 1) {
        const t = (k / (TIMES - 0.01)) * seconds, n = numbersOf(step, t, dragged), when = `${where} at ${t.toFixed(1)} s${Object.entries(dragged).map(([key, value]) => ` with ${key} = ${+value.toFixed(3)}`).join('')}`;
        for (const [key, value] of Object.entries(n)) if (!Number.isFinite(value)) found.add(`${when}: the number "${key}" is ${value}`);
        const sum = node && wrongIn(node, n);
        if (sum) found.add(`${when}: the formula ${step.formula} does not add up: ${sum}`);
        for (const [size, [width, height]] of Object.entries(SIZES)) {
          if (scene) {
            scene.show(t, n);
            for (const label of scene.viz.labels) if (label.visible && label.text) {
              if (/NaN|undefined|Infinity/.test(label.text)) found.add(`${when}: writes "${label.text}"`);
              const [x, y] = framed(step.scene!.camera, width / height, label.pos);
              if (!(Math.abs(x) < 1 && Math.abs(y) < 1)) found.add(`${when}, ${size}: the label "${label.text}" is outside the view. Fix: move the camera`);
            }
            for (const { on } of Object.values(step.drag ?? {})) if (on) {
              const [x, y] = framed(step.scene!.camera, width / height, scene.spot(on));
              if (!(Math.abs(x) < 0.93 && Math.abs(y) < 0.93)) found.add(`${when}, ${size}: the knob on "${on}" is too close to the edge for a finger. Fix: move the camera`);
            }
            const spots: string[] = [];
            for (const mesh of scene.viz.scene.meshes) {
              if (!mesh) continue;
              mesh.updateWorldMatrix(true, false);
              const at = new Vector3().setFromMatrixPosition(mesh.matrixWorld), [x, y] = framed(step.scene!.camera, width / height, at);
              spots.push(`${x.toFixed(3)} ${y.toFixed(3)} ${mesh.quaternion.toArray().map((q) => q.toFixed(3)).join(' ')}`);
              if (!(Math.abs(x) < 1.02 && Math.abs(y) < 1.02)) found.add(`${when}, ${size}: a part of the machine is outside the view. Fix: move the camera`);
            }
            const labels = scene.viz.labels.map((l) => l.text).join();
            pictures.add(spots.join() + labels);
            continue;
          }
          if (!step.draw) continue;
          const draw = () => {
            const pen = new Pen(), probe = new Probe(pen, width, height);
            pen.begin(probe as unknown as Ink, width, height, 0x5f86ab);
            step.draw!(pen, t, n);
            pen.end();
            return { pen, probe };
          };
          const { pen, probe } = draw(), log = probe.log.join('\n');
          if (log !== draw().probe.log.join('\n')) found.add(`${when}: two drawings of the same moment differ. Fix: use only t, n and \`chance\` or \`noise\``);
          for (const problem of probe.problems) found.add(`${when}, ${size}: ${problem}. Fix: move it, or wrap it in p.bleed() when it should run off the edge`);
          for (const [key, d] of Object.entries(step.drag ?? {})) {
            const [x, y] = d.at?.(n) ?? [0, 0];
            if (!(Math.abs(x) <= 5.7 && Math.abs(y) <= 4.7)) found.add(`${when}: the knob of "${key}" is at ${x.toFixed(1)}, ${y.toFixed(1)}: too close to the edge for a finger`);
          }
          const chips = pen.chips.filter((c) => c.alpha > 0.5);
          chips.forEach((a, x) => {
            if (a.w > width - 6) found.add(`${when}, ${size}: the label "${a.text}" is wider than the picture`);
            for (const b of chips.slice(x + 1)) if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 1) found.add(`${when}, ${size}: the labels "${a.text}" and "${b.text}" overlap. Fix: give one another side, or drop it`);
          });
          if (chips.length > 7) found.add(`${when}: ${chips.length} labels at once. Fix: show one thing at a time`);
          for (const color of pen.used) used.add(color);
          if (size === 'desk') {
            pictures.add(log);
            if (k === 0 && Object.keys(dragged).length > 0) touched.add(log);
          }
        }
      }
    } finally {
      scene?.dispose();
    }
    if (pictures.size < 3) found.add(`${where}: the picture hardly moves`);
    if (step.drag && step.draw && touched.size < 1 + Object.keys(step.drag).length) found.add(`${where}: dragging changes nothing in the picture`);
    if (node && step.draw) for (const key of symbolsIn(node)) {
      const { color, name } = symbols[key];
      if (color && !used.has(color)) found.add(`${where}: the formula has ${key} (${name}) in ${color}, but nothing in the picture has that colour (${css(QUANTITY[color])})`);
    }
    // The same mistake shows at many moments; three are enough to find it.
    wrong.push(...[...found].slice(0, 3));
  });
  return wrong;
}

/** Follows the strip while the solution plays. */
export class LiveCheck {
  readonly problems = new Set<string>();
  private readonly lesson: Lesson;
  private readonly formulas;

  constructor(lesson: Lesson) {
    this.lesson = lesson;
    this.formulas = Object.entries(formulasOf(lesson)).map(([name, text]) => ({ name, text, node: parse(text, lesson.symbols) }));
  }
  look(session: Session): void {
    if (this.problems.size > 2) return;
    const n = session.numbers(), { note = '', unknown = [], formula } = session.reading ?? {}, when = `at ${session.sim.time.toFixed(2)} s`;
    if (note.length > 12) this.problems.add(`${when}: the note "${note}" has more than 12 characters`);
    for (const key of unknown) if (!(key in this.lesson.symbols)) this.problems.add(`${when}: "${key}" is unknown, but it is no symbol`);
    for (const [key, value] of Object.entries(n)) if (!Number.isFinite(value) && !unknown.includes(key)) this.problems.add(`${when}: live number "${key}" is ${value}`);
    const named = this.formulas.find(({ name }) => name === formula), shown = named ?? this.formulas[0];
    if (formula !== undefined && !named) this.problems.add(`${when}: \`live\` picks the formula "${formula}", which the lesson does not have`);
    const sum = shown && !unknown.some((key) => symbolsIn(shown.node).has(key)) && wrongIn(shown.node, n);
    if (sum) this.problems.add(`${when}: the strip ${shown.text} does not add up: ${sum}. Fix: \`live(n)\` in the challenge must set every symbol, from the same moment`);
    this.text(`${when}: the strip`, this.lesson.live.say?.(n), LIMITS['live.say']);
  }
  won(session: Session): void {
    this.text('the line after a win', this.lesson.won(session.numbers()), LIMITS.won);
  }
  private text(where: string, value: string | undefined, limit: number): void {
    if (value === undefined) return;
    const parts = words(value), said = parts.map((p) => p.text).join('');
    if (/NaN|undefined|Infinity/.test(said)) this.problems.add(`${where} says "${said}"`);
    if (said.length > limit) this.problems.add(`${where} has ${said.length} characters, the limit is ${limit}: "${said}"`);
    for (const { key } of parts) if (key !== undefined && !(key in this.lesson.symbols) && !(key in QUANTITY)) this.problems.add(`${where} colours a word with "${key}", which is no symbol and no quantity`);
  }
}
