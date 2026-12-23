import { Quaternion } from 'three';
import { QOS, v } from '@kit';
import type { ActuatorRef, BodyRef, Ros, Sim } from '@kit';
import type { GridMap, Spot } from './l7b-plan-map.ts';

const WHEEL = 0.028, TRACK = 0.088; // metres: wheel radius, distance between the wheels
/** Room (m) that a planner keeps between the middle of the rover and a wall. */
export const ROVER_RADIUS = 0.075;

const wheel = (name: string, side: number) => `
  <body name="rover_${name}" pos="0 ${(side * TRACK) / 2} 0"><joint name="rover_${name}" axis="0 1 0" damping=".0004" armature=".0001"/>
    <geom type="cylinder" size="${WHEEL} .003" euler="90 0 0" mass=".04" friction="1.2 .005 .0001" material="rubber"/>
    <geom type="cylinder" size="${WHEEL} .009" euler="90 0 0" mass=".01" contype="0" conaffinity="0" material="rubber"/>
    <geom type="cylinder" size=".013 .0105" euler="90 0 0" mass=".005" contype="0" conaffinity="0" material="brass"/>
  </body>`;

/** The rover's body. Goes into <worldbody>; `turn` is in degrees, 0 looks along x. */
export const roverBody = ({ x, y }: Readonly<Spot>, turn = 0): string => `
  <body name="rover" pos="${x} ${y} ${WHEEL}" euler="0 0 ${turn}"><freejoint/>
    <geom type="box" size=".058 .033 .013" pos="0 0 .012" mass=".5" material="shell"/>
    <geom type="box" size=".034 .028 .008" pos="-.012 0 .033" mass=".04" material="sky"/>
    <geom type="sphere" size=".009" pos=".045 0 -.0188" mass=".01" friction=".01 .005 .0001" priority="1" material="steel"/>
    <geom type="sphere" size=".009" pos="-.045 0 -.0188" mass=".01" friction=".01 .005 .0001" priority="1" material="steel"/>
    <body name="rover_head" pos=".05 0 .02" euler="0 0 90"/>
    ${wheel('left', 1)}${wheel('right', -1)}
  </body>`;

/** Its two wheel motors. Goes into <actuator>. */
export const roverMotors = ['left', 'right'].map((side) =>
  `<velocity name="rover_${side}" joint="rover_${side}" kv=".02" forcerange="-.1 .1"/>`).join('');

const UPRIGHT = v(0, 0, 1);

/**
 * A rover that drives plans the way Nav2 does it, with these nodes: /map_server (/map), /planner_server (/map to /plan),
 * /controller_server (follows /plan with /tf, sends /cmd_vel), /bt_navigator (navigate_to_pose) and /base (wheels,
 * /odom, /tf). A challenge plans in its own way, calls `drive` with the result, and `step` before every physics step.
 */
export class Navigation {
  readonly rover: BodyRef;
  /** Under way to a goal. */
  driving = false;
  /** Goals reached so far. */
  arrivals = 0;
  /** Leg of the plan the rover is on, and metres driven since the start of this drive. */
  leg = 0;
  driven = 0;
  /** Metres of plan still ahead. */
  remaining = 0;
  /** Top speed in m/s; 0 makes it wait. */
  speed = 0.4;

  /** Call it when cells of the map have changed. */
  readonly publishMap: () => void;
  private readonly sendPlan: (path: readonly Readonly<Spot>[]) => void;
  private readonly sendGoal: (to: Readonly<Spot>) => void;
  private readonly turnWheels: () => void;
  private readonly last = v(0, 0, 0);

  constructor({ sim, ros, map }: { sim: Sim; ros: Ros; map: GridMap }) {
    const rover = this.rover = sim.body('rover');
    this.last.copy(rover.pos);

    const server = ros.node('/map_server');
    const mapTopic = server.publisher('/map', 'nav_msgs/msg/OccupancyGrid', QOS.latched);
    mapTopic.msg.header.frame_id = 'map';
    Object.assign(mapTopic.msg.info, { resolution: map.cell, width: map.cols, height: map.rows });
    mapTopic.msg.info.origin.position.x = (-map.cols * map.cell) / 2;
    mapTopic.msg.info.origin.position.y = (-map.rows * map.cell) / 2;
    ros.node('/static_transform_publisher').staticTransform('map', 'odom', v(0, 0, 0)); // the wheels never slip here
    this.publishMap = () => {
      mapTopic.msg.data = map.data as Int8Array<ArrayBuffer>;
      mapTopic.publish();
    };
    this.publishMap();

    // --- /base: /cmd_vel to wheel speeds, and where it is to /odom and /tf ---
    const base = ros.node('/base');
    const odom = base.publisher('/odom', 'nav_msgs/msg/Odometry'), moved = base.transform('odom', 'base_link');
    odom.msg.header.frame_id = 'odom';
    odom.msg.child_frame_id = 'base_link';
    const command = base.subscribe('/cmd_vel', 'geometry_msgs/msg/Twist');
    const motors: ActuatorRef[] = [sim.actuator('rover_left'), sim.actuator('rover_right')];
    const heading = new Quaternion(), forwards = v(1, 0, 0);
    this.turnWheels = () => {
      const { latest } = command;
      const ahead = latest ? latest.linear.x : 0, turn = latest ? (latest.angular.z * TRACK) / 2 : 0;
      motors[0].ctrl = (ahead - turn) / WHEEL;
      motors[1].ctrl = (ahead + turn) / WHEEL;
    };
    base.timer(0.02, () => {
      const { pos, quat, vel, spin } = rover;
      forwards.set(1, 0, 0).applyQuaternion(quat);
      heading.setFromAxisAngle(UPRIGHT, Math.atan2(forwards.y, forwards.x));
      odom.msg.pose.pose.position = pos;
      odom.msg.pose.pose.orientation = heading;
      odom.msg.twist.twist.linear.x = vel.dot(forwards);
      odom.msg.twist.twist.angular.z = spin.z;
      odom.publish();
      moved.send(pos, heading);
    });

    // --- /planner_server: only says what the challenge has planned ---
    const planner = ros.node('/planner_server'), plan = planner.publisher('/plan', 'nav_msgs/msg/Path');
    planner.subscribe('/map', 'nav_msgs/msg/OccupancyGrid', null, QOS.latched);
    plan.msg.header.frame_id = 'map';
    this.sendPlan = (path) => {
      plan.msg.poses = path.map(({ x, y }) => ({
        header: { stamp: { sec: 0, nanosec: 0 }, frame_id: 'map' },
        pose: { position: { x, y, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } },
      }));
      plan.publish();
    };

    // --- /bt_navigator: owns the goal ---
    const navigator = ros.node('/bt_navigator');
    const goals = navigator.actionServer('/navigate_to_pose', 'nav2_msgs/action/NavigateToPose', {
      onGoal: () => this.driving, // only the planner of this challenge starts a drive
    });

    // --- /controller_server: chases a point a little ahead on the plan ---
    const controller = ros.node('/controller_server'), where = controller.tf;
    const velocity = controller.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');
    const heard = controller.subscribe('/plan', 'nav_msgs/msg/Path', () => { this.leg = 0; });
    const nose = v(1, 0, 0);
    controller.timer(0.02, () => {
      const { linear, angular } = velocity.msg, goal = goals.active;
      linear.x = angular.z = 0;
      const pose = where.lookup('map', 'base_link'), poses = heard.latest?.poses;
      if (goal && pose && poses && poses.length > 1) {
        const { x, y } = pose.pos;
        // Move on to the next leg once the rover is past the end of this one.
        let along = 0, length = 0;
        for (; ; this.leg++) {
          const a = poses[this.leg].pose.position, b = poses[this.leg + 1].pose.position;
          length = Math.hypot(b.x - a.x, b.y - a.y);
          along = length > 0 ? ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / length : 0;
          if (along < length - 0.012 || this.leg + 2 >= poses.length) break;
        }
        const a = poses[this.leg].pose.position, b = poses[this.leg + 1].pose.position;
        const ahead = length > 0 ? Math.min(1, Math.max(0, along + LOOK_AHEAD) / length) : 1;
        const dx = a.x + (b.x - a.x) * ahead - x, dy = a.y + (b.y - a.y) * ahead - y;
        nose.set(1, 0, 0).applyQuaternion(pose.quat);
        const off = Math.atan2(nose.x * dy - nose.y * dx, nose.x * dx + nose.y * dy);
        this.remaining = Math.hypot(b.x - x, b.y - y);
        // Slow down for a sharp corner and for the end.
        let limit = Math.sqrt(2 * SLOW_DOWN * Math.max(0, length - along)) + 0.05;
        for (let i = this.leg + 1; i + 1 < poses.length; i++) {
          this.remaining += Math.hypot(poses[i + 1].pose.position.x - poses[i].pose.position.x, poses[i + 1].pose.position.y - poses[i].pose.position.y);
        }
        if (this.leg + 2 < poses.length) {
          const c = poses[this.leg + 2].pose.position;
          const bend = Math.abs(angle(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)));
          if (bend < 0.3) limit = Infinity;
        }
        if (this.remaining < 0.02) goal.succeed();
        else if (this.speed > 0) {
          linear.x = Math.abs(off) > 0.5 ? 0 : Math.min(this.speed, limit) * Math.cos(off);
          angular.z = Math.max(-4, Math.min(4, 7 * off));
        }
        goal.feedback.distance_remaining = this.remaining;
        goal.feedback.current_pose.pose.position = pose.pos;
        goal.publishFeedback();
      }
      velocity.publish();
    });

    const client = ros.node('/player').actionClient('/navigate_to_pose', 'nav2_msgs/action/NavigateToPose');
    this.sendGoal = ({ x, y }) => client.send({ pose: { header: { frame_id: 'map' }, pose: { position: { x, y, z: 0 } } } }, {
      onEnd: (status) => {
        this.driving = false;
        if (status === 'succeeded') this.arrivals++;
      },
    });
  }

  /** Publishes a new plan and sends its last point as a goal. */
  drive(path: readonly Readonly<Spot>[]): void {
    this.driving = true;
    this.driven = 0;
    this.replan(path);
    this.sendGoal(path[path.length - 1]);
  }

  /** A better plan for the goal under way. */
  replan(path: readonly Readonly<Spot>[]): void { this.sendPlan(path); }

  /** Call before every physics step. */
  step(): void {
    this.turnWheels();
    const { pos } = this.rover;
    if (this.driving) this.driven += Math.hypot(pos.x - this.last.x, pos.y - this.last.y);
    this.last.copy(pos);
  }
}
const LOOK_AHEAD = 0.07, SLOW_DOWN = 0.5; // metres, m/s²
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
