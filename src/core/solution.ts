import { Quaternion, Vector3 } from 'three';
import type { ControlSet, ControlSpec, ControlSpecs, GrabSpec, GrabState, HoldSpec, InputOf, LiveControls, Point, TapSpec } from './controls.ts';
import type { Sim, Vec3 } from './sim.ts';

/** One thing the solution does. Always `yield` it: `yield s.set('push', 40, 1)`. */
export interface Action { readonly tick: (dt: number) => boolean }
export type SolutionScript = Generator<Action, void, void>;

type Names<C extends ControlSpecs, S extends ControlSpec> = { [K in keyof C]: C[K] extends S ? K : never }[keyof C] & string;
type Settable = Exclude<ControlSpec, GrabSpec | TapSpec>;

/** Handles from `sim` that can be read but not changed: a solution may look, not cheat. */
export type ReadSim = Pick<Sim, 'time' | 'dt' | 'contactForce' | 'touching'> & {
  body(name: string): Omit<ReturnType<Sim['body']>, 'push' | 'twist' | 'place'>;
  joint(name: string): Readonly<Omit<ReturnType<Sim['joint']>, 'push'>>;
  geom(name: string): ReturnType<Sim['geom']>;
  site(name: string): ReturnType<Sim['site']>;
  actuator(name: string): Readonly<ReturnType<Sim['actuator']>>;
  sensor(name: string): ReturnType<Sim['sensor']>;
  tendon(name: string): ReturnType<Sim['tendon']>;
};

const ease = (t: number) => t * t * (3 - 2 * t);
const point = (v: Vec3 | Point, out: Vector3) => (Array.isArray(v) ? out.set(...(v as unknown as [number, number, number])) : out.copy(v as Vector3));

/** The hands of a scripted solution. Everything goes through the player's own controls. */
export class Solver<C extends ControlSpecs, R> {
  readonly sim: ReadSim;
  readonly controls: LiveControls<C>;
  caption = '';
  private readonly set_: ControlSet;
  private readonly currentRun: () => R;

  constructor(sim: Sim, controls: ControlSet, run: () => R) {
    this.sim = sim;
    this.set_ = controls;
    this.controls = controls.live as unknown as LiveControls<C>;
    this.currentRun = run;
  }

  /** What `start` returned, for reading extra fields you put there. */
  get run(): R {
    return this.currentRun();
  }

  /** Shows a short caption until the next one. Not an action: no `yield`. */
  say(text: string): void {
    this.caption = text;
  }

  wait(seconds: number): Action {
    let left = seconds;
    return { tick: (dt) => (left -= dt) <= 0 };
  }

  /** Waits for something to happen. Throws after `timeout` seconds, which fails the proof. */
  until(condition: () => boolean, timeout = 15): Action {
    let left = timeout;
    return {
      tick: (dt) => {
        if (condition()) return true;
        if ((left -= dt) <= 0) throw new Error(`Solution waited ${timeout} s for: ${condition.toString()}`);
        return false;
      },
    };
  }

  /** Moves a control to a value, smoothly over `seconds` for sliders, sticks and handles. */
  set<K extends Names<C, Settable>>(name: K, value: InputOf<C[K]>, seconds = 0): Action {
    const set = this.set_;
    const live = set.get(name);
    const { type } = live.spec;
    let t = 0;
    if (type === 'slider') {
      let from = NaN;
      return {
        tick: (dt) => {
          if (t === 0) from = live.value as number;
          const k = seconds > 0 ? Math.min(1, (t += dt) / seconds) : 1;
          set.set(name, from + ((value as number) - from) * ease(k));
          return k === 1;
        },
      };
    }
    if (type === 'handle' || type === 'pad') {
      const from = new Vector3(), to = new Vector3(), now = new Vector3();
      if (type === 'handle') point(value as Vec3 | Point, to);
      else to.set((value as { x: number }).x, (value as { y: number }).y, 0);
      return {
        tick: (dt) => {
          if (t === 0) from.copy(live.value as Vector3).setZ((live.value as Vector3).z ?? 0);
          const k = seconds > 0 ? Math.min(1, (t += dt) / seconds) : 1;
          set.set(name, now.lerpVectors(from, to, ease(k)));
          return k === 1;
        },
      };
    }
    return {
      tick: (dt) => {
        if (t === 0) set.set(name, value);
        return (t += dt) >= seconds;
      },
    };
  }

  tap(name: Names<C, TapSpec>): Action {
    return { tick: () => (this.set_.set(name, true), true) };
  }

  /** Holds a button down for some seconds, or until something happens. */
  hold(name: Names<C, HoldSpec>, how: number | (() => boolean)): Action {
    const wait = typeof how === 'number' ? this.wait(how) : this.until(how);
    let done = false;
    return {
      tick: (dt) => {
        // Let go one tick after the wait is over: the physics step of this tick has not run yet.
        this.set_.set(name, !done);
        if (done) return true;
        done = wait.tick(dt);
        return false;
      },
    };
  }

  /**
   * Grabs a body (at `at` in its own frame, default its origin) and pulls the hand to a world point.
   * Keeps holding until `drop`.
   */
  drag<K extends Names<C, GrabSpec>>(name: K, body: C[K] extends GrabSpec ? keyof C[K]['bodies'] & string : never, to: Vec3 | Point, seconds: number, at: Vec3 | Point = [0, 0, 0]): Action {
    const set = this.set_;
    const grip = set.get(name).value as GrabState;
    const from = new Vector3(), goal = point(to, new Vector3()), now = new Vector3(), local = point(at, new Vector3());
    const ref = this.sim.body(body), quat = new Quaternion();
    let t = 0;
    return {
      tick: (dt) => {
        if (t === 0) {
          if (grip.body === body) from.copy(grip.target);
          else {
            from.copy(local).applyQuaternion(quat.copy(ref.quat)).add(ref.pos);
            set.grab(name, body, local, from);
          }
        }
        const k = Math.min(1, (t += dt) / Math.max(seconds, 1e-9));
        set.moveGrab(name, now.lerpVectors(from, goal, ease(k)));
        return k === 1;
      },
    };
  }

  drop(name: Names<C, GrabSpec>): Action {
    return { tick: () => (this.set_.letGo(name), true) };
  }

  /** Does several things at once and waits for all of them. */
  all(...actions: Action[]): Action {
    let left = actions;
    return { tick: (dt) => (left = left.filter((a) => !a.tick(dt))).length === 0 };
  }
}
