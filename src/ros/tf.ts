import { Quaternion, Vector3 } from 'three';
import type { Publisher, RosNode } from './graph.ts';
import { copyMessage, setTime } from './messages.ts';
import type { Messages, TransformStamped } from './messages.ts';

type TfMessage = Messages['tf2_msgs/msg/TFMessage'];
type Xyz = Readonly<{ x: number; y: number; z: number }>;
type Rotation = Readonly<{ x: number; y: number; z: number; w: number }>;
const UNTURNED: Rotation = { x: 0, y: 0, z: 0, w: 1 };

export class Transform {
  readonly pos = new Vector3();
  readonly quat = new Quaternion();
}

export interface Frame { readonly name: string; parent: string; fixed: boolean; readonly transform: Transform }

/** Listens to /tf and /tf_static and answers "where is this frame, seen from that one?". */
export class TfBuffer {
  /** By child frame name. */
  readonly frames = new Map<string, Frame>();
  private readonly found = new Transform();
  private readonly base = new Transform();
  private readonly node: RosNode;

  constructor(node: RosNode) {
    this.node = node;
    node.subscribe('/tf', 'tf2_msgs/msg/TFMessage', (msg) => this.store(msg, false), { depth: 100 });
    node.subscribe('/tf_static', 'tf2_msgs/msg/TFMessage', (msg) => this.store(msg, true),
      { durability: 'transient_local', depth: 100 });
  }

  /**
   * The newest pose of the `source` frame, seen from `target`: it turns a point in `source` into a point in `target`.
   * Null while the two are not connected. Refills and returns the same object unless you pass your own.
   */
  lookup(target: string, source: string, out: Transform = this.found): Transform | null {
    const top = this.climb(target, this.base);
    if (this.climb(source, out) !== top) return null;
    const turnBack = this.base.quat.invert();
    out.pos.sub(this.base.pos).applyQuaternion(turnBack);
    out.quat.premultiply(turnBack);
    return out;
  }

  destroy(): void { this.node.destroy(); }

  /** Pose of a frame in the top frame of its tree. Returns the name of the top frame. */
  private climb(name: string, out: Transform): string | null {
    out.pos.set(0, 0, 0);
    out.quat.identity();
    for (let i = 0; i <= this.frames.size; i++) {
      const frame = this.frames.get(name);
      if (!frame) return name;
      out.pos.applyQuaternion(frame.transform.quat).add(frame.transform.pos);
      out.quat.premultiply(frame.transform.quat);
      name = frame.parent;
    }
    return null; // a loop in the tree
  }

  private store(msg: TfMessage, fixed: boolean): void {
    for (let i = 0; i < msg.transforms.length; i++) {
      const { header, child_frame_id: name, transform: { translation, rotation } } = msg.transforms[i];
      let frame = this.frames.get(name);
      if (!frame) this.frames.set(name, frame = { name, parent: '', fixed, transform: new Transform() });
      frame.parent = header.frame_id;
      frame.fixed = fixed;
      frame.transform.pos.copy(translation as Vector3);
      frame.transform.quat.set(rotation.x, rotation.y, rotation.z, rotation.w).normalize();
    }
  }
}

const stamped = (parent: string, child: string): TransformStamped => ({
  header: { stamp: { sec: 0, nanosec: 0 }, frame_id: parent }, child_frame_id: child,
  transform: { translation: { x: 0, y: 0, z: 0 }, rotation: { ...UNTURNED } },
});

/** Sends one moving transform on /tf. */
export class TransformBroadcaster {
  private readonly message: TransformStamped;
  private readonly wrapped: TfMessage;
  private readonly publisher: Publisher<TfMessage>;

  constructor(publisher: Publisher<TfMessage>, parent: string, child: string) {
    this.publisher = publisher;
    this.message = stamped(parent, child);
    this.wrapped = { transforms: [this.message] };
  }

  /** The pose of the child frame, seen from the parent frame. */
  send(pos: Xyz, quat: Rotation = UNTURNED): void {
    const { header, transform } = this.message;
    setTime(header.stamp, this.publisher.node.ros.time);
    copyMessage(transform.translation, pos);
    copyMessage(transform.rotation, quat);
    this.publisher.publish(this.wrapped);
  }
}

/** One latched message with every fixed transform of the node, as ROS does it. */
export function publishStatic(publisher: Publisher<TfMessage>, parent: string, child: string, pos: Xyz, quat = UNTURNED): void {
  const message = stamped(parent, child);
  setTime(message.header.stamp, publisher.node.ros.time);
  copyMessage(message.transform, { translation: pos, rotation: quat });
  const { transforms } = publisher.msg;
  const known = transforms.findIndex((t) => t.child_frame_id === child);
  transforms.splice(known < 0 ? transforms.length : known, 1, message);
  publisher.publish(publisher.msg);
}
