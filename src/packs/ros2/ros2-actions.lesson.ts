import { clamp, cross, defineExtra, ease, flag, num, rover, tick } from '@lesson';
import type { Pen } from '@lesson';
import { flow, message, node, topic } from './graph.ts';

const WAY = 12; // metres to the kitchen
const placeOf = (m: number) => -4.4 + (m / WAY) * 8.6;

/** The lamp on the head of the rover: motors on or off. */
const lamp = (p: Pen, on: boolean) => {
  p.line([[3.35, -1.2], [3.35, -0.7]], 'graphite', { width: 0.12 });
  p.disc(3.35, -0.55, 0.3, { fill: on ? 'goal' : 'graphite' });
};

export default defineExtra({
  symbols: {},

  steps: [
    {
      say: 'A topic carries data one way. If you switch a robot\'s motors on like that, nobody tells you whether they really are on.',
      alt: 'A control panel sends the message "on" to the topic /motors. The message reaches the robot, the lamp on its head stays dark, and no answer comes back.',
      seconds: 6, still: 4.4,
      draw(p, t) {
        p.floor(-3.8);
        rover(p, 3.2, -3.8, { size: 3.4, mood: 'worried', wheels: 0 });
        lamp(p, false);
        node(p, [-3.8, 2.4], '/panel', { w: 2.8, h: 1.3 });
        flow(p, [[-2.3, 2.4], [1.9, 2.4]], undefined);
        flow(p, [[3.2, 1.9], [3.2, 0]], undefined);
        topic(p, [3.2, 2.4], '/motors', 2.7);
        message(p, [-2.3, 2.4], [1.9, 2.4], (t - 0.5) / 1.2);
        message(p, [3.2, 1.9], [3.2, 0], (t - 1.8) / 0.8);
        if (t > 3) p.label('on or off?', -3.8, 1.6, 'danger', 'down');
      },
    },
    {
      say: 'A service is a question with one answer. The client node sends a request, the server node does something quick and sends a response.',
      alt: 'The panel sends a request to the base node of the robot. The lamp on the robot turns green, and a response with "success: true" travels back.',
      seconds: 6, still: 4.8,
      code: 'ros2 service call /set_motor_power \\\n  std_srvs/srv/SetBool "{data: true}"',
      draw(p, t) {
        p.floor(-3.8);
        const on = t > 2.2;
        rover(p, 3.2, -3.8, { size: 3.4, mood: on ? 'happy' : 'calm', wheels: 0 });
        lamp(p, on);
        flow(p, [[3.3, 1.5], [3.3, 0]], undefined);
        for (const y of [2.8, 2]) flow(p, [[-2.2, y], [1.8, y]], undefined);
        node(p, [-3.8, 2.4], '/panel', { w: 2.8, h: 1.7 });
        node(p, [3.3, 2.4], '/base', { w: 2.8, h: 1.7 });
        message(p, [-2.2, 2.8], [1.8, 2.8], (t - 0.4) / 1.3);
        message(p, [1.8, 2], [-2.2, 2], (t - 2.8) / 1.3, 'goal');
        if (t > 0.4 && t < 2.2) p.label('request: data = true', -0.2, 3.1, 'signal', 'up');
        if (t > 2.8) p.label('response: success = true', -0.2, 1.7, 'goal', 'down');
        tick(p, -3.8, 4, t - 4.1, 0.45);
      },
    },
    {
      say: 'A drive to the kitchen takes too long for that. An action takes a goal, reports how far it is, and you can cancel it on the way.',
      alt: 'A rover drives towards a flag 12 metres away and reports the distance that is left. At the yellow knob you cancel: the rover stops there. With the knob at the flag, the goal succeeds.',
      seconds: 8, still: 6.8,
      drag: { c: { label: 'Where you cancel', min: 2, max: WAY, value: 7, step: 1, text: (m) => (m >= WAY ? 'not at all' : `after ${m} m`), at: ({ c }) => [placeOf(c), -3.4] } },
      draw(p, t, { c }) {
        const gone = clamp((t - 1) / 5.4) * WAY, x = Math.min(gone, c), stopped = t > 1 && gone >= c, done = c >= WAY;
        p.floor(-2.3);
        flag(p, placeOf(WAY) + 0.75, -2.3, 'goal');
        p.line([[placeOf(2), -3.4], [placeOf(WAY), -3.4]], 'white', { width: 0.2 });
        p.line([[placeOf(c), -3.2], [placeOf(c), -0.6]], done ? 'goal' : 'danger', { width: 0.07, dash: true });
        rover(p, placeOf(x), -2.3, { size: 2, mood: stopped && done ? 'happy' : 'calm' });
        node(p, [-3.8, 3], '/app', { w: 2.6, h: 1.7 });
        node(p, [3.6, 3], '/navigator', { w: 3.3, h: 1.7 });
        for (const y of [3.4, 2.6]) flow(p, [[-2.3, y], [1.8, y]], undefined);
        message(p, [-2.3, 3.4], [1.8, 3.4], (t - 0.1) / 0.9);
        if (t > 1 && !stopped) for (const lag of [0, 0.5]) message(p, [1.8, 2.6], [-2.3, 2.6], (t + lag) % 1, 'velocity', 0.18);
        const end = 1 + (c / WAY) * 5.4;
        message(p, [1.8, 2.6], [-2.3, 2.6], (t - end - 0.1) / 0.8, done ? 'goal' : 'danger');
        if (t < 1) p.label('goal: kitchen', -0.2, 3.7, 'signal', 'up');
        else if (!stopped) p.label(`feedback: ${num(WAY - x, 0)} m left`, -0.2, 2.2, 'velocity', 'down');
        else p.label(done ? 'result: succeeded' : 'result: canceled', -0.2, 2.2, done ? 'goal' : 'danger', 'down');
        if (stopped) (done ? tick : cross)(p, placeOf(x), 0.5, t - end, 0.4);
      },
    },
    {
      say: 'The navigation package Nav2 uses all three: laser scans come by topic, a service clears its obstacle map, and an action drives to a place.',
      alt: 'Three rows. Topic: message after message in one direction. Service: one request and one response. Action: a goal, several reports, and a result at the end.',
      seconds: 6, still: 5.2,
      rule: 'Stream of data: topic. Quick question: service. Long job: action.',
      draw(p, t) {
        p.mat();
        const ROWS: readonly (readonly [number, string])[] = [[3, 'topic: laser scans'], [0, 'service: clear the obstacle map'], [-3, 'action: drive to a place']];
        for (const [y, name] of ROWS) {
          p.box(0, y, 11, 2.7, { fill: 'white', round: 0.25, thick: 0.05 });
          p.text(name, -5.1, y + 0.9, { size: 0.45, align: 'left' });
          p.line([[-4.9, y - 0.45], [4.9, y - 0.45]], '#c5cede', { width: 0.07 });
        }
        const x = -4.8 + clamp(t / 5) * 9.6;
        const send = (at: number, y: number, back: boolean, color: string) => {
          if (at < x) p.arrow(at, y - 0.45, 0, (back ? -0.75 : 0.75) * ease(x, at, at + 0.7), color, { width: 0.18 });
        };
        for (let i = 0; i < 12; i++) send(-4.6 + i * 0.82, 3, false, 'signal');
        send(-4.6, 0, false, 'signal');
        send(-3.6, 0, true, 'goal');
        send(-4.6, -3, false, 'signal');
        for (let i = 0; i < 7; i++) send(-3.5 + i * 1.05, -3, true, 'velocity');
        send(4.3, -3, true, 'goal');
        p.line([[x, 4], [x, -4]], '#8d97ad', { width: 0.05, dash: true });
      },
    },
  ],
});
