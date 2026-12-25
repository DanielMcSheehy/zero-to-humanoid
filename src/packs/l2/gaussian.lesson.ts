import { clamp, defineLesson, ease, mix, noise, num, rover, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const bell = (x: number, wide: number) => Math.exp(-(x * x) / (2 * wide * wide));

/** Drops dots onto piles, one after the other. Returns how high each one ends in its own pile. */
function stack(bins: readonly number[]): number[] {
  const height = new Map<number, number>();
  return bins.map((bin) => {
    const level = height.get(bin) ?? 0;
    height.set(bin, level + 1);
    return level;
  });
}

// Step 1: 60 readings of a wall that is 200 cm away. One pile for every half centimetre.
const READINGS = Array.from({ length: 60 }, (_, i) => clamp(Math.round(1.9 * noise(i, 6)), -6, 6)), LEVELS = stack(READINGS);
/** The first readings come slowly, the others run. */
const born = (i: number) => (i < 3 ? 0.4 + 0.8 * i : 2.6 + 0.075 * (i - 3));

// Step 2: every way through four rows of pegs that ends in the middle, and the one that ends at the left edge.
const HALF = 1.15, DROP = 1.4, TOP = 2.9;
const WAYS = ['LLRR', 'LRLR', 'LRRL', 'RLLR', 'RLRL', 'RRLL'];
const route = (way: string): P[] => {
  let x = 0;
  const points: P[] = [[0, 4.3], [0, TOP + 0.36]];
  [...way].forEach((side, i) => points.push([(x += side === 'L' ? -HALF : HALF), TOP - DROP * (i + 1) + (i < 3 ? 0.36 : 0)]));
  return points;
};
/** The first part of a way, `k` from 0 to 1. */
function part(points: readonly P[], k: number): P[] {
  const at = clamp(k) * (points.length - 1), i = Math.min(points.length - 2, Math.floor(at)), [ax, ay] = points[i], [bx, by] = points[i + 1];
  return [...points.slice(0, i + 1), [mix(ax, bx, at - i), mix(ay, by, (at - i) ** 1.5)]];
}

// Step 3: a pile of 100 balls. WIDE is one width, in units of the picture.
const WIDE = 1.6, SLOT = 0.42;
const HUNDRED = Array.from({ length: 100 }, (_, i) => {
  // The place where the bell has (i + 0.5) % of its balls to the left.
  const q = (i + 0.5) / 100, t = Math.sqrt(-2 * Math.log(Math.min(q, 1 - q))), z = t - (2.30753 + 0.27061 * t) / (1 + 0.99229 * t + 0.04481 * t * t);
  return q < 0.5 ? -z : z;
}), PILES = stack(HUNDRED.map((z) => Math.round((z * WIDE) / SLOT)));

const ways = (n: number, k: number): number => (k === 0 ? 1 : (ways(n, k - 1) * (n - k + 1)) / k);

/** The spout of the game. */
function spout(p: Pen, x: number, y: number): void {
  p.box(x, y + 0.42, 1, 0.6, { fill: 'player', round: 0.14 });
  p.box(x, y + 0.06, 0.36, 0.3, { fill: 'graphite', round: 0.05 });
}

export default defineLesson({
  symbols: {
    s: { name: 'width', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    d: { name: 'one bump', unit: 'cm', times: 100, digits: 1 },
    n: { name: 'rows', color: 'player' },
  },

  steps: [
    {
      say: 'A distance sensor is a little off every time, so a robot must know how far off a reading can be. Piled up, the readings form a hill.',
      alt: 'A rover measures the distance to a wall, again and again. Every reading drops as a ball onto a scale. The balls pile up into a hill around 200 centimetres.',
      seconds: 9,
      still: 8.6,
      draw(p, t) {
        const shelf = 1.55, base = -3.5;
        p.floor(base);
        p.box(0, shelf - 0.12, 11.6, 0.24, { fill: 'steel', round: 0.08 });
        rover(p, -4.4, shelf, { size: 2.3, wheels: 0 });
        p.box(5.1, shelf + 1.4, 0.7, 2.8, { fill: 'wood', round: 0.06 });
        const last = READINGS.findLastIndex((_, i) => t > born(i));
        if (last >= 0) {
          const k = clamp((t - born(last)) / 0.35);
          p.line([[-3.2, shelf + 1.35], [mix(-3.2, 4.7, k), shelf + 1.35]], 'signal', { width: 0.09, alpha: last < 3 ? 1 - 0.6 * k : 0.5 });
          p.label(`${num(200 + READINGS[last] / 2, 1)} cm`, 0.7, shelf + 1.6, 'signal');
        }
        for (let i = 0; i <= last; i++) p.disc(READINGS[i] * 0.72, base + 0.2 + 0.36 * LEVELS[i] + 4 * (1 - clamp((t - born(i)) / 0.3)) ** 2 * (i < 3 ? 1 : 0.4), 0.2, { fill: 'brass', thick: 0.03 });
        for (const cm of [-3, -2, -1, 0, 1, 2, 3]) p.text(`${200 + cm}`, cm * 1.44, base - 0.75, { size: 0.42 });
        p.fade(ease(t, 7.4, 8), () => p.line(Array.from({ length: 49 }, (_, i): P => [-5.4 + i * 0.225, base + 4.5 * bell(-5.4 + i * 0.225, 1.37)]), 'signal', { width: 0.12 }));
      },
    },
    {
      say: 'Balls that fall through pegs form the same hill. At each peg they go left or right by chance. One way leads to the edge, six to the middle.',
      alt: 'A ball falls through four rows of pegs. One single way leads to the outer cup. Then six different ways to the middle cup light up, one after another.',
      seconds: 10,
      still: 8.8,
      draw(p, t) {
        const edge = route('LLLL'), end = TOP - 4 * DROP;
        p.floor(-4.1);
        for (let i = 0; i <= 5; i++) p.box((2 * i - 5) * HALF, -3.45, 0.12, 1.3, { fill: 'steel', round: 0.05 });
        for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) p.disc((2 * i - r) * HALF, TOP - DROP * r, 0.2, { fill: 'steel' });
        const show = (points: P[], from: number, slow: number) => {
          const k = (t - from) / slow;
          if (k <= 0) return;
          const line = part(points, k);
          p.line(line, 'signal', { width: 0.13, alpha: k > 1.3 ? 0.45 : 1 });
          if (k < 1) p.disc(...line[line.length - 1], 0.24, { fill: 'brass' });
        };
        show(edge, 0.3, 1.6);
        WAYS.forEach((way, i) => show(route(way), 2.7 + 0.85 * i, 0.8));
        const count = clamp(Math.floor((t - 2.7) / 0.85 + 0.05), 0, 6);
        if (t > 1.9) p.label('1 way', -4 * HALF, end - 0.35, 'signal', 'down');
        if (count > 0) p.label(count === 1 ? '1 way' : `${count} ways`, 0, end - 0.35, 'signal', 'down');
        p.fade(ease(t, 8.2, 8.7), () => { for (const side of [-1, 1]) p.text('4', side * 2 * HALF, end - 0.85, { size: 0.6 }); p.text('1', 4 * HALF, end - 0.85, { size: 0.6 }); });
      },
    },
    {
      say: 'This hill is the bell curve. It has a middle and a {s:width}. Drag the fence and see how many of the 100 balls it catches.',
      alt: 'A bell-shaped pile of 100 balls. A fence reaches the same way to the left and to the right. One width to each side catches 68 balls, two widths catch 96, three widths all of them.',
      seconds: 6,
      drag: { k: { label: 'Fence, in widths', min: 0.2, max: 3, value: 0.3, step: 0.1, digits: 1, at: ({ k }) => [k * WIDE, -3.4] } },
      draw(p, t, { k }) {
        const base = -2.6, inside = HUNDRED.filter((z) => Math.abs(z) <= k).length;
        p.floor(base);
        p.area([[-k * WIDE, base], [-k * WIDE, 2.9], [k * WIDE, 2.9], [k * WIDE, base]], 'signal', 0.12);
        HUNDRED.forEach((z, i) => {
          const caught = Math.abs(z) <= k;
          p.disc(Math.round((z * WIDE) / SLOT) * SLOT, base + 0.22 + 0.42 * PILES[i] + (caught ? 0.04 * Math.abs(Math.sin(t * 4 + i)) : 0), 0.2, { fill: caught ? 'brass' : 'steel', thick: 0.03 });
        });
        for (const side of [-1, 1]) p.line([[side * k * WIDE, base - (side > 0 ? 0.7 : 0)], [side * k * WIDE, 2.9]], 'player', { width: 0.12 });
        p.line(Array.from({ length: 53 }, (_, i): P => [-5.2 + i * 0.2, base + 4.35 * bell(-5.2 + i * 0.2, WIDE)]), 'signal', { width: 0.09, alpha: 0.6 });
        p.label(`${num(k, 1)} widths catch ${inside} of 100`, 0, 3.1, inside > 60 ? 'goal' : 'signal');
        for (let i = 1; i <= 3; i++) p.line([[i * WIDE, base - 1.5], [i * WIDE, base - 1.8]], 'signal', { width: 0.07 });
        p.line([[0, base - 1.65], [3 * WIDE, base - 1.65]], 'signal', { width: 0.07 });
        p.line([[0, base - 1.5], [0, base - 1.8]], 'signal', { width: 0.07 });
        for (const i of [1, 2, 3]) p.text(`${i}`, i * WIDE, base - 2.1, { size: 0.42 });
        p.label('widths', 0, base - 1.65, 'signal', 'left');
      },
    },
    {
      say: 'Every {n:row} adds bumps, and the pile gets {s:wider}. But that goes slowly, because a bump to the left often undoes one to the right.',
      alt: 'A board with three rows of pegs, then six, then twelve. The pile below has a width of 6.1, then 8.6, then 12.1 centimetres.',
      seconds: 9,
      still: 7.8,
      formula: 's = d * sqrt(n)',
      twice: 'Twice the {n:rows}: only 1.4 times the {s:width}. Four times the rows give twice the width.',
      numbers: (_, t) => {
        const n = t < 2.6 ? 3 : t < 5.4 ? 6 : 12;
        return { d: 0.035, n, s: 0.035 * Math.sqrt(n) }; // one bump as in the game
      },
      draw(p, t, { n, s }) {
        const cell = 0.5, row = 0.33, base = -3.4, low = -0.55, since = t - (n === 3 ? 0 : n === 6 ? 2.6 : 5.4), grow = ease(since, 0.4, 1.3), wide = (s / 0.035) * cell;
        p.floor(base);
        for (let r = 0; r < 12; r++) {
          // Rows that are not used yet are only marks on the board.
          const y = low + r * row, on = r < n;
          for (let x = -4; x <= 4; x++) p.fade(on ? 1 : 0.18, () => p.disc((2 * x + ((n - r) % 2 ? 0 : 1)) * cell, y, 0.09, { fill: 'steel', thick: on ? 0.05 : 0 }));
        }
        spout(p, 0, low + n * row - 0.1);
        for (let i = 0; i < 5; i++) {
          const way = clamp((since * 0.9 + i * 0.2) % 1), hops = way * n, k = Math.min(n - 1, Math.floor(hops));
          let x = 0;
          for (let j = 0; j < k; j++) x += noise(j + 20 * i + 7 * n, 3) > 0 ? cell : -cell;
          x += (noise(k + 20 * i + 7 * n, 3) > 0 ? cell : -cell) * (hops - k);
          p.disc(x, low + (n - hops) * row - 0.15, 0.13, { fill: 'brass', thick: 0.03 });
        }
        for (let k = 0; k <= n; k++) {
          const high = 6 * (ways(n, k) / 2 ** n) * grow;
          if (high > 0.02) p.box((2 * k - n) * cell, base + high / 2, 1.1 * cell, high, { fill: 'brass', round: 0.05, thick: 0.03 });
        }
        p.measure([0, base - 0.45], [wide, base - 0.45], `${num(s * 100, 1)} cm`, 'signal', { side: 'down' });
        p.label(`${n} rows`, -3.4, low + (n - 1) * row * 0.5, 'player', 'left');
      },
    },
    {
      say: 'A robot that knows the {s:width} of its sensor noise knows how far to open its hand. In the game, you shape the bell.',
      alt: 'A gripper comes down to a cup. With a sharp sensor the bell is narrow and the hand opens a little. With a poor sensor the bell is wide and the hand opens far, so it still gets the cup.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        const poor = t > 4.5, u = poor ? t - 4.5 : t, wide = poor ? 1.25 : 0.42, base = -3.4, cup = poor ? 1.35 : -0.4, y = track(u, [[0.8, 2.3], [2.1, -0.3], [3.8, -0.3], [4.4, 2.3]]), shut = ease(u, 2.3, 3), open = 2 * wide + 0.75;
        const left = mix(-open, cup - 0.62, shut), right = mix(open, cup + 0.62, shut);
        p.floor(base);
        p.area([[-5.6, base], ...Array.from({ length: 57 }, (_, i): P => [-5.6 + i * 0.2, base + (poor ? 1.5 : 3.4) * bell(-5.6 + i * 0.2, wide)]), [5.6, base]], 'signal', 0.22);
        const up = ease(u, 3.2, 4.4) * 2.6;
        p.box(cup, base + 0.7 + up, 0.95, 1.4, { fill: 'mint', round: 0.14 });
        p.box((left + right) / 2, y + 1.55, Math.max(1.6, right - left + 0.5), 0.5, { fill: 'graphite', round: 0.12 });
        p.box((left + right) / 2, y + 2.05, 1, 0.7, { fill: 'shell', round: 0.14 });
        for (const x of [left, right]) p.box(x, y - 0.35, 0.3, 3.5, { fill: 'steel', round: 0.1 });
        p.label(poor ? 'poor sensor: wide bell' : 'sharp sensor: narrow bell', 0, 4.6, 'signal', 'down');
        if (u < 2.4) p.measure([-2 * wide, base - 0.5], [2 * wide, base - 0.5], '2 widths each way', 'signal', { side: 'down' });
        tick(p, 4.6, 0.6, u - 3.1, 0.55);
      },
    },
  ],

  live: {
    formula: 'd * sqrt(n) ~ s',
    say: ({ own }) => (own ? 'This is your pile.' : 'This is the pile that you know.'),
  },
  won: ({ rowsWide, wide, rowsThin, thin }) => `Your widest pile fell through ${num(rowsWide)} rows, your narrowest through ${num(rowsThin)}. But {s:${num(wide * 100, 1)} cm} is only ${num(wide / thin, 1)} times {s:${num(thin * 100, 1)} cm}: left and right bumps cancel.`,
});
