import { Quaternion } from 'three';
import { QOS, v } from '@kit';
import type { ActuatorRef, BodyRef, JointRef, Ros, SensorRef, Sim } from '@kit';
import { roverBody, roverMotors } from './l7b-plan-rover.ts';
import type { Spot } from './l7b-plan-map.ts';

/** The rover of this level with a lidar and with odometry from its wheels, for the challenges about maps and places. */

const WHEEL = 0.028, TRACK = 0.088; // metres, as in l7b-plan-rover.ts
const LIDAR_UP = 0.052; // metres above the wheel axle
/** Walls must be taller than the lidar beam. */
export const WALL_HEIGHT = 0.1;

/** A place on the floor and a heading in radians. */
export interface Pose extends Spot { yaw: number }
export const turned = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Where `b`, given as seen from `a`, is in the frame of `a`. */
export function compose(a: Readonly<Pose>, b: Readonly<Pose>, out: Pose): Pose {
  const c = Math.cos(a.yaw), s = Math.sin(a.yaw), x = a.x + c * b.x - s * b.y, y = a.y + s * b.x + c * b.y;
  out.x = x;
  out.y = y;
  out.yaw = turned(a.yaw + b.yaw);
  return out;
}
/** `b` as seen from `a`. */
export function seenFrom(a: Readonly<Pose>, b: Readonly<Pose>, out: Pose): Pose {
  const c = Math.cos(a.yaw), s = Math.sin(a.yaw), dx = b.x - a.x, dy = b.y - a.y, { yaw } = b;
  out.x = c * dx + s * dy;
  out.y = -s * dx + c * dy;
  out.yaw = turned(yaw - a.yaw);
  return out;
}

/** How the lidar looks: number of beams, width of the view in degrees, reach in metres, spread of its error in metres. */
export interface Fan { rays: number; view: number; reach: number; noise: number }
const angleOf = ({ rays, view }: Fan, i: number): number =>
  ((view >= 360 ? (360 * i) / rays : -view / 2 + (view * i) / (rays - 1)) * Math.PI) / 180;

/** The rover with a lidar in its middle. Goes into <worldbody>. */
export const lidarRover = (at: Readonly<Spot>, turn: number, fan: Fan): string => roverBody(at, turn).replace('<freejoint/>', `<freejoint/>
  <geom name="lidar" type="cylinder" size=".02 .011" pos="0 0 ${LIDAR_UP}" mass=".02" contype="0" conaffinity="0" material="graphite"/>
  ${Array.from({ length: fan.rays }, (_, i) => `<site name="ray${i}" group="4" pos="0 0 ${LIDAR_UP}" zaxis="${Math.cos(angleOf(fan, i))} ${Math.sin(angleOf(fan, i))} 0"/>`).join('')}`);

/** Motors and beams. Goes beside <worldbody>. */
export const roverParts = (fan: Fan, motors = ''): string => `<actuator>${roverMotors}${motors}</actuator>
  <sensor>${Array.from({ length: fan.rays }, (_, i) => `<rangefinder name="ray${i}" site="ray${i}"/>`).join('')}</sensor>`;

const UPRIGHT = v(0, 0, 1);

/** The pose of the real rover, for judging the player and for drawing. */
export function truePose(rover: Pick<BodyRef, 'pos' | 'quat'>, out: Pose): Pose {
  const { x: qx, y: qy, z: qz, w } = rover.quat;
  out.x = rover.pos.x;
  out.y = rover.pos.y;
  out.yaw = Math.atan2(2 * (w * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
  return out;
}

/** Nodes /base (/cmd_vel to wheels, wheels to /odom and /tf) and /lidar (/scan). */
export class Base {
  readonly rover: BodyRef;
  /** Where the wheels say it is. */
  readonly odom: Pose;
  /** The last scan: metres per beam, Infinity where nothing came back. */
  readonly ranges: number[];
  readonly angles: readonly number[];
  /** Number of scans so far. */
  scans = 0;
  private readonly wheels: JointRef[];
  private readonly turnWheels: () => void;
  private readonly wear: readonly [number, number];
  private readonly exact: boolean;

  /** `wear` is how much bigger each wheel is believed to be than it is; `exact` publishes the true pose instead. */
  constructor({ sim, ros, rng, fan, wear = [0, 0], exact = false, every = 0.1 }: {
    sim: Sim; ros: Ros; rng: { gauss(mean?: number, sigma?: number): number }; fan: Fan; wear?: readonly [number, number]; exact?: boolean; every?: number;
  }) {
    this.rover = sim.body('rover');
    this.wear = wear;
    this.exact = exact;
    this.odom = truePose(this.rover, { x: 0, y: 0, yaw: 0 });
    this.wheels = [sim.joint('rover_left'), sim.joint('rover_right')];
    const motors: ActuatorRef[] = [sim.actuator('rover_left'), sim.actuator('rover_right')];
    const base = ros.node('/base'), command = base.subscribe('/cmd_vel', 'geometry_msgs/msg/Twist');
    this.turnWheels = () => {
      const { latest } = command, ahead = latest ? latest.linear.x : 0, turn = latest ? (latest.angular.z * TRACK) / 2 : 0;
      motors[0].ctrl = (ahead - turn) / WHEEL;
      motors[1].ctrl = (ahead + turn) / WHEEL;
    };
    const said = base.publisher('/odom', 'nav_msgs/msg/Odometry'), moved = base.transform('odom', 'base_link');
    said.msg.header.frame_id = 'odom';
    said.msg.child_frame_id = 'base_link';
    const at = v(0, 0, 0), heading = new Quaternion(), { wheels } = this;
    base.timer(0.02, () => {
      const { x, y, yaw } = this.odom, left = wheels[0].vel * WHEEL * (1 + wear[0]), right = wheels[1].vel * WHEEL * (1 + wear[1]);
      said.msg.twist.twist.linear.x = (left + right) / 2;
      said.msg.twist.twist.angular.z = (right - left) / TRACK;
      said.msg.pose.pose.position = at.set(x, y, 0);
      said.msg.pose.pose.orientation = heading.setFromAxisAngle(UPRIGHT, yaw);
      said.publish();
      moved.send(at, heading);
    });

    this.angles = Array.from({ length: fan.rays }, (_, i) => angleOf(fan, i));
    this.ranges = this.angles.map(() => Infinity);
    const lidar = ros.node('/lidar'), scan = lidar.publisher('/scan', 'sensor_msgs/msg/LaserScan', QOS.sensor);
    lidar.staticTransform('base_link', 'laser', v(0, 0, LIDAR_UP));
    Object.assign(scan.msg, {
      angle_min: this.angles[0], angle_max: this.angles[fan.rays - 1], angle_increment: this.angles[1] - this.angles[0],
      scan_time: every, range_min: 0.03, range_max: fan.reach,
    });
    scan.msg.header.frame_id = 'laser';
    const beams: SensorRef[] = this.angles.map((_, i) => sim.sensor(`ray${i}`));
    lidar.timer(every, () => {
      for (let i = 0; i < beams.length; i++) {
        const range = beams[i].value;
        this.ranges[i] = scan.msg.ranges[i] = range < 0 || range > fan.reach ? Infinity : range + rng.gauss(0, fan.noise);
      }
      this.scans++;
      scan.publish();
    });
  }

  /** Call before every physics step. */
  step(dt: number): void {
    this.turnWheels();
    const { odom, wheels, wear } = this;
    if (this.exact) return void truePose(this.rover, odom);
    const left = wheels[0].vel * WHEEL * (1 + wear[0]), right = wheels[1].vel * WHEEL * (1 + wear[1]);
    odom.yaw = turned(odom.yaw + ((right - left) / TRACK) * dt);
    odom.x += ((left + right) / 2) * Math.cos(odom.yaw) * dt;
    odom.y += ((left + right) / 2) * Math.sin(odom.yaw) * dt;
  }
}

/** Node that says where the odometry frame lies on the map: the job of AMCL and of SLAM. */
export function mapFrame(ros: Ros, name: string): { readonly node: ReturnType<Ros['node']>; send(frame: Readonly<Pose>): void } {
  const node = ros.node(name), frame = node.transform('map', 'odom'), at = v(0, 0, 0), heading = new Quaternion();
  return { node, send: ({ x, y, yaw }) => frame.send(at.set(x, y, 0), heading.setFromAxisAngle(UPRIGHT, yaw)) };
}

/** Turns a stick into /cmd_vel: up is ahead, sideways turns. */
export function teleop(ros: Ros, stick: { readonly value: { readonly x: number; readonly y: number } }, speed = 0.35, turn = 2.4): (on: boolean) => void {
  const node = ros.node('/teleop_twist_joy'), velocity = node.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');
  let active = true;
  node.timer(0.04, () => {
    if (!active) return;
    const { x, y } = stick.value;
    velocity.msg.linear.x = y * speed;
    velocity.msg.angular.z = -x * turn;
    velocity.publish();
  });
  return (on) => { active = on; };
}

/** Stick position that leads from a pose to a point, for solutions. */
export function steer(from: Readonly<Pose>, to: Readonly<Spot>): { x: number; y: number } {
  const off = turned(Math.atan2(to.y - from.y, to.x - from.x) - from.yaw);
  return { x: Math.max(-1, Math.min(1, -2 * off)), y: Math.abs(off) > 0.6 ? 0 : Math.cos(off) };
}

/**
 * /planner_server (/map to /plan; `map` is false where there is none), /bt_navigator (navigate_to_pose) and
 * /controller_server, which follows the plan by /tf: when the robot is wrong about where it is, it really drives to the
 * wrong place.
 */
export class Autopilot {
  driving = false;
  speed: number;
  /** Goals reached, as far as the robot knows. */
  arrivals = 0;
  private readonly sendPlan: (path: readonly Readonly<Spot>[]) => void;
  private readonly halt: () => void;

  constructor(ros: Ros, speed = 0.35, map = true) {
    this.speed = speed;
    const planner = ros.node('/planner_server'), plan = planner.publisher('/plan', 'nav_msgs/msg/Path');
    plan.msg.header.frame_id = 'map';
    if (map) planner.subscribe('/map', 'nav_msgs/msg/OccupancyGrid', null, QOS.latched);
    const goals = ros.node('/bt_navigator').actionServer('/navigate_to_pose', 'nav2_msgs/action/NavigateToPose', { onGoal: () => this.driving });
    const client = ros.node('/player').actionClient('/navigate_to_pose', 'nav2_msgs/action/NavigateToPose');
    this.sendPlan = (path) => {
      plan.msg.poses = path.map(({ x, y }) => ({
        header: { stamp: { sec: 0, nanosec: 0 }, frame_id: 'map' },
        pose: { position: { x, y, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } },
      }));
      plan.publish();
      const { x, y } = path[path.length - 1];
      client.send({ pose: { header: { frame_id: 'map' }, pose: { position: { x, y, z: 0 } } } });
    };

    const controller = ros.node('/controller_server'), where = controller.tf, nose = v(1, 0, 0);
    const velocity = controller.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');
    let leg = 0;
    const heard = controller.subscribe('/plan', 'nav_msgs/msg/Path', () => { leg = 0; });
    this.halt = () => {
      velocity.msg.linear.x = velocity.msg.angular.z = 0;
      velocity.publish();
      goals.active?.abort();
    };
    controller.timer(0.02, () => {
      const goal = goals.active, pose = where.lookup('map', 'base_link'), poses = heard.latest?.poses;
      if (!this.driving) return;
      const { linear, angular } = velocity.msg;
      if (!goal || !pose || !poses?.length) { // also when the player cancels the goal in the inspector
        linear.x = angular.z = 0;
        velocity.publish();
        return;
      }
      const { x, y } = pose.pos;
      while (leg < poses.length - 1 && Math.hypot(poses[leg].pose.position.x - x, poses[leg].pose.position.y - y) < 0.05) leg++;
      const to = poses[leg].pose.position, dx = to.x - x, dy = to.y - y, far = Math.hypot(dx, dy), last = leg === poses.length - 1;
      nose.set(1, 0, 0).applyQuaternion(pose.quat);
      const off = Math.atan2(nose.x * dy - nose.y * dx, nose.x * dx + nose.y * dy);
      linear.x = Math.abs(off) > 0.5 ? 0 : Math.min(this.speed, last ? 2 * far + 0.04 : this.speed) * Math.cos(off);
      angular.z = Math.max(-3, Math.min(3, 6 * off));
      goal.feedback.distance_remaining = far;
      for (let i = leg + 1; i < poses.length; i++) {
        const a = poses[i - 1].pose.position, b = poses[i].pose.position;
        goal.feedback.distance_remaining += Math.hypot(b.x - a.x, b.y - a.y);
      }
      goal.publishFeedback();
      if (last && far < 0.015) {
        linear.x = angular.z = 0;
        goal.succeed();
        this.driving = false;
        this.arrivals++;
      }
      velocity.publish();
    });
  }

  go(path: readonly Readonly<Spot>[]): void {
    this.driving = true;
    this.sendPlan(path);
  }

  stop(): void {
    this.driving = false;
    this.halt();
  }
}
