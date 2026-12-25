import { DEG, clamp, crate, cross, defineLesson, during, ease, mix, motor, num, swing, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { link, meet } from './l8a-parallel-lesson.ts';

// The arm of the game, in metres: motors HALF left and right of the middle, short cranks, long bars.
const HALF = 0.07, CRANK = 0.2, BAR = 0.28;
const elbow = (side: number, lean: number): P => [side * HALF + CRANK * Math.sin(lean), CRANK * Math.cos(lean)];
const handAt = (l: number, r: number): P => meet(elbow(-1, l), elbow(1, r), BAR, BAR);
/** How far a crank must lean to the right for a hand at `x`, `y`. Both elbows point outwards. */
function leanFor(side: number, [x, y]: P): number {
  const dx = x - side * HALF, d = Math.hypot(dx, y);
  return Math.atan2(dx, y) + side * Math.acos((CRANK * CRANK + d * d - BAR * BAR) / (2 * CRANK * d));
}

const U = 13.6, FLOOR = -4.3; // units for one metre
interface Place { x?: number; y?: number; u?: number }
const placed = ({ x = 0, y = -2.6, u = U }: Place = {}) => ([a, b]: P): P => [x + a * u, y + b * u];

/** The five-bar arm, seen from the front. Angles in radians, as in the game. */
function fiveBar(p: Pen, l: number, r: number, place: Place = {}): { left: P; right: P; hand: P } {
  const on = placed(place), u = place.u ?? U, left = on(elbow(-1, l)), right = on(elbow(1, r)), hand = on(handAt(l, r)), [x, y] = on([0, 0]);
  p.box(x, (y + FLOOR) / 2 - 0.1, 0.3 * u, y - FLOOR + 0.3, { fill: 'shell', round: 0.3 });
  link(p, left, hand, 'steel', 0.019 * u);
  link(p, right, hand, 'steel', 0.019 * u);
  motor(p, ...on([-HALF, 0]), 0.046 * u, Math.PI / 2 - l);
  motor(p, ...on([HALF, 0]), 0.046 * u, Math.PI / 2 - r);
  link(p, on([-HALF, 0]), left, 'sky', 0.03 * u);
  link(p, on([HALF, 0]), right, 'mint', 0.03 * u);
  p.disc(...hand, 0.017 * u, { fill: 'brass', thick: 0.03 });
  return { left, right, hand };
}
/** All places as far from an elbow as the long bar reaches. */
const compass = (p: Pen, at: P, color: 'signal' | 'goal', from: number, to: number, alpha = 1) => p.arc(...at, BAR * U, from, to, color, { width: 0.08, alpha });
const deg = (a: number) => `${num(a / DEG)}°`;

/** Corners of the drawing in the first step, in metres from the middle of the motors. */
const STAR: P[] = [[-0.11, 0.27], [0.11, 0.27], [-0.08, 0.41], [0, 0.22], [0.08, 0.41], [-0.11, 0.27]];
/** `k` runs from 0 to 1 along the star. After every corner a heavy arm swings on: `shake` in metres. */
function pen(k: number, shake: number): P {
  const n = STAR.length - 1, i = Math.min(n - 1, Math.floor(k * n)), s = k * n - i, [a, b] = [STAR[i], STAR[i + 1]], swingOn = shake * Math.exp(-3 * s) * Math.sin(s * 24);
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [mix(a[0], b[0], s) - ((b[1] - a[1]) / d) * swingOn, mix(a[1], b[1], s) + ((b[0] - a[0]) / d) * swingOn];
}
const REST = 62 * DEG;

export default defineLesson({
  symbols: {
    W: { name: 'load', color: 'force', unit: 'N' },
    F: { name: 'one side holds', color: 'force', unit: 'N' },
    l: { name: 'left motor', color: 'player', unit: '°', times: 1 / DEG },
    r: { name: 'right motor', color: 'player', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'When a robot draws fast, a {danger:motor at its elbow} makes the arm swing on after every corner. With both motors on the base, the pen is crisp.',
      alt: 'An arm with a heavy motor at its elbow draws a star with wobbly lines. Then an arm with both motors on its base draws the same star with straight lines.',
      seconds: 10, still: 9.2,
      draw(p, t) {
        const good = t >= 5, k = clamp((good ? t - 5.3 : t - 0.3) / 3.8), on = placed({}), at = pen(k, good ? 0 : 0.022), steps = Math.ceil(k * 150);
        p.floor(FLOOR);
        p.line(STAR.map(on), 'white', { width: 0.34 });
        if (steps > 1) p.line(Array.from({ length: steps + 1 }, (_, i) => on(pen((k * i) / steps, good ? 0 : 0.022))), good ? 'goal' : 'danger', { width: 0.12 });
        if (good) fiveBar(p, leanFor(-1, at), leanFor(1, at));
        else {
          const base = on([-0.1, 0]), hand = on(at), knee = meet(base, hand, 0.24 * U, 0.24 * U);
          p.box(base[0], (base[1] + FLOOR) / 2 - 0.1, 1.9, base[1] - FLOOR + 0.3, { fill: 'shell', round: 0.3 });
          link(p, base, knee, 'sky', 0.5);
          link(p, knee, hand, 'sky', 0.4);
          motor(p, ...base, 0.62, Math.atan2(knee[1] - base[1], knee[0] - base[0]));
          motor(p, ...knee, 0.62, Math.atan2(hand[1] - knee[1], hand[0] - knee[0]));
          p.disc(...hand, 0.23, { fill: 'brass', thick: 0.03 });
          p.label('heavy', knee[0] - 0.7, knee[1], 'danger', 'left');
        }
        if (good) tick(p, 4.6, 3.4, t - 9.1, 0.6);
        else cross(p, 4.6, 3.4, t - 4.1, 0.6);
      },
    },
    {
      say: 'Two motors, four bars and one hand form a closed loop. Let one motor {goal:rest}: its elbow stands still, and the hand swings around it.',
      alt: 'The left crank stands still while the right motor turns. The hand runs along a circle around the resting left elbow, like a compass. Then the two motors swap roles.',
      seconds: 10, still: 2.6,
      draw(p, t) {
        const second = t >= 5, s = swing(t % 5, 5), move = REST - 58 * DEG * s, [l, r] = second ? [-move, REST] : [-REST, move];
        p.floor(FLOOR);
        const { left, right, hand } = fiveBar(p, l, r), rests = second ? right : left, at = Math.atan2(hand[1] - rests[1], hand[0] - rests[0]);
        p.fade(during(t % 5, 0.1, 4.9), () => {
          compass(p, rests, 'goal', second ? 78 * DEG : 18 * DEG, second ? 162 * DEG : 102 * DEG);
          p.line([rests, hand], 'goal', { width: 0.1, dash: true });
          p.spot(...rests, 0.8, (t * 0.7) % 1, 'goal');
          p.label('rests', rests[0], rests[1] - 0.5, 'goal', 'down');
          p.twist(...placed()([second ? -HALF : HALF, 0]), 1.15, 90 * DEG - (second ? l : r) - 30 * DEG * Math.sign(Math.cos(at)), 60 * DEG * Math.sign(Math.cos(at)), 'velocity', { width: 0.2 });
        });
      },
    },
    {
      say: 'Turn both motors. Each elbow draws a circle with its long bar. The hand can only be where the {signal:two circles} cross.',
      alt: 'Two yellow knobs sit on the two elbows. A circle runs around each elbow, and the hand always sits where the two circles cross.',
      drag: {
        l: { label: 'Left motor', min: -80 * DEG, max: 5 * DEG, value: -70 * DEG, step: DEG, at: ({ l }) => placed()(elbow(-1, l)) },
        r: { label: 'Right motor', min: -5 * DEG, max: 80 * DEG, value: 25 * DEG, step: DEG, at: ({ r }) => placed()(elbow(1, r)) },
      },
      rule: 'Two motor angles give two elbows. The hand is 28 cm from both, and that is one single place.',
      draw(p, t, { l, r }) {
        p.floor(FLOOR);
        const { left, right, hand } = fiveBar(p, l, r);
        for (const at of [left, right]) {
          const way = Math.atan2(hand[1] - at[1], hand[0] - at[0]);
          p.bleed(() => compass(p, at, 'signal', way - 42 * DEG, way + 42 * DEG, 0.8));
        }
        p.spot(...hand, 0.6, (t * 0.7) % 1, 'goal');
        p.label('the hand', hand[0], hand[1] + 0.4, 'goal', 'up');
      },
    },
    {
      say: 'Now pull the {goal:hand} along the line, and watch the motors. Both must turn, and hardly ever by the same amount.',
      alt: 'A yellow knob on the hand slides along a straight level line. Two dials show how far each motor has turned, and they differ.',
      drag: { x: { label: 'Hand', min: -0.17, max: 0.17, value: -0.14, step: 0.005, unit: 'cm', times: 100, at: ({ x }) => placed()([x, 0.32]) } },
      numbers: ({ x }) => ({ l: leanFor(-1, [x, 0.32]), r: leanFor(1, [x, 0.32]) }),
      draw(p, _, { l, r }) {
        const on = placed(), mid = leanFor(1, [0, 0.32]);
        p.floor(FLOOR);
        p.line([on([-0.17, 0.32]), on([0.17, 0.32])], 'goal', { width: 0.16 });
        fiveBar(p, l, r);
        for (const [side, lean] of [[-1, l], [1, r]] as const) {
          const [x, y] = on([side * HALF, 0]), from = 90 * DEG - side * mid;
          p.line([[x, y], [x + 2.2 * Math.cos(from), y + 2.2 * Math.sin(from)]], 'signal', { width: 0.07, dash: true, alpha: 0.6 });
          p.twist(x, y, 1.75, from, side * mid - lean, 'signal', { width: 0.2 });
          p.label(`${lean - side * mid > 0 ? '+' : ''}${deg(lean - side * mid)}`, x + side * 1.1, y - 0.3, 'signal', side < 0 ? 'left' : 'right');
        }
      },
    },
    {
      say: 'In the middle, each side holds {F:half} the {W:load}, so two small motors can do the work. See which elbow rests when you play.',
      alt: 'The hand of the arm carries one box, then two. Two equal arrows, one at each long bar, always hold up half of the load each.',
      seconds: 9, still: 6.8,
      formula: 'F = W / 2', twice: 'Twice the {W:load}: twice as much for each side, but still only half of it.',
      numbers: (_, t) => {
        const W = t < 4.5 ? 10 : 20;
        return { W, F: W / 2 };
      },
      draw(p, t, { W, F }) {
        const y = 0.31 + 0.05 * swing(t, 4.5), l = leanFor(-1, [0, y]), r = leanFor(1, [0, y]);
        p.floor(FLOOR);
        const { hand } = fiveBar(p, l, r), drop = ease(t, 4.3, 4.9);
        p.box(hand[0], hand[1] + 0.32, 2.4, 0.22, { fill: 'steel' });
        crate(p, hand[0], hand[1] + 0.95, 1, '10 N');
        if (drop > 0) p.fade(drop, () => crate(p, hand[0], hand[1] + 1.98 + 0.7 * (1 - drop), 1, '10 N'));
        for (const side of [-1, 1]) {
          p.arrow(hand[0] + side * 1.75, hand[1] - 0.9, 0, 0.17 * F, 'force', { width: 0.3 });
          p.label(`${num(F)} N`, hand[0] + side * 2, hand[1] - 0.5, 'force', side < 0 ? 'left' : 'right');
        }
        p.arrow(hand[0] + 3.6, hand[1] + 2.3, 0, -0.17 * W, 'force', { width: 0.3 });
        p.label(`load ${num(W)} N`, hand[0] + 3.6, hand[1] + 2.35, 'force', 'up');
      },
    },
  ],
  live: {
    every: 0.3,
    say: ({ turns }) => ['Both motors rest, so the hand rests.', 'Right motor turns: the hand circles the {signal:left elbow}.', 'Left motor turns: the hand circles the {signal:right elbow}.', 'Both turn: both elbows move, and so do the circles.'][turns],
  },
  won: ({ by, faster, kg }) => `You took ${num(by)} s. The robot repeated your drawing about ${num(faster)} times faster, because both motors stay on the base and only ${num(1000 * kg)} grams of bars move.`,
});
