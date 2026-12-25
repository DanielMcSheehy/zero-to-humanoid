import { clamp, cross, defineExtra, ease, num, rings, rover, tick, wire } from '@lesson';
import type { P, Pen } from '@lesson';
import { card, message, node, terminal, topic } from './graph.ts';

const MANY = 9, GAP = 1.1, LEFT = -4.9; // messages, and the time between them in units of the picture
/** Message `i` is lost once the share of losses is above its number, and lost again above the second one. So the picture always shows the share that the knob says. */
const FIRST = [0.7, 0.18, 0.85, 0.4, 0.95, 0.08, 0.52, 0.29, 0.62], SECOND = [1, 0.35, 1, 1, 1, 0.55, 1, 1, 1];
const tries = (i: number, lost: number): number => (lost <= FIRST[i] ? 0 : lost <= SECOND[i] ? 1 : 2);

/** Messages sent on the upper line and received on the lower one, up to the moment `now`. */
function lane(p: Pen, y: number, name: string, now: number, lost: number, again: boolean): void {
  p.box(0, y, 11.4, 3.5, { fill: 'white', round: 0.25 });
  p.text(name, -5.4, y + 1.35, { size: 0.42, align: 'left' });
  for (const line of [0.7, -1.2]) p.line([[-5.3, y + line], [5.3, y + line]], '#c5cede', { width: 0.06 });
  let free = -Infinity; // a reliable message waits until the ones before it are there
  for (let i = 0; i < MANY; i++) {
    const at = LEFT + i * GAP, n = tries(i, lost), here = Math.max(free, at + 0.35 + n * 0.85);
    if (again) free = here;
    const color = n > 0 ? 'danger' : 'signal', seen = (moment: number) => (moment < now ? 1 : 0.2); // what is still to come is pale
    p.fade(seen(at), () => p.disc(at, y + 0.7, 0.2, { fill: 'signal', thick: 0 }));
    if (n > 0 && !again) p.fade(seen(at + 0.2), () => cross(p, at + 0.18, y - 0.25, 1, 0.26));
    else if (here < 5.4) p.fade(seen(here), () => {
      p.line([[at, y + 0.7], [here, y - 1.2]], color, { width: 0.06, alpha: 0.6 });
      p.disc(here, y - 1.2, 0.2, { fill: color, thick: 0 });
    });
  }
}

const PAIRS = [['reliable', 'reliable'], ['reliable', 'best effort'], ['best effort', 'best effort'], ['best effort', 'reliable']] as const;

export default defineExtra({
  symbols: {},

  steps: [
    {
      say: 'Lidars from two makers can feed the same map program, because both send a LaserScan: a message type with fixed fields and units.',
      alt: 'Two different lidars take turns to send a message to a map program. The card in the middle shows its fields: frame, smallest and largest angle, and the list of distances in metres.',
      seconds: 8, still: 3,
      code: 'ros2 interface show \\\n  sensor_msgs/msg/LaserScan',
      draw(p, t) {
        p.mat();
        const second = t > 4, s = t % 4, from: P = [-4.4, second ? -2.7 : 2.7];
        for (const [y, fill, name] of [[2.7, 'sky', 'maker A'], [-2.7, 'brass', 'maker B']] as const) {
          p.box(-4.4, y, 1.7, 1.1, { fill: 'graphite', round: 0.25 });
          p.box(-4.4, y + 0.8, 1.2, 0.7, { fill, round: 0.25 });
          p.text(name, -4.4, y, { size: 0.38, color: 'white' });
        }
        rings(p, from[0], from[1] + 0.8, s, { r: 1, color: 'danger' });
        message(p, [from[0] + 0.9, from[1] * 0.9], [-2.2, from[1] * 0.3], ease(s, 0.3, 1.3));
        const far = second ? 2.4 : 1.2;
        card(p, 0, 0, 5, ['frame_id: laser', 'angle_min: \u22123.14 rad', 'angle_max: 3.14 rad', `ranges: [${num(far, 1)}, ${num(far + 0.1, 1)}, ...] m`], { title: 'LaserScan', size: 0.42 });
        message(p, [2.6, 0], [3.5, 0], ease(s, 2, 2.7));
        node(p, [4.5, 0], 'map', { w: 2, on: 1 });
        tick(p, 4.5, 1.2, s - 2.7, 0.4);
      },
    },
    {
      say: 'Over Wi-Fi, some messages get lost. The settings for quality of service, QoS for short, say what should happen then.',
      alt: 'A rover sends messages through the air to a laptop. Two of five vanish on the way.',
      seconds: 6, still: 2.2,
      draw(p, t) {
        p.floor(-3.4);
        rover(p, -3.9, -3.4, { size: 3, wheels: 0 });
        p.line([[-3.9, -0.3], [-3.9, 1.3]], 'graphite', { width: 0.1 });
        rings(p, -3.9, 1.3, t, { r: 1.2, from: -0.7, to: 0.7 });
        terminal(p, 3.9, -1.5, 3.4, 2.4, ['$ ros2 topic', '  hz /scan'], 0.36);
        p.box(3.9, -3, 4, 0.35, { fill: 'iron', round: 0.1 });
        topic(p, [0, 3.6], '/scan');
        for (let i = 0; i < 5; i++) {
          const k = (t - 0.2 - i) / 1.4, lost = i === 1 || i === 3;
          if (!lost) message(p, [-2.9, 1.3], [2.6, 0.2], k);
          else if (k < 0.55) message(p, [-2.9, 1.3], [2.6, 0.2], k, 'danger');
          else if (k < 1.1) cross(p, 0.1, 0.7, k - 0.5, 0.34);
        }
      },
    },
    {
      say: 'Reliable sends a lost message again, so all arrive, but some come late. Best effort lets it go and carries on with the next one.',
      alt: 'Two time lines. Reliable: every message arrives, the repeated ones late and in red, and they hold up those behind them. Best effort: lost messages leave a gap, the others arrive at once.',
      seconds: 7, still: 6.6,
      drag: { lost: { label: 'Messages lost', min: 0, max: 0.6, value: 0.2, step: 0.05, unit: '%', times: 100, at: ({ lost }) => [-4 + (lost / 0.6) * 8, -4.3] } },
      rule: 'Usual for sensor data: best effort. The default of ROS 2: reliable.',
      draw(p, t, { lost }) {
        p.mat();
        const now = LEFT + clamp(t / 6.2) * 10.3;
        lane(p, 2.95, 'reliable', now, lost, true);
        lane(p, -0.9, 'best effort', now, lost, false);
        for (const y of [2.95, -0.9]) p.line([[now, y + 0.9], [now, y - 1.45]], '#8d97ad', { width: 0.05, dash: true });
        p.line([[-4, -4.3], [4, -4.3]], 'white', { width: 0.2 });
      },
    },
    {
      say: 'The two sides must be compatible. A subscriber that asks for reliable gets nothing from a best-effort publisher, although both are running.',
      alt: 'A publisher and a subscriber go through the four pairs of settings. Messages pass in three of them. With a best-effort publisher and a reliable subscriber, none do.',
      seconds: 8, still: 7,
      code: 'ros2 topic info /scan --verbose',
      draw(p, t) {
        p.mat();
        const i = Math.min(3, Math.floor(t / 2)), s = t - 2 * i, [offers, asks] = PAIRS[i], fits = i < 3;
        node(p, [-3.8, 1.9], 'publisher', { w: 3.4, h: 1.3 });
        node(p, [3.8, 1.9], 'subscriber', { w: 3.4, h: 1.3 });
        p.label(`offers ${offers}`, -3.8, 1.1, 'signal', 'down');
        p.label(`asks for ${asks}`, 3.8, 1.1, fits ? 'signal' : 'danger', 'down');
        p.line([[-2, 1.9], [2, 1.9]], fits ? '#8d97ad' : 'danger', { width: 0.1, dash: !fits });
        for (const lag of [0, 0.5, 1]) if (fits) message(p, [-2, 1.9], [2, 1.9], (s - lag) / 0.9);
        (fits ? tick : cross)(p, 0, 3.2, s - 0.4, 0.55);
        PAIRS.forEach((pair, k) => {
          const x = -4.2 + 2.8 * k;
          p.box(x, -2.4, 2.6, 2.9, { fill: k === i ? 'white' : 'shell', round: 0.2, thick: k === i ? 0.15 : 0.05 });
          pair.forEach((name, side) => p.text(name, x, -1.4 - 2 * side, { size: 0.38 }));
          if (k < i || (k === i && s > 0.4)) (k < 3 ? tick : cross)(p, x, -2.4, 1, 0.4);
        });
      },
    },
    {
      say: 'A map is published once. With the setting "transient local", a node that starts later still gets it. With "volatile" it gets nothing.',
      alt: 'Two rows. In both, a map is published before the planner node starts. In the upper row, transient local, the planner gets the stored map when it starts. In the lower row, volatile, it stays without one.',
      seconds: 7, still: 5.6,
      draw(p, t) {
        p.mat();
        const map = (x: number, y: number, k = 1) => p.fade(k, () => {
          p.box(x, y, 1.2, 1.2, { fill: 'white', round: 0.1 });
          p.line([[x + 0.1, y + 0.38], [x - 0.38, y + 0.38], [x - 0.38, y - 0.38], [x + 0.38, y - 0.38], [x + 0.38, y + 0.38]], 'signal', { width: 0.1 });
          p.line([[x, y - 0.38], [x, y - 0.02]], 'signal', { width: 0.1 });
        });
        const start = 3.2, up = t > start;
        for (const [y, keeps] of [[2.3, true], [-2.3, false]] as const) {
          p.box(0, y, 11.2, 3.9, { fill: 'white', round: 0.3, thick: 0.05 });
          p.text(keeps ? 'transient local' : 'volatile', 0, y + 1.5, { size: 0.45 });
          wire(p, [[-2.4, y - 0.1], [2.2, y - 0.1]], { color: '#c5cede', width: 0.08 });
          node(p, [-3.8, y - 0.1], '/map_server', { w: 3.3, size: 0.4 });
          node(p, [3.8, y - 0.1], '/planner', { w: 3, on: up ? 1 : 0 });
          const first = ease(t, 0.6, 2);
          if (first > 0 && first < 1) map(-2 + 3.8 * first, y - 0.1, clamp((1 - first) * 4));
          if (!keeps) { if (t > start + 1.4) cross(p, 0, y - 0.1, t - start - 1.4, 0.45); continue; }
          const late = ease(t, start + 0.4, start + 1.6);
          if (late > 0 && late < 1) map(-2 + 3.8 * late, y - 0.1);
          tick(p, 0, y - 0.1, t - start - 1.6, 0.45);
        }
        if (up) p.label('starts late', 3.8, 1.5, 'signal', 'down');
      },
    },
  ],
});
