import { clamp, cross, defineLesson, DEG, during, ease, mix, num, TAU, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { limit, wrap } from './l7b-follow-base.ts';
import { Line } from './l7b-follow-path.ts';
import { arcFrom, polar, roverAbove, wedge } from './learn-l7b-follow.ts';

// The first bend of the game, in metres, and how its rover drives.
const LINE = new Line([{ x: -0.03, y: -0.34 }, { x: 0.35, y: -0.34 }, ...Array.from({ length: 7 }, (_, i) => { const [x, y] = polar(0.17, (i / 6 - 0.5) * Math.PI); return { x: 0.73 + x, y: y - 0.17 }; }), { x: 0.1, y: 0 }]);
const SHELF = { x: 0.33, y: -0.17, hx: 0.35, hy: 0.035 }, HALF_WIDTH = 0.045;
const PACE = 1.5, FAST = 0.8, DT = 0.02;

interface Pose { x: number; y: number; yaw: number; dot: [number, number] }
/** Drives like the game with a dot that stays `ahead` metres before the rover, until it hits the shelf or time is up. */
function drive(ahead: number, seconds: number): { poses: Pose[]; hit: boolean } {
  const poses: Pose[] = [], { points, end } = LINE;
  let { x, y } = points[0], near = 0, yaw = 0, speed = 0, spin = 0;
  for (let k = 0; k < seconds / DT; k++) {
    for (let i = near; i <= Math.min(end, near + 20); i++) if (Math.hypot(points[i].x - x, points[i].y - y) < Math.hypot(points[near].x - x, points[near].y - y)) near = i;
    const dot = points[Math.min(end, near + Math.round(ahead / 0.02))], far = Math.hypot(dot.x - x, dot.y - y), off = wrap(Math.atan2(dot.y - y, dot.x - x) - yaw);
    const wanted = Math.min(FAST, PACE * far);
    speed += limit(wanted - speed, 1.5 * DT);
    spin += limit(limit((wanted * 2 * Math.sin(off)) / Math.max(far, 0.02), 6) - spin, 40 * DT);
    yaw += spin * DT;
    x += speed * Math.cos(yaw) * DT;
    y += speed * Math.sin(yaw) * DT;
    poses.push({ x, y, yaw, dot: [dot.x, dot.y] });
    if (Math.abs(x - SHELF.x) < SHELF.hx + HALF_WIDTH && Math.abs(y - SHELF.y) < SHELF.hy + HALF_WIDTH) return { poses, hit: true };
  }
  return { poses, hit: false };
}
const HASTY = drive(0.5, 9), SHY = drive(0.1, 9);

const dotAt = (p: Pen, x: number, y: number) => p.disc(x, y, 0.3, { fill: 'player', thick: 0.05 });
const pin = (p: Pen, x: number, y: number) => {
  p.disc(x, y, 0.3, { fill: 'graphite', thick: 0.06 });
  p.disc(x, y, 0.12, { fill: 'steel', thick: 0 });
};

// Second step: the circle that fits has a radius of 17 cm.
const M = 20, HERE: P = [-1.4, -3], FITS = 0.17, SPOT = polar(FITS * 2 * Math.sin(40 * DEG) * M, 40 * DEG);
const TARGET: P = [HERE[0] + SPOT[0], HERE[1] + SPOT[1]];

export default defineLesson({
  symbols: {
    R: { name: 'radius', color: 'velocity', unit: 'm', digits: 2, text: (v) => (v > 9.9 ? 'huge' : `${num(v, 2)} m`) },
    L: { name: 'distance to dot', color: 'player', unit: 'm', digits: 2 },
    a: { name: 'angle to dot', color: 'signal', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'A rover needs wheel speeds that follow its plan. When one wheel is faster, it drives a {R:circle}. The middle lies in line with both wheels.',
      alt: 'From above, a rover drives a small circle to the left and then a bigger one to the right, like an eight. A bar from its axle always points at the middle of the circle. The outer wheel has the longer blue arrow.',
      seconds: 10,
      still: 2,
      draw(p, t) {
        // An eight: one circle to the left, one to the right, at a steady speed.
        const small = 1.95, big = 2.55, x0 = -0.75, way = (t / 10) * TAU * (small + big), left = way < TAU * small;
        const r = left ? small : big, side = left ? 1 : -1, a = left ? way / small : (way - TAU * small) / big, c: P = [x0 - side * r, 0];
        const [dx, dy] = polar(r, left ? a : Math.PI - a), at: P = [c[0] + dx, dy], yaw = Math.PI / 2 + side * a;
        p.mat();
        for (const [middle, radius] of [[x0 - small, small], [x0 + big, big]]) for (const w of [-0.62, 0.62]) p.arc(middle, 0, radius + w, 0, TAU, 'graphite', { width: 0.06, alpha: 0.35 });
        p.line([at, c], 'velocity', { width: 0.12, dash: true });
        pin(p, ...c);
        roverAbove(p, ...at, yaw, 1.55, { mood: 'happy' });
        // As fast as each wheel: the outer one has the longer way.
        for (const w of [-1, 1]) {
          const long = (1.5 * (r - side * w * 0.62)) / r, [ox, oy] = polar(0.62 * w, yaw + Math.PI / 2), [vx, vy] = polar(long, yaw);
          p.arrow(at[0] + ox, at[1] + oy, vx, vy, 'velocity', { width: 0.24 });
        }
        p.label(left ? 'right wheel faster' : 'left wheel faster', 0, -4.3, 'velocity', 'down');
      },
    },
    {
      say: 'The rover wants to get to the yellow {L:dot}. Slide the middle of the circle along the line of the wheels until the circle leads there.',
      alt: 'A rover and a yellow dot. The player slides the middle of a circle along the line through the wheels. Only one circle goes through the dot.',
      seconds: 5,
      still: 3.4,
      drag: { R: { label: 'Middle of the circle', min: 0.06, max: 0.34, value: 0.09, step: 0.005, at: ({ R }) => [HERE[0], HERE[1] + R * M] } },
      draw(p, t, { R }) {
        const r = R * M, c: P = [HERE[0], HERE[1] + r], miss = Math.hypot(TARGET[0] - c[0], TARGET[1] - c[1]) - r, hit = Math.abs(miss) < 0.07;
        // Up to the place on the circle that is nearest to the dot.
        const last = Math.atan2(TARGET[1] - c[1], TARGET[0] - c[0]) + Math.PI / 2, a = ease(t, 0.6, 3.2) * last, [x, y] = polar(r, a - Math.PI / 2);
        p.mat();
        p.line([[HERE[0], -4.6], [HERE[0], 4.7]], 'white', { width: 0.07, dash: true });
        p.bleed(() => p.arc(...c, r, 0, TAU, 'velocity', { width: 0.07, alpha: 0.5 }));
        p.arc(...c, r, -Math.PI / 2, last - Math.PI / 2, 'velocity', { width: 0.2 });
        dotAt(p, ...TARGET);
        roverAbove(p, c[0] + x, c[1] + y, a, 1.5, { mood: hit ? 'happy' : a > last - 0.02 ? 'worried' : 'calm' });
        if (hit) tick(p, TARGET[0] + 1, TARGET[1] + 0.6, t - 3.1, 0.42);
        p.label(hit ? 'through the dot' : miss > 0 ? 'too tight' : 'too wide', TARGET[0] + 0.5, TARGET[1] - 0.2, hit ? 'goal' : 'danger', 'right');
      },
    },
    {
      say: 'The rover measures how {L:far} the dot is and how far to the {a:side}. That gives the {R:circle}. Then it looks again, many times a second.',
      alt: 'A triangle: the dot, the rover and the middle of the circle. When the dot moves to the side, the circle gets smaller. When it moves away, the circle grows.',
      seconds: 9,
      still: 1,
      formula: 'R = L / (2 * sin(a))',
      twice: 'Dot twice as {L:far}, at the same angle: a circle twice as {R:big}. Dot straight ahead: no turn at all.',
      numbers(_, t) {
        const a = track(t, [[0.8, 28], [3, 62], [4.4, 62], [6, 40], [7.4, 40], [8.8, 28]]) * DEG, L = track(t, [[4.6, 0.26], [6, 0.15], [7.4, 0.15], [8.8, 0.26]]);
        return { a, L, R: L / (2 * Math.sin(a)) };
      },
      draw(p, _, { a, L, R }) {
        const at: P = [-1.5, -3.1], m = 16, r = R * m, c: P = [at[0], at[1] + r], [dx, dy] = polar(L * m, a), dot: P = [at[0] + dx, at[1] + dy];
        p.mat();
        p.bleed(() => p.arc(...c, r, 0, TAU, 'velocity', { width: 0.07, alpha: 0.5 }));
        p.arc(...c, r, -Math.PI / 2, 2 * a - Math.PI / 2, 'velocity', { width: 0.2 });
        p.area([at, c, dot], 'velocity', 0.16);
        p.line([at, c, dot], 'velocity', { width: 0.1 });
        p.line([at, [at[0] + 3.4, at[1]]], 'white', { width: 0.08, dash: true });
        wedge(p, ...at, 2, 0, a, 'signal');
        p.line([at, dot], 'player', { width: 0.13 });
        roverAbove(p, ...at, 0, 1.4);
        pin(p, ...c);
        dotAt(p, ...dot);
        p.label(`${num(R, 2)} m`, at[0], (at[1] + c[1]) / 2 + 0.2, 'velocity', 'left');
        p.label(`${num(L, 2)} m`, dot[0] + 0.2, dot[1], 'player', 'right');
        p.label(`${num(a / DEG)}°`, at[0] + 2, at[1] + 0.1, 'signal', 'down');
      },
    },
    {
      say: 'With the dot far ahead, the rover hurries, but its arc cuts the corner of the shelf. With the dot near, it stays on the line, but it creeps.',
      alt: 'A rover follows a line around the end of a shelf. With the dot far ahead it is quick and crashes into the shelf. With the dot very near it stays on the line, but it is slow.',
      seconds: 10,
      still: 2.3,
      draw(p, t) {
        const m = 11.2, at = (x: number, y: number): [number, number] => [(x - 0.45) * m, (y + 0.17) * m + 0.2];
        const { poses, hit } = t < 3.6 ? HASTY : SHY, i = Math.min(poses.length - 1, Math.floor(clamp(t < 3.6 ? t - 0.3 : t - 3.7, 0, 9) / DT));
        const { x, y, yaw, dot } = poses[i], here = at(x, y), over = hit && i === poses.length - 1, spot = at(...dot);
        const trail = (all: Pose[], alpha = 1) => p.line(all.filter((_, k) => k % 5 === 0).map((q) => at(q.x, q.y)), 'velocity', { width: 0.16, alpha });
        p.mat();
        p.line(LINE.points.map((q) => at(q.x, q.y)), 'signal', { width: 0.12 });
        p.box(...at(SHELF.x, SHELF.y), 2 * SHELF.hx * m, 2 * SHELF.hy * m, { fill: 'sky', round: 0.12, thick: 0.22 });
        if (!hit) trail(HASTY.poses, 0.3);
        trail(poses.slice(0, i + 1));
        const away = Math.hypot(spot[0] - here[0], spot[1] - here[1]), off = wrap(Math.atan2(spot[1] - here[1], spot[0] - here[0]) - yaw);
        if (!over) {
          p.line(arcFrom(...here, yaw, (2 * Math.sin(off)) / away, away * (off / Math.sin(off) || 1)), 'player', { width: 0.14 });
          p.disc(...spot, 0.26, { fill: 'player', thick: 0.04 });
        }
        roverAbove(p, ...here, yaw, 1.4, { mood: over ? 'dizzy' : 'calm' });
        if (over) cross(p, here[0] - 0.2, here[1] + 1.2, t - 0.3 - i * DT, 0.5);
        if (hit) p.label(over ? 'cuts the corner' : 'dot far: quick', here[0], here[1] - 0.9, over ? 'danger' : 'player', 'down');
        else p.label('dot near: slow', here[0], here[1] - 0.9, 'player', 'down');
      },
    },
    {
      say: 'Hospital robots chase such a dot along their {velocity:plan}. In the game you are the dot, and the yellow arc shows where the robot drives next.',
      alt: 'In a corridor a robot carries a parcel along a planned line. A bed rolls into the way, the line bends around it, and the yellow dot leads the robot past.',
      seconds: 9,
      still: 4.6,
      draw(p, t) {
        // A bed rolls in, and the plan bends around it.
        const bend = 1.9 * ease(t, 1.2, 2.2), way = (x: number) => -1 + bend * Math.exp(-(((x - 1.1) / 1.7) ** 2)), x = mix(-4.4, 3.6, ease(t, -1.5, 9.8)), y = way(x);
        const yaw = Math.atan2(way(x + 0.05) - y, 0.05), ahead = Math.min(5.5, x + 1.9), dot: P = [ahead, way(ahead)], off = wrap(Math.atan2(dot[1] - y, dot[0] - x) - yaw), away = Math.hypot(dot[0] - x, dot[1] - y);
        p.mat();
        p.bleed(() => { for (const [wx, wy, w] of [[0, 3.7, 14], [-3.9, -4, 7.6], [6, -4, 7.4]]) p.box(wx, wy, w, 0.5, { fill: 'shell', round: 0.1, thick: 0.2 }); }); // with a door for the bed
        for (const dx of [-3.6, 3.4]) p.box(dx, 3.7, 1.7, 0.3, { fill: 'wood', round: 0.05, thick: 0 });
        const bed = mix(-6.2, -2.2, ease(t, 0.6, 2));
        p.bleed(() => {
          p.box(1.1, bed, 1.5, 2.7, { fill: 'steel', round: 0.2, thick: 0.2 });
          p.box(1.1, bed - 0.1, 1.2, 2.3, { fill: 'white', round: 0.15 });
          p.box(1.1, bed + 0.65, 0.9, 0.55, { fill: 'sky', round: 0.15 });
        });
        p.line(Array.from({ length: 60 }, (_, i): P => { const px = mix(x, 5.6, i / 59); return [px, way(px)]; }), 'velocity', { width: 0.13 });
        p.line(arcFrom(x, y, yaw, (2 * Math.sin(off)) / away, away * (off / Math.sin(off) || 1)), 'player', { width: 0.2 });
        dotAt(p, ...dot);
        roverAbove(p, x, y, yaw, 1.9, { mood: 'happy' });
        p.at(x, y, { turn: yaw }, () => p.box(-0.4, 0, 0.8, 0.8, { fill: 'card', round: 0.08 }));
        p.fade(during(t, 1.4, 4.4), () => p.label('new plan', 1.1, 1.1, 'velocity', 'up'));
      },
    },
  ],
  live: {
    formula: 'R = L / (2 * sin(a))',
    every: 0.3,
    say: ({ speed, a }) => (a > 1.4 ? 'The dot is beside it: turn on the spot.' : `Dot ${speed > 0.45 ? 'far: quick, wide' : speed > 0.2 ? 'at hand: medium' : 'near: slow, exact'}. Speed {velocity:${num(speed, 2)} m/s}.`),
  },
  won: ({ straight, bend, worst }) => `Along the shelves your dot ran {L:${num(100 * straight)} cm} ahead: quick. In the bends only {L:${num(100 * bend)} cm}: small arcs, never more than ${num(100 * worst)} cm off the line.`,
});
