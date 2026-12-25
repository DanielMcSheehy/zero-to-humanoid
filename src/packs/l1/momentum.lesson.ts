import { clamp, defineLesson, ease, head, mix, num, rover, track, wheel } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

const AXLE = 0.34, DECK = 0.86, BLOCK = 0.62; // wheels, top of a cart, height of a 1 kg block

interface Look { fill: Paint; block: Paint; roll?: number; mood?: 'happy' | 'calm' | 'worried' | 'dizzy' }
/** A cart on rails with one block for every kilo, as in the game. x is its middle, y the rail. */
function cart(p: Pen, x: number, y: number, kg: number, { fill, block, roll = x, mood }: Look): void {
  for (const side of [-0.7, 0.7]) wheel(p, x + side, y + AXLE, AXLE, -roll / AXLE);
  p.box(x, y + DECK - 0.17, 2.4, 0.34, { fill, round: 0.12 });
  for (let i = 0; i < kg; i++) p.box(x - (mood ? 0.35 : 0), y + DECK + BLOCK * (i + 0.5), 1.2, BLOCK - 0.06, { fill: block, round: 0.1 });
  if (mood) head(p, x + 0.65, y + DECK + 0.55, 0.85, mood);
}
const RUNAWAY: Look = { fill: 'rose', block: 'stone' }, OTHER: Look = { fill: 'sky', block: 'brass' };

const STEP = 2.3; // length of the speed arrow of one block at 0.5 m/s

export default defineLesson({
  symbols: {
    m: { name: 'mass', unit: 'kg' },
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 2 },
    p: { name: 'momentum', color: 'signal', unit: 'kg·m/s', digits: 1 },
  },
  steps: [
    {
      say: 'A loaded robot is harder to stop than an empty one at the same {v:speed}. When these two meet head on, the heavy cart pushes the light one back.',
      alt: 'A cart with four blocks and a cart with one block and a robot head roll towards each other at the same speed. They stick together and move on the way of the heavy cart.',
      seconds: 5.5,
      still: 3.4,
      draw(p, t) {
        // 4 kg against 1 kg at 0.5 m/s: together (2 - 0.5) / 5 = 0.3 m/s.
        const y = -3.6, bump = 2, unit = 3.6, size = 1.4, before = Math.min(0, t - bump) * 0.5 * unit, after = Math.max(0, t - bump) * 0.3 * unit;
        const a = -2.1 + before + after, b = 1.33 - before + after, hit = t > bump;
        p.floor(y);
        p.bleed(() => {
          p.at(a, y, { scale: size }, () => cart(p, 0, 0, 4, { ...RUNAWAY, roll: a / size }));
          p.at(b, y, { scale: size }, () => cart(p, 0, 0, 1, { ...OTHER, roll: b / size, mood: hit ? 'dizzy' : 'worried' }));
        });
        if (hit) {
          p.spot(a + 1.7, y + 1, 1.2, clamp((t - bump) * 2), 'white');
          p.arrow(a - 0.5, 2.1, 1.2, 0, 'velocity', { width: 0.32 });
          p.label('0.3 m/s, both', a + 0.1, 2.3, 'velocity', 'up');
        } else {
          p.arrow(Math.max(a, -5.7), 2.1, 2, 0, 'velocity', { width: 0.32 });
          p.arrow(Math.min(b, 5.7), 2.1, -2, 0, 'velocity', { width: 0.32 });
          p.label('0.5 m/s', Math.max(a, -5.7) + 1, 2.3, 'velocity', 'up');
          p.label('0.5 m/s', Math.min(b, 5.7) - 1, 2.3, 'velocity', 'up');
        }
      },
    },
    {
      say: 'Every kilogram has a {v:speed} arrow of its own. Laid end to end, the arrows give the {p:momentum}. Load the cart and watch it grow.',
      alt: 'A rolling cart with blocks. Each block has a blue speed arrow. Below, the blue arrows are laid end to end, and a dark arrow as long as all of them shows the momentum.',
      seconds: 5,
      still: 4,
      drag: { m: { label: 'Load', min: 1, max: 4, value: 1, step: 1, unit: 'kg', at: ({ m }) => [-3.2, -0.55 + DECK + BLOCK * m] } },
      numbers: ({ m }) => ({ v: 0.5, p: 0.5 * m }),
      formula: 'm * v = p',
      twice: 'Twice the {m:mass}, or twice the {v:speed}: twice the {p:momentum}.',
      draw(p, t, { m, p: momentum }) {
        const rail = -0.55, x = -3.2;
        p.floor(rail);
        p.bleed(() => { for (let i = -5; i < 7; i++) p.box(i * 1.5 - ((t * 2) % 1.5), rail - 0.13, 0.5, 0.14, { fill: 'white', thick: 0, round: 0.04 }); });
        cart(p, x, rail, m, { ...RUNAWAY, roll: t * 2 });
        for (let i = 0; i < m; i++) {
          const k = ease(t, 0.5 + 0.4 * i, 1.4 + 0.4 * i), at: P = [mix(x + 0.7, -4.7 + STEP * i, k), mix(rail + DECK + BLOCK * (i + 0.5), -2.3, k)];
          p.arrow(x + 0.7, rail + DECK + BLOCK * (i + 0.5), STEP - 0.05, 0, 'velocity', { width: 0.26, alpha: k > 0 ? 0.35 : 1 });
          if (k > 0) p.arrow(...at, STEP - 0.05, 0, 'velocity', { width: 0.26 });
        }
        p.label('0.5 m/s for each', x + 0.7 + STEP, rail + DECK + BLOCK * m - 0.3, 'velocity', 'right');
        const long = STEP * clamp((t - 1) / 0.4, 0, m);
        p.arrow(-4.7, -3.3, long, 0, 'signal', { width: 0.44 });
        if (long > 0) p.label(`${num(momentum, 1)} kg·m/s`, -4.7 + Math.max(1.5, long / 2), -3.6, 'signal', 'down');
      },
    },
    {
      say: 'Here is the bump in slow motion. What one cart {p:loses}, the other one gets, so their arrows together always reach the same line.',
      alt: 'Two carts squeeze a spring between them. Below, one momentum arrow shrinks while the other turns round. Laid end to end, their tip always stays on the same line.',
      seconds: 8,
      still: 6.8,
      draw(p, t) {
        // 3 kg at 0.8 m/s against 1 kg at -1.2 m/s: 2.4 - 1.2 = 1.2, shared at 0.3 m/s.
        const k = ease(t, 2, 5.4), a = mix(2.4, 0.9, k), b = 1.2 - a, unit = 2.2, y = 0.5, from = -3.2;
        const squeeze = track(t, [[0, 1.5], [2, 0.95], [4.6, 0.3], [5.4, 0.3]]), drift = Math.max(0, t - 5.4) * 0.3;
        const xa = -1.5 - squeeze / 2 - 0.25 + drift, xb = 1.1 + squeeze / 2 + drift;
        p.floor(y);
        p.box(xa + 1.35, y + 0.68, 0.24, 0.5, { fill: 'graphite', round: 0.06 });
        p.box(xb - 1.35, y + 0.68, 0.24, 0.5, { fill: 'graphite', round: 0.06 });
        const gap = xb - xa - 2.94, n = 6;
        if (squeeze < 0.96) p.line(Array.from({ length: n + 1 }, (_, i): P => [xa + 1.47 + (gap * i) / n, y + 0.68 + (i % 2 ? 0.18 : -0.18)]), '#7c869b', { width: 0.1 });
        cart(p, xa, y, 3, { ...RUNAWAY, roll: xa });
        cart(p, xb, y, 1, { ...OTHER, roll: xb, mood: k > 0.1 ? 'dizzy' : 'worried' });
        const push = Math.sin(Math.PI * k) * 1.5;
        if (push > 0.1) {
          const middle = (xa + xb) / 2;
          p.arrow(middle - 0.15, y + 3.3, -push, 0, 'force', { width: 0.28 });
          p.arrow(middle + 0.15, y + 3.3, push, 0, 'force', { width: 0.28 });
          p.label('equal pushes', middle, y + 3.5, 'force', 'up');
        }
        p.line([[from, -0.4], [from, -4.7]], 'white', { width: 0.07 });
        p.line([[from + 1.2 * unit, -0.4], [from + 1.2 * unit, -4.7]], 'goal', { width: 0.09, dash: true });
        p.arrow(from, -1.1, a * unit, 0, 'signal', { width: 0.34 });
        p.arrow(from + a * unit, -2.4, b * unit, 0, 'signal', { width: 0.34 });
        p.arrow(from, -3.8, 1.2 * unit, 0, 'goal', { width: 0.44 });
        p.label('3 kg', from, -1.1, 'signal', 'left');
        p.label('1 kg', from, -2.4, 'signal', 'left');
        p.label('sum', from, -3.8, 'goal', 'left');
        p.label(num(a, 1), 2.6, -1.1, 'signal', 'right');
        p.label(b > 0 ? `+${num(b, 1)}` : num(b, 1), 2.6, -2.4, 'signal', 'right');
        p.label('1.2 kg·m/s', 2.6, -3.8, 'goal', 'right');
      },
    },
    {
      say: 'Two rovers brake with the same force from the same speed. The loaded one rolls further. In the game, stop each runaway with equal {p:momentum}.',
      alt: 'Two rovers brake with the same force. The empty one stops early. The loaded one has three times the momentum and stops just in front of a row of cups.',
      seconds: 7,
      still: 5.6,
      draw(p, t) {
        // The brakes take the same momentum each second, so three times the mass needs three times the time.
        const start = 1, light = 1.2, speed = 2.3;
        const run = (stop: number) => {
          const s = clamp(t - start, 0, stop);
          return { x: -4.6 + speed * (Math.min(t, start) + s - (s * s) / (2 * stop)), left: 1 - s / stop };
        };
        p.floor(-3.9);
        p.box(0, 0.38, 12, 0.24, { fill: 'steel', round: 0.08 });
        for (const [y, kg, stop] of [[0.5, 1, light], [-3.9, 3, 3 * light]] as const) {
          const { x, left } = run(stop), braking = t > start && left > 0;
          rover(p, x, y, { size: 2.2, mood: left > 0 ? (kg > 1 && t > 2.4 ? 'worried' : 'calm') : 'happy' });
          if (kg > 1) for (let i = 0; i < 2; i++) p.box(x + 0.05, y + 2.1 + 0.56 * i, 1.1, 0.5, { fill: 'stone', round: 0.08 });
          if (braking) {
            p.arrow(x - 0.95, y + 0.75, -1.1, 0, 'force', { width: 0.24 });
            p.label('brakes', x - 1.5, y + 0.95, 'force', 'up');
          }
          p.arrow(x + 1.2, y + 1.1, kg * left * 0.85, 0, 'signal', { width: 0.34 });
          for (let i = 0; i < 3; i++) p.shape([[4.5 + 0.42 * i, y + 0.7], [4.6 + 0.42 * i, y], [4.8 + 0.42 * i, y], [4.9 + 0.42 * i, y + 0.7]], { fill: 'mint', thick: 0.04 });
        }
        if (t > start) {
          p.label('1 kg', -4.9, 0, 'signal', 'down');
          p.label('3 kg', -4.9, -4.3, 'signal', 'down');
        }
      },
    },
  ],
  live: { formula: 'm * v = p', say: ({ kg, speed }) => `Yours. The runaway: ${num(kg)} kg at {v:${num(speed, 2)} m/s}.` },
  won: ({ m, v, p, kg, speed, need }) => `Your ${m} kg at {v:${num(v, 2)} m/s} brought {p:${num(p, 1)} kg·m/s}, against {p:${num(need, 1)}} from ${kg} kg at {v:${num(speed, 2)} m/s}. In opposite directions they add up to about zero, so nothing rolls on.`,
});
