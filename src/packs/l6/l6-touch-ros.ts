import type { Ros, RosNode } from '@kit';
import type { Arm } from '../../kits/arm/index.ts';

/**
 * The arm in the ROS 2 graph, named as ros2_control does it: /joint_states goes out, joint torques come in.
 * Returns the node of the controller, so that a challenge can add its own topics.
 */
export function armGraph(ros: Ros, arm: Arm, controller: string): RosNode {
  const broadcaster = ros.node('/joint_state_broadcaster'), brain = ros.node(controller), hardware = ros.node('/arm_hardware');
  const states = broadcaster.publisher('/joint_states', 'sensor_msgs/msg/JointState');
  const effort = brain.publisher('/effort_controller/commands', 'std_msgs/msg/Float64MultiArray');
  brain.subscribe('/joint_states', 'sensor_msgs/msg/JointState');
  hardware.subscribe('/effort_controller/commands', 'std_msgs/msg/Float64MultiArray');
  states.msg.name = arm.joints.map((j) => j.name);
  broadcaster.timer(0.02, () => {
    for (let i = 0; i < arm.n; i++) {
      states.msg.position[i] = arm.joints[i].pos;
      states.msg.velocity[i] = arm.joints[i].vel;
      states.msg.effort[i] = arm.motors[i].force;
    }
    states.publish();
  });
  brain.timer(0.02, () => {
    for (let i = 0; i < arm.n; i++) effort.msg.data[i] = arm.motors[i].force;
    effort.publish();
  });
  return brain;
}

/** Joint torques that make the hand of an upright planar arm push with (fx, fz) newtons: the transposed Jacobian. */
export function handForce(arm: Arm, fx: number, fz: number, out: Float64Array): Float64Array {
  const J = arm.jacobian(), { n } = arm;
  for (let i = 0; i < n; i++) out[i] = J[i] * fx + J[2 * n + i] * fz;
  return out;
}
