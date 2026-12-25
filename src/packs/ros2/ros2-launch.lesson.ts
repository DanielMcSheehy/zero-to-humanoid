import { clamp, crate, defineExtra, ease, num, rings, rover, tick, track, TAU } from '@lesson';
import type { P, Pen } from '@lesson';
import { fromAbove, node, terminal } from './graph.ts';

const NAMES = ['lidar', 'camera', 'wheels', 'map', 'route', 'arm'];
/** The night drive on the bag: metres along the aisle at each second. */
const NIGHT = 12;
const nightX = (s: number) => track(s, [[0, -4.4], [7, 0.75], [7.6, 0.6], [12, 0.6]]);

/** An aisle of a warehouse from above, with a crate that somebody left there. */
function aisle(p: Pen, x: number): void {
  p.box(0, 4, 11, 0.7, { fill: 'wood', round: 0.1 });
  p.box(0, 0, 11, 0.7, { fill: 'wood', round: 0.1 });
  crate(p, 2.4, 2, 1.4);
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.15, crateAt = (1.2 - x) / Math.cos(a), far = crateAt * Math.abs(Math.sin(a)) < 0.7 ? Math.min(3.4, crateAt) : 3.4;
    p.line([[x + 0.5, 2], [x + 0.5 + far * Math.cos(a), 2 + far * Math.sin(a)]], 'danger', { width: 0.04, alpha: 0.6 });
  }
  fromAbove(p, x, 2, 0, 0.95);
}

export default defineExtra({
  symbols: {},

  steps: [
    {
      say: 'A warehouse robot can need twenty nodes. If you start each one by hand, sooner or later you forget one, such as the laser.',
      alt: 'Terminal windows open one after the other, each starting one node. The lidar node was forgotten. The rover drives off and bumps into a crate.',
      seconds: 8, still: 6.6,
      draw(p, t) {
        const go = t > 4.4, x = track(t, [[0, -4], [4.4, -4], [6.3, 2.35], [6.6, 2.15]]);
        p.floor(-3.8);
        NAMES.forEach((name, i) => {
          const k = ease(t, 0.3 + i * 0.6, 0.6 + i * 0.6), at: P = [(i % 3 - 1) * 3.8, i < 3 ? 3.5 : 0.9];
          if (i === 0) { if (t > 4.2) p.label('lidar: not started', at[0], at[1], 'danger', 'down'); return; }
          if (k > 0.01) p.fade(k, () => terminal(p, at[0], at[1], 3.5, 2, ['$ ros2 run ...', `  ${name}`], 0.38));
        });
        crate(p, 4.6, -3, 1.6);
        rover(p, x, -3.8, { size: 2.6, mood: t > 6.3 ? 'dizzy' : 'calm' });
        if (go && t > 6.3) rings(p, 3.8, -2.9, (t - 6.3) * 0.9, { r: 0.9, color: 'danger' });
      },
    },
    {
      say: 'A launch file lists the nodes with their settings. One command then starts all of them, in the same way every time.',
      alt: 'A file lists four nodes. A line runs down the list, and with each line one node on the right switches on.',
      seconds: 6, still: 4.6,
      code: 'ros2 launch my_robot robot_launch.py',
      draw(p, t) {
        p.mat();
        const names = ['lidar', 'camera', 'wheels', 'map'], at = clamp((t - 0.8) / 2.8) * 4;
        p.box(-2, 0.2, 7.2, 6.4, { fill: 'white', round: 0.2 });
        p.text('robot_launch.py', -5.3, 2.8, { size: 0.44, align: 'left', color: '#a65f6c' });
        names.forEach((name, i) => {
          const y = 1.7 - i * 1.25;
          if (at > i && at <= i + 1 && t < 3.6) p.box(-2, y, 6.8, 0.95, { fill: 'mint', round: 0.15, thick: 0 });
          p.text('Node(package=\'my_robot\',', -5.2, y + 0.2, { size: 0.35, align: 'left' });
          p.text(`     executable='${name}'),`, -4.7, y - 0.24, { size: 0.35, align: 'left' });
          node(p, [3.8, 2.95 - i * 1.8], `/${name}`, { w: 3, h: 1.2, on: at > i + 0.5 ? 1 : 0 });
        });
        tick(p, 3.8, -4.05, t - 4, 0.45);
      },
    },
    {
      say: 'A parameter is a setting of one node. You can change the top speed while the robot drives, without touching the code.',
      alt: 'A rover drives around a loop. The yellow knob sets the parameter for its top speed, and the rover goes faster or slower.',
      seconds: 6,
      drag: { v: { label: 'max_vel_x', min: 0.2, max: 1, value: 0.2, step: 0.2, unit: 'm/s', digits: 1, at: ({ v }) => [-3.5 + ((v - 0.2) / 0.8) * 7, -4] } },
      code: ({ v }) => `ros2 param set /navigator \\\n  max_vel_x ${num(v, 1)}`,
      draw(p, t, { v }) {
        p.mat();
        p.line([[-3.5, -4], [3.5, -4]], 'white', { width: 0.2 });
        // A lap is 5 m; whole numbers of laps in 6 s would be too fast to follow, so the way starts again with the loop.
        const a = (v * t * TAU) / 5 - Math.PI / 2, rx = 3.9, ry = 2.2, x = rx * Math.cos(a), y = 1 + ry * Math.sin(a);
        p.line(Array.from({ length: 49 }, (_, i): P => [rx * Math.cos((i / 48) * TAU), 1 + ry * Math.sin((i / 48) * TAU)]), 'white', { width: 0.12, dash: true });
        const turn = Math.atan2(ry * Math.cos(a), -rx * Math.sin(a));
        fromAbove(p, x, y, turn, 0.95);
        p.arrow(x + 0.8 * Math.cos(turn), y + 0.8 * Math.sin(turn), 2.2 * v * Math.cos(turn), 2.2 * v * Math.sin(turn), 'velocity');
        node(p, [0, 1], '/navigator', { w: 3.4, h: 1.2 });
        p.label(`max_vel_x: ${num(v, 1)}`, 0, 0.4, 'velocity', 'down');
      },
    },
    {
      say: 'At night a robot stopped, and nobody saw why. If it recorded its topics in a bag, you can play them back and find the crate in its way.',
      alt: 'A recording of a drive through a warehouse aisle. Drag the time: the rover drives, its laser meets a crate, and it stops. A graph below shows the distance ahead getting shorter and shorter.',
      seconds: 4,
      drag: { s: { label: 'Time in the recording', min: 0, max: NIGHT, value: 1, step: 0.5, unit: 's', digits: 1, at: ({ s }) => [-4.6 + (s / NIGHT) * 9.2, -4.1] } },
      code: 'ros2 bag record -o night \\\n  --topics /scan /odom\nros2 bag play night',
      draw(p, t, { s }) {
        p.mat();
        aisle(p, nightX(s));
        p.box(0, -2.7, 11, 3.6, { fill: 'white', round: 0.25 });
        p.text('/scan: distance ahead', -5.1, -1.3, { size: 0.4, align: 'left' });
        const at = (k: number): P => [-4.6 + (k / NIGHT) * 9.2, -3.7 + (1.7 - nightX(k) - 0.5) * 0.3];
        p.line(Array.from({ length: 49 }, (_, i) => at((i / 48) * NIGHT)), '#c5cede', { width: 0.07 });
        if (s > 0) p.line(Array.from({ length: 41 }, (_, i) => at((i / 40) * s)), 'signal', { width: 0.12 });
        p.line([[-4.6, -4.1], [4.6, -4.1]], '#c5cede', { width: 0.14 });
        p.spot(...at(s), 0.35, (t * 0.75) % 1, 'danger');
      },
    },
  ],
});
