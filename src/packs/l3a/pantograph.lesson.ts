import { clamp, DEG, defineLesson, ease, mix, num, robot, swing, TAU } from '@lesson';
import type { P, Pen } from '@lesson';
import { along, anchor, joint, link, polar } from './learn-l3a-linkages.ts';

const K = 2.5, BAR = 0.4; // as in the game: the big end goes 2.5 times as far; long bars in metres
const LONG = 5.2; // a long bar in the pictures

/** A star like the one in the game, around 0, 0. Point 10 is point 0 again. */
const STAR: P[] = Array.from({ length: 11 }, (_, i) => polar(i % 2 ? 0.44 : 1, (90 - 36 * i) * DEG));
/** The place after `k` points of the star, 0 to 10. */
function onStar(k: number): P {
  const i = Math.min(9, Math.floor(k));
  return along(STAR[i], STAR[i + 1], k - i);
}
/** The outline up to `k` points, moved and scaled into the picture. */
const outline = ([x, y]: P, size: number, k = 10): P[] => [...STAR.slice(0, Math.floor(k) + 1), onStar(k)].map(([u, w]): P => [x + size * u, y + size * w]);

interface Arms { small: P; top: P; low: P; high: P }
/** The joints for a fixed pin, a place of the big end and a scale. */
function arms(post: P, big: P, k = K): Arms {
  const top = joint(big, post, LONG);
  return { small: along(post, big, 1 / k), top, low: along(post, top, 1 / k), high: along(top, big, 1 / k) };
}
function drawArms(p: Pen, post: P, big: P, { small, top, low, high }: Arms): void {
  anchor(p, post, 0.5);
  link(p, low, small, 'brass');
  link(p, high, small, 'brass');
  link(p, post, top);
  link(p, top, big);
  for (const at of [low, high]) p.disc(...at, 0.12, { fill: 'graphite', thick: 0.02 });
}

export default defineLesson({
  symbols: {
    d: { name: 'small move', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    D: { name: 'big move', color: 'velocity', unit: 'cm', times: 100, digits: 1 },
    L: { name: 'long bar', unit: 'cm', times: 100 },
    s: { name: 'short bar', unit: 'cm', times: 100 },
  },

  steps: [
    {
      say: 'Some robot legs turn a motor\'s small motion into a big step. Four bars can do that: the robot draws a {signal:small star}, they draw a {velocity:big star}.',
      alt: 'A robot moves the inner joint of four hinged bars along a small star. The outer end of the bars draws the same star at the same time, much bigger.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const post: P = [-5.1, -1.8], centre: P = [2.7, 0.4], k = 10 * clamp((t - 0.4) / 6.8), at = onStar(k), big: P = [centre[0] + 1.9 * at[0], centre[1] + 1.9 * at[1]], pose = arms(post, big), small = along(post, centre, 1 / K);
        p.floor(-4.5);
        p.line(outline(centre, 1.9, k), 'velocity', { width: 0.2 });
        p.box(-5.1, -3.5, 0.6, 2.2, { fill: 'iron' });
        robot(p, -1.3, -4.5, { size: 3.1, mood: 'happy', look: 0.2, left: pose.small });
        p.line(outline(small, 1.9 / K, k), 'signal', { width: 0.13 });
        drawArms(p, post, big, pose);
        p.disc(...big, 0.24, { fill: 'velocity' });
        p.disc(...pose.small, 0.24, { fill: 'graphite' });
      },
    },
    {
      say: 'Opposite bars are equally long, so they always stay {goal:parallel}. This keeps the fixed pin, the small end and the big end on one line.',
      alt: 'The bars swing about. The four inner joints always form a leaning rectangle with parallel sides. A dashed line from the fixed pin through the small end always meets the big end.',
      seconds: 7,
      still: 2.2,
      draw(p, t) {
        const post: P = [-4.7, -3.1], a = (t / 7) * TAU, big: P = [2.2 + 2.4 * Math.cos(a), -0.4 + 2 * Math.sin(a)], pose = arms(post, big), { small, top, low, high } = pose;
        p.mat();
        p.area([low, top, high, small], 'goal', 0.4);
        p.line([post, big], 'signal', { width: 0.12, dash: true });
        drawArms(p, post, big, pose);
        for (const [from, to, n] of [[low, top, 1], [small, high, 1], [low, small, 2], [top, high, 2]] as const) {
          const turn = Math.atan2(to[1] - from[1], to[0] - from[0]), [x, y] = along(from, to, 0.5);
          p.at(x, y, { turn }, () => { for (let i = 0; i < n; i++) p.line([[i * 0.22 - 0.15, 0.17], [i * 0.22, 0], [i * 0.22 - 0.15, -0.17]], 'goal', { width: 0.09 }); });
        }
        p.disc(...small, 0.24, { fill: 'signal' });
        p.disc(...big, 0.24, { fill: 'velocity' });
        p.label('fixed pin', post[0], post[1] - 0.7, 'signal', 'down');
        p.label('small end', ...small, 'signal', 'down');
        p.label('big end', ...big, 'velocity', 'right');
      },
    },
    {
      say: 'Lead the small end round the star. Both ends turn every corner together, but the {D:big end} has much further to go.',
      alt: 'Two stars, a small one and one 2.5 times as big. A yellow knob on the small star leads the inner joint of the bars, and the outer end follows on the big star.',
      seconds: 4,
      still: 2,
      drag: { way: { label: 'Way round the star', min: 0, max: 1, value: 0.02, step: 0.005, unit: '%', times: 100, at: ({ way }) => { const [x, y] = onStar(10 * way); return [-1.6 + 0.82 * x, -1.7 + 0.82 * y]; } } },
      draw(p, t, { way }) {
        const post: P = [-4.6, -2.9], small: P = [-1.6, -1.7], centre: P = [post[0] + K * (small[0] - post[0]), post[1] + K * (small[1] - post[1])];
        const k = 10 * way, at = onStar(k), size = 0.82 * K, big: P = [centre[0] + size * at[0], centre[1] + size * at[1]], pose = arms(post, big);
        p.mat();
        p.line([post, big], 'white', { width: 0.07, dash: true });
        for (const [c, r] of [[small, 0.82], [centre, size]] as const) p.line(outline(c, r), 'white', { width: 0.1 });
        p.line(outline(small, 0.82, k), 'signal', { width: 0.17 });
        p.line(outline(centre, size, k), 'velocity', { width: 0.22 });
        drawArms(p, post, big, pose);
        p.disc(...big, 0.28, { fill: 'velocity' });
        p.spot(...big, 0.5, (t * 0.75) % 1, 'velocity');
      },
    },
    {
      say: 'The bars make two triangles of the same shape, one {goal:2.5 times} as big, and so are its moves. With shorter brass bars it is 4 times.',
      alt: 'The fixed pin, the inner joint and the small end form a triangle inside a bigger triangle of the same shape. The joint then slides along the bar, and the big move grows from 2.5 to 4 times the small one.',
      seconds: 9,
      still: 2.6,
      formula: 'D = L / s * d',
      twice: 'Twice the {d:small move}: twice the {D:big move}. Half the short bar: twice as big again.',
      numbers: (_, t) => {
        const s = mix(0.16, 0.1, ease(t, 4, 5.2) - ease(t, 8.3, 9)), d = 0.04;
        return { L: BAR, s, d, D: (BAR / s) * d };
      },
      draw(p, t, { s, D }) {
        // The hand always makes the same small move of 4 cm to the right; one centimetre is 0.13 units, as for the bars.
        const unit = LONG / BAR, ratio = BAR / s, post: P = [-4.9, -2.6], move = ease(t % 4.5, 1, 2.2) * (1 - ease(t % 4.5, 3.4, 4)), from: P = [post[0] + 2.35 * (K / ratio) + 0.2, post[1] + 1.05 * (K / ratio)];
        const small: P = [from[0] + 0.04 * unit * move, from[1]], big = along(post, small, ratio), start = along(post, from, ratio), pose = arms(post, big, ratio);
        p.mat();
        p.area([post, pose.top, big], 'velocity', 0.28);
        p.area([post, pose.low, small], 'signal', 0.4);
        drawArms(p, post, big, pose);
        p.disc(...small, 0.22, { fill: 'signal' });
        p.disc(...big, 0.24, { fill: 'velocity' });
        p.arrow(from[0], from[1] - 0.7, 0.04 * unit, 0, 'signal', { width: 0.24 });
        p.arrow(start[0], start[1] - 0.8, D * unit, 0, 'velocity', { width: 0.3 });
        p.label('4 cm', from[0] + 0.26, from[1] - 0.9, 'signal', 'down');
        p.label(`${num(100 * D)} cm`, start[0] + (D * unit) / 2, start[1] - 1, 'velocity', 'down');
        const [mx, my] = along(post, pose.low, 0.5);
        p.label(`s ${num(100 * s)}`, mx - 0.1, my, 'signal', 'left');
        p.label(`L ${num(100 * BAR)}`, ...along(pose.top, big, 0.5), 'velocity', 'right');
      },
    },
    {
      say: 'Swap the ends, and moves and shaking both get smaller. Surgical robots do this by computer. In the game, watch reach and shaking.',
      alt: 'A robot leads the big end along a line and its hand shakes a lot. A round window shows the small end: it follows the same line with a much smaller shake.',
      seconds: 7,
      still: 6,
      draw(p, t) {
        const post: P = [-5, -3.2], k = clamp((t - 0.3) / 6), way = (u: number): P => {
          const shake = 0.23 * Math.sin(u * 61) + 0.14 * Math.sin(u * 97 + 1);
          return [mix(0.4, 3.9, u), 1.4 * Math.sin(u * 5) * 0.8 - 0.4 + shake];
        };
        const big = way(k), pose = arms(post, big), trace = Array.from({ length: Math.max(2, Math.ceil(k * 160)) }, (_, i): P => way(Math.min(k, i / 160)));
        p.floor(-4.5);
        p.box(-5, -4, 0.6, 1.2, { fill: 'iron' });
        p.line(trace, 'velocity', { width: 0.13 });
        p.line(trace.map((at) => along(post, at, 1 / K)), 'signal', { width: 0.1 });
        drawArms(p, post, big, pose);
        robot(p, 4.6, -4.5, { size: 3.6, mood: 'worried', look: -0.6, left: big });
        p.disc(...pose.small, 0.18, { fill: 'signal' });
        p.label('hand shakes', 2.8, 2.6 + 0.1 * swing(t, 2), 'velocity', 'up');
        p.label('small end: calm', -1.8, -3.5, 'signal', 'down');
      },
    },
  ],

  live: {
    formula: 'D = L / s * d',
    say: ({ s, shake }) => `Your hand shakes ${num(1000 * shake)} mm, the pen {D:${num((400 * shake) / s)} mm}.`,
  },
  won: ({ big, tiny, shake }) => `Short bars of ${num(100 * big)} cm made every move {D:${num(0.4 / big, 1)} times} as big: enough reach for the big star. For the tiny one you took ${num(100 * tiny)} cm, so the pen only shook {D:${num((400 * shake) / tiny)} mm}.`,
});
