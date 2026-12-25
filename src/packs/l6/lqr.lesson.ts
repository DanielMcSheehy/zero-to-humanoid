import { axes, battery, clamp, defineLesson, ease, face, noise, num, TAU, wheel } from '@lesson';
import type { Pen } from '@lesson';
import { CartPoleLqr } from './l6-models-lqr.ts';

/** One balancer of the game after two gusts: the same machine, the same wind, other prices. */
interface Moment { x: number; lean: number; force: number; used: number }
const DT = 0.01, POLE = 0.6, CART = 1, TIP = 0.25, SECONDS = 8;
const windAt = (t: number) => (t > 0.8 && t < 1 ? 0.4 : t > 4.2 && t < 4.4 ? -0.4 : 0);
function balance(place: number, save: number): Moment[] {
  const lqr = new CartPoleLqr();
  lqr.solve({ cart: CART, tip: TIP, length: POLE }, { place: 4 * 2 ** (0.9 * place), lean: 100, speed: 1, spin: 1, force: 0.02 * 2 ** (0.6 * save) });
  const all: Moment[] = [], [a, b, c, d] = lqr.gains;
  for (let i = 0, x = 0, lean = 0, v = 0, w = 0, used = 0; i <= SECONDS / DT; i++) {
    const force = -(a * x + b * lean + c * v + d * w), wind = windAt(i * DT), speedUp = (force - TIP * 9.81 * lean) / CART;
    all.push({ x, lean, force, used });
    v += speedUp * DT;
    w += ((9.81 * lean - speedUp + wind / TIP) / POLE) * DT;
    x += v * DT;
    lean += w * DT;
    used += Math.abs(force) * DT;
  }
  return all;
}
const HURRY = balance(9.5, 1), LAZY = balance(2, 8);

/** Cart with a pole and a weight on top; `k` is units for one metre. */
function balancer(p: Pen, x: number, y: number, lean: number, k: number, mood: 'happy' | 'calm' | 'worried' = 'calm'): void {
  const tip: [number, number] = [x + POLE * k * Math.sin(lean), y + 0.95 + POLE * k * Math.cos(lean)];
  p.bar([x, y + 0.95], tip, 0.17, { fill: 'steel' });
  p.at(...tip, { turn: -lean }, () => { p.box(0, 0, 0.95, 0.68, { fill: 'sky', round: 0.1 }); p.box(0, 0.3, 0.85, 0.12, { fill: 'mint', round: 0.05, thick: 0 }); });
  for (const side of [-0.45, 0.45]) wheel(p, x + side, y + 0.24, 0.24, -x / 0.24);
  p.box(x, y + 0.62, 1.7, 0.66, { fill: 'shell', round: 0.16 });
  face(p, x, y + 0.62, 0.8, mood);
}

/** Tiles in a square, `side` tiles wide; the last ones may be cut. */
function tiles(p: Pen, x: number, y: number, side: number, fill: 'signal' | 'force', size: number): void {
  for (let i = 0; i < Math.ceil(side - 0.01); i++) for (let k = 0; k < Math.ceil(side - 0.01); k++) {
    const w = Math.min(1, side - i) * size, h = Math.min(1, side - k) * size;
    p.box(x + i * size + w / 2, y + k * size + h / 2, w - 0.06, h - 0.06, { fill, round: 0.06, thick: 0.03 });
  }
}

const TILE = 0.62;
const count = (n: number) => `${num(n, Math.abs(n - Math.round(n)) < 0.01 ? 0 : 1)} ${Math.abs(n - 1) < 0.01 ? 'tile' : 'tiles'}`;

export default defineLesson({
  symbols: {
    q: { name: 'place price', color: 'signal' },
    x: { name: 'off place', color: 'signal', unit: 'm', digits: 2 },
    r: { name: 'force price', color: 'force', digits: 2 },
    F: { name: 'force', color: 'force', unit: 'N', digits: 1 },
    J: { name: 'bill', color: 'goal', digits: 1 },
  },
  steps: [
    {
      say: 'After the same puff of wind, one robot hurries back and the other saves its battery. Both can be right. You decide what matters more.',
      alt: 'Two carts balance a pole. After a puff of wind the upper one pushes hard and is soon back in its place. The lower one rolls far and slowly, and uses less of its battery.',
      seconds: SECONDS,
      still: 1.9,
      draw(p, t) {
        const i = Math.min(HURRY.length - 1, Math.round(t / DT)), k = 5;
        p.floor(-4.5);
        p.box(0, 0.3, 12, 0.24, { fill: 'steel', round: 0.08 });
        for (const [run, y, name] of [[HURRY, 0.42, 'place first'], [LAZY, -4.5, 'battery first']] as const) {
          const { x, lean, force, used } = run[i], at = -0.7 + x * k;
          p.line([[-0.7, y + 0.1], [-0.7, y + 4]], 'goal', { width: 0.08, dash: true });
          balancer(p, at, y, lean, k, Math.abs(x) < 0.03 ? 'happy' : 'calm');
          p.arrow(at + Math.sign(force) * 0.95, y + 0.6, force * 0.35, 0, 'force', { width: 0.3 });
          battery(p, 5, y + 1.7, { size: 1.9, charge: Math.max(0.05, 1 - used / (HURRY[HURRY.length - 1].used * 1.25)) });
          p.label(name, 4.6, y + 3.4, 'signal', 'up');
          const wind = windAt(t) || (t > 0.8 && t < 1.3 ? 0.4 : t > 4.2 && t < 4.7 ? -0.4 : 0);
          if (wind) p.arrow(at - Math.sign(wind) * 2.6, y + 4.1, Math.sign(wind) * 1.5, 0, 'force', { width: 0.34, alpha: 0.6 });
        }
        if ((t > 0.8 && t < 1.8) || (t > 4.2 && t < 5.2)) p.label('wind', t < 3 ? -3.4 : 2.4, 3.7, 'force', 'down');
      },
    },
    {
      say: 'Give both a price. Being {x:off place} costs, and {F:force} costs. Both are squared, so a big miss hurts far more than a small one.',
      alt: 'A cart stands beside its place. A square of dark tiles as wide as the miss, and a square of orange tiles as wide as the force. All tiles together are the bill.',
      seconds: 4,
      still: 1,
      drag: { x: { label: 'Off place', min: 0.05, max: 0.4, value: 0.4, step: 0.05, at: ({ x }) => [-4.7 + x * 20 * TILE, -3.25] } },
      numbers: ({ x }, t) => {
        const F = 2 + 0.5 * Math.round(2 * Math.sin((t * TAU) / 4)), q = 400, r = 1;
        return { q, x, r, F, J: q * x * x + r * F * F };
      },
      formula: 'q * x^2 + r * F^2 = J',
      twice: 'Twice as far {x:off place}: four times the cost. Twice the {r:price}: twice the cost.',
      draw(p, _, { x, F, J }) {
        const left = -4.7, side = x * 20;
        p.floor(-4.1);
        p.line([[left, -4.1], [left, 3.9]], 'goal', { width: 0.08, dash: true });
        tiles(p, left, -2.05, side, 'signal', TILE);
        tiles(p, 2.2, -2.05, F, 'force', TILE);
        const cart = left + side * TILE;
        for (const s of [-0.4, 0.4]) wheel(p, cart + s, -3.88, 0.22, -cart / 0.22);
        p.box(cart, -3.5, 1.4, 0.6, { fill: 'shell', round: 0.15 });
        p.arrow(cart + 0.85, -3.5, F * 0.75, 0, 'force', { width: 0.3 });
        p.label(count(side * side), left + (side * TILE) / 2, -2.05 + side * TILE, 'signal', 'up');
        p.label(count(F * F), 2.2 + (F * TILE) / 2, -2.05 + F * TILE, 'force', 'up');
        p.label(`bill: ${num(J, F % 1 ? 1 : 0)}`, 3.6, 2.6, 'goal', 'up');
      },
    },
    {
      say: 'A lazy robot pays for being {x:off place}, an eager one for {F:force}. LQR finds the {goal:cheapest} way between them. Change the price.',
      alt: 'A graph like a valley. On the left the dark cost of being off place is high, on the right the orange cost of force. A green ball rolls to the lowest point. A higher price for force moves the valley to the lazy side.',
      seconds: 4,
      still: 3.6,
      drag: { r: { label: 'Price of force', min: 0.2, max: 2.5, value: 0.2, step: 0.1, at: ({ r }) => [-3.4 + 2.6 * r, -4.2] } },
      rule: 'LQR, the linear quadratic regulator: cost of {x:place} + cost of {F:force}, made as small as possible, for all gains at once.',
      draw(p, t, { r }) {
        // The simplest machine: speed = -k x. Its whole bill is q / 2k + r k / 2, lowest at k = sqrt(q / r).
        const place = (k: number) => 1 / k, force = (k: number) => 0.25 * r * k, best = Math.sqrt(4 / r), bill = (k: number) => place(k) + force(k);
        p.floor(-10);
        const graph = axes(p, { x: 0, y: 1, w: 11.6, h: 7.6, from: [0, 0], to: [6, 4], names: ['how eagerly it goes back', 'whole bill'] });
        const from = Math.max(0.27, 0.25), steps = Array.from({ length: 81 }, (_, i) => from + ((6 - from) * i) / 80);
        const line = (f: (k: number) => number) => steps.map((k) => graph.at(k, Math.min(4, f(k))));
        p.area([graph.at(from, 0), ...line(place), graph.at(6, 0)], 'signal', 0.55);
        p.area([...line(place), ...line(bill).reverse()], 'force', 0.6);
        p.line(line(bill), 'graphite', { width: 0.12 });
        // The ball rolls in from the eager or the lazy side and settles.
        const roll = Math.exp(-1.5 * t) * Math.cos(4 * t), k = clamp(best + (best > 3 ? -1.6 : 1.8) * roll, 0.4, 5.9), [x, y] = graph.at(k, Math.min(3.9, bill(k)));
        p.disc(x, y + 0.27, 0.27, { fill: 'goal' });
        p.fade(ease(t, 1.6, 2.2), () => p.label('cheapest', graph.at(best, 0)[0], graph.at(0, bill(best))[1] + 0.55, 'goal', 'up'));
        p.label('off place', ...graph.at(0.4, 0.5), 'signal', 'right');
        p.label('force', ...graph.at(5.5, place(5.5) + force(5.5) / 2), 'force', 'left');
        p.line([[-3.4, -4.2], [3.4, -4.2]], '#aab4c8', { width: 0.2 });
        p.label('low', -3.5, -4.2, 'force', 'left');
        p.label('high', 3.6, -4.2, 'force', 'right');
      },
    },
    {
      say: 'A camera drone pays for its place, a satellite for its fuel. In the game you only set the {q:prices}, and LQR does the balancing.',
      alt: 'Above, a camera drone shakes in the wind but is pushed back to its spot at once. Below, a satellite drifts slowly through a wide box in space with tiny puffs.',
      seconds: 8,
      still: 3,
      draw(p, t) {
        p.floor(-10);
        p.bleed(() => p.box(0, -6.2, 40, 12, { fill: '#1c2444', thick: 0, round: 0 }));
        for (let i = 0; i < 22; i++) p.disc(-5.7 + ((i * 4.37) % 11.4), -4.8 + ((i * 1.71) % 4.4), 0.03 + 0.02 * (i % 3), { fill: 'white', thick: 0 });
        // The drone: small, quick corrections in gusty wind.
        const shake = [1, 2, 3].reduce((sum, i) => sum + 0.09 * noise(i, 5) * Math.sin(t * (2 + i) + i), 0), dx = -1.4 + shake, y = 2.6;
        p.line([[-1.4, 4.4], [-1.4, 0.5]], 'goal', { width: 0.07, dash: true });
        for (const s of [-1, 1]) { p.bar([dx, y + 0.1], [dx + 1.25 * s, y + 0.3], 0.16, { fill: 'graphite' }); p.box(dx + 1.25 * s, y + 0.55, 1.35, 0.1, { fill: 'steel', round: 0.05 }); }
        p.box(dx, y, 1.5, 0.95, { fill: 'shell', round: 0.25 });
        face(p, dx, y + 0.05, 0.95, 'calm');
        p.box(dx, y - 0.7, 0.55, 0.42, { fill: 'graphite', round: 0.08 });
        p.disc(dx, y - 0.72, 0.14, { fill: 'sky', thick: 0 });
        p.arrow(dx + Math.sign(-shake) * 0.85, y, clamp(-shake * 9, -2, 2), 0, 'force', { width: 0.3 });
        p.label('place: high price', 3.6, 3.4, 'signal', 'up');
        p.label('force: low price', 3.6, 1.9, 'force', 'up');
        // The satellite: far and slow, with little force.
        const sx = -1.4 + 2.2 * Math.sin((TAU * t) / 8), sy = -2.7;
        p.line([[-1.4, -0.9], [-1.4, -4.6]], 'goal', { width: 0.07, dash: true });
        for (const s of [-1, 1]) p.box(sx + 1.55 * s, sy, 1.5, 0.75, { fill: '#4b80cc', round: 0.06 });
        p.box(sx, sy, 1.15, 1.15, { fill: 'shell', round: 0.2 });
        face(p, sx, sy, 0.85, 'happy');
        p.arrow(sx, sy + 0.95, -0.6 * Math.sin((TAU * t) / 8), 0, 'force', { width: 0.2 });
        p.label('place: low price', 3.6, -1.9, 'signal', 'up');
        p.label('fuel: high price', 3.6, -3.4, 'force', 'up');
      },
    },
  ],
  live: {
    formula: 'q * x^2 + r * F^2 = J',
    every: 0.5,
    say: ({ q, x, r, F }) => (q * x * x > r * F * F ? 'You pay most for being {x:off place}.' : 'You pay most for {F:force}.'),
  },
  won: ({ near, strong, far, weak }) => `When {x:place} had the high price, it stayed within ${num(100 * near)} cm with ${num(strong, 1)} N. When {F:force} had it, ${num(weak, 1)} N did, but it rolled ${num(100 * far)} cm away. You set prices, LQR did the rest.`,
});
