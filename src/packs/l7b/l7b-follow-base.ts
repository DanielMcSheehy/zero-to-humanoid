import { Quaternion, Vector3 } from 'three';
import { QOS } from '@kit';
import type { ActuatorRef, BodyRef, Ros, Sim } from '@kit';
import { GridMap } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';

const WHEEL = 0.028, TRACK = 0.088; // metres, as in l7b-plan-rover.ts
const UPRIGHT = new Vector3(0, 0, 1);

export const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
export const limit = (x: number, most: number): number => Math.max(-most, Math.min(most, x));

/**
 * The shared rover without a planner or a controller: node /base turns /cmd_vel into wheel speeds, within the
 * accelerations it can manage, and tells where it is on /odom and /tf. Call `step` before every physics step.
 */
export class Base {
  readonly rover: BodyRef;
  /** Where the rover looks, in radians from x, and what the wheels are told now. */
  heading = 0;
  speed = 0;
  spin = 0;
  private readonly drive: (dt: number) => void;

  /** `gain` and `spinUp` are the most the speed (m/s²) and the turning (rad/s²) may change. */
  constructor({ sim, ros, gain = 1.5, spinUp = 40 }: { sim: Sim; ros: Ros; gain?: number; spinUp?: number }) {
    const rover = this.rover = sim.body('rover'), nose = new Vector3(), turn = new Quaternion();
    const base = ros.node('/base');
    ros.node('/static_transform_publisher').staticTransform('map', 'odom', new Vector3());
    const odom = base.publisher('/odom', 'nav_msgs/msg/Odometry'), moved = base.transform('odom', 'base_link');
    odom.msg.header.frame_id = 'odom';
    odom.msg.child_frame_id = 'base_link';
    const command = base.subscribe('/cmd_vel', 'geometry_msgs/msg/Twist');
    const motors: ActuatorRef[] = [sim.actuator('rover_left'), sim.actuator('rover_right')];
    const look = () => {
      nose.set(1, 0, 0).applyQuaternion(rover.quat);
      this.heading = Math.atan2(nose.y, nose.x);
    };
    look();
    base.timer(0.02, () => {
      odom.msg.pose.pose.position = rover.pos;
      odom.msg.pose.pose.orientation = turn.setFromAxisAngle(UPRIGHT, this.heading);
      odom.msg.twist.twist.linear.x = rover.vel.dot(nose);
      odom.msg.twist.twist.angular.z = rover.spin.z;
      odom.publish();
      moved.send(rover.pos, turn);
    });
    this.drive = (dt) => {
      look();
      const { latest } = command;
      this.speed += limit((latest ? latest.linear.x : 0) - this.speed, gain * dt);
      this.spin += limit((latest ? latest.angular.z : 0) - this.spin, spinUp * dt);
      motors[0].ctrl = (this.speed - (this.spin * TRACK) / 2) / WHEEL;
      motors[1].ctrl = (this.speed + (this.spin * TRACK) / 2) / WHEEL;
    };
  }

  step(dt: number): void { this.drive(dt); }
}

/** Node /map_server: sends the boxes on /map once, for everyone who joins later too. */
export function serveMap(ros: Ros, boxes: readonly Box[], half: Readonly<Spot>, cell = 0.05): void {
  const map = new GridMap(Math.round((2 * half.x) / cell), Math.round((2 * half.y) / cell), cell).fill(boxes);
  const topic = ros.node('/map_server').publisher('/map', 'nav_msgs/msg/OccupancyGrid', QOS.latched);
  topic.msg.header.frame_id = 'map';
  Object.assign(topic.msg.info, { resolution: cell, width: map.cols, height: map.rows });
  topic.msg.info.origin.position.x = -half.x;
  topic.msg.info.origin.position.y = -half.y;
  topic.msg.data = map.data as Int8Array<ArrayBuffer>;
  topic.publish();
}
