import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { addressProblem, Rosbridge } from '../src/ros/bridge.ts';
import type { Socket } from '../src/ros/bridge.ts';
import { QOS, Ros } from '../src/ros/graph.ts';
import { toSeconds } from '../src/ros/messages.ts';
import type { Time } from '../src/ros/messages.ts';

type Packet = Record<string, unknown> & { op: string };

/** Behaves like rosbridge_server: a client that subscribed also hears what it published itself. */
class FakeSocket implements Socket {
  bufferedAmount = 0;
  onopen: Socket['onopen'] = null;
  onmessage: Socket['onmessage'] = null;
  onclose: Socket['onclose'] = null;
  closed = false;
  readonly sent: Packet[] = [];
  readonly subscribed = new Set<unknown>();
  send(text: string): void {
    const packet = JSON.parse(text) as Packet;
    this.sent.push(packet);
    if (packet.op === 'subscribe') this.subscribed.add(packet.topic);
    if (packet.op === 'unsubscribe') this.subscribed.delete(packet.topic);
    if (packet.op === 'publish') this.robot(packet.topic as string, packet.msg);
  }
  close(): void { this.closed = true; }
  robot(topic: string, msg: unknown): void {
    if (this.subscribed.has(topic)) this.receive({ op: 'publish', topic, msg });
  }
  receive(packet: unknown): void { (this.onmessage as (e: { data: string }) => void)({ data: JSON.stringify(packet) }); }
  /** Everything but /clock, which has its own tests. */
  ops(op: string): Packet[] { return this.sent.filter((p) => p.op === op && p.topic !== '/clock'); }
  get clock(): Packet[] { return this.sent.filter((p) => p.topic === '/clock'); }
}

let bridge: Rosbridge;
function setup(securePage = false) {
  const sockets: FakeSocket[] = [];
  bridge = new Rosbridge({ securePage, open: () => sockets[sockets.push(new FakeSocket()) - 1] });
  const ros = new Ros();
  bridge.attach(ros);
  let steps = 0;
  const spin = (n = 1) => { for (let i = 0; i < n; i++) ros.spin(steps++ * 0.002); };
  const connect = () => {
    bridge.connect('ws://localhost:9090');
    const socket = sockets.at(-1)!;
    (socket.onopen as () => void)();
    return socket;
  };
  return { bridge, ros, spin, connect, sockets };
}
const TWIST = 'geometry_msgs/msg/Twist', twist = (x: number) => ({ linear: { x, y: 0, z: 0 }, angular: { x: 0, y: 0, z: 0 } });

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  bridge.disconnect(); // a page has one bridge, and it follows the graph that runs
  vi.useRealTimers();
});

test('sends a topic to the robot and brings another one in', () => {
  const { bridge, ros, spin, connect } = setup();
  const rover = ros.node('/rover');
  const odom = rover.publisher('/odom', 'nav_msgs/msg/Odometry');
  const cmd = rover.subscribe('/cmd_vel', TWIST);
  bridge.link('/odom', 'nav_msgs/msg/Odometry', 'send'); // chosen before connecting
  const socket = connect();
  bridge.link('/cmd_vel', TWIST, 'receive');
  expect([...socket.ops('advertise'), ...socket.ops('subscribe')]).toMatchObject([
    { op: 'advertise', topic: '/odom', type: 'nav_msgs/msg/Odometry', latch: false },
    { op: 'subscribe', topic: '/cmd_vel', type: TWIST },
  ]);
  odom.msg.pose.pose.position.x = 4;
  odom.publish();
  socket.robot('/cmd_vel', twist(0.5));
  spin();
  expect(socket.ops('publish')).toMatchObject([{ topic: '/odom', msg: { pose: { pose: { position: { x: 4 } } } } }]);
  expect(cmd.latest).toEqual(twist(0.5));
});

test('nothing echoes: a topic goes one way, whatever is chosen', () => {
  const { bridge, ros, spin, connect } = setup();
  const node = ros.node('/teleop');
  const out = node.publisher('/cmd_vel', TWIST), heard = node.subscribe('/cmd_vel', TWIST);
  const socket = connect();

  bridge.link('/cmd_vel', TWIST, 'receive');
  socket.robot('/cmd_vel', twist(1));
  spin(10);
  expect(heard.received).toBe(1);
  expect(socket.ops('publish')).toEqual([]);

  bridge.link('/cmd_vel', TWIST, 'send'); // switching drops the subscription first
  expect(socket.subscribed.size).toBe(0);
  out.publish(twist(2));
  spin(10);
  expect(socket.ops('publish').length).toBe(1);
  expect(heard.received).toBe(2);
});

test('arrays survive the JSON of rosbridge', () => {
  const { bridge, ros, spin, connect } = setup();
  const node = ros.node('/n');
  const image = node.publisher('/image', 'sensor_msgs/msg/Image'), scan = node.subscribe('/scan', 'sensor_msgs/msg/LaserScan');
  const map = node.publisher('/map', 'nav_msgs/msg/OccupancyGrid', QOS.latched);
  map.msg.data = Int8Array.of(-1, 100);
  map.publish();
  spin();
  const socket = connect();
  bridge.link('/image', 'sensor_msgs/msg/Image', 'send');
  bridge.link('/map', 'nav_msgs/msg/OccupancyGrid', 'send'); // published before anyone listened
  bridge.link('/scan', 'sensor_msgs/msg/LaserScan', 'receive');
  image.msg.data = Uint8Array.of(0, 128, 255);
  image.publish();
  socket.robot('/scan', { ranges: [1, null, 'x'], range_max: '7', extra: 1 });
  spin();
  expect(socket.ops('advertise')[1]).toMatchObject({ topic: '/map', latch: true });
  expect(socket.ops('publish').map((p) => (p.msg as { data: unknown }).data)).toEqual([[-1, 100], 'AID/']);
  expect(scan.latest!.ranges.slice(0, 2)).toEqual([1, NaN]);
  expect(scan.latest!.range_max).toBe(0);
  bridge.link('/image2', 'sensor_msgs/msg/Image', 'receive');
  const back = node.subscribe('/image2', 'sensor_msgs/msg/Image');
  socket.robot('/image2', { data: 'AID/' });
  spin();
  expect([...back.latest!.data]).toEqual([0, 128, 255]);
});

test('calls services, lists the robot topics, and reports failures', async () => {
  const { bridge, connect } = setup();
  await expect(bridge.callService('/x')).rejects.toThrow('Not connected');
  const socket = connect();
  const topics = bridge.remoteTopics();
  const { id } = socket.ops('call_service')[0];
  socket.receive({ op: 'service_response', id, result: true, values: { topics: ['/tf', '/cmd_vel', '/odd'], types: ['tf2_msgs/msg/TFMessage', TWIST, 'x/msg/Y'] } });
  await expect(topics).resolves.toEqual([{ topic: '/cmd_vel', type: TWIST }, { topic: '/tf', type: 'tf2_msgs/msg/TFMessage' }]);

  const refused = bridge.callService('/reset', {}, 'std_srvs/srv/Trigger');
  socket.receive({ op: 'service_response', id: socket.sent.at(-1)!.id, result: false, values: 'no such service' });
  await expect(refused).rejects.toThrow('no such service');

  const silent = expect(bridge.callService('/slow')).rejects.toThrow('did not answer');
  vi.advanceTimersByTime(6000);
  await silent;
  const cut = expect(bridge.callService('/slow')).rejects.toThrow('closed');
  bridge.disconnect();
  await cut;
});

test('a lost connection is said, not retried, and leaves the graph clean', () => {
  const { bridge, ros, connect, sockets, spin } = setup();
  const topic = ros.node('/n').subscribe('/cmd_vel', TWIST);
  const first = connect();
  bridge.link('/cmd_vel', TWIST, 'receive');
  expect(ros.nodes.has('/rosbridge_websocket')).toBe(true);
  (first.onclose as () => void)();
  expect(bridge.status).toBe('off');
  expect(bridge.error).toContain('lost');
  expect(ros.nodes.has('/rosbridge_websocket')).toBe(false);
  vi.advanceTimersByTime(60_000);
  expect(sockets.length).toBe(1);

  const second = connect(); // the choice is remembered
  expect(second.ops('subscribe').length).toBe(1);
  second.robot('/cmd_vel', twist(3));
  spin();
  expect(topic.latest!.linear.x).toBe(3);
});

test('follows the running graph when the challenge restarts', () => {
  const { bridge, connect } = setup();
  const socket = connect();
  bridge.link('/cmd_vel', TWIST, 'receive');
  const next = new Ros();
  const sub = next.node('/n').subscribe('/cmd_vel', TWIST);
  next.spin(0);
  socket.robot('/cmd_vel', twist(1));
  next.spin(0.002);
  expect(sub.received).toBe(1);
  expect(socket.ops('subscribe').length).toBe(1);
  bridge.disconnect();
  expect(next.nodes.size).toBe(1);
});

const seconds = ({ msg }: Packet) => {
  const { clock } = msg as { clock: Time };
  return toSeconds(clock);
};

test('sends /clock only while something goes out', () => {
  const { bridge, spin, connect, ros } = setup();
  const pub = ros.node('/n').publisher('/odom', 'nav_msgs/msg/Odometry');
  const socket = connect();
  bridge.link('/cmd_vel', TWIST, 'receive');
  spin(100);
  expect(socket.clock).toEqual([]);

  bridge.link('/odom', 'nav_msgs/msg/Odometry', 'send');
  expect(socket.clock).toMatchObject([
    { op: 'advertise', type: 'rosgraph_msgs/msg/Clock' }, { op: 'publish', msg: { clock: { sec: 0, nanosec: 198e6 } } },
  ]);
  for (let i = 0; i < 1000; i++) {
    pub.publish();
    spin();
  }
  const times = socket.clock.slice(1).map(seconds);
  expect(times.length, 'about 50 a second').toBeGreaterThan(95);
  expect(times.length).toBeLessThan(105);
  expect(times.every((t, i) => i === 0 || t > times[i - 1])).toBe(true);
  expect(times.at(-1)).toBeGreaterThan(2.17);

  bridge.link('/image', 'sensor_msgs/msg/Image', 'send');
  bridge.unlink('/odom');
  expect(socket.clock.filter((p) => p.op !== 'publish').length, 'one topic is still sent').toBe(1);
  bridge.unlink('/image');
  const sent = socket.clock.length;
  expect(socket.clock.at(-1)!.op).toBe('unadvertise');
  spin(100);
  expect(socket.clock.length).toBe(sent);
});

test('a restart sets /clock back to 0 before any message of the new attempt', () => {
  const { bridge, ros, spin, connect } = setup();
  ros.node('/n').publisher('/map', 'nav_msgs/msg/OccupancyGrid', QOS.latched).publish();
  bridge.link('/map', 'nav_msgs/msg/OccupancyGrid', 'send');
  const socket = connect();
  spin(1000);
  const before = socket.sent.length;
  const next = new Ros();
  next.node('/n').publisher('/map', 'nav_msgs/msg/OccupancyGrid', QOS.latched).publish();
  for (let i = 0; i < 50; i++) next.spin(i * 0.002);
  const after = socket.sent.slice(before);
  expect(after.filter((p) => p.op !== 'publish'), 'the connection stays as it is').toEqual([]);
  expect(after.map((p) => p.topic).slice(0, 2)).toEqual(['/clock', '/map']);
  expect(after.filter((p) => p.topic === '/clock').map((p) => +seconds(p).toFixed(6))).toEqual([0, 0.02, 0.04, 0.06, 0.08]);
});

test('/clock waits when the connection is slow, and is announced again on the next one', () => {
  const { bridge, spin, connect } = setup();
  bridge.link('/cmd_vel', TWIST, 'send');
  const first = connect();
  first.bufferedAmount = 2 << 20;
  spin(100);
  expect(first.clock.filter((p) => p.op === 'publish').length, 'only the one before it got slow').toBe(1);
  bridge.disconnect();
  spin(100);
  const second = connect();
  spin(100);
  expect(second.clock[0].op).toBe('advertise');
  expect(second.clock.length).toBeGreaterThan(9);
});

test('explains addresses that cannot work', () => {
  expect(addressProblem('robot', false)).toContain('ws://localhost:9090');
  expect(addressProblem('http://robot:9090', false)).toContain('ws://');
  expect(addressProblem('ws://192.168.1.5:9090', false)).toBeNull();
  expect(addressProblem('ws://192.168.1.5:9090', true)).toContain('https');
  for (const url of ['ws://localhost:9090', 'ws://127.0.0.1:9090', 'ws://[::1]:9090', 'wss://robot:9090']) {
    expect(addressProblem(url, true)).toBeNull();
  }
  const { bridge, sockets } = setup(true);
  bridge.connect('ws://192.168.1.5:9090');
  expect(bridge.error).toContain('https');
  expect(sockets.length).toBe(0);
  bridge.connect('ws://localhost:9090');
  vi.advanceTimersByTime(9000);
  expect(bridge.status).toBe('off');
  expect(bridge.error).toContain('No answer');
});

test('a slow connection skips messages instead of piling them up', () => {
  const { bridge, ros, spin, connect } = setup();
  const pub = ros.node('/n').publisher('/cmd_vel', TWIST);
  const socket = connect();
  bridge.link('/cmd_vel', TWIST, 'send');
  socket.bufferedAmount = 2 << 20;
  pub.publish(twist(1));
  spin();
  expect(socket.ops('publish')).toEqual([]);
  expect(bridge.skipped).toBe(1);
});
