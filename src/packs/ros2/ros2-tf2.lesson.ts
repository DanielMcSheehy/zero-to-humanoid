import { clamp, DEG, defineExtra, ease, head, mix, num, rings, rover, swing, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { frame, fromAbove, node } from './graph.ts';

const METRE = 2.1; // units of the picture, seen from above
const ORIGIN: P = [-4.8, -3.6], ROBOT: P = [-1.6, -0.9], CUP: P = [1.7, 1.5];
const cup = (p: Pen, [x, y]: P) => { p.disc(x, y, 0.36, { fill: 'rose' }); p.disc(x, y, 0.2, { fill: 'white', thick: 0 }); };
/** Metres from the zero point of a frame, along its own arrows. */
const seenFrom = (at: P, turn: number, [x, y]: P): P => {
  const dx = (x - at[0]) / METRE, dy = (y - at[1]) / METRE;
  return [dx * Math.cos(turn) + dy * Math.sin(turn), dy * Math.cos(turn) - dx * Math.sin(turn)];
};
const said = (name: string, [x, y]: P) => `${name}: ${num(x, 1)}, ${num(y, 1)}`;

const WALL: P[] = [[-4.6, 3], [4.6, 3], [4.6, -0.8]];
/** Laser dots on the wall, turned by `off` around the rover at its place. */
const dots = (p: Pen, off: number, [ox, oy]: P) => {
  for (let i = 0; i <= 14; i++) {
    const s = i / 14, x = s < 0.7 ? mix(-4.2, 4.4, s / 0.7) : 4.6, y = s < 0.7 ? 3 : mix(2.6, -0.6, (s - 0.7) / 0.3), dx = x - ox, dy = y - oy;
    p.disc(ox + dx * Math.cos(off) - dy * Math.sin(off), oy + dx * Math.sin(off) + dy * Math.cos(off), 0.14, { fill: 'danger', thick: 0 });
  }
};

export default defineExtra({
  symbols: {},

  steps: [
    {
      say: 'This rover stops when its laser reads 10 cm. But the laser sits 30 cm behind the bumper, so the bumper hits the wall first.',
      alt: 'A rover with a laser on its back drives towards a wall. When the laser reads 30 cm, the bumper already touches the wall.',
      seconds: 6, still: 4.4,
      draw(p, t) {
        const M = 6, hit = 3.6, wall = 4.8, x = track(t, [[0, -3.2], [hit, 2.03], [hit + 0.4, 1.95]]), front = x + 1.95 * 1.45, laser = front - 0.3 * M;
        p.floor(-3);
        p.box(wall + 0.4, -0.5, 0.8, 5, { fill: 'stone', round: 0.05 });
        p.bar([laser, 0.2], [laser, -1.6], 0.16, { fill: 'graphite' });
        rover(p, x + 0.95, -3, { size: 2.9, mood: t > hit ? 'dizzy' : 'calm' });
        p.box(laser, 0.45, 0.55, 0.5, { fill: 'graphite', round: 0.12 });
        p.line([[laser, 0.5], [wall, 0.5]], 'danger', { width: 0.07 });
        p.measure([laser, 1.2], [wall, 1.2], `laser: ${num((wall - laser) / M * 100)} cm`, 'signal');
        if (t > hit) { p.label('contact', wall - 0.2, -2, 'danger', 'left'); rings(p, wall, -2, t - hit, { r: 1, color: 'danger', from: 90 * DEG, to: 270 * DEG }); }
      },
    },
    {
      say: 'So each part of a robot has its own {signal:frame}: a zero point with axes. The same cup has different numbers in each frame.',
      alt: 'Seen from above: a map with its zero point in the corner, a rover with one of its own, and a cup. First the distances from the map\'s zero point appear, then those from the rover\'s.',
      seconds: 8, still: 6,
      draw(p, t) {
        p.mat();
        const own = t > 4, s = t % 4, k = ease(s, 0.4, 1.6), k2 = ease(s, 1.4, 2.6), turn = 0, from = own ? ROBOT : ORIGIN;
        fromAbove(p, ...ROBOT, turn, 1.05);
        frame(p, ORIGIN, 0, 'map');
        frame(p, ROBOT, turn, '', { color: 'electric' });
        p.label('laser', ROBOT[0], ROBOT[1] - 0.7, 'electric', 'down');
        const color = own ? 'electric' : 'signal';
        if (k > 0.02) p.line([from, [mix(from[0], CUP[0], k), from[1]]], color, { width: 0.09, dash: true });
        if (k2 > 0.02) p.line([[CUP[0], from[1]], [CUP[0], mix(from[1], CUP[1], k2)]], color, { width: 0.09, dash: true });
        cup(p, CUP);
        if (k2 > 0.95) p.label(said(own ? 'in the laser frame' : 'in the map frame', seenFrom(from, 0, CUP)), CUP[0], CUP[1] + 0.4, color, 'up');
      },
    },
    {
      say: 'Turn the rover. Its laser now sees the cup somewhere else, yet the cup has not moved on the map. tf2 converts between the two frames.',
      alt: 'A rover seen from above turns at the yellow knob, and its two arrows turn with it. The numbers of the cup in the laser frame change, those in the map frame stay.',
      drag: { a: { label: 'Heading of the rover', min: -60 * DEG, max: 120 * DEG, value: -30 * DEG, step: 5 * DEG, unit: '°', times: 1 / DEG, at: ({ a }) => [ROBOT[0] + 2.3 * Math.cos(a), ROBOT[1] + 2.3 * Math.sin(a)] } },
      code: 'ros2 run tf2_ros tf2_echo map laser',
      draw(p, t, { a }) {
        p.mat();
        p.arc(...ROBOT, 2.3, -60 * DEG, 120 * DEG, 'white', { width: 0.12 });
        frame(p, ORIGIN, 0, 'map');
        p.line([ROBOT, CUP], 'electric', { width: 0.07, dash: true });
        fromAbove(p, ...ROBOT, a, 1.05);
        frame(p, ROBOT, a, '', { color: 'electric' });
        cup(p, CUP);
        p.spot(...CUP, 0.6, (t * 0.6) % 1, 'rose');
        p.label(said('laser', seenFrom(ROBOT, a, CUP)), 3.6, -2.4, 'electric', 'down');
        p.label(said('map', seenFrom(ORIGIN, 0, CUP)), 3.6, -3.4, 'signal', 'down');
      },
    },
    {
      say: 'The frames form a tree. tf2 adds up its steps and remembers the last few seconds, so it knows where the laser was during a scan.',
      alt: 'A tree of frames: map, odom, base_link, and below it laser and camera. A dot climbs from laser to map, step by step.',
      seconds: 7, still: 5.4,
      draw(p, t) {
        p.mat();
        const TREE: Record<string, P> = { map: [0, 3.8], odom: [0, 1.6], base_link: [0, -0.6], laser: [-2.7, -3.2], camera: [2.7, -3.2] };
        const LINKS = [['map', 'odom'], ['odom', 'base_link'], ['base_link', 'laser'], ['base_link', 'camera']] as const;
        const NOTES = ['corrected by the map', 'from the wheels', 'fixed by screws'];
        for (const [a, b] of LINKS) p.line([TREE[a], TREE[b]], 'signal', { width: 0.12 });
        const way = ['laser', 'base_link', 'odom', 'map'], s = clamp((t - 0.6) / 4.8) * 3, i = Math.min(2, Math.floor(s)), k = ease(s - i, 0.1, 0.9);
        for (const [name, at] of Object.entries(TREE)) node(p, at, name, { w: 3 });
        const beside = way.map((name): P => [TREE[name][0] - 1.95, TREE[name][1]]), a = beside[i], b = beside[i + 1]; // the way up, left of the names
        p.line(beside, 'electric', { width: 0.07, dash: true });
        p.disc(mix(a[0], b[0], k), mix(a[1], b[1], k), 0.26, { fill: 'electric' });
        if (t > 0.6 && t < 5.4) p.label(NOTES[2 - i], i === 0 ? 0 : 0.3, i === 0 ? -1.6 : (a[1] + b[1]) / 2, 'electric', i === 0 ? 'down' : 'right');
        else if (t >= 5.4) p.label('laser on the map', 1.7, 3.8, 'goal', 'right');
      },
    },
    {
      say: 'When the walls in a scan look turned or doubled on the map, a frame is often wrong. This command draws the whole tree of frames.',
      alt: 'A rover between two walls, seen from above. The red laser dots lie tilted across the walls, then turn until they fall on them.',
      seconds: 7, still: 6,
      code: 'ros2 run tf2_tools view_frames',
      draw(p, t) {
        p.mat();
        const off = 14 * DEG * (1 - ease(t, 3.4, 4.8)), at: P = [0, -1];
        p.line(WALL, 'graphite', { width: 0.28 });
        fromAbove(p, ...at, 20 * DEG, 1.1);
        frame(p, at, 20 * DEG + off, '', { color: 'electric' });
        dots(p, off, at);
        if (off > 0.01) p.label('laser frame turned by 14°', 0, -2.8, 'danger', 'down');
        else p.label('laser frame corrected', 0, -2.8, 'goal', 'down');
        head(p, -4.4, -3.2, 1.1, off > 0.01 ? 'worried' : 'happy', 0.6 * swing(t, 7));
      },
    },
  ],
});
