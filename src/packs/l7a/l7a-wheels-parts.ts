import { InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';
import { QUANTITY, Quaternion, v } from '@kit';
import type { Quantity, Ros } from '@kit';

/** Parts of the drawing that touch nothing: `class="show"`. */
export const SHOW = '<default><default class="show"><geom contype="0" conaffinity="0" mass=".0001"/></default></default>';

/** Heading in radians: 0 looks along x, positive turns left. */
export const yawOf = (q: Quaternion) => Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z));

/** The same angle between -180 and 180 degrees, in radians. */
export const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/** `value` moves towards `goal`, by at most `step`. */
export const towards = (value: number, goal: number, step: number) => value + Math.max(-step, Math.min(step, goal - value));

/** A thin rolling disc, not drawn, with tyre, rim and a bar that shows its turning. The hinge has the name of the body. */
export const wheel = (name: string, pos: string, radius: number, half: number, more = '') => `
  <body name="${name}" pos="${pos}"><joint name="${name}" axis="0 1 0" armature=".00005"/>
    <geom name="${name}" type="cylinder" size="${radius} .002" euler="90 0 0" mass=".04" friction="1.1 .005 .0001" group="3" ${more}/>
    <geom class="show" type="cylinder" size="${radius * 0.985} ${half}" euler="90 0 0" material="rubber"/>
    <geom class="show" type="box" size="${radius * 0.75} ${half + 0.001} ${radius * 0.16}" material="steel"/>
  </body>`;

/** A row of flat dots on the floor: a predicted path, crumbs, a road line. */
export class Dots {
  readonly mesh: InstancedMesh;
  private readonly m = new Matrix4();
  constructor(count: number, color: Quantity | number, size: number) {
    const paint = new MeshBasicMaterial({ color: typeof color === 'number' ? color : QUANTITY[color] });
    this.mesh = new InstancedMesh(new SphereGeometry(size, 10, 8), paint, count);
    this.mesh.frustumCulled = false;
  }
  set(i: number, x: number, y: number, z: number, scale = 1): void {
    this.mesh.setMatrixAt(i, this.m.makeScale(scale, scale, scale * 0.5).setPosition(x, y, z));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Two nodes: /teleop sends the wish of the player as /cmd_vel, /base drives and reports /odom. */
export function driveGraph(ros: Ros, from: Vector3, yaw = 0) {
  const teleop = ros.node('/teleop'), base = ros.node('/base');
  const command = teleop.publisher('/cmd_vel', 'geometry_msgs/msg/Twist'), heard = base.subscribe('/cmd_vel', 'geometry_msgs/msg/Twist');
  const odom = base.publisher('/odom', 'nav_msgs/msg/Odometry');
  odom.msg.header.frame_id = 'odom';
  odom.msg.child_frame_id = 'base_link';
  const link = base.transform('odom', 'base_link'), at = v(from.x, from.y, 0), up = v(0, 0, 1), facing = new Quaternion();
  let heading = yaw;
  teleop.timer(0.02, () => command.publish());
  base.timer(0.02, () => {
    odom.msg.pose.pose.position = at;
    odom.msg.pose.pose.orientation = facing.setFromAxisAngle(up, heading);
    odom.publish();
    link.send(at, facing);
  });
  return {
    /** Fill this in `step`: metres per second in the robot's frame, and radians per second. */
    wish: command.msg,
    /** What /base heard last. */
    heard: () => heard.latest,
    /** Adds up what the wheels say, in the robot's frame. */
    count(forward: number, left: number, turn: number, dt: number) {
      const { linear, angular } = odom.msg.twist.twist;
      linear.x = forward;
      linear.y = left;
      angular.z = turn;
      heading += turn * dt;
      at.x += (forward * Math.cos(heading) - left * Math.sin(heading)) * dt;
      at.y += (forward * Math.sin(heading) + left * Math.cos(heading)) * dt;
    },
  };
}
