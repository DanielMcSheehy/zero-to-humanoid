import { DEG, clamp, defineLesson, during, ease, face, mix, num, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { arcPoints, polar, tyre } from './learn-l7a-wheels.ts';

const GAP = 0.16; // m between the wheels, as in the game
const LEFT = 'rose', RIGHT = 'sky'; // the ink of each wheel

interface Rolled { left?: number; right?: number; mood?: 'happy' | 'calm' | 'worried' }
/** The robot vacuum of the game from above, driving along x. `m` is one metre in the picture. */
function vacuum(p: Pen, x: number, y: number, turn: number, m: number, { left = 0, right = 0, mood = 'calm' }: Rolled = {}): void {
  p.at(x, y, { turn }, () => {
    p.disc(0, 0, 0.1 * m, { fill: 'shell' });
    p.disc(0, 0, 0.066 * m, { fill: 'mint', thick: 0 });
    tyre(p, 0, (GAP / 2) * m, 0.066 * m, { rolled: left, hub: LEFT });
    tyre(p, 0, (-GAP / 2) * m, 0.066 * m, { rolled: right, hub: RIGHT });
    p.at(0.062 * m, 0, { turn: -Math.PI / 2 }, () => face(p, 0, 0, 0.06 * m, mood));
  });
}
const ink = (p: Pen, points: readonly P[], color: string) => p.line(points, color, { width: 0.26 });

/** Where the robot is after `t` seconds, and how it points: straight on, then a curve to the left. */
const M = 13, FAST = 2.3, SLOW = 0.42, BEND = 2.4; // picture units, units per second, share of the left wheel, second when the curve starts
const HALF = (GAP / 2) * M, TURN = (FAST * (1 - SLOW)) / (2 * HALF), RADIUS = (HALF * (1 + SLOW)) / (1 - SLOW);
function drawn(t: number): { x: number; y: number; turn: number } {
  const straight = -4.3 + FAST * Math.min(t, BEND), a = Math.max(0, t - BEND) * TURN;
  return { x: straight + RADIUS * Math.sin(a), y: -2.7 + RADIUS * (1 - Math.cos(a)), turn: a };
}

export default defineLesson({
  symbols: {
    v_l: { name: 'left wheel', color: 'velocity', unit: 'm/s', digits: 2 },
    v_r: { name: 'right wheel', color: 'velocity', unit: 'm/s', digits: 2 },
    b: { name: 'gap between them', color: 'signal', unit: 'm', digits: 2 },
    w: { name: 'turning', sign: 'ω', color: 'velocity', unit: 'rad/s', digits: 1 },
  },

  steps: [
    {
      say: 'A robot vacuum has two driven wheels and no steering. At equal speeds it goes straight. When the left wheel slows down, it turns left.',
      alt: 'A round robot from above leaves a pink line with its left wheel and a blue line with its right wheel. They run straight, then both bend to the left.',
      seconds: 8,
      still: 6,
      draw(p, t) {
        const time = Math.min(t, 7.2), n = Math.ceil(time / 0.08) + 1, now = drawn(time), slow = time > BEND;
        p.mat();
        for (const [side, color] of [[1, LEFT], [-1, RIGHT]] as const) ink(p, Array.from({ length: n + 1 }, (_, i): P => {
          const { x, y, turn } = drawn((time * i) / n);
          return [x - side * HALF * Math.sin(turn), y + side * HALF * Math.cos(turn)];
        }), color);
        const right = FAST * time, left = right - Math.max(0, time - BEND) * FAST * (1 - SLOW);
        vacuum(p, now.x, now.y, now.turn, M, { left, right });
        for (const side of [1, -1]) {
          const [dx, dy] = polar(side > 0 && slow ? FAST * SLOW : FAST, now.turn), [ox, oy] = polar(side * (HALF + 0.5), now.turn + 90 * DEG);
          if (t < 7.2) p.arrow(now.x + ox, now.y + oy, dx * 0.8, dy * 0.8, 'velocity', { width: 0.26 });
        }
        p.label(slow ? 'left wheel slower' : 'same speed', slow ? -3.4 : 0, slow ? 3.4 : 3, 'velocity');
      },
    },
    {
      say: 'On this curve, both wheels start and arrive together. But the {velocity:outer} one has the longer distance to cover, so it must roll faster.',
      alt: 'The robot drives half a ring around a point. Then both ink lines are laid out straight, one under the other. The line of the outer wheel is much longer.',
      seconds: 10,
      still: 7.6,
      draw(p, t) {
        const c: P = [0, -0.9], a0 = 8 * DEG, a1 = 172 * DEG, inner = 1.5, outer = 3.85, a = mix(a0, a1, ease(t, 0.3, 4)), k = ease(t, 4.8, 6.4), sweep = a - a0, m = (outer - inner) / GAP;
        p.mat();
        // Every point of the ink moves from its place on the ring to its place on a straight line.
        for (const [r, color, y] of [[inner, LEFT, -3.5], [outer, RIGHT, -4.3]] as const) {
          const arc = arcPoints(c, r, a0, a);
          if (k > 0) p.line(arc, color, { width: 0.1, alpha: 0.5 });
          ink(p, arc.map(([x, y0], i): P => [mix(x, -5.5 + (1 - i / 40) * r * sweep, k), mix(y0, y, k)]), color);
        }
        const [ix, iy] = polar(inner, a), [ox, oy] = polar(outer, a);
        p.line([c, [c[0] + ox, c[1] + oy]], 'signal', { width: 0.07 });
        p.disc(...c, 0.2, { fill: 'signal' });
        vacuum(p, c[0] + (ix + ox) / 2, c[1] + (iy + oy) / 2, a + 90 * DEG, m, { left: inner * sweep, right: outer * sweep });
        if (t < 4.6) p.label('turning point', c[0], c[1] - 0.1, 'signal', 'down');
        p.fade(ease(t, 6.2, 6.7), () => {
          p.measure([-5.5 + inner * sweep, -3.5], [-5.5 + outer * sweep, -3.5], 'this much longer', 'velocity');
        });
      },
    },
    {
      say: 'The right wheel does 0.30 m/s. Pull the arrow of the {v_l:left wheel}. The bigger the {v_l:difference}, the faster the robot turns.',
      alt: 'A robot from above with a speed arrow at each wheel. A line through both arrow tips meets the axle line at the turning point. Blue dots show the path, and a ghost drives along it.',
      seconds: 3,
      still: 1.6,
      drag: { v_l: { label: 'Left wheel', min: -0.3, max: 0.3, value: 0.28, step: 0.01, at: ({ v_l }) => [LX, AXLE + v_l * TALL] } },
      numbers: ({ v_l }) => ({ v_r: 0.3, b: GAP, w: (0.3 - v_l) / GAP }),
      formula: 'w = (v_r - v_l) / b',
      twice: 'Twice the {v_l:difference}: twice the {w:turning}. No difference: no turning.',
      draw(p, t, { v_l, v_r, w }) {
        const ahead = (v_l + v_r) / 2, x0 = (LX + RX) / 2, m = SIZE;
        const place = (time: number): { x: number; y: number; a: number } => {
          const a = w * time, side = w < 1e-6 ? 0 : (ahead / w) * (1 - Math.cos(a)), on = w < 1e-6 ? ahead * time : (ahead / w) * Math.sin(a);
          return { x: x0 - side * m, y: AXLE + on * m, a };
        };
        p.mat();
        p.bleed(() => {
          for (let i = 1; i <= 24; i++) {
            const { x, y, a } = place(i * 0.1);
            if (a < 6.2) p.disc(x, y, 0.11, { fill: 'velocity', thick: 0 });
          }
          const { x, y, a } = place(clamp(t - 0.3, 0, 2.4));
          p.fade(0.45 * during(t, 0.2, 2.9) * clamp((3.4 - y) / 1.5) * clamp((x + 4.8) / 1.5), () => vacuum(p, x, y, a + 90 * DEG, m));
        });
        vacuum(p, x0, AXLE, 90 * DEG, m, { left: v_l * t * m, right: v_r * t * m });
        const pivot = w > 0.35 ? x0 - (ahead / w) * m : -99;
        if (pivot > -5.8) {
          p.line([[pivot, AXLE], [RX, AXLE]], 'signal', { width: 0.06 });
          p.line([[pivot, AXLE], [RX, AXLE + v_r * TALL]], 'signal', { width: 0.07, dash: true });
          p.disc(pivot, AXLE, 0.2, { fill: 'signal' });
        }
        p.arrow(LX, AXLE, 0, v_l * TALL, 'velocity', { width: 0.3 });
        p.arrow(RX, AXLE, 0, v_r * TALL, 'velocity', { width: 0.3 });
        p.measure([LX, -4.2], [RX, -4.2], `${num(GAP, 2)} m`, 'signal', { side: 'right' });
        p.label(`${num(w / DEG)}° each second`, -3.4, 4.1, 'velocity', 'up');
        if (pivot > -5.8) p.label('turning point', pivot, AXLE - 0.1, 'signal', 'down');
      },
    },
    {
      say: 'Warehouse robots drive like this under heavy shelves. When you play, look for the {signal:turning point}: you always circle around it.',
      alt: 'Three robots carry shelves. One drives straight, one circles around a point beside it, and one turns around a point right under itself.',
      seconds: 8,
      still: 3,
      draw(p, t) {
        const m = 10, spot = (x: number, y: number) => { p.disc(x, y, 0.16, { fill: 'signal' }); p.spot(x, y, 0.42, (t / 2) % 1, 'signal'); };
        const shelf = (x: number, y: number, turn: number) => {
          vacuum(p, x, y, turn, m);
          p.at(x, y, { turn }, () => {
            for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.disc(sx * 0.95, sy * 0.95, 0.15, { fill: 'steel' });
            p.fade(0.82, () => p.box(-0.42, 0, 1.15, 2.2, { fill: 'wood', round: 0.1, thick: 0.12 }));
            for (const sy of [-0.66, 0, 0.66]) p.box(-0.42, sy, 0.74, 0.5, { fill: sy ? 'mint' : 'rose', round: 0.06, thick: 0.06 });
          });
        };
        p.mat();
        const x = track(t, [[0, -4.2], [4, 4.2], [8, -4.2]]), a = (t / 8) * 360 * DEG, c: P = [-2.6, -1.8], r = 1.8;
        shelf(x, 3.3, 0);
        p.arc(...c, r, 0, 360 * DEG, 'velocity', { width: 0.07, dash: true, alpha: 0.7 });
        const [dx, dy] = polar(r, a);
        shelf(c[0] + dx, c[1] + dy, a + 90 * DEG);
        spot(...c);
        shelf(3.2, -1.8, a * 2);
        spot(3.2, -1.8);
        p.label('no turning point', x, 2.2, 'signal', 'down');
      },
    },
  ],

  live: {
    formula: 'w = (v_r - v_l) / b',
    say: ({ away, straight }) => (straight ? 'No difference: it drives straight on.' : Math.abs(away) < 0.005 ? 'It turns on the spot.' : `It circles a point ${num(Math.abs(away) * 100)} cm to its ${away > 0 ? 'left' : 'right'}.`),
  },
  won: ({ left, right, b }) => {
    const turned = (right - left) / b / DEG, ways = `Left wheel ${num(left, 2)} m, right wheel ${num(right, 2)} m.`;
    return Math.abs(turned) < 20 ? `${ways} Almost the same, so you point nearly the way you started: your turns to the left and to the right cancelled.`
      : `${ways} That difference, over {b:${num(b, 2)} m} between them, turned you ${num(Math.abs(turned))}° to the ${turned > 0 ? 'left' : 'right'} in all.`;
  },
});
/** The third picture: where the wheels are, one metre, and one metre per second. */
const LX = 0.9, RX = 4.1, AXLE = -1.6, SIZE = (RX - LX) / GAP, TALL = 9;
