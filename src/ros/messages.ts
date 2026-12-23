/**
 * ROS 2 message shapes with their real names and fields. Each entry builds a message with ROS default values.
 * A pack adds its own type like this:
 *
 *   declare module '../../ros/messages.ts' { interface Messages { 'my_msgs/msg/Blink': { on: boolean } } }
 *   defineMessage('my_msgs/msg/Blink', () => ({ on: false }));
 */
const time = () => ({ sec: 0, nanosec: 0 });
const header = () => ({ stamp: time(), frame_id: '' });
const xyz = () => ({ x: 0, y: 0, z: 0 });
const quaternion = () => ({ x: 0, y: 0, z: 0, w: 1 });
const pose = () => ({ position: xyz(), orientation: quaternion() });
const poseStamped = () => ({ header: header(), pose: pose() });
const twist = () => ({ linear: xyz(), angular: xyz() });
const numbers = (): number[] => [];
const strings = (): string[] => [];
const zeros = (n: number): number[] => new Array<number>(n).fill(0);
const poseWithCovariance = () => ({ pose: pose(), covariance: zeros(36) });
const transformStamped = () => ({ header: header(), child_frame_id: '', transform: { translation: xyz(), rotation: quaternion() } });
const trajectoryPoint = () => ({
  positions: numbers(), velocities: numbers(), accelerations: numbers(), effort: numbers(), time_from_start: time(),
});
const jointTrajectory = () => ({ header: header(), joint_names: strings(), points: [] as TrajectoryPoint[] });

export type Time = ReturnType<typeof time>;
export type PoseStamped = ReturnType<typeof poseStamped>;
export type TransformStamped = ReturnType<typeof transformStamped>;
export type TrajectoryPoint = ReturnType<typeof trajectoryPoint>;
interface JointTolerance { name: string; position: number; velocity: number; acceleration: number }
interface ArrayDimension { label: string; size: number; stride: number }

const MESSAGES = {
  'std_msgs/msg/Bool': () => ({ data: false }),
  'std_msgs/msg/Int32': () => ({ data: 0 }),
  'std_msgs/msg/Float32': () => ({ data: 0 }),
  'std_msgs/msg/Float64': () => ({ data: 0 }),
  'std_msgs/msg/String': () => ({ data: '' }),
  'std_msgs/msg/Empty': () => ({}),
  'std_msgs/msg/Float64MultiArray': () => ({ layout: { dim: [] as ArrayDimension[], data_offset: 0 }, data: numbers() }),
  'geometry_msgs/msg/Twist': twist,
  'geometry_msgs/msg/TwistStamped': () => ({ header: header(), twist: twist() }),
  'geometry_msgs/msg/PoseStamped': poseStamped,
  'geometry_msgs/msg/PoseArray': () => ({ header: header(), poses: [] as ReturnType<typeof pose>[] }),
  'geometry_msgs/msg/PoseWithCovarianceStamped': () => ({ header: header(), pose: poseWithCovariance() }),
  'geometry_msgs/msg/TransformStamped': transformStamped,
  'geometry_msgs/msg/WrenchStamped': () => ({ header: header(), wrench: { force: xyz(), torque: xyz() } }),
  'sensor_msgs/msg/JointState': () => ({
    header: header(), name: strings(), position: numbers(), velocity: numbers(), effort: numbers(),
  }),
  'sensor_msgs/msg/LaserScan': () => ({
    header: header(), angle_min: 0, angle_max: 0, angle_increment: 0, time_increment: 0, scan_time: 0,
    range_min: 0, range_max: 0, ranges: numbers(), intensities: numbers(),
  }),
  'sensor_msgs/msg/Imu': () => ({
    header: header(),
    orientation: quaternion(), orientation_covariance: zeros(9),
    angular_velocity: xyz(), angular_velocity_covariance: zeros(9),
    linear_acceleration: xyz(), linear_acceleration_covariance: zeros(9),
  }),
  'sensor_msgs/msg/Range': () => ({
    header: header(), radiation_type: 0, field_of_view: 0, min_range: 0, max_range: 0, range: 0,
  }),
  'sensor_msgs/msg/Image': () => ({
    header: header(), height: 0, width: 0, encoding: 'rgb8', is_bigendian: 0, step: 0, data: new Uint8Array(0),
  }),
  'nav_msgs/msg/Odometry': () => ({
    header: header(), child_frame_id: '', pose: poseWithCovariance(), twist: { twist: twist(), covariance: zeros(36) },
  }),
  'nav_msgs/msg/OccupancyGrid': () => ({
    header: header(), info: { map_load_time: time(), resolution: 0, width: 0, height: 0, origin: pose() },
    data: new Int8Array(0),
  }),
  'nav_msgs/msg/Path': () => ({ header: header(), poses: [] as PoseStamped[] }),
  'trajectory_msgs/msg/JointTrajectory': jointTrajectory,
  'tf2_msgs/msg/TFMessage': () => ({ transforms: [] as TransformStamped[] }),
};

const SERVICES = {
  'std_srvs/srv/Empty': { request: () => ({}), response: () => ({}) },
  'std_srvs/srv/Trigger': { request: () => ({}), response: () => ({ success: false, message: '' }) },
  'std_srvs/srv/SetBool': { request: () => ({ data: false }), response: () => ({ success: false, message: '' }) },
};

const ACTIONS = {
  'nav2_msgs/action/NavigateToPose': {
    goal: () => ({ pose: poseStamped(), behavior_tree: '' }),
    feedback: () => ({
      current_pose: poseStamped(), navigation_time: time(), estimated_time_remaining: time(),
      number_of_recoveries: 0, distance_remaining: 0,
    }),
    result: () => ({ error_code: 0, error_msg: '' }),
  },
  // Without the multi-DOF fields, which ROS fills with defaults.
  'control_msgs/action/FollowJointTrajectory': {
    goal: () => ({
      trajectory: jointTrajectory(), path_tolerance: [] as JointTolerance[], goal_tolerance: [] as JointTolerance[],
      goal_time_tolerance: time(),
    }),
    feedback: () => ({
      header: header(), joint_names: strings(),
      desired: trajectoryPoint(), actual: trajectoryPoint(), error: trajectoryPoint(),
    }),
    result: () => ({ error_code: 0, error_string: '' }),
  },
};

type Built<T> = { [K in keyof T]: T[K] extends () => infer M ? M : never };
type BuiltParts<T> = { [K in keyof T]: Built<T[K]> };

export interface Messages extends Built<typeof MESSAGES> {}
export interface Services extends BuiltParts<typeof SERVICES> {}
export interface Actions extends BuiltParts<typeof ACTIONS> {}

export type MessageType = keyof Messages & string;
export type ServiceType = keyof Services & string;
export type ActionType = keyof Actions & string;

type Part<T, K extends string> = K extends keyof T ? T[K] : never;
export type RequestOf<T extends ServiceType> = Part<Services[T], 'request'>;
export type ResponseOf<T extends ServiceType> = Part<Services[T], 'response'>;
export type GoalOf<T extends ActionType> = Part<Actions[T], 'goal'>;
export type FeedbackOf<T extends ActionType> = Part<Actions[T], 'feedback'>;
export type ResultOf<T extends ActionType> = Part<Actions[T], 'result'>;

/** What you leave out keeps its ROS default. */
export type Partly<T> = T extends readonly unknown[] | ArrayBufferView ? T
  : T extends object ? { [K in keyof T]?: Partly<T[K]> } : T;

type Make = () => object;
type Fields = Record<string, unknown>;
interface ServiceShape { request: Make; response: Make }
interface ActionShape { goal: Make; feedback: Make; result: Make }
const messages = new Map<string, Make>(Object.entries(MESSAGES));
const services = new Map<string, ServiceShape>(Object.entries(SERVICES));
const actions = new Map<string, ActionShape>(Object.entries(ACTIONS));

export function defineMessage<T extends MessageType>(type: T, make: () => Messages[T]): void {
  messages.set(type, make);
}
export function defineService<T extends ServiceType>(
  type: T, shape: { request: () => RequestOf<T>; response: () => ResponseOf<T> },
): void {
  services.set(type, shape);
}
export function defineAction<T extends ActionType>(
  type: T, shape: { goal: () => GoalOf<T>; feedback: () => FeedbackOf<T>; result: () => ResultOf<T> },
): void {
  actions.set(type, shape);
}

function known<T>(map: Map<string, T>, type: string, how: string): T {
  const found = map.get(type);
  if (!found) throw new Error(`Unknown ROS type "${type}". Add it with ${how}(), see src/ros/messages.ts`);
  return found;
}
export const isMessageType = (type: string): type is MessageType => messages.has(type);
/** The makers are stored without their types; `define*` checked them. */
export const messageShape = <M = object>(type: string) => known(messages, type, 'defineMessage') as () => M;
export const serviceShape = <T extends ServiceType>(type: T) => known(services, type, 'defineService') as
  { request: () => RequestOf<T>; response: () => ResponseOf<T> };
export const actionShape = <T extends ActionType>(type: T) => known(actions, type, 'defineAction') as
  { goal: () => GoalOf<T>; feedback: () => FeedbackOf<T>; result: () => ResultOf<T> };

/**
 * Copies `from` into `to` without creating objects, except where an array grows. Only fields that `to` has are read,
 * so a three.js vector or quaternion is a valid ROS point or rotation.
 */
export function copyMessage<T>(to: T, from: T | Partly<T>): void {
  copyFields(to as Fields, from as Fields);
}

function copyFields(to: Fields, from: Fields): void {
  for (const key in to) {
    const value = from[key];
    if (typeof value === 'object') to[key] = copyValue(to[key], value);
    else if (value !== undefined) to[key] = value;
  }
}

function copyValue(to: unknown, from: unknown): unknown {
  if (typeof from !== 'object' || from === null) return from;
  if (from instanceof Uint8Array || from instanceof Int8Array) {
    if (!(to instanceof Uint8Array || to instanceof Int8Array) || to.length !== from.length) return from.slice();
    to.set(from);
    return to;
  }
  if (Array.isArray(from)) {
    const list: unknown[] = Array.isArray(to) ? to : [];
    for (let i = 0; i < from.length; i++) list[i] = copyValue(list[i], from[i]);
    list.length = from.length;
    return list;
  }
  let fields = to as Fields | undefined;
  if (!fields) {
    if ('x' in from && 'y' in from && 'z' in from) fields = 'w' in from ? quaternion() : xyz();
    else {
      fields = {};
      for (const [key, value] of Object.entries(from)) fields[key] = copyValue(undefined, value);
      return fields;
    }
  }
  copyFields(fields, from as Fields);
  return fields;
}

export function setTime(out: Time, seconds: number): void {
  const nanos = Math.round((seconds - Math.floor(seconds)) * 1e9);
  out.sec = Math.floor(seconds) + (nanos === 1e9 ? 1 : 0);
  out.nanosec = nanos === 1e9 ? 0 : nanos;
}
export const toSeconds = (t: Time): number => t.sec + t.nanosec * 1e-9;
