import { cross, defineLesson, ease, num, tick, track } from '@lesson';
import type { Mood, Pen } from '@lesson';
import { air, cup, housing, stream, tryAll } from './learn-l8b-stick.ts';

const PUMP = 30e3; // Pa with every hole closed
const ROW = 4e-4; // m² of holes in one row
const BOX = 23.5; // N, the heavy box of the game
const ROWS = 12, UNDER = 4; // rows of the pad, and those above the box
/** Every open row lowers the vacuum for all, by the rule of the game. */
const left = (open: number) => PUMP / (1 + 0.25 * open);

type Cell = 'off' | 'closed' | 'open';
/** The pad with its cells. `ends` is the height of the lower end of each cell, `y` that of a cell that touches nothing. */
function pad(p: Pen, x: number, y: number, ends: readonly number[], cells: readonly Cell[], { pitch = 0.8, long = 1.4, mood = 'calm' as Mood } = {}): void {
  const n = ends.length;
  housing(p, x, y + long, { w: n * pitch + 0.2, mood });
  ends.forEach((end, i) => {
    const cx = x + (i - (n - 1) / 2) * pitch, high = y + long - end;
    p.box(cx, end + high / 2, pitch - 0.1, high, { fill: 'stone', round: 0.08, thick: 0.04 });
    if (cells[i] !== 'off') p.box(cx, end + 0.15, pitch - 0.1, 0.3, { fill: cells[i] === 'closed' ? 'goal' : 'danger', round: 0.08, thick: 0 });
  });
}

const FLOOR = -3.4;

export default defineLesson({
  symbols: {
    F: { name: 'pull', color: 'force', unit: 'N' },
    n: { name: 'closed rows', color: 'goal' },
    p: { name: 'vacuum left', color: 'pressure', unit: 'kPa', times: 1e-3 },
    A: { name: 'area of a row', color: 'signal', unit: 'cm²', times: 1e4 },
  },
  steps: [
    {
      say: 'Warehouse boxes come in all sizes. One big cup over a gap only sucks in air. A pad with many small holes takes both boxes at once.',
      alt: 'A big suction cup lands over the gap between two boxes. Air streams in and it goes up alone. Then a wide foam pad lands on both boxes and lifts them.',
      seconds: 9, still: 2.4,
      draw(p, t) {
        const top = FLOOR + 2.4, one = track(t, [[0, 1.4], [0.9, 0], [2.7, 0], [3.8, 6]]), two = track(t, [[3.6, 6], [5, 0], [6, 0], [7.4, 2]]), lift = t > 6 ? two : 0;
        p.floor(FLOOR);
        p.box(-1.85, FLOOR + 1.2 + lift, 3.1, 2.4, { fill: 'card', round: 0.08 });
        p.box(1.75, FLOOR + 1.2 + lift, 2.9, 2.4, { fill: 'sky', round: 0.08 });
        if (one < 5.9) p.bleed(() => cup(p, 0, top + one, 1.7, t > 1.4 ? 'worried' : 'calm'));
        if (t > 1 && t < 2.9) for (const side of [-1, 1]) stream(p, [[0, FLOOR + 0.3], [0, top - 0.5], [side * 0.5, top + 0.3]], t, 6, 0.13);
        if (two < 5.9) p.bleed(() => pad(p, 0, top + two, Array.from({ length: 8 }, () => top + two), Array.from({ length: 8 }, (_, i): Cell => (t < 5.3 ? 'off' : i === 3 || i === 4 ? 'open' : 'closed')), { mood: t > 6 ? 'happy' : 'calm' }));
        if (t > 5.3) for (const side of [-1, 1]) stream(p, [[side * 0.2, top + two - 1.2], [side * 0.35, top + two]], t + side, 3, 0.1);
        if (t < 3.6) cross(p, 4.6, 1.4, t - 1.5, 0.6);
        else tick(p, 4.6, 3.6, t - 7, 0.6);
      },
    },
    {
      say: 'Inside, every hole has its own narrow throat. A closed one {F:pulls}. An open one only sips air, so the others go on pulling.',
      alt: 'The pad cut open. Four channels stand on a box and are empty: arrows pull the box up. Three channels are open, and a thin line of air balls runs through their throats.',
      seconds: 9, still: 5,
      draw(p, t) {
        const N = 7, pitch = 1.4, closed = 4, dy = track(t, [[0, 1], [1.4, 0], [4, 0], [5.6, 1], [8.2, 1], [9, 1]]), lift = t > 4 ? dy : 0, on = ease(t, 1.8, 2.6), y = -0.9 + dy;
        const xOf = (i: number) => (i - (N - 1) / 2) * pitch;
        p.floor(-4);
        p.box(-2.1, -2.45 + lift, closed * pitch - 0.1, 3.1, { fill: 'card', round: 0.08 });
        p.bleed(() => p.box(0, y + 8.6, 0.8, 8, { fill: 'steel', round: 0 }));
        p.box(0, y + 3.6, N * pitch + 0.3, 2.2, { fill: 'shell', round: 0.2 });
        p.box(0, y + 3.55, N * pitch - 0.3, 1.1, { fill: 'white', round: 0.15, thick: 0 });
        if (on > 0.05) p.fade(on * 0.35, () => p.box(0, y + 3.55, N * pitch - 0.3, 1.1, { fill: 'pressure', round: 0.15, thick: 0 }));
        for (let i = 0; i < N; i++) {
          const x = xOf(i), holds = i < closed;
          p.box(x, y + 1.25, pitch - 0.04, 2.5, { fill: 'stone', round: 0.05, thick: 0.05 });
          p.box(x, y + 1.05, 0.7, 2.1, { fill: 'white', round: 0.02, thick: 0 });
          p.box(x, y + 2.55, 0.2, 1.1, { fill: 'white', round: 0, thick: 0 });
          if (holds) {
            // The air in a closed channel goes, and none follows.
            for (let k = 0; k < 3; k++) if (on < 0.3 + 0.3 * k) air(p, x + 0.15 * (k - 1), y + 0.4 + k * 0.6, 0.13);
            p.arrow(x, y - 1.75, 0, 1.55 * on, 'force', { width: 0.36 });
          } else if (on > 0.2) stream(p, [[x, y - 0.7], [x, y + 1], [x, y + 2], [x, y + 3.3]], t * 0.7, 5, 0.1);
          else for (let k = 0; k < 3; k++) air(p, x + 0.15 * (k - 1), y + 0.4 + k * 0.6, 0.13);
        }
        if (on > 0.5) {
          p.label('closed: pull', -2.1, y - 1.9, 'force', 'down');
          p.label('open: a sip', xOf(5), y - 0.9, 'danger', 'down');
        }
      },
    },
    {
      say: 'A light touch reaches only the tall box. {signal:Press} deeper: every bit of foam gives way on its own, so the low box is held too.',
      alt: 'A foam pad above three boxes of different height. Touching lightly it lifts only the tallest. Pressed down, the foam is short above the tall box and long above the low one, and all three come up.',
      seconds: 10, still: 8.2,
      draw(p, t) {
        const HIGH = [2.7, 3.2, 2.2], deep = t >= 4.6, s = deep ? t - 4.6 : t, low = FLOOR + (deep ? 2.1 : 3.1), y = track(s, [[0, low + 1.9], [1.1, low], [1.8, low], [2.9, low + 1.8], [3.7, low + 1.8], [4.6, low + (deep ? 1.8 : 1.9)]]);
        const sucks = s > 1.3, shut = (box: number) => FLOOR + HIGH[box] >= low, lift = (box: number) => (sucks && shut(box) ? Math.max(0, y - low) : 0);
        p.floor(FLOOR);
        HIGH.forEach((high, i) => p.box((i - 1) * 2.4, FLOOR + high / 2 + lift(i), 2.25, high, { fill: (['card', 'sky', 'rose'] as const)[i], round: 0.08 }));
        const tops = Array.from({ length: 9 }, (_, i) => FLOOR + HIGH[Math.floor(i / 3)] + lift(Math.floor(i / 3))), ends = tops.map((top) => Math.max(y, top));
        pad(p, 0, y, ends, tops.map((top) => (!sucks ? 'off' : top >= y - 0.01 ? 'closed' : 'open')), { long: 1.6, mood: s < 2.2 ? 'calm' : deep ? 'happy' : 'worried' });
        p.label(deep ? 'pressed in' : 'light touch', -4.6, 2.4, deep ? 'goal' : 'danger', 'up');
        if (deep) tick(p, 4.9, 1.6, s - 2.8, 0.55);
        else cross(p, 4.9, 1.6, s - 2.8, 0.55);
      },
    },
    {
      say: 'Still, each open row drinks air, and the {p:vacuum} sinks for all. Shut off the {danger:red} rows until the box comes up.',
      alt: 'A pad of twelve rows, with a box under four of them. While all rows suck, eight are open and red, and the box stays down. With fewer open rows the arrow of the pull grows past the weight, and the box hangs on the pad.',
      seconds: 4, still: 2,
      drag: { on: { label: 'Rows that suck', min: UNDER, max: ROWS, value: ROWS, step: 1, at: ({ on }) => [4.8 - on * 0.8, 2.6] } },
      numbers: ({ on }) => ({ n: UNDER, A: ROW, p: left(on - UNDER), F: UNDER * left(on - UNDER) * ROW }),
      formula: 'F = n * p * A',
      twice: 'Twice the {n:closed rows}: twice the {F:pull}. But open rows cost {p:vacuum}.',
      draw(p, t, { on, F, p: vacuum }) {
        const floor = -2.4, holds = F > BOX + 1, bob = 0.1 * Math.sin((t / 4) * Math.PI * 2), y = 0.6, top = holds ? y : floor + 2, u = 0.045, x = 3.2;
        const cells = Array.from({ length: ROWS }, (_, i): Cell => (i < ROWS - on ? 'off' : i >= ROWS - UNDER ? 'closed' : 'open'));
        p.floor(floor);
        p.box(x, top - 1 + (holds ? bob : 0), UNDER * 0.8 - 0.1, 2, { fill: 'card', round: 0.08 });
        const lower = holds ? y + bob : floor + 2;
        pad(p, 0, lower, Array.from({ length: ROWS }, () => lower), cells, { mood: holds ? 'happy' : 'worried' });
        cells.forEach((cell, i) => { if (cell === 'open') stream(p, [[-4.4 + i * 0.8, lower - 1], [-4.4 + i * 0.8, lower - 0.05]], t + i * 0.37, 2, 0.1); });
        p.arrow(x - 0.8, lower - 1.9, 0, F * u, 'force', { width: 0.36 });
        p.label(`${num(F)} N`, x - 1, lower - 1.4, 'force', 'left');
        p.arrow(x + 0.8, lower - 1.4, 0, -BOX * u, 'force', { width: 0.36 });
        p.label('4 cm² a row', 3.2, lower + 2.75, 'signal', 'up');
        p.label('box 24 N', x + 0.6, lower - 1.4 - BOX * u, 'force', 'down');
        p.label(`vacuum ${num(vacuum / 1000)} kPa`, -2.6, floor + 0.35, 'pressure', 'up');
      },
    },
    {
      say: 'On rough planks and lumpy sacks, a few leaks do no harm. A wire basket is nearly all holes. In the game, watch the {danger:red} rows.',
      alt: 'A foam pad tries three things. It lifts a rough plank with a hole and a lumpy sack. It cannot lift a wire basket: most of its cells are red.',
      seconds: 7.8, still: 1.6,
      draw(p, t) {
        const high = 1.4, OPEN = [[3], [0, 5], [0, 1, 3, 4, 5]], now = Math.min(2, Math.floor(t / 2.6));
        tryAll(p, t, [
          { name: 'plank', holds: true, draw: (q, x, y) => { q.box(x, y + high / 2, 3.2, high, { fill: 'wood', round: 0.04 }); for (const k of [0.35, 0.75, 1.1]) q.line([[x - 1.5, y + k], [x - 0.3, y + k + 0.08], [x + 1.5, y + k - 0.06]], '#a9834f', { width: 0.05 }); q.box(x + 0.25, y + high - 0.18, 0.4, 0.5, { fill: '#7d5f38', round: 0.1, thick: 0 }); } },
          { name: 'sack', holds: true, draw: (q, x, y) => q.shape([[x - 1.55, y], [x + 1.55, y], [x + 1.6, y + 0.7], [x + 1.35, y + 1.2], [x + 0.7, y + high], [x - 0.7, y + high], [x - 1.35, y + 1.2], [x - 1.6, y + 0.7]], { fill: '#d9cbb0', round: 0.3 }) },
          { name: 'basket', holds: false, draw: (q, x, y) => { for (let i = 0; i < 7; i++) q.line([[x - 1.5 + i * 0.5, y + 0.05], [x - 1.5 + i * 0.5, y + high]], '#6b7488', { width: 0.12 }); for (const k of [0.05, 0.7, 1.35]) q.line([[x - 1.5, y + k], [x + 1.5, y + k]], '#6b7488', { width: 0.12 }); } },
        ], -3, high, (x, y, on, mood) => {
          const cells = Array.from({ length: 6 }, (_, i): Cell => (on < 0.4 ? 'off' : OPEN[now].includes(i) ? 'open' : 'closed'));
          pad(p, x, y, cells.map(() => y), cells, { pitch: 0.52, long: 0.9, mood });
          if (on > 0.4) for (const i of OPEN[now]) stream(p, [[x + (i - 2.5) * 0.52, y - 0.9], [x + (i - 2.5) * 0.52, y]], t + i * 0.3, 2, 0.09);
        });
      },
    },
  ],
  live: { formula: 'F = n * p * A', say: ({ weight }) => (weight > 0 ? `These boxes weigh ${num(weight)} N.` : '') },
  won: ({ closed, kept }) => `The last boxes hung on {n:${num(closed)} closed rows} with {p:${num(kept / 1000)} kPa}. With all zones sucking, the open rows would have left only {p:${num(left(ROWS - closed) / 1000)} kPa} for them.`,
});
