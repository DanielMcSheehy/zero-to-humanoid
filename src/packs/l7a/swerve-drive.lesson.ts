import { DEG, TAU, beam, clamp, cross, defineLesson, during, ease, head, mix, num, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { polar, tyre } from './learn-l7a-wheels.ts';

const DRIVE = 0.3, ARM = 0.062, REACH = ARM * Math.SQRT2; // m/s and m, as in the game: top speed, and from the middle to a wheel
const WHEELS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const INK = ['rose', 'sky', 'mint', 'brass'] as const;

/** The camera robot from above, looking along x. `aim` turns each wheel, in the picture's own directions. */
function dolly(p: Pen, x: number, y: number, turn: number, m: number, aim: (i: number) => number, rolled = 0): void {
  p.box(x, y, 0.15 * m, 0.15 * m, { fill: 'shell', turn, round: 0.03 * m });
  WHEELS.forEach(([sx, sy], i) => {
    const [ox, oy] = turned(sx * ARM * m, sy * ARM * m, turn);
    tyre(p, x + ox, y + oy, 0.056 * m, { turn: aim(i), rolled, wide: 0.02 * m, hub: INK[i] });
  });
  p.at(x, y, { turn }, () => {
    p.box(0.004 * m, 0, 0.05 * m, 0.04 * m, { fill: 'graphite', round: 0.008 * m, thick: 0.06 });
    p.box(0.038 * m, 0, 0.022 * m, 0.028 * m, { fill: 'sky', round: 0.005 * m, thick: 0.04 });
  });
}
const turned = (x: number, y: number, a: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
/** Speed of a wheel that sits at `x, y` from the middle: what the turning adds. */
const swirl = (x: number, y: number, w: number): [number, number] => [-w * y, w * x];

/** The big robot of the pictures 2 and 3: one metre, one metre per second, and the wheels' places. */
const M = 27, V = 6.6, MIDDLE: P = [-0.9, -0.6], AT = WHEELS.map(([sx, sy]): P => [MIDDLE[0] + sx * ARM * M, MIDDLE[1] + sy * ARM * M]);
/** All four wheels with their arrows: the drive, then the turn on its tip, then the sum. */
function pulls(p: Pen, w: number, drive: number, k: { drive: number; turn: number; sum: number }, rolled: number): void {
  const sums = WHEELS.map(([sx, sy]): P => { const [tx, ty] = swirl(sx * ARM, sy * ARM, w); return [drive + tx, ty]; });
  dolly(p, ...MIDDLE, 0, M, (i) => Math.atan2(sums[i][1], sums[i][0]), rolled);
  WHEELS.forEach(([sx, sy], i) => {
    const [x, y] = AT[i], [tx, ty] = swirl(sx * ARM, sy * ARM, w), [vx, vy] = sums[i];
    p.arrow(x, y, vx * V, vy * V, 'velocity', { width: 0.36, alpha: k.sum });
    p.arrow(x, y, drive * V, 0, 'signal', { width: 0.17, alpha: k.drive });
    p.arrow(x + drive * V, y, tx * V, ty * V, 'player', { width: 0.2, alpha: k.turn });
  });
}

export default defineLesson({
  symbols: {
    u: { name: 'turn part', color: 'player', unit: 'm/s', digits: 2 },
    w: { name: 'turning', sign: 'ω', color: 'player', unit: 'rad/s', digits: 1 },
    r: { name: 'middle to wheel', unit: 'm', digits: 3 },
  },

  steps: [
    {
      say: 'On swerve wheels, a robot can drive straight on and spin at the same time, which no car can do. Look at the line that each {velocity:wheel} draws.',
      alt: 'From above: the middle of a robot moves along a straight line while the robot turns. Each of its four wheels draws a looping curve of its own colour and always points along it.',
      seconds: 9,
      still: 7.5,
      draw(p, t) {
        const m = 21, time = clamp(t - 0.3, 0, 8), x0 = -3.7, speed = 7.4 / 8, w = (1.5 * TAU) / 8, x = x0 + speed * time, a = w * time, n = 60;
        const wheel = (i: number, at: number): P => { const [ox, oy] = turned(WHEELS[i][0] * ARM * m, WHEELS[i][1] * ARM * m, w * at); return [x0 + speed * at + ox, oy]; };
        p.mat();
        if (time > 0.05) WHEELS.forEach((_, i) => p.line(Array.from({ length: n + 1 }, (_, k) => wheel(i, (time * k) / n)), INK[i], { width: 0.17 }));
        p.line([[x0, 0], [5, 0]], 'white', { width: 0.08, dash: true });
        dolly(p, x, 0, a, m, (i) => { const [ax, ay] = wheel(i, time), [bx, by] = wheel(i, time + 0.01); return Math.atan2(by - ay, bx - ax); }, time * 2);
        p.arrow(x, 0, 1.9, 0, 'velocity', { width: 0.3 });
        p.label('the middle goes straight', 0, -3.2, 'velocity', 'down');
      },
    },
    {
      say: 'Take the move apart. {signal:Driving} gives all wheels the same arrow, {w:turning} gives each its own. Laid tip to tail, they say where to {velocity:roll}.',
      alt: 'A robot from above. First four equal arrows, then four arrows in a ring, then both joined tip to tail. The sum is a different arrow at every wheel, and each wheel turns to follow it.',
      seconds: 10,
      still: 8.4,
      draw(p, t) {
        const drive = (ease(t, 0.3, 1) - ease(t, 2.9, 3.3) + ease(t, 5.6, 6.2)) * DRIVE, turn = (ease(t, 3.4, 4.1)) * 2;
        p.mat();
        pulls(p, turn, drive, { drive: 1, turn: 1, sum: ease(t, 6.8, 7.4) }, t);
        const part = t < 3.1 ? 0 : t < 5.6 ? 1 : 2;
        if (part === 1) p.arc(...MIDDLE, REACH * M, 0, TAU, 'player', { width: 0.06, dash: true });
        p.label(['only driving', 'only turning', 'both together'][part], MIDDLE[0], 3.7, (['signal', 'player', 'velocity'] as const)[part], 'up');
      },
    },
    {
      say: 'Now you {w:turn} the robot while it drives on. Every wheel gets another direction and another {velocity:speed}.',
      alt: 'The same robot with a yellow knob on a ring around it. Turning it left or right makes the yellow arrows longer, and all four wheels swing round to their own direction.',
      seconds: 3,
      still: 1.5,
      drag: { w: { label: 'Turning', min: -2, max: 2, value: 0, step: 0.1, at: ({ w }) => { const [x, y] = polar(RING, 90 * DEG + w * 32 * DEG); return [MIDDLE[0] + x, MIDDLE[1] + y]; } } },
      numbers: ({ w }) => ({ r: REACH, u: w * REACH }),
      formula: 'u = w * r',
      twice: 'Twice the {w:turning}: twice the {u:turn part}. The driving part stays the same.',
      draw(p, t, { w }) {
        p.mat();
        p.arc(...MIDDLE, RING, 20 * DEG, 160 * DEG, 'white', { width: 0.1, alpha: 0.7 });
        if (Math.abs(w) > 0.05) p.arc(...MIDDLE, RING, 90 * DEG, 90 * DEG + w * 32 * DEG, 'player', { width: 0.2 });
        pulls(p, w, DRIVE, { drive: 1, turn: 1, sum: 1 }, t * 2);
        p.line([[...MIDDLE], AT[2]], 'player', { width: 0.08, dash: true });
        const speeds = WHEELS.map(([sx, sy]) => { const [tx, ty] = swirl(sx * ARM, sy * ARM, w); return Math.hypot(DRIVE + tx, ty); });
        for (const i of [0, 1]) p.label(`${num(speeds[i], 2)} m/s`, 4.4, AT[i][1], 'velocity', i ? 'down' : 'up');
      },
    },
    {
      say: 'A camera robot needs both, to drive past a star and keep looking at it. In the game, turn {goal:while} you drive.',
      alt: 'A robot drives past a star with a small screen showing its picture. First it never turns, and the star slides out of the picture. Then it turns along, and the star stays in the middle.',
      seconds: 10,
      still: 8.2,
      draw(p, t) {
        const second = t >= 5, s = second ? t - 5 : t, m = 14, x = mix(-3.4, 3.4, ease(s, 0.3, 4.6)), y = -3.3, star: P = [0, 0.3];
        const bearing = Math.atan2(star[1] - y, star[0] - x), first = Math.atan2(star[1] - y, star[0] + 3.4), look = second ? bearing : first, off = Math.atan2(Math.sin(bearing - look), Math.cos(bearing - look));
        const seen = Math.abs(off) < 20 * DEG, rate = second ? 0.35 * during(s, 0.6, 4.4, 0.8) : 0;
        p.mat();
        p.bleed(() => beam(p, x, y, look, 5, 40 * DEG, seen ? 'goal' : 'danger', 0.3));
        p.disc(...star, 0.75, { fill: 'shell' });
        head(p, star[0], star[1], 0.8, seen ? 'happy' : 'worried');
        dolly(p, x, y, look, m, (i) => { const [ox, oy] = turned(WHEELS[i][0], WHEELS[i][1], look), [tx, ty] = swirl(ox, oy, -rate); return Math.atan2(ty, 1 + tx); }, x);
        // What the camera sees: to the left of its line of sight is left in the picture.
        p.box(0, 3.05, 5, 3.1, { fill: 'graphite', round: 0.25 });
        p.box(0, 3.05, 4.5, 2.6, { fill: seen ? '#cfe3d6' : '#e8d3d6', round: 0.1, thick: 0 });
        const px = (-off / (20 * DEG)) * 2.1;
        p.window(0, 3.05, 1.3, () => { if (Math.abs(px) < 3) head(p, px, 2.85, 1.5, seen ? 'happy' : 'worried'); });
        p.label(second ? 'drive and turn' : 'only drive', -4.4, 3.2, second ? 'goal' : 'danger', 'up');
        if (second) tick(p, 4, 3.1, s - 3.6, 0.6);
        else cross(p, 4, 3.1, seen || s < 1 ? 0 : s - 2.4, 0.6);
      },
    },
  ],

  live: {
    formula: 'u = w * r',
    say: ({ slow, fast }) => (fast < 0.02 ? 'All four wheels stand still.' : fast - slow < 0.02 ? 'No turning: all wheels roll alike.' : `Slowest wheel {velocity:${num(slow, 2)}}, fastest {velocity:${num(fast, 2)} m/s}.`),
  },
  won: ({ way, turned: deg, far, near }) => `You drove ${num(way, 1)} m and turned ${num(deg)}° on the way. At one moment, one wheel rolled {velocity:${num(far, 2)} m/s} and another only {velocity:${num(near, 2)}}: each did its own share.`,
});
const RING = 3.9;
