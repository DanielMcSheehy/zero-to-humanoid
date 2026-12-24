import './lesson.css';
import { Vector3 } from 'three';
import { loadMujoco } from '../core/mujoco.ts';
import { parse } from '../lesson/formula.ts';
import type { Drag, Lesson, Numbers, Step } from '../lesson/lesson.ts';
import { numbersOf, reachable, secondsOf, shareOf, shownAs, stillOf, valueAt } from '../lesson/lesson.ts';
import { Pen } from '../lesson/pen.ts';
import { ScenePicture } from '../lesson/scene.ts';
import { css } from '../viz/palette.ts';
import { h, reducedMotion } from './dom.ts';
import type { Mounted } from './dom.ts';
import { FormulaView, full, sentence } from './formula-view.ts';
import { Labels } from './hud.ts';
import { Text, icon } from './hud-parts.ts';
import { saves } from './saves.ts';
import type { Stage } from './stage.ts';

const SWIPE = 45; // pixels
const REACH = 26; // pixels: half the size of a knob for a finger

export interface LessonHost {
  title: string;
  color: number;
  /** The game's stage, once the game no longer needs it. Undefined when there is no game. */
  borrow(): Promise<Stage | undefined>;
  giveBack(): void;
  closed(): void;
}

/** Covers the page with a lesson. Everything below it stands still. */
export function openLesson(lesson: Lesson, host: LessonHost): Mounted {
  return new Viewer(lesson, host);
}

/** A knob on a point of the 3D picture. The page draws it, so that it is never hidden behind a part or too small for a finger. */
interface SceneKnob { key: string; on: string; el: HTMLElement; /** The value that its arrows were turned for. */ aimed: number }
interface Stop { value: number; x: number; y: number }

class Viewer implements Mounted {
  private readonly lesson: Lesson;
  private readonly host: LessonHost;
  private readonly quit = new AbortController();
  private readonly el: HTMLDialogElement;
  private readonly canvas = h('canvas', { role: 'img' });
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly picture: HTMLElement;
  private readonly text = h('div', { class: 'lesson-text', 'aria-live': 'polite' });
  private readonly extra = h('div', { class: 'lesson-extra' });
  private readonly drags = h('div', { class: 'lesson-drags' });
  private readonly dots: HTMLButtonElement[];
  private readonly back: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly pauseButton: HTMLButtonElement;
  private readonly auto = h('input', { type: 'checkbox' });
  private readonly resizer = new ResizeObserver(() => this.resize());
  private readonly pen = new Pen();
  private at = 0;
  private t = 0;
  private dragged: Numbers = {};
  private formulas: FormulaView[] = [];
  private sliders: { key: string; input: HTMLInputElement; value: Text }[] = [];
  /** The yellow knob that the pointer holds. */
  private held: string | undefined;
  private touched = false;
  private playing = true;
  private raf = 0;
  private last = 0;
  private scene: { picture: ScenePicture; stage: Stage; labels: Labels; knobs: SceneKnob[]; drawn: boolean } | undefined;
  private borrowed = false;
  private closed = false;

  constructor(lesson: Lesson, host: LessonHost) {
    this.lesson = lesson;
    this.host = host;
    const { signal } = this.quit;
    const many = lesson.steps.length;
    this.playing = !reducedMotion();
    this.dots = lesson.steps.map((_, i) => h('button', { type: 'button', 'aria-label': `Step ${i + 1} of ${many}`, onclick: () => this.go(i) }, h('i')));
    this.back = h('button', { type: 'button', class: 'lesson-back', onclick: () => this.go(this.at - 1) }, icon('back'), h('span', {}, 'Back'));
    this.next = h('button', { type: 'button', class: 'lesson-next', onclick: () => this.forward() });
    this.pauseButton = h('button', { type: 'button', class: 'lesson-pause', onclick: () => this.play(!this.playing) });
    this.auto.checked = saves.lessons;
    this.auto.addEventListener('change', () => (saves.lessons = this.auto.checked));
    this.picture = h('div', { class: 'lesson-picture' }, this.canvas);
    this.el = h('dialog', { class: 'lesson', 'aria-label': `Lesson: ${host.title}`, style: `--level: ${css(host.color)}` },
      h('header', {}, h('h2', {}, host.title), h('nav', { 'aria-label': 'Steps' }, ...this.dots),
        h('button', { type: 'button', class: 'lesson-skip', onclick: () => this.close() }, h('span', {}, 'Skip'), icon('close'))),
      this.picture,
      h('div', { class: 'lesson-side' }, h('div', { class: 'lesson-words' }, this.text, this.extra), this.drags,
        h('label', { class: 'lesson-auto' }, this.auto, 'Show lessons before new games')),
      h('footer', {}, this.back, this.pauseButton, this.next));
    document.body.append(this.el);
    this.el.showModal();
    this.el.addEventListener('close', () => this.close(), { signal });
    // The game below listens on the window; while the lesson is open, no key may reach it.
    document.addEventListener('keydown', (e) => this.key(e), { signal, capture: true });
    document.addEventListener('keyup', (e) => e.stopPropagation(), { signal, capture: true });
    this.el.addEventListener('mousedown', (e) => { if (!(e.target as Element).closest('input, label, button')) e.preventDefault(); }, { signal });
    this.listenToPointer(signal);
    this.resizer.observe(this.picture);
    void document.fonts.ready.then(() => this.resize());
    this.go(0);
    this.next.focus({ preventScroll: true });
    this.raf = requestAnimationFrame(this.frame);
    if (/[?&]debug\b/.test(location.href)) {
      Object.assign(window, { zthLesson: { count: many, show: (step: number, t: number, dragged: Numbers = {}) => {
        if (step !== this.at) this.go(step);
        this.play(false);
        this.t = t;
        this.dragged = dragged;
        this.draw();
      }, ready: () => this.step.scene === undefined || this.scene?.drawn === true, steps: lesson.steps.map((s) => ({ seconds: secondsOf(s), still: stillOf(s), drag: s.drag })) } });
    }
  }

  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.quit.abort();
    cancelAnimationFrame(this.raf);
    this.resizer.disconnect();
    this.dropScene();
    if (this.borrowed) this.host.giveBack();
    delete (window as { zthLesson?: unknown }).zthLesson;
    this.el.close();
    this.el.remove();
  }
  private close(): void {
    if (this.closed) return;
    this.dispose();
    this.host.closed();
  }

  private get step(): Step { return this.lesson.steps[this.at]; }

  private forward(): void {
    if (this.at === this.lesson.steps.length - 1) this.close();
    else this.go(this.at + 1);
  }
  private go(to: number): void {
    const { lesson: { steps, symbols } } = this;
    if (to < 0 || to >= steps.length) return;
    this.at = to;
    this.t = 0;
    this.dragged = {};
    this.held = undefined;
    this.touched = false;
    this.pen.glide = undefined;
    this.dropScene();
    const { step } = this, last = to === steps.length - 1;
    this.dots.forEach((dot, i) => {
      dot.classList.toggle('done', i <= to);
      if (i === to) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
    });
    // Hidden, not disabled: a disabled button would lose the keyboard focus.
    this.back.style.visibility = to === 0 ? 'hidden' : '';
    if (to === 0 && document.activeElement === this.back) this.next.focus();
    this.next.classList.toggle('start', last);
    this.next.replaceChildren(...(last ? [icon('play'), h('span', {}, 'Play')] : [h('span', {}, 'Next'), icon('next')]));
    this.el.classList.toggle('last', last);
    this.canvas.setAttribute('aria-label', step.alt);
    this.text.replaceChildren(h('p', {}, ...sentence(step.say, symbols)), h('p', { class: 'sr-only' }, `Picture: ${step.alt}`));
    this.fill(step);
    this.picture.classList.remove('touched');
    this.picture.classList.toggle('touch', step.drag !== undefined && step.scene === undefined);
    this.play(!reducedMotion());
    if (step.scene) void this.openScene(step);
    else if (this.borrowed) {
      this.host.giveBack();
      this.borrowed = false;
    }
    this.canvas.hidden = step.scene !== undefined;
    this.resize();
  }
  /** Formula, rule and sliders of a step. */
  private fill(step: Step): void {
    const { symbols } = this.lesson, parts: HTMLElement[] = [], drags: HTMLElement[] = [];
    this.formulas = [];
    this.sliders = [];
    if (step.formula) {
      const node = parse(step.formula, symbols);
      this.formulas = (['words', 'signs', 'numbers'] as const).map((mode) => new FormulaView(node, symbols, mode));
      parts.push(h('div', { class: 'lesson-math' }, ...this.formulas.map((f) => h('div', {}, f.el))));
    }
    if (step.rule) parts.push(h('p', { class: 'lesson-rule' }, ...sentence(step.rule, symbols)));
    if (step.twice) parts.push(h('p', { class: 'lesson-twice' }, ...sentence(step.twice, symbols)));
    for (const [key, drag] of Object.entries(step.drag ?? {})) {
      const { min, max, log } = drag, value = new Text();
      // With `log`, the slider holds the share of its way. Each step is at least 10 % more, which always changes two digits.
      const input = h('input', { type: 'range', ...(log ? { min: 0, max: 1, step: 1 / Math.floor(Math.min(100, Math.log(max / min) / Math.log(1.1)) || 1) } : { min, max, step: drag.step ?? (max - min) / 100 }), value: log ? shareOf(drag, drag.value) : drag.value });
      input.addEventListener('input', () => this.drag(key, log ? valueAt(drag, Number(input.value)) : Number(input.value)));
      this.sliders.push({ key, input, value });
      drags.push(h('label', { class: 'lesson-drag' }, h('span', {}, drag.label), h('b', {}, value.node), input));
    }
    this.extra.replaceChildren(...parts);
    this.drags.replaceChildren(...drags);
    this.text.parentElement!.scrollTop = 0;
    this.fit();
  }
  /** A long formula gets smaller letters instead of leaving its card. */
  private fit(): void {
    const n = numbersOf(this.step, this.t, this.dragged);
    for (const f of this.formulas) {
      f.set(n);
      f.fit(this.extra.clientWidth - 28);
    }
  }
  private drag(key: string, value: number): void {
    this.dragged[key] = reachable(this.step.drag![key], value);
    this.touched = true;
    this.picture.classList.add('touched');
    this.draw();
  }

  private play(on: boolean): void {
    // Without motion, a step opens at its key picture. Playing then starts from the beginning.
    if (on && !this.playing && this.t === stillOf(this.step)) this.t = 0;
    this.playing = on;
    if (!on && this.t === 0) this.t = stillOf(this.step);
    this.pauseButton.replaceChildren(icon(on ? 'pause' : 'play'));
    this.pauseButton.setAttribute('aria-label', on ? 'Pause the picture' : 'Play the picture');
    this.draw();
  }

  // Pictures

  private resize(): void {
    const { clientWidth: w, clientHeight: height } = this.picture, ratio = Math.min(2, devicePixelRatio);
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.fit();
    this.draw();
  }
  private readonly frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (!this.playing) {
      if (this.scene) { // the player may turn the view
        this.scene.stage.render();
        this.overlay();
      }
      return;
    }
    this.t = (this.t + dt) % secondsOf(this.step);
    this.draw();
  };
  private draw(): void {
    const { step, pen, ctx, scene } = this, n = numbersOf(step, this.t, this.dragged);
    for (const f of this.formulas) if (f.set(n)) f.fit(this.extra.clientWidth - 28, true);
    for (const { key, input, value } of this.sliders) {
      const drag = step.drag![key], share = shareOf(drag, n[key]), at = drag.log ? share : n[key];
      if (document.activeElement !== input || Number(input.value) !== at) input.value = String(at);
      input.style.setProperty('--k', String(share));
      const text = full(n[key], shownAs(key, drag, this.lesson.symbols));
      value.set(text);
      input.setAttribute('aria-valuetext', text);
    }
    if (scene) {
      scene.picture.show(this.t, n);
      scene.stage.render();
      for (const knob of scene.knobs) if (knob.aimed !== n[knob.key]) this.aim(knob, n);
      this.overlay();
    }
    if (!step.draw) return;
    const { clientWidth: w, clientHeight: height } = this.picture;
    if (w === 0 || height === 0) return;
    ctx.clearRect(0, 0, w, height);
    pen.glide = this.playing || this.held ? pen.glide ?? [] : undefined;
    pen.begin(ctx, w, height, this.host.color);
    step.draw(pen, this.t, n);
    for (const [key, drag] of Object.entries(step.drag ?? {})) if (drag.at) this.knob(key, drag, n);
    pen.end();
  }
  /** Yellow is whatever the player can move. It asks to be touched until it has been. */
  private knob(key: string, drag: Drag, n: Numbers): void {
    const { pen } = this, [x, y] = drag.at!(n), r = Math.max(0.36, 15 / pen.unit);
    if (!this.touched && this.playing) for (const k of [0, 0.5]) pen.spot(x, y, r * 2.2, (this.t * 0.7 + k) % 1);
    pen.disc(x, y, r * (this.held === key ? 1.15 : 1), { fill: 'player' });
    const share = shareOf(drag, n[key]), up = share <= 0.98 ? 1 : -1, [ax, ay] = drag.at!(numbersOf(this.step, this.t, { ...n, [key]: valueAt(drag, share + 0.02 * up) }));
    const turn = Math.atan2((ay - y) * up, (ax - x) * up);
    for (const way of [0, Math.PI]) pen.at(x, y, { turn: turn + way }, () => pen.line([[r * 0.3, r * 0.34], [r * 0.62, 0], [r * 0.3, -r * 0.34]], '#5a3c00', { width: 0.09 }));
  }

  /** Labels and knobs over the 3D picture. */
  private overlay(): void {
    const { picture, stage, labels, knobs } = this.scene!;
    labels.sync(picture.viz.labels, stage);
    for (const { on, el } of knobs) {
      const { x, y, z } = stage.project(picture.spot(on), this.point);
      el.hidden = z > 1;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }
  private readonly point = new Vector3();
  /** Where a knob is on the screen for some values of its drag. The picture stands at the last one afterwards. */
  private stops({ key, on }: SceneKnob, values: number[]): Stop[] {
    const { picture, stage } = this.scene!;
    return values.map((value) => {
      picture.show(this.t, numbersOf(this.step, this.t, { ...this.dragged, [key]: value }));
      const { x, y } = stage.project(picture.spot(on), this.point);
      return { value, x, y };
    });
  }
  /** Turns the arrows of a knob along its way. */
  private aim(knob: SceneKnob, n: Numbers): void {
    const drag = this.step.drag![knob.key], value = n[knob.key], share = shareOf(drag, value), [a, b] = this.stops(knob, [Math.max(0, share - 0.02), Math.min(1, share + 0.02)].map((k) => valueAt(drag, k)));
    knob.el.style.setProperty('--turn', `${Math.atan2(b.y - a.y, b.x - a.x).toFixed(3)}rad`);
    knob.aimed = value;
    this.scene!.picture.show(this.t, n);
  }
  private sceneKnob(key: string, on: string): SceneKnob {
    const el = h('div', { class: 'lesson-knob', 'aria-hidden': 'true' }, h('i'), h('b', {}, '‹\u2009›')), knob = { key, on, el, aimed: NaN };
    let way: Stop[] = [], slipX = 0, slipY = 0, box = el.getBoundingClientRect();
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.scene) return;
      const drag = this.step.drag![key], now = numbersOf(this.step, this.t, this.dragged)[key];
      box = this.picture.getBoundingClientRect();
      // Its whole way as seen from here; while it is held, the view cannot turn.
      way = this.stops(knob, Array.from({ length: 65 }, (_, i) => valueAt(drag, i / 64)));
      const [at] = this.stops(knob, [now]);
      slipX = at.x - (e.clientX - box.left);
      slipY = at.y - (e.clientY - box.top);
      el.setPointerCapture(e.pointerId);
      el.classList.add('held');
      this.drag(key, now);
    });
    el.addEventListener('pointermove', (e) => { if (el.classList.contains('held')) this.drag(key, nearest(way, e.clientX - box.left + slipX, e.clientY - box.top + slipY)); });
    for (const end of ['pointerup', 'pointercancel']) el.addEventListener(end, () => el.classList.remove('held'));
    return knob;
  }

  private async openScene(step: Step): Promise<void> {
    const wait = h('p', { class: 'lesson-wait', role: 'status' }, 'Setting up the picture');
    this.picture.append(wait);
    try {
      const [mj, stage] = await Promise.all([loadMujoco(), this.host.borrow()]);
      if (this.closed || this.step !== step || !stage) return;
      this.borrowed = true;
      const picture = new ScenePicture(mj, step.scene!), labels = new Labels(), { camera, mat } = step.scene!;
      const knobs = Object.entries(step.drag ?? {}).flatMap(([key, { on }]) => (on === undefined ? [] : [this.sceneKnob(key, on)]));
      this.scene = { picture, stage, labels, knobs, drawn: false };
      picture.show(this.t, numbersOf(step, this.t, this.dragged));
      stage.show(this.picture, { root: picture.viz.root, camera, mat, levelColor: this.host.color, background: null });
      stage.canvas.setAttribute('role', 'img');
      stage.canvas.setAttribute('aria-label', step.alt);
      stage.measure(picture.viz.root, []);
      this.picture.append(labels.el, ...knobs.map((k) => k.el));
      await stage.prepare();
      if (this.closed || this.scene?.picture !== picture) return;
      this.draw();
      this.scene.drawn = true; // before `prepare` is done, the stage draws nothing
    } catch (error) {
      console.warn(error);
      wait.textContent = 'This picture could not be drawn here.';
      return;
    } finally {
      if (this.scene || this.closed || this.step !== step) wait.remove();
    }
  }
  private dropScene(): void {
    this.picture.querySelectorAll('.lesson-wait').forEach((x) => x.remove());
    if (!this.scene) return;
    const { stage, picture, labels, knobs } = this.scene;
    this.scene = undefined;
    stage.clear();
    labels.el.remove();
    for (const { el } of knobs) el.remove();
    picture.dispose();
  }

  // Input

  private key(e: KeyboardEvent): void {
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const { code } = e, onSlider = (e.target as Element).matches?.('input[type=range]'), nudge = Object.keys(this.step.drag ?? {})[0];
    if (code === 'ArrowRight' && !onSlider) this.at < this.lesson.steps.length - 1 && !e.repeat && this.go(this.at + 1);
    else if (code === 'ArrowLeft' && !onSlider) !e.repeat && this.go(this.at - 1);
    else if ((code === 'ArrowUp' || code === 'ArrowDown') && !onSlider && nudge) {
      const drag = this.step.drag![nudge], { min, max, step, log } = drag, way = log ? Math.log(1.1) / Math.log(max / min) : (step ?? 0) / (max - min);
      this.drag(nudge, valueAt(drag, shareOf(drag, numbersOf(this.step, this.t, this.dragged)[nudge]) + (code === 'ArrowUp' ? 1 : -1) * Math.max(way, 1 / 25)));
    } else if (code === 'KeyP' && !e.repeat) this.play(!this.playing);
    else if ((code === 'Enter' || code === 'Space') && e.repeat) { /* a held key must not run through the lesson */ }
    else if ((code === 'Enter' || code === 'Space') && !(e.target as Element).matches?.('button, input')) this.forward();
    else return;
    e.preventDefault();
  }
  private listenToPointer(signal: AbortSignal): void {
    let start: { x: number; y: number; id: number } | undefined;
    const dragsPicture = (e: PointerEvent) => this.step.drag !== undefined && this.step.scene === undefined && e.target === this.canvas;
    this.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target as Element).closest('button, input, label')) return;
      if (dragsPicture(e)) {
        this.held = this.nearestKnob(e);
        this.canvas.setPointerCapture(e.pointerId);
        if (this.held) this.pull(this.held, e, true);
      } else if (e.pointerType !== 'mouse' && !(this.scene && this.picture.contains(e.target as Element))) start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    }, { signal });
    this.el.addEventListener('pointermove', (e) => { if (this.held) this.pull(this.held, e); }, { signal });
    const end = (e: PointerEvent) => {
      if (this.held) {
        this.held = undefined;
        this.draw();
      }
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      start = undefined;
      if (e.type !== 'pointerup' || Math.abs(dx) < SWIPE || Math.abs(dx) < 1.4 * Math.abs(dy)) return;
      if (dx > 0) this.go(this.at - 1);
      else if (this.at < this.lesson.steps.length - 1) this.go(this.at + 1);
    };
    this.el.addEventListener('pointerup', end, { signal });
    this.el.addEventListener('pointercancel', end, { signal });
  }
  private distance(key: string, value: number, x: number, y: number): number {
    const [ax, ay] = this.step.drag![key].at!(numbersOf(this.step, this.t, { ...this.dragged, [key]: value }));
    return Math.hypot(ax - x, ay - y);
  }
  private nearestKnob(e: PointerEvent): string | undefined {
    const [x, y] = this.pen.point(e.offsetX, e.offsetY), n = numbersOf(this.step, this.t, this.dragged);
    const keys = Object.entries(this.step.drag!).filter(([, d]) => d.at).map(([key]) => ({ key, off: this.distance(key, n[key], x, y) }));
    return keys.sort((a, b) => a.off - b.off)[0]?.key;
  }
  private slip = { x: 0, y: 0 };
  /** Moves a knob along its way to the place nearest to the pointer. Any place in the picture will do to start. */
  private pull(key: string, e: PointerEvent, first = false): void {
    const drag = this.step.drag![key], { at } = drag, box = this.canvas.getBoundingClientRect(), [px, py] = this.pen.point(e.clientX - box.left, e.clientY - box.top);
    if (first) {
      const [x, y] = at!(numbersOf(this.step, this.t, this.dragged)), near = Math.hypot(x - px, y - py) * this.pen.unit < REACH;
      this.slip = near ? { x: x - px, y: y - py } : { x: 0, y: 0 };
      if (near) return this.drag(key, numbersOf(this.step, this.t, this.dragged)[key]);
    }
    const x = px + this.slip.x, y = py + this.slip.y;
    let best = 0, off = Infinity, span = 1 / 48; // shares of its way
    for (let i = 0; i <= 48; i++) {
      const d = this.distance(key, valueAt(drag, i * span), x, y);
      if (d < off) [best, off] = [i * span, d];
    }
    for (; span > 1 / 2000; span /= 2) for (const share of [best - span, best + span]) {
      if (share < 0 || share > 1) continue;
      const d = this.distance(key, valueAt(drag, share), x, y);
      if (d < off) [best, off] = [share, d];
    }
    this.drag(key, valueAt(drag, best));
  }
}

/** The value whose place on the way is nearest to a point, also between two stops. */
function nearest(way: Stop[], x: number, y: number): number {
  let best = way[0].value, off = Infinity;
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1], b = way[i], dx = b.x - a.x, dy = b.y - a.y, long = dx * dx + dy * dy;
    const k = long > 0 ? Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / long)) : 0, d = Math.hypot(a.x + dx * k - x, a.y + dy * k - y);
    if (d < off) [best, off] = [a.value + (b.value - a.value) * k, d];
  }
  return best;
}
