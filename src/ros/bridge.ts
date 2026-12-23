import { listenQos, running } from './graph.ts';
import { setTime } from './messages.ts';
import type { Publisher, Ros, RosNode, Subscription } from './graph.ts';
import { isMessageType, messageShape } from './messages.ts';
import type { MessageType } from './messages.ts';

/** The part of a WebSocket that the bridge needs. */
export interface Socket {
  readonly bufferedAmount: number;
  onopen: ((event: never) => void) | null;
  onmessage: ((event: never) => void) | null;
  onclose: ((event: never) => void) | null;
  send(text: string): void;
  close(): void;
}

export interface BridgeOptions {
  open?(url: string): Socket;
  /** The page came over https. */
  securePage?: boolean;
}

export type Direction = 'send' | 'receive';
export interface Link { readonly topic: string; readonly type: MessageType; readonly direction: Direction; count: number }
interface Bound extends Link { publisher?: Publisher<object>; subscription?: Subscription<object> }
interface Call { resolve(values: unknown): void; reject(error: Error): void; timeout: ReturnType<typeof setTimeout> }


const CONNECT_TIMEOUT = 8000;
const CALL_TIMEOUT = 5000;
/** Simulated seconds between two /clock messages. */
const CLOCK_PERIOD = 0.02;
/** Bytes waiting in the socket before messages are skipped instead of piling up. */
const FULL = 1 << 20;

/** What is wrong with this address, in words for the player, or null. */
export function addressProblem(url: string, securePage: boolean): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'That is not a web socket address. It looks like ws://localhost:9090.';
  }
  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') return 'The address must start with ws:// or wss://.';
  const local = /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/.test(parsed.hostname);
  if (securePage && parsed.protocol === 'ws:' && !local) {
    return 'This page was opened over https, so the browser blocks ws:// to other machines. '
      + 'Use a wss:// address, run rosbridge on this computer, or open the game over http://.';
  }
  return null;
}

/**
 * Optional link to a real ROS 2 machine that runs rosbridge (protocol v2, JSON).
 * A topic goes one way only, so a message can never come back to where it started.
 * Time stamps are simulated time. So while anything is sent, /clock is sent as well, for nodes with `use_sim_time`.
 */
export class Rosbridge {
  status: 'off' | 'connecting' | 'on' = 'off';
  /** What went wrong last, for the player. */
  error = '';
  /** Messages not sent because the connection was too slow. */
  skipped = 0;
  readonly links = new Map<string, Link>();
  /** Goes up when status, error or links change. */
  version = 0;
  private readonly open: (url: string) => Socket;
  private readonly securePage: boolean;
  private ros: Ros | null = null;
  private node: RosNode | null = null;
  private clock: { destroy(): void } | null = null;
  private clockAdvertised = false;
  private readonly now = { clock: { sec: 0, nanosec: 0 } };
  private socket: Socket | null = null;
  private timeout: ReturnType<typeof setTimeout> | undefined;
  private readonly calls = new Map<string, Call>();
  private nextId = 1;

  constructor({ open = (url) => new WebSocket(url), securePage = false }: BridgeOptions = {}) {
    this.open = open;
    this.securePage = securePage;
  }

  /** Joins this graph instead of the last one. The chosen topics stay chosen. While connected this happens by itself. */
  attach(ros: Ros): void {
    if (this.ros === ros) return;
    this.leaveGraph();
    this.ros = ros;
    if (this.status !== 'on') return;
    for (const link of [...this.links.values()]) if (!this.join(link)) this.unlink(link.topic);
    this.updateClock();
  }

  connect(url: string): void {
    this.disconnect();
    const problem = addressProblem(url, this.securePage);
    if (problem) return this.fail(problem);
    let socket: Socket;
    try {
      socket = this.open(url);
    } catch (error) {
      return this.fail(`The browser refused this address: ${(error as Error).message}`);
    }
    this.socket = socket;
    this.status = 'connecting';
    this.version++;
    const unreachable = `No answer from ${url}. Is rosbridge running there? `
      + 'Start it with: ros2 launch rosbridge_server rosbridge_websocket_launch.xml';
    this.timeout = setTimeout(() => this.fail(unreachable), CONNECT_TIMEOUT);
    socket.onopen = () => {
      clearTimeout(this.timeout);
      this.status = 'on';
      this.version++;
      running.ros = this.ros;
      running.onChange = (ros) => this.attach(ros);
      for (const link of [...this.links.values()]) if (!this.announce(link)) this.links.delete(link.topic);
      this.updateClock();
    };
    socket.onmessage = ({ data }: { data: unknown }) => { if (typeof data === 'string') this.handle(data); };
    socket.onclose = () => this.fail(this.status === 'on' ? 'The connection was lost. Press Connect to try again.' : unreachable);
  }

  disconnect(): void {
    this.drop();
    this.error = '';
    this.version++;
  }

  /** Mirrors a topic to the other machine ('send') or into the game ('receive'). A new choice replaces the old one. */
  link(topic: string, type: MessageType, direction: Direction): void {
    this.unlink(topic);
    this.error = '';
    const link: Link = { topic, type, direction, count: 0 };
    if (this.status === 'on' && !this.announce(link)) return;
    this.links.set(topic, link);
    this.updateClock();
    this.version++;
  }

  unlink(topic: string): void {
    const link = this.links.get(topic) as Bound | undefined;
    if (!link) return;
    link.publisher?.destroy();
    link.subscription?.destroy();
    if (this.status === 'on') {
      this.send({ op: link.direction === 'send' ? 'unadvertise' : 'unsubscribe', id: `${link.direction}:${topic}`, topic });
    }
    this.links.delete(topic);
    this.updateClock();
    this.version++;
  }

  /** Is this the node that stands for the other machine? */
  owns(node: RosNode): boolean { return node === this.node; }

  /** Calls a service on the other machine. */
  callService(service: string, args: object = {}, type?: string): Promise<unknown> {
    if (this.status !== 'on') return Promise.reject(new Error('Not connected'));
    const id = `call:${this.nextId++}`;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.calls.delete(id);
        reject(new Error(`${service} did not answer`));
      }, CALL_TIMEOUT);
      this.calls.set(id, { resolve, reject, timeout });
      this.send({ op: 'call_service', id, service, type, args });
    });
  }

  /** Topics on the other machine with a message type the game knows. Needs its rosapi node, which rosbridge starts. */
  async remoteTopics(): Promise<{ topic: string; type: MessageType }[]> {
    const { topics, types } = await this.callService('/rosapi/topics') as { topics?: unknown; types?: unknown };
    if (!Array.isArray(topics) || !Array.isArray(types)) throw new Error('/rosapi/topics gave an answer without topics');
    const found: { topic: string; type: MessageType }[] = [];
    topics.forEach((topic, i) => {
      const type = String(types[i]);
      if (isMessageType(type)) found.push({ topic: String(topic), type });
    });
    return found.sort((a, b) => a.topic.localeCompare(b.topic));
  }

  private announce(link: Link): boolean {
    if (!this.join(link)) return false;
    const { topic, type, direction } = link, id = `${direction}:${topic}`;
    if (direction === 'receive') this.send({ op: 'subscribe', id, topic, type, queue_length: 1 });
    else {
      const latch = !!this.ros?.topics.get(topic)?.publishers.some((p) => p.qos.durability === 'transient_local');
      this.send({ op: 'advertise', id, topic, type, latch });
    }
    return true;
  }

  private join(link: Bound): boolean {
    const { ros } = this;
    if (!ros) return true;
    try {
      this.node ??= ros.node('rosbridge_websocket');
      if (link.direction === 'receive') link.publisher = this.node.publisher(link.topic, link.type);
      else {
        link.subscription = this.node.subscribe(link.topic, link.type, (msg) => {
          if (this.status !== 'on') return;
          if (this.socket!.bufferedAmount > FULL) return void this.skipped++;
          this.send({ op: 'publish', topic: link.topic, msg });
          link.count++;
        }, listenQos(ros.topics.get(link.topic)));
      }
      return true;
    } catch (error) {
      this.error = (error as Error).message;
      this.version++;
      return false;
    }
  }

  /**
   * Starts or stops /clock. The first message goes out at once: after a restart the robot must see time jump back
   * to 0 before it gets a message from the new attempt, or tf2 would drop that message as too old.
   */
  private updateClock(): void {
    const wanted = this.status === 'on' && [...this.links.values()].some((l) => l.direction === 'send');
    if (this.status === 'on' && wanted !== this.clockAdvertised) {
      this.clockAdvertised = wanted;
      this.send({ op: wanted ? 'advertise' : 'unadvertise', id: 'send:/clock', topic: '/clock', type: 'rosgraph_msgs/msg/Clock' });
    }
    if (!wanted) {
      this.clock?.destroy();
      this.clock = null;
    } else if (this.node && !this.clock) {
      const { ros } = this.node;
      const tick = () => {
        if (this.socket!.bufferedAmount > FULL) return;
        setTime(this.now.clock, ros.time);
        this.send({ op: 'publish', topic: '/clock', msg: this.now });
      };
      tick();
      this.clock = this.node.timer(CLOCK_PERIOD, tick);
    }
  }

  private leaveGraph(): void {
    this.node?.destroy();
    this.node = this.clock = null;
    for (const link of this.links.values() as Iterable<Bound>) link.publisher = link.subscription = undefined;
  }

  private send(message: object): void {
    this.socket!.send(JSON.stringify(message, encode));
  }

  private handle(text: string): void {
    let message: { op?: string; topic?: string; id?: string; level?: string; msg?: unknown; values?: unknown; result?: boolean };
    try {
      message = JSON.parse(text);
    } catch {
      return this.report('The other side sent something that is not JSON.');
    }
    if (message?.op === 'publish') {
      const link = this.links.get(message.topic ?? '') as Bound | undefined;
      if (link?.direction !== 'receive' || !link.publisher) return;
      link.publisher.publish(decode(messageShape(link.type)(), message.msg) as object);
      link.count++;
    } else if (message?.op === 'service_response') {
      const call = this.calls.get(message.id ?? '');
      if (!call) return;
      this.calls.delete(message.id!);
      clearTimeout(call.timeout);
      if (message.result === false) call.reject(new Error(String(message.values ?? 'The service failed')));
      else call.resolve(message.values);
    } else if (message?.op === 'status' && message.level === 'error') this.report(`rosbridge says: ${message.msg}`);
  }

  private report(text: string): void {
    this.error = text;
    this.version++;
  }

  private fail(text: string): void {
    this.drop();
    this.report(text);
  }

  private drop(): void {
    clearTimeout(this.timeout);
    this.leaveGraph();
    if (this.status === 'on') running.ros = running.onChange = null;
    const { socket } = this;
    this.socket = null;
    this.status = 'off';
    this.clockAdvertised = false;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = null;
      socket.close();
    }
    for (const { reject, timeout } of this.calls.values()) {
      clearTimeout(timeout);
      reject(new Error('The connection was closed'));
    }
    this.calls.clear();
  }
}

/** rosbridge JSON: uint8[] is base64, other arrays are lists. */
function encode(_key: string, value: unknown): unknown {
  if (value instanceof Uint8Array) {
    let text = '';
    for (let i = 0; i < value.length; i += 8192) text += String.fromCharCode(...value.subarray(i, i + 8192));
    return btoa(text);
  }
  return ArrayBuffer.isView(value) ? Array.from(value as Int8Array) : value;
}

/** Puts JSON into the shape of `made`, ignoring what does not fit. JSON has no NaN or infinity: they come as null. */
function decode(made: unknown, json: unknown): unknown {
  if (typeof made === 'number') return json === null ? NaN : typeof json === 'number' ? json : made;
  if (made instanceof Uint8Array) {
    return typeof json === 'string' ? Uint8Array.from(atob(json), (c) => c.charCodeAt(0))
      : Array.isArray(json) ? Uint8Array.from(json) : made;
  }
  if (made instanceof Int8Array) return Array.isArray(json) ? Int8Array.from(json) : made;
  if (Array.isArray(made)) return Array.isArray(json) ? json.map((v) => v ?? NaN) : made;
  if (typeof made !== 'object') return typeof json === typeof made ? json : made;
  if (made && json && typeof json === 'object') {
    const to = made as Record<string, unknown>, from = json as Record<string, unknown>;
    for (const key in to) to[key] = decode(to[key], from[key]);
  }
  return made;
}
