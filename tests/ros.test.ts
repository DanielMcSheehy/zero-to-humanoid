import { Quaternion, Vector3 } from 'three';
import { expect, test, vi } from 'vitest';
import { QOS, qosProblem, Ros } from '../src/ros/graph.ts';
import type { Qos } from '../src/ros/graph.ts';
import { defineMessage } from '../src/ros/messages.ts';

declare module '../src/ros/messages.ts' {
  interface Messages { 'test_msgs/msg/Blink': { on: boolean; at: { x: number; y: number; z: number }[] } }
}

const DT = 0.002;
function graph() {
  const ros = new Ros();
  let steps = 0;
  const spin = (n = 1) => { for (let i = 0; i < n; i++) ros.spin(steps++ * DT); };
  return { ros, spin, a: ros.node('/a'), b: ros.node('/b') };
}
const INT = 'std_msgs/msg/Int32', NAV = 'nav2_msgs/action/NavigateToPose';

test('QoS matching follows the ROS 2 table', () => {
  const all: Qos[] = (['reliable', 'best_effort'] as const).flatMap((reliability) =>
    (['volatile', 'transient_local'] as const).map((durability) => ({ reliability, durability, depth: 1 })));
  for (const offered of all) {
    for (const wanted of all) {
      const { a, b, spin } = graph();
      const heard = b.subscribe('/x', INT, null, wanted);
      a.publisher('/x', INT, offered).publish({ data: 1 });
      spin();
      const refused = (offered.reliability === 'best_effort' && wanted.reliability === 'reliable')
        || (offered.durability === 'volatile' && wanted.durability === 'transient_local');
      expect(heard.received, JSON.stringify({ offered, wanted })).toBe(refused ? 0 : 1);
      expect(qosProblem(offered, wanted) !== null).toBe(refused);
    }
  }
});

test('a latched topic gives late subscriptions the last messages, up to the publisher depth', () => {
  const { a, b, spin } = graph();
  const map = a.publisher('/map', INT, { ...QOS.latched, depth: 2 });
  for (const data of [1, 2, 3]) map.publish({ data });
  spin();
  const late: number[] = [], plain: number[] = [];
  b.subscribe('/map', INT, (m) => late.push(m.data), QOS.latched);
  b.subscribe('/map', INT, (m) => late.push(m.data), { ...QOS.latched, depth: 10 });
  b.subscribe('/map', INT, (m) => plain.push(m.data));
  spin();
  expect(late).toEqual([3, 2, 3]); // depth 1 keeps the newest, depth 10 takes both
  expect(plain).toEqual([]);
});

test('messages arrive in the order they were sent, across topics, and only during spin', () => {
  const { a, b, spin } = graph();
  const log: string[] = [];
  const x = a.publisher('/x', INT), y = a.publisher('/y', INT);
  b.subscribe('/y', INT, (m) => log.push(`y${m.data}`));
  b.subscribe('/x', INT, (m) => log.push(`x${m.data}`));
  x.publish({ data: 1 });
  y.publish({ data: 2 });
  x.publish({ data: 3 });
  expect(log).toEqual([]);
  spin();
  expect(log).toEqual(['x1', 'y2', 'x3']);
});

test('depth keeps the newest and counts what was lost', () => {
  const { a, b, spin } = graph();
  const got: number[] = [];
  const sub = b.subscribe('/x', INT, (m) => got.push(m.data), { depth: 3 });
  const pub = a.publisher('/x', INT);
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 5; i++) pub.publish({ data: i });
    spin();
  }
  expect(got).toEqual([2, 3, 4, 2, 3, 4]);
  expect(sub.dropped).toBe(4);
});

test('an answer sent from a callback arrives one step later, so nodes cannot lock up a step', () => {
  const { a, b, spin } = graph();
  const ping = a.publisher('/ping', INT), pong = b.publisher('/pong', INT);
  b.subscribe('/ping', INT, (m) => pong.publish(m));
  const back = a.subscribe('/pong', INT, (m) => ping.publish({ data: m.data + 1 }));
  ping.publish({ data: 1 });
  spin();
  expect(back.received).toBe(0);
  spin();
  expect(back.latest?.data).toBe(1);
  spin(2);
  expect(back.latest?.data).toBe(2);
});

test('publishing copies the message, stamps it, and reads three.js vectors', () => {
  const { a, b, spin } = graph();
  const pub = a.publisher('/pose', 'geometry_msgs/msg/PoseStamped');
  const sub = b.subscribe('/pose', 'geometry_msgs/msg/PoseStamped');
  spin(501);
  const pos = new Vector3(1, 2, 3);
  pub.msg.pose.position = pos;
  pub.msg.pose.orientation = new Quaternion(0, 0, 1, 0);
  pub.publish();
  pos.set(9, 9, 9);
  spin();
  expect(sub.latest).toEqual({
    header: { stamp: { sec: 1, nanosec: 0 }, frame_id: '' },
    pose: { position: { x: 1, y: 2, z: 3 }, orientation: { x: 0, y: 0, z: 1, w: 0 } },
  });
});

test('lists and typed arrays shrink and grow without sharing memory with the author', () => {
  const { a, b, spin } = graph();
  const path = a.publisher('/plan', 'nav_msgs/msg/Path'), plan = b.subscribe('/plan', 'nav_msgs/msg/Path');
  const pose = (x: number) => ({
    header: { stamp: { sec: 0, nanosec: 0 }, frame_id: 'map' },
    pose: { position: new Vector3(x, 0, 0), orientation: new Quaternion() },
  });
  path.msg.poses.push(pose(1), pose(2), pose(3));
  path.publish();
  path.msg.poses[0].pose.position.x = 50;
  spin();
  expect(plan.latest!.poses.map((p) => p.pose.position)).toEqual([1, 2, 3].map((x) => ({ x, y: 0, z: 0 })));
  path.msg.poses.length = 1;
  path.publish();
  spin();
  expect(plan.latest!.poses.map((p) => p.pose.position.x)).toEqual([50]);

  const map = a.publisher('/map', 'nav_msgs/msg/OccupancyGrid'), grid = b.subscribe('/map', 'nav_msgs/msg/OccupancyGrid');
  map.msg.data = Int8Array.of(0, 100, -1);
  map.publish();
  map.msg.data.fill(7);
  spin();
  expect([...grid.latest!.data]).toEqual([0, 100, -1]);
});

test('a pack can add a message type; a wrong name or type is an error at once', () => {
  defineMessage('test_msgs/msg/Blink', () => ({ on: false, at: [] }));
  const { a, b, spin } = graph();
  const sub = b.subscribe('/blink', 'test_msgs/msg/Blink');
  a.publisher('/blink', 'test_msgs/msg/Blink').publish({ on: true, at: [new Vector3(1, 0, 0)] });
  spin();
  expect(sub.latest).toEqual({ on: true, at: [{ x: 1, y: 0, z: 0 }] });
  expect(() => a.publisher('/blink', INT)).toThrow('carries test_msgs/msg/Blink');
  expect(() => a.publisher('/no spaces', INT)).toThrow('not a valid ROS name');
  expect(a.publisher('~/x', INT).topic.name).toBe('/a/x');
});

test('timers follow simulated time', () => {
  const { a, spin } = graph();
  const tick = vi.fn();
  const timer = a.timer(0.1, tick);
  spin(501); // t = 0 ... 1.0
  expect(tick).toHaveBeenCalledTimes(10);
  timer.destroy();
  spin(100);
  expect(tick).toHaveBeenCalledTimes(10);
});

test('a destroyed node goes silent and leaves the graph', () => {
  const { ros, a, b, spin } = graph();
  const got = vi.fn();
  b.subscribe('/x', INT, got);
  const pub = a.publisher('/x', INT);
  a.service('/s', 'std_srvs/srv/Trigger', () => {});
  a.timer(DT, () => pub.publish({ data: 1 }));
  spin(3);
  const heard = got.mock.calls.length;
  a.destroy();
  pub.publish({ data: 2 });
  spin(3);
  expect(heard).toBeGreaterThan(0);
  expect(got).toHaveBeenCalledTimes(heard);
  expect(ros.services.size).toBe(0);
  expect(ros.topics.get('/x')!.publishers).toEqual([]);
  b.destroy();
  expect(ros.topics.size + ros.nodes.size).toBe(0);
});

test('a service answers on the next step, with defaults for what was left out', () => {
  const { a, b, spin } = graph();
  const power = b.client('/power', 'std_srvs/srv/SetBool');
  expect(power.ready).toBe(false);
  expect(() => power.call({})).toThrow('No server');
  a.service('/power', 'std_srvs/srv/SetBool', (request, response) => {
    response.success = true;
    response.message = String(request.data);
  });
  const answers: string[] = [];
  power.call({ data: true }, (r) => answers.push(r.message));
  power.call({}, (r) => answers.push(r.message));
  spin();
  expect(answers).toEqual([]);
  spin();
  expect(answers).toEqual(['true', 'false']);
});

function navigation(handlers = {}) {
  const g = graph();
  const server = g.a.actionServer('/navigate_to_pose', NAV, handlers);
  const client = g.b.actionClient('/navigate_to_pose', NAV);
  const log: string[] = [];
  const send = (x: number) => client.send({ pose: { pose: { position: { x } } } }, {
    onFeedback: (f) => log.push(`${x}: ${f.distance_remaining} m`),
    onEnd: (status, result) => log.push(`${x}: ${status} ${result.error_msg}`),
  });
  return { ...g, server, send, log };
}

test('an action goes from goal through feedback to result, in order', () => {
  const { spin, server, send, log } = navigation();
  const goal = send(2);
  expect(goal.status).toBe('sent');
  spin(2);
  expect(goal.status).toBe('executing');
  const running = server.active!;
  expect(running.goal.pose.pose).toEqual({ position: { x: 2, y: 0, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } });
  running.feedback.distance_remaining = 1;
  running.publishFeedback();
  running.result.error_msg = 'fine';
  running.succeed();
  running.abort(); // too late
  expect(log).toEqual([]);
  spin();
  expect(log).toEqual(['2: 1 m', '2: succeeded fine']);
  expect([goal.status, goal.done, server.active]).toEqual(['succeeded', true, null]);
});

test('a goal can be cancelled, at once or after slowing down', () => {
  const simple = navigation();
  const first = simple.send(1);
  simple.spin(2);
  first.cancel();
  simple.spin(2);
  expect(simple.log).toEqual(['1: canceled ']);

  const slow = navigation({ onCancel() {} });
  const second = slow.send(1);
  second.cancel(); // before it was even accepted
  slow.spin(2);
  expect([second.status, slow.server.active!.status]).toEqual(['canceling', 'canceling']);
  slow.server.active!.canceled();
  slow.spin();
  expect(slow.log).toEqual(['1: canceled ']);
  second.cancel(); // no effect
  slow.spin(2);
  expect(slow.log.length).toBe(1);
});

test('a new goal replaces the running one; a refused goal does not', () => {
  const { spin, server, send, log } = navigation({
    onGoal: (goal: { pose: { pose: { position: { x: number } } } }) => goal.pose.pose.position.x > 0,
  });
  const first = send(1);
  spin(2);
  send(-1);
  spin(2);
  expect(log).toEqual(['-1: rejected ']);
  expect(first.status).toBe('executing');
  const third = send(3);
  spin(2);
  expect(log.at(-1)).toBe('1: aborted ');
  first.cancel(); // must not touch the newer goal
  spin(2);
  expect(third.status).toBe('executing');
  expect(server.active!.goal.pose.pose.position.x).toBe(3);
});

test('tf finds transforms through several frames, up and down the tree', () => {
  const { ros, a, b, spin } = graph();
  const quarter = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
  a.staticTransform('base_link', 'laser', new Vector3(0.2, 0, 0.1));
  a.staticTransform('base_link', 'camera', new Vector3(0, 0, 0.5), quarter);
  a.staticTransform('map', 'odom', new Vector3(10, 0, 0));
  spin();
  const { tf } = b; // late: static frames are latched, moving ones are not
  expect(ros.topics.get('/tf_static')!.subscriptions.map((s) => s.node)).toEqual([b]); // the inspector shows who listens
  expect(tf.lookup('map', 'laser')).toBeNull();
  b.transform('odom', 'base_link').send(new Vector3(1, 2, 0), quarter);
  spin();
  const laser = tf.lookup('map', 'laser')!;
  expect(laser.pos.distanceTo(new Vector3(11, 2.2, 0.1))).toBeLessThan(1e-12);
  expect(laser.quat.angleTo(quarter)).toBeLessThan(1e-7);
  // Against a direct composition, both ways.
  const there = laser.pos.clone(), back = tf.lookup('laser', 'map')!;
  expect(there.applyQuaternion(back.quat).add(back.pos).length()).toBeLessThan(1e-12);
  // Siblings: the laser seen from the camera, which is turned a quarter to the left.
  expect(tf.lookup('camera', 'laser')!.pos.distanceTo(new Vector3(0, -0.2, -0.4))).toBeLessThan(1e-12);
  expect(tf.lookup('map', 'nowhere')).toBeNull();
});

test('a loop in the frames is not a hang', () => {
  const { a, b, spin } = graph();
  a.staticTransform('p', 'q', new Vector3());
  a.staticTransform('q', 'p', new Vector3());
  const { tf } = b;
  spin();
  expect(tf.lookup('map', 'p')).toBeNull();
});

test('parameters check range and type, and tell the node', () => {
  const { a } = graph();
  const seen: number[] = [];
  const speed = a.parameter('max_vel', 0.5, {
    min: 0, max: 1, onSet: (value) => { if (value === 0.13) return 'unlucky'; seen.push(value); },
  });
  expect(speed.set(0.8)).toEqual({ successful: true, reason: '' });
  expect(speed.set(2)).toEqual({ successful: false, reason: 'max_vel must be at most 1' });
  expect(speed.set(NaN).successful).toBe(false);
  expect(speed.set('fast' as unknown as number).reason).toBe('max_vel must be a number');
  expect(speed.set(0.13)).toEqual({ successful: false, reason: 'unlucky' });
  expect(speed.value).toBe(0.8);
  expect(seen).toEqual([0.8]);
});
