import { axes, clamp, cross, DEG, defineLesson, during, ease, mix, noise, num, onAxes, swing, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { Icp, Points } from './l7b-localize-icp.ts';
import { compose, seenFrom, turned } from './l7b-localize-rover.ts';
import type { Pose } from './l7b-localize-rover.ts';
import { scan, sides, topRover } from './learn-l7b-localize.ts';
import type { Wall } from './learn-l7b-localize.ts';

// A room in metres, scanned and matched by the code of the game.
const CORNERS: P[] = [[-0.75, -0.5], [0.75, -0.5], [0.75, 0], [0.2, 0], [0.2, 0.5], [-0.75, 0.5]];
const WALLS: Wall[] = [...CORNERS.map((a, i) => [a, CORNERS[(i + 1) % CORNERS.length]] as const), ...sides(-0.45, -0.22, 0.1, 0.1)];
const RAYS = 90, REACH = 0.5, GOOD = 0.025;
const HOME: Pose = { x: -0.12, y: 0.06, yaw: 0 }, MOVED: Pose = { x: 0.03, y: -0.08, yaw: 0.22 };
const take = ({ x, y, yaw }: Pose) => new Points(RAYS).take(scan(WALLS, x, y, yaw, RAYS));
const OLD = take(HOME), NOW = take(MOVED);
const onMap = ({ x, y, yaw }: Pose, q: Points, i: number): P => [x + Math.cos(yaw) * q.x[i] - Math.sin(yaw) * q.y[i], y + Math.sin(yaw) * q.x[i] + Math.cos(yaw) * q.y[i]];

interface Round { pose: Pose; gap: number; pair: Int32Array }
/** Every round of matching from a first guess until nothing moves. */
function rounds(guess: Pose, most = 60): Round[] {
  const icp = new Icp(RAYS), local = seenFrom(HOME, guess, { x: 0, y: 0, yaw: 0 }), all: Round[] = [];
  for (let i = 0; i < most; i++) {
    icp.match(OLD, NOW, local, REACH);
    all.push({ pose: compose(HOME, local, { x: 0, y: 0, yaw: 0 }), gap: icp.error, pair: icp.pair.slice() });
    if (icp.move(OLD, NOW, local) < 0.002) break;
  }
  return all;
}
const between = (a: Pose, b: Pose, k: number): Pose => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), yaw: a.yaw + turned(b.yaw - a.yaw) * k });
const NEAR = rounds(HOME);
// The best fit for every turn: the scan may slide, but not turn. These are the hills and valleys that matching rolls over.
const STEP = 5;
const HILLS = Array.from({ length: 360 / STEP + 1 }, (_, i): P => {
  const icp = new Icp(RAYS), at = seenFrom(HOME, { ...MOVED, yaw: MOVED.yaw + (STEP * i - 180) * DEG }, { x: 0, y: 0, yaw: 0 });
  for (let k = 0; k < 10; k++) {
    icp.match(OLD, NOW, at, REACH);
    let n = 0, dx = 0, dy = 0;
    for (let j = 0; j < NOW.count; j++) {
      const to = icp.pair[j], [x, y] = onMap(at, NOW, j);
      if (to < 0) continue;
      n++;
      dx += OLD.x[to] - x;
      dy += OLD.y[to] - y;
    }
    at.x += dx / Math.max(1, n);
    at.y += dy / Math.max(1, n);
  }
  icp.match(OLD, NOW, at, REACH);
  return [STEP * i - 180, 100 * icp.error];
});
function height(degrees: number): number {
  const u = (degrees + 180) / STEP, i = Math.min(HILLS.length - 2, Math.floor(u));
  return mix(HILLS[i][1], HILLS[i + 1][1], u - i);
}
const rolls = new Map<number, Round[]>();
const rollFrom = (degrees: number): Round[] => {
  const known = rolls.get(degrees) ?? rounds({ ...MOVED, yaw: MOVED.yaw + degrees * DEG });
  rolls.set(degrees, known);
  return known;
};

const GRAPH = { x: 0, y: -2.35, w: 11.4, h: 4.7, from: [-180, 0], to: [180, 25], names: ['', 'mean gap, cm'], marksX: [-90, 0, 90], marksY: [0, 10, 20] } as const;

function room(p: Pen, at: (q: P) => P): void {
  const last = CORNERS.length - 1;
  p.shape(CORNERS.map(at), { fill: '#eef1ea', thick: 0 });
  CORNERS.forEach((a, i) => p.bar(at(a), at(CORNERS[i === last ? 0 : i + 1]), 0.16, { fill: 'sky' }));
  const [ax, ay] = at([-0.55, -0.32]), [bx, by] = at([-0.35, -0.12]);
  p.box((ax + bx) / 2, (ay + by) / 2, bx - ax, by - ay, { fill: 'sky', round: 0.06 });
}
const dots = (p: Pen, at: (q: P) => P, pose: Pose, q: Points, color: 'signal' | 'player', r = 0.1, every = 1) => { for (let i = 0; i < q.count; i += every) p.disc(...at(onMap(pose, q, i)), r, { fill: color, thick: 0 }); };
const wide = ([x, y]: P): P => [x * 6.3 + 0.1, y * 6.3 - 0.1];

// Step 4: ten dots on a straight wall. A gap has the same length in the picture and in the row below it.
const TEN = 10, CM = 0.2; // dots, units for one centimetre
const wallDots = Array.from({ length: TEN }, (_, i): P => [-4.5 + i, 2.2 + 0.05 * noise(i, 3)]);
const newDots = Array.from({ length: TEN }, (_, i): P => [-4.5 + i + 0.1 + 0.1 * noise(i, 5), 2.2 + 0.05 * noise(i, 6)]);
function gaps(lift: number): { from: P; to: P; cm: number }[] {
  return newDots.map(([x, y], i) => {
    const from: P = [x, y + lift * CM * (1 + 0.035 * (i - 4.5))];
    const to = wallDots.reduce((best, q) => (Math.hypot(q[0] - from[0], q[1] - from[1]) < Math.hypot(best[0] - from[0], best[1] - from[1]) ? q : best));
    return { from, to, cm: Math.hypot(to[0] - from[0], to[1] - from[1]) / CM };
  });
}
const lifted = (t: number) => track(t, [[1.2, 5], [2.6, 2.5], [3.8, 2.5], [5.2, 0]]);

const BASE: Pose = { x: -0.5, y: 0.22, yaw: 0 }; // step 5: its home, a longer drive away

export default defineLesson({
  symbols: {
    S: { name: 'all gaps together', color: 'velocity', unit: 'cm', times: 100 },
    n: { name: 'dots' },
    e: { name: 'mean gap', color: 'signal', unit: 'cm', times: 100, digits: 1 },
  },
  steps: [
    {
      say: 'When a crane carries a robot off, its wheels notice nothing and still say 0 cm. But its lidar sees the walls from a new place.',
      alt: 'A robot in a room marks the walls with dark dots. A crane hook lifts it and puts it down elsewhere. Its new yellow dots, drawn as if it had not moved, miss the walls.',
      seconds: 9,
      still: 8.2,
      draw(p, t) {
        const go = ease(t, 2.4, 4.4), up = during(t, 1.8, 5, 0.5), true_ = between(HOME, MOVED, go), here = wide([true_.x, true_.y]), looks = ease(t, 5.6, 6.4), first = ease(t, 0.3, 1.2);
        p.mat();
        room(p, wide);
        p.fade(first, () => dots(p, wide, HOME, OLD, 'signal'));
        for (const [pose, points, k, color] of [[HOME, OLD, during(t, 0.2, 1.4), 'signal'], [MOVED, NOW, during(t, 5.2, 6.4), 'player']] as const) {
          if (k > 0) for (let i = 0; i < points.count; i += 2) p.line([wide([pose.x, pose.y]), wide(onMap(pose, points, i))], color, { width: 0.04, alpha: 0.8 * k });
        }
        if (looks > 0) {
          p.fade(0.35, () => topRover(p, wide([HOME.x, HOME.y]), 0, { size: 1.1 }));
          p.fade(looks, () => dots(p, wide, HOME, NOW, 'player'));
        }
        if (up > 0) p.line([[here[0], 5], [here[0], here[1] + 0.4]], 'graphite', { width: 0.12 });
        topRover(p, here, true_.yaw, { size: 1.15 + 0.3 * up, mood: t < 2 ? 'calm' : t > 6.4 ? 'worried' : 'dizzy' });
        if (t > 2) p.label('wheels: 0 cm', here[0] + 0.7, here[1] - 0.7, 'velocity', 'right');
        if (looks > 0.5) p.label('drawn as if it stood still', -1.6, -4.2, 'player', 'down');
      },
    },
    {
      say: 'Each yellow dot looks for the nearest dark dot, and the whole scan moves so that these {S:gaps} shrink. Then it finds new pairs and moves again.',
      alt: 'Short blue lines join each yellow dot with the nearest dark dot. The yellow scan moves and turns to shorten them, gets new pairs, and after a few rounds lies on the walls.',
      seconds: 11,
      still: 2.1,
      draw(p, t) {
        // The first rounds one by one, the many small last ones quickly.
        const u = t < 0.8 ? 0 : t < 7 ? (t - 0.8) / 1.55 : 4 + (NEAR.length - 5) * ease(t, 7, 9.4), i = Math.min(NEAR.length - 1, Math.floor(u)), slow = t < 7, a = NEAR[i], b = NEAR[Math.min(NEAR.length - 1, i + 1)];
        const k = slow ? ease(u - i, 0.5, 0.95) : u - i, pose = between(a.pose, b.pose, k), show = slow ? clamp((u - i) * 5) : 1;
        p.mat();
        room(p, wide);
        for (let j = 0; j < NOW.count; j++) {
          const from = wide(onMap(pose, NOW, j));
          if (a.pair[j] < 0) continue;
          const to = wide(onMap(HOME, OLD, a.pair[j]));
          p.line([from, [mix(from[0], to[0], show), mix(from[1], to[1], show)]], 'velocity', { width: 0.1 });
        }
        dots(p, wide, HOME, OLD, 'signal');
        dots(p, wide, pose, NOW, 'player');
        topRover(p, wide([pose.x, pose.y]), pose.yaw, { size: 1.15, mood: t > 9.4 ? 'happy' : 'calm' });
        p.label(`round ${i + 1}: gap ${num(100 * mix(a.gap, b.gap, k), 1)} cm`, 3.7, 2, t > 9.4 ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'The matching only rolls downhill, into the nearest valley. Drag the first turn of the scan: from where does it find the deep one?',
      alt: 'Above, a yellow scan lies turned in a room. Below, a line with hills and valleys shows the mean gap for each turn. A ball rolls from the first turn into the nearest valley. Only the one near zero is deep.',
      seconds: 6,
      still: 5.6,
      drag: { a: { label: 'First turn of the scan', min: -180, max: 180, value: 140, step: 5, unit: '°', at: ({ a }) => [onAxes(GRAPH)(a, 0)[0], -4.2] } },
      draw(p, t, { a }) {
        const way = rollFrom(Math.round(a)), u = ease(t, 0.8, 4.2) * (way.length - 1), i = Math.min(way.length - 1, Math.floor(u)), next = way[Math.min(way.length - 1, i + 1)], pose = between(way[i].pose, next.pose, u - i);
        const small = ([x, y]: P): P => [x * 4.4, y * 4.4 + 2.5], end = way[way.length - 1], good = end.gap < GOOD, done = t > 4.3;
        p.mat();
        room(p, small);
        dots(p, small, HOME, OLD, 'signal', 0.08);
        p.bleed(() => dots(p, small, pose, NOW, 'player', 0.08));
        const graph = axes(p, GRAPH);
        graph.under(height, 'signal', 0.12);
        graph.line(HILLS, 'signal');
        // Counted on from the first turn: past 180 the ball stays at that end, and does not jump to the other one.
        const degrees = clamp(a + turned(pose.yaw - MOVED.yaw - a * DEG) / DEG, -180, 180);
        p.disc(...graph.at(degrees, height(degrees) + 1.2), 0.25, { fill: done ? (good ? 'goal' : 'danger') : 'player' });
        if (done) p.label(good ? `it fits: ${num(100 * end.gap, 1)} cm` : `stuck: ${num(100 * end.gap, 1)} cm`, 3.6, 3.7, good ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'To judge the fit, lay all {S:gaps} in one row and share it out over the {n:dots}. It never gets to 0: no beam hits the same spot twice.',
      alt: 'Ten yellow dots hang above ten dark dots of a wall, joined by blue gaps. The gaps lie end to end in one long row below, cut into ten equal pieces. As the dots come down, row and pieces shrink.',
      seconds: 8,
      still: 3.2,
      formula: 'S / n = e',
      twice: 'Twice the {S:gaps}: twice the {e:mean gap}. More dots alone change nothing.',
      numbers(_, t) {
        const S = gaps(lifted(t)).reduce((sum, g) => sum + g.cm / 100, 0);
        return { S, n: TEN, e: S / TEN };
      },
      draw(p, t, { S, e }) {
        const all = gaps(lifted(t)), left = -5.2;
        p.mat();
        p.box(0, 1.55, 11, 0.7, { fill: 'sky', round: 0.1 });
        for (const { from, to } of all) p.line([from, to], 'velocity', { width: 0.14 });
        for (const q of wallDots) p.disc(...q, 0.17, { fill: 'signal', thick: 0.03 });
        for (const { from } of all) p.disc(...from, 0.17, { fill: 'player', thick: 0.03 });
        let x = left;
        all.forEach(({ cm }, i) => {
          p.box(x + (cm * CM) / 2, -0.6, Math.max(0.05, cm * CM - 0.04), 0.7, { fill: 'velocity', round: 0.05 });
          x += cm * CM;
          const w = 100 * e * CM;
          p.box(left + (i + 0.5) * w, -2.3, Math.max(0.05, w - 0.06), 0.7, { fill: i === 0 ? 'signal' : 'white', round: 0.05 });
        });
        p.label(`all gaps: ${num(100 * S)} cm`, left + 50 * S * CM, -0.2, 'velocity', 'up');
        p.label(`10 equal pieces: ${num(100 * e, 1)} cm each`, Math.max(-2.8, left + 50 * S * CM), -2.7, 'signal', 'down');
      },
    },
    {
      say: 'Robot vacuums and cars match scans like this all day long. When you play, look at the gap before you send the robot home.',
      alt: 'Two rooms. On the left the scan is stuck in a wrong valley, and the robot that believes it misses home. On the right the scan fits and the robot gets home.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        p.mat();
        for (const [x, start] of [[-2.95, 150], [2.95, 25]]) {
          const way = rollFrom(start), end = way[way.length - 1], believes = end.pose, at = ([a, b]: P): P => [x + a * 3.55, b * 3.55 + 0.5], good = end.gap < GOOD;
          // It plans from where it believes to stand to its home, and really makes the same way from where it stands.
          const goal = compose(MOVED, seenFrom(believes, BASE, { x: 0, y: 0, yaw: 0 }), { x: 0, y: 0, yaw: 0 }), k = ease(t, 2.4, 5), here = at([mix(MOVED.x, goal.x, k), mix(MOVED.y, goal.y, k)]);
          room(p, at);
          p.disc(...at([BASE.x, BASE.y]), 0.42, { fill: 'goal', thick: 0 });
          dots(p, at, HOME, OLD, 'signal', 0.09, 2);
          p.fade(1 - ease(t, 2.2, 2.8), () => dots(p, at, believes, NOW, 'player', 0.09, 2));
          topRover(p, here, MOVED.yaw + turned(Math.atan2(goal.y - MOVED.y, goal.x - MOVED.x) - MOVED.yaw) * ease(t, 1.6, 2.4), { size: 0.85, mood: k < 1 ? 'calm' : good ? 'happy' : 'dizzy' });
          p.label(`gap ${num(100 * end.gap, 1)} cm`, x, 3.4, good ? 'goal' : 'danger', 'up');
          (good ? tick : cross)(p, x, -2.3, t - 5.2, 0.5 + 0.03 * swing(t, 2));
        }
      },
    },
  ],
  live: {
    formula: 'S / n = e',
    every: 0.3,
    say: ({ on, home }) => (on ? 'A good fit has a gap below 2.5 cm.' : home ? 'It drives home by this match.' : 'The next scan is on its way.'),
  },
  won: ({ off, turn, rounds: count, gap }) => `You laid the second scan ${num(100 * off)} cm and ${num(Math.abs(turn))}° from the truth. That was the right valley: ${num(count)} rounds of matching rolled down to a gap of {e:${num(100 * gap, 1)} cm}.`,
});
