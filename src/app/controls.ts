import type { Camera } from 'three';
import type { AnyLive, ChoiceSpec, ControlSpec, GrabSpec, HandleSpec, HoldSpec, PadSpec, SliderSpec, TapSpec, ToggleSpec } from '../core/controls.ts';
import type { Sim } from '../core/sim.ts';
import { GrabMover, HandleMover, PadMover, SliderMover, keyName } from './controls-keys.ts';
import type { Hands, KeyAction, KeyMap, Keys } from './controls-keys.ts';
import { h } from './dom.ts';
import { icon } from './hud-parts.ts';

export interface PanelDeps {
  sim: Sim;
  hands: Hands;
  keys: Keys;
  camera: Camera;
  /** How far, in metres, a grabbed thing moves in a second with the keys. */
  reach(): number;
  /** Marks something movable in the scene, or nothing. */
  point(control: string | undefined, body?: string, ms?: number): void;
  tell(text: string): void;
}
interface Widget { el: HTMLElement; sync(live: AnyLive): void }
type Build<S extends ControlSpec> = (name: string, spec: S, deps: PanelDeps) => Widget;

const kbd = (code: string) => h('kbd', {}, keyName(code));
const PADS = { arrows: ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'], wasd: ['KeyW', 'KeyA', 'KeyS', 'KeyD'] } as const;

/**
 * Follows one finger or the mouse from press to release, also outside the element. A `click` never comes for a second finger.
 * `click` is for one without a press, as a screen reader sends it.
 */
function followPointer(el: HTMLElement, on: { down?(e: PointerEvent): void; move?(e: PointerEvent): void; up?(e: PointerEvent): void; click?(): void }): void {
  let id: number | undefined, ended = -Infinity;
  el.addEventListener('pointerdown', (e) => {
    if (id !== undefined || e.button !== 0) return;
    id = e.pointerId;
    el.setPointerCapture(id);
    on.down?.(e);
  });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === id) on.move?.(e); });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = undefined;
    ended = e.timeStamp;
    on.up?.(e);
  };
  el.addEventListener('click', (e) => { if (id === undefined && e.timeStamp - ended > 500) on.click?.(); });
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  el.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press on a phone
}

/** Acts when the press ends on the element, so a swipe that scrolls the panel, which cancels the press, does nothing. */
function onRelease(el: HTMLElement, act: () => void): void {
  followPointer(el, {
    up(e) {
      const box = el.getBoundingClientRect();
      if (e.type === 'pointerup' && e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom) act();
    },
    click: act,
  });
}

function digitsFor({ min, max, step }: SliderSpec): number {
  if (step) return Math.min(4, (String(step).split('.')[1] ?? '').length);
  const span = max - min;
  return span >= 50 ? 0 : span >= 5 ? 1 : 2;
}

const slider: Build<SliderSpec> = (name, spec, { hands, keys }) => {
  const { min, max, unit = '' } = spec, digits = digitsFor(spec), span = max - min;
  const value = h('output', { class: 'w-value' });
  const bar = h('i', { class: 'bar' }), thumb = h('i', { class: 'thumb' });
  const track = h('div', { class: 'track', role: 'slider', tabindex: 0, 'aria-label': spec.label, 'aria-valuemin': min, 'aria-valuemax': max }, h('i', { class: 'groove' }), bar, thumb);
  const el = h('div', { class: 'w w-slider' },
    h('div', { class: 'w-head' }, h('span', { class: 'w-name' }, spec.label), value),
    h('div', { class: 'w-line' }, spec.keys && kbd(spec.keys[0]), track, spec.keys && kbd(spec.keys[1])));

  const mover = new SliderMover(hands, name, spec), less = mover.key(-1), more = mover.key(1);
  let left = 0, width = 1, off = 0, thumbAt = 0;
  // A finger that has not moved yet: a tap makes one step, as it cannot aim at one. Once it moves, the thumb catches up
  // with it, so that it ends where the finger does and not short by the first few pixels.
  let tapAt: number | undefined;
  const at = (x: number) => hands.set(name, min + ((x - off - left) / width) * span);
  followPointer(track, {
    down(e) {
      const box = track.getBoundingClientRect(), pad = thumb.offsetWidth / 2;
      left = box.left + pad;
      width = Math.max(1, box.width - 2 * pad);
      thumbAt = left + (((hands.controls.get(name).value as number) - min) / span) * width;
      off = Math.abs(e.clientX - thumbAt) < pad + 6 ? e.clientX - thumbAt : 0; // no jump when the thumb itself is grabbed
      el.classList.add('held');
      tapAt = e.pointerType === 'mouse' || spec.spring ? undefined : e.clientX;
      if (tapAt === undefined) at(e.clientX);
      else hands.touch();
    },
    move(e) {
      if (tapAt !== undefined) {
        if (Math.abs(e.clientX - tapAt) <= 6) return;
        tapAt = undefined;
      }
      at(e.clientX);
    },
    up(e) {
      el.classList.remove('held');
      if (spec.spring) hands.controls.set(name, spec.value);
      if (tapAt === undefined || e.type !== 'pointerup' || Math.abs(tapAt - thumbAt) < thumb.offsetWidth / 2) return;
      const key = tapAt < thumbAt ? less : more;
      key.down();
      key.up?.();
    },
  });
  const jump = (to: number): KeyAction => ({ down: () => hands.set(name, to) });
  keys.focused.set(track, new Map([['ArrowLeft', less], ['ArrowDown', less], ['ArrowRight', more], ['ArrowUp', more], ['Home', jump(min)], ['End', jump(max)]]));
  if (spec.keys) {
    keys.challenge.set(spec.keys[0], mover.key(-1));
    keys.challenge.set(spec.keys[1], mover.key(1));
  }

  const zero = Math.min(1, Math.max(0, -min / span)); // the bar grows from zero, also in the middle
  let shown = NaN;
  return {
    el,
    sync(live) {
      const v = live.value as number;
      if (v === shown) return;
      shown = v;
      const k = (v - min) / span, text = `${v.toFixed(digits).replace(/^-(0(\.0*)?)$/, '$1')}${unit && ` ${unit}`}`;
      value.textContent = text;
      track.style.setProperty('--k', k.toFixed(4));
      bar.style.setProperty('--from', Math.min(k, zero).toFixed(4));
      bar.style.setProperty('--len', Math.abs(k - zero).toFixed(4));
      track.setAttribute('aria-valuenow', String(+v.toFixed(4)));
      track.setAttribute('aria-valuetext', text);
    },
  };
};

const hold: Build<HoldSpec> = (name, spec, { hands, keys }) => {
  const el = h('button', { type: 'button', class: 'w w-push' }, h('span', { class: 'w-name' }, spec.label), spec.key && kbd(spec.key));
  const press = { down: () => hands.set(name, true), up: () => hands.controls.set(name, false) };
  followPointer(el, { ...press, click() { press.down(); setTimeout(press.up, 160); } });
  keys.focused.set(el, new Map([['Space', press], ['Enter', press]]));
  if (spec.key) keys.challenge.set(spec.key, press);
  return { el, sync: (live) => void el.classList.toggle('held', live.value as boolean) };
};

const tap: Build<TapSpec> = (name, spec, { hands, keys }) => {
  const el = h('button', { type: 'button', class: 'w w-push' }, h('span', { class: 'w-name' }, spec.label), spec.key && kbd(spec.key));
  const press: KeyAction = {
    down() {
      hands.set(name, true);
      el.classList.add('held');
    },
    up: () => el.classList.remove('held'),
  };
  followPointer(el, { down: () => press.down(), up: () => press.up!(), click: () => hands.set(name, true) });
  keys.focused.set(el, new Map([['Space', press], ['Enter', press]]));
  if (spec.key) keys.challenge.set(spec.key, press);
  let flash = 0;
  return {
    el,
    sync(live) {
      if (!live.value || el.classList.contains('held')) return;
      el.classList.add('held'); // the solution pressed it
      clearTimeout(flash);
      flash = window.setTimeout(() => el.classList.remove('held'), 160);
    },
  };
};

const toggle: Build<ToggleSpec> = (name, spec, { hands, keys }) => {
  const flip: KeyAction = { down: () => hands.set(name, !hands.controls.get(name).value) };
  const el = h('button', { type: 'button', class: 'w w-toggle', role: 'switch' }, h('span', { class: 'w-name' }, spec.label), spec.key && kbd(spec.key), h('i', { class: 'switch' }));
  onRelease(el, flip.down);
  keys.focused.set(el, new Map([['Space', flip], ['Enter', flip]]));
  if (spec.key) keys.challenge.set(spec.key, flip);
  return { el, sync: (live) => el.setAttribute('aria-checked', String(live.value)) };
};

const choice: Build<ChoiceSpec> = (name, spec, { hands, keys }) => {
  const ids = Object.keys(spec.options);
  const buttons = ids.map((id) => h('button', { type: 'button', role: 'radio' }, spec.options[id]));
  const go = (by: number): KeyAction => ({
    down() {
      const next = (ids.indexOf(hands.controls.get(name).value as string) + by + ids.length) % ids.length;
      hands.set(name, ids[next]);
      buttons[next].focus();
    },
  });
  const arrows: KeyMap = new Map([['ArrowLeft', go(-1)], ['ArrowUp', go(-1)], ['ArrowRight', go(1)], ['ArrowDown', go(1)]]);
  buttons.forEach((button, i) => {
    const pick: KeyAction = { down: () => hands.set(name, ids[i]) };
    onRelease(button, pick.down);
    keys.focused.set(button, new Map([...arrows, ['Space', pick], ['Enter', pick]]));
  });
  const el = h('div', { class: 'w w-choice', role: 'radiogroup', 'aria-label': spec.label }, h('span', { class: 'w-name' }, spec.label), h('div', { class: 'options' }, ...buttons));
  return {
    el,
    sync: (live) => buttons.forEach((button, i) => {
      const on = ids[i] === live.value;
      button.setAttribute('aria-checked', String(on));
      button.tabIndex = on ? 0 : -1;
    }),
  };
};

const pad: Build<PadSpec> = (name, spec, { hands, keys }) => {
  const knob = h('i', { class: 'knob' });
  const base = h('div', { class: 'base', role: 'group', tabindex: 0, 'aria-label': `${spec.label}: hold the arrow keys` }, h('i', { class: 'cross' }), knob);
  const el = h('div', { class: 'w w-pad' }, base, h('div', { class: 'w-side' }, h('span', { class: 'w-name' }, spec.label),
    spec.keys && h('span', { class: 'pad-keys' }, ...PADS[spec.keys].map(kbd))));
  let x0 = 0, y0 = 0, reach = 1;
  const now = { x: 0, y: 0 };
  const at = (e: PointerEvent) => {
    now.x = (e.clientX - x0) / reach;
    now.y = (y0 - e.clientY) / reach;
    hands.set(name, now);
  };
  followPointer(base, {
    down(e) {
      const box = base.getBoundingClientRect();
      x0 = box.left + box.width / 2;
      y0 = box.top + box.height / 2;
      reach = (box.width - knob.offsetWidth) / 2;
      el.classList.add('held');
      at(e);
    },
    move: at,
    up() {
      el.classList.remove('held');
      now.x = now.y = 0;
      hands.controls.set(name, now);
    },
  });
  const mover = new PadMover(hands, name);
  const ways = [mover.key(0, 1), mover.key(-1, 0), mover.key(0, -1), mover.key(1, 0)];
  keys.focused.set(base, new Map(PADS.arrows.map((code, i) => [code, ways[i]])));
  if (spec.keys) PADS[spec.keys].forEach((code, i) => keys.challenge.set(code, ways[i]));
  let x = NaN, y = NaN;
  return {
    el,
    sync(live) {
      const v = live.value as { x: number; y: number };
      if (v.x === x && v.y === y) return;
      ({ x, y } = v);
      knob.style.setProperty('--x', x.toFixed(3));
      knob.style.setProperty('--y', (-y).toFixed(3));
    },
  };
};

const MOVE_KEYS = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

/** Stands for something in the scene. A press lights it up, says what to do with it and gives it the arrow keys. */
function sceneChip(label: string, help: string, { point, tell, hands, keys }: PanelDeps, control: string, mover?: GrabMover, body?: string): HTMLButtonElement {
  const mark = () => point(control, body), clear = () => point(undefined);
  const chip = h('button', { type: 'button', class: 'scene-chip', 'aria-label': `${label}. ${help}`, onpointerenter: mark, onfocus: mark, onblur: clear },
    icon('move'), h('span', {}, label), h('span', { class: 'chip-keys' }, h('kbd', {}, '←↑↓→')));
  chip.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && document.activeElement !== chip) clear(); });
  const live = hands.controls.get(control);
  const press = () => { if (live.enabled && mover && !mover.holding) mover.toggle(); };
  const release = () => {
    if (!live.enabled && !mover?.holding) return;
    setTimeout(() => mover?.drop(), 60); // the physics must see even the shortest tap
    const free = !MOVE_KEYS.some((key) => keys.challenge.has(key)); // else the challenge's own keys go on working
    if (free) chip.focus({ preventScroll: true });
    point(control, body, free ? undefined : 2500);
    if (!(live.spec as GrabSpec).tap) tell(free && !matchMedia('(pointer: coarse)').matches ? 'Drag it in the scene, or use the arrow keys.' : 'Drag it in the scene. It is lit up.');
  };
  followPointer(chip, { down: press, up: release, click() { press(); release(); } });
  return chip;
}

const handle: Build<HandleSpec> = (name, spec, deps) => {
  const mover = new HandleMover(deps.hands, deps.camera, name, spec);
  const chip = sceneChip(spec.label, 'Drag it in the scene, or hold the arrow keys', deps, name);
  deps.keys.focused.set(chip, mover.keys);
  chip.addEventListener('blur', () => mover.stop());
  return { el: h('div', { class: 'w w-scene' }, chip), sync() {} };
};

const grab: Build<GrabSpec> = (name, spec, deps) => {
  const movers: GrabMover[] = [];
  const chips = Object.entries(spec.bodies).map(([body, label]) => {
    const mover = new GrabMover(deps.hands, deps.camera, deps.sim, name, body, deps.reach);
    const chip = sceneChip(label, spec.tap ? 'Tap it here or in the scene' : 'Drag it in the scene, or press Space to hold it and use the arrow keys', deps, name, mover, body);
    const pick: KeyAction = { down: () => mover.toggle(), up: () => { if (spec.tap) setTimeout(() => mover.drop(), 60); } };
    deps.keys.focused.set(chip, new Map<string, KeyAction>([...mover.keys, ['Space', pick], ['Enter', pick]]));
    chip.addEventListener('blur', () => mover.drop());
    movers.push(mover);
    return chip;
  });
  const el = h('div', { class: 'w w-scene', role: 'group', 'aria-label': spec.label }, chips.length > 1 && h('span', { class: 'w-name' }, spec.label), ...chips);
  return {
    el,
    sync: () => chips.forEach((chip, i) => {
      chip.classList.toggle('held', movers[i].holding);
      chip.setAttribute('aria-pressed', String(movers[i].holding));
    }),
  };
};

const BUILD = { slider, hold, tap, toggle, choice, pad, handle, grab } as unknown as Record<ControlSpec['type'], Build<ControlSpec>>;
const ORDER: Record<ControlSpec['type'], number> = { handle: 0, grab: 0, pad: 1, slider: 2, choice: 3, toggle: 4, hold: 5, tap: 5 };

/** One widget for every control of the challenge. */
export class Panel {
  readonly el: HTMLElement;
  private readonly rows: { live: AnyLive; widget: Widget; enabled: boolean }[] = [];
  private readonly hands: Hands;
  private version = -1;

  constructor(deps: PanelDeps) {
    this.hands = deps.hands;
    const { live } = deps.hands.controls;
    for (const [name, one] of Object.entries(live).sort((a, b) => ORDER[a[1].spec.type] - ORDER[b[1].spec.type])) {
      this.rows.push({ live: one, widget: BUILD[one.spec.type](name, one.spec, deps), enabled: true });
    }
    this.el = h('div', { class: 'dock', role: 'group', 'aria-label': 'Controls', hidden: this.rows.length === 0 }, ...this.rows.map((r) => r.widget.el));
  }

  /** Every frame: shows what the controls are doing, whoever moves them. */
  sync(): void {
    const { version } = this.hands.controls;
    for (const row of this.rows) {
      if (row.live.enabled !== row.enabled) {
        row.enabled = row.live.enabled;
        row.widget.el.classList.toggle('off', !row.enabled);
        row.widget.el.setAttribute('aria-disabled', String(!row.enabled));
      }
      if (version !== this.version) row.widget.sync(row.live);
    }
    this.version = version;
  }
}
