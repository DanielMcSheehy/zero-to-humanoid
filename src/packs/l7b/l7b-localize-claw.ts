import { Quaternion } from 'three';
import { v } from '@kit';
import type { BodyRef, EqualityRef, Sim } from '@kit';
import { truePose, turned } from './l7b-localize-rover.ts';
import type { Pose } from './l7b-localize-rover.ts';

const TOP = 0.066, HIGH = 0.4, LIFT = 0.17, FLOOR = 0.028; // metres: magnet above the axle when it holds, heights of the ride

/** A magnet on a crane that carries the rover away while its wheels stand still. Goes into <worldbody>. */
export const CLAW = `<body name="claw" mocap="true" pos="0 0 ${HIGH}">
  <geom type="cylinder" size=".026 .007" pos="0 0 .007" contype="0" conaffinity="0" material="rose"/>
  <geom type="cylinder" size=".018 .008" pos="0 0 .022" contype="0" conaffinity="0" material="steel"/>
  <geom type="capsule" size=".004" fromto="0 0 .03 0 0 .5" contype="0" conaffinity="0" material="graphite"/></body>`;
/** Goes beside <worldbody>. */
export const CLAW_WELD = '<equality><weld name="claw" body1="claw" body2="rover" active="false" solref=".01 1"/></equality>';

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const UP = v(0, 0, 1);

export class Claw {
  /** Under way with the rover, until it stands on the floor again. */
  busy = false;
  private readonly body: BodyRef;
  private readonly weld: EqualityRef;
  private readonly rover: BodyRef;
  private readonly from: Pose = { x: 0, y: 0, yaw: 0 };
  private readonly to: Pose = { x: 0, y: 0, yaw: 0 };
  private readonly at = v(0, 0, HIGH);
  private readonly quat = new Quaternion();
  private t = Infinity;

  constructor(sim: Sim) {
    this.body = sim.body('claw');
    this.weld = sim.equality('claw');
    this.rover = sim.body('rover');
    this.body.place(this.at.set(0, 0, HIGH + 9)); // out of sight, its shadow too
  }

  carry(to: Readonly<Pose>): void {
    truePose(this.rover, this.from);
    Object.assign(this.to, to);
    this.t = 0;
    this.busy = true;
  }

  /** Call before every physics step. */
  step(dt: number): void {
    if (this.t > 4) return;
    const before = this.t, t = this.t += dt, { from, to, at, quat } = this;
    if (before < 0.6 && t >= 0.6) this.weld.active = true;
    if (before < 3 && t >= 3) this.weld.active = this.busy = false;
    const go = ease((t - 1.1) / 1.3), low = FLOOR + TOP;
    const z = t < 0.6 ? low + (HIGH - low) * (1 - ease(t / 0.5)) : t < 3 ? low + LIFT * (ease((t - 0.6) / 0.5) - ease((t - 2.4) / 0.5)) : low + 1.2 * ease(t - 3);
    at.set(from.x + (to.x - from.x) * go, from.y + (to.y - from.y) * go, z);
    this.body.place(at, quat.setFromAxisAngle(UP, turned(to.yaw - from.yaw) * go));
  }
}
