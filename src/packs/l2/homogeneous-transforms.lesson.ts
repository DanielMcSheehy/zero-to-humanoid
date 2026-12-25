import { DEG, arm, cross, defineLesson, ease, elbow, num, swing, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { frame, table, turned } from './learn-l2-arm.ts';

const BLUE = '#8fb4de', SAND = '#edb77e'; // the turn and the shift part of the table, as on the board in the game

function cup(p: Pen, at: P, alpha = 1): void {
  p.fade(alpha, () => {
    p.disc(...at, 0.46, { fill: 'rose' });
    p.disc(...at, 0.3, { fill: '#8d6a6f', thick: 0 });
  });
}

/** A camera from above. It looks along `a`. */
function camera(p: Pen, at: P, a: number, size = 1): void {
  p.at(...at, { turn: a, scale: size }, () => {
    p.box(0.5, 0, 0.4, 0.55, { fill: 'graphite', round: 0.06 });
    p.box(0, 0, 0.9, 1.15, { fill: 'shell', round: 0.16 });
    p.disc(-0.05, 0, 0.16, { fill: 'mint', thick: 0.03 });
  });
}

/** What the camera sees, as a clear sheet with its own squares: x to the front, y to the left. */
function sheet(p: Pen, at: P, a: number, long: number, wide: readonly [number, number], alpha = 0.5): void {
  const on = (x: number, y: number) => turned(at, a, x, y), [low, high] = wide;
  p.area([on(0, low), on(long, low), on(long, high), on(0, high)], 'white', alpha);
  for (let x = 0; x <= long; x++) p.line([on(x, low), on(x, high)], 'white', { width: 0.05 });
  for (let y = low; y <= high; y++) p.line([on(0, y), on(long, y)], 'white', { width: 0.05 });
}

/** A walk from square to square, `k` from 0 to 1: first ahead, then to the left. */
function walk(p: Pen, at: P, a: number, [x, y]: P, k: number, color: 'signal' | 'danger' | 'goal'): [number, number] {
  const all = k * (x + y), ahead = Math.min(x, all), end = turned(at, a, ahead, all - ahead);
  p.line([at, turned(at, a, ahead, 0), end], color, { width: 0.14 });
  return end;
}

const REPORT: P = [4, 1], EYE: P = [0.5, 3.5], LOOKS = -60 * DEG, BASE: P = [-4.6, 0.8];

export default defineLesson({
  symbols: {
    x: { name: 'ahead', unit: 'cm', times: 100 }, y: { name: 'left', unit: 'cm', times: 100 },
    a: { name: 'turn', color: 'signal', unit: '°', times: 1 / DEG }, d: { name: 'shift', color: 'signal', unit: 'cm', times: 100 },
    X: { name: 'across', color: 'goal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'The camera reports a cup 4 ahead and 1 to the left. The arm goes 4 ahead and 1 to the left and misses, because it stands somewhere else.',
      alt: 'Seen from above, a camera in a corner and a robot arm in another. The arm walks four squares ahead and one to the left from its own place, and misses the cup.',
      seconds: 8, still: 6.6,
      draw(p, t) {
        const real = turned(EYE, LOOKS, ...REPORT), k = ease(t, 2.2, 5), all = 5 * k, ahead = Math.min(4, all), hand: P = [BASE[0] + Math.max(0.9, ahead), BASE[1] + all - ahead];
        p.mat();
        cup(p, real);
        camera(p, EYE, LOOKS, 1.25);
        if (t > 0.4) p.label('4 ahead, 1 left', EYE[0] - 0.9, EYE[1] + 0.2, 'signal', 'left');
        p.fade(ease(t, 2, 2.4), () => walk(p, BASE, 0, REPORT, k, 'danger'));
        arm(p, [BASE, elbow(BASE, hand, 2.3, -1), hand], { width: 0.5, grip: ease(t, 5, 5.6) });
        cross(p, hand[0] + 0.2, hand[1] - 1.5, t - 5.6, 0.55);
      },
    },
    {
      say: 'The camera\'s view is like a clear sheet with a cup drawn on it. {a:Turn} it the way the camera looks, {d:shift} it there, and it fits.',
      alt: 'A clear sheet with squares and a drawn cup lies at the arm. It turns the way the camera looks and slides to the camera. The drawn cup now covers the real one.',
      seconds: 9, still: 6.6,
      draw(p, t) {
        const a = LOOKS * ease(t, 1, 2.8), go = ease(t, 3.4, 5.4), dx = (EYE[0] - BASE[0]) * go, dy = (EYE[1] - BASE[1]) * go, at: P = [BASE[0] + dx, BASE[1] + dy], real = turned(EYE, LOOKS, ...REPORT);
        p.mat();
        cup(p, real);
        camera(p, EYE, LOOKS, 1.25);
        frame(p, BASE, 0, 1.1, false);
        sheet(p, at, a, 5, [-1, 2], 0.45);
        cup(p, turned(at, a, ...REPORT), 0.6);
        p.arrow(...BASE, dx, dy, 'signal', { width: 0.2, alpha: 0.85 });
        p.twist(...at, 1.75, 0, a, 'signal', { width: 0.2 });
        frame(p, at, a, 1.2);
        if (a < -0.3) p.label('1. turn', ...turned(at, a / 2, 2.1, 0), 'signal', 'right');
        if (go > 0.15) p.label('2. shift', BASE[0] + dx / 2, BASE[1] + dy / 2, 'signal', 'down');
        tick(p, real[0] + 1.2, real[1], t - 5.5, 0.55);
      },
    },
    {
      say: 'Turn the sheet onto the two cups. A wrong {a:turn} hurts most far away. A wrong {d:shift} is the same mistake everywhere.',
      alt: 'A sheet with a near and a far cup turns around the camera. Red lines show how far each drawn cup is from its real cup. The far one is always further off.',
      drag: { a: { label: 'Turn', min: -30 * DEG, max: 30 * DEG, value: -24 * DEG, step: DEG, at: ({ a }) => turned([-4.6, 0], a, 7.8, 0) } },
      draw(p, t, { a }) {
        const at: P = [-4.6, 0], TRUE = 12 * DEG, spots: P[] = [[2.5, 0.6], [6.3, -0.4]];
        p.mat();
        camera(p, at, TRUE, 1.2);
        for (const spot of spots) cup(p, turned(at, TRUE, ...spot));
        sheet(p, at, a, 7, [-1, 1], 0.4);
        p.line([turned(at, a, 7, 0), turned(at, a, 7.8, 0)], 'player', { width: 0.14 });
        for (const spot of spots) {
          const real = turned(at, TRUE, ...spot), drawn = turned(at, a, ...spot), off = Math.hypot(real[0] - drawn[0], real[1] - drawn[1]);
          cup(p, drawn, 0.65);
          if (off > 0.15) p.line([drawn, real], 'danger', { width: 0.12 + 0.03 * Math.sin(t * 5), dash: true });
          p.label(off < 0.15 ? 'fits' : `${num(5 * off)} cm off`, ...real, off < 0.15 ? 'goal' : 'danger', a < TRUE ? 'up' : 'down');
        }
        frame(p, at, a, 1.2, false);
      },
    },
    {
      say: 'One table holds both the {a:turn} and the {d:shift}. The last row is only there so that a single multiplication can do both at once.',
      alt: 'A sheet slides and turns on a grid. Below it, a table of four by four numbers with a blue turn part and a sand coloured shift part is multiplied by what the camera saw.',
      seconds: 9, still: 7,
      formula: 'X = cos(a) * x - sin(a) * y + d', twice: 'Twice the {d:shift} moves the result twice as far, whatever the {a:turn} is.',
      numbers(_, t) {
        const a = 50 * DEG * (ease(t, 3.6, 5.2) - ease(t, 8.4, 9)), d = 0.4 * (ease(t, 0.8, 2.4) - ease(t, 8.4, 9)), x = 0.4, y = 0.1;
        return { a, d, x, y, X: x * Math.cos(a) - y * Math.sin(a) + d };
      },
      draw(p, _, { a, d, x, y, X }) {
        const u = 10, zero: P = [-4.4, 0.75], at: P = [zero[0] + d * u, zero[1]], drawn = turned(at, a, x * u, y * u), c = Math.cos(a), s = Math.sin(a);
        p.mat();
        sheet(p, at, a, 4.4, [0, 1], 0.45);
        p.arrow(...zero, d * u, 0, 'signal', { width: 0.2 });
        frame(p, at, a, 1.1, false);
        cup(p, drawn, 0.9);
        p.measure([zero[0], 0], [drawn[0], 0], `${num(100 * X)} cm`, 'goal', { side: 'down' });
        p.line([drawn, [drawn[0], 0]], 'goal', { width: 0.06, dash: true });
        const how = { size: 0.42, h: 0.75 } as const, rows = [[c, -s, 0, 100 * d], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
        table(p, -2.7, -2.95, rows.map((row, r) => row.map((v, k) => (r < 2 && k < 2 ? num(v, 2) : num(v)))), { ...how, w: 1.12, tint: (r, k) => (r === 3 ? undefined : k === 3 ? SAND : BLUE) });
        table(p, 1.7, -2.95, [[num(100 * x)], [num(100 * y)], ['0'], ['1']], { ...how, w: 0.95 });
        p.text('=', 3.05, -2.95, { size: 0.7 });
        table(p, 4.4, -2.95, [[num(100 * X)], [num(100 * (x * s + y * c))], ['0'], ['1']], { ...how, w: 0.95, tint: (r) => (r === 0 ? 'goal' : undefined) });
      },
    },
    {
      say: 'Robots chain these tables. When the neck turns, only its table changes. In the game, a scout reports a ball: look where it stands and faces.',
      alt: 'From above: an arrow from the base to the neck, one from the neck to the camera and one from the camera to a cup. The neck turns, and the camera swings with it.',
      seconds: 8, still: 1.6,
      rule: 'Neighbours must match: base to neck, times neck to camera, times camera to cup, gives base to cup.',
      draw(p, t) {
        const nod = (swing(t, 8) - 0.5) * 60 * DEG, base: P = [-4.6, -3.2], neck: P = [0.2, 2.6], eye = turned(neck, nod, 2.2, -1.4), looks = nod - 65 * DEG, target: P = [2.6, -3.1];
        p.mat();
        p.bar(neck, eye, 0.3, { fill: 'steel' });
        p.disc(...neck, 0.62, { fill: 'mint' });
        cup(p, target);
        p.disc(...base, 0.7, { fill: 'sky' });
        camera(p, eye, looks, 1.1);
        for (const [a, b] of [[base, neck], [neck, eye], [eye, target]] as const) {
          const dx = b[0] - a[0], dy = b[1] - a[1], k = 1 - 0.2 / Math.hypot(dx, dy);
          p.arrow(a[0], a[1], dx * k, dy * k, 'signal', { width: 0.17 });
        }
        p.arrow(base[0], base[1], (target[0] - base[0]) * 0.92, (target[1] - base[1]) * 0.92, 'goal', { width: 0.2 });
        frame(p, neck, nod, 1.1, false);
        p.label('base to neck', -2.5, 0, 'signal', 'left');
        p.label('neck to camera', ...turned(neck, nod, 1.2, -0.5), 'signal', 'up');
        p.label('camera to cup', (eye[0] + target[0]) / 2, (eye[1] + target[1]) / 2 - 0.3, 'signal', 'right');
        p.label('base to cup', -1, -3.2, 'goal', 'down');
      },
    },
  ],
  live: {
    formula: 'X = cos(a) * x - sin(a) * y + d',
    say: ({ shown, p, q }) => (shown ? 'That is how far across the ball is, from the arm.' : `This is the scout itself. The ball: ${way(p, q)}.`),
  },
  won: ({ d1, a1, p1, q1, X1 }) => `The scout stood {d:${num(100 * d1)} cm} across and was turned by {a:${num(a1)}°}. So its "${way(p1, q1)}" was {X:${num(100 * X1)} cm} across from the arm, where you put the lid.`,
});

/** A report in the words of the game. */
function way(x: number, y: number): string {
  return `${num(x)} ahead, ${num(Math.abs(y))} ${y > 0 ? 'left' : 'right'}`;
}
