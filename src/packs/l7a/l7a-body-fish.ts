import { v } from '@kit';
import type { Sim } from '@kit';

/** Height of the fish above the river bed, and metres from the middle of the body to its three tail joints. */
const DEPTH = 0.1, JOINTS = [-0.06, -0.125, -0.18] as const;

/**
 * The robot fish. x points to its nose. It hangs level in the water, so it only slides and turns in that plane.
 * Two motors bend the body; the tail fin hangs on a spring of `stiff` N·m/rad. Masses include the water they drag along.
 */
export function fishBody(x: number, stiff: number): string {
  const [a, b, c] = JOINTS;
  return `<default><default class="fish"><geom type="ellipsoid" contype="0" conaffinity="0"/></default></default>
  <worldbody><body name="fish" pos="${x} 0 ${DEPTH}" gravcomp="1">
    <joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/><joint name="yaw" axis="0 0 1"/>
    <geom class="fish" size=".1 .034 .045" pos=".03 0 0" mass=".6" material="sky"/>
    <geom class="fish" size=".035 .004 .028" pos=".01 0 .045" euler="0 -25 0" mass=".004" material="mint"/>
    ${[1, -1].map((s) => `<geom class="fish" size=".026 .018 .003" pos=".045 ${s * 0.036} -.012" euler="0 0 ${s * -35}" mass=".002" material="mint"/>`).join('')}
    <body name="mid" pos="${a} 0 0" gravcomp="1"><joint name="mid" axis="0 0 1" damping=".002"/>
      <geom class="fish" size=".052 .022 .034" pos="-.03 0 0" mass=".14" material="sky"/>
      <body name="stem" pos="${b - a} 0 0" gravcomp="1"><joint name="stem" axis="0 0 1" damping=".002"/>
        <geom class="fish" size=".038 .011 .018" pos="-.025 0 0" mass=".05" material="mint"/>
        <body name="fin" pos="${c - b} 0 0" gravcomp="1"><joint name="fin" axis="0 0 1" stiffness="${stiff}" damping=".002"/>
          <geom class="fish" size=".018 .003 .028" pos="-.012 0 0" mass=".03" material="rose"/>
          <geom class="fish" size=".034 .003 .02" pos="-.036 0 .026" euler="0 30 0" mass=".025" material="rose"/>
          <geom class="fish" size=".034 .003 .02" pos="-.036 0 -.026" euler="0 -30 0" mass=".025" material="rose"/>
        </body></body></body></body></worldbody>
  <actuator><position name="mid" joint="mid" kp="8" kv=".12" forcerange="-3 3"/><position name="stem" joint="stem" kp="6" kv=".08" forcerange="-3 3"/></actuator>`;
}

/** Side plates: body, where on it (m), N per (m/s)² across the plate and along it. Drag of water: 1/2 · density · area · shape. */
const PLATES = [['fish', 0.08, 5, 0.3], ['fish', -0.02, 5, 0.3], ['mid', -0.03, 4, 0.06], ['stem', -0.025, 1.6, 0.03], ['fin', -0.035, 8, 0.03]] as const;

/** The water: every plate feels only the water that it moves through, relative to the current. */
export class Water {
  /** The force of the water on the tail fin, and where. */
  readonly onFin = v(0, 0, 0);
  readonly fin = v(0, 0, 0);
  /** Speed of the river along x, m/s; negative flows towards the tail. */
  current = 0;
  private readonly plates;
  private readonly along = v(0, 0, 0);
  private readonly speed = v(0, 0, 0);
  private readonly force = v(0, 0, 0);

  constructor(sim: Sim) {
    this.plates = PLATES.map(([name, x, across, along]) => ({ body: sim.body(name), x, across, along, at: v(0, 0, 0) }));
  }

  push(): void {
    const { along, speed, force } = this;
    for (const p of this.plates) {
      along.set(1, 0, 0).applyQuaternion(p.body.quat);
      p.at.copy(p.body.pos).addScaledVector(along, p.x);
      speed.copy(p.body.vel);
      const spin = p.body.spin.z;
      speed.x += -spin * along.y * p.x - this.current;
      speed.y += spin * along.x * p.x;
      const a = speed.x * along.x + speed.y * along.y, c = speed.y * along.x - speed.x * along.y;
      const fa = -p.along * a * Math.abs(a), fc = -p.across * c * Math.abs(c);
      force.set(fa * along.x - fc * along.y, fa * along.y + fc * along.x, 0);
      p.body.push(force, p.at);
      if (p.body.name === 'fin') this.fin.copy(p.at), this.onFin.copy(force);
    }
  }
}
