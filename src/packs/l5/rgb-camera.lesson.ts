import { axes, cross, DEG, defineLesson, ease, mix, num, robot, tick, track } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { camera, rgb, screen } from './learn-l5-vision.ts';

const F = 99; // pixels: the zoom of the camera in the game
const SMALL = 0.06, LARGE = 0.16; // width in metres, as in the game
const photoWidth = (width: number, distance: number) => (F * width) / distance;

/** What the camera of the second step sees: a ball in front of a wall, on a table. */
function pixel(col: number, row: number): [number, number, number] {
  const x = (col - 8.5) / 4.6, y = (6.5 - row) / 4.6, d = Math.hypot(x, y);
  if (d < 1) {
    const light = 0.72 + 0.28 * Math.max(-0.6, (y - x) * 0.7);
    return [232 * light, 180 * light, 184 * light];
  }
  return row > 9 ? [150, 107, 146] : [230, 236, 242];
}
const PIXELS = [[7, 4], [2, 2], [13, 11]] as const; // the ball, the wall, the table

/** A photo print with a white rim. */
function photo(p: Pen, x: number, y: number, w: number, h: number): void {
  p.box(x, y, w, h, { fill: 'white', round: 0.12 });
  p.box(x, y + h * 0.14, w - 0.36, h * 0.72 - 0.36, { fill: '#e6ecf2', round: 0, thick: 0 });
  p.box(x, y - h / 2 + 0.18 + h * 0.16, w - 0.36, h * 0.32, { fill: rgb(169, 138, 166), round: 0, thick: 0 });
}

export default defineLesson({
  symbols: {
    w: { name: 'width in photo', color: 'velocity', unit: 'px' },
    f: { name: 'zoom', unit: 'px' },
    W: { name: 'true width', color: 'goal', unit: 'cm', times: 100 },
    d: { name: 'distance', color: 'signal', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'In the photo, both balls look equally big. From above, you see that one is large and further away. A robot cannot trust the photo alone.',
      alt: 'A photo shows two balls of the same size. Then a view from above appears: one ball is small and near, the other large and far.',
      seconds: 9, still: 8,
      draw(p, t) {
        const open = ease(t, 2.6, 3.8), lens: P = [-3.8, -2.1], up = 11 * DEG, y = mix(0, 2.9, open), k = mix(1.45, 1, open);
        p.mat();
        p.fade(open, () => {
          for (const [width, distance, side, fill] of [[LARGE, 0.8, 1, 'sky'], [SMALL, 0.3, -1, 'rose']] as const) {
            const far = distance * 10.5 * ease(t, 3.4, 4.6), spread = Math.asin(0.1);
            for (const edge of [-spread, spread]) p.line([lens, [lens[0] + 8.9 * Math.cos(side * up + edge), lens[1] + 8.9 * Math.sin(side * up + edge)]], 'white', { width: 0.05, alpha: 0.6 });
            const at: P = [lens[0] + far * Math.cos(side * up), lens[1] + far * Math.sin(side * up)];
            p.line([lens, at], 'signal', { width: 0.08 });
            p.disc(...at, width * 5.25, { fill });
            if (t > 4.8) p.label(`${num(distance, 2)} m`, at[0], at[1] + side * width * 5.25, 'signal', side > 0 ? 'up' : 'down');
          }
          camera(p, ...lens, { size: 0.9 });
        });
        p.at(0, y, { scale: k }, () => {
          photo(p, 0, 0, 6, 3.5);
          for (const side of [-1, 1]) p.disc(side * 1.4, 0.3, 0.72, { fill: side < 0 ? 'rose' : 'sky', thick: 0.04 });
          if (t < 2.8) p.text('?', 0, 0.35, { size: 1.2 });
        });
      },
    },
    {
      say: 'Zoom in. Every pixel is just three numbers: red, green and blue. None of them says how far away the ball is.',
      alt: 'A photo of a ball made of large pixels. One pixel at a time is enlarged, and three bars show its red, green and blue. The distance stays unknown.',
      seconds: 9, still: 7,
      draw(p, t) {
        const turn = Math.min(2, Math.floor(t / 3)), [col, row] = PIXELS[turn], size = 5.2 / 16, pop = ease(t - turn * 3, 0, 0.5);
        p.mat();
        screen(p, -2.9, 0.7, 5.2, 16, 12, (c, r) => rgb(...pixel(c, r)));
        const x = -5.5 + (col + 0.5) * size, y = 0.7 + 6 * size - (row + 0.5) * size, value = pixel(col, row);
        for (const side of [-1, 1]) p.line([[x + size / 2, y + (side * size) / 2], [1.35, 3 + side * 1.05]], 'white', { width: 0.06, alpha: pop });
        p.box(x, y, size + 0.16, size + 0.16, { fill: 'ink', round: 0.05, thick: 0 });
        p.box(x, y, size, size, { fill: rgb(...value), round: 0, thick: 0 });
        p.box(2.4, 3, 2.1, 2.1, { fill: rgb(...value), round: 0.1 });
        p.box(3.25, -0.75, 4.6, 4.5, { fill: 'white', round: 0.25 });
        (['#c4574f', '#4d9a68', '#4c73c2'] as const).forEach((fill, i) => {
          const at = 0.95 - i * 0.95, long = Math.max(0.3, (value[i] / 255) * 2.35 * pop);
          p.text('RGB'[i], 1.45, at, { size: 0.55 });
          p.box(1.9 + long / 2, at, long, 0.5, { fill, round: 0.08, thick: 0.03 });
          p.text(String(Math.round(value[i])), 5.35, at, { size: 0.5, align: 'right' });
        });
        p.text('how far?', 1.25, -2.25, { size: 0.5, align: 'left' });
        cross(p, 4.95, -2.25, t - turn * 3 - 0.8, 0.36);
      },
    },
    {
      say: 'Slide the {W:ball} away. Its light comes through the lens in a thinner fan, so its {w:picture} gets smaller.',
      alt: 'A camera cut open, from the side. Light from a ball goes through the lens and makes an upside-down picture inside. The further the ball, the smaller the picture.',
      drag: { d: { label: 'Distance', min: 0.25, max: 1, value: 0.3, step: 0.01, at: ({ d }) => [-2.6 + 7.4 * d, -3.6] } },
      numbers: ({ d }) => ({ w: photoWidth(LARGE, d) }),
      draw(p, t, { d, w }) {
        const lens: P = [-2.6, -1.4], deep = 2.1, ball: P = [lens[0] + 7.4 * d, lens[1]], size = (LARGE / 2) * 7.4, image = (deep * LARGE) / 2 / d;
        p.floor(-3.6);
        // The camera, cut open: walls, the sensor at the back and the hole of the lens.
        p.box(-3.8, lens[1], 2.9, 2.7, { fill: 'graphite', round: 0.2 });
        p.box(-3.7, lens[1], 2.3, 2.2, { fill: '#e9ecf4', round: 0.1, thick: 0 });
        p.box(lens[0] - 0.02, lens[1], 0.56, 0.3, { fill: '#e9ecf4', round: 0, thick: 0 });
        p.box(lens[0] - deep - 0.1, lens[1], 0.2, 2.2, { fill: 'steel', round: 0.05, thick: 0 });
        p.line([[ball[0], -3.6], [ball[0], lens[1]]], 'graphite', { width: 0.12 });
        for (const side of [-1, 1]) {
          p.line([[ball[0], ball[1] + side * size], [lens[0] - deep, lens[1] - side * image]], 'velocity', { width: 0.06 });
          const k = (t * 0.5 + (side > 0 ? 0.5 : 0)) % 1;
          p.disc(mix(ball[0], lens[0] - deep, k), mix(ball[1] + side * size, lens[1] - side * image, k), 0.1, { fill: 'velocity', thick: 0 });
        }
        p.disc(...ball, size, { fill: 'sky' });
        p.line([[lens[0] - deep, lens[1] - image], [lens[0] - deep, lens[1] + image]], 'velocity', { width: 0.24 });
        // What that camera shows.
        photo(p, 2.4, 2.75, 5.4, 3.7);
        const radius = w * 0.0205;
        p.disc(2.4, 3, radius, { fill: 'sky', thick: 0.03 });
        p.measure([2.4, 3 + radius], [2.4, 3 - radius], '', 'velocity', { off: radius + 0.3 });
        p.label('the photo', -0.3, 3.9, 'velocity', 'left');
        p.measure([lens[0], -3], [ball[0], -3], `${num(d, 2)} m`, 'signal');
      },
    },
    {
      say: 'Follow the {w:photo width} across the graph. A small ball nearby and a large ball far away look just the same.',
      alt: 'A graph of the size in the photo against the distance. A large ball slides down its curve. A small ball on a lower curve has the same size in the photo at a much shorter distance.',
      seconds: 8, still: 7,
      formula: 'w = f * W / d',
      twice: 'Twice as {d:far}: half the {w:width}. Twice as {W:wide} and twice as {d:far}: the same photo!',
      numbers(_, t) {
        const d = track(t, [[1, 0.4], [3.2, 0.8], [6.8, 0.8], [7.8, 0.4]]);
        return { f: F, W: LARGE, d, w: photoWidth(LARGE, d) };
      },
      draw(p, _, { d, w }) {
        const graph = axes(p, { x: 0, y: 0, w: 11.6, h: 9.2, from: [0, 0], to: [1, 60], names: ['distance, m', 'width in the photo, pixels'], marksX: [0.2, 0.4, 0.6], marksY: [0, 20, 40] });
        for (const [width, fill] of [[SMALL, 'rose'], [LARGE, 'sky']] as const) {
          const line: P[] = [];
          for (let x = photoWidth(width, 60); x <= 1; x += 0.01) line.push([x, photoWidth(width, x)]);
          graph.line(line, fill, { width: 0.16 });
        }
        const near = (d * SMALL) / LARGE, [x, y] = graph.at(d, w), [nx] = graph.at(near, w), size = w * 0.0225;
        p.line([graph.at(0, w), [x, y]], 'velocity', { width: 0.07, dash: true });
        for (const a of [near, d]) graph.line([[a, 0], [a, w]], 'signal', { width: 0.05, dash: true });
        p.disc(nx, y, size, { fill: 'rose', thick: 0.05 });
        p.disc(x, y, size, { fill: 'sky', thick: 0.05 });
        p.label('large ball', x, y + size, 'goal', 'up');
        p.label('small ball', nx, y + size, 'goal', 'up');
        p.label(`${num(w)} px`, graph.at(0, w)[0] + 0.3, y, 'velocity', 'up');
      },
    },
    {
      say: 'A colour camera tells a robot what it sees, but not how {d:far} away it is. The robot has to work that out. In the game, that is your job.',
      alt: 'A robot looks at three coloured balls on a belt. It names each colour at once, and has a question mark for the distance.',
      seconds: 6, still: 4.5,
      draw(p, t) {
        const eye: P = [-3.6, 0.35];
        p.floor(-3.9);
        robot(p, -3.6, -3.9, { size: 5.6, look: 0.9, mood: t > 1 && t < 5.6 ? 'happy' : 'calm' });
        ([['sky', LARGE, 0.4, -2.7], ['mint', 0.1, 2.7, -1.5], ['rose', SMALL, 4.6, -0.3]] as [Paint, number, number, number][]).forEach(([fill, width, x, low], i) => {
          const size = width * 5, y = low + size, half = size + 0.25, seen = ease(t, 0.5 + i * 0.7, 0.9 + i * 0.7);
          p.box(x, (low - 3.9) / 2, 1.3, low + 3.9, { fill: 'wood', round: 0.08 });
          p.fade(ease(t, 3 + i * 0.3, 3.4 + i * 0.3), () => p.text('? m', x, (low - 3.9) / 2 - 0.1, { size: 0.46 }));
          p.fade(seen, () => {
            p.line([[eye[0] + 0.7, eye[1]], [mix(eye[0] + 0.7, x, 1), y]], 'signal', { width: 0.05, dash: true });
            p.line([[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half], [x - half, y - half]], 'signal', { width: 0.08 });
          });
          p.disc(x, y, size, { fill });
          tick(p, x, y + half + 0.55, t - 0.8 - i * 0.7, 0.34);
        });
      },
    },
  ],
  live: {
    formula: 'w ~ f * W / d',
    say: ({ ring }) => `Its ring in the photo: {w:${num(ring)} px}.`,
  },
  won: ({ near, far }) => `The smallest ball looked biggest: it stood {d:${num(near, 2)} m} from the lens, the largest one {d:${num(far, 2)} m}. The photo alone shows neither.`,
});
