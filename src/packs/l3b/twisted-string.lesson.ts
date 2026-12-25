import { DEG, defineLesson, ease, face, mix, motor, num, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';

// The strings of the game.
const LONG = 0.6, THICK = 0.006, THIN = 0.003, LIFT = 0.08; // m
const STRING = ['#8a5a3c', '#c08a5e'];
/** What is left of the length when `wound` metres of string go around. */
const left = (wound: number) => Math.sqrt(LONG ** 2 - wound ** 2);
const woundFor = (lift: number) => Math.sqrt(LONG ** 2 - (LONG - lift) ** 2);

/** Two strings around each other from `top` down to `low`. `radius(k)` is the distance from the middle, k from 0 to 1. */
function strands(p: Pen, x: number, top: number, low: number, turns: number, radius: (k: number) => number, width = 0.16, start = 0): void {
  const n = Math.max(12, Math.ceil(turns * 16)), at = (i: number, s: number): [number, number, number] => {
    const k = i / n, a = start + s * Math.PI + TAU * turns * k;
    return [x + radius(k) * Math.cos(a), top + (low - top) * k, Math.sin(a)];
  };
  for (const near of [false, true]) for (const s of [0, 1]) {
    let line: P[] = [];
    for (let i = 0; i <= n; i++) {
      const [px, py, z] = at(i, s), seen = z >= 0 === near;
      if (seen) line.push([px, py]);
      if (!seen || i === n) {
        if (line.length) p.line([...line, [px, py]], STRING[s], { width });
        line = i > 0 && !seen ? [] : line;
      }
    }
  }
}

/** A robot on a swing seat, turned by `a`. */
function sitter(p: Pen, x: number, y: number, a: number): void {
  const c = Math.cos(a), wide = 0.72 + 0.28 * Math.abs(c);
  for (const s of [-1, 1]) p.bar([x + s * 0.45 * c, y - 0.1], [x + s * 0.45 * c + 0.1 * Math.sin(a), y - 1.2], 0.36, { fill: 'graphite' });
  p.box(x, y, 0.6 + 3 * Math.abs(c), 0.32, { fill: 'wood', round: 0.08 });
  p.box(x, y + 1, 1.7 * wide, 1.6, { fill: 'shell', round: 0.3 });
  if (c > 0) p.box(x + 0.3 * Math.sin(a), y + 1, 1.05 * c, 0.8, { fill: 'mint', round: 0.12, thick: 0 });
  p.box(x, y + 2.5, 1.9 * wide, 1.4, { fill: 'shell', round: 0.35 });
  if (c > 0.35) face(p, x + 0.35 * Math.sin(a), y + 2.5, 1.35, 'happy', Math.sin(a));
}

/** The motor above and the twisted strings below. Returns where they end. */
function lifter(p: Pen, x: number, top: number, scale: number, turns: number, wound: number, thick: number): number {
  const low = top - left(wound) * scale;
  strands(p, x, top, low, turns, () => thick, thick * 1.7);
  p.box(x, top + 0.75, 2, 0.9, { fill: 'graphite' });
  p.box(x, top + 0.15, 0.9, 0.4, { fill: 'brass' });
  p.box(x + 0.32 * Math.cos(turns * TAU), top + 0.15, 0.12, 0.4, { fill: 'white', round: 0.02, thick: 0 });
  return low;
}

export default defineLesson({
  symbols: {
    L: { name: 'string', unit: 'cm', times: 100 },
    w: { name: 'around', color: 'torque', unit: 'cm', times: 100 },
    T: { name: 'effort needed', color: 'torque', unit: 'N·m', digits: 2 },
    F: { name: 'load', color: 'force', unit: 'N' },
    r: { name: 'drum radius', unit: 'cm', times: 100 },
    x: { name: 'lift', color: 'signal', unit: 'cm', digits: 1, times: 100 },
  },
  steps: [
    {
      say: 'A robot finger has no room for gears, but two strings fit in. Twist them, as the ropes of this swing, and they get shorter and pull you up.',
      alt: 'A robot sits on a swing and spins. The two ropes twist around each other and the seat rises, then it all unwinds.',
      seconds: 9,
      still: 4.4,
      draw(p, t) {
        const turns = 5 * (ease(t, 0.5, 4.2) - ease(t, 4.8, 8.6)), y = -3 + 1.9 * (turns / 5) ** 2, top = 4.1;
        p.floor(-4.5);
        p.box(0, 4.35, 9, 0.5, { fill: 'graphite' });
        for (const s of [-1, 1]) p.bar([s * 4.2, 4.2], [s * 4.8, -4.4], 0.34, { fill: 'steel' });
        const tight = Math.min(1, turns / 1.5);
        strands(p, 0, top, y, turns, (k) => mix(1.5, 0.15 + 1.35 * Math.abs(2 * k - 1) ** 5, tight), 0.17);
        sitter(p, 0, y, turns * TAU);
        p.line([[1.9, -3], [4.2, -3]], '#8d97ad', { width: 0.07, dash: true });
        if (y > -2.6) p.measure([3, -3], [3, y], 'up', 'signal', { side: 'right' });
      },
    },
    {
      say: 'Where did the length go? Roll the twisted string over paper, and it leaves a slanted line. Part of it went {w:around} instead of down.',
      alt: 'A roll with a string wound around it rolls over paper and leaves the string as a straight slanted line: the long side of a triangle.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const R = 0.62, turns = 2, all = TAU * R * turns, rolled = all * track(t, [[0, 0], [1, 0], [5.6, 1], [8, 1]]), x0 = -4.6, top = 3.6, low = -2.6, x = x0 + rolled, h = top - low;
        p.mat();
        p.box(0, 0.5, 11, 7.4, { fill: 'white', round: 0.1 });
        const y = (d: number) => top - (h * d) / all;
        if (rolled > 0.05) {
          p.line([[x0, top], [x0, low]], 'signal', { width: 0.1 });
          p.line([[x0, top], [x, y(rolled)]], STRING[0], { width: 0.24 });
        }
        const tail = ease(t, 5.6, 6.2);
        p.fade(tail, () => p.line([[x0, low], [x0 + all, low]], 'torque', { width: 0.16 }));
        p.fade(1 - tail, () => {
          p.box(x, (top + low) / 2, 2 * R, h + 0.6, { fill: 'steel', round: 0.1 });
          // What is still on the roll, seen from the front.
          let line: P[] = [];
          for (let i = 0; i <= 90; i++) {
            const d = rolled + ((all - rolled) * i) / 90, a = (d - rolled) / R - Math.PI / 2, seen = Math.cos(a) > -0.02;
            if (seen) line.push([x + R * Math.sin(a + Math.PI / 2) * 0.98, y(d)]);
            if (!seen || i === 90) {
              if (line.length > 1) p.line(line, STRING[0], { width: 0.24 });
              line = [];
            }
          }
        });
        if (tail > 0.6) {
          p.label('string: same length', x0 + all * 0.52, (top + low) / 2 + 0.3, 'signal', 'right');
          p.label('around', x0 + all / 2, low, 'torque', 'down');
          p.label('down', x0, 0.2, 'signal', 'right');
        }
      },
    },
    {
      say: 'Twist it yourself. More goes {w:around}, so the slanted string reaches less far down. That difference is the {x:lift}.',
      alt: 'A motor twists two strings and a robot rises. Next to it a triangle: its slanted side keeps its length and tips over as more string goes around.',
      drag: { N: { label: 'Turns', min: 0, max: 8, value: 1, step: 0.25, digits: 1, at: ({ w }) => [1.2 + w * 10.2, 3.5 - left(w) * 10.2] } },
      numbers({ N }) {
        const w = TAU * THICK * N;
        return { L: LONG, w, x: LONG - left(w) };
      },
      formula: 'x = L - sqrt(L^2 - w^2)',
      twice: 'Twice the turns: about four times the {x:lift}. The first turns hardly lift at all.',
      seconds: 3,
      draw(p, t, { N, w, x }) {
        const top = 3.5, S = 10.2, zero = top - LONG * S, low = top - left(w) * S, tx = 1.2;
        p.floor(-4.3);
        lifter(p, -3.4, top, S, N, w, 0.13);
        p.bar([-3.4, low], [-3.4, low - 0.3], 0.16, { fill: 'steel' });
        p.at(-3.4, low - 1, {}, () => {
          p.box(0, 0, 1.9, 1.25, { fill: 'shell', round: 0.3 });
          face(p, 0, 0, 1.25, x > 0.04 ? 'happy' : 'calm', 0.2 * Math.sin((t * TAU) / 3));
        });
        p.area([[tx, top], [tx, low], [tx + w * S, low]], 'signal', 0.1);
        p.line([[tx, top], [tx, low]], 'signal', { width: 0.12 });
        p.line([[tx, low], [tx + w * S, low]], 'torque', { width: 0.18 });
        p.line([[tx, top], [tx + w * S, low]], STRING[0], { width: 0.24 });
        p.line([[-5.6, zero], [5.4, zero]], '#8d97ad', { width: 0.07, dash: true });
        p.line([[-2.2, low], [tx, low]], 'signal', { width: 0.05, dash: true, alpha: 0.5 });
        if (x > 0.004) p.measure([-0.6, zero], [-0.6, low], `${num(100 * x, 1)} cm`, 'signal', { side: 'left' });
        p.label(`${num(100 * w)} cm around`, tx + w * S * 0.5, low - 0.35, 'torque', 'down');
        p.label('60 cm of string', tx + w * S * 0.45 + 0.2, top - left(w) * S * 0.42, 'signal', 'right');
      },
    },
    {
      say: 'Load and lift are the same here. Thick strings take few turns, and each one is {torque:hard}. Thin strings take many easy ones.',
      alt: 'Two motors lift the same iron block to the same height. The thick strings need eight turns and a big twist, the thin ones sixteen turns and half the twist.',
      seconds: 7,
      still: 4.2,
      draw(p, t) {
        const lift = Math.max(1e-6, LIFT * (ease(t, 0.3, 3.8) - ease(t, 5.2, 6.8))), w = woundFor(lift), S = 9.2, top = 2.4, pull = 4 * 9.81; // the light load of the game
        p.floor(-4.8);
        p.box(0, 3.55, 11, 0.4, { fill: 'steel' });
        for (const [x, r, thick, name] of [[-3, THICK, 0.17, 'thick'], [2.6, THIN, 0.085, 'thin']] as const) {
          const turns = w / (TAU * r), low = lifter(p, x, top, S, turns, w, thick), torque = (pull * r * w) / left(w);
          p.box(x, low - 0.75, 2.3, 1.5, { fill: 'iron' });
          p.text('4 kg', x, low - 0.75, { size: 0.6, color: 'white' });
          p.twist(x, top - 1.6, 1.25, 200 * DEG, torque * 33, 'torque', { width: 0.34 });
          p.label(`${num(torque, 2)} N·m`, x + 1.5, top - 1.7, 'torque', 'right');
          p.label(`${num(turns)} turns`, x - 0.2, top - 3.9, 'signal', 'left');
          p.text(name, x, top + 0.78, { size: 0.52, color: 'white' });
        }
        p.line([[-5.2, top - (LONG - LIFT) * S], [5.2, top - (LONG - LIFT) * S]], 'goal', { width: 0.08, dash: true });
      },
    },
    {
      say: 'The strings weigh a few grams, so they fit into robot fingers. In the game, feel how each turn asks for more {torque:effort}.',
      alt: 'A robot finger cut open. A small motor in the palm twists two strings, they get shorter and curl the finger around a ball.',
      seconds: 7,
      still: 3.6,
      draw(p, t) {
        const k = ease(t, 0.8, 3) - ease(t, 4.8, 6.4), turns = 9 * k;
        p.mat();
        p.box(-3.6, -0.2, 4.2, 3.6, { fill: 'shell', round: 0.5 });
        motor(p, -4.5, 0.6, 0.55, turns * TAU);
        const bend = mix(6, 62, k) * DEG, a: P = [-1.4, 0.2], b: P = [a[0] + 2.7 * Math.cos(bend * 0.45), a[1] - 2.7 * Math.sin(bend * 0.45)];
        const c: P = [b[0] + 2.1 * Math.cos(bend * 1.25), b[1] - 2.1 * Math.sin(bend * 1.25)], d: P = [c[0] + 1.5 * Math.cos(bend * 2.1), c[1] - 1.5 * Math.sin(bend * 2.1)];
        p.disc(-0.4, -2.65, 1.25, { fill: 'rose' });
        for (const [from, to] of [[a, b], [b, c], [c, d]]) p.bar(from, to, 0.95, { fill: 'sky' });
        for (const q of [a, b, c]) p.disc(...q, 0.42, { fill: 'graphite', thick: 0.05 });
        const under = (from: P, to: P, s: number): P => { const l = Math.hypot(to[0] - from[0], to[1] - from[1]); return [mix(from[0], to[0], s) + ((to[1] - from[1]) / l) * 0.42, mix(from[1], to[1], s) - ((to[0] - from[0]) / l) * 0.42]; };
        const twistEnd = -1.7 - 0.5 * k;
        p.at(-4.4, -0.35, { turn: 90 * DEG }, () => strands(p, 0, 0, -(twistEnd + 4.4), turns, () => 0.12, 0.13));
        p.line([[twistEnd, -0.35], under(a, b, 0.2), under(a, b, 0.85), under(b, c, 0.2), under(b, c, 0.8), under(c, d, 0.7)], STRING[0], { width: 0.12 });
        p.twist(-4.5, 0.6, 1, 100 * DEG, -(0.6 + 4 * k), 'torque', { width: 0.24 });
        p.label('motor', -4.5, 2.4, 'torque', 'up');
        p.label('two strings', -3, -2.1, 'signal', 'down');
      },
    },
  ],
  live: {
    formula: { drum: 'T = F * r', string: 'x = L - sqrt(L^2 - w^2)' },
    say: ({ twisted, step }) => (twisted ? `The next turn lifts {x:${num(1000 * step)} mm}.` : 'This motor has only {T:0.26 N·m}.'),
  },
  won: ({ turns, thin, lift, torque, kg }) => `${num(turns)} turns of ${thin ? 'thin' : 'thick'} string lifted ${num(kg)} kg by ${num(100 * lift, 1)} cm with {torque:${num(torque, 2)} N·m}. ${thin ? 'Thick strings: half the turns, twice the effort.' : 'Thin strings: half the effort, twice the turns.'}`,
});
