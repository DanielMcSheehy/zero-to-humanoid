import { v } from '@kit';
import type { Sim } from '@kit';

/** Height of the fish above the river bed, and metres from the middle of the body to its two tail joints. */
const DEPTH = 0.1, MOTOR = -0.07, ROOT = -0.07;

/**
 * The robot fish. x points to its nose. It hangs level in the water, so it only slides and turns in that plane.
 * One motor, `tail`, swings the stalk. The fin hangs on it by a spring, the joint `fin`, and nothing drives it.
 * Masses include the water they drag along.
 */
export const fishBody = (x: number): string => `<default><default class="fish"><geom type="ellipsoid" contype="0" conaffinity="0" mass=".0005"/></default></default>
  <worldbody><body name="fish" pos="${x} 0 ${DEPTH}" gravcomp="1">
    <joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/><joint name="yaw" axis="0 0 1"/>
    <geom class="fish" size=".11 .034 .045" pos=".03 0 0" mass=".7" material="sky"/>
    <geom class="fish" size=".035 .004 .028" pos=".01 0 .045" euler="0 -25 0" material="mint"/>
    ${[1, -1].map((s) => `<geom class="fish" size=".026 .018 .003" pos=".045 ${s * 0.036} -.012" euler="0 0 ${s * -35}" material="mint"/>`).join('')}
    <body name="tail" pos="${MOTOR} 0 0" gravcomp="1"><joint name="tail" axis="0 0 1" damping=".002"/>
      <geom class="fish" size=".045 .016 .024" pos="-.032 0 0" mass=".05" material="sky"/>
      <body name="fin" pos="${ROOT} 0 0" gravcomp="1"><joint name="fin" axis="0 0 1" stiffness=".1" damping=".001"/>
        <geom class="fish" size=".045 .003 .04" pos="-.045 0 0" mass=".04" rgba="0 0 0 0"/>
        <geom name="fin_root" class="fish" size=".02 .004 .02" pos="-.012 0 0" material="rose"/>
        <geom name="fin_up" class="fish" size=".05 .0035 .019" pos="-.045 0 .026" euler="0 30 0" material="rose"/>
        <geom name="fin_low" class="fish" size=".05 .0035 .019" pos="-.045 0 -.026" euler="0 -30 0" material="rose"/>
      </body>
    </body>
  </body></worldbody>
  <actuator><position name="tail" joint="tail" kp="8" kv=".12" forcerange="-4 4"/></actuator>`;

/** Side plates: body, where on it (m), N per (m/s)² across the plate and along it. Drag of water: 1/2 · density · area · shape. */
const PLATES = [['fish', 0.09, 12.5, 0.25], ['fish', -0.02, 12.5, 0.25], ['tail', -0.035, 0.2, 0.03], ['fin', -0.052, 10, 0.03]] as const;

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

  /** Call before every physics step. */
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
      if (p.body.name === 'fin') {
        this.fin.copy(p.at);
        this.onFin.copy(force);
      }
    }
  }
}
