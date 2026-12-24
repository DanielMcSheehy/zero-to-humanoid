import type { ControlSet, ControlSpec, GrabState } from '../src/core/controls.ts';
import { Rng } from '../src/core/rng.ts';
import type { Session } from '../src/core/session.ts';

/** Presses everything at random, but only in ways the page allows too. */
export class Monkey {
  private readonly rng: Rng;
  private readonly controls: ControlSet;
  private readonly session: Session;
  private readonly pace: readonly [number, number];
  private readonly next = new Map<string, number>();
  /** `pace`: the shortest and longest time that a control stays as it is, in seconds. */
  constructor(session: Session, seed: number, pace: readonly [number, number] = [0.05, 1.5]) {
    this.pace = pace;
    this.session = session;
    this.controls = session.controls;
    this.rng = new Rng(seed);
  }
  act(now: number): void {
    for (const [name, { spec }] of Object.entries(this.controls.live)) {
      if (now < (this.next.get(name) ?? 0)) {
        if (spec.type === 'grab') this.wave(name);
        continue;
      }
      // Design changes restart the attempt, so a wild monkey would never get anywhere.
      const rest = 'rebuild' in spec && spec.rebuild ? this.rng.range(3, 12) : this.rng.range(...this.pace);
      this.next.set(name, now + rest);
      this.press(name, spec);
    }
  }
  private press(name: string, spec: ControlSpec): void {
    const { rng, controls } = this;
    switch (spec.type) {
      case 'slider': return controls.set(name, rng.next() < 0.3 ? rng.pick([spec.min, spec.max]) : rng.range(spec.min, spec.max));
      case 'hold':
      case 'toggle': return controls.set(name, rng.next() < 0.5);
      case 'tap': return controls.set(name, true);
      case 'choice': return controls.set(name, rng.pick(Object.keys(spec.options)));
      case 'pad': return controls.set(name, { x: rng.range(-1, 1), y: rng.range(-1, 1) });
      case 'handle': {
        const at = (axis: 'x' | 'y' | 'z', i: number) => (spec[axis] ? rng.range(...spec[axis]) : spec.at[i]);
        return controls.set(name, [at('x', 0), at('y', 1), at('z', 2)]);
      }
      case 'grab': {
        if (rng.next() < 0.3) return controls.letGo(name);
        const body = rng.pick(Object.keys(spec.bodies)), { pos } = this.session.sim.body(body);
        const local = { x: rng.range(-0.05, 0.05), y: rng.range(-0.05, 0.05), z: rng.range(-0.05, 0.05) };
        controls.grab(name, body, local, pos);
        this.wave(name);
      }
    }
  }
  /** Moves the hand up to 2 cm a frame: 1.2 m/s. */
  private wave(name: string): void {
    const { body, target } = this.controls.get(name).value as GrabState, { rng } = this;
    if (body) this.controls.moveGrab(name, { x: target.x + rng.range(-0.02, 0.02), y: target.y + rng.range(-0.02, 0.02), z: target.z + rng.range(-0.02, 0.025) });
  }
}
