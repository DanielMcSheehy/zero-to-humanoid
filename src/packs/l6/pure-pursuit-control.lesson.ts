import { clamp, cross, DEG, defineLesson, during, ease, mix, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { arcFrom, roverAbove } from './learn-l6-touch.ts';

// The road and the rover of the game, in metres and seconds.
const LANE = 0.1, OFF = 0.075; // half the width of the road, and how far the rover may stray
const FAST = 1.25, SLOW = 0.3, SPIN_UP = 5; // m/s, and rad/s² for the turning
const STEP = 0.02;

/** Straight pieces and arcs: [length] or [radius, degrees]. */
function road(x: number, y: number, pieces: readonly (readonly [number, number?])[]): P[] {
  const points: P[] = [[x, y]];
  let yaw = 0;
  for (const [size, degrees] of pieces) {
    const turn = (degrees ?? 0) * DEG, length = degrees === undefined ? size : size * Math.abs(turn), n = Math.round(length / STEP);
    for (let i = 0; i < n; i++) {
      const a = yaw + (turn * (i + 0.5)) / n;
      points.push([(x += (Math.cos(a) * length) / n), (y += (Math.sin(a) * length) / n)]);
    }
    yaw += turn;
  }
  return points;
}

interface Pose { x: number; y: number; yaw: number; dot: P; bend: number }

/** Drives like the rover of the game: a new arc 20 times a second, and turning that needs time to change. */
function drive(way: readonly P[], speed: number, ahead: number, off = 0): { poses: Pose[]; left: boolean } {
  const poses: Pose[] = [], end = way.length - 1, dt = 0.01;
  let [x, y] = way[0], yaw = 0, turning = 0, near = 0, dot = way[0], bend = 0;
  y += off;
  for (let k = 0; k < 2000; k++) {
    if (k % 5 === 0) {
      const from = near, away = (i: number) => Math.hypot(way[i][0] - x, way[i][1] - y);
      for (let i = from; i <= Math.min(end, from + 15); i++) if (away(i) < away(near)) near = i;
      let i = near;
      while (i < end && away(i) < ahead) i++;
      dot = i === end ? [way[end][0] + Math.max(0, ahead - away(end)), way[end][1]] : way[i];
      const dx = dot[0] - x, dy = dot[1] - y;
      bend = (2 * (Math.cos(yaw) * dy - Math.sin(yaw) * dx)) / (dx * dx + dy * dy);
      if (near === end) return { poses, left: false };
    }
    poses.push({ x, y, yaw, dot, bend });
    const [ax, ay] = way[near], [bx, by] = way[near + 1], l = Math.hypot(bx - ax, by - ay);
    if (Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / l > OFF) return { poses, left: true };
    turning += clamp(clamp(speed * bend, -9, 9) - turning, -SPIN_UP * dt, SPIN_UP * dt);
    yaw += turning * dt;
    x += speed * Math.cos(yaw) * dt;
    y += speed * Math.sin(yaw) * dt;
  }
  return { poses, left: false };
}

/** The road as in the game: a light strip with an edge and a dark line in the middle. `M` is one metre. */
function strip(p: Pen, way: readonly P[], M: number, dx = 0, dy = 0): void {
  const points = way.filter((_, i) => i % 2 === 0 || i === way.length - 1).map(([x, y]): P => [dx + x * M, dy + y * M]);
  p.line(points, '#8d93a3', { width: 2 * LANE * M + 0.12 });
  p.line(points, '#e9ebf2', { width: 2 * LANE * M });
  p.line(points, 'signal', { width: 0.06 });
}
const dotAt = (p: Pen, x: number, y: number) => p.disc(x, y, 0.26, { fill: 'player', thick: 0.05 });

const HILLS = road(-1.4, -0.6, [[0.4], [0.5, 100], [0.5, -100], [0.5, -100], [0.5, 100], [0.45]]);
const STRAIGHT = road(-0.8, 0, [[1.6]]), BENDS = road(-0.8, -0.15, [[0.3], [0.15, 90], [0.15, -90], [0.15, -90], [0.15, 90], [0.15, 90], [0.15, -90], [0.4]]);
const chase = drive(HILLS, SLOW, 0.4).poses;
// Every look-ahead is driven once; the picture then only plays it back.
const drives = new Map<number, { straight: ReturnType<typeof drive>; bends: ReturnType<typeof drive> }>();
function both(L: number) {
  let found = drives.get(L);
  if (!found) drives.set(L, (found = { straight: drive(STRAIGHT, FAST, L, 0.035), bends: drive(BENDS, SLOW, L) }));
  return found;
}

export default defineLesson({
  symbols: {
    L: { name: 'look-ahead', color: 'player', unit: 'm', digits: 2 },
    y: { name: 'sideways', color: 'signal', unit: 'm', digits: 2 },
    c: { name: 'bend', unit: '/m', digits: 1 },
  },
  steps: [
    {
      say: 'A robot car must follow the road without a driver. This rover does it by chasing a {L:dot} that always runs a little ahead of it.',
      alt: 'From above, a rover follows a winding road. A yellow dot on the middle line stays the same distance in front of it, and an arc joins the two.',
      seconds: 10,
      still: 4,
      draw(p, t) {
        const M = 4.3, { x, y, yaw, dot, bend } = chase[Math.floor(mix(0.14, 0.86, t / 10) * chase.length)], away = Math.hypot(dot[0] - x, dot[1] - y);
        p.mat();
        p.bleed(() => strip(p, HILLS, M));
        p.line([[x * M, y * M], [dot[0] * M, dot[1] * M]], 'player', { width: 0.07, dash: true });
        p.line(arcFrom(x * M, y * M, yaw, bend / M, away * M * 1.03), 'player', { width: 0.16 });
        dotAt(p, dot[0] * M, dot[1] * M);
        roverAbove(p, x * M, y * M, yaw, 1.5, { mood: 'happy' });
      },
    },
    {
      say: 'Wheels that hold their angle drive an arc. Only one arc goes through the {L:dot}. The rover takes it, looks again, and takes the next.',
      alt: 'A fan of arcs in front of a rover, from sharp left to sharp right. A bright one sweeps through them and stops where it meets the yellow dot. The rover drives along it.',
      seconds: 9,
      still: 5,
      draw(p, t) {
        const at: P = [-3.9, -1.2], dot: P = [2.1, 2.7], dx = dot[0] - at[0], dy = dot[1] - at[1], right = (2 * dy) / (dx * dx + dy * dy);
        const bend = track(t, [[0.8, -0.12], [2.6, 0.25], [4.2, right]]), found = ease(t, 4.2, 4.6), way = arcFrom(...at, 0, right, 7.65), k = ease(t, 5.6, 8.4) * 0.6;
        p.mat();
        for (const c of [-0.12, -0.06, 0, 0.08, 0.16, 0.24]) p.line(arcFrom(...at, 0, c, 7.4), 'white', { width: 0.07, alpha: 0.55 });
        p.line(arcFrom(...at, 0, bend, 7.65), 'player', { width: 0.18, alpha: 0.6 + 0.4 * found });
        dotAt(p, ...dot);
        p.fade(found * (1 - k), () => p.spot(...dot, 0.8, (t * 0.8) % 1));
        const i = Math.floor(k * 32);
        roverAbove(p, ...way[i], right * k * 7.65, 1.7, { mood: found > 0.5 ? 'happy' : 'calm' });
        p.label(found > 0.5 ? 'this one!' : bend < right - 0.02 ? 'too far right' : bend > right + 0.02 ? 'too far left' : 'almost', dot[0] + 0.4, dot[1] + 0.3, found > 0.5 ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'Here is one {L:look-ahead} on two roads. Move the dot nearer and further, and see which rover copes.',
      alt: 'Two rovers with the same look-ahead: one fast on a straight road, one slow in tight bends. A near dot makes the fast one weave off the road. A far dot makes the slow one cut the bends.',
      seconds: 8,
      still: 7.6,
      drag: { L: { label: 'Look-ahead', min: 0.1, max: 0.6, value: 0.16, step: 0.02, at: ({ L }) => [-3 + 6.4 * L, -4.15] } },
      draw(p, t, { L }) {
        const M = 6.4, { straight, bends } = both(L);
        p.mat();
        p.line([[-3, -4.15], [-3 + 0.6 * M, -4.15]], 'white', { width: 0.08 });
        p.line([[-3, -4.15], [-3 + L * M, -4.15]], 'player', { width: 0.12 });
        roverAbove(p, -3, -4.15, 0, 0.9);
        for (const [{ poses, left }, way, dy, name] of [[straight, STRAIGHT, 2.9, 'fast'], [bends, BENDS, -0.95, 'slow']] as const) {
          // 100 poses a second. The fast road is shown five times slower.
          const i = Math.min(poses.length - 1, Math.floor(t * (name === 'fast' ? 20 : 100))), { x, y, yaw, dot } = poses[i], over = left && i === poses.length - 1;
          strip(p, way, M, 0, dy);
          p.line(poses.filter((_, k) => k <= i && k % 3 === 0).map((q): P => [q.x * M, dy + q.y * M]), 'velocity', { width: 0.11 });
          if (Math.abs(dot[0]) < 0.86) {
            p.line([[x * M, dy + y * M], [dot[0] * M, dy + dot[1] * M]], 'player', { width: 0.07 });
            p.disc(dot[0] * M, dy + dot[1] * M, 0.17, { fill: 'player', thick: 0.03 });
          }
          roverAbove(p, x * M, dy + y * M, yaw, 0.85, { mood: over ? 'dizzy' : 'calm' });
          if (over) cross(p, x * M, dy + y * M + 0.75, 1, 0.38);
          p.label(over ? (name === 'fast' ? 'fast: it weaves' : L < 0.2 ? 'slow: it swings out' : 'slow: it cuts the bend') : name, name === 'fast' ? 0 : -3.9, name === 'fast' ? 3.65 : 0.35, over ? 'danger' : 'velocity', 'up');
          if (!left && i === poses.length - 1) tick(p, 4.9, dy + 0.75 + (name === 'slow' ? 0.96 : 0), 1, 0.38);
        }
      },
    },
    {
      say: 'How sharp is the arc? A dot far to the {y:side} bends it more. A long {L:look-ahead} flattens it, and that counts twice.',
      alt: 'A rover, a yellow line to the dot, and a dark line for how far the dot lies to the side. When the yellow line grows to twice its length, the arc becomes almost straight.',
      seconds: 8,
      still: 1.5,
      formula: 'c = 2 * y / L^2',
      twice: 'Twice the {L:look-ahead}, same {y:sideways}: a quarter of the bend. That is why far is calm.',
      numbers(_, t) {
        const L = 0.2 + 0.01 * Math.round(20 * (ease(t, 2.4, 4.6) - ease(t, 7, 7.8)));
        return { L, y: 0.1, c: 0.2 / (L * L) };
      },
      draw(p, t, { L, y, c }) {
        const M = 20, at: P = [-4.1, -1.9], ahead = Math.sqrt(L * L - y * y) * M, dot: P = [at[0] + ahead, at[1] + y * M];
        p.mat();
        p.line([[at[0], at[1]], [5.2, at[1]]], 'white', { width: 0.07, dash: true });
        p.line(arcFrom(...at, 0, c / M, Math.min(1.9 / c, 0.5) * M), 'white', { width: 0.12, alpha: 0.6 });
        p.line(arcFrom(...at, 0, c / M, ((2 * Math.asin((c * L) / 2)) / c) * M), 'player', { width: 0.2 });
        p.line([at, dot], 'player', { width: 0.09, dash: true });
        p.arrow(dot[0], at[1], 0, y * M, 'signal', { width: 0.2 });
        p.label(`${num(y, 2)} m`, dot[0] + 0.15, at[1] + 0.8, 'signal', 'right');
        dotAt(p, ...dot);
        roverAbove(p, ...at, 0, 1.5);
        p.label(`${num(L, 2)} m`, at[0] + ahead * 0.42, at[1] + 1.25, 'player', 'up');
        p.fade(during(t, 0.2, 2.4) + during(t, 4.6, 7), () => p.label(L < 0.3 ? 'near: sharp' : 'far: almost straight', 0, -3.4, 'signal', 'down'));
      },
    },
    {
      say: 'Mowers and tractors steer this way too. In the game you slide the {L:dot} while the rover drives, so watch the road.',
      alt: 'A robot mower cuts stripes into a lawn, turns round at the end and comes back. A yellow dot runs ahead of it.',
      seconds: 9,
      still: 5.6,
      draw(p, t) {
        const R = 1.3, x1 = 2.6, half = Math.PI * R, all = 7.4 + half + 7.4;
        const at = (s: number): [number, number, number] => (s < 7.4 ? [x1 - 7.4 + s, -R, 0] : s < 7.4 + half ? [x1 + R * Math.sin((s - 7.4) / R), -R * Math.cos((s - 7.4) / R), (s - 7.4) / R] : [x1 - (s - 7.4 - half), R, Math.PI]);
        const s = track(t, [[0, 0.4], [3.4, 7.2], [5.8, 7.4 + half], [8.8, all - 1.9]]), near = during(t, 2.8, 6, 0.9), [x, y, yaw] = at(s), [dx, dy] = at(Math.min(all, s + mix(2.6, 1.5, near)));
        p.mat();
        p.box(0, 0, 11, 8.6, { fill: '#8cc27a', round: 0.4 });
        for (let i = -1; i <= 1; i += 2) p.box(0, i * 3.4, 10.6, 1.5, { fill: i < 0 ? '#b5e0a3' : '#7fb66c', round: 0.2, thick: 0 });
        const cut = Array.from({ length: 60 }, (_, i): P => { const [a, b] = at((s * i) / 59); return [a, b]; });
        p.line(cut, '#b5e0a3', { width: 1.6 });
        p.line([[x, y], [dx, dy]], 'player', { width: 0.09, dash: true });
        dotAt(p, dx, dy);
        roverAbove(p, x, y, yaw, 1.8, { mood: 'happy', fill: 'rose' });
      },
    },
  ],
  live: {
    formula: 'c = 2 * y / L^2',
    every: 0.3,
    say: ({ fast }) => (fast ? 'Fast road: small swings grow quickly.' : 'Slow, tight bends: corners are easy to cut.'),
  },
  won: ({ far, near }) => `On the fast road you looked {L:${num(far, 2)} m} ahead, so the arcs stayed flat. In the bends {L:${num(near, 2)} m} kept the arcs tight, close to the road.`,
});
