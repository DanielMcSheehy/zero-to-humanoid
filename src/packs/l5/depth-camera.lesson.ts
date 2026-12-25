import { arm, clamp, defineLesson, ease, mix, noise, num, swing, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { rgb, screen } from './learn-l5-vision.ts';

const H = 0.92, SLICE = 0.02; // metres from the camera to the table, and how far the slice reaches up and down, as in the game

/** The colours of the game: near is light, far is dark. */
function shades(d: number): string {
  const near = clamp((1 - d) / 0.5);
  return rgb(25 + 215 * near, 32 + 210 * near, 62 + 190 * near);
}
/** Two eyes and a projector in one bar, seen from the side. Their glass is at height y. */
function eyes(p: Pen, x: number, y: number, apart = 1.1): void {
  p.box(x, y + 0.42, apart * 2 + 1.1, 0.7, { fill: 'graphite', round: 0.24 });
  for (const side of [-1, 1]) p.box(x + side * apart, y + 0.06, 0.5, 0.24, { fill: 'sky', round: 0.06, thick: 0.03 });
  p.box(x, y + 0.06, 0.26, 0.24, { fill: 'rose', round: 0.06, thick: 0.03 });
}

/** White on a light wall: a thin grey rim makes it visible. */
function parcel(p: Pen, x: number, floor: number, w: number, h: number): void {
  p.box(x, floor + h / 2 + 0.03, w + 0.12, h + 0.06, { fill: '#aeb4c6', round: 0.13, thick: 0 });
  p.box(x, floor + h / 2, w, h, { fill: 'shell', round: 0.08, thick: 0 });
}

// Four white parcels on a table, from above: column, row, half a width, height.
const PARCELS = [[7, 5.5, 3, 0.3], [20.5, 5, 3, 0.14], [9.5, 15, 3, 0.09], [23, 14.5, 3, 0.24]] as const;
const heightAt = (col: number, row: number) => PARCELS.find(([x, y, half]) => Math.abs(col + 0.5 - x) < half && Math.abs(row + 0.5 - y) < half)?.[3] ?? 0;

// Three parcels from the side, for the slice: x and height. One metre is 7 units.
const ROW = [[-4.1, 0.34], [-1.3, 0.09], [1.5, 0.17]] as const, UNIT = 7, LENS = 3.85, TABLE = LENS - H * UNIT;

export default defineLesson({
  symbols: {
    d: { name: 'distance', color: 'signal', unit: 'm', digits: 2 },
    H: { name: 'camera height', unit: 'm', digits: 2 },
    h: { name: 'height', color: 'goal', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'To a colour camera, white parcels on a white table are invisible. A depth camera finds them, because each pixel measures a {d:distance}.',
      alt: 'A nearly white picture. A line sweeps over it, and behind the line four parcels appear in shades: the taller, the lighter.',
      seconds: 8, still: 4.4,
      draw(p, t) {
        const cut = 30 * (ease(t, 1.2, 4) - ease(t, 5, 7.6)), line = -5.25 + cut * 0.35;
        p.mat();
        screen(p, 0, 0, 10.5, 30, 20, (col, row) => {
          const high = heightAt(col, row);
          return col < cut ? shades(H - high) : high ? '#f7f7fa' : '#ffffff';
        });
        p.line([[line, -3.6], [line, 3.6]], 'steel', { width: 0.12 });
        if (cut > 12) p.label('depth: light is near', -5, 4.1, 'signal', 'right');
        if (cut < 18) p.label('colour', 5, 4.1, 'signal', 'left');
      },
    },
    {
      say: 'It shines {danger:dots} on everything and looks with two eyes. The nearer a dot is, the further apart the two eyes see it.',
      alt: 'A camera bar with two eyes above a parcel. The parcel grows towards the camera, and in the two overlaid pictures the dot moves apart.',
      seconds: 7, still: 3.5,
      draw(p, t) {
        const high = mix(0.4, 3.4, swing(t, 7)), table = -2.1, y = table + high, d = 3.75 - y, gap = 8.8 / d;
        p.floor(table);
        parcel(p, 0, table, 2.4, high);
        for (const side of [-1, 1]) p.line([[0, y], [side * 1.1, 3.75]], 'signal', { width: 0.08 });
        p.line([[0, 3.75], [0, y]], 'danger', { width: 0.05, dash: true });
        eyes(p, 0, 3.75);
        p.disc(0, y, 0.17, { fill: 'danger', thick: 0 });
        p.measure([2, y], [2, 3.75], d < 3 ? 'near' : 'far', 'signal', { side: 'right' });
        // Both pictures on top of each other: the left eye has the dot on its right.
        p.box(0, -3.75, 8.6, 1.5, { fill: 'rubber', round: 0.2 });
        p.label('both pictures, one over the other', 0, -3, 'signal', 'up');
        for (const side of [-1, 1]) {
          p.disc((side * gap) / 2, -3.75, 0.2, { fill: 'danger', thick: 0 });
          p.text(side < 0 ? 'R' : 'L', side * (gap / 2 + 0.55), -3.75, { size: 0.5, color: 'white' });
        }
        p.arrow(0, -3.75, gap / 2 - 0.25, 0, 'white', { width: 0.12 });
        p.arrow(0, -3.75, 0.25 - gap / 2, 0, 'white', { width: 0.12 });
      },
    },
    {
      say: 'Now pick one slice of {d:distance}. Only the pixels inside it turn {h:green}. The table has a distance too.',
      alt: 'Three parcels under a depth camera, and the depth picture below them. A thin slice moves up and down. Where it cuts a parcel top, that parcel turns green in the picture.',
      drag: { d: { label: 'Slice distance', min: 0.58, max: 0.92, value: 0.92, step: 0.01, at: ({ d }) => [5.3, LENS - d * UNIT] } },
      draw(p, t, { d }) {
        const y = LENS - d * UNIT, lit = (high: number) => Math.abs(H - high - d) < SLICE;
        p.floor(TABLE);
        eyes(p, -1.3, LENS, 0.6);
        for (const [x, high] of ROW) {
          parcel(p, x, TABLE, 1.7, high * UNIT);
          if (lit(high)) p.box(x, TABLE + high * UNIT, 1.7, 0.16, { fill: 'goal', round: 0.05, thick: 0 });
        }
        if (lit(0)) p.box(-1.3, TABLE - 0.03, 8.4, 0.16, { fill: 'goal', round: 0.05, thick: 0 });
        p.area([[-5.6, y - SLICE * UNIT], [5.3, y - SLICE * UNIT], [5.3, y + SLICE * UNIT], [-5.6, y + SLICE * UNIT]], 'goal', 0.3 + 0.12 * Math.sin(t * 4));
        p.measure([3.6, y], [3.6, LENS], `${num(d, 2)} m`, 'signal', { side: 'right' });
        // The same parcels in the depth picture, right below themselves. Real pixels tremble a little.
        const shimmer = Math.floor(t * 8);
        screen(p, -1.3, -4.05, 8.4, 42, 6, (col, row) => {
          const x = -5.5 + (col + 0.5) * 0.2, found = row > 0 && row < 5 ? ROW.find((r) => Math.abs(r[0] - x) < 0.85) : undefined, high = found ? found[1] : 0;
          return lit(high) ? '#1fae63' : shades(H - high + 0.004 * noise(col + 50 * row + 300 * shimmer));
        });
      },
    },
    {
      say: 'The camera hangs {H:0.92 m} above the table. A top that is {d:closer} than that belongs to something with a {h:height}.',
      alt: 'A camera above a parcel that grows. The distance from the camera to its top and the height of the parcel always add up to the height of the camera.',
      seconds: 8, still: 5,
      formula: 'h = H - d',
      twice: 'Twice as {h:tall}: the {d:distance} is not halved. It only shrinks by the extra {h:height}.',
      numbers(_, t) {
        const h = Math.round(100 * track(t, [[1.2, 0.15], [3, 0.3], [6.4, 0.3], [7.6, 0.15]])) / 100;
        return { H, h, d: H - h };
      },
      draw(p, _, { d, h }) {
        const table = -3.4, unit = 7.6, lens = table + H * unit, top = table + h * unit;
        p.floor(table);
        eyes(p, 0, lens, 0.8);
        p.line([[0, lens], [0, top]], 'danger', { width: 0.06, dash: true });
        parcel(p, 0, table, 2.2, h * unit);
        p.box(0, top, 2.2, 0.16, { fill: 'goal', round: 0.05, thick: 0 });
        p.line([[-4, lens], [2.6, lens]], 'signal', { width: 0.04, dash: true });
        p.line([[1.1, top], [2.6, top]], 'signal', { width: 0.04, dash: true });
        p.line([[-3, table], [-3, lens]], 'ink', { width: 0.1 });
        for (const y of [table, lens]) p.line([[-3.2, y], [-2.8, y]], 'ink', { width: 0.1 });
        p.label(`camera ${num(H, 2)} m`, -3, 0.4, 'signal', 'left');
        p.measure([2.2, top], [2.2, lens], `${num(d, 2)} m`, 'signal', { side: 'right' });
        p.measure([2.2, table], [2.2, top], `${num(h, 2)} m`, 'goal', { side: 'right' });
      },
    },
    {
      say: 'Robots empty bins of equal parts like this. The {d:nearest} part lies on top, so it goes first. In the game, the table moves too.',
      alt: 'A bin full of equal grey rings under a depth camera. A slice moves down until the topmost one lights up, and a gripper lifts it out.',
      seconds: 8, still: 3.6,
      draw(p, t) {
        const floor = -3.8, slice = mix(3, 0.05, ease(t, 0.4, 2.2)), found = t > 2.1, up = ease(t, 4.6, 6), hand = mix(3.2, 0.62, ease(t, 2.6, 4)) + 2.4 * up;
        const pile: P[] = [[-3.1, -3.1], [-1.4, -3.15], [0.4, -3.1], [2.2, -3.15], [-2.3, -1.75], [-0.4, -1.8], [1.4, -1.75], [2.9, -1.95], [0.5, -0.45]];
        p.floor(floor);
        pile.forEach(([x, y], i) => {
          const top = i === pile.length - 1, at = top ? y + 2.4 * up : y;
          p.disc(x, at, 0.78, { fill: 'stone' });
          p.disc(x, at, 0.36, { fill: 'iron', thick: 0 });
          if (top && found) p.arc(x, at, 0.78, 0.6, Math.PI - 0.6, 'goal', { width: 0.24 });
        });
        for (const side of [-1, 1]) p.box(side * 4.1, -2.5, 0.3, 2.6, { fill: 'card', round: 0.08 });
        p.box(0, floor + 0.1, 8.4, 0.3, { fill: 'card', round: 0.08 });
        p.at(-3.6, 3.7, {}, () => eyes(p, 0, 0, 0.6));
        if (t < 4) p.area([[-4.6, slice - 0.15], [4.6, slice - 0.15], [4.6, slice + 0.15], [-4.6, slice + 0.15]], 'goal', 0.35);
        if (t < 4.4) p.measure([-3.6, slice], [-3.6, 3.7], 'nearest', 'signal', { side: 'right' });
        arm(p, [[5.2, 1.6], [3.4, 4.2], [0.5, Math.max(1.9, hand + 1.1)], [0.5, hand - 0.2]], { width: 0.36 });
        p.disc(0.5, hand - 0.25, 0.34, { fill: 'rubber', thick: 0.05 });
        tick(p, 2.2, 1.9, t - 6, 0.55);
      },
    },
  ],
  live: {
    formula: 'h = H - d',
    say: ({ h }) => (h > 0.03 ? `Your slice is {h:${num(100 * h)} cm} above the table.` : h < -0.03 ? 'Your slice is below the table.' : 'Your slice is on the table.'),
  },
  won: ({ lastH, lastD }) => `At the last grab the table was ${num(lastH, 2)} m away and the top {d:${num(lastD, 2)} m}. The table moved all the time, but the difference stayed: {h:${num(100 * (lastH - lastD))} cm}, the parcel.`,
});
