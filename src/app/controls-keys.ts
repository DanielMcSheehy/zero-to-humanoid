import { Vector3 } from 'three';
import type { Camera } from 'three';
import type { ControlSet, GrabSpec, GrabState, HandleSpec, Range, SliderSpec } from '../core/controls.ts';
import type { Sim } from '../core/sim.ts';

export interface KeyAction { down(): void; up?(): void }
export type KeyMap = ReadonlyMap<string, KeyAction>;

const TYPING = 'textarea, select, [contenteditable], input:not([type=range], [type=checkbox], [type=radio], [type=button])';
const PRESSED_NATIVELY = 'button, a[href], summary, input';

/**
 * Sends each key to one place: the focused widget first, then the keys of the challenge, then the
 * keys of the game. Holding Shift goes straight to the game, for challenges that use its letters.
 */
export class Keys {
  /** Keys that a focused element handles itself. */
  readonly focused = new WeakMap<Element, KeyMap>();
  readonly challenge = new Map<string, KeyAction>();
  private readonly game: KeyMap;
  private readonly down = new Map<string, KeyAction>();

  constructor(game: KeyMap, signal: AbortSignal) {
    this.game = game;
    addEventListener('keydown', (e) => this.press(e), { signal });
    addEventListener('keyup', (e) => this.release(e), { signal });
  }

  releaseAll(): void {
    for (const action of this.down.values()) action.up?.();
    this.down.clear();
  }

  /** Forgets held keys without acting on it, for when something else has taken over. */
  forget(): void {
    this.down.clear();
  }

  private press(e: KeyboardEvent): void {
    const { code } = e, target = e.target as Element;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || target.matches?.(TYPING)) return;
    if (this.down.has(code)) {
      e.preventDefault(); // key repeat
      return;
    }
    const own = this.focused.get(target)?.get(code);
    if (!own && (code === 'Space' || code === 'Enter') && target.matches?.(PRESSED_NATIVELY)) {
      if (e.repeat) e.preventDefault(); // held since before this button had the focus, or pressing it over and over
      return;
    }
    const action = own ?? (e.shiftKey ? this.game.get(code) ?? this.challenge.get(code) : this.challenge.get(code) ?? this.game.get(code));
    if (!action) return;
    e.preventDefault();
    if (e.repeat) return;
    this.down.set(code, action);
    action.down();
  }

  private release(e: KeyboardEvent): void {
    const { code } = e, action = this.down.get(code);
    if (!action) return;
    e.preventDefault(); // some browsers click a focused button when Space comes up
    this.down.delete(code);
    action.up?.();
  }
}

/** Something that keeps moving while a key is held. */
interface Mover {
  /** Returns false when it has come to rest. */
  move(dt: number): boolean;
  stop(): void;
}

/** The player's hands: every input of the player goes through here, whatever the device. */
export class Hands {
  readonly controls: ControlSet;
  private readonly takeOver: () => void;
  private readonly moving = new Set<Mover>();

  constructor(controls: ControlSet, takeOver: () => void) {
    this.controls = controls;
    this.takeOver = takeOver;
  }

  /** The player does something. A running solution hands over first. */
  set(name: string, value: unknown): void {
    this.takeOver();
    this.controls.set(name, value);
  }
  grab(name: string, body: string, local: Vector3, target: Vector3): void {
    this.takeOver();
    this.controls.grab(name, body, local, target);
  }
  touch(): void {
    this.takeOver();
  }

  start(mover: Mover): void {
    this.moving.add(mover);
  }
  update(dt: number): void {
    for (const mover of this.moving) if (!mover.move(dt)) this.moving.delete(mover);
  }
  stopAll(): void {
    for (const mover of this.moving) mover.stop();
    this.moving.clear();
  }
}

/** Speeds up over the first moments, so a short press is a fine step and a long one is quick. */
const pace = (held: number) => 0.18 + 0.62 * Math.min(1, held / 0.7);

export class SliderMover implements Mover {
  private readonly hands: Hands;
  private readonly name: string;
  private readonly spec: SliderSpec;
  private dir = 0;
  private held = 0;
  private at = 0;

  constructor(hands: Hands, name: string, spec: SliderSpec) {
    this.hands = hands;
    this.name = name;
    this.spec = spec;
  }
  key(dir: -1 | 1): KeyAction {
    return {
      down: () => {
        const { min, max, step } = this.spec;
        this.hands.touch();
        this.dir += dir;
        this.held = 0;
        this.at = (this.hands.controls.get(this.name).value as number) + dir * (step ?? (max - min) / 100);
        this.apply();
        this.hands.start(this);
      },
      up: () => {
        this.dir -= dir;
        if (this.dir === 0) this.finish();
      },
    };
  }
  move(dt: number): boolean {
    if (this.dir === 0) return false;
    this.held += dt;
    // The first step has been made; wait a moment before running on.
    if (this.held > 0.16) {
      this.at += this.dir * (this.spec.max - this.spec.min) * pace(this.held - 0.16) * dt;
      this.apply();
    }
    return true;
  }
  stop(): void {
    this.dir = 0;
  }
  private apply(): void {
    this.at = Math.min(this.spec.max, Math.max(this.spec.min, this.at));
    this.hands.controls.set(this.name, this.at);
  }
  private finish(): void {
    if (this.spec.spring) this.hands.controls.set(this.name, this.spec.value);
  }
}

export class PadMover implements Mover {
  private readonly hands: Hands;
  private readonly name: string;
  private readonly want = { x: 0, y: 0 };
  private readonly now = { x: 0, y: 0 };

  constructor(hands: Hands, name: string) {
    this.hands = hands;
    this.name = name;
  }
  key(x: number, y: number): KeyAction {
    return {
      down: () => {
        this.hands.touch();
        this.want.x += x;
        this.want.y += y;
        this.hands.start(this);
        this.move(1 / 60); // a key that is up again before the next frame must count as well
      },
      up: () => {
        this.want.x -= x;
        this.want.y -= y;
      },
    };
  }
  move(dt: number): boolean {
    const { now, want } = this, reach = dt * 9;
    now.x += Math.max(-reach, Math.min(reach, want.x - now.x));
    now.y += Math.max(-reach, Math.min(reach, want.y - now.y));
    this.hands.controls.set(this.name, now);
    return now.x !== 0 || now.y !== 0 || want.x !== 0 || want.y !== 0;
  }
  stop(): void {
    this.want.x = this.want.y = this.now.x = this.now.y = 0;
  }
}

type Axis = 'x' | 'y' | 'z';
const AXES = ['x', 'y', 'z'] as const;

/** Which world axis each pair of keys moves along, as seen from the camera. */
class Compass {
  readonly side = { axis: 'x' as Axis, sign: 1 };
  readonly up = { axis: 'z' as Axis, sign: 1 };
  readonly deep = { axis: 'y' as Axis, sign: 1 };
  private readonly look = new Vector3();

  read(camera: Camera): void {
    const { side, up, deep, look } = this;
    camera.getWorldDirection(look);
    const alongY = Math.abs(look.y) >= Math.abs(look.x);
    const forward = Math.sign(alongY ? look.y : look.x) || 1;
    side.axis = alongY ? 'x' : 'y';
    side.sign = alongY ? forward : -forward;
    const fromAbove = look.z < -0.82;
    const flat = fromAbove ? up : deep, tall = fromAbove ? deep : up;
    flat.axis = alongY ? 'y' : 'x';
    flat.sign = forward;
    tall.axis = 'z';
    tall.sign = 1;
  }
}

/** Moves a point in space with arrow keys (and PageUp, PageDown for the third direction). */
abstract class PointMover implements Mover {
  protected readonly hands: Hands;
  protected readonly step = new Vector3();
  private readonly compass = new Compass();
  private readonly camera: Camera;
  private readonly want = { side: 0, up: 0, deep: 0 };
  private held = 0;

  constructor(hands: Hands, camera: Camera) {
    this.hands = hands;
    this.camera = camera;
  }
  readonly keys: KeyMap = new Map([
    ['ArrowLeft', this.key('side', -1)], ['ArrowRight', this.key('side', 1)],
    ['ArrowDown', this.key('up', -1)], ['ArrowUp', this.key('up', 1)],
    ['PageDown', this.key('deep', -1)], ['PageUp', this.key('deep', 1)],
  ]);

  private key(way: 'side' | 'up' | 'deep', dir: number): KeyAction {
    return {
      down: () => {
        this.hands.touch();
        this.begin();
        this.compass.read(this.camera);
        this.want[way] += dir;
        this.held = 0;
        this.hands.start(this);
        this.move(1 / 60);
      },
      up: () => {
        this.want[way] -= dir;
      },
    };
  }
  move(dt: number): boolean {
    const { want, compass, step } = this;
    if (want.side === 0 && want.up === 0 && want.deep === 0) return false;
    this.held += dt;
    let { side, up, deep } = compass;
    // A key whose own axis is locked moves a free one instead, so the arrows always do something.
    if (!this.free(up.axis) && this.free(deep.axis)) [up, deep] = [deep, up];
    if (!this.free(up.axis) && this.free(side.axis)) up = side;
    if (!this.free(side.axis) && this.free(up.axis)) side = up;
    const reach = pace(this.held) * dt;
    step.set(0, 0, 0);
    step[side.axis] += want.side * side.sign;
    if (want.up) step[up.axis] += want.up * up.sign;
    if (want.deep) step[deep.axis] += want.deep * deep.sign;
    for (const axis of AXES) step[axis] = Math.max(-1, Math.min(1, step[axis])) * reach;
    this.advance();
    return true;
  }
  stop(): void {
    this.want.side = this.want.up = this.want.deep = 0;
  }
  protected begin(): void {}
  protected abstract free(axis: Axis): boolean;
  /** Applies `step`, which is a share of the full reach. */
  protected abstract advance(): void;
}

export class HandleMover extends PointMover {
  private readonly name: string;
  private readonly spec: HandleSpec;
  private readonly at = new Vector3();

  constructor(hands: Hands, camera: Camera, name: string, spec: HandleSpec) {
    super(hands, camera);
    this.name = name;
    this.spec = spec;
  }
  protected free(axis: Axis): boolean {
    return this.spec[axis] !== undefined;
  }
  protected advance(): void {
    this.at.copy(this.hands.controls.get(this.name).value as Vector3);
    for (const axis of AXES) {
      const range: Range | undefined = this.spec[axis];
      if (range) this.at[axis] += this.step[axis] * (range[1] - range[0]);
    }
    this.hands.controls.set(this.name, this.at);
  }
}

export class GrabMover extends PointMover {
  private readonly level: boolean;
  private readonly name: string;
  private readonly body: string;
  private readonly sim: Sim;
  private readonly reach: () => number;
  private readonly at = new Vector3();

  constructor(hands: Hands, camera: Camera, sim: Sim, name: string, body: string, reach: () => number) {
    super(hands, camera);
    this.sim = sim;
    this.level = (hands.controls.get(name).spec as GrabSpec).plane === 'level';
    this.name = name;
    this.body = body;
    this.reach = reach;
  }
  get holding(): boolean {
    return this.state.body === this.body;
  }
  toggle(): void {
    if (this.holding) this.drop();
    else {
      this.hands.touch();
      this.begin();
    }
  }
  drop(): void {
    this.stop();
    if (this.holding) this.hands.controls.letGo(this.name);
  }
  private get state(): GrabState {
    return this.hands.controls.get(this.name).value as GrabState;
  }
  protected override begin(): void {
    if (!this.holding) this.hands.grab(this.name, this.body, this.at.set(0, 0, 0), this.sim.body(this.body).pos);
  }
  protected free(axis: Axis): boolean {
    return axis !== 'z' || !this.level;
  }
  protected advance(): void {
    if (!this.holding) return;
    this.at.copy(this.state.target).addScaledVector(this.step, this.reach());
    this.at.z = Math.max(0, this.at.z);
    this.hands.controls.moveGrab(this.name, this.at);
  }
}

const NAMES: Record<string, string> = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Enter: 'Enter', Escape: 'Esc', PageUp: 'PgUp', PageDown: 'PgDn',
  BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Minus: '-', Equal: '=', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\',
  ShiftLeft: 'Shift', ShiftRight: 'Shift', Tab: 'Tab', Backspace: 'Back',
};
/** What is printed on the key: `KeyA` is A, `ArrowLeft` is an arrow. */
export const keyName = (code: string): string => NAMES[code] ?? code.replace(/^(Key|Digit|Numpad)/, '');
