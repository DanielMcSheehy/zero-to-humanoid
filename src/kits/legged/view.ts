import { Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import { QUANTITY, heat } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';
import type { Arrow, Context, Face } from '@kit';
import type { Foot, LeggedRobot, Motor } from './robot.ts';

type Viz = Context<{}>['viz'];

/** Metres of arrow for one newton: the robot's own weight is drawn 30 cm tall. */
const arrowScale = (robot: LeggedRobot) => 0.3 / (robot.mass * 9.81);

export interface BalanceParts {
  /** Checkered ball at the centre of mass, with its plumb line. Default true. */
  com?: boolean;
  /** Green area between the feet that touch the floor. Default true. */
  support?: boolean;
  /** Orange arrow at the centre of pressure, as long as the force of the floor. Default true. */
  pressure?: boolean;
  /** Dark blue ring at the capture point: where a foot must go to stop the fall. Default true. */
  capture?: boolean;
  /** Metres of arrow for one newton. Default: the robot's weight is 30 cm tall. */
  scale?: number;
}

/** Shows why the robot stands, or why it is about to fall. Create it in `start`, call `update()` in `frame`. */
export class BalanceView {
  /** The centre of mass is above the feet, as of the last drawn frame. For looks, not for game rules. */
  safe = true;
  private readonly robot: LeggedRobot;
  private readonly com: ReturnType<Viz['com']> | undefined;
  private readonly patch: ReturnType<Viz['support']> | undefined;
  private readonly arrow: Arrow | undefined;
  private readonly push: Arrow;
  private readonly ring: Mesh | undefined;
  private readonly pushed = new Vector3();
  private until = 0;
  private readonly sum = new Vector3();
  private readonly tail = new Vector3();
  private readonly scale: number;
  private shown = true;

  constructor(viz: Viz, robot: LeggedRobot, { com = true, support = true, pressure = true, capture = true, scale = arrowScale(robot) }: BalanceParts = {}) {
    this.robot = robot;
    this.scale = scale;
    this.com = com ? viz.com(0.04) : undefined;
    this.patch = support ? viz.support() : undefined;
    this.arrow = pressure ? viz.arrow('force', { scale, width: 0.009 }) : undefined;
    this.push = viz.arrow('force', { scale: 2 * scale, unit: 'N', labelAt: 'tail' });
    this.ring = capture ? viz.add(new Mesh(new RingGeometry(0.022, 0.032, 32), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, depthTest: false }))) : undefined;
    if (this.ring) this.ring.renderOrder = 6;
  }

  set visible(on: boolean) {
    this.shown = on;
    if (on) return;
    if (this.com) this.com.visible = false;
    if (this.patch) this.patch.visible = false;
    if (this.arrow) this.arrow.visible = false;
    if (this.ring) this.ring.visible = false;
  }

  update(): void {
    const { robot, sum, tail } = this, { feet } = robot;
    // A push is over in a moment: keep its arrow long enough to be seen. It ends at the robot, so it starts behind.
    const { pushForce, sim } = robot;
    if (pushForce.lengthSq() > 0) {
      this.pushed.copy(pushForce);
      this.until = sim.time + 0.35;
    } else if (sim.time > this.until) this.pushed.set(0, 0, 0);
    this.push.set(tail.copy(robot.pushPoint).addScaledVector(this.pushed, -2 * this.scale), this.pushed);
    if (!this.shown) return;
    if (this.patch) {
      this.patch.visible = true;
      this.safe = this.patch.update(robot.sim, robot.soles, robot.com);
    }
    if (this.com) {
      this.com.visible = true;
      this.com.set(robot.com, robot.floor, this.patch ? this.safe : undefined);
    }
    if (this.arrow) {
      sum.set(0, 0, 0);
      for (let i = 0; i < feet.length; i++) sum.add(feet[i].force);
      this.arrow.set(robot.cop, sum);
    }
    if (this.ring) {
      this.ring.visible = !robot.fallen;
      this.ring.position.set(robot.capture.x, robot.capture.y, robot.floor + 0.004);
    }
  }
}

/** One orange arrow for each foot: how hard the floor pushes back, and where. */
export class FootForces {
  private readonly feet: readonly Foot[];
  private readonly arrows: readonly Arrow[];
  constructor(viz: Viz, robot: LeggedRobot, { scale = arrowScale(robot), unit }: { scale?: number; unit?: string } = {}) {
    this.feet = robot.feet;
    this.arrows = robot.feet.map(() => viz.arrow('force', { scale, unit, width: 0.009 }));
  }
  set visible(on: boolean) { for (const a of this.arrows) a.visible = on; }
  update(): void {
    for (let i = 0; i < this.feet.length; i++) this.arrows[i].set(this.feet[i].cop, this.feet[i].force);
  }
}

/** Gives the robot its eyes. The mood follows the balance; set `face.mood` afterwards for anything else. */
export class RobotFace {
  readonly face: Face;
  private readonly robot: LeggedRobot;
  constructor(viz: Viz, robot: LeggedRobot) {
    this.robot = robot;
    this.face = viz.face(robot.head, robot.face.at, robot.face.size);
  }
  update(): void {
    const { robot } = this;
    this.face.mood = robot.fallen ? 'dizzy' : robot.tilt > 0.12 || robot.pushForce.lengthSq() > 0 ? 'worried' : 'calm';
  }
}

/** Colours every motor by its load: blue rests, red gives all it has. A dead motor is black. */
export class MotorHeat {
  private readonly viz: Viz;
  private readonly motors: readonly Motor[];
  private shown = true;
  constructor(viz: Viz, robot: LeggedRobot) {
    this.viz = viz;
    this.motors = robot.motors.filter((m) => robot.sim.idOf('GEOM', m.name) >= 0);
  }
  set visible(on: boolean) {
    this.shown = on;
    if (!on) for (const m of this.motors) this.viz.tint(m.name, MATERIALS.graphite.color);
  }
  update(): void {
    if (!this.shown) return;
    for (let i = 0; i < this.motors.length; i++) {
      const m = this.motors[i];
      this.viz.tint(m.name, m.enabled ? heat(m.load) : MATERIALS.rubber.color, m.enabled ? 0.35 : 0);
    }
  }
}
