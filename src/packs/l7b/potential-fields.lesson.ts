import { arm, axes, clamp, defineLesson, during, num, onAxes, track } from '@lesson';
import type { Axes, P, Pen } from '@lesson';
import { limit } from './l7b-follow-base.ts';
import { roverAbove } from './learn-l7b-follow.ts';

// The rules of the game: the goal pulls with 1 from anywhere, a wall pushes when it is nearer than 25 cm.
const REACH = 0.25, BODY = 0.05, CLOSEST = 0.012, K = 0.128; // metres, metres, metres, and the push of the walls at the start of the game
interface Spot { x: number; y: number }
interface Box extends Spot { hx: number; hy: number }
const pushOf = (room: number, k = K) => (room < REACH ? k * (1 / Math.max(CLOSEST, room) - 1 / REACH) : 0);

/** What a rover feels at a spot: the pull, and the push of all walls. */
function feel(x: number, y: number, goal: Spot, walls: readonly Box[], k = K): { pull: [number, number]; push: [number, number] } {
  const dx = goal.x - x, dy = goal.y - y, far = Math.hypot(dx, dy) || 1, near = Math.min(1, far / 0.08), push: [number, number] = [0, 0];
  for (const w of walls) {
    const ox = x - w.x - limit(x - w.x, w.hx), oy = y - w.y - limit(y - w.y, w.hy), d = Math.hypot(ox, oy) || 1, force = pushOf(d - BODY, k);
    push[0] += (ox / d) * force;
    push[1] += (oy / d) * force;
  }
  return { pull: [(dx / far) * near, (dy / far) * near], push };
}
/** How high the ground is where the slope is just what the rover feels. */
function height(x: number, y: number, goal: Spot, walls: readonly Box[]): number {
  const far = Math.hypot(goal.x - x, goal.y - y);
  let h = far > 0.08 ? far - 0.04 : (far * far) / 0.16;
  for (const w of walls) {
    const room = clamp(Math.hypot(x - w.x - limit(x - w.x, w.hx), y - w.y - limit(y - w.y, w.hy)) - BODY, CLOSEST, REACH);
    h += K * (Math.log(REACH / room) - 1 + room / REACH);
  }
  return h;
}
/** The way of something that follows the sum of pull and push, one place every 0.02 s. */
function follow(from: Spot, seconds: number, goal: Spot, walls: readonly Box[], speed: number, k = K): [number, number][] {
  const way: [number, number][] = [];
  let { x, y } = from;
  for (let i = 0; i < seconds * 100; i++) {
    const { pull, push } = feel(x, y, goal, walls, k), fx = pull[0] + push[0], fy = pull[1] + push[1], f = Math.max(1, Math.hypot(fx, fy));
    x += (fx / f) * speed * 0.01;
    y += (fy / f) * speed * 0.01;
    if (i % 2 === 0) way.push([x, y]);
  }
  return way;
}
const at = <T>(list: readonly T[], t: number): T => list[clamp(Math.floor(t / 0.02), 0, list.length - 1)];

/** Hills and hollows, seen from the front and from above. It is worked out once and then only drawn. */
class Land {
  /** Strips of ground of one colour, far ones first. */
  private readonly strips: { points: P[]; fill: string }[] = [];
  /** Lines of equal height, without the parts that lie behind a hill. */
  private readonly lines: P[][] = [];
  readonly goal: Spot;
  readonly walls: readonly Box[];

  constructor(goal: Spot, walls: readonly Box[]) {
    this.goal = goal;
    this.walls = walls;
    const cols = 40, count = 17, x0 = -0.14, y0 = -0.38, w = 1.21 / cols, d = 0.76 / count, high = (x: number, y: number) => height(x, y, goal, walls);
    // A place is hidden when nearer ground at the same x is higher in the picture.
    const hidden = (x: number, y: number) => {
      const top = this.spot(x, y)[1] + 0.02;
      for (let near = y - d; near >= y0; near -= d) if (this.spot(x, near)[1] > top) return true;
      return false;
    };
    // Far rows first, so that a hill covers what is behind it.
    for (let row = count - 1; row >= 0; row--) {
      const y = y0 + row * d, strips: { near: P[]; far: P[]; fill: string }[] = [];
      for (let col = 0; col < cols; col++) {
        const x = x0 + col * w, mx = x + w / 2, my = y + d / 2, slopeX = (high(x + w, my) - high(x, my)) / w, slopeY = (high(mx, y + d) - high(mx, y)) / d;
        // Light from the top left, in a few steps: neighbours of one colour are drawn at once.
        const light = Math.round(16 * clamp(0.66 + (0.34 * slopeX - 0.3 * slopeY) / Math.hypot(1, slopeX, slopeY), 0.25, 1)) / 16, inWall = walls.some((b) => Math.abs(mx - b.x) < b.hx + BODY * 0.7 && Math.abs(my - b.y) < b.hy + BODY * 0.7);
        const tone = inWall ? [150, 186, 226] : [176, 206, 146];
        const fill = `#${tone.map((c) => Math.round(Math.min(255, c * (0.4 + 0.8 * light))).toString(16).padStart(2, '0')).join('')}`;
        if (strips.at(-1)?.fill !== fill) strips.push({ near: [this.spot(x, y)], far: [this.spot(x, y + d)], fill });
        strips.at(-1)!.near.push(this.spot(x + w, y));
        strips.at(-1)!.far.push(this.spot(x + w, y + d));
        // As on a hiking map: where the ground passes a height of 8 cm, 16 cm and so on.
        const rim = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]].map(([a, b]) => ({ a, b, h: high(a, b) / 0.08 })), level = Math.ceil(Math.min(...rim.map((q) => q.h))), line: P[] = [];
        rim.forEach((q, i) => {
          const next = rim[(i + 1) % 4], k = (level - q.h) / (next.h - q.h);
          const a = q.a + (next.a - q.a) * k, b = q.b + (next.b - q.b) * k;
          if (k >= 0 && k < 1 && line.length < 2 && !hidden(a, b)) line.push(this.spot(a, b));
        });
        if (line.length === 2) this.join(line);
      }
      this.strips.push(...strips.map(({ near, far, fill }) => ({ fill, points: [...near, ...far.reverse()] })));
    }
  }
  /** Adds a piece to the line that it goes on from: a few long lines are drawn much faster than hundreds of short ones. */
  private join(piece: P[]): void {
    const meet = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
    let whole = piece;
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const line = this.lines[i];
      if (meet(line[0], whole[0]) || meet(line.at(-1)!, whole.at(-1)!)) whole.reverse();
      if (meet(line.at(-1)!, whole[0])) whole = [...line, ...whole.slice(1)];
      else if (meet(whole.at(-1)!, line[0])) whole = [...whole, ...line.slice(1)];
      else continue;
      this.lines.splice(i, 1);
    }
    this.lines.push(whole);
  }
  /** Where a place on the ground is in the picture. */
  spot(x: number, y: number): [number, number] { return [(x - 0.465) * 9.2, y * 5.5 - 3.5 + 4 * height(x, y, this.goal, this.walls)]; }
  draw(p: Pen): void {
    const front = Array.from({ length: 45 }, (_, i) => this.spot(-0.14 + (i * 1.21) / 44, -0.38));
    p.shape([...front, [front[44][0], -4.8], [front[0][0], -4.8]], { fill: '#6f8a58', thick: 0 });
    for (const { points, fill } of this.strips) p.shape(points, { fill, thick: 0 });
    for (const line of this.lines) p.line(line, 'white', { width: 0.035, alpha: 0.6 });
    // The goal lies flat on the ground.
    const ring = (r: number) => Array.from({ length: 33 }, (_, i): P => this.spot(this.goal.x + r * Math.cos((i / 16) * Math.PI), this.goal.y + r * Math.sin((i / 16) * Math.PI)));
    p.shape(ring(0.075), { fill: 'white', thick: 0 });
    p.line(ring(0.062), 'goal', { width: 0.2 });
  }
  ball(p: Pen, way: readonly (readonly [number, number])[], t: number): [number, number] {
    const now = clamp(Math.floor(t / 0.02), 0, way.length - 1), [x, y] = this.spot(...way[now]);
    p.line(way.filter((_, i) => i <= now && i % 6 === 0).map(([a, b]) => this.spot(a, b)), 'velocity', { width: 0.12 });
    p.disc(x, y + 0.05, 0.34, { fill: '#5d7549', thick: 0 });
    p.disc(x, y + 0.36, 0.42, { fill: 'rose', thick: 0.04 });
    p.disc(x - 0.13, y + 0.5, 0.11, { fill: 'white', thick: 0 });
    return [x, y + 0.36];
  }
}
const GOAL = { x: 0.92, y: 0 };
const OPEN = new Land(GOAL, [{ x: 0.42, y: 0.12, hx: 0.05, hy: 0.14 }]), ROLL = follow({ x: 0, y: -0.06 }, 8, GOAL, OPEN.walls, 0.2);
// The shelf of the game.
const TRAP = new Land(GOAL, [{ x: 0.5, y: 0, hx: 0.04, hy: 0.2 }]), CAUGHT = follow({ x: -0.04, y: -0.17 }, 9, GOAL, TRAP.walls, 0.17);

// Seen from above: past two blocks.
const BLOCKS: Box[] = [{ x: -0.14, y: -0.21, hx: 0.08, hy: 0.12 }, { x: 0.2, y: 0.23, hx: 0.08, hy: 0.13 }], END = { x: 0.44, y: -0.05 };
const PAST = follow({ x: -0.52, y: -0.02 }, 9, END, BLOCKS, 0.17, 0.08);

// Third step: the graph and the picture above it share the axis of the distance.
const GRAPH: Axes = { x: 0, y: -2, w: 11.4, h: 5.2, from: [0, 0], to: [0.34, 4], names: ['room to the wall, m', 'push'], marksX: [0.1], marksY: [1, 2, 3] };
const on = onAxes(GRAPH);

// The hand of an arm that wants to stay at its place, and a ball that comes near.
const visitor = (t: number): Spot => ({ x: track(t, [[1, 0.75], [3.6, 0.12], [5, 0.12], [7.4, 0.75]]), y: 0.02 });
const DODGE: [number, number][] = [];
for (let i = 0, x = 0.1, y = 0; i < 450; i++) {
  const { pull, push } = feel(x, y, { x: 0.1, y: 0 }, [{ ...visitor(i * 0.02), hx: 0.02, hy: 0.02 }], 0.1);
  x += clamp(pull[0] + push[0], -2, 2) * 0.006;
  y += clamp(pull[1] + push[1], -2, 2) * 0.006;
  DODGE.push([x, y]);
}

export default defineLesson({
  symbols: {
    P: { name: 'push', color: 'force', digits: 1 },
    k: { name: 'strength', color: 'player', digits: 2 },
    d: { name: 'room to wall', color: 'signal', unit: 'm', digits: 2 },
    r: { name: 'reach', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'A robot can find its way without a plan, like a ball that rolls downhill. The {goal:goal} is the lowest place, and every wall is a hill.',
      alt: 'A green landscape that slopes down to a green goal, with a blue hill in the way. A ball rolls down, bends around the hill and stops at the goal.',
      seconds: 9,
      still: 4,
      draw(p, t) {
        OPEN.draw(p);
        OPEN.ball(p, ROLL, t - 0.6);
        const [gx, gy] = OPEN.spot(GOAL.x, GOAL.y), [wx, wy] = OPEN.spot(0.42, 0.2);
        p.label('goal: lowest', gx, gy + 0.5, 'goal', 'up');
        p.label('wall: a hill', wx, wy + 0.4, 'signal', 'up');
      },
    },
    {
      say: 'The robot does this with arrows. The goal {goal:pulls}, the walls {force:push}. It adds them up and drives {velocity:that way}.',
      alt: 'From above, a rover drives past two blocks to a green goal. A green arrow pulls it to the goal, an orange one pushes it away from the nearest block, and the blue sum bends its way around them.',
      seconds: 10,
      still: 3.4,
      draw(p, t) {
        const m = 9.4, s = (t - 0.5) * 0.88, spot = ([x, y]: readonly [number, number]): [number, number] => [x * m, y * m - 0.2], here = at(PAST, s), next = at(PAST, s + 0.3), [x, y] = spot(here);
        const { pull, push } = feel(...here, END, BLOCKS, 0.08), a = 2.1, gx = pull[0] * a, gy = pull[1] * a, fx = push[0] * a, fy = push[1] * a, [ex, ey] = spot([END.x, END.y]);
        p.mat();
        p.disc(ex, ey, 0.8, { fill: 'white', thick: 0 });
        p.arc(ex, ey, 0.68, 0, 7, 'goal', { width: 0.24 });
        for (const b of BLOCKS) p.box(...spot([b.x, b.y]), 2 * b.hx * m, 2 * b.hy * m, { fill: 'sky', round: 0.12, thick: 0.25 });
        p.line(PAST.filter((_, i) => i * 0.02 <= s && i % 8 === 0).map(spot), 'velocity', { width: 0.1 });
        const yaw = Math.atan2(next[1] - here[1], next[0] - here[0]);
        roverAbove(p, x, y, Math.hypot(next[1] - here[1], next[0] - here[0]) > 0.003 ? yaw : 0, 1.25, { mood: 'happy' });
        if (Math.hypot(fx, fy) > 0.15) {
          p.line([[x + gx, y + gy], [x + gx + fx, y + gy + fy], [x + fx, y + fy]], 'white', { width: 0.07, dash: true });
          p.arrow(x, y, gx + fx, gy + fy, 'velocity', { width: 0.34 });
          p.arrow(x, y, fx, fy, 'force', { width: 0.26 });
          if (Math.hypot(fx, fy) > 0.7) p.label('push', x + fx, y + fy, 'force', fy > 0 ? 'up' : 'down');
        }
        p.arrow(x, y, gx, gy, 'goal', { width: 0.26 });
        if (Math.hypot(gx, gy) > 1) p.label('pull', x + gx, y + gy, 'goal', gy + 0.01 < 0 ? 'down' : 'up');
      },
    },
    {
      say: 'Far from a wall there is no {P:push}, close to it a huge one. Move the rover until the push is just as strong as the {goal:pull}.',
      alt: 'A rover drives towards a wall with the goal behind it. The green pull stays the same, the orange push grows quickly near the wall. A graph below shows the push for every distance, and the pull as a flat line.',
      seconds: 4,
      still: 2,
      drag: { d: { label: 'Room to the wall', min: 0.03, max: 0.28, value: 0.2, step: 0.002, at: ({ d, P }) => on(d, P) } },
      numbers: ({ d }) => { const room = Math.min(d, REACH); return { d, k: K, r: REACH, P: pushOf(room) }; },
      rule: 'Nothing at 0.25 m. At 0.08 m as much as the {goal:pull}. At 0.03 m almost four times as much.',
      draw(p, t, { d, P }) {
        const [wall] = on(0, 0), [x] = on(d, 0), y = 2.6, a = 1.45, sum = P - 1, trembling = Math.abs(sum) < 0.09;
        p.mat();
        p.box(wall - 0.32, y, 0.64, 3.4, { fill: 'sky', round: 0.1, thick: 0.25 });
        roverAbove(p, x + 0.75, y, Math.PI, 1.5, { mood: trembling ? 'worried' : 'calm' });
        p.arrow(x + 0.75, y + 1.05, -a, 0, 'goal', { width: 0.34 });
        p.arrow(x + 0.75, y - 1.05, P * a, 0, 'force', { width: 0.34 });
        p.label('pull', x + 0.8, y + 1.05, 'goal', 'right');
        if (P > 0) p.label(`push ${num(P, 1)}`, x + 0.6, y - 1.05, 'force', 'left');
        const graph = axes(p, GRAPH);
        graph.line([[0, 1], [0.34, 1]], 'goal', { width: 0.1 });
        graph.line(Array.from({ length: 80 }, (_, i): P => { const room = 0.0285 + (i / 79) * 0.3115; return [room, pushOf(room)]; }), 'force', { width: 0.11 });
        p.line([[x, on(0, 0)[1]], on(d, P)], 'signal', { width: 0.07, dash: true });
        if (trembling) p.spot(...on(0.084, 1), 0.7, (t * 0.75) % 1, 'danger');
        p.label(trembling ? 'they cancel: stuck' : sum < 0 ? 'it drives on' : 'pushed back', 3.4, 0.05, trembling ? 'danger' : 'signal', 'down');
      },
    },
    {
      say: 'In front of a wide wall the hill leaves a hollow. The ball rolls in and stays there. Engineers call it a {danger:local minimum}.',
      alt: 'The same landscape with a wide blue hill across the way. The ball rolls into a small hollow in front of the hill and stops, although the green goal behind the hill lies lower.',
      seconds: 9,
      still: 7,
      formula: 'P = k * (1 / d - 1 / r)',
      twice: 'Half the {d:room}: more than twice the {P:push}. Where it has eaten up the whole pull of 1, nothing moves.',
      numbers(_, t) {
        const [x, y] = at(CAUGHT, t - 0.4), room = Math.hypot(0.46 - x, Math.max(0, Math.abs(y) - 0.2)) - BODY, d = Math.min(REACH, room);
        return { d, k: K, r: REACH, P: pushOf(d) };
      },
      draw(p, t, { P, d }) {
        TRAP.draw(p);
        const [x, y] = TRAP.ball(p, CAUGHT, t - 0.4), a = 1.9, stuck = P > 0.97, [gx, gy] = TRAP.spot(GOAL.x, GOAL.y);
        p.arrow(x, y + 0.75, a, 0, 'goal', { width: 0.26 });
        p.arrow(x, y + 0.75, -P * a, 0, 'force', { width: 0.26 });
        const [wx] = TRAP.spot(0.46, 0), [tx, ty] = TRAP.spot(0.5, 0.2);
        if (d < REACH) p.measure([x + 0.42, y - 0.9], [Math.max(wx, x + 0.5), y - 0.9], `${num(d, 2)} m`, 'signal', { side: 'down' });
        if (stuck) p.label('stuck', x - 0.5, y - 0.1, 'danger', 'left');
        p.label('lower!', gx, gy + 0.4, 'goal', 'up');
        p.label(`strength ${num(K, 2)}`, tx + 0.4, ty + 0.2, 'player', 'up');
      },
    },
    {
      say: 'Robot arms dodge this way before they touch anything. In the game, watch both arrows: when they cancel, you must help.',
      alt: 'A robot arm holds its hand at a green ring. A big ball comes close, an orange arrow pushes the hand aside, and when the ball leaves, the green arrow pulls it back.',
      seconds: 9,
      still: 4.4,
      draw(p, t) {
        const m = 9, [hx, hy] = at(DODGE, t), v = visitor(t), hand: P = [hx * m - 0.6, hy * m + 0.4], home: P = [0.3, 0.4], foot: P = [-4.4, -4], shoulder: P = [-4.4, -0.6];
        const { pull, push } = feel(hx, hy, { x: 0.1, y: 0 }, [{ ...v, hx: 0.02, hy: 0.02 }], 0.1), size = Math.min(1.6, Math.hypot(...push));
        p.floor(-4);
        p.box(foot[0], -2.3, 1.5, 3.5, { fill: 'mint', round: 0.35 });
        p.arc(...home, 0.75, 0, 7, 'goal', { width: 0.16 });
        const dx = hand[0] - shoulder[0], dy = hand[1] - shoulder[1], long = Math.hypot(dx, dy), high = Math.sqrt(Math.max(0, 2.9 ** 2 - (long / 2) ** 2));
        arm(p, [shoulder, [shoulder[0] + dx / 2 - (dy / long) * high, shoulder[1] + dy / 2 + (dx / long) * high], hand], { width: 0.62 });
        p.disc(...hand, 0.5, { fill: 'brass' });
        const bx = v.x * m - 0.6 + 0.9, by = v.y * m + 0.4;
        p.bleed(() => {
          p.bar([bx + 0.3, by], [bx + 7, by - 1.6], 0.8, { fill: 'card' });
          p.disc(bx, by, 0.85, { fill: 'rose' });
        });
        if (size > 0.1) p.arrow(...(hand as [number, number]), push[0] * 1.6, push[1] * 1.6, 'force', { width: 0.3 });
        p.arrow(...(hand as [number, number]), pull[0] * 1.6, pull[1] * 1.6, 'goal', { width: 0.3 });
        p.fade(during(t, 2.8, 5.6), () => p.label('dodges', hand[0], hand[1] + 0.6, 'force', 'up'));
      },
    },
  ],
  live: {
    formula: 'P = k * (1 / d - 1 / r)',
    every: 0.3,
    say: ({ still, P }) => (still > 0 ? '{danger:Stuck}: pull and all pushes cancel.' : P > 0 ? 'Nearest wall only. The {goal:pull} is 1.' : 'No wall within 25 cm. The {goal:pull} is 1.'),
  },
  won: ({ stuck }) => (stuck > 0
    ? `Pull and push cancelled ${num(100 * stuck)} cm from the wall. Your extra push came from another side, so the arrows no longer added up to nothing, and the rover slid around.`
    : 'Your extra push bent the path in time, so pull and push never cancelled. A planner that sees the whole map would have found this path by itself.'),
});
