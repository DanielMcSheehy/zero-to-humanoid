import { clamp, crate, defineExtra, ease, num, rings, rover, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { broken, flow, node, terminal, topic } from './graph.ts';

const LISTENERS: readonly (readonly [string, P])[] = [['/mapper', [4, 3.4]], ['/safety', [4, 1.5]], ['/viewer', [4, -0.4]]];
const SPEED = 1; // m/s
const METRE = 9; // units of the picture

/** The drive of the first two pictures: how far the rover has got, and its wheels. */
const drive = (p: Pen, x: number, worried: boolean) => {
  p.floor(-3.6);
  crate(p, 4.9, -2.85, 1.5);
  rover(p, x, -3.6, { size: 2.4, mood: worried ? 'worried' : 'calm' });
};

export default defineExtra({
  symbols: {
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 1 },
    f: { name: 'rate', color: 'signal', unit: 'Hz' },
    d: { name: 'distance', color: 'danger', unit: 'cm', times: 100 },
  },

  steps: [
    {
      say: 'Here one big program reads the camera, plans and drives. When the camera part crashes, everything stops working, brakes included.',
      alt: 'A box holds three parts: camera, plan and wheels. The camera part fails and all three go dark. The rover below rolls on and bumps into a crate.',
      seconds: 6, still: 4.2,
      draw(p, t) {
        const dead = t > 2, x = track(t, [[0, -4.2], [2, -1.4], [4, 2.95], [4.2, 2.8]]);
        p.box(0, 1.9, 10.6, 3, { fill: dead ? 'iron' : 'sky', round: 0.4 });
        p.text('one program', 0, 2.9, { size: 0.5, color: dead ? 'white' : 'ink' });
        ['camera', 'plan', 'wheels'].forEach((name, i) => node(p, [(i - 1) * 3.4, 1.5], name, { on: dead ? 0 : 1 }));
        broken(p, [-3.4, 2.3], t - 2);
        drive(p, x, dead);
        if (t > 4) rings(p, 4, -2.8, (t - 4) * 0.9, { r: 0.9, color: 'danger' });
      },
    },
    {
      say: 'In ROS 2 each job gets its own {signal:node}. With nodes running as separate programs, one can crash and the wheels node still stops the robot.',
      alt: 'Camera, plan and wheels are three boxes of their own. The camera box goes dark, the other two stay on, and the rover brakes well before the crate.',
      seconds: 6, still: 4.2,
      draw(p, t) {
        const dead = t > 2, x = track(t, [[0, -4.2], [2, -1.4], [3.2, -0.4]]);
        const at: P[] = [[-3.7, 1.7], [0, 1.7], [3.7, 1.7]];
        flow(p, [at[0], at[1]], dead ? undefined : t * 0.7, 'signal', 2);
        flow(p, [at[1], at[2]], t * 0.7, 'signal', 2);
        ['/camera', '/plan', '/wheels'].forEach((name, i) => node(p, at[i], name, { w: 2.8, h: 1.3, on: i === 0 && dead ? 0 : 1 }));
        broken(p, [-3.7, 2.7], t - 2);
        if (t > 2.4) p.label('no picture: stop', 3.7, 1, 'goal', 'down');
        drive(p, x, false);
      },
    },
    {
      say: 'A node publishes its messages to a {signal:topic}, here /scan. Every node that subscribes gets a copy, and the sender does not have to know them.',
      alt: 'A lidar node sends messages to the topic /scan. Up to three nodes subscribe to it, and each gets every message.',
      drag: { k: { label: 'Subscribers', min: 0, max: 3, value: 1, step: 1, at: ({ k }) => [-1.5 + k, -3.5] } },
      code: ({ k }) => `$ ros2 topic info /scan\nType: sensor_msgs/msg/LaserScan\nPublisher count: 1\nSubscription count: ${k}`,
      draw(p, t, { k }) {
        p.mat();
        p.line([[-1.5, -3.5], [1.5, -3.5]], 'white', { width: 0.2 });
        const from: P = [-4, 1.5], mid: P = [-0.4, 1.5];
        flow(p, [from, mid], t * 0.7, 'signal', 2);
        LISTENERS.forEach(([name, at], i) => {
          if (i < k) flow(p, [mid, at], t * 0.7, 'signal', 2);
          node(p, at, name, { w: 2.7, on: i < k ? 1 : 0 });
        });
        topic(p, mid, '/scan');
        node(p, from, '/lidar', { w: 2.6 });
        rings(p, -4, 3.1, t, { r: 0.8, color: 'danger', every: 0.8 });
        p.disc(-4, 3.1, 0.35, { fill: 'graphite' });
      },
    },
    {
      say: 'The lidar node publishes again and again. Between two scans the robot drives on without fresh data, so check that the {f:rate} is high enough.',
      alt: 'A rover drives to the right and drops a mark at every scan. At a low rate the marks lie far apart, at a high rate close together.',
      seconds: 9, still: 7,
      drag: { f: { label: 'Scans per second', min: 1, max: 20, value: 2, step: 1, at: ({ f }) => [-4.5 + ((f - 1) / 19) * 9, 3.4] } },
      numbers: ({ f }) => ({ f, v: SPEED, d: SPEED / f }),
      formula: 'd = v / f',
      twice: 'Twice the {f:rate}: half the {d:distance} without fresh data.',
      draw(p, t, { f, d }) {
        const x = -4.6 + clamp(t / 8) * METRE, y = -2.6, gap = d * METRE;
        p.floor(y);
        p.line([[-4.5, 3.4], [4.5, 3.4]], 'white', { width: 0.2 });
        for (let at = -4.6; at <= x + 1e-9; at += gap) p.line([[at, y - 0.15], [at, y - 0.75]], 'signal', { width: 0.1 });
        rover(p, x, y, { size: 2.2 });
        p.arrow(x + 0.4, y + 2.4, 1, 0, 'velocity', { width: 0.2 });
        p.measure([-4.6, y - 1.1], [Math.min(4.4, -4.6 + gap), y - 1.1], `${num(100 * d)} cm`, 'danger', { side: 'down' });
        p.label(`${f} Hz`, x, y + 2.7, 'signal', 'up');
      },
    },
    {
      say: 'You can listen as well. These commands list the topics of a running robot and print one, without stopping it or changing its code.',
      alt: 'The lidar sends scans to the mapper. A terminal window opens, a line from /scan reaches it, and distances run down the window.',
      seconds: 7, still: 5.5,
      code: 'ros2 node list\nros2 topic list\nros2 topic echo /scan',
      draw(p, t) {
        p.mat();
        const k = ease(t, 1, 1.8), rows = Math.floor(clamp((t - 2) / 4.4) * 9), first = Math.max(0, rows - 4);
        flow(p, [[-4, 3], [-0.2, 3]], t * 0.7, 'signal', 2);
        flow(p, [[0.2, 3], [4, 3]], t * 0.7, 'signal', 2);
        if (t > 1.8) flow(p, [[0, 3], [0, 0.4]], t * 0.7, 'signal', 2);
        node(p, [-4, 3], '/lidar', { w: 2.7 });
        node(p, [4, 3], '/mapper', { w: 2.9 });
        topic(p, [0, 3], '/scan');
        if (k > 0.01) p.fade(k, () => terminal(p, 0, -1.9, 8.6, 4.2, ['$ ros2 topic echo /scan', ...Array.from({ length: rows - first }, (_, i) => `ranges: [${num(1.52 - 0.02 * (first + i), 2)}, ${num(1.55 - 0.02 * (first + i), 2)}, ...]`)], 0.42));
      },
    },
  ],
});
