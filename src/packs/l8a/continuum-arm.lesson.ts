import { clamp, cross, DEG, defineLesson, ease, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

/** Points along an arm that bends evenly: first half by `a`, second half by `b`. Every half is a piece of a circle. */
function curve(root: P, half: number, a: number, b: number, n = 14): [number, number][] {
  const points: [number, number][] = [[root[0], root[1]]];
  let angle = 0;
  for (const bend of [a, b]) for (let i = 0; i < n; i++) {
    const [x, y] = points[points.length - 1], way = angle + bend / n / 2;
    points.push([x + (half / n) * Math.cos(way), y + (half / n) * Math.sin(way)]);
    angle += bend / n;
  }
  return points;
}
/** The arm of the game: sky, then mint, with a brass tip. */
function trunk(p: Pen, points: readonly P[], width = 0.62): void {
  const n = points.length - 1, tip = points[n];
  for (let i = 0; i < n; i++) p.bar(points[i], points[i + 1], width, { fill: i < n / 2 ? 'sky' : 'mint', thick: 0.05 });
  for (let i = 1; i < n; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i + 1], d = Math.hypot(bx - ax, by - ay) / (width * 0.42), nx = -(by - ay) / d, ny = (bx - ax) / d, [x, y] = points[i];
    p.line([[x - nx, y - ny], [x + nx, y + ny]], 'graphite', { width: 0.07, alpha: 0.55 });
  }
  p.disc(...tip, width * 0.56, { fill: 'brass' });
}
function cart(p: Pen, [x, y]: P): void {
  p.bleed(() => {
    p.box(x - 1.4, y, 2.6, 1.7, { fill: 'shell', round: 0.3 });
    p.box(x - 0.1, y, 0.36, 1.1, { fill: 'graphite', round: 0.1 });
  });
}
function post(p: Pen, [x, y]: P, r: number): void {
  p.disc(x, y, r, { fill: 'steel' });
  p.disc(x, y, r * 0.45, { fill: 'graphite', thick: 0 });
}
function goal(p: Pen, [x, y]: P, t: number, r = 0.5): void {
  p.fade(0.3, () => p.disc(x, y, r, { fill: 'goal', thick: 0 }));
  p.spot(x, y, r, (t * 0.7) % 1, 'goal');
}

// A pipe that runs level and then turns up around C.
const C: P = [-0.7, 2.2], R = 4.5, GAP = 0.85, LEVEL = 5.4;
/** The middle of the pipe, `s` along it. */
function pipeAt(s: number, side = 0): P {
  const turn = clamp((s - LEVEL) / R, 0, Math.PI / 2), r = R + side, up = Math.max(0, s - LEVEL - (R * Math.PI) / 2);
  return [C[0] + Math.min(0, s - LEVEL) + r * Math.sin(turn), C[1] - r * Math.cos(turn) + up];
}
const END = LEVEL + (R * Math.PI) / 2 + 0.6;
function pipe(p: Pen, t: number): void {
  p.mat();
  p.bleed(() => {
    for (const side of [-GAP, GAP]) p.line(Array.from({ length: 41 }, (_, i) => pipeAt((i / 40) * (END + 1.1) - 1, side)), 'graphite', { width: 0.34 });
  });
  goal(p, pipeAt(END), t);
}
/** A stiff link is stuck when its end touches the outer wall. */
const STUCK = C[0] + Math.sqrt((R + GAP - 0.5) ** 2 - R * R);

// The two halves of the arm in the drag step.
const ROOT: P = [-4.3, -2.6], HALF = 4.3, FIRST = 50 * DEG, POST: P = [1.05, -2.1], SPOT: P = [2.75, -2.1];
const tipOf = (b: number) => curve(ROOT, HALF, FIRST, b).at(-1)!;

export default defineLesson({
  symbols: {
    h: { name: 'tip points', color: 'goal', unit: '°', times: 1 / DEG },
    a: { name: 'first bend', color: 'signal', unit: '°', times: 1 / DEG }, b: { name: 'second bend', color: 'player', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'Somebody must check this {goal:spot} deep inside an engine, around a corner. An arm with an elbow has stiff links, and they get stuck.',
      alt: 'A robot arm with straight links pushes into a curved pipe. The end of its link hits the wall at the corner and cannot go on.',
      seconds: 9, still: 6,
      draw(p, t) {
        pipe(p, t);
        const x = track(t, [[0, -3.4], [0.6, -3.4], [3.4, STUCK], [4, STUCK - 0.5], [4.5, STUCK], [5.1, STUCK - 0.5], [5.6, STUCK], [7.6, STUCK], [9, -3.4]]), y = C[1] - R;
        p.bleed(() => {
          p.bar([x - 9, y], [x - 4.2, y], 0.62, { fill: 'sky' });
          p.bar([x - 4.2, y], [x, y], 0.62, { fill: 'sky' });
          p.disc(x - 4.2, y, 0.42, { fill: 'graphite' });
        });
        p.disc(x, y, 0.34, { fill: 'brass' });
        cross(p, STUCK, y + 1.75, t - 3.4);
      },
    },
    {
      say: 'A continuum arm has no elbow. It bends a little everywhere, like a trunk, so its body follows the corner.',
      alt: 'An arm like an elephant trunk slides into the same pipe, curves along with it and reaches the green spot.',
      seconds: 10, still: 7,
      draw(p, t) {
        pipe(p, t);
        const tip = track(t, [[0, 2], [0.6, 2], [6, END], [8.4, END], [10, 2]]), n = 56;
        p.bleed(() => trunk(p, Array.from({ length: n + 1 }, (_, i) => pipeAt(tip - 16 * (1 - i / n)))));
        p.arc(...C, R, -90 * DEG, 0, 'signal', { width: 0.08, dash: true });
        p.label('piece of a circle', C[0] + 2.2, C[1] - 1.6, 'signal', 'up');
        tick(p, C[0] + 1.4, C[1] + 1.4, t - 6.2, 0.8);
      },
    },
    {
      say: 'Two cables run along the body. {force:Pull} one, and every slice tilts a little. Many small tilts make one smooth bend.',
      alt: 'A row of discs with a cable above and one below. The upper cable is pulled, all discs tilt a little, and the row curls up into an arc.',
      seconds: 9, still: 4.5,
      draw(p, t) {
        p.floor(-4.2);
        const a = 72 * DEG * ease(t, 1, 4) * (1 - ease(t, 6.4, 8.4)), n = 11, long = 8.4, c = 0.85, root: P = [-3.9, -1.6], points = curve(root, long / 2, a / 2, a / 2, n);
        const rib = (i: number, side: number): P => [points[i][0] - side * c * Math.sin((a * i) / (2 * n)), points[i][1] + side * c * Math.cos((a * i) / (2 * n))], all = points.map((_, i) => i);
        const drawn = c * a; // the upper cable is this much shorter
        cart(p, [root[0] - 0.25, root[1]]);
        p.line(points, 'sky', { width: 0.5 });
        p.line(all.map((i) => rib(i, -1)), 'graphite', { width: 0.12 });
        p.line(all.map((i) => rib(i, 1)), 'force', { width: 0.16 });
        for (const i of all) if (i % 2 === 0) p.bar(rib(i, -1.12), rib(i, 1.12), 0.26, { fill: 'steel' });
        if (drawn > 0.2) {
          p.arrow(root[0] - 0.1, root[1] + c + 0.55, -1.8 * drawn, 0, 'force', { width: 0.3 });
          p.label('cable pulled', root[0] + 0.1, root[1] + c + 1.3, 'force', 'up');
        }
      },
    },
    {
      say: 'Each half has its own cables. Drag the {b:second bend}. Add up both bends, and you know where the {h:tip points}.',
      alt: 'The first half of the arm curves up. A yellow knob on the tip bends the second half, so that the arm can hook over a post to a green spot.',
      drag: { b: { label: 'Second bend', min: -150 * DEG, max: 50 * DEG, value: 20 * DEG, step: 5 * DEG, at: ({ b }) => tipOf(b) } },
      numbers: ({ b }) => ({ a: FIRST, b, h: FIRST + b }),
      formula: 'h = a + b', twice: 'Twice both bends: the tip turns twice as far. Opposite bends cancel, and the tip is level.',
      seconds: 10, still: 1,
      draw(p, t, { a, b, h }) {
        const points = curve(ROOT, HALF, a, b), [x, y] = points.at(-1)!, there = Math.hypot(x - SPOT[0], y - SPOT[1]) < 0.75;
        p.floor(-4.2);
        post(p, POST, 0.75);
        goal(p, SPOT, t, 0.6);
        cart(p, ROOT);
        trunk(p, points);
        p.arrow(x + 0.62 * Math.cos(h), y + 0.62 * Math.sin(h), 1.35 * Math.cos(h), 1.35 * Math.sin(h), 'goal', { width: 0.26 });
        p.label(`${num(a / DEG)}°`, points[8][0] - 0.4, points[8][1] + 0.3, 'signal', 'left');
        p.label(`${num(b / DEG)}°`, points[20][0], points[20][1] + 0.5, 'player', 'up');
        if (there) tick(p, 4.8, -0.6, 1, 0.8);
      },
    },
    {
      say: 'Doctors look into people like this, too, without a big cut. In the game, think which way the {h:tip} must point each time.',
      alt: 'The arm waits, curling slowly, in front of a post and a pocket above it. First the spot behind the post glows, then the one in the pocket.',
      seconds: 10, still: 2.5,
      draw(p, t) {
        const low: P = [2.9, -2], high: P = [3.5, 1.6], first = t < 5;
        p.floor(-4.2);
        p.box(4.65, high[1], 0.3, 2.3, { fill: 'steel', round: 0.1 });
        for (const side of [-1, 1]) p.box(3.7, high[1] + side * 1.05, 2.2, 0.28, { fill: 'steel', round: 0.1 });
        post(p, [1.4, -2], 0.75);
        goal(p, first ? low : high, t, 0.6);
        cart(p, [-5, -2]);
        trunk(p, curve([-5, -2], 2.45, 24 * DEG * Math.sin((t / 5) * 2 * Math.PI), -30 * DEG * Math.sin((t / 5) * 2 * Math.PI)));
        p.label(first ? '1: behind the post' : '2: into the pocket', -1.6, 2.6, 'goal', 'up');
      },
    },
  ],
  live: { formula: 'h = a + b', say: ({ h }) => (Math.abs(h) < 15 * DEG ? 'The {h:tip} points level.' : Math.abs(h) > 90 * DEG ? `The {h:tip} points ${h < 0 ? 'down' : 'up'} and back.` : `The {h:tip} points ${h < 0 ? 'down' : 'up'}.`) },
  won: ({ a, b, h, hook }) => `{a:${num(a / DEG)}°} and {b:${num(b / DEG)}°} add up to {h:${num(h / DEG)}°}: the bends cancelled, so the tip looked level into the pocket. Behind the post they left it pointing {h:${num(Math.abs(hook) / DEG)}° ${hook < 0 ? 'down' : 'up'}}.`,
});
