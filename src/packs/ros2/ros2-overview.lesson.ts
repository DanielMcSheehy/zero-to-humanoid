import { battery, bolt, chip, clamp, defineExtra, ease, motor, rover, swing, TAU, tick, wire } from '@lesson';
import type { P, Pen } from '@lesson';
import { flow, growing, node, ROS } from './graph.ts';

const PROGRAMS: readonly (readonly [string, P])[] = [['camera', [-4.2, 0.9]], ['laser', [-3.6, 3.4]], ['map', [0, 4.2]], ['route', [3.6, 3.4]], ['wheels', [4.2, 0.9]]];
/** Who needs data from whom. */
const NEEDS = [[0, 2], [1, 2], [2, 3], [3, 4], [0, 4], [1, 4], [1, 3]];

/** Place of program `i` of `n` on the left ring and above the bar on the right. */
const ring = (i: number, n: number): P => [-3 + 2.2 * Math.cos(TAU * (i / n + 0.25)), 1.3 + 2.2 * Math.sin(TAU * (i / n + 0.25))];
const lined = (i: number, n: number): P => [3 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * 4.6), i % 2 ? -0.2 : 2.8];

function layer(p: Pen, y: number, name: string, fill: string, k: number, w = 8.4): void {
  if (k > 0.01) p.fade(k, () => {
    p.box(0, y + 1.2 * (1 - k), w, 1.35, { fill, round: 0.25 });
    p.text(name, 0, y + 1.2 * (1 - k), { size: 0.55, color: fill === 'graphite' || fill === ROS ? 'white' : 'ink' });
  });
}

export default defineExtra({
  symbols: {
    n: { name: 'programs' },
    L: { name: 'links', color: 'signal' },
  },

  steps: [
    {
      say: 'A delivery robot runs many programs at once. Most need data from another one: without a route, the wheels program cannot know where to go.',
      alt: 'A rover with five programs above it: camera, laser, map, route and wheels. Lines appear between them, one after the other, until they cross in all directions.',
      seconds: 8, still: 7,
      draw(p, t) {
        p.floor(-4.2);
        rover(p, 0, -4.2, { size: 3.4, mood: t > 5 ? 'worried' : 'calm', wheels: 0 });
        NEEDS.forEach(([a, b], i) => growing(p, PROGRAMS[a][1], PROGRAMS[b][1], ease(t, 0.8 + i * 0.7, 1.4 + i * 0.7), 'signal', i % 2 === 1));
        for (const [name, at] of PROGRAMS) node(p, at, name, { w: 2.6 });
      },
    },
    {
      say: 'With a separate {L:link} for every pair, there is soon too much to write and repair. ROS 2 gives each program one shared way to exchange data.',
      alt: 'Left: programs in a ring with a line between every two. Right: the same programs, each with one line to a bar called ROS 2. More programs make the ring a tangle, the bar stays tidy.',
      drag: { n: { label: 'Programs', min: 2, max: 9, value: 4, step: 1, at: ({ n }) => [-3.5 + n - 2, -3.9] } },
      numbers: ({ n }) => ({ n, L: (n * (n - 1)) / 2 }),
      formula: 'L = n * (n - 1) / 2',
      twice: 'Twice the {n:programs}: more than four times the {L:links}.',
      draw(p, t, { n, L }) {
        p.mat();
        p.line([[-3.5, -3.9], [3.5, -3.9]], 'white', { width: 0.2 });
        for (let i = 0; i < n; i++) for (let k = 0; k < i; k++) p.line([ring(i, n), ring(k, n)], 'signal', { width: 0.07 });
        for (let i = 0; i < n; i++) p.disc(...ring(i, n), 0.42, { fill: 'shell' });
        p.box(3, 1.3, 5.3, 0.9, { fill: ROS, round: 0.3 });
        p.text('ROS 2', 3, 1.3, { size: 0.5, color: 'white' });
        for (let i = 0; i < n; i++) {
          const at = lined(i, n), foot: P = [at[0], 1.3 + Math.sign(at[1] - 1.3) * 0.45];
          wire(p, i % 2 ? [foot, at] : [at, foot], { color: 'signal', width: 0.09, flow: t * 0.5 + i * 0.3, beads: 1, bead: 'signal' });
          p.disc(...at, 0.42, { fill: 'shell' });
        }
        p.label(L === 1 ? '1 link' : `${L} links`, -3, -1.5, 'signal', 'down');
        p.label(`${n} programs, 1 way`, 3, -1.5, 'signal', 'down');
      },
    },
    {
      say: 'Despite its name, ROS 2 is not an operating system like Windows. It is a set of libraries and tools that your programs use on top of one.',
      alt: 'Layers settle on each other: the robot\'s computer, an operating system such as Ubuntu or Windows, ROS 2, and on top three programs of the robot.',
      seconds: 7, still: 6,
      draw(p, t) {
        p.floor(-3.6);
        layer(p, -2.9, 'computer in the robot', 'graphite', ease(t, 0, 0.7));
        layer(p, -1.3, 'Ubuntu or Windows', 'sky', ease(t, 0.9, 1.6));
        layer(p, 0.3, 'ROS 2', ROS as string, ease(t, 1.8, 2.5));
        const on = ease(t, 2.8, 3.4);
        if (on > 0.01) p.fade(on, () => ['laser', 'map', 'wheels'].forEach((name, i) => {
          const x = (i - 1) * 2.85;
          node(p, [x, 2.3 + 1.2 * (1 - on)], name, { w: 2.6, h: 1.2 });
          if (t > 3.6) flow(p, [[x, 1.7], [x, 1]], t * 0.8 + i * 0.3, 'signal', 1);
        }));
        p.label('operating system', 4.2, -1.3, 'signal', 'up');
      },
    },
    {
      say: 'In ROS 2, a laser scan or a speed always has the same format. So you can add a laser driver or a route planner that other people wrote.',
      alt: 'A program called your code stands in the middle. A laser driver, the route planner Nav2 and the 3D view RViz slide in from the sides and connect to it.',
      seconds: 7, still: 6,
      draw(p, t) {
        p.mat();
        const PARTS: readonly (readonly [string, P, P])[] = [['laser driver', [-3.4, 2.6], [-1, 0.4]], ['Nav2: routes', [3.4, 2.6], [1, 0.4]], ['RViz: 3D view', [0, -3], [0, -0.8]]];
        PARTS.forEach(([name, at, to], i) => {
          const k = ease(t, 0.6 + i * 1.3, 1.6 + i * 1.3), from: P = [at[0] * (1 + 0.12 * (1 - k)), at[1] * (1 + 0.12 * (1 - k))];
          if (k > 0.98) flow(p, i === 0 ? [at, to] : [to, at], t * 0.45, 'signal', 2);
          if (k > 0.01) p.fade(k, () => node(p, from, name, { w: 3.8, h: 1.2, fill: 'sky' }));
          tick(p, at[0] + 1.75, at[1] + 0.75, t - 1.7 - i * 1.3, 0.36);
        });
        node(p, [0, -0.2], 'your code', { w: 3.2, h: 1.3 });
      },
    },
    {
      say: 'Use ROS 2 when several programs, sensors or computers must work together. For one motor and a button, a small chip without it is enough.',
      alt: 'Left: a button, a chip and one motor, joined by two wires. Right: a rover whose laser, map, route and wheels programs exchange messages through ROS 2.',
      still: 3,
      draw(p, t) {
        p.mat();
        const on = clamp(swing(t, 3) * 3 - 1), turn = -t * 2;
        p.line([[-0.6, 4], [-0.6, -4]], 'white', { width: 0.08, dash: true });
        wire(p, [[-3.4, 2.9], [-3.4, -2.6]], { color: 'graphite', width: 0.12, flow: t * 0.3, beads: 3 });
        p.box(-3.4, 3, 1.5, 1.5, { fill: 'graphite', round: 0.25 });
        bolt(p, -3.4, 3, 0.34 - 0.05 * on, 0, 'danger');
        chip(p, -3.4, 0.2, 'chip', { w: 2.2 });
        motor(p, -3.4, -2.8, 0.75, turn);
        p.box(2.7, 1.2, 5.6, 0.7, { fill: ROS, round: 0.3 });
        p.text('ROS 2', 2.7, 1.2, { size: 0.42, color: 'white' });
        ([['laser', [1.35, 2.9]], ['map', [4.1, 2.9]], ['route', [1.35, -0.5]], ['wheels', [4.1, -0.5]]] as [string, P][]).forEach(([name, at], i) => {
          const foot: P = [at[0], at[1] > 1 ? 1.6 : 0.8];
          flow(p, i % 2 ? [foot, at] : [at, foot], t * 0.6 + i * 0.2, 'signal', 1);
          node(p, at, name, { w: 2.5 });
        });
        rover(p, 2.7, -4, { size: 2.6, mood: 'happy', wheels: turn });
        battery(p, -5.1, -2.8, { size: 1.1 });
      },
    },
  ],
});
