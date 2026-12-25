import { axes, clamp, cross, DEG, defineLesson, during, ease, mix, num, robot, swing, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { link } from './learn-l3a-linkages.ts';

const L = 0.2, HAND = 100, NUT = 250; // the press of the game: links in metres, hand and nut in newtons
/** What the ram can press with, for a push of the hand on the knee. `bend` is the angle between each link and the straight line. */
const pressOf = (bend: number) => HAND / (2 * Math.tan(bend));
/** How far the ram still has to go until the links are straight, in metres. */
const left = (bend: number) => 2 * L * (1 - Math.cos(bend));
const NEED = Math.atan(HAND / (2 * NUT)); // here a full push gives just enough for the nut

/** The press from the side. x, y is its upper pin and one metre is `size` units. Returns the knee and the face of the ram. */
function press(p: Pen, x: number, y: number, size: number, bend: number, post = 0.62): { knee: P; ram: P } {
  const knee: P = [x + L * size * Math.sin(bend), y - L * size * Math.cos(bend)], low: P = [x, y - 2 * L * size * Math.cos(bend)];
  p.box(x, y + (0.05 - post / 2) * size, 0.07 * size, post * size, { fill: 'iron', round: 0.01 * size, thick: 0 });
  p.box(x, y + 0.035 * size, 0.2 * size, 0.09 * size, { fill: 'shell', round: 0.02 * size });
  p.box(x, low[1] - 0.02 * size, 0.05 * size, 0.05 * size, { fill: 'sky', round: 0.05 });
  p.box(x, low[1] - 0.045 * size, 0.1 * size, 0.035 * size, { fill: 'sky', round: 0.008 * size });
  link(p, [x, y], knee, 'steel', 0.036 * size);
  link(p, low, knee, 'steel', 0.036 * size);
  p.disc(...knee, 0.03 * size, { fill: 'graphite' });
  return { knee, ram: [x, low[1] - 0.0625 * size] };
}

/** A nut on a table; `open` from 0 to 1 lets the shells fall apart. */
function nut(p: Pen, x: number, table: number, r: number, open = 0): void {
  for (const side of [-1, 1]) {
    p.at(x + side * open * r * 1.5, table + r * (1 - 0.25 * open), { turn: -side * open * 1.1 }, () => {
      p.shape(Array.from({ length: 17 }, (_, i): P => { const a = (i / 16) * Math.PI; return [side * 0.86 * r * Math.sin(a), r * Math.cos(a)]; }), { fill: 'wood', thick: 0.06 });
    });
  }
  if (open > 0) p.disc(x, table + 0.45 * r, 0.42 * r, { fill: 'card' });
  else p.line([[x, table + 0.1 * r], [x, table + 1.9 * r]], 'card', { width: 0.06 });
}

export default defineLesson({
  symbols: {
    P: { name: 'press force', color: 'force', unit: 'N' },
    F: { name: 'push', color: 'force', unit: 'N' },
    a: { name: 'bend', color: 'signal', unit: '°', times: 180 / Math.PI },
  },

  steps: [
    {
      say: 'A clamp must press much harder than its motor can push. This robot\'s 100 N do nothing to a nut, but through two hinged links they {goal:crack} it.',
      alt: 'A robot presses on a nut with its hand and nothing happens. Then it pushes sideways against the knee of two hinged links. They straighten, and the nut below them cracks.',
      seconds: 8,
      still: 7.2,
      draw(p, t) {
        const y = -4, first = t < 3.6;
        p.floor(y);
        if (first) {
          const push = during(t, 0.8, 3.4), r = 0.62, top = y + 1.6 + 2 * r, shake = 0.04 * Math.sin(t * 40) * push;
          p.box(1.2, y + 0.8, 2, 1.6, { fill: 'graphite', round: 0.15 });
          nut(p, 1.2, y + 1.6, r);
          robot(p, -1.2, y, { size: 7.2, mood: push > 0.3 ? 'worried' : 'calm', look: 0.6, right: [1.2 + shake, top + 0.3] });
          p.arrow(2.9, top + 1.9, 0, -1.7 * push, 'force', { width: 0.4 });
          if (push > 0.5) p.label('100 N', 3.1, top + 1.2, 'force', 'right');
          cross(p, 4.2, y + 1.9, t - 1.8, 0.7);
          return;
        }
        // The nut stands where the ram meets it at a bend of 9 degrees, and gives way soon after.
        const s = t - 3.6, bend = mix(28, 9, ease(s, 0.5, 2)) * DEG * (1 - ease(s, 2.7, 2.9)), size = 12.6, x = 0.7, top = 3.3, r = 0.45;
        const table = top - (2 * L * Math.cos(9 * DEG) + 0.0625) * size - 2 * r, open = ease(s, 2.7, 3);
        p.box(x, (table + y) / 2, 1.9, table - y, { fill: 'graphite', round: 0.12 });
        const { knee } = press(p, x, top, size, bend);
        nut(p, x, table, r, open);
        // The robot stands on the right and pushes the knee to the left.
        robot(p, 3.6, y, { size: 5, mood: open > 0.5 ? 'happy' : 'calm', look: -0.7, left: [knee[0] + 0.55, knee[1]] });
        p.arrow(knee[0] + 1.9, knee[1] + 0.9, -1.3, 0, 'force', { width: 0.34 });
        p.label('100 N', knee[0] + 1.3, knee[1] + 1.1, 'force', 'up');
        tick(p, -2.9, y + 2.1, s - 2.9, 0.8);
      },
    },
    {
      say: 'Push the knee in equal steps. The ram moves less with each of them: 20 mm at first, only {goal:2 mm} at the end.',
      alt: 'The knee of the press moves in five equal steps. Next to the ram, marks show how far it came down each time: the gaps between them shrink from 20 to 2 millimetres.',
      seconds: 8.5,
      still: 6.6,
      draw(p, t) {
        const size = 15, x = -2.4, y = 4, off = track(t, [[0.4, 0.1], [1.2, 0.08], [1.6, 0.08], [2.4, 0.06], [2.8, 0.06], [3.6, 0.04], [4, 0.04], [4.8, 0.02], [5.2, 0.02], [6, 0], [7.8, 0], [8.5, 0.1]]);
        p.mat();
        const low = (way: number) => y - (2 * Math.sqrt(L * L - way * way) + 0.0625) * size;
        const { knee, ram } = press(p, x, y, size, Math.asin(off / L));
        p.arrow(knee[0] + 2.1, knee[1], -1.3, 0, 'force', { width: 0.36 });
        for (let i = 0; i <= 5; i++) p.line([[x + (0.1 - 0.02 * i) * size, y - 0.055 * size], [x + (0.1 - 0.02 * i) * size, y - 0.095 * size]], 'white', { width: 0.09 });
        p.label('equal steps', x + 1.8, y - 1.1, 'signal', 'right');
        // The five drops of the ram, five times as large, on a scale of its own.
        const zoom = 6.9, top = 3.7, at = (way: number) => top - (low(0.1) - low(way)) * (zoom / (low(0.1) - low(0))), sx = 3.1;
        p.box(sx + 0.7, 0.05, 3.5, 8.4, { fill: 'white', round: 0.25 });
        for (let i = 0; i < 5; i++) {
          const from = 0.1 - 0.02 * i, to = from - 0.02, a = at(from), b = at(Math.max(to, Math.min(from, off)));
          if (a - b < 0.02) continue;
          p.box(sx - 0.1, (a + b) / 2, 1.1, Math.max(0.05, a - b - 0.05), { fill: i === 4 ? 'goal' : 'sky', round: 0.06, thick: 0.04 });
          if (off <= to + 1e-6) p.text(`${num((1000 * (low(from) - low(to))) / size)} mm`, sx + 0.7, i === 4 ? b - 0.32 : (a + b) / 2, { size: 0.42, align: 'left' });
        }
        p.line([[ram[0] + 0.8, ram[1]], [sx - 0.9, at(off)]], 'signal', { width: 0.06, dash: true });
        p.label('ram', x - 0.7, ram[1] + 0.3, 'signal', 'left');
      },
    },
    {
      say: 'Smaller steps mean more force. Straighten the links yourself, while the {F:push} on the knee stays at 100 N.',
      alt: 'The press with a yellow knob on its knee, next to a bar that shows the force of the ram. A green line marks the 250 newtons that a nut needs. The straighter the links, the higher the bar.',
      seconds: 3,
      still: 1.5,
      drag: { a: { label: 'Bend of the links', min: 5 * DEG, max: 30 * DEG, value: 29 * DEG, step: DEG / 2, at: ({ a }) => [-2.6 + 0.2 * 15 * Math.sin(a), 3.7 - 0.2 * 15 * Math.cos(a)] } },
      numbers: ({ a }) => ({ F: HAND, P: pressOf(a) }),
      formula: 'P = F / (2 * tan(a))',
      twice: 'Half the {a:bend}: about twice the {P:force}. At 27° the ram gives no more than your hand.',
      draw(p, t, { a, P: force }) {
        const size = 15, x = -2.6, y = 3.7, scale = 0.0132, base = -3.9, beat = 0.12 * Math.sin((t / 3) * 2 * Math.PI * 2);
        p.mat();
        const { knee, ram } = press(p, x, y, size, a);
        p.line([[x, y], [x, y - 2 * L * size]], 'signal', { width: 0.07, dash: true });
        p.arc(x, y, 2, -90 * DEG, -90 * DEG + a, 'signal', { width: 0.12 });
        p.arrow(knee[0] + 1.95 + beat, knee[1], -HAND * scale, 0, 'force', { width: 0.36 });
        p.label('100 N', knee[0] + 1.4, knee[1] - 0.2, 'force', 'down');
        p.box(x, ram[1] - 0.4, 1.5, 0.8, { fill: 'stone', round: 0.12 });
        p.box(3.2, 0, 3.6, 8.6, { fill: 'white', round: 0.25 });
        p.box(3.2, base + (force * scale) / 2, 1.5, force * scale, { fill: 'force', round: 0.12 });
        p.line([[1.6, base + NUT * scale], [4.8, base + NUT * scale]], 'goal', { width: 0.1 });
        p.label('nut: 250 N', 3.2, base + NUT * scale, 'goal', force > 290 ? 'down' : 'up');
        p.label(`${num(force)} N`, 3.2, Math.min(3.9, base + force * scale) - (force > 180 && force < 290 ? 0.5 : 0), 'force', force > 180 && force < 290 ? 'down' : 'up');
        p.label(`bend ${num(a / DEG, a % DEG > 0.001 && a % DEG < DEG - 0.001 ? 1 : 0)}°`, x, y - 1.7, 'signal', 'left');
      },
    },
    {
      say: 'So a toggle is strong only at the very end. By the time it gives 250 N, the ram has less than {signal:8 mm} left to go.',
      alt: 'A graph of the press force against the distance that the ram still has to go. It stays low for most of the way and shoots up over the last millimetres, where it passes the green line of the nut.',
      seconds: 7,
      still: 4.6,
      draw(p, t) {
        const bend = track(t, [[0.3, 30], [4.6, 11.31], [6, 5], [6.8, 5], [7, 30]]) * DEG, size = 9.4, x = -4, y = 4.2, strong = bend <= NEED + 1e-4;
        p.mat();
        press(p, x, y, size, bend);
        const graph = axes(p, { x: 1.7, y: 0, w: 8.2, h: 9, from: [54, 0], to: [0, 620], names: ['', 'press force N'], marksX: [50, 40, 30, 20, 8, 0], marksY: [100, 250, 500] });
        p.text('mm left to go', ...graph.at(52, 24), { size: 0.38, color: '#566080', align: 'left' });
        const end = 1000 * left(NEED);
        p.area([graph.at(end, 0), graph.at(0, 0), graph.at(0, 620), graph.at(end, 620)], 'goal', 0.2);
        p.line([graph.at(54, 250), graph.at(0, 250)], 'goal', { width: 0.08 });
        const line: P[] = [];
        for (let deg = 30; deg >= bend / DEG; deg -= 0.5) line.push(graph.at(1000 * left(deg * DEG), Math.min(620, pressOf(deg * DEG))));
        line.push(graph.at(1000 * left(bend), Math.min(620, pressOf(bend))));
        p.line(line, 'force', { width: 0.17 });
        const [dx, dy] = graph.at(1000 * left(bend), Math.min(620, pressOf(bend)));
        p.disc(dx, dy, 0.22, { fill: 'force', thick: 0.03 });
        p.label(`${num(pressOf(bend))} N`, dx, dy, strong ? 'goal' : 'force', 'left');
        p.label('enough for the nut', graph.at(54, 250)[0] + 2, graph.at(54, 250)[1], 'goal', 'up');
      },
    },
    {
      say: 'A clamp goes just past straight, and then it holds with its motor off. When you play, watch the links when the ram touches the nut.',
      alt: 'A clamp with two links holds a plate while a robot arm works on it. The links go a little past the straight line and stop. Strong pushes from below cannot open it.',
      seconds: 7,
      still: 4.2,
      draw(p, t) {
        const y = -3.6, close = ease(t, 0.4, 2) * (1 - ease(t, 6.4, 7)), bend = mix(32, -3, close) * DEG, size = 12, x = -2.4, top = 3.9, locked = close > 0.98;
        const shake = locked ? during(t, 2.4, 6) : 0, table = top - (2 * L * Math.cos(3 * DEG) + 0.0625) * size - 0.5;
        p.floor(y);
        press(p, x, top, size, bend, 0.5);
        p.box(x - 0.85, top - L * size, 0.5, 0.9, { fill: 'iron', round: 0.08 }); // the stop just past the straight line
        p.box(x + 1.9, table + 0.25, 6.6, 0.5, { fill: 'steel', round: 0.08 });
        for (const side of [-0.9, 4.6]) p.box(x + side, (table + y) / 2, 0.8, table - y, { fill: 'graphite', round: 0.1 });
        const spot = 1.6 + 1.2 * swing(t, 3.5), hand: P = [spot, table + 0.75];
        p.bar([4.6, y + 0.2], [4.8, 2.6], 0.7, { fill: 'shell' });
        p.bar([4.8, 2.6], [spot + 0.3, 2.9], 0.5, { fill: 'sky' });
        p.bar([spot + 0.3, 2.9], hand, 0.36, { fill: 'sky' });
        for (const q of [[4.8, 2.6], [spot + 0.3, 2.9]] as const) p.disc(q[0], q[1], 0.36, { fill: 'graphite' });
        if (locked) p.spot(...hand, 0.45, (t * 3) % 1, 'electric');
        p.arrow(x + 1.2, table - 1.45, 0, 1.3 * clamp(shake * (0.75 + 0.25 * Math.sin(t * 9))), 'force', { width: 0.4 });
        if (locked) p.label('locked, motor off', x, top + 0.9, 'goal', 'up');
      },
    },
  ],

  live: {
    formula: 'P = F / (2 * tan(a))',
    say: ({ need }) => `The most it can press here. A nut needs {P:${num(need)} N}.`,
  },
  won: ({ met, at, force }) => `Every nut cracked at the end of the travel. The ram met the last nut with the links bent by only {a:${num(met / DEG)}°}. At {a:${num(at / DEG)}°} your 100 N had become {P:${num(force)} N}.`,
});
