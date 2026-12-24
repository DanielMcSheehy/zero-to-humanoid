import { Vector3 } from 'three';
import type { Vec3 } from './sim.ts';

export type Range = readonly [min: number, max: number];
export type Point = readonly [x: number, y: number, z: number];

/** `key`/`keys` are KeyboardEvent.code values such as 'Space', 'ArrowLeft', 'KeyA'. */
interface Base { label: string }

export interface SliderSpec extends Base {
  type: 'slider';
  min: number;
  max: number;
  /** Start value. */
  value: number;
  step?: number;
  unit?: string;
  /** [decrease, increase], held down to move. */
  keys?: readonly [string, string];
  /** Jumps back to the start value when let go, like a joystick. */
  spring?: boolean;
  /** Recompile the MJCF with the new value and start again. For design choices that change the machine. */
  rebuild?: boolean;
}
/** True while held down. */
export interface HoldSpec extends Base { type: 'hold'; key?: string }
/** True for exactly one physics step per press. */
export interface TapSpec extends Base { type: 'tap'; key?: string }
export interface ToggleSpec extends Base { type: 'toggle'; value?: boolean; key?: string; rebuild?: boolean }
export interface ChoiceSpec extends Base { type: 'choice'; options: Readonly<Record<string, string>>; value: string; rebuild?: boolean }
/** A two-axis stick, each axis from -1 to 1, that springs back to the middle. */
export interface PadSpec extends Base { type: 'pad'; keys?: 'wasd' | 'arrows' }
/** A yellow knob in the scene. It slides along the axes that have a range. */
export interface HandleSpec extends Base {
  type: 'handle';
  at: Point;
  x?: Range;
  y?: Range;
  z?: Range;
  /** Geoms that can be dragged as well as the knob. */
  geoms?: readonly string[];
  /** Hide the knob, when the geoms are the obvious thing to drag. */
  knob?: boolean;
}
/** Lets the player pull bodies around with a spring, never harder than `maxForce` newtons. */
export interface GrabSpec extends Base {
  type: 'grab';
  bodies: Readonly<Record<string, string>>;
  maxForce: number;
  /** A touch alone counts, nothing is dragged. The page then does not ask the player to drag. */
  tap?: boolean;
  /**
   * The plane a pointer drags in: `level` for things that slide or turn flat, `upright` to lift and lower.
   * Left out, it is upright, or level when the camera looks down steeply.
   */
  plane?: 'level' | 'upright';
  /** Metres per newton of the hand's arrow, to compare it with other arrows. Default: 32 cm at `maxForce`. */
  arrowScale?: number;
}

export type ControlSpec = SliderSpec | HoldSpec | TapSpec | ToggleSpec | ChoiceSpec | PadSpec | HandleSpec | GrabSpec;
export type ControlSpecs = Readonly<Record<string, ControlSpec>>;

/** What each kind of control accepts from the player (and from a solution). */
export type InputOf<S extends ControlSpec> = S extends SliderSpec ? number
  : S extends HoldSpec | TapSpec | ToggleSpec ? boolean
  : S extends ChoiceSpec ? keyof S['options'] & string
  : S extends PadSpec ? { readonly x: number; readonly y: number }
  : S extends HandleSpec ? Vec3 | Point
  : never;

/** What a challenge reads as `controls.name.value`. */
export type ValueOf<S extends ControlSpec> = S extends HandleSpec ? Vector3 : InputOf<S>;

export interface GrabState {
  /** The held body, or null. */
  body: string | null;
  /** Where the spring is attached, in the body's own frame. */
  readonly local: Vector3;
  /** Where the hand is, in the world. */
  readonly target: Vector3;
  /** The attachment point and the force on it, in the world. Written by the engine. */
  readonly point: Vector3;
  readonly force: Vector3;
}

export interface Live<S extends ControlSpec> {
  readonly spec: S;
  readonly value: S extends GrabSpec ? GrabState : ValueOf<S>;
  /** Set to false to grey the control out. */
  enabled: boolean;
}
export type LiveControls<C extends ControlSpecs> = { readonly [K in keyof C]: Live<C[K]> };

export interface AnyLive { readonly spec: ControlSpec; value: unknown; enabled: boolean }

const clamp = (v: number, [lo, hi]: Range) => Math.min(hi, Math.max(lo, v));

/**
 * The only way anything gets into a challenge. Mouse, touch, keyboard, the shown solution and the
 * test monkey all call the same methods.
 */
export class ControlSet {
  readonly live: Record<string, AnyLive> = {};
  /** Goes up on every change, so the UI knows when to redraw. */
  version = 0;
  /** A `rebuild` control changed. */
  rebuildNeeded = false;
  private taps: AnyLive[] = [];
  /** What was pressed since the last physics step, and whether the player has already let go again. */
  private readonly unseen = new Map<AnyLive, boolean>();

  constructor(specs: ControlSpecs) {
    for (const [name, spec] of Object.entries(specs)) this.live[name] = { spec, value: undefined, enabled: true };
    this.reset();
  }

  reset(): void {
    for (const c of Object.values(this.live)) {
      c.value = startValue(c.spec, c.value);
      c.enabled = true;
    }
    this.taps.length = 0;
    this.unseen.clear();
    this.rebuildNeeded = false;
    this.version++;
  }

  get(name: string): AnyLive {
    const c = this.live[name];
    if (!c) throw new Error(`No control named "${name}"`);
    return c;
  }

  /** A press that ends before any physics step has seen it stays for one step, or a quick tap would be lost. */
  set(name: string, input: unknown): void {
    const c = this.get(name), release = isRelease(c.spec, input);
    if (!c.enabled && !release) return;
    if (release && this.unseen.has(c)) {
      this.unseen.set(c, true);
      return;
    }
    if (!release && (this.unseen.has(c) || isRelease(c.spec, c.value))) this.unseen.set(c, false);
    this.put(name, c, input);
  }
  private put(name: string, c: AnyLive, input: unknown): void {
    const { spec, value: before } = c;
    switch (spec.type) {
      case 'slider': {
        const steps = spec.step ? spec.min + Math.round(((input as number) - spec.min) / spec.step) * spec.step : (input as number);
        c.value = clamp(steps, [spec.min, spec.max]);
        break;
      }
      case 'tap':
        if (input && !c.value) {
          c.value = true;
          this.taps.push(c);
        }
        break;
      case 'hold':
      case 'toggle':
        c.value = Boolean(input);
        break;
      case 'choice':
        if (!((input as string) in spec.options)) throw new Error(`"${name}" has no option "${String(input)}"`);
        c.value = input;
        break;
      case 'pad': {
        const { x, y } = input as { x: number; y: number };
        const v = c.value as { x: number; y: number };
        v.x = clamp(x, [-1, 1]);
        v.y = clamp(y, [-1, 1]);
        break;
      }
      case 'handle': {
        const v = c.value as Vector3;
        const [x, y, z] = Array.isArray(input) ? (input as number[]) : [(input as Vec3).x, (input as Vec3).y, (input as Vec3).z];
        if (spec.x) v.x = clamp(x, spec.x);
        if (spec.y) v.y = clamp(y, spec.y);
        if (spec.z) v.z = clamp(z, spec.z);
        break;
      }
      case 'grab':
        throw new Error(`"${name}" is a grab control: use grab() and letGo()`);
    }
    if ('rebuild' in spec && spec.rebuild && c.value !== before) this.rebuildNeeded = true;
    this.version++;
  }

  grab(name: string, body: string, local: Vec3, target: Vec3): void {
    const c = this.get(name);
    if (!c.enabled || c.spec.type !== 'grab') return;
    if (!(body in c.spec.bodies)) throw new Error(`"${name}" cannot grab "${body}"`);
    const g = c.value as GrabState;
    g.body = body;
    this.unseen.set(c, false);
    g.local.copy(local as Vector3);
    g.target.copy(target as Vector3);
    this.version++;
  }
  moveGrab(name: string, target: Vec3): void {
    (this.get(name).value as GrabState).target.copy(target as Vector3);
  }
  /** The player lets go of a grab. Like every press, it lasts at least one step. */
  letGo(name: string): void {
    const c = this.get(name);
    if (this.unseen.has(c)) this.unseen.set(c, true);
    else this.free(name, c);
  }
  /** Lets go at once, seen or not. */
  drop(name: string): void {
    const c = this.get(name);
    this.unseen.delete(c);
    this.free(name, c);
  }
  private free(name: string, c: AnyLive): void {
    const { spec } = c;
    if (spec.type === 'hold') this.put(name, c, false);
    else if (spec.type === 'pad') this.put(name, c, { x: 0, y: 0 });
    else if (spec.type === 'slider' && spec.spring) this.put(name, c, spec.value);
    else if (spec.type === 'grab') {
      const g = c.value as GrabState;
      g.body = null;
      g.force.set(0, 0, 0);
      this.version++;
    }
  }
  /** Lets go of everything that is held: the window lost focus, or a solution took over. */
  releaseAll(): void {
    for (const name of Object.keys(this.live)) this.drop(name);
  }

  /** Taps last one step, and so does everything that was let go before this step. */
  endStep(): void {
    if (this.unseen.size > 0) {
      for (const [name, c] of Object.entries(this.live)) if (this.unseen.get(c)) this.free(name, c);
      this.unseen.clear();
    }
    if (this.taps.length === 0) return;
    for (const c of this.taps) c.value = false;
    this.taps.length = 0;
    this.version++;
  }
}

/** Letting go must work on a greyed-out control as well, or it stays pressed for ever. */
function isRelease(spec: ControlSpec, input: unknown): boolean {
  switch (spec.type) {
    case 'hold': return !input;
    case 'pad': return (input as Vec3).x === 0 && (input as Vec3).y === 0;
    case 'slider': return spec.spring === true && input === spec.value;
    default: return false;
  }
}

function startValue(spec: ControlSpec, old: unknown): unknown {
  switch (spec.type) {
    case 'slider':
    case 'choice':
      return spec.value;
    case 'toggle':
      return spec.value ?? false;
    case 'hold':
    case 'tap':
      return false;
    case 'pad': {
      const v = (old ?? { x: 0, y: 0 }) as { x: number; y: number };
      v.x = v.y = 0;
      return v;
    }
    case 'handle':
      return ((old as Vector3 | undefined) ?? new Vector3()).set(...spec.at);
    case 'grab': {
      const g = (old ?? { body: null, local: new Vector3(), target: new Vector3(), point: new Vector3(), force: new Vector3() }) as GrabState;
      g.body = null;
      g.force.set(0, 0, 0);
      return g;
    }
  }
}
