import { Quaternion, Vector3 } from 'three';
import type { ControlSet, GrabState } from './controls.ts';
import type { BodyRef, Sim } from './sim.ts';
import { velocityAt } from './sim.ts';

const STIFFNESS = 14; // rad/s: how eagerly a freely held body follows the hand

interface Grip { state: GrabState; bodies: Map<string, BodyRef>; maxForce: number }

/** Turns every `grab` control into a damped spring between the held point and the hand. */
export class Grabber {
  private readonly sim: Sim;
  private readonly grips: Grip[] = [];
  private readonly vel = new Vector3();
  private readonly quat = new Quaternion();

  constructor(sim: Sim, controls: ControlSet) {
    this.sim = sim;
    for (const [name, { spec, value }] of Object.entries(controls.live)) {
      if (spec.type !== 'grab') continue;
      controls.letGo(name); // after a rebuild everything stands somewhere else: do not yank it back to the hand
      this.grips.push({
        state: value as GrabState,
        bodies: new Map(Object.keys(spec.bodies).map((name) => [name, sim.body(name)])),
        maxForce: spec.maxForce,
      });
    }
  }

  apply(): void {
    for (let i = 0; i < this.grips.length; i++) {
      const { state, bodies, maxForce } = this.grips[i];
      if (!state.body) continue;
      const body = bodies.get(state.body)!;
      this.quat.copy(body.quat);
      state.point.copy(state.local).applyQuaternion(this.quat).add(body.pos);
      velocityAt(this.sim, body.id, state.point, this.vel);
      const mass = 1 / Math.max(1e-6, this.sim.model.body_invweight0[2 * body.id]);
      state.force
        .copy(state.target)
        .sub(state.point)
        .multiplyScalar(mass * STIFFNESS * STIFFNESS)
        .addScaledVector(this.vel, -2 * mass * STIFFNESS)
        .clampLength(0, maxForce);
      body.push(state.force, state.point);
    }
  }
}
