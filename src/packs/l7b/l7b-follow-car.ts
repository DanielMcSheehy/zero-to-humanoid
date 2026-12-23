import { Quaternion, Vector3 } from 'three';
import { defineMessage } from '@kit';
import type { BodyRef, Ros, Sim } from '@kit';
import type { Spot } from './l7b-plan-map.ts';

interface Header { stamp: { sec: number; nanosec: number }; frame_id: string }
declare module '../../ros/messages.ts' {
  interface Messages {
    'ackermann_msgs/msg/AckermannDriveStamped': {
      header: Header;
      drive: { steering_angle: number; steering_angle_velocity: number; speed: number; acceleration: number; jerk: number };
    };
  }
}
defineMessage('ackermann_msgs/msg/AckermannDriveStamped', () => ({
  header: { stamp: { sec: 0, nanosec: 0 }, frame_id: '' },
  drive: { steering_angle: 0, steering_angle_velocity: 0, speed: 0, acceleration: 0, jerk: 0 },
}));

const WHEEL = 0.023, TRACK = 0.086, AXLES = 0.12; // metres: wheel radius, between the sides, between the axles
/** The most the front wheels turn, in radians, and how quickly their servo follows, in seconds. */
export const LOCK = 0.6;
const SERVO = 0.12;
/** From the middle of the car to its front axle. */
export const NOSE = AXLES / 2;
const GAIN = 1.2; // m/s²

const tyre = (name: string) => `<joint name="car_${name}" axis="0 1 0" damping=".0002" armature=".00005"/>
  <geom type="cylinder" size="${WHEEL} .003" euler="90 0 0" mass=".03" friction="1.3 .005 .0001" material="rubber"/>
  <geom type="cylinder" size="${WHEEL} .009" euler="90 0 0" mass=".005" contype="0" conaffinity="0" material="rubber"/>
  <geom type="cylinder" size=".011 .0105" euler="90 0 0" mass=".002" contype="0" conaffinity="0" material="brass"/>`;

/** A small car that steers with its front wheels. Goes into <worldbody>; `turn` is in degrees. */
export const carBody = ({ x, y }: Readonly<Spot>, turn = 0): string => `
  <body name="car" pos="${x} ${y} ${WHEEL}" euler="0 0 ${turn}"><freejoint/>
    <geom type="box" size=".082 .03 .01" pos="0 0 .012" mass=".4" material="shell"/>
    <geom type="box" size=".034 .027 .011" pos="-.014 0 .032" mass=".04" material="sky"/>
    <body name="car_head" pos=".075 0 .016" euler="0 0 90"/>
    ${[1, -1].map((side) => `<body pos="${-AXLES / 2} ${(side * TRACK) / 2} 0">${tyre(side > 0 ? 'rear_left' : 'rear_right')}</body>
    <body pos="${AXLES / 2} ${(side * TRACK) / 2} 0"><joint name="car_steer_${side > 0 ? 'left' : 'right'}" axis="0 0 1" damping=".002" armature=".0001" range="-40 40" limited="true"/>
      <geom type="box" size=".006 .006 .003" mass=".005" contype="0" conaffinity="0" material="graphite"/>
      <body>${tyre(side > 0 ? 'front_left' : 'front_right')}</body></body>`).join('')}
  </body>`;
/** Goes into <actuator>. */
export const carMotors = `${['left', 'right'].map((side) => `
  <velocity name="car_drive_${side}" joint="car_rear_${side}" kv=".02" forcerange="-.12 .12"/>
  <position name="car_steer_${side}" joint="car_steer_${side}" kp=".6" kv=".02" forcerange="-.3 .3"/>`).join('')}`;

/** Node /car: does what /ackermann_cmd says, and tells where it is on /odom. Call `step` before every physics step. */
export class Car {
  readonly body: BodyRef;
  heading = 0;
  speed = 0;
  /** Angle of the front wheels now, in radians, left is positive. */
  steer = 0;
  /** The middle of the front axle. */
  readonly nose = new Vector3();
  private readonly drive: (dt: number) => void;

  constructor({ sim, ros }: { sim: Sim; ros: Ros }) {
    const body = this.body = sim.body('car'), ahead = new Vector3(), up = new Vector3(0, 0, 1), turn = new Quaternion();
    const node = ros.node('/car'), odom = node.publisher('/odom', 'nav_msgs/msg/Odometry');
    ros.node('/static_transform_publisher').staticTransform('map', 'odom', new Vector3());
    const moved = node.transform('odom', 'base_link');
    odom.msg.header.frame_id = 'odom';
    odom.msg.child_frame_id = 'base_link';
    const command = node.subscribe('/ackermann_cmd', 'ackermann_msgs/msg/AckermannDriveStamped');
    const wheels = [sim.actuator('car_drive_left'), sim.actuator('car_drive_right')], rods = [sim.actuator('car_steer_left'), sim.actuator('car_steer_right')];
    const look = () => {
      ahead.set(1, 0, 0).applyQuaternion(body.quat);
      this.heading = Math.atan2(ahead.y, ahead.x);
      this.nose.copy(body.pos).addScaledVector(ahead, NOSE);
    };
    look();
    node.timer(0.01, () => {
      odom.msg.pose.pose.position = body.pos;
      odom.msg.pose.pose.orientation = turn.setFromAxisAngle(up, this.heading);
      odom.msg.twist.twist.linear.x = this.speed;
      odom.msg.twist.twist.angular.z = body.spin.z;
      odom.publish();
      moved.send(body.pos, turn);
    });
    this.drive = (dt) => {
      look();
      const wanted = command.latest?.drive, more = (wanted?.speed ?? 0) - this.speed;
      this.speed += Math.max(-3 * GAIN * dt, Math.min(GAIN * dt, more));
      this.steer += ((wanted?.steering_angle ?? 0) - this.steer) * (dt / SERVO);
      const bend = Math.tan(this.steer) / AXLES; // both rear wheels roll around the same middle
      for (let i = 0; i < 2; i++) {
        const side = ((i === 0 ? 1 : -1) * TRACK) / 2;
        wheels[i].ctrl = (this.speed * (1 - side * bend)) / WHEEL;
        rods[i].ctrl = Math.atan(Math.tan(this.steer) / (1 - side * bend)); // Ackermann: the inner wheel turns more
      }
    };
  }

  step(dt: number): void { this.drive(dt); }

  /** Puts the car down somewhere, at rest and with straight wheels. */
  place(x: number, y: number, heading: number): void {
    this.speed = this.steer = 0;
    this.body.place(new Vector3(x, y, WHEEL), new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), heading));
  }
}
