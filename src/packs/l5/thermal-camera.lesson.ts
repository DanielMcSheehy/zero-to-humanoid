import { axes, clamp, defineLesson, during, ease, mix, noise, num, robot, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { css, heat } from '../../viz/palette.ts';
import { screen } from './learn-l5-vision.ts';

const ROOM = 21, LOW = 20.5, MUG = 58; // °C, as in the game: everything at 20.5 or below is blue
/** Colour of a temperature when red means `high`. */
const colour = (celsius: number, high: number) => css(heat((celsius - LOW) / (high - LOW)));

/** A workbench: a mug, a motor and a hand print on the wall. `hot` paints everything by its warmth. */
function bench(p: Pen, hot: boolean): void {
  const paint = (cold: string, celsius: number) => (hot ? colour(celsius, 60) : cold), thick = hot ? 0 : 0.1;
  p.bleed(() => p.box(0, 0.6, 30, 12, { fill: paint('#d9d3e0', ROOM), round: 0, thick: 0 }));
  p.bleed(() => p.box(0, -4.6, 30, 3, { fill: paint('wood', ROOM + 1), round: 0, thick }));
  // Somebody leaned on the wall a moment ago. Light shows nothing of it.
  if (hot) for (const [x, y, w, h] of [[-0.1, 1.5, 1.15, 1.1], [-0.52, 2.55, 0.24, 1], [-0.18, 2.75, 0.24, 1.2], [0.16, 2.65, 0.24, 1.1], [0.48, 2.4, 0.22, 0.8], [0.72, 1.6, 0.6, 0.26]]) p.box(x, y, w, h, { fill: colour(30, 60), round: 0.14, thick: 0 });
  // A mug of coffee.
  p.arc(-2.72, -1.95, 0.6, -1.5, 1.5, paint('#d49aa0', 44), { width: 0.26 });
  p.box(-3.7, -2, 1.9, 2.3, { fill: paint('rose', 50), round: 0.16, thick });
  p.box(-3.7, -0.95, 1.6, 0.3, { fill: paint('#7a5a44', MUG), round: 0.12, thick: 0 });
  // A motor that works hard.
  p.box(3.4, -2.05, 2.6, 2.1, { fill: paint('steel', 41), round: 0.2, thick });
  for (let i = 0; i < 4; i++) p.box(2.6 + i * 0.53, -2.05, 0.2, 1.7, { fill: paint('#8e97a8', 45), round: 0.06, thick: 0 });
  p.box(1.8, -2.05, 0.9, 0.3, { fill: paint('graphite', 34), round: 0.05, thick: 0 });
}

const KEYS = [-3.6, 0, 3.6], PRESSED = [0.6, 2.1, 3.6], TAU_COOL = 4.2; // when each key was pressed; the seconds in which a print loses two thirds of its warmth
/** Degrees above the room of a print, in the time of this picture. */
const warmth = (key: number, t: number) => (t < PRESSED[key] ? 0 : 7 * ease(t, PRESSED[key], PRESSED[key] + 0.25) * Math.exp(-(t - PRESSED[key]) / TAU_COOL));

// Three prints and a mug, as the camera of step 3 sees them: column, row, degrees above the room.
const PRINTS = [[7, 6, 7], [16, 13, 4.3], [7, 14, 2.7]] as const;
function seen(col: number, row: number): number {
  const mug = Math.hypot(col + 0.5 - 24, row + 0.5 - 5.5);
  if (mug < 3.2) return mug < 2.4 ? MUG : MUG - 8;
  let celsius = ROOM + 0.08 * noise(col + 30 * row);
  for (const [x, y, above] of PRINTS) celsius += above * Math.exp(-((col + 0.5 - x) ** 2 + (row + 0.5 - y) ** 2) / 5);
  return celsius;
}
/** Height of a temperature on the big thermometer of step 3. */
const up = (celsius: number) => -3.7 + ((celsius - 20) / 40) * 7.6;

export default defineLesson({
  symbols: {
    s: { name: 'place on scale', color: 'signal', unit: '%', times: 100 },
    T: { name: 'temperature', color: 'danger', unit: '°C' },
    T_blue: { name: 'blue end', unit: '°C', digits: 1 },
    T_red: { name: 'red end', color: 'player', unit: '°C', digits: 1 },
  },
  steps: [
    {
      say: 'Rescue robots find people in the dark by their warmth. Everything glows in {danger:infrared}, which no eye can see, and warm things glow more.',
      alt: 'A workbench with a mug, a motor and an empty wall. A round lens slides over it. Inside the lens the mug is red, the motor is orange, and a hand print appears on the wall.',
      seconds: 9, still: 4.4,
      draw(p, t) {
        const x = track(t, [[0.4, -3.6], [2, -3.6], [3.4, 0], [5, 0], [6.4, 3.3], [7.8, 3.3], [8.8, -3.6]]), y = track(t, [[2, -1.7], [3.4, 1.9], [5, 1.9], [6.4, -1.9], [7.8, -1.9], [8.8, -1.7]]);
        bench(p, false);
        p.window(x, y, 1.95, () => bench(p, true));
        p.arc(x, y, 2.02, 0, TAU, 'graphite', { width: 0.3 });
        p.bar([x + 1.5, y - 1.5], [x + 2.3, y - 2.3], 0.4, { fill: 'graphite' });
        const name = during(t, 0.3, 2.2) > 0.5 ? 'hot coffee' : during(t, 3.2, 5.2) > 0.5 ? 'a hand was here' : during(t, 6.2, 8) > 0.5 ? 'a busy motor' : '';
        p.label(name, x, y + 2.1, 'danger', 'up');
      },
    },
    {
      say: 'A finger warms a key a little. Then the print cools, quickly at first. The {danger:first} print had the most time to cool.',
      alt: 'A finger presses three keys, one after the other. Each leaves a warm spot. A graph shows three curves that fall: the key pressed first is the coolest at the end.',
      seconds: 9, still: 7.6,
      draw(p, t) {
        p.mat();
        KEYS.forEach((x, key) => {
          const above = warmth(key, t);
          screen(p, x, 2.65, 2.9, 11, 11, (c, r) => colour(ROOM + above * Math.exp(-((c - 5) ** 2 + (r - 5) ** 2) / 9), ROOM + 7.5));
          if (t > PRESSED[key] + 0.5) p.label(`${num(ROOM + above, 1)} °C`, x, 1.15, 'danger', 'down');
        });
        const graph = axes(p, { x: 0, y: -2.6, w: 11.4, h: 4.3, from: [0, 0], to: [9, 8], names: ['time', 'warmer than the room, °C'], marksY: [0, 4] });
        KEYS.forEach((_, key) => {
          if (t < PRESSED[key]) return;
          const line: P[] = [];
          for (let s = PRESSED[key]; s <= t; s += 0.05) line.push([s, warmth(key, s)]);
          graph.line(line, 'danger', { width: 0.12 });
          graph.dot(t, warmth(key, t), 'danger', 0.2);
          p.text(String(key + 1), ...graph.at(PRESSED[key] + 0.25, 7.6), { size: 0.45 });
        });
        // The finger: it comes down on a key, and leaves.
        const next = PRESSED.findIndex((at) => t < at + 0.55), key = next < 0 ? 2 : next, down = next < 0 ? 0 : during(t, PRESSED[key] - 0.45, PRESSED[key] + 0.55, 0.35);
        if (down > 0) p.bleed(() => p.bar([KEYS[key] + 0.2, 6.3], [KEYS[key], mix(5.6, 2.75, down)], 0.95, { fill: 'rose' }));
      },
    },
    {
      say: 'The camera paints temperatures, and you choose which one is {T_red:red}. Set it too high, and small differences drown in blue.',
      alt: 'A thermal picture of three finger prints and a hot mug, next to a colour scale from 20 to 60 degrees. Lowering the red end stretches the colours, and the faint prints appear.',
      drag: { T_red: { label: 'Red means', min: 24, max: 60, value: 60, step: 0.5, at: ({ T_red }) => [3.75, up(T_red)] } },
      numbers: ({ T_red }) => ({ T: 28, T_blue: LOW, s: (28 - LOW) / (T_red - LOW) }),
      formula: 's = (T - T_blue) / (T_red - T_blue)',
      twice: 'Half the span from blue to {T_red:red}: twice as far up the scale. Above 100 % all is just red.',
      draw(p, _, { T, T_red, s }) {
        p.mat();
        screen(p, -2.55, 0.2, 6.3, 30, 20, (c, r) => colour(seen(c, r), T_red));
        // The scale: temperatures stay where they are, the colours stretch.
        p.box(4.55, 0.1, 2.6, 8.8, { fill: 'white', round: 0.25 });
        const slices = 76;
        for (let i = 0; i < slices; i++) p.box(3.75, up(20 + ((i + 0.5) * 40) / slices), 0.62, 0.14, { fill: colour(20 + ((i + 0.5) * 40) / slices, T_red), round: 0, thick: 0 });
        for (const mark of [20, 30, 40, 50, 60]) p.text(`${mark}°`, 5.2, up(mark), { size: 0.44 });
        p.line([[2.9, up(T)], [4.75, up(T)]], 'danger', { width: 0.12 });
        p.measure([2.9, up(LOW)], [2.9, up(T)], '', 'signal');
        p.label(s > 1 ? 'off the scale' : `${num(100 * s)} %`, 2.9, up((LOW + T) / 2) - 0.3, 'signal', 'left');
        p.label(`print ${num(T)} °C`, 2.9, up(T) + 0.2, 'danger', 'left');
        p.label('red', 3.2, up(T_red), 'player', 'left');
      },
    },
    {
      say: 'The same picture shows a robot which motor runs too hot. Be quick when you play: the finger prints fade while you look.',
      alt: 'A dark hall with a robot and three equal motors. On the screen of its thermal camera the middle one slowly turns red.',
      seconds: 7, still: 3.6,
      draw(p, t) {
        const hot = track(t, [[1, 28], [3.4, 74], [6.2, 74], [7, 28]]), motors = [[-0.9, 27], [1.9, hot], [4.7, 29]] as const, found = hot > 62;
        p.bleed(() => p.box(0, 0, 40, 14, { fill: '#232a45', round: 0, thick: 0 }));
        p.floor(-3.9);
        for (const [x] of motors) {
          p.box(x, -3.1, 1.9, 1.6, { fill: 'graphite', round: 0.15 });
          p.disc(x, -3.1, 0.5, { fill: 'iron', thick: 0 });
        }
        robot(p, -4.2, -3.9, { size: 4.2, look: 0.8, mood: found ? 'worried' : 'calm' });
        // Its thermal picture, every motor right above itself.
        screen(p, 1.9, 1.3, 7.4, 37, 20, (c, r) => {
          const x = 1.9 + (c - 18) * 0.2, y = (9.5 - r) * 0.2;
          let celsius: number = ROOM;
          for (const [at, warm] of motors) if (Math.abs(x - at) < 0.95 && Math.abs(y) < 0.8) celsius = Math.hypot(x - at, y) < 0.6 ? warm : mix(ROOM, warm, 0.6);
          return css(heat(clamp((celsius - 15) / 60)));
        });
        p.label(`${num(hot)} °C`, 1.9, 2.4, 'danger', 'up');
      },
    },
  ],
  live: {
    formula: 's = (T - T_blue) / (T_red - T_blue)',
    every: 0.3,
    say: ({ s, T }) => (s > 1.02 ? `The newest print, {T:${num(T, 1)} °C}: off the scale.` : `The newest print: {T:${num(T, 1)} °C}.`),
  },
  won: ({ above, share, T_red }) => `At the end the newest print was only {T:${num(above, 1)} °C} warmer than the room. With red at {T_red:${num(T_red, 1)} °C} it still filled ${num(100 * share)} % of the scale.`,
});
