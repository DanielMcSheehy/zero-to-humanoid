import { arm, clamp, defineExtra, ease, elbow, motor, num, tick, TAU, wheel, swing } from '@lesson';
import type { P, Pen } from '@lesson';
import { flow, node, ROS } from './graph.ts';

const slab = (p: Pen, x: number, y: number, w: number, h: number, fill: string, name: string, white = false) => {
  p.box(x, y, w, h, { fill, round: 0.25 });
  p.text(name, x, y, { size: 0.44, color: white ? 'white' : 'ink' });
};

/** An arm that nods around its shoulder, with motors of one maker in its joints. */
function robotArm(p: Pen, [x, y]: P, t: number, fill: string, link = 2): void {
  const a = 0.5 + 0.5 * swing(t, 3), hand: P = [x + 1.4 * link * Math.cos(a), y + 1.4 * link * Math.sin(a)], joint = elbow([x, y], hand, link);
  p.box(x, y - 0.8, 1.2, 1.4, { fill: 'graphite', round: 0.15 });
  arm(p, [[x, y], joint, hand], { width: 0.42, grip: 0.5, fill: 'shell' });
  for (const [mx, my] of [[x, y], joint]) p.disc(mx, my, 0.46, { fill });
}

const JOINT = (t: number) => Math.sin((t / 6) * TAU) * 1.1 + 0.35 * Math.sin((t / 6) * 3 * TAU);

export default defineExtra({
  symbols: {
    f: { name: 'loop rate', color: 'signal', unit: 'Hz' },
    T: { name: 'time per round', color: 'signal', unit: 'ms', times: 1000 },
  },

  steps: [
    {
      say: 'You swap an arm\'s motors for another make, and they expect other commands. Without a layer in between, you rewrite all the motion code.',
      alt: 'An arm with blue motors is driven by motion code. The motors change to brass ones of another make. The arm stops, and the motion code turns red.',
      seconds: 7, still: 5.4,
      draw(p, t) {
        const swapped = t > 3;
        p.floor(-3.8);
        slab(p, -3, 2.8, 4.8, 1.5, swapped ? 'danger' : 'shell', 'motion code', swapped);
        p.text(swapped ? 'speaks to make A only' : 'written for make A', -3, 0.9, { size: 0.42 });
        flow(p, [[-0.5, 2.8], [5.2, 2.8], [5.2, -3], [2.4, -3]], swapped ? undefined : t * 0.5, 'signal', 3);
        robotArm(p, [1.7, -2.1], swapped ? 3 : t, swapped ? 'brass' : 'sky', 1.7);
        p.label(swapped ? 'motors: make B' : 'motors: make A', -3, -2.4, 'signal', 'down');
        motor(p, -3, -1.3, 0.75, swapped ? 0 : t * 3);
      },
    },
    {
      say: 'ros2_control puts a hardware component in between. It talks to the motors and shows every joint the same way: position, speed, torque.',
      alt: 'Three layers: controllers on top, a hardware component in the middle, the arm below. When the motors change, only the hardware component is swapped, and the arm goes on.',
      seconds: 7, still: 5.6,
      draw(p, t) {
        const swapped = t > 3, k = ease(t, 2.6, 3.4), side = 1.2 * Math.sin(Math.PI * k);
        p.floor(-4.2);
        slab(p, -2.4, 3.6, 6.4, 1.2, 'shell', 'controllers');
        slab(p, -2.4, 1.5, 6.4, 0.95, ROS as string, 'position, speed, torque', true);
        p.fade(1 - 0.8 * Math.sin(Math.PI * k), () => slab(p, -2.4 - side * 0.3, -0.6, 6.4, 1.2, swapped ? 'brass' : 'sky', `hardware: make ${swapped ? 'B' : 'A'}`));
        for (const x of [-4, -0.8]) {
          flow(p, x < -2 ? [[x, 3], [x, 2]] : [[x, 2], [x, 3]], t, 'signal', 1);
          flow(p, x < -2 ? [[x, 1], [x, 0]] : [[x, 0], [x, 1]], t, 'signal', 1);
        }
        flow(p, [[-2.4, -1.2], [-2.4, -3.4], [2, -3.4]], k > 0 && k < 1 ? undefined : t * 0.8, 'signal', 2);
        robotArm(p, [2.6, -2.6], t, swapped ? 'brass' : 'sky', 1.5);
        tick(p, 0.4, 4.3, t - 4, 0.45);
      },
    },
    {
      say: 'A loop reads the joints, updates the controllers and writes the commands, round after round. If it runs too slowly, the arm moves in jerks.',
      alt: 'A curve shows where a joint should be. The commands follow it in steps. At a low loop rate the steps are large, at a high rate they lie on the curve.',
      seconds: 6, still: 5.2,
      drag: { f: { label: 'Loop rate', min: 2, max: 100, value: 4, log: true, at: ({ f }) => [-4.5 + (Math.log(f / 2) / Math.log(50)) * 9, -4.1] } },
      numbers: ({ f }) => ({ f, T: 1 / f }),
      formula: 'T = 1 / f',
      twice: 'Twice the {f:rate}: half the {T:time} between two commands.',
      draw(p, t, { f }) {
        p.mat();
        p.box(0, 0.7, 11.2, 7.4, { fill: 'white', round: 0.3 });
        const x = (s: number) => -5 + (s / 2) * 10, y = (s: number) => 0.7 + 1.9 * JOINT(s * 3), now = clamp(t / 5) * 2, dt = 1 / f;
        p.line(Array.from({ length: 101 }, (_, i): P => [x(i / 50), y(i / 50)]), '#b6c0d2', { width: 0.1, dash: true });
        const until = (end: number) => {
          const steps: P[] = [];
          for (let i = 0; i * dt < end - 1e-9; i++) steps.push([x(i * dt), y(i * dt)], [x(Math.min(end, (i + 1) * dt)), y(i * dt)]);
          return steps;
        };
        const done = until(now);
        p.line(until(2), 'signal', { width: 0.06, alpha: 0.3 });
        p.line(done, 'signal', { width: 0.12 });
        if (done.length > 0) p.disc(...done[done.length - 1], 0.22, { fill: 'signal' });
        p.text('joint angle over 2 seconds', -5.2, 3.95, { size: 0.42, align: 'left' });
        p.line([[-4.5, -4.1], [4.5, -4.1]], 'white', { width: 0.2 });
      },
    },
    {
      say: 'You pick a controller for the job. One moves an arm along a path, one sets the speed of two wheels, and one reports the joint angles.',
      alt: 'Three controllers in turn: joint_trajectory_controller moves an arm, diff_drive_controller turns two wheels, joint_state_broadcaster sends out joint angles.',
      seconds: 9, still: 1.5,
      code: 'ros2 control list_controllers',
      draw(p, t) {
        p.mat();
        const i = Math.min(2, Math.floor(t / 3)), names = ['joint_trajectory_controller', 'diff_drive_controller', 'joint_state_broadcaster'];
        names.forEach((name, k) => node(p, [0, 4 - k * 1.35], name, { w: 8.4, h: 1.1, on: k === i ? 1 : 0 }));
        if (i === 0) robotArm(p, [-1.2, -2.7], t, 'sky', 1.5);
        else if (i === 1) {
          for (const [x, v, name] of [[-2.2, 1, '0.4 m/s'], [2.2, 2, '0.8 m/s']] as const) {
            wheel(p, x, -2.5, 1.2, -t * v * 1.5);
            p.label(name, x, -3.7, 'velocity', 'down');
          }
        } else {
          robotArm(p, [-3, -2.9], t, 'sky', 1.4);
          p.arrow(0.1, -2, 1.3, 0, 'signal', { width: 0.2 });
          p.box(3.6, -2, 3.8, 1.9, { fill: 'white', round: 0.2 });
          p.text('/joint_states', 3.6, -1.5, { size: 0.44, color: ROS });
          p.text(`${num(0.5 + 0.5 * swing(t, 3), 2)} rad`, 3.6, -2.35, { size: 0.5 });
        }
      },
    },
  ],
});
