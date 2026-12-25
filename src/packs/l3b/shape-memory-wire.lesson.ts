import { axes, clamp, DEG, defineLesson, ease, face, mix, num, robot, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { css, heat } from '../../viz/palette.ts';

// The wire of the game.
const ROOM = 25, HOTTEST = 170, COOLING = 2.4; // °C, °C, s
const WARM = [86, 98], COLD = [72, 60];
const hue = (degrees: number) => css(heat((degrees - ROOM) / (HOTTEST - ROOM)));
const shrunk = (degrees: number, warming: boolean) => clamp(warming ? (degrees - WARM[0]) / (WARM[1] - WARM[0]) : (degrees - COLD[1]) / (COLD[0] - COLD[1]));

/** A paper clip. `bent` 1 is out of shape: the same wire, with other bends. Its middle is at 0, 0. */
function clip(bent: number): P[] {
  const parts: [long: number, turn: number][] = [[2.2, 0], [0.5 * Math.PI, Math.PI], [2.8, 0], [0.68 * Math.PI, Math.PI], [3.3, 0], [0.86 * Math.PI, Math.PI], [2.4, 0]];
  const points: [number, number][] = [[0, 0]];
  let a = 90 * DEG, i = 0, x = 0, y = 0;
  for (const [long, turn] of parts) for (let k = 0; k < 14; k++, i++) {
    a += mix(turn / 14, 0.045 + 0.2 * Math.sin(i * 0.23), bent);
    x += (long / 14) * Math.cos(a);
    y += (long / 14) * Math.sin(a);
    points.push([x, y]);
  }
  const xs = points.map((q) => q[0]), ys = points.map((q) => q[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  return points.map(([px, py]) => [px - mx, py - my]);
}

/** The wire, with a dark rim: at some temperatures it is as pale as the wall. */
function hotWire(p: Pen, points: readonly P[], degrees: number, width = 0.2): void {
  p.line(points, 'graphite', { width: width + 0.1 });
  p.line(points, hue(degrees), { width });
}

const COLUMNS = 9, ROWS = 4;
/** Where column i, row j stands when everything leans by `lean`, like books on a shelf. */
const leaning = (i: number, j: number, lean: number, wide: number, high: number): P => [(i * wide) / Math.cos(lean) + j * high * Math.sin(lean), j * high * Math.cos(lean)];

function thermometer(p: Pen, x: number, y: number, h: number, degrees: number): void {
  p.box(x, y, 0.56, h, { fill: 'white', round: 0.28 });
  p.disc(x, y - h / 2, 0.48, { fill: 'danger', thick: 0.04 });
  const high = (h - 0.6) * clamp((degrees - 10) / 130);
  p.box(x, y - h / 2 + high / 2 + 0.1, 0.24, high + 0.2, { fill: 'danger', round: 0.12, thick: 0 });
}

const COOL = { x: 0, y: -0.7, w: 11.4, h: 7.6, from: [0, 10] as P, to: [5, 172] as P };
/** The same place as in the graph, for the knob. */
function coolingGraph(s: number, degrees: number): P {
  const x0 = COOL.x - COOL.w / 2 + 0.85, x1 = COOL.x + COOL.w / 2 - 0.35, y0 = COOL.y - COOL.h / 2 + 0.75, y1 = COOL.y + COOL.h / 2 - 0.72;
  return [x0 + (s / 5) * (x1 - x0), y0 + ((degrees - 10) / 162) * (y1 - y0)];
}

export default defineLesson({
  symbols: {
    T: { name: 'wire', color: 'danger', unit: '°C' },
    T_room: { name: 'room', unit: '°C' },
    tau: { name: 'slowness', sign: 'τ', unit: 's', digits: 1 },
    c: { name: 'cooling', color: 'signal', unit: '°C/s' },
  },
  steps: [
    {
      say: 'Some robots are too small for any motor. This wire of nickel and titanium moves by itself: bent out of shape, it springs back in {T:hot} water.',
      alt: 'A robot holds a badly bent wire over a glass of steaming water. The wire falls in and springs back into a paper clip.',
      seconds: 7,
      still: 5.4,
      draw(p, t) {
        const fall = ease(t, 1.6, 2.5), bent = 1 - ease(t, 3, 3.5) * (1 + 0.12 * Math.sin((t - 3) * 14) * Math.exp(-3 * Math.max(0, t - 3)));
        p.floor(-4.4);
        const y = mix(2.6, -1.9, fall);
        const wire = clip(bent).map(([x, h]): P => [mix(1.9, 2.5, fall) + x * mix(0.62, 0.86, 1 - bent), y + h * mix(0.62, 0.86, 1 - bent)]), held = wire.reduce((a, b) => (b[0] < a[0] ? b : a)), away = ease(t, 1.6, 2);
        robot(p, -3.7, -4.4, { size: 6.4, mood: t > 3.4 ? 'happy' : 'calm', look: 0.8, right: [mix(held[0], -0.9, away), mix(held[1], 0.4, away)] });
        p.box(2.5, -1.9, 5.2, 4.9, { fill: '#cfe4f5', round: 0.3, thick: 0.05 });
        p.box(2.5, -2.3, 4.8, 3.8, { fill: '#e79a86', round: 0.25, thick: 0 });
        for (let i = 0; i < 9; i++) {
          const k = (t * 0.45 + i * 0.37) % 1;
          p.fade(1 - k, () => p.disc(0.6 + 0.46 * i + 0.1 * Math.sin(t * 5 + i), -4 + 3.4 * k, 0.09 + 0.05 * (i % 3), { fill: 'white', thick: 0 }));
        }
        for (let i = 0; i < 3; i++) p.line(Array.from({ length: 9 }, (_, j): P => [1.2 + 1.4 * i + 0.16 * Math.sin(j * 0.9 + t * 3 + i), 0.9 + 0.2 * j]), 'white', { width: 0.14, alpha: 0.7 });
        p.line(wire, fall < 1 ? '#5b6d8c' : hue(mix(ROOM, 130, ease(t, 2.5, 3.2))), { width: 0.2 });
        p.label(t > 3.4 ? 'its old shape' : 'bent, and it stays bent', -3, 3.9, t > 3.4 ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'In the cold, its atoms lean like books on a shelf. {T:Heat} stands them up, and upright books need less room, so the wire gets shorter.',
      alt: 'Books lean on a shelf, and rows of atoms lean in the same way. When the thermometer rises, both stand upright and take less width.',
      seconds: 8,
      still: 4.4,
      draw(p, t) {
        const hot = track(t, [[0, 0], [1.2, 0], [3.2, 1], [5.4, 1], [7.4, 0]]), up = ease(hot, 0.45, 0.8), lean = mix(32, 0, up) * DEG, degrees = mix(ROOM, 110, hot);
        p.mat();
        const x = -5.1, books = ['sky', 'rose', 'mint', 'brass', 'sky', 'stone', 'rose', 'mint', 'sky'];
        p.box(-0.9, 0.55, 9.2, 0.35, { fill: 'wood' });
        for (let i = 0; i < COLUMNS; i++) {
          const a = leaning(i, 0, lean, 0.72, 2.9), b = leaning(i, 1, lean, 0.72, 2.9), w = 0.66 / Math.cos(lean);
          p.shape([[x + a[0], 0.76 + a[1]], [x + b[0], 0.76 + b[1]], [x + b[0] + w, 0.76 + b[1]], [x + a[0] + w, 0.76 + a[1]]], { fill: books[i], round: 0.05 });
        }
        const wide = 0.78, high = 0.82, y = -3.2, at = (i: number, j: number): P => { const [ax, ay] = leaning(i, j, lean, wide, high); return [x + 0.3 + ax, y + ay]; };
        for (let i = 0; i < COLUMNS; i++) p.line([at(i, 0), at(i, ROWS - 1)], 'white', { width: 0.1 });
        for (let j = 0; j < ROWS; j++) p.line([at(0, j), at(COLUMNS - 1, j)], 'white', { width: 0.1 });
        for (let i = 0; i < COLUMNS; i++) for (let j = 0; j < ROWS; j++) p.disc(...at(i, j), 0.27, { fill: (i + j) % 2 ? 'steel' : hue(degrees), thick: 0.04 });
        const end = at(COLUMNS - 1, ROWS - 1)[0] + 0.3;
        p.measure([x, -4], [end, -4], up > 0.5 ? '4 % shorter, drawn bigger' : 'cold: long', 'signal', { side: 'down' });
        thermometer(p, 5.1, 0.2, 7, degrees);
        p.label(`${num(degrees)} °C`, 5.1, 3.9, 'danger', 'up');
      },
    },
    {
      say: 'It shrinks near {T:90 °C}. When it cools, it does not let go at 90, but only below {T:70}. In between, it stays as it was.',
      alt: 'A wire lifts a weight as it gets hot. A graph of shortening against temperature runs up on the right and comes back down further left.',
      seconds: 9,
      still: 6.4,
      draw(p, t) {
        const degrees = track(t, [[0, 30], [3.6, 122], [4.4, 122], [8.6, 30]]), warming = t < 4, short = shrunk(degrees, warming), y = 3.6;
        p.floor(-4.7);
        p.box(-5.3, y, 0.7, 1.3, { fill: 'graphite' });
        hotWire(p, [[-5, y], [3.9, y]], degrees);
        p.disc(3.9, y - 0.45, 0.45, { fill: 'brass' });
        const hang = 1.15 + 0.9 * short;
        hotWire(p, [[4.35, y - 0.45], [4.35, hang + 0.5]], degrees);
        p.box(4.35, hang, 1.4, 1, { fill: 'iron' });
        p.label(`${num(degrees)} °C`, -1, y, 'danger', 'up');
        const graph = axes(p, { x: -1.25, y: -1.45, w: 9.3, h: 6, from: [25, -0.3], to: [150, 4.8], names: ['temperature, °C', 'shorter, %'], marksX: [30, 70, 90], marksY: [0, 4] });
        const up = (a: number) => 4 * shrunk(a, true), down = (a: number) => 4 * shrunk(a, false);
        graph.curve(up, 'signal', { width: 0.06, dash: true });
        graph.curve(down, 'signal', { width: 0.06, dash: true });
        if (warming) graph.curve(up, 'danger', { until: Math.max(26, degrees), width: 0.16 });
        else {
          graph.curve(up, 'danger', { until: 122, width: 0.16 });
          graph.line(Array.from({ length: 50 }, (_, i): P => { const a = mix(122, degrees, i / 49); return [a, down(a)]; }), '#3b6fd6', { width: 0.16 });
        }
        graph.dot(degrees, 4 * short, warming ? 'danger' : '#3b6fd6', 0.24);
        p.label(warming ? 'getting hotter' : 'getting cooler', ...graph.at(44, 2.2), warming ? 'danger' : 'signal', 'up');
      },
    },
    {
      say: 'Current heats the wire fast, but no switch can cool it. Only the air does that. How {T:hot} was it when you switched off?',
      alt: 'A curve of the temperature after the current is off. From a higher start it falls longer until it reaches the line where the wire lets go.',
      drag: { hot: { label: 'Switched off at', min: 100, max: 165, value: 160, step: 5, unit: '°C', at: ({ hot }) => coolingGraph(0, hot) } },
      numbers({ hot }, t) {
        const T = ROOM + (hot - ROOM) * Math.exp(-t / COOLING);
        return { T, T_room: ROOM, tau: COOLING, c: (T - ROOM) / COOLING };
      },
      formula: 'c = (T - T_room) / tau',
      twice: 'Twice as far above the {T_room:room}: it cools twice as fast. Near the end it crawls.',
      seconds: 5,
      still: 1.2,
      draw(p, t, { hot, T, c }) {
        const at = (s: number) => ROOM + (hot - ROOM) * Math.exp(-s / COOLING), limit = COLD[0] - 6, free = COOLING * Math.log((hot - ROOM) / (limit - ROOM)), open = t < free;
        p.floor(-4.7);
        const graph = axes(p, { ...COOL, names: ['seconds', '°C'], marksX: [0, 1, 2, 3], marksY: [25, 66, 100, 150] });
        p.area([graph.at(0, 10), graph.at(free, 10), graph.at(free, limit), graph.at(0, limit)], 'goal', 0.16);
        graph.line([[0, limit], [5, limit]], 'goal', { width: 0.08, dash: true });
        graph.curve(at, 'danger', { width: 0.07, dash: true });
        graph.curve(at, 'danger', { until: Math.max(0.05, t), width: 0.17 });
        const [x, y] = graph.at(t, T), down = Math.min(2.6, c * 0.05);
        p.arrow(x, y, 0, -down, 'signal', { width: 0.26 });
        p.disc(x, y, 0.22, { fill: 'danger', thick: 0.03 });
        p.label(`−${num(c)} °C each second`, x + 0.2, y + 0.1, 'signal', 'right');
        hotWire(p, [[-5.3, 4.2], [-1.6 - (open ? 0.3 : 0), 4.2]], T);
        p.box(-5.3, 4.2, 0.5, 0.9, { fill: 'graphite' });
        p.label(open ? 'still short' : 'lets go', -1.4, 4.2, open ? 'goal' : 'signal', 'right');
        p.label(`${num(free, 1)} s`, ...graph.at(free, 14), 'goal', 'up');
      },
    },
    {
      say: 'Robots the size of a beetle walk on such wires. When you play, watch the {T:temperature}, because the wire is slower than you.',
      alt: 'A small beetle robot. A wire above its leg gets hot and pulls the leg forward, then cools slowly and lets it back while the beetle moves on.',
      seconds: 10,
      still: 2,
      draw(p, t) {
        // Two steps of 5 s: a second of heat, then slow cooling.
        const n = Math.floor(t / 5), s = t - 5 * n, degrees = s < 1.1 ? ROOM + 110 * ease(s, 0.1, 1.1) : ROOM + 110 * Math.exp(-(s - 1.1) / 1.6);
        const pulled = s < 1.1 ? shrunk(degrees, true) : shrunk(degrees, false), x = -2.6 + 1.7 * (n + (s < 1.1 ? 0 : 1 - pulled));
        p.floor(-3.4);
        p.bleed(() => { for (let i = -6; i < 7; i++) p.box(i, -3.75, 0.1, 0.3, { fill: 'white', round: 0, thick: 0 }); });
        const y = -1.1, leg = (hx: number, foot: number) => {
          p.bar([x + hx, y - 0.4], [x + foot, -3.2], 0.34, { fill: 'graphite' });
          p.disc(x + foot, -3.2, 0.26, { fill: 'rubber' });
        };
        const swingOut = s < 1.1 ? 1.7 * pulled : 1.7 * pulled;
        leg(-1.7, -2.1 + swingOut);
        leg(1.3, 0.9 + swingOut);
        p.box(x, y + 0.4, 5.6, 2, { fill: 'shell', round: 0.9 });
        p.box(x - 0.8, y + 1.2, 3.2, 1, { fill: 'mint', round: 0.45 });
        face(p, x + 1.7, y + 0.5, 1.7, 'calm', 0.6);
        const post: P = [x + 2.4, y + 2.6], hook: P = [x - 2.1 + 0.5 * pulled, y + 2.6];
        p.bar([x + 2.4, y + 1], post, 0.22, { fill: 'steel' });
        p.bar([hook[0] - 0.1, y + 0.7], hook, 0.22, { fill: 'steel' });
        hotWire(p, [hook, post], degrees, 0.24);
        p.label(`${num(degrees)} °C`, x + 0.2, y + 2.7, 'danger', 'up');
        if (s < 1.1) p.label('current on', x + 0.2, 3.6, 'electric', 'up');
        else p.label('cooling', x + 0.2, 3.6, 'signal', 'up');
      },
    },
  ],
  live: { formula: 'c = (T - T_room) / tau', every: 0.3, say: ({ on }) => (on ? '{electric:Current on}: +90 °C each second, minus this.' : 'No current: only the air cools the wire.') },
  won: ({ hottest, open }) => `The last time you let go at {T:${num(hottest)} °C}, and the wire took ${num(open, 1)} s to cool and shut the door. You were that much ahead of the red ball.`,
});
