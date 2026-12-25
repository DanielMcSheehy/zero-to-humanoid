import './tokens.css';
import './menu.css';
import { extraById, extras, lessonById, lessons, lessonsOf, levels } from '../curriculum/index.ts';
import type { Extra, Lesson, Level } from '../curriculum/index.ts';
import { hasLesson, isBuilt } from '../packs/registry.ts';
import { EXTRA_COLOR, LEVEL_COLOR, css } from '../viz/palette.ts';
import { h, reducedMotion } from './dom.ts';
import type { Mounted } from './dom.ts';
import { FINALE, LAYERS } from './layers.ts';
import type { RobotView } from './robot.ts';
import { saves } from './saves.ts';
import { playSound } from './sound.ts';
import type { Stage } from './stage.ts';

type State = 'coming' | 'ready' | 'passed' | 'helped' | 'lesson' | 'seen';
const STATE_TEXT: Record<State, string> = {
  coming: 'Coming later',
  ready: 'Ready to play',
  passed: 'Passed',
  helped: 'Passed with the solution',
  lesson: 'A lesson without a game',
  seen: 'Lesson seen',
};

const MARK = { ready: 'play', passed: 'check', helped: 'bulb', lesson: 'book', seen: 'check' } as const;

/** Filled shapes in a 24 x 24 box. They differ in outline, so a state never depends on colour. */
const ICONS = {
  play: 'M8 5.2v13.6a1 1 0 0 0 1.5.9l11-6.8a1 1 0 0 0 0-1.8l-11-6.8A1 1 0 0 0 8 5.2z',
  check: 'M9.6 18.9 3.4 12.7l2.4-2.4 3.8 3.8 8.6-8.6 2.4 2.4z',
  book: 'M11 6.6C9.4 5.3 7 4.7 3.5 4.8A.9.9 0 0 0 2.6 5.7v12a.9.9 0 0 0 .9.9c3.3-.1 5.7.4 7.5 1.8zM13 6.6c1.6-1.3 4-1.9 7.5-1.8a.9.9 0 0 1 .9.9v12a.9.9 0 0 1-.9.9c-3.3-.1-5.7.4-7.5 1.8z',
  bulb: 'M12 2a7 7 0 0 0-4.2 12.6c.7.5 1.2 1.3 1.2 2.1V17h6v-.3c0-.8.5-1.6 1.2-2.1A7 7 0 0 0 12 2zM9 18.5h6V20a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z',
  graph: 'M6.5 2.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM18 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM6.5 14.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM8.8 6.2l8 4-1 2-8-4zM7.8 15.8l8-4 1 2-8 4z',
  sound: 'M4 9v6h4l5 4.5v-15L8 9zM15.5 8.2v7.6a4.5 4.5 0 0 0 0-7.6zM15.5 3.8v2.1a7 7 0 0 1 0 12.2v2.1a9 9 0 0 0 0-16.4z',
  mute: 'M4 9v6h4l5 4.5v-15L8 9zM22 9.6 20.4 8 18 10.4 15.6 8 14 9.6l2.4 2.4-2.4 2.4 1.6 1.6 2.4-2.4 2.4 2.4 1.6-1.6-2.4-2.4z',
} as const;

function icon(name: keyof typeof ICONS): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

const styleOf = (color: number) => `--level: ${css(color)}`, colorOf = (level: number) => styleOf(LEVEL_COLOR[level - 1]);
const layersOn = () => new Set(levels.filter((l) => saves.levelDone(l.n)).map((l) => l.n));
const countPassed = (ids: readonly { id: string }[]) => ids.reduce((n, l) => n + (saves.passed(l.id) ? 1 : 0), 0);
const stateOf = (id: string): State => {
  const by = saves.passed(id);
  if (by) return by === 'self' ? 'passed' : 'helped';
  return isBuilt(id) ? 'ready' : !extraById.has(id) ? 'coming' : saves.learned(id) ? 'seen' : 'lesson';
};
/** The first one still open, then the first one worth another try without help. */
const suggested = () => lessons.find((l) => stateOf(l.id) === 'ready') ?? lessons.find((l) => stateOf(l.id) === 'helped' && isBuilt(l.id));

/** The parts tray. `focusId` is a challenge to return to, or the number of a level. */
export function mountMenu(host: HTMLElement, openStage: () => Promise<Stage>, focusId?: string): Mounted {
  const quit = new AbortController(), { signal } = quit;
  const updates: (() => void)[] = [];
  const tiles = new Map<string, HTMLElement>();
  const headings = new Map<string, HTMLElement>();
  let next = suggested();

  // Parts

  const part = ({ id, name, lesson }: Lesson) => {
    const mark = h('span', { class: 'part-mark' }), note = h('span', { class: 'part-note' });
    const inside = [mark, h('span', { class: 'part-text' }, h('span', { class: 'part-name' }, name), note), h('span', { class: 'sr-only', id: `lesson-${id}` }, lesson)];
    const shared = { class: 'part', 'data-id': id, 'aria-describedby': `lesson-${id}` };
    // An unbuilt one has nothing to open, but can still be focused to see what it will teach.
    const el = isBuilt(id) || extraById.has(id) ? h('a', { ...shared, href: `#/${isBuilt(id) ? 'play' : 'learn'}/${id}` }, ...inside) : h('button', { ...shared, type: 'button', 'aria-disabled': 'true' }, ...inside);
    tiles.set(id, el);
    updates.push(() => {
      const state = stateOf(id), isNext = next?.id === id;
      el.dataset.state = state;
      el.toggleAttribute('data-next', isNext);
      el.setAttribute('aria-label', `${name}. ${STATE_TEXT[state]}${isNext ? '. Suggested next' : ''}`);
      mark.replaceChildren(...(state === 'coming' ? [] : [icon(MARK[state])]));
      note.textContent = isNext ? 'next' : state === 'coming' ? 'coming' : state === 'helped' ? 'with help' : '';
    });
    return h('li', {}, el, isBuilt(id) && hasLesson(id) && h('a', { class: 'part-learn', href: `#/learn/${id}`, 'aria-label': `Learn about ${name}` }, icon('book'), 'Learn'));
  };

  const count = (ids: readonly { id: string }[], className: string) => {
    const el = h('span', { class: className });
    updates.push(() => (el.textContent = `${countPassed(ids)} of ${ids.length}`));
    return el;
  };

  const tray = (level: Level) => {
    const heading = h('h2', { id: `level-${level.n}`, tabindex: -1 }, h('span', { class: 'sr-only' }, `Level ${level.n}: `), level.name);
    headings.set(String(level.n), heading);
    const layer = h('p', { class: 'tray-layer' });
    updates.push(() => (layer.textContent = `${saves.levelDone(level.n) ? 'On the robot' : 'Adds to the robot'}: ${LAYERS[level.n - 1][0].toLowerCase()}`));
    return h('section', { class: 'tray', style: colorOf(level.n), 'aria-labelledby': `level-${level.n}` },
      h('header', { class: 'tray-head' },
        h('span', { class: 'plate', 'aria-hidden': 'true' }, level.n),
        h('div', { class: 'tray-title' },
          heading,
          h('p', {}, level.tagline)),
        h('div', { class: 'tray-side' }, count(lessonsOf(level), 'tray-count'), layer)),
      level.why && h('p', { class: 'tray-why' }, level.why),
      ...level.sections.flatMap((section) => [
        section.title && h('h3', {}, section.title, count(section.lessons, 'section-count')),
        h('ul', { class: 'parts', 'aria-label': section.title || level.name }, ...section.lessons.map(part)),
      ]));
  };

  /** Lessons beside the levels: the same tray, but nothing in it counts for the robot. */
  const extraTray = (extra: Extra) => {
    const heading = h('h2', { id: `level-${extra.pack}`, tabindex: -1 }, h('span', { class: 'sr-only' }, 'Extra: '), extra.name);
    headings.set(extra.pack, heading);
    return h('section', { class: 'tray', style: styleOf(EXTRA_COLOR), 'aria-labelledby': `level-${extra.pack}` },
      h('header', { class: 'tray-head' },
        h('span', { class: 'plate', 'aria-hidden': 'true' }, icon('graph')),
        h('div', { class: 'tray-title' }, heading, h('p', {}, extra.tagline)),
        h('div', { class: 'tray-side' }, h('span', { class: 'tray-count' }, 'Extra lessons'), h('p', { class: 'tray-layer' }, 'Not counted in the 9 levels'))),
      extra.why && h('p', { class: 'tray-why' }, extra.why),
      h('ul', { class: 'parts', 'aria-label': extra.name }, ...extra.lessons.map(part)));
  };

  // Bench: robot, levels, progress

  const jump = (to: string) => (e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    history.replaceState(history.state, '', `#/level/${to}`); // no remount, unlike a real navigation
    goTo(to, reducedMotion() ? 'instant' : 'smooth');
  };
  const extraLink = ({ pack, name }: Extra) => h('li', {}, h('a', { class: 'layer', href: `#/level/${pack}`, style: styleOf(EXTRA_COLOR), 'aria-label': `Extra lessons: ${name}`, onclick: jump(pack) },
    h('span', { class: 'layer-number' }, icon('graph')), h('span', { class: 'layer-name' }, name), h('span', { class: 'layer-count' }, 'extra')));

  const overview = (level: Level) => {
    const ids = lessonsOf(level), fill = h('i'), figure = h('span', { class: 'layer-count', 'aria-hidden': 'true' });
    const el = h('a', { class: 'layer', href: `#/level/${level.n}`, style: colorOf(level.n), onclick: jump(String(level.n)) },
    h('span', { class: 'layer-number', 'aria-hidden': 'true' }, level.n), h('span', { class: 'layer-name' }, level.name), figure, h('span', { class: 'layer-bar', 'aria-hidden': 'true' }, fill));
    updates.push(() => {
      const n = countPassed(ids);
      el.toggleAttribute('data-done', n === ids.length);
      el.setAttribute('aria-label', `Level ${level.n}, ${level.name}: ${n} of ${ids.length} passed`);
      figure.replaceChildren(n === ids.length ? icon('check') : `${n}/${ids.length}`);
      fill.style.width = `${(100 * n) / ids.length}%`;
    });
    return h('li', {}, el);
  };

  const robotHost = h('div', { class: 'robot' });
  const totalFill = h('i'), totalText = h('p', { class: 'total-text' });
  const nextText = h('span'), nextLink = h('a', { class: 'next-button' }, icon('play'), nextText);
  const soundText = h('span'), soundIcon = h('span', { class: 'bench-tool-icon' });
  const sound = h('button', { class: 'bench-tool', type: 'button', onclick: () => (saves.muted = !saves.muted) }, soundIcon, soundText);
  const lessonsText = h('span');
  const lessonsButton = h('button', { class: 'bench-tool', type: 'button', onclick: () => (saves.lessons = !saves.lessons), title: 'Whether a lesson opens by itself before a new game' }, h('span', { class: 'bench-tool-icon' }, icon('book')), lessonsText);
  const resetButton = h('button', { class: 'bench-tool', type: 'button', onclick: () => askReset() }, 'Reset progress');
  const warning = h('p', { class: 'warning', role: 'status' });
  updates.push(() => {
    const n = countPassed(lessons), layers = layersOn().size;
    totalText.textContent = `${n} of ${lessons.length} challenges, ${layers} of ${levels.length} layers`;
    totalFill.style.width = `${(100 * n) / lessons.length}%`;
    nextLink.hidden = !next && layers < levels.length;
    if (layers === levels.length) {
      nextLink.href = `#/play/${FINALE}`;
      nextText.textContent = 'Walk your humanoid';
    } else if (next) {
      nextLink.href = `#/play/${next.id}`;
      nextText.textContent = `${n === 0 ? 'Start with' : saves.passed(next.id) ? 'Try alone' : 'Play next'}: ${next.name}`;
    }
    soundText.textContent = saves.muted ? 'Sound off' : 'Sound on';
    lessonsText.textContent = saves.lessons ? 'Lessons on' : 'Lessons off';
    soundIcon.replaceChildren(icon(saves.muted ? 'mute' : 'sound'));
    resetButton.disabled = n === 0;
    warning.textContent = saves.durable ? '' : 'This browser does not store your progress. It is lost when you close the page.';
  });

  const resetText = h('p', { id: 'reset-text' });
  const resetDialog = h('dialog', { class: 'reset', 'aria-labelledby': 'reset-title', 'aria-describedby': 'reset-text' },
    h('h2', { id: 'reset-title' }, 'Take the robot apart?'), resetText,
    h('form', { method: 'dialog' },
      h('button', { class: 'plain-button', value: 'keep', autofocus: true }, 'Keep my progress'),
      h('button', { class: 'danger-button', value: 'reset' }, 'Reset progress')));
  resetDialog.addEventListener('close', () => {
    if (resetDialog.returnValue !== 'reset') return;
    saves.reset();
    root.querySelector<HTMLElement>('h1')?.focus();
  });
  const askReset = () => {
    const n = countPassed(lessons);
    resetText.textContent = `This clears ${n === 1 ? 'the 1 challenge' : `all ${n} challenges`} you passed. You cannot undo it.`;
    resetDialog.returnValue = '';
    resetDialog.showModal();
  };

  // The slip: one line about the part under the pointer, the focus or the finger

  const slipState = h('p', { class: 'slip-state' }), slipName = h('p', { class: 'slip-name' }), slipLesson = h('p', { class: 'slip-lesson' });
  const slipPlay = h('a', { class: 'next-button' }, icon('play'), 'Play');
  const slipLearn = h('a', { class: 'slip-learn' }, icon('book'), 'Learn');
  const slipClose = h('button', { class: 'slip-close', type: 'button', 'aria-label': 'Close', onclick: () => hideSlip() }, '×');
  const slip = h('div', { class: 'slip', hidden: true }, slipState, slipName, slipLesson, h('div', { class: 'slip-buttons' }, slipPlay, slipLearn), slipClose);
  let slipId: string | undefined, slipTimer = 0;

  const showSlip = (id: string, touch: boolean) => {
    clearTimeout(slipTimer);
    const place = lessonById.get(id) ?? extraById.get(id), tile = tiles.get(id);
    if (!place || !tile) return;
    if (slipId && slipId !== id) tiles.get(slipId)?.removeAttribute('data-open');
    slipId = id;
    tile.setAttribute('data-open', '');
    const state = stateOf(id);
    slipState.textContent = state === 'helped' ? `${STATE_TEXT[state]}. Try it alone!` : next?.id === id ? 'Suggested next' : STATE_TEXT[state];
    slipName.textContent = place.name;
    slipLesson.textContent = `${place.lesson[0].toUpperCase()}${place.lesson.slice(1)}.`;
    slip.setAttribute('style', 'level' in place ? colorOf(place.level.n) : styleOf(EXTRA_COLOR));
    slip.hidden = false;
    slip.classList.toggle('is-sheet', touch);
    slipPlay.hidden = !touch || !isBuilt(id);
    slipClose.hidden = !touch;
    slipLearn.hidden = !touch || !hasLesson(id);
    slipLearn.href = `#/learn/${id}`;
    slipPlay.href = `#/play/${id}`;
    if (touch) return;
    const box = tile.getBoundingClientRect(), gap = 12, edge = 8;
    const above = box.top - slip.offsetHeight - gap;
    const left = Math.min(innerWidth - slip.offsetWidth - edge, Math.max(edge, box.left + box.width / 2 - slip.offsetWidth / 2));
    slip.classList.toggle('is-below', above < edge);
    slip.style.left = `${left}px`;
    slip.style.top = `${above < edge ? box.bottom + gap : above}px`;
    slip.style.setProperty('--tip', `${box.left + box.width / 2 - left}px`);
  };
  const hideSlip = () => {
    clearTimeout(slipTimer);
    if (slipId) tiles.get(slipId)?.removeAttribute('data-open');
    slipId = undefined;
    slip.hidden = true;
  };
  const tileAt = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>('.part') : null);
  /** Back to the focused part, if there is one, or away. */
  const leaveSlip = () => {
    clearTimeout(slipTimer);
    slipTimer = window.setTimeout(() => {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && focused.matches('.part:focus-visible')) showSlip(focused.dataset.id!, false);
      else hideSlip();
    }, 140);
  };

  // Page

  const smallPrint = h('p', { class: 'small-print' }, 'The physics comes from MuJoCo, a simulator that robot labs use. It runs in your browser. Tap “Simplified” in a challenge to read what it leaves out.',
    import.meta.env.PROD && h('a', { href: './licenses.txt' }, 'Licences'));

  const root = h('div', { class: 'menu' },
    h('header', { class: 'bench' },
      h('h1', { tabindex: -1 }, 'Zero to Humanoid'),
      h('p', { class: 'pitch' }, `Learn robotics by playing: ${lessons.length} small 3D games with real physics. Every level you finish adds a layer to your robot.`),
      h('div', { class: 'assembly' }, robotHost, h('nav', { 'aria-label': 'Levels' }, h('ol', { class: 'layers' }, ...levels.map(overview), ...extras.map(extraLink)))),
      h('div', { class: 'total' }, totalText, h('span', { class: 'total-bar', 'aria-hidden': 'true' }, totalFill)),
      nextLink,
      h('div', { class: 'bench-tools' }, sound, lessonsButton, resetButton),
      warning),
    h('main', { class: 'trays' }, h('p', { class: 'sr-only' }, 'Every challenge can be opened in any order. Arrow keys move between them.'), ...levels.map(tray), ...extras.map(extraTray), smallPrint),
    slip, resetDialog);

  const goTo = (id: string, behavior: ScrollBehavior) => {
    const el = tiles.get(id) ?? headings.get(id);
    if (!el) return;
    el.focus({ preventScroll: true });
    (el.closest('.part') ?? el.closest('.tray') ?? el).scrollIntoView({ behavior, block: el.closest('.part') ? 'center' : 'start' });
  };

  const trays = root.querySelector<HTMLElement>('.trays')!;
  trays.addEventListener('pointerover', (e) => {
    const tile = tileAt(e);
    if (e.pointerType !== 'touch' && tile) showSlip(tile.dataset.id!, false);
  });
  trays.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'touch' && tileAt(e)) leaveSlip();
  });
  trays.addEventListener('focusin', (e) => {
    const tile = tileAt(e);
    if (tile?.matches(':focus-visible')) showSlip(tile.dataset.id!, false);
  });
  trays.addEventListener('focusout', () => { if (!slip.classList.contains('is-sheet')) leaveSlip(); });
  let pointer = '';
  root.addEventListener('pointerdown', (e) => {
    pointer = e.pointerType;
    if (pointer === 'touch' && !tileAt(e) && e.target instanceof Node && !slip.contains(e.target)) hideSlip();
  });
  trays.addEventListener('click', (e) => {
    const tile = tileAt(e);
    if (!tile) return;
    const id = tile.dataset.id!, touch = pointer === 'touch' && e.detail > 0; // detail is 0 for the keyboard
    // The first tap reads, the second one opens. A mouse has already read it by hovering.
    if (touch && !(slipId === id && slip.classList.contains('is-sheet'))) {
      e.preventDefault();
      showSlip(id, true);
    } else if (stateOf(id) === 'coming') showSlip(id, touch);
  });
  trays.addEventListener('keydown', (e) => {
    const tile = tileAt(e);
    if (!tile || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = neighbour([...tiles.values()], tile, e.key);
    if (!target) return;
    e.preventDefault();
    target.focus();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hideSlip(); }, { signal });
  addEventListener('scroll', () => { if (!slip.hidden && !slip.classList.contains('is-sheet') && slipId) showSlip(slipId, false); }, { signal, passive: true });
  addEventListener('resize', hideSlip, { signal });

  let robot: RobotView | undefined;
  const refresh = () => {
    next = suggested();
    for (const update of updates) update();
    robot?.show(layersOn());
  };
  refresh();
  const stop = saves.onChange(refresh);
  host.append(root);
  if (focusId) goTo(focusId, 'instant');

  // The parts are on screen before the robot and three.js load.
  const later = window.setTimeout(async () => {
    try {
      const [{ mountRobot }, stage] = await Promise.all([import('./robot.ts'), openStage()]);
      if (!signal.aborted) robot = mountRobot(robotHost, stage, layersOn());
    } catch (error) {
      console.warn(error);
      robotHost.append(h('p', { class: 'robot-missing' }, 'The robot could not be drawn here. Your progress is safe.'));
    }
  }, 50);

  return {
    dispose() {
      quit.abort();
      clearTimeout(later);
      clearTimeout(slipTimer);
      stop();
      robot?.dispose();
      root.remove();
    },
  };
}

/** The part an arrow key leads to: along the row, or to the nearest one in the next row, across sections and levels. */
function neighbour(all: HTMLElement[], from: HTMLElement, key: string): HTMLElement | undefined {
  const i = all.indexOf(from);
  switch (key) {
    case 'ArrowLeft': return all[i - 1];
    case 'ArrowRight': return all[i + 1];
    case 'Home': return all[0];
    case 'End': return all[all.length - 1];
    case 'ArrowUp':
    case 'ArrowDown': {
      const step = key === 'ArrowUp' ? -1 : 1, start = from.getBoundingClientRect();
      let best: HTMLElement | undefined, row = NaN, distance = Infinity;
      for (let k = i + step; k >= 0 && k < all.length; k += step) {
        const box = all[k].getBoundingClientRect();
        if (Math.abs(box.top - start.top) < 4) continue;
        if (Number.isNaN(row)) row = box.top;
        if (Math.abs(box.top - row) > 4) break;
        const off = Math.abs(box.left - start.left);
        if (off < distance) [best, distance] = [all[k], off];
      }
      return best;
    }
    default: return undefined;
  }
}

/** Covers the screen, clicks the new layer onto the robot, and calls `done` once when the player goes on. Takes the canvas. */
export function mountLevelReward(host: HTMLElement, openStage: () => Promise<Stage>, level: number, done: () => void): Mounted {
  const [layer, line] = LAYERS[level - 1];
  const on = layersOn(), complete = on.size === levels.length;
  const robotHost = h('div', { class: 'robot' });
  const news = h('div', { class: 'reward-news', role: 'status' });
  const dialog = h('dialog', { class: 'reward', style: colorOf(level), 'aria-labelledby': 'reward-title' },
    h('div', { class: 'reward-text' },
      h('p', { class: 'reward-level' }, `Level ${level}: ${levels[level - 1].name}`),
      h('h2', { id: 'reward-title' }, complete ? 'Your humanoid is complete!' : 'Level complete!'),
      news),
    robotHost,
    h('button', { class: 'next-button', type: 'button', autofocus: true, onclick: () => dialog.close() }, complete ? 'Take it for a walk' : 'Keep going'));
  let live = true, robot: RobotView | undefined;
  const announce = () => {
    if (!live) return;
    saves.markRewarded(level);
    news.replaceChildren(h('p', { class: 'reward-layer' }, icon('check'), layer), h('p', {}, complete ? 'Every part is on, and it is awake. Say hello!' : line), h('p', { class: 'reward-count' }, `${on.size} of ${levels.length} layers on`));
    news.classList.add('is-in');
  };
  dialog.addEventListener('close', () => {
    if (!live) return;
    live = false;
    saves.markRewarded(level);
    done();
  });
  host.append(dialog);
  dialog.showModal();
  playSound('level');
  // Loaded late like in the menu, so that opening the menu never waits for it.
  void Promise.all([import('./robot.ts'), openStage()]).then(([{ mountRobot }, stage]) => {
    if (live) robot = mountRobot(robotHost, stage, on, { snap: level, landed: announce });
  }).catch((error: unknown) => {
    console.warn(error);
    announce();
  });
  return {
    dispose() {
      live = false;
      robot?.dispose();
      dialog.remove();
    },
  };
}
