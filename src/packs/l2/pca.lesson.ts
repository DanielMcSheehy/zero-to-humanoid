import { DEG, arm, axes, clamp, defineLesson, ease, mix, noise, num, swing, track } from '@lesson';
import type { P, Pen } from '@lesson';

// Step 1: a flat key in space. Turned, its outline stays a polygon; its shadow is the same outline without the height.
type Turned = (x: number, y: number) => readonly [x: number, y: number, z: number];
const RING = Array.from({ length: 21 }, (_, i): P => [-1.9 + 1.05 * Math.cos((28 + (i / 20) * 304) * DEG), 1.05 * Math.sin((28 + (i / 20) * 304) * DEG)]);
const KEY: P[] = [...RING, [1.5, -0.35], [1.5, -0.95], [1.95, -0.95], [1.95, -0.35], [2.3, -0.35], [2.3, -1.15], [2.8, -1.15], [2.8, 0.42], [-0.9, 0.42]];
const HOLE = Array.from({ length: 16 }, (_, i): P => [-2.05 + 0.42 * Math.cos((i / 16) * Math.PI * 2), 0.42 * Math.sin((i / 16) * Math.PI * 2)]);
/** Lifts the key's long side by `up` and rolls it by `roll` around that side. */
const pose = (up: number, roll: number): Turned => (x, y) => [x * Math.cos(up) - y * Math.sin(roll) * Math.sin(up), y * Math.cos(roll), x * Math.sin(up) + y * Math.sin(roll) * Math.cos(up)];

// Step 2: two joints of an arm that move together, in degrees.
const STORY = Array.from({ length: 46 }, (_, i) => {
  const lift = 0.5 - 0.5 * Math.cos((i / 46) * Math.PI * 4);
  return { shoulder: 12 + 62 * lift + 3 * noise(i, 51), elbow: 20 + 92 * lift + 4.5 * noise(i, 52) };
});

// Steps 3 and 4: a long cloud around zero. `split` gives its spread along a direction and across it.
const LEAN = 28 * DEG;
const CLOUD = ((): P[] => {
  const raw = Array.from({ length: 34 }, (_, i): P => [2 * noise(i, 61), 0.62 * noise(i, 62)]).map(([a, b]): P => [clamp(a, -3.7, 3.7), clamp(b, -1.3, 1.3)]);
  const mx = raw.reduce((s, [a]) => s + a, 0) / raw.length, my = raw.reduce((s, [, b]) => s + b, 0) / raw.length;
  return raw.map(([a, b]): P => [(a - mx) * Math.cos(LEAN) - (b - my) * Math.sin(LEAN), (a - mx) * Math.sin(LEAN) + (b - my) * Math.cos(LEAN)]);
})();
const ALL = CLOUD.reduce((s, [x, y]) => s + x * x + y * y, 0);
const keptAt = (angle: number) => CLOUD.reduce((s, [x, y]) => s + (x * Math.cos(angle) + y * Math.sin(angle)) ** 2, 0) / ALL;
/** Where a dot throws its shadow on the line. */
function foot([x, y]: P, angle: number): P {
  const along = x * Math.cos(angle) + y * Math.sin(angle);
  return [along * Math.cos(angle), along * Math.sin(angle)];
}
const move = ([x, y]: P, dx: number, dy: number): P => [x + dx, y + dy];

/** A robot finger from the side. It starts out along `way`, and each of its three joints bends by `curl` to the right. */
function finger(p: Pen, x: number, y: number, way: number, curl: number, long: number): void {
  const points: P[] = [[x, y]];
  for (const part of [1.25, 0.95, 0.75]) {
    way -= curl;
    const [px, py] = points[points.length - 1];
    points.push([px + part * long * Math.cos(way), py + part * long * Math.sin(way)]);
  }
  arm(p, points, { width: 0.4 });
}

export default defineLesson({
  symbols: {
    r: { name: 'distance to dot', color: 'goal', digits: 1 },
    along: { name: 'along the line', color: 'signal', sign: 'a', digits: 1 },
    off: { name: 'lost across', color: 'danger', sign: 'b', digits: 1 },
    a: { name: 'along the ruler', color: 'signal', unit: '%', times: 100 },
    b: { name: 'across it', color: 'signal', unit: '%', times: 100 },
    c: { name: 'lost', color: 'danger', unit: '%', times: 100 },
    all: { name: 'whole spread', color: 'signal', unit: '%', times: 100 },
  },

  steps: [
    {
      say: 'A robot hand reports too many joint angles to follow. PCA keeps the direction in which they differ most, like the widest shadow of this key.',
      alt: 'A key turns in the light above a sheet of paper. Its shadow is first a tiny line, then a long stick, and at last, when it is widest, the whole shape of a key.',
      seconds: 9,
      still: 7.6,
      draw(p, t) {
        const up = track(t, [[1.4, 82], [3.2, 0], [8.2, 0], [9, 82]]) * DEG, roll = track(t, [[4.4, 86], [6.4, 0], [8.2, 0], [9, 86]]) * DEG, turned = pose(up, roll), top = 2.1, low = -3;
        p.floor(-1.1);
        p.shape([[-4.4, -1.4], [4.4, -1.4], [5.4, -4.7], [-5.4, -4.7]], { fill: 'white', thick: 0.06 });
        // The light comes straight from above.
        for (let i = -3; i <= 3; i++) p.line([[i * 1.1, 4.8], [i * 1.1, -1.3]], 'white', { width: 0.07, alpha: 0.8 });
        const seen = ([x, y]: P): P => { const [a, b, c] = turned(x, y); return [a, top + 0.95 * c + 0.3 * b]; };
        const shadow = ([x, y]: P): P => { const [a, b] = turned(x, y); return [a, low + 0.62 * b]; };
        const dark = (points: P[]) => { p.shape(points, { fill: 'signal', thick: 0 }); p.line([...points, points[0]], 'signal', { width: 0.1 }); };
        dark(KEY.map(shadow));
        p.shape(HOLE.map(shadow), { fill: 'white', thick: 0 });
        const points = KEY.map(seen);
        p.shape(points, { fill: 'brass', thick: 0.05 });
        p.line([...points, points[0]], '#a98a52', { width: 0.09 });
        p.shape(HOLE.map(seen), { fill: '#7d6638', thick: 0 });
        p.label(t < 1.8 ? 'a crumb?' : t < 3 ? '' : t < 4.8 ? 'a stick?' : t > 6.2 && t < 8.3 ? 'a key!' : '', 3.4, -2.1, t > 6 ? 'goal' : 'signal', 'right');
      },
    },
    {
      say: 'An arm with two joints gives two numbers. But when it lifts, they always change together, so all the dots lie along one line.',
      alt: 'A robot arm lifts and lowers. Next to it a chart of shoulder angle and elbow angle fills with dots. They all lie close to one slanted line.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const i = Math.min(STORY.length - 1, Math.floor((t / 7) * STORY.length)), lift = 0.5 - 0.5 * Math.cos((Math.min(t, 7) / 7) * Math.PI * 4), a = (12 + 62 * lift) * DEG, b = (20 + 92 * lift) * DEG;
        const shoulder: P = [-4.2, 0], elbow: P = [shoulder[0] + 1.7 * Math.cos(a), shoulder[1] + 1.7 * Math.sin(a)], hand: P = [elbow[0] + 1.3 * Math.cos(a + b), elbow[1] + 1.3 * Math.sin(a + b)];
        p.floor(-3.6);
        p.box(shoulder[0], -1.9, 1.5, 3.4, { fill: 'shell', round: 0.3 });
        arm(p, [shoulder, elbow, hand], { width: 0.5, grip: 0.3 });
        const graph = axes(p, { x: 2.6, y: 0.3, w: 6.4, h: 7.4, from: [0, 0], to: [90, 130], names: ['shoulder, °', 'elbow, °'], marksX: [20, 50], marksY: [40, 80, 120] });
        const line = ease(t, 6.2, 7.2);
        if (line > 0) graph.line([[4, 8.4], [mix(4, 82, line), mix(8.4, 124, line)]], 'goal', { width: 0.3, alpha: 0.45 });
        for (let k = 0; k <= i; k++) graph.dot(STORY[k].shoulder, STORY[k].elbow, 'signal', k === i ? 0.2 : 0.12);
      },
    },
    {
      say: 'So one new number is enough: how far along the line. Turn the line until the shadows of the dots spread as wide as they can.',
      alt: 'A slanted cloud of dots and a line through its middle, with a yellow knob. Every dot drops onto the line. A bar shows how much of the spread is kept and how much is lost.',
      seconds: 4,
      drag: { turn: { label: 'Direction', min: 0, max: 180, value: 105, step: 1, unit: '°', at: ({ turn }) => [-0.6 + 4.3 * Math.cos(turn * DEG), -0.5 + 4.3 * Math.sin(turn * DEG)] } },
      draw(p, t, { turn }) {
        const angle = turn * DEG, kept = keptAt(angle), x = -0.6, y = -0.5, best = kept > 0.985 * keptAt(LEAN + 1 * DEG), breath = 0.5 + 0.5 * Math.sin((t / 4) * Math.PI * 2);
        p.mat();
        p.line([[x - 4.3 * Math.cos(angle), y - 4.3 * Math.sin(angle)], [x + 4.3 * Math.cos(angle), y + 4.3 * Math.sin(angle)]], 'player', { width: 0.12 });
        for (const dot of CLOUD) p.line([move(dot, x, y), move(foot(dot, angle), x, y)], 'danger', { width: 0.06, alpha: 0.6 });
        for (const dot of CLOUD) p.disc(...move(dot, x, y), 0.15, { fill: 'white', thick: 0.03 });
        for (const dot of CLOUD) p.disc(...move(foot(dot, angle), x, y), 0.15 + 0.02 * breath, { fill: 'signal', thick: 0 });
        const low = -3.6, high = 7, split = low + high * kept, bar = 5.1;
        p.box(bar, low + high / 2, 0.8, high, { fill: 'danger', round: 0.08 });
        p.box(bar, low + (high * kept) / 2, 0.8, high * kept, { fill: best ? 'goal' : 'signal', round: 0.08, thick: 0 });
        p.label(`${num(100 * kept)} % kept`, bar - 0.4, split - 0.3, best ? 'goal' : 'signal', 'left');
      },
    },
    {
      say: 'The {r:distance} from the middle to a dot stays the same. The more of it lies {along:along the line}, the less is {off:lost across} it.',
      alt: 'One dot and a line that turns. The distance to the dot, the part along the line and the part across it make a triangle with a right angle. A column of squares shows that both parts always add up to 25.',
      seconds: 9,
      still: 6.4,
      formula: 'along^2 + off^2 = r^2',
      twice: 'Twice as far {along:along the line} counts four times. Dots far out decide where it points.',
      numbers: (_, t) => {
        const angle = track(t, [[0.6, 0], [2.6, 53.13], [4.4, 53.13], [6.2, 16.26], [7.8, 16.26], [9, 0]]) * DEG;
        return { r: 5, along: 5 * Math.cos(angle), off: 5 * Math.sin(angle), angle };
      },
      draw(p, _, { along, off, angle }) {
        const unit = 1.32, from: P = [-5, -2.6], lean = 60 * DEG - angle, dot: P = [from[0] + 5 * unit * Math.cos(60 * DEG), from[1] + 5 * unit * Math.sin(60 * DEG)], end: P = [from[0] + along * unit * Math.cos(lean), from[1] + along * unit * Math.sin(lean)];
        p.mat();
        p.line([from, [from[0] + 7.1 * Math.cos(lean), from[1] + 7.1 * Math.sin(lean)]], 'player', { width: 0.12 });
        p.line([from, dot], 'goal', { width: 0.14 });
        p.line([from, end], 'signal', { width: 0.26 });
        p.line([end, dot], 'danger', { width: 0.2 });
        p.disc(...from, 0.16, { fill: 'graphite' });
        p.disc(...dot, 0.28, { fill: 'white' });
        p.disc(...end, 0.24, { fill: 'signal' });
        p.label('5', (from[0] + dot[0]) / 2, (from[1] + dot[1]) / 2, 'goal', 'left');
        if (along < 4.98) p.label(num(along, 1), (from[0] + end[0]) / 2, (from[1] + end[1]) / 2, 'signal', 'down');
        if (off > 0.5) p.label(num(off, 1), (end[0] + dot[0]) / 2, (end[1] + dot[1]) / 2, 'danger', 'right');
        const low = -3.6, high = 7.2, share = (along * along) / 25, x = 4.3, split = low + high * share;
        p.box(x, low + high / 2, 1.7, high, { fill: 'danger', round: 0.1 });
        p.box(x, low + (high * share) / 2, 1.7, high * share, { fill: 'signal', round: 0.1, thick: 0 });
        p.text(num(along * along), x, low + (high * share) / 2, { size: 0.7, color: 'white' });
        if (share < 0.93) p.text(num(off * off), x, (split + low + high) / 2, { size: 0.7, color: 'white' });
        p.label('always 25', x, low + high + 0.1, 'goal');
      },
    },
    {
      say: 'The 15 joints of a hand bend together, so one new number tells most of it. The game needs two. Watch what is still lost.',
      alt: 'A robot hand closes and opens around a ball. Fifteen bars, one for every joint, rise and fall together. Below them a single green bar does the same.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const shut = swing(t, 6);
        p.floor(-3.8);
        p.box(-3.4, -2.9, 3.4, 1.7, { fill: 'shell', round: 0.3 });
        p.disc(-1.45, -0.55, 0.8, { fill: 'mint' });
        for (let i = 0; i < 4; i++) finger(p, -4.7 + 0.6 * i, -1.9, 90 * DEG, (3 + 28 * shut) * DEG, 1.2 - 0.05 * Math.abs(i - 1.5));
        finger(p, -2.2, -2.5, 8 * DEG, (-3 - 26 * shut) * DEG, 0.75);
        p.box(2.9, 1.1, 5.6, 4.6, { fill: 'white', round: 0.25 });
        for (let i = 0; i < 15; i++) {
          const high = Math.max(0.12, 0.5 + 2.6 * (0.55 + 0.45 * Math.abs(noise(i, 71) % 1)) * shut + 0.16 * noise(i, 72) * Math.sin(t * 2 + i));
          p.box(0.55 + i * 0.336, -0.9 + high / 2, 0.24, high, { fill: 'signal', round: 0.05, thick: 0 });
        }
        p.label('15 joints', 2.9, 3.5, 'signal');
        p.box(2.9, -2.4, 5.6, 0.8, { fill: 'white', round: 0.25 });
        p.box(0.4 + (5 * (0.06 + 0.94 * shut)) / 2, -2.4, 5 * (0.06 + 0.94 * shut), 0.4, { fill: 'goal', round: 0.1, thick: 0 });
        p.label('1 number: how closed', 2.9, -3, 'goal', 'down');
      },
    },
  ],

  live: {
    formula: 'a + b + c = all',
    say: ({ stage }) => (stage === 1 ? 'Rolling moves spread from lost to across. Along stays.' : 'More along the ruler means less in the other two.'),
  },
  won: ({ fish, rocket }) => `Your two shadows kept {a:${num(100 * fish)} %} and {a:${num(100 * rocket)} %} of the spread. A point needs three numbers, but two good directions were enough to see the picture.`,
});
