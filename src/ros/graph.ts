import { ActionClient, ActionServer } from './actions.ts';
import type { ServerHandlers } from './actions.ts';
import { actionShape, copyMessage, messageShape, serviceShape, setTime } from './messages.ts';
import type {
  ActionType, Messages, MessageType, Partly, RequestOf, ResponseOf, ServiceType,
} from './messages.ts';
import { publishStatic, TfBuffer, TransformBroadcaster } from './tf.ts';

export interface Qos {
  readonly reliability: 'reliable' | 'best_effort';
  readonly durability: 'volatile' | 'transient_local';
  /** How many undelivered messages are kept. When full, the oldest is lost. */
  readonly depth: number;
}

export const QOS = {
  default: { reliability: 'reliable', durability: 'volatile', depth: 10 },
  /** For fast sensors: rather lose a message than wait for it. */
  sensor: { reliability: 'best_effort', durability: 'volatile', depth: 5 },
  /** For maps and other things said once: late subscriptions with the same QoS still get the last one. */
  latched: { reliability: 'reliable', durability: 'transient_local', depth: 1 },
} as const satisfies Record<string, Qos>;

/** Why this publisher never reaches this subscription, or null when it does. The rules are those of ROS 2. */
export function qosProblem(offered: Qos, wanted: Qos): string | null {
  if (offered.reliability === 'best_effort' && wanted.reliability === 'reliable') {
    return 'the publisher is best_effort, the subscription wants reliable';
  }
  if (offered.durability === 'volatile' && wanted.durability === 'transient_local') {
    return 'the publisher is volatile, the subscription wants transient_local';
  }
  return null;
}

/** A QoS that hears every publisher of a topic, for tools that listen in. */
export function listenQos(topic: Topic | undefined): Qos {
  const latched = !!topic?.publishers.length && topic.publishers.every((p) => p.qos.durability === 'transient_local');
  return { reliability: 'best_effort', durability: latched ? 'transient_local' : 'volatile', depth: 10 };
}

interface Deliverable { deliver(): void }
interface Timer { readonly period: number; next: number; alive: boolean; readonly run: () => void }

/** Lets the rosbridge link follow the graph that runs now: every attempt at a challenge makes a new one. */
export const running: { ros: Ros | null; onChange: ((ros: Ros) => void) | null } = { ros: null, onChange: null };

/**
 * An in-browser graph with the names, message shapes and QoS rules of ROS 2. It is not a ROS 2 install.
 *
 * Nothing arrives at once. Each physics step, after the `step` hook, timers run and then everything sent so far is
 * delivered in the order it was sent. What a callback sends arrives one step later. So every run is the same.
 */
export class Ros {
  /** Simulated seconds. */
  time = 0;
  /** Goes up when something joins or leaves the graph. */
  version = 0;
  readonly nodes = new Map<string, RosNode>();
  readonly topics = new Map<string, Topic>();
  readonly services = new Map<string, ServiceServer>();
  readonly actions = new Map<string, ActionServer>();
  private tf_: TfBuffer | undefined;
  private timers: readonly Timer[] = [];
  private queue: Deliverable[] = [];
  private spare: Deliverable[] = [];
  private queued = 0;

  /** Names are like '/rover'. A name that starts with an underscore is hidden from the inspector. */
  node(name: string): RosNode {
    const full = resolveName(name, '');
    if (this.nodes.has(full)) throw new Error(`There already is a node "${full}"`);
    const node = new RosNode(this, full);
    this.nodes.set(full, node);
    this.changed(node);
    return node;
  }

  /** Looks up transforms between frames. It starts listening on first use, so use it once in `start`. */
  get tf(): TfBuffer {
    return this.tf_ ??= new TfBuffer(this.node('_tf_buffer'));
  }

  /** Engine: delivers queued messages. Called once per physics step with the simulated time in seconds. */
  spin(time: number): void {
    this.time = time;
    if (running.onChange && running.ros !== this) running.onChange(running.ros = this);
    const { timers } = this;
    for (let i = 0; i < timers.length; i++) {
      const timer = timers[i];
      if (!timer.alive || time < timer.next - 1e-9) continue;
      timer.next = Math.max(timer.next + timer.period, time);
      timer.run();
    }
    const { queue, queued } = this;
    this.queue = this.spare;
    this.spare = queue;
    this.queued = 0;
    for (let i = 0; i < queued; i++) queue[i].deliver();
  }

  /** Engine */
  post(item: Deliverable): void { this.queue[this.queued++] = item; }

  /** Engine */
  changed(node: RosNode): void { if (!node.hidden) this.version++; }

  /** Engine */
  addTimer(period: number, run: () => void): () => void {
    const timer: Timer = { period, run, next: this.time + period, alive: true };
    this.timers = [...this.timers, timer];
    return () => {
      timer.alive = false;
      this.timers = this.timers.filter((t) => t !== timer);
    };
  }
}

function resolveName(name: string, node: string): string {
  const full = name.startsWith('~/') ? `${node}/${name.slice(2)}` : name.startsWith('/') ? name : `/${name}`;
  if (!/^(\/[A-Za-z_][A-Za-z0-9_]*)+$/.test(full)) throw new Error(`"${name}" is not a valid ROS name`);
  return full;
}

export interface Topic {
  readonly name: string;
  readonly type: MessageType;
  readonly publishers: Publisher<any>[];
  readonly subscriptions: Subscription<any>[];
  /** Messages published so far. */
  count: number;
}

type ParameterValue = number | string | boolean;
type Widen<T> = T extends number ? number : T extends string ? string : boolean;
interface Owned { destroy(): void }

export class RosNode {
  alive = true;
  readonly ros: Ros;
  readonly name: string;
  readonly hidden: boolean;
  readonly parameters = new Map<string, Parameter>();
  private readonly owned = new Set<Owned>();
  private tfOut: Publisher<Messages['tf2_msgs/msg/TFMessage']> | undefined;
  private tfStaticOut: Publisher<Messages['tf2_msgs/msg/TFMessage']> | undefined;

  constructor(ros: Ros, name: string) {
    this.ros = ros;
    this.name = name;
    this.hidden = name.slice(name.lastIndexOf('/') + 1).startsWith('_');
  }

  /** `const odom = node.publisher('/odom', 'nav_msgs/msg/Odometry')`, then fill `odom.msg` and `odom.publish()`. */
  publisher<T extends MessageType>(topic: string, type: T, qos?: Partial<Qos>): Publisher<Messages[T]> {
    const publisher = new Publisher<Messages[T]>(this, this.topic(topic, type), { ...QOS.default, ...qos });
    publisher.topic.publishers.push(publisher);
    return this.own(publisher);
  }

  /** Read `subscription.latest` whenever you like, or pass a callback, or both. */
  subscribe<T extends MessageType>(
    topic: string, type: T, callback?: ((msg: Messages[T]) => void) | null, qos?: Partial<Qos>,
  ): Subscription<Messages[T]> {
    const subscription = new Subscription<Messages[T]>(
      this, this.topic(topic, type), { ...QOS.default, ...qos }, callback ?? null);
    subscription.topic.subscriptions.push(subscription);
    for (const publisher of subscription.topic.publishers) publisher.catchUp(subscription);
    return this.own(subscription);
  }

  /** Calls `callback` every `seconds` of simulated time. */
  timer(seconds: number, callback: () => void): Owned {
    if (!(seconds > 0)) throw new Error('A timer needs a period above 0 seconds');
    const stop = this.ros.addTimer(seconds, callback);
    const timer = { destroy: () => { stop(); this.release(timer); } };
    return this.own(timer);
  }

  /** Fill in `response` in the handler. */
  service<T extends ServiceType>(
    name: string, type: T, handler: (request: RequestOf<T>, response: ResponseOf<T>) => void,
  ): ServiceServer<T> {
    const full = this.resolve(name);
    serviceShape(type);
    if (this.ros.services.has(full)) throw new Error(`There already is a server for service "${full}"`);
    const server = new ServiceServer(this, full, type, handler);
    this.ros.services.set(full, server);
    return this.own(server);
  }

  client<T extends ServiceType>(name: string, type: T): ServiceClient<T> {
    return new ServiceClient(this, this.resolve(name), type);
  }

  actionServer<T extends ActionType>(name: string, type: T, handlers: ServerHandlers<T> = {}): ActionServer<T> {
    const full = this.resolve(name);
    actionShape(type);
    if (this.ros.actions.has(full)) throw new Error(`There already is a server for action "${full}"`);
    const server = new ActionServer(this, full, type, handlers);
    this.ros.actions.set(full, server);
    return this.own(server);
  }

  actionClient<T extends ActionType>(name: string, type: T): ActionClient<T> {
    return new ActionClient(this, this.resolve(name), type);
  }

  /** A setting that the player can change in the inspector while the node runs. Read it as `speed.value`. */
  parameter<const T extends ParameterValue>(
    name: string, value: T, options: ParameterOptions<Widen<T>> = {},
  ): Parameter<Widen<T>> {
    if (this.parameters.has(name)) throw new Error(`Node "${this.name}" already has a parameter "${name}"`);
    const parameter = new Parameter<Widen<T>>(name, value as unknown as Widen<T>, options);
    this.parameters.set(name, parameter as unknown as Parameter);
    this.ros.changed(this);
    return parameter;
  }

  /** A frame that moves: call `send(pos, quat)` on the result whenever it did. */
  transform(parent: string, child: string): TransformBroadcaster {
    this.tfOut ??= this.publisher('/tf', 'tf2_msgs/msg/TFMessage', { depth: 100 });
    return new TransformBroadcaster(this.tfOut, parent, child);
  }

  /** A frame that is bolted on. Said once; late listeners still hear it. */
  staticTransform(parent: string, child: string, ...pose: StaticPose): void {
    this.tfStaticOut ??= this.publisher('/tf_static', 'tf2_msgs/msg/TFMessage', QOS.latched);
    publishStatic(this.tfStaticOut, parent, child, ...pose);
  }

  /** The node dies: it goes silent and leaves the graph. */
  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    for (const thing of [...this.owned]) thing.destroy();
    this.ros.nodes.delete(this.name);
    this.ros.changed(this);
  }

  /** Engine */
  release(thing: Owned): void {
    this.owned.delete(thing);
    this.ros.changed(this);
  }

  private own<T extends Owned>(thing: T): T {
    if (!this.alive) throw new Error(`Node "${this.name}" was destroyed`);
    this.owned.add(thing);
    this.ros.changed(this);
    return thing;
  }

  private resolve(name: string): string { return resolveName(name, this.name); }

  private topic(name: string, type: MessageType): Topic {
    const full = this.resolve(name);
    messageShape(type);
    let topic = this.ros.topics.get(full);
    if (!topic) this.ros.topics.set(full, topic = { name: full, type, publishers: [], subscriptions: [], count: 0 });
    if (topic.type !== type) throw new Error(`Topic "${full}" carries ${topic.type}, not ${type}`);
    return topic;
  }
}

type StaticPose = Parameters<typeof publishStatic> extends [any, any, any, ...infer Rest] ? Rest : never;

/** The last `depth` messages, in objects that are used again. */
class History<M> {
  size = 0;
  private head = 0;
  private readonly slots: M[] = [];
  private readonly depth: number;
  private readonly make: () => M;

  constructor(depth: number, make: () => M) {
    if (!(depth >= 1)) throw new Error('QoS depth must be at least 1');
    this.depth = depth;
    this.make = make;
  }

  /** Returns false when the oldest had to go. */
  push(msg: M): boolean {
    if (this.size === 0) this.head = 0;
    const i = (this.head + this.size) % this.depth;
    copyMessage(this.slots[i] ??= this.make(), msg);
    if (this.size === this.depth) {
      this.head = (this.head + 1) % this.depth;
      return false;
    }
    this.size++;
    return true;
  }

  at(i: number): M { return this.slots[(this.head + i) % this.depth]; }

  shift(): M {
    const msg = this.slots[this.head];
    this.head = (this.head + 1) % this.depth;
    this.size--;
    return msg;
  }
}

function leave<T>(topic: Topic, list: T[], endpoint: T, ros: Ros): void {
  const i = list.indexOf(endpoint);
  if (i >= 0) list.splice(i, 1);
  if (topic.publishers.length + topic.subscriptions.length === 0) ros.topics.delete(topic.name);
}

export class Publisher<M> {
  /** Yours to fill in and use again: publishing copies it. */
  readonly msg: M;
  readonly node: RosNode;
  readonly topic: Topic;
  readonly qos: Qos;
  private readonly kept: History<M> | null;
  private alive = true;

  constructor(node: RosNode, topic: Topic, qos: Qos) {
    const make = messageShape<M>(topic.type);
    this.node = node;
    this.topic = topic;
    this.qos = qos;
    this.msg = make();
    this.kept = qos.durability === 'transient_local' ? new History(qos.depth, make) : null;
  }

  /** `publish()` sends `msg` and stamps its header with the time now. `publish(other)` sends `other` as it is. */
  publish(other?: M): void {
    if (!this.alive) return;
    if (other === undefined) {
      const { header } = this.msg as { header?: { stamp: { sec: number; nanosec: number } } };
      if (header) setTime(header.stamp, this.node.ros.time);
    }
    const msg = other ?? this.msg;
    this.topic.count++;
    this.kept?.push(msg);
    const { subscriptions } = this.topic;
    for (let i = 0; i < subscriptions.length; i++) {
      if (!qosProblem(this.qos, subscriptions[i].qos)) subscriptions[i].receive(msg);
    }
  }

  /** Engine: a subscription that came late gets what was kept for it. */
  catchUp(late: Subscription<M>): void {
    if (!this.kept || late.qos.durability !== 'transient_local' || qosProblem(this.qos, late.qos)) return;
    for (let i = 0; i < this.kept.size; i++) late.receive(this.kept.at(i));
  }

  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    leave(this.topic, this.topic.publishers, this, this.node.ros);
    this.node.release(this);
  }
}

export class Subscription<M> {
  /** The newest message that arrived, or null. Always the same object, refilled: copy what you want to remember. */
  latest: M | null = null;
  received = 0;
  /** Lost because more than `depth` were waiting. */
  dropped = 0;
  readonly node: RosNode;
  readonly topic: Topic;
  readonly qos: Qos;
  private readonly waiting: History<M>;
  private readonly callback: ((msg: M) => void) | null;
  private alive = true;

  constructor(node: RosNode, topic: Topic, qos: Qos, callback: ((msg: M) => void) | null) {
    this.node = node;
    this.topic = topic;
    this.qos = qos;
    this.callback = callback;
    this.waiting = new History(qos.depth, messageShape<M>(topic.type));
  }

  /** Engine: a message is on its way. */
  receive(msg: M): void {
    if (this.waiting.push(msg)) this.node.ros.post(this);
    else this.dropped++;
  }

  /** Engine: the oldest waiting message arrives. */
  deliver(): void {
    if (!this.alive) return;
    this.latest ??= messageShape<M>(this.topic.type)();
    copyMessage(this.latest, this.waiting.shift());
    this.received++;
    this.callback?.(this.latest);
  }

  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    leave(this.topic, this.topic.subscriptions, this, this.node.ros);
    this.node.release(this);
  }
}

export class ServiceServer<T extends ServiceType = any> {
  calls = 0;
  lastResponse: ResponseOf<T> | null = null;
  readonly node: RosNode;
  readonly name: string;
  readonly type: T;
  private readonly handler: (request: RequestOf<T>, response: ResponseOf<T>) => void;

  constructor(node: RosNode, name: string, type: T, handler: (request: RequestOf<T>, response: ResponseOf<T>) => void) {
    this.node = node;
    this.name = name;
    this.type = type;
    this.handler = handler;
  }

  /** Engine: a request arrived. */
  answer(request: RequestOf<T>): ResponseOf<T> {
    const response = serviceShape(this.type).response();
    this.handler(request, response);
    this.calls++;
    return this.lastResponse = response;
  }

  destroy(): void {
    this.node.ros.services.delete(this.name);
    this.node.release(this);
  }
}

export class ServiceClient<T extends ServiceType = any> {
  readonly name: string;
  readonly type: T;
  private readonly node: RosNode;

  constructor(node: RosNode, name: string, type: T) {
    this.node = node;
    this.name = name;
    this.type = type;
  }

  /** Is there a server for this service? */
  get ready(): boolean { return this.node.ros.services.has(this.name); }

  /**
   * The request arrives this step, the answer on the next. Fields you leave out keep their ROS default.
   * There is no promise on purpose: promises settle between frames, which would make runs differ.
   */
  call(request: Partly<RequestOf<T>>, onResponse?: (response: ResponseOf<T>) => void): void {
    const { ros } = this.node;
    const server = ros.services.get(this.name) as ServiceServer<T> | undefined;
    if (!server) throw new Error(`No server for service "${this.name}". Check client.ready first`);
    if (server.type !== this.type) throw new Error(`Service "${this.name}" is ${server.type}, not ${this.type}`);
    const sent = serviceShape(this.type).request();
    copyMessage(sent, request);
    ros.post({
      deliver: () => {
        if (!server.node.alive) return;
        const response = server.answer(sent);
        if (onResponse) ros.post({ deliver: () => { if (this.node.alive) onResponse(response); } });
      },
    });
  }
}

export interface ParameterOptions<V> {
  min?: number;
  max?: number;
  description?: string;
  /** Runs before the value changes. Return a reason to refuse it. */
  onSet?(value: V): string | void;
}

export class Parameter<V extends ParameterValue = ParameterValue> {
  readonly name: string;
  readonly options: ParameterOptions<V>;
  private current: V;

  constructor(name: string, value: V, options: ParameterOptions<V>) {
    this.name = name;
    this.current = value;
    this.options = options;
  }

  get value(): V { return this.current; }

  /** Like a ROS node, it answers whether the change was accepted. */
  set(value: V): { successful: boolean; reason: string } {
    const reason = this.refusal(value);
    if (!reason) this.current = value;
    return { successful: !reason, reason };
  }

  private refusal(value: V): string {
    const { name, current, options: { min = -Infinity, max = Infinity, onSet } } = this;
    if (typeof value !== typeof current) return `${name} must be a ${typeof current}`;
    if (typeof value === 'number') {
      if (Number.isNaN(value)) return `${name} must be a number`;
      if (value < min) return `${name} must be at least ${min}`;
      if (value > max) return `${name} must be at most ${max}`;
    }
    return (value !== current && onSet?.(value)) || '';
  }
}
