import { axes, clamp, defineLesson, during, ease, face, mix, num, tick } from '@lesson';
import type { Axes, P, Pen } from '@lesson';
import { wrap } from './l7b-follow-base.ts';
import { roverAbove } from './learn-l7b-follow.ts';

// The rover of the game, but a third faster: how fast it can go and turn, how quickly that can change, and how it plans.
const FAST = 0.6, TURN = 3.5, GAIN = 1.2, SPIN_UP = 14, SOON = 0.12, AHEAD = 1.1, PIECES = 6, FACING = 2, BODY = 0.07, AMPLE = 0.2;
const SPEEDS = 6, TURNS = 13, TICK = 0.08; // tries, and seconds between two choices

interface Spot { x: number; y: number }
interface Box extends Spot { hx: number; hy: number }
interface Pose extends Spot { yaw: number; speed: number; spin: number }
interface Try { speed: number; turn: number; way: P[]; room: number }
interface Wishes { goal: number; speed: number; room: number }

const roomAt = (x: number, y: number, boxes: readonly Box[]) => boxes.reduce((least, b) => Math.min(least, Math.hypot(Math.max(0, Math.abs(x - b.x) - b.hx), Math.max(0, Math.abs(y - b.y) - b.hy))), Infinity) - BODY;

/** Drives one pair of speeds in thought: the places on the way, and the least room there. */
function tryOut({ x, y, yaw }: Pose, speed: number, turn: number, boxes: readonly Box[]): Try {
  const way: P[] = [[x, y]], piece = AHEAD / PIECES;
  let room = Infinity;
  for (let i = 0; i < PIECES; i++) {
    const a = yaw + turn * piece * (i + 0.5);
    x += speed * piece * Math.cos(a);
    y += speed * piece * Math.sin(a);
    room = Math.min(room, roomAt(x, y, boxes));
    way.push([x, y]);
  }
  return { speed, turn, way, room };
}
/** The speeds that the motors can reach very soon. */
const windowOf = ({ speed, spin }: Pose) => ({ slow: Math.max(0, speed - GAIN * SOON), fast: Math.min(FAST, speed + GAIN * SOON), right: Math.max(-TURN, spin - SPIN_UP * SOON), left: Math.min(TURN, spin + SPIN_UP * SOON) });
function fan(pose: Pose, boxes: readonly Box[]): Try[] {
  const { slow, fast, right, left } = windowOf(pose);
  return Array.from({ length: SPEEDS * TURNS }, (_, i) => tryOut(pose, mix(slow, fast, (i % SPEEDS) / (SPEEDS - 1)), mix(right, left, Math.floor(i / SPEEDS) / (TURNS - 1)), boxes));
}
/** The move with the most points, as in the game: every wish gives 0 to 1, compared with the other moves. */
function choose(pose: Pose, tries: readonly Try[], goal: Spot, wishes: Wishes): Try | undefined {
  const free = tries.filter((q) => q.room > 0), marks = [
    { weight: wishes.goal, least: 0.5, of: ({ way, turn }: Try) => { const [x, y] = way[FACING + 1]; return -Math.abs(wrap(Math.atan2(goal.y - y, goal.x - x) - pose.yaw - (turn * AHEAD * (FACING + 1)) / PIECES)); } },
    { weight: wishes.speed, least: 0.15, of: (q: Try) => q.speed },
    { weight: wishes.room, least: 0.15, of: (q: Try) => Math.min(AMPLE, q.room) },
  ].map(({ weight, least, of }) => {
    const values = free.map(of), low = Math.min(...values), high = Math.max(...values);
    return values.map((v) => (weight * (v - low)) / Math.max(least, high - low));
  });
  let best: Try | undefined, most = -Infinity;
  free.forEach((q, i) => {
    const score = marks[0][i] + marks[1][i] + marks[2][i];
    if (score > most) [best, most] = [q, score];
  });
  return best;
}
interface Moment { pose: Pose; best?: Try }
/** Drives through a room that may change with time, and remembers every choice. */
function drive(from: Pose, goal: Spot, wishes: Wishes, seconds: number, world: (t: number) => Box[]): Moment[] {
  const moments: Moment[] = [];
  let pose = from;
  for (let t = 0; t < seconds; t += TICK) {
    const best = choose(pose, fan(pose, world(t)), goal, wishes), speed = best?.speed ?? 0, spin = best?.turn ?? 0, yaw = pose.yaw + spin * TICK;
    moments.push({ pose, best });
    pose = { x: pose.x + speed * Math.cos(yaw) * TICK, y: pose.y + speed * Math.sin(yaw) * TICK, yaw, speed, spin };
  }
  return moments;
}

const BLOCKS: Box[] = [{ x: -0.1, y: 0.3, hx: 0.06, hy: 0.06 }, { x: 0.35, y: 0.08, hx: 0.06, hy: 0.06 }];
const EDGES: Box[] = [{ x: 0, y: 0.72, hx: 2, hy: 0.02 }, { x: 0, y: -0.3, hx: 2, hy: 0.02 }];
const HEAD_START: Pose = { x: -0.62, y: 0.2, yaw: 0, speed: 0.25, spin: 0 };
const THINKING = drive(HEAD_START, { x: 1.6, y: 0.2 }, { goal: 0.45, speed: 0.4, room: 0.15 }, 2.3, () => [...BLOCKS, ...EDGES]);

// People who walk through a hall.
const WALK = [{ x: -0.35, y: -0.42, up: 0.17 }, { x: 0.12, y: 0.5, up: -0.2 }, { x: 0.52, y: -0.38, up: 0.04 }], WIDE = 0.09; // drawn larger than in the game, so they need more room
const crowd = (t: number): Box[] => WALK.map(({ x, y, up }) => ({ x, y: y + up * t, hx: WIDE, hy: WIDE }));
const HALL = drive({ x: -0.66, y: 0, yaw: 0, speed: 0, spin: 0 }, { x: 2, y: 0 }, { goal: 0.25, speed: 0.3, room: 0.45 }, 4.6, (t) => [...crowd(t), { x: 0, y: 0.55, hx: 3, hy: 0.02 }, { x: 0, y: -0.55, hx: 3, hy: 0.02 }]);

/** Where the drive is at a time between two choices. */
function between(run: readonly Moment[], t: number): { now: Moment; x: number; y: number; yaw: number } {
  const k = clamp(t / TICK, 0, run.length - 1.001), i = Math.floor(k), a = run[i].pose, b = run[i + 1].pose;
  return { now: run[i], x: mix(a.x, b.x, k - i), y: mix(a.y, b.y, k - i), yaw: mix(a.yaw, b.yaw, k - i) };
}
function drawFan(p: Pen, tries: readonly Try[], best: Try | undefined, at: (q: P) => P): void {
  for (const free of [false, true]) for (const q of tries) if (q.room > 0 === free) p.line(q.way.map(at), free ? 'signal' : 'danger', { width: free ? 0.05 : 0.035, alpha: free ? 0.75 : 0.65 });
  if (best) p.line(best.way.map(at), 'goal', { width: 0.24 });
}
function person(p: Pen, x: number, y: number, size: number, look = 0): void {
  p.disc(x, y, size, { fill: 'rose', thick: 0.12 });
  p.disc(x, y, size * 0.62, { fill: 'card', thick: 0.05 });
  face(p, x + look * size * 0.1, y - size * 0.05, size * 0.95, 'calm', look);
}

// The window: all speeds and turns the rover has, and the few that it can reach now. Turning left is on the left.
const PLANE: Axes = { x: -2.9, y: 0.2, w: 5.8, h: 8.6, from: [TURN, 0], to: [-TURN, FAST], names: ['right', 'speed'] };
const speedAt = (t: number) => mix(0.05, 0.5, ease(t, 0.6, 4)) - 0.32 * ease(t, 6.4, 8.6), spinAt = (t: number) => 1.9 * ease(t, 3.6, 5) - 3.4 * ease(t, 5.4, 7.4) + 1.5 * ease(t, 7.8, 9.4);

/** Three paths past a person, with what each wish says about them, 0 to 1. */
const WAYS = [
  { name: '1', G: 0.9, V: 1, R: 0.1, side: 0.95 },
  { name: '2', G: 0.8, V: 0.7, R: 0.6, side: 1.9 },
  { name: '3', G: 0.3, V: 0.5, R: 1, side: 3 },
] as const;
const winner = (a: number, b: number, c: number) => WAYS.reduce((best, q) => (a * q.G + b * q.V + c * q.R > a * best.G + b * best.V + c * best.R ? q : best));
const wayPast = (side: number, x: number) => 0.75 + side * Math.exp(-(((x - 0.4) / 1.9) ** 2));
const BAR = 8; // units of the bar for a score of 1

export default defineLesson({
  symbols: {
    S: { name: 'score', digits: 2 },
    a: { name: 'goal wish', digits: 2 },
    G: { name: 'aim', color: 'goal', digits: 1 },
    b: { name: 'speed wish', digits: 2 },
    V: { name: 'speed', color: 'velocity', digits: 1 },
    c: { name: 'room wish', color: 'player', digits: 2 },
    R: { name: 'room', color: 'signal', digits: 1 },
  },
  steps: [
    {
      say: 'Among people, a robot must choose quickly. It tries dozens of moves in its head. {danger:Red} ones hit something, and it drives the {goal:best} of the rest.',
      alt: 'From above, a rover drives between two blocks. A fan of thin curves runs ahead of it. Curves that touch a block are red, one of the others is thick and green, and the rover follows it.',
      seconds: 10,
      still: 4.2,
      draw(p, t) {
        // Six times slower than real.
        const m = 7.6, at = ([x, y]: P): P => [x * m + 0.2, (y - 0.2) * m], { now, x, y, yaw } = between(THINKING, t / 6), look = { ...now.pose, x, y, yaw };
        p.mat();
        for (const b of BLOCKS) p.box(...at([b.x, b.y]), 2 * b.hx * m, 2 * b.hy * m, { fill: 'sky', round: 0.12, thick: 0.25 });
        for (const b of EDGES) p.bleed(() => p.box(...at([0, b.y]), 14, 0.4, { fill: 'wood', round: 0.1, thick: 0.15 }));
        p.bleed(() => drawFan(p, fan(look, [...BLOCKS, ...EDGES]), now.best && tryOut(look, now.best.speed, now.best.turn, []), at));
        roverAbove(p, ...at([x, y]) as [number, number], yaw, 1.25, { mood: 'happy' });
      },
    },
    {
      say: 'Motors need time, so in the next moment speed and turn can change only a little. This {signal:window} of moves goes along as the robot drives.',
      alt: 'On the left a chart of all speeds and turns, with a small box around the ones that can be reached now. On the right a rover with one curve for each dot in the box. Slow gives short tight curves, fast gives long flat ones.',
      seconds: 10,
      still: 5,
      draw(p, t) {
        p.mat();
        const graph = axes(p, PLANE), pose: Pose = { x: 0, y: 0, yaw: Math.PI / 2, speed: speedAt(t), spin: spinAt(t) }, { slow, fast, right, left } = windowOf(pose);
        for (let i = 0; i < 13; i++) for (let k = 0; k < 13; k++) p.disc(...graph.at(mix(-TURN, TURN, i / 12), mix(0, FAST, k / 12)), 0.07, { fill: '#c5ccda', thick: 0 });
        p.area([graph.at(right, slow), graph.at(left, slow), graph.at(left, fast), graph.at(right, fast)], 'signal', 0.2);
        p.line([graph.at(right, slow), graph.at(left, slow), graph.at(left, fast), graph.at(right, fast), graph.at(right, slow)], 'signal', { width: 0.12 });
        const tries = fan(pose, []), m = 5.6;
        for (const { speed, turn } of tries) p.disc(...graph.at(turn, speed), 0.07, { fill: 'signal', thick: 0 });
        graph.dot(pose.spin, pose.speed, 'velocity', 0.2);
        p.text('left', -5.4, graph.at(0, 0)[1] - 0.32, { size: 0.34, color: '#566080', align: 'left' });
        p.text('turn', -2.7, graph.at(0, 0)[1] - 0.32, { size: 0.34, color: '#566080' });
        const at = ([x, y]: P): P => [3.1 + x * m, -3 + y * m];
        p.bleed(() => {
          drawFan(p, tries, undefined, at);
          p.line(tryOut(pose, pose.speed, pose.spin, []).way.map(at), 'velocity', { width: 0.22 });
        });
        roverAbove(p, 3.1, -3, Math.PI / 2, 1.5);
        p.label('now', ...graph.at(pose.spin, pose.speed), 'velocity', pose.spin > 0 ? 'right' : 'left');
        p.label('possible next', ...graph.at((left + right) / 2, fast), 'signal', 'up');
      },
    },
    {
      say: 'Three wishes give points: {G:aim} at the goal, {V:speed}, and {R:room} around it. Make {c:room} count more, and see which move wins.',
      alt: 'Three paths past a person: close, medium and wide. Below, each has a bar of green, blue and dark points. As the wish for room grows, the longest bar changes from the close path to the wide one, and the rover takes that.',
      seconds: 5,
      still: 2.4,
      drag: { c: { label: 'Room counts', min: 0, max: 0.8, value: 0, step: 0.1, at: ({ c }) => [-3.4 + 8.5 * c, -4.35] } },
      numbers({ c }) {
        const a = (1 - c) / 2, { G, V, R } = winner(a, a, c);
        return { a, b: a, c, G, V, R, S: a * G + a * V + c * R };
      },
      formula: 'S = a * G + b * V + c * R',
      twice: 'Count {c:room} twice as much, and its dark part of every bar gets twice as long.',
      draw(p, t, { a, b, c }) {
        const best = winner(a, b, c), x = mix(-4.9, 4.4, ease(t, 0.5, 4.4)), y = wayPast(best.side, x) - 0.75 + wayPast(0, x);
        p.mat();
        person(p, 0.4, 0.55, 0.62, x < 0.4 ? -0.8 : 0.8);
        for (const q of WAYS) {
          const way = Array.from({ length: 40 }, (_, i): P => { const px = mix(-4.9, 5.2, i / 39); return [px, wayPast(q.side, px)]; });
          p.line(way, q === best ? 'goal' : 'signal', { width: q === best ? 0.24 : 0.07 });
          p.disc(0.4, wayPast(q.side, 0.4), 0.3, { fill: 'white', thick: 0 });
          p.text(q.name, 0.4, wayPast(q.side, 0.4), { size: 0.46 });
        }
        roverAbove(p, x, y, Math.atan2(wayPast(best.side, x + 0.1) - wayPast(best.side, x), 0.1), 1.25, { mood: 'happy' });
        p.box(0, -2.25, 11.3, 3.2, { fill: 'white', round: 0.25 });
        WAYS.forEach((q, i) => {
          const y0 = -1.25 - i * 1, parts = [[a * q.G, 'goal'], [b * q.V, 'velocity'], [c * q.R, 'signal']] as const;
          let from = -4.7;
          p.text(q.name, -5.2, y0, { size: 0.5 });
          for (const [part, color] of parts) {
            if (part > 0.004) p.box(from + (part * BAR) / 2, y0, part * BAR - 0.04, 0.6, { fill: color, round: 0.06, thick: 0.03 });
            from += part * BAR;
          }
          p.text(num((from + 4.7) / BAR, 2), from + 0.2, y0, { size: 0.44, align: 'left' });
          if (q === best) tick(p, 5.1, y0, 1, 0.34);
        });
        p.line([[-3.4, -4.35], [3.4, -4.35]], 'white', { width: 0.2 });
        p.line([[-3.4, -4.35], [-3.4 + 8.5 * c, -4.35]], 'player', { width: 0.2 });
        p.label('room', -3.9, -4.35, 'player', 'left');
      },
    },
    {
      say: 'Hospital robots choose anew many times a second. When you play, shift the wishes on the way: people want {c:room}, a doorway has none.',
      alt: 'In a hall three people walk across. A rover with a flag drives through, and its thick green curve bends around each of them in time.',
      seconds: 10,
      still: 4.5,
      draw(p, t) {
        const m = 7.4, s = clamp(t - 0.3, 0, 9.6) / 3.9, at = ([x, y]: P): P => [x * m, y * m], { now, x, y, yaw } = between(HALL, s), look = { ...now.pose, x, y, yaw }, people = crowd(s);
        p.mat();
        for (const side of [-1, 1]) p.bleed(() => p.box(0, side * 4.15, 14, 0.4, { fill: 'shell', round: 0.1, thick: 0.2 }));
        p.bleed(() => drawFan(p, fan(look, people), now.best && tryOut(look, now.best.speed, now.best.turn, []), at));
        for (const [i, b] of people.entries()) p.bleed(() => person(p, ...at([b.x, b.y]) as [number, number], 0.55, i % 2 ? -0.5 : 0.5));
        p.bleed(() => roverAbove(p, ...at([x, y]) as [number, number], yaw, 1.35, { mood: 'happy' }));
        p.fade(during(t, 0.6, 3), () => p.label('best move now', ...at([x + 0.25, y - 0.05]) as [number, number], 'goal', 'down'));
      },
    },
  ],
  live: {
    formula: 'S = a * G + b * V + c * R',
    every: 0.4,
    say: ({ stopped, S }) => (stopped > 0 ? 'Every move is {danger:red}: it waits.' : S > 0 ? 'Points of the green move. 1.00 is the most.' : 'Together the three wishes make 1.'),
  },
  won: ({ door, people, nearest }) => (people > door + 0.1
    ? `In the doorway, {R:room} counted for ${num(100 * door)} %, and beside people for ${num(100 * people)} %. So moves near them lost points: it kept ${num(100 * nearest)} cm away.`
    : `{R:Room} counted for ${num(100 * door)} % in the doorway and ${num(100 * people)} % beside people. That was just enough: it kept ${num(100 * nearest)} cm away.`),
});
