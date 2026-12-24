import { Vector3 } from 'three';
import type { ActuatorRef, BodyRef, JointRef, Sim } from '@kit';

/**
 * Shared by the grippers that hold without squeezing. Everything moves in the plane of the screen (x and z, and a turn
 * around y), so that a load can swing, tip and fall, but not leave the picture.
 */

/** Things that are only looked at, and gripper parts that touch loads but not each other. */
export const CLASSES = `<default>
  <default class="ghost"><geom contype="0" conaffinity="0" mass="0"/></default>
  <default class="tool"><geom contype="1" conaffinity="0" solref=".004 1"/></default>
</default>`;

export const planar = (name: string) =>
  `<joint name="${name}_x" type="slide" axis="1 0 0"/><joint name="${name}_z" type="slide" axis="0 0 1"/><joint name="${name}_turn" axis="0 1 0"/>`;

/** The two rails that carry the gripper. It weighs nothing, so that its motors only feel the load. */
export const crane = (x: number, z: number, parts: string) => `<body name="tool" pos="${x} 0 ${z}" gravcomp="1">
  <joint name="tool_x" type="slide" axis="1 0 0"/><joint name="tool_z" type="slide" axis="0 0 1"/>${parts}</body>`;

export const craneMotors = (sideways = 400, up = sideways) => ([['x', sideways], ['z', up]] as const)
  .map(([axis, force]) => `<position name="tool_${axis}" joint="tool_${axis}" kp="20000" dampratio="1.5" forcerange="-${force} ${force}"/>`).join('');

/** Follows a goal like a hand does: soft start, soft stop. A wild jump of the goal still means a hard jerk. */
export class Follow {
  pos: number;
  private vel = 0;
  private readonly eager: number;
  private readonly speed: number;
  private readonly jerk: number;
  constructor(pos: number, eager = 9, speed = 0.7, jerk = 9) {
    this.pos = pos;
    this.eager = eager;
    this.speed = speed;
    this.jerk = jerk;
  }

  /** `most` holds back the speed upwards, for a hand that takes up a weight. */
  step(goal: number, dt: number, most = Infinity): number {
    const { eager, speed, jerk } = this;
    const push = eager * eager * (goal - this.pos) - 2 * eager * this.vel;
    this.vel += Math.max(-jerk, Math.min(jerk, push)) * dt;
    this.vel = Math.max(-speed, Math.min(speed, most, this.vel));
    return (this.pos += this.vel * dt);
  }
}

/** Moves the body made by `crane` to a point in the plane. */
export class Crane {
  readonly body: BodyRef;
  private readonly x0: number;
  private readonly z0: number;
  private readonly x: Follow;
  private readonly z: Follow;
  private readonly motorX: ActuatorRef;
  private readonly motorZ: ActuatorRef;
  constructor(sim: Sim, eager?: number, speed?: number, jerk?: number) {
    this.body = sim.body('tool');
    this.x0 = this.body.pos.x;
    this.z0 = this.body.pos.z;
    this.x = new Follow(this.x0, eager, speed, jerk);
    this.z = new Follow(this.z0, eager, speed, jerk);
    this.motorX = sim.actuator('tool_x');
    this.motorZ = sim.actuator('tool_z');
  }

  step(x: number, z: number, dt: number, mostUp?: number): void {
    this.motorX.ctrl = this.x.step(x, dt) - this.x0;
    this.motorZ.ctrl = this.z.step(z, dt, mostUp) - this.z0;
  }
}

/** A load with the joints of `planar`. */
export class Load {
  readonly body: BodyRef;
  /** The last point given to `find`, seen from the load itself. */
  lx = 0;
  lz = 0;
  private readonly x: JointRef;
  private readonly z: JointRef;
  private readonly turning: JointRef;
  private readonly x0: number;
  private readonly z0: number;
  private readonly at = new Vector3();
  private readonly force = new Vector3();
  constructor(sim: Sim, name: string) {
    this.body = sim.body(name);
    this.x = sim.joint(`${name}_x`);
    this.z = sim.joint(`${name}_z`);
    this.turning = sim.joint(`${name}_turn`);
    this.x0 = sim.model.body_pos[3 * this.body.id];
    this.z0 = sim.model.body_pos[3 * this.body.id + 2];
  }

  get turn(): number { return this.turning.pos; }
  get speed(): number { return Math.abs(this.x.vel) + Math.abs(this.z.vel) + 0.1 * Math.abs(this.turning.vel); }

  place(x: number, z: number, turn = 0): void {
    this.x.pos = x - this.x0;
    this.z.pos = z - this.z0;
    this.turning.pos = turn;
    this.x.vel = this.z.vel = this.turning.vel = 0;
  }

  /** Where is this world point, seen from the load? */
  find(x: number, z: number): this {
    const dx = x - this.x0 - this.x.pos, dz = z - this.z0 - this.z.pos, c = Math.cos(this.turn), s = Math.sin(this.turn);
    this.lx = dx * c - dz * s;
    this.lz = dx * s + dz * c;
    return this;
  }

  /** Pulls load and gripper together at a world point: `up` along the load's own z, `along` its own x. */
  pull(tool: BodyRef, x: number, z: number, up: number, along = 0): void {
    const c = Math.cos(this.turn), s = Math.sin(this.turn);
    this.at.set(x, 0, z);
    this.body.push(this.force.set(up * s + along * c, 0, up * c - along * s), this.at);
    tool.push(this.force.negate(), this.at);
  }
}
