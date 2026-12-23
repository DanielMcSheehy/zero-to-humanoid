import './play.css';
import { Group, Vector3 } from 'three';
import { loadFiles, Session } from '../core/session.ts';
import type { SessionEvents } from '../core/session.ts';
import type { AnyChallenge } from '../core/challenge.ts';
import { loadMujoco } from '../core/mujoco.ts';
import { lessonById, lessons } from '../curriculum/index.ts';
import type { Lesson } from '../lesson/lesson.ts';
import { hasLesson, isBuilt, loadChallenge, loadLesson } from '../packs/registry.ts';
import { LEVEL_COLOR, css } from '../viz/palette.ts';
import { Hands, Keys } from './controls-keys.ts';
import type { KeyAction } from './controls-keys.ts';
import { Panel } from './controls.ts';
import { h, reducedMotion } from './dom.ts';
import { sentence } from './formula-view.ts';
import type { Mounted } from './dom.ts';
import { Confetti } from './hud-confetti.ts';
import { Text, icon } from './hud-parts.ts';
import type { IconName } from './hud-parts.ts';
import { Labels, Readouts } from './hud.ts';
import { FINALE, LAYERS } from './layers.ts';
import { Pointer } from './pointer.ts';
import { saves } from './saves.ts';
import { playSound } from './sound.ts';
import { Strip } from './strip.ts';
import type { Stage } from './stage.ts';

const LONGEST_FRAME = 0.05; // seconds caught up after a hitch
const STEP_BUDGET_MS = 28; // slow machines get slow motion, not a frozen page
const SLOW = 0.25;
const TELL_MS = 4200, TELL_BESIDE_MS = 3000; // shorter above the caption of a solution, where it covers more
const CARD_DEAF_MS = 600; // a card appears where the player may still be pressing
/** Same limits as in play.css. */
const WIDE = matchMedia('(min-width: 860px) and (min-height: 521px)');
const LOW = matchMedia('(min-width: 600px) and (max-height: 520px)');

const debugging = () => /[?&]debug\b/.test(location.href);
const titleOf = (id: string) => lessonById.get(id)?.name ?? id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** The next challenge that can be played, in the suggested order, starting over after the last. */
function nextAfter(id: string): string | undefined {
  const at = lessonById.get(id)?.index;
  if (at === undefined) return undefined;
  for (let i = 1; i < lessons.length; i++) {
    const { id: next } = lessons[(at + i) % lessons.length];
    if (isBuilt(next)) return next;
  }
  return undefined;
}

/** Loads a challenge and lets the player play it. Its lesson comes first when `learn` asks for it, or when it is new to the player. */
export function mountPlay(host: HTMLElement, stage: Stage, id: string, learn = false): Mounted {
  const level = lessonById.get(id)?.level.n ?? 1;
  const levelColor = LEVEL_COLOR[level - 1];
  document.title = `${titleOf(id)} · Zero to Humanoid`;
  let open = true, game: Game | undefined, tries = 0;
  let viewer: Mounted | undefined, loaded = () => {};
  /** Settles when the game has drawn its first picture, or will never do so. */
  const ready = new Promise<void>((done) => (loaded = done));
  const lesson = loadLesson(id).catch((error: unknown) => void console.warn(error)); // the game works without it

  const teach = async () => {
    const [spec, { openLesson }] = await Promise.all([lesson, import('./lesson.ts')]);
    if (!open || !spec || viewer) return;
    game?.rest(true);
    saves.markLearned(id);
    viewer = openLesson(spec, {
      title: titleOf(id),
      color: levelColor,
      borrow: async () => {
        await ready;
        return game && stage;
      },
      giveBack: () => { if (open) game?.present(); },
      closed: () => {
        viewer = undefined;
        // The address of the lesson becomes the one of the game, without another visit.
        if (location.hash.startsWith('#/learn/')) history.replaceState(history.state, '', `#/play/${id}`);
        game?.rest(false);
      },
    });
  };
  const showLesson = () => void teach().catch((error: unknown) => console.warn(error));
  if (hasLesson(id) && (learn || (saves.lessons && !saves.learned(id)))) showLesson();

  const load = async () => {
    host.replaceChildren(h('main', { class: 'notice loading', style: `--level: ${css(levelColor)}`, 'aria-busy': 'true' }, h('i', { class: 'spinner' }), h('h1', {}, titleOf(id)), h('p', {}, 'Setting up the workbench')));
    try {
      const [mj, challenge, spec] = await Promise.all([loadMujoco(), loadChallenge(id), lesson]);
      const files = await loadFiles(challenge);
      if (!open) return;
      game = new Game(host, stage, id, level, challenge, broken, (events) => new Session(mj, challenge, files, events), spec ?? undefined, showLesson, loaded);
      game.rest(viewer !== undefined);
    } catch (error) {
      if (open) broken(error);
    }
  };
  const broken = (error: unknown) => {
    console.error(error);
    game?.dispose();
    game = undefined;
    loaded();
    // Some browsers remember a failed module download, so the second try loads the whole page again.
    document.documentElement.dataset.ready = 'notice';
    const retry = () => (tries++ === 0 ? void load() : location.reload());
    host.replaceChildren(h('main', { class: 'notice', role: 'alert' },
      h('h1', {}, 'This one did not start'), h('p', {}, 'Check your connection and try again.'),
      h('div', {}, h('button', { type: 'button', onclick: retry }, 'Try again'), h('a', { class: 'quiet', href: '#/' }, 'Back to the menu'))));
  };
  void load();
  return {
    dispose() {
      open = false;
      viewer?.dispose();
      game?.dispose();
    },
  };
}

function tool(name: IconName, label: string, key: string, onclick: () => void): HTMLButtonElement {
  return h('button', { type: 'button', class: 'tool', 'aria-label': label, title: `${label} (${key})`, onclick }, icon(name));
}

class Game implements Mounted {
  private readonly stage: Stage;
  private readonly id: string;
  private readonly level: number;
  private readonly challenge: AnyChallenge;
  private readonly next: string | undefined;
  private readonly onBroken: (error: unknown) => void;
  private readonly abort = new AbortController();
  private readonly root = new Group();
  /** Where the followed body started. */
  private readonly home = new Vector3();

  private readonly session: Session;
  private readonly hands: Hands;
  private readonly keys: Keys;
  private readonly pointer: Pointer;
  private readonly panel: Panel;
  private readonly labels = new Labels();
  private readonly readouts = new Readouts();
  private readonly resizer = new ResizeObserver(() => this.fit());
  private confetti: Confetti | undefined;
  private inspector: Mounted | undefined;

  private readonly el: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly done = h('span', { class: 'goal-done' });
  private readonly bar = h('i', { class: 'progress-fill' });
  private readonly percent = new Text();
  private readonly deck = h('div', { class: 'deck' });
  private readonly result = h('section', { class: 'result', role: 'status', hidden: true });
  /** The control that had the keyboard focus before a card took its place. */
  private returnTo: HTMLElement | undefined;
  private cardOpens = 0;
  /** The last press of a mouse or finger started on the card, after it opened. */
  private cardPressed = false;
  private readonly told = h('p', { class: 'told', role: 'status', hidden: true });
  private readonly toldText = new Text();
  private readonly caption = h('div', { class: 'caption', role: 'status', hidden: true });
  private readonly captionText = new Text();
  private readonly hintBox = h('div', { class: 'hint-box', role: 'status', hidden: true });
  private readonly hintButton: HTMLButtonElement;
  private readonly solveButton: HTMLButtonElement;
  private readonly graphButton: HTMLButtonElement;
  private readonly side = h('section', { class: 'side', 'aria-label': 'ROS 2 graph', hidden: true });
  private readonly pauseButton: HTMLButtonElement;
  private readonly slowButton: HTMLButtonElement;
  private readonly muteButton: HTMLButtonElement;
  private readonly lostNote = h('div', { class: 'told lost', role: 'alert', hidden: true }, 'The 3D picture is gone.', h('button', { type: 'button', onclick: () => location.reload() }, 'Reload'));
  private readonly pausedNote = h('button', { type: 'button', class: 'paused', hidden: true, onclick: () => this.pause(false) }, icon('play'), 'Paused');
  private readonly debug: HTMLElement | undefined;

  private raf = 0;
  private last = 0;
  private debt = 0;
  private paused = false;
  private slow = false;
  private hint = -1;
  private solving = false;
  private progress = -1;
  private saidUntil = 0;
  private hasRos = false;
  /** A lesson covers the game. */
  private resting = false;
  private readonly lesson: Lesson | undefined;
  private readonly strip: Strip | undefined;
  /** How far down the strip has reached, at this width of the page. */
  private readonly roof = { low: 0, width: 0 };
  private readonly learn: () => void;
  /** What the lesson says about this win, with the numbers of its last moment. */
  private because = '';
  private timer = 0;
  private crashes = 0;
  private lastCrash = 0;
  private readonly cost = { step: 0, sync: 0, render: 0, frame: 16.7 };

  constructor(host: HTMLElement, stage: Stage, id: string, level: number, challenge: AnyChallenge, onBroken: (error: unknown) => void,
    create: (events: SessionEvents) => Session, lesson: Lesson | undefined, learn: () => void, loaded: () => void) {
    const levelColor = LEVEL_COLOR[level - 1];
    this.stage = stage;
    this.id = id;
    this.level = level;
    this.challenge = challenge;
    this.onBroken = onBroken;
    this.lesson = lesson;
    this.strip = lesson && new Strip(lesson);
    this.learn = learn;
    this.next = nextAfter(id);
    let ready = false; // the first onStart comes from inside the constructor of Session
    this.session = create({
      onStart: () => { if (ready) this.attach(); },
      onTell: (text) => { if (!ready || this.session.state === 'playing') this.tell(text); },
      onSfx: playSound,
      onPass: (assisted) => this.passed(assisted),
      onFail: (reason) => this.failed(reason),
      onSolutionEnd: () => this.solutionEnded(),
    });
    const { signal } = this.abort;
    this.hands = new Hands(this.session.controls, () => {
      if (!this.session.solving) return;
      this.session.stopSolution();
      this.tell('Your turn now');
    });
    this.keys = new Keys(this.gameKeys(), signal);
    this.pointer = new Pointer(stage, this.hands, signal);
    this.panel = new Panel({
      sim: this.session.sim, hands: this.hands, keys: this.keys, camera: stage.camera,
      reach: () => stage.camera.position.distanceTo(stage.orbit.target) * 0.6,
      point: (control, body, ms) => this.pointer.point(control, body, ms),
      tell: (text) => this.tell(text),
    });

    this.hintButton = h('button', { type: 'button', class: 'helper', onclick: () => this.showHint() }, icon('hint'), h('span', {}, 'Hint'), this.shellKey('H'));
    this.solveButton = h('button', { type: 'button', class: 'helper', onclick: () => this.toggleSolution() }, icon('solution'), h('span', {}, 'Show solution'), this.shellKey('S'));
    this.graphButton = h('button', { type: 'button', class: 'helper', hidden: true, 'aria-expanded': 'false', onclick: () => this.toggleInspector() }, icon('graph'), h('span', {}, 'ROS 2'));
    this.pauseButton = tool('pause', 'Pause', 'P', () => this.pause());
    this.slowButton = tool('slow', 'Slow motion', 'L', () => this.setSlow());
    this.muteButton = tool('sound', 'Mute', 'M', () => this.mute());
    this.goal = h('section', { class: 'goal' },
      h('p', { class: 'goal-name' }, titleOf(id), this.done),
      h('p', { class: 'goal-hook' }, challenge.hook),
      h('h1', {}, challenge.goal),
      h('div', { class: 'progress' }, h('div', { class: 'progress-bar', 'aria-hidden': 'true' }, this.bar), h('span', { class: 'progress-text' }, h('span', { class: 'sr-only' }, 'Progress '), this.percent.node), this.strip?.toggle),
      this.strip?.el,
      challenge.simplified && h('details', { class: 'simplified' }, h('summary', {}, 'Simplified'), h('p', {}, challenge.simplified)));
    this.told.append(this.toldText.node);
    this.caption.append(h('b', {}, 'Solution'), h('span', {}, this.captionText.node));
    this.deck.append(this.panel.el, h('div', { class: 'helpers' }, lesson && h('button', { type: 'button', class: 'helper', onclick: learn }, icon('learn'), h('span', {}, 'Learn'), this.shellKey('I')), this.hintButton, this.solveButton, this.graphButton));
    this.el = h('main', { class: 'play', style: `--level: ${css(levelColor)}` },
      h('div', { class: 'scene' }, this.labels.el),
      this.goal,
      h('div', { class: 'bottom' }, h('div', { class: 'says' }, this.lostNote, this.pausedNote, this.told, this.hintBox, this.caption), this.deck, this.result),
      this.readouts.el,
      h('nav', { class: 'top', 'aria-label': 'Game' },
        h('a', { class: 'tool back', href: '#/', 'aria-label': 'Menu', title: 'Menu (Esc)' }, icon('back'), h('span', {}, 'Menu')),
        h('div', { class: 'tools' }, this.slowButton, this.pauseButton, tool('reset', 'Start again', 'R', () => this.reset()), tool('view', 'Reset the view', 'V', () => stage.resetCamera()), this.muteButton,
          this.next !== undefined && tool('next', 'Next challenge', 'N', () => this.goNext()))),
      this.side);
    if (debugging()) {
      this.debug = h('pre', { class: 'debug' });
      this.el.append(this.debug);
      (window as { zth?: unknown }).zth = { session: this.session, stage };
    }
    // The loading screen stays on top until the first picture is ready.
    const loading = [...host.childNodes];
    host.append(this.el);

    this.keys.focused.set(stage.canvas, this.cameraKeys());
    this.root.add(this.pointer.outlines);

    this.el.addEventListener('mousedown', (e) => {
      // The mouse never moves the keyboard focus, so Space and the arrows keep driving the challenge.
      if (!(e.target as Element).closest('.side')) e.preventDefault();
    }, { signal });
    this.el.addEventListener('pointerdown', (e) => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && !(e.target as Element).closest('.side')) active.blur();
      this.el.classList.add('started');
      this.cardPressed = this.result.contains(e.target as Element) && performance.now() > this.cardOpens;
    }, { signal });
    this.result.addEventListener('click', (e) => {
      const byKey = e.detail === 0;
      if (byKey ? performance.now() > this.cardOpens : this.cardPressed) return;
      e.preventDefault();
      e.stopPropagation();
    }, { signal, capture: true });
    this.el.addEventListener('click', (e) => { if ((e.target as Element).closest('.tool, .helper, .result button, .result a')) playSound('tap'); }, { signal });
    addEventListener('keydown', () => this.el.classList.add('started', 'by-keys'), { signal });
    addEventListener('blur', () => this.letGo(), { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.letGo(); }, { signal });
    for (const query of [WIDE, LOW]) query.addEventListener('change', () => this.fit(), { signal });
    for (const box of [this.el, ...(this.strip ? [this.strip.el] : []), this.goal, this.deck, this.result, this.readouts.el, this.side, this.caption, this.hintBox]) this.resizer.observe(box);
    this.abort.signal.addEventListener('abort', saves.onChange(() => this.showSaved()));

    ready = true;
    this.attach();
    this.session.frame();
    this.present();
    this.showSaved();
    // Paper without a size, only to have its shaders ready: a win must not stutter.
    if (!reducedMotion()) this.confetti = new Confetti(this.root, new Vector3(), 0);
    void stage.prepare().then(() => {
      if (signal.aborted) return;
      for (const node of loading) node.remove();
      this.raf = requestAnimationFrame((now) => {
        this.last = now;
        this.frame(now);
        this.confetti?.dispose();
        this.confetti = undefined;
        document.documentElement.dataset.ready = 'play';
        loaded();
      });
    });
  }

  /** Puts the scene of the game on the stage, at first and after a lesson has used it. */
  present(): void {
    const { stage, challenge, session: { followed } } = this, { canvas } = stage;
    stage.show(this.el.querySelector<HTMLElement>('.scene')!, { root: this.root, camera: challenge.camera, mat: challenge.mat ?? { size: [2.4, 1.6] }, levelColor: LEVEL_COLOR[this.level - 1] });
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '3D scene. Arrow keys turn the view, plus and minus zoom.');
    stage.measure(this.session.viz.root, this.handleCorners());
    if (followed) stage.follow(followed.pos.x - this.home.x, followed.pos.y - this.home.y, Infinity);
    this.fit();
  }
  /** Stands still while a lesson is open. */
  rest(on: boolean): void {
    if (on) this.letGo();
    this.resting = on;
    this.debt = 0;
  }

  dispose(): void {
    this.abort.abort();
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    this.resizer.disconnect();
    this.readouts.dispose();
    this.inspector?.dispose();
    this.confetti?.dispose();
    this.pointer.dispose();
    this.stage.clear();
    this.session.dispose();
    delete (window as { zth?: unknown }).zth;
  }

  /** Connects the page to a fresh attempt: its visuals, plots and ROS graph are new objects. */
  private attach(): void {
    const { session } = this;
    this.root.add(session.viz.root);
    this.pointer.use(session);
    if (session.followed) {
      this.home.copy(session.followed.pos);
      this.stage.follow(0, 0, Infinity);
    }
    this.readouts.use(session.hud);
    this.confetti?.dispose();
    this.confetti = undefined;
    clearTimeout(this.timer);
    this.showResult();
    this.syncRos();
    if (this.inspector) this.openInspector();
  }

  /** How far the player can move the handles in the scene. */
  private handleCorners(): Vector3[] {
    const corners: Vector3[] = [];
    for (const { spec, value } of Object.values(this.session.controls.live)) {
      if (spec.type !== 'handle') continue;
      const { x, y, z } = spec, at = value as Vector3;
      for (let k = 0; k < 8; k++) corners.push(new Vector3(x?.[k & 1] ?? at.x, y?.[(k >> 1) & 1] ?? at.y, z?.[k >> 2] ?? at.z));
    }
    return corners;
  }

  private readonly frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const real = Math.max(0, now - this.last) / 1000, dt = Math.min(real, LONGEST_FRAME), { session, stage, cost } = this;
    this.last = now;
    if (this.resting) return;
    const t0 = performance.now();
    try {
      this.hands.update(dt);
      if (!this.paused && !stage.lost) {
        this.debt += dt * (this.slow ? SLOW : 1);
        while (this.debt >= session.sim.dt) {
          this.debt -= session.sim.dt;
          session.step();
          if (performance.now() - t0 > STEP_BUDGET_MS) this.debt = 0;
        }
      } else if (session.controls.rebuildNeeded) session.step(); // shows the changed machine at once
      const t1 = performance.now();
      session.frame();
      if (this.confetti && !this.confetti.move(dt)) {
        this.confetti.dispose();
        this.confetti = undefined;
      }
      this.pointer.frame();
      const { followed } = session;
      // The view rests while something is dragged: its target must not slide away, nor a dragged robot run away from its own camera.
      stage.still = this.pointer.holding;
      if (followed && !stage.still) stage.follow(followed.pos.x - this.home.x, followed.pos.y - this.home.y, real);
      const t2 = performance.now();
      stage.render();
      const t3 = performance.now();
      this.labels.sync(session.viz.labels, stage);
      this.syncPage(now);
      if (this.debug) {
        const t4 = performance.now();
        cost.step += (t1 - t0 - cost.step) * 0.05;
        cost.sync += (t2 - t1 + t4 - t3 - cost.sync) * 0.05;
        cost.render += (t3 - t2 - cost.render) * 0.05;
        cost.frame += (real * 1000 - cost.frame) * 0.05;
        this.showDebug();
      }
    } catch (error) {
      this.recover(error);
    }
  };

  /** The parts of the page that follow the session. Each writes only when something changed. */
  private syncPage(now: number): void {
    const { session } = this;
    this.panel.sync();
    this.readouts.draw(now);
    this.strip?.draw(now, this.numbers);
    const progress = Math.round(session.progress * 200) / 200;
    if (progress !== this.progress) {
      this.progress = progress;
      this.bar.style.transform = `scaleX(${progress})`;
      this.percent.set(`${Math.floor(progress * 100)}%`);
      this.goal.classList.toggle('full', progress === 1);
    }
    if (session.solving !== this.solving) {
      this.solving = session.solving;
      this.solveButton.replaceChildren(icon(this.solving ? 'stop' : 'solution'), h('span', {}, this.solving ? 'Stop' : 'Show solution'), this.solveButton.lastElementChild!);
      this.solveButton.classList.toggle('on', this.solving);
      this.el.classList.toggle('solving', this.solving);
    }
    // Both stay readable when they come at once: a message stands above the caption.
    const caption = session.solver?.caption ?? '';
    this.captionText.set(caption);
    if (!this.told.hidden && now > this.saidUntil) this.told.hidden = true;
    if (this.caption.hidden !== (caption === '')) this.caption.hidden = caption === '';
    const { lost } = this.stage;
    if (this.labels.el.hidden !== lost) this.lostNote.hidden = !(this.labels.el.hidden = lost);
    if ((session.ros !== undefined) !== this.hasRos) this.syncRos();
  }

  private recover(error: unknown): void {
    console.error(error);
    const now = performance.now();
    this.crashes = now - this.lastCrash < 8000 ? this.crashes + 1 : 1;
    this.lastCrash = now;
    if (this.crashes > 3) return this.onBroken(error);
    const helped = this.session.solving;
    try {
      this.reset();
    } catch (again) {
      return this.onBroken(again);
    }
    this.tell(helped ? 'The solution got stuck. Starting again.' : 'That was too much for the physics. Starting again.');
  }

  private readonly numbers = () => this.session.numbers();

  // Actions

  private gameKeys(): Map<string, KeyAction> {
    const on = (down: () => void): KeyAction => ({ down });
    return new Map([
      ['Escape', on(() => this.escape())], ['KeyR', on(() => this.reset())], ['KeyP', on(() => this.pause())], ['KeyH', on(() => this.showHint())],
      ['KeyS', on(() => this.toggleSolution())], ['KeyM', on(() => this.mute())], ['KeyN', on(() => this.goNext())],
      ['KeyL', on(() => this.setSlow())], ['KeyI', on(() => this.learn())], ['KeyV', on(() => this.stage.resetCamera())],
    ]);
  }
  /** What to press for an action of the game: with Shift when the challenge uses the letter itself. */
  private shellKey(letter: string): HTMLElement {
    return h('kbd', {}, this.keys.challenge.has(`Key${letter}`) ? `⇧ ${letter}` : letter);
  }
  private cameraKeys(): Map<string, KeyAction> {
    const turn = (yaw: number, pitch: number, zoom = 1): KeyAction => ({ down: () => this.stage.turn(yaw, pitch, zoom) });
    return new Map([
      ['ArrowLeft', turn(-0.2, 0)], ['ArrowRight', turn(0.2, 0)], ['ArrowUp', turn(0, -0.12)], ['ArrowDown', turn(0, 0.12)],
      ['Equal', turn(0, 0, 0.85)], ['NumpadAdd', turn(0, 0, 0.85)], ['Minus', turn(0, 0, 1.18)], ['NumpadSubtract', turn(0, 0, 1.18)],
    ]);
  }

  private escape(): void {
    if (this.inspector) this.closeInspector();
    else location.hash = '#/';
  }

  private goNext(): void {
    if (this.next !== undefined) location.hash = `#/play/${this.next}`;
  }

  /** Lets go of everything the player holds. A running solution keeps its own grip. */
  private letGo(): void {
    this.keys.releaseAll();
    this.hands.stopAll();
    this.pointer.release();
    if (!this.session.solving) this.session.controls.releaseAll();
  }

  private reset(): void {
    this.dropInputs();
    this.session.reset();
    this.told.hidden = true;
    this.pause(false);
  }

  /** A restart has already reset the controls: held keys must not act on the new attempt. */
  private dropInputs(): void {
    this.keys.forget();
    this.hands.stopAll();
    this.pointer.release();
    this.debt = 0;
  }

  private toggleSolution(): void {
    if (this.session.solving) {
      this.session.stopSolution();
      this.tell('Your turn now');
      return;
    }
    this.dropInputs();
    this.hintBox.hidden = this.told.hidden = true;
    this.pause(false);
    this.session.startSolution();
  }
  private solutionEnded(): void {
    if (this.session.state === 'passed' && this.result.hidden) this.celebrateSoon(250);
  }

  private showHint(): void {
    const { hints } = this.challenge, all = hints.filter((x): x is string => x !== undefined);
    this.hint = (this.hint + 1) % all.length;
    this.hintBox.replaceChildren(icon('hint'), h('p', {}, h('small', {}, all.length > 1 ? `Hint ${this.hint + 1} of ${all.length}` : 'Hint'), all[this.hint]),
      h('button', { type: 'button', class: 'close', 'aria-label': 'Close the hint', onclick: () => { this.hintBox.hidden = true; } }, icon('close')));
    this.hintBox.hidden = false;
  }

  private tell(text: string): void {
    this.toldText.set(text);
    this.told.hidden = false;
    this.saidUntil = performance.now() + (this.session.solving ? TELL_BESIDE_MS : TELL_MS);
  }

  private pause(on = !this.paused): void {
    if (on === this.paused) return;
    this.paused = on;
    this.debt = 0;
    this.pausedNote.hidden = !on;
    this.pauseButton.replaceChildren(icon(on ? 'play' : 'pause'));
    this.pauseButton.setAttribute('aria-label', on ? 'Go on' : 'Pause');
    this.pauseButton.classList.toggle('on', on);
  }
  private setSlow(): void {
    this.slow = !this.slow;
    this.slowButton.classList.toggle('on', this.slow);
    this.slowButton.setAttribute('aria-pressed', String(this.slow));
  }
  private mute(): void {
    saves.muted = !saves.muted;
  }
  private showSaved(): void {
    this.strip?.fold();
    this.muteButton.replaceChildren(icon(saves.muted ? 'muted' : 'sound'));
    this.muteButton.setAttribute('aria-label', saves.muted ? 'Sound on' : 'Mute');
    this.muteButton.classList.toggle('on', saves.muted);
    const by = saves.passed(this.id), helped = by === 'solution';
    this.done.hidden = !by;
    this.done.classList.toggle('helped', helped);
    this.done.replaceChildren(icon(helped ? 'hint' : 'check'), helped ? 'With help' : 'Solved');
  }

  // Results

  private failed(reason: string): void {
    playSound('fail');
    this.hintBox.hidden = this.told.hidden = true;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.showResult('fail',
      h('div', {}, h('h2', {}, 'Not yet'), h('p', {}, reason)),
      h('div', { class: 'result-buttons' },
        h('button', { type: 'button', class: 'main', onclick: () => this.reset() }, icon('reset'), 'Try again', this.shellKey('R')),
        h('button', { type: 'button', onclick: () => this.showHint() }, icon('hint'), 'Hint', this.shellKey('H')))), 500);
  }

  private passed(assisted: boolean): void {
    playSound('win');
    this.because = this.lesson?.won(this.session.numbers()) ?? '';
    this.told.hidden = true;
    saves.markPassed(this.id, assisted ? 'solution' : 'self');
    if (!reducedMotion()) {
      const { size } = this.challenge.mat ?? { size: [2.4, 1.6] as const };
      const center = this.stage.orbit.target.clone().setZ(0);
      const unit = Math.min(Math.max(...size) * 0.5, this.stage.camera.position.distanceTo(center) * 0.36);
      this.confetti = new Confetti(this.root, center, unit);
    }
    // A solution may have a last thing to say: then its end shows the card.
    this.celebrateSoon(assisted && this.session.solving ? 6000 : 1300);
  }

  private celebrateSoon(ms: number): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.showPassed(), ms);
  }
  private showPassed(): void {
    const { next, session: { assisted } } = this;
    // Every way out of here passes the reward first, see main.ts.
    const reward = saves.rewardWaits(this.level), retry = next === undefined || (assisted && !reward);
    this.hintBox.hidden = this.told.hidden = true;
    const again = h('button', { type: 'button', class: retry ? 'main' : '', onclick: () => this.reset() }, icon('reset'), assisted ? 'Try it yourself' : 'Play again', this.shellKey('R'));
    const go = next !== undefined && h('a', { class: retry ? '' : 'main', href: `#/play/${next}` }, icon(reward ? 'check' : 'next'),
      h('span', {}, reward ? `Add the ${LAYERS[this.level - 1][0].toLowerCase()} to your robot` : `Next: ${titleOf(next)}`), this.shellKey('N'));
    this.showResult('pass',
      h('div', {},
        h('h2', {}, icon('check'), assisted ? 'That is how it works' : this.id === FINALE ? 'From zero to humanoid!' : 'Solved!'),
        assisted && h('p', { class: 'result-note' }, 'You watched the solution. Now see if your hands can do it.'),
        this.because && h('p', {}, h('small', {}, 'Why it worked'), ...sentence(this.because, this.lesson!.symbols)),
        h('p', {}, h('small', {}, 'On a real robot'), this.challenge.why)),
      h('div', { class: 'result-buttons' }, ...(retry ? [again, go] : [go, again]), h('a', { href: '#/' }, icon('menu'), 'Menu')),
      h('button', { type: 'button', class: 'close', 'aria-label': 'Close and keep playing', onclick: () => this.showResult() }, icon('close')));
  }

  /**
   * Puts a card in the place of the controls, or brings the controls back. The keyboard focus goes along;
   * a mouse or a finger has already cleared it on pressing.
   */
  private showResult(kind?: 'pass' | 'fail', ...content: (Node | false)[]): void {
    const focused = document.activeElement, fromDeck = this.deck.contains(focused), fromCard = this.result.contains(focused);
    this.cardOpens = performance.now() + CARD_DEAF_MS;
    this.cardPressed = false;
    this.result.hidden = kind === undefined;
    this.deck.hidden = kind !== undefined;
    this.result.className = `result ${kind ?? ''}`;
    this.result.replaceChildren(...content.filter((x) => x !== false));
    if (kind && fromDeck) {
      this.returnTo = focused as HTMLElement;
      this.result.querySelector<HTMLElement>('.main')!.focus();
    } else if (!kind && fromCard) this.returnTo?.focus();
  }

  // ROS

  private syncRos(): void {
    this.hasRos = this.session.ros !== undefined;
    this.graphButton.hidden = !this.hasRos;
    if (!this.hasRos) this.closeInspector();
  }
  private toggleInspector(): void {
    if (this.inspector) this.closeInspector();
    else this.openInspector();
  }
  private openInspector(): void {
    const { ros } = this.session;
    this.inspector?.dispose();
    this.inspector = undefined;
    if (!ros) return;
    const body = h('div', { class: 'side-body' });
    this.side.replaceChildren(h('button', { type: 'button', class: 'close', 'aria-label': 'Close the ROS 2 panel', onclick: () => this.closeInspector() }, icon('close')), body);
    this.side.hidden = false;
    this.graphButton.setAttribute('aria-expanded', 'true');
    const waiting = (this.inspector = { dispose() {} });
    void import('./inspector.ts').then(({ mountInspector }) => {
      if (this.inspector === waiting) this.inspector = mountInspector(body, ros);
    }).catch((error: unknown) => {
      console.warn(error);
      this.closeInspector();
      this.tell('The ROS 2 panel did not load');
    });
  }
  private closeInspector(): void {
    this.inspector?.dispose();
    this.inspector = undefined;
    this.side.hidden = true;
    this.side.replaceChildren();
    this.graphButton.setAttribute('aria-expanded', 'false');
  }

  /** Tells the stage which edges are covered by panels, so that the action stays in the open. */
  private fit(): void {
    const { stage, el: { clientWidth: width, clientHeight: height }, goal, side, readouts: { el: readouts } } = this;
    // Unlike getBoundingClientRect, offsets leave out the slide of a message or card that is just appearing.
    const under = (el: HTMLElement) => height - (el.offsetParent as HTMLElement).offsetTop - el.offsetTop;
    const card = this.result.hidden ? this.deck : this.result;
    const beside = side.hidden ? 0 : width - side.offsetLeft;
    if (LOW.matches) {
      const column = (card.offsetParent as HTMLElement).offsetLeft;
      stage.setInsets(8, Math.max(beside, width - column), 8, goal.offsetLeft + goal.offsetWidth);
      return;
    }
    const sheet = !WIDE.matches && !side.hidden, above = readouts.offsetParent ? readouts : goal;
    // The strip may get a line longer and shorter with its words. The view goes down for it once, not to and fro.
    const strip = this.strip?.outside ? this.strip.el.getBoundingClientRect().bottom + 4 : 0, { roof } = this;
    roof.low = strip && roof.width === width ? Math.max(roof.low, strip) : strip;
    roof.width = width;
    const top = WIDE.matches ? Math.max(64, roof.low) : above.offsetTop + above.offsetHeight, right = WIDE.matches ? beside : 0;
    stage.setInsets(top, right, sheet ? height - side.offsetTop : under(card) + 6, 0);
    // The hint is above the caption. They move the view only when they would cover the mat; a short `told` never does.
    const line = [this.hintBox, this.caption].find((el) => !el.hidden);
    if (line && !sheet && stage.matBottom() > height - under(line)) stage.setInsets(top, right, under(line), 0);
  }

  private showDebug(): void {
    const { cost, stage: { renderer, width, height } } = this, { memory, render } = renderer.info;
    this.debug!.textContent = `step ${cost.step.toFixed(2)}  sync ${cost.sync.toFixed(2)}  render ${cost.render.toFixed(2)} ms\nframe ${cost.frame.toFixed(1)} ms  ${width}x${height} @${renderer.getPixelRatio().toFixed(2)}\ncalls ${render.calls}  tris ${render.triangles}\ngeometries ${memory.geometries}  textures ${memory.textures}`;
  }
}
