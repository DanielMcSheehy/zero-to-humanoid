import { axes, clamp, defineLesson, ease, face, mix, num, robot, sweat, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';

/** A shake made of pure waves: turns per second, and millimetres to each side. */
type Wave = readonly (readonly [hz: number, mm: number])[];
const at = (wave: Wave, s: number) => wave.reduce((sum, [hz, mm]) => sum + mm * Math.cos(TAU * hz * s), 0);
/** The Fourier sum: wind `seconds` of the shake around a circle, f turns a second, and take the average of all points. */
function average(wave: Wave, f: number, seconds: number): [number, number] {
  const n = 480;
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) / n) * seconds, value = at(wave, s) / n;
    x += value * Math.cos(TAU * f * s);
    y += value * Math.sin(TAU * f * s);
  }
  return [x, y];
}

/** The wound curve on its white disc. `gain` is the units for one millimetre. */
interface Winding { x: number; y: number; r: number; gain: number }
function wind(p: Pen, { x, y, r, gain }: Winding, wave: Wave, f: number, until: number, back = r * 1.75): void {
  p.disc(x, y, back, { fill: 'white' });
  p.arc(x, y, r, 0, TAU, '#c3c8da', { width: 0.05 });
  const n = Math.max(2, Math.ceil(until * 110));
  p.line(Array.from({ length: n + 1 }, (_, i): P => {
    const s = (i / n) * until, d = r + gain * at(wave, s), a = TAU * f * s;
    return [x + d * Math.cos(a), y + d * Math.sin(a)];
  }), 'signal', { width: 0.08 });
}

/** A fan of the game. A loose weight sits next to its hub. */
function fan(p: Pen, x: number, y: number, r: number, turn: number, loose = true): void {
  p.disc(x, y, r, { fill: 'shell' });
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * TAU) / 3;
    p.bar([x + r * 0.2 * Math.cos(a), y + r * 0.2 * Math.sin(a)], [x + r * 0.7 * Math.cos(a), y + r * 0.7 * Math.sin(a)], r * 0.3, { fill: 'steel', thick: 0.02 });
  }
  p.disc(x, y, r * 0.24, { fill: 'graphite', thick: 0.02 });
  if (loose) p.disc(x + r * 0.45 * Math.cos(turn + 0.5), y + r * 0.45 * Math.sin(turn + 0.5), r * 0.17, { fill: 'danger', thick: 0.02 });
}

const FANS: Wave = [[2, 3], [3.2, 4], [5, 2.5]], ONE: Wave = [[2, 6]];
const TWO: Wave = [[2.5, 7], [4.5, 4.5]], HEARD = 4, LOW = 1, HIGH = 6;
const SPECTRUM = Array.from({ length: 101 }, (_, i) => {
  const f = LOW + (i * (HIGH - LOW)) / 100;
  return [f, 2 * Math.hypot(...average(TWO, f, HEARD))] as const;
});

export default defineLesson({
  symbols: {
    A: { name: 'shake', color: 'goal', unit: 'mm', digits: 1, times: 1000 },
    m: { name: 'lean', color: 'signal', unit: 'mm', digits: 1, times: 1000 },
    f: { name: 'winding speed', color: 'player', unit: 'Hz', digits: 1 },
  },
  steps: [
    {
      say: 'A robot\'s motors all shake it at once, which hides the one that is worn. Here the shaking of three fans adds up to one messy {signal:line}.',
      alt: 'Three fans turn at different speeds. Next to each one runs a smooth wave with its own rhythm. Below, all three waves are added up to one wild line.',
      seconds: 8,
      still: 6,
      draw(p, t) {
        const s = t * 0.35, long = 2, from = -3.1, wide = 8.7;
        const line = (wave: Wave, y: number, gain: number) => Array.from({ length: 161 }, (_, i): P => [from + (wide * i) / 160, y + gain * at(wave, s + (long * i) / 160)]);
        p.mat();
        FANS.forEach(([hz, mm], i) => {
          const y = 3.55 - i * 1.85;
          fan(p, -4.55, y, 0.82, TAU * hz * s);
          p.line(line([[hz, mm]], y, 0.17), 'white', { width: 0.12 });
        });
        const add = ease(t, 1.5, 2.6);
        p.fade(add, () => {
          p.box(1.15, -3.15, 9.4, 3.1, { fill: 'white', round: 0.25 });
          p.line(line(FANS, -3.15, 0.145), 'signal', { width: 0.13 });
          p.text('+', -4.55, -1.45, { size: 0.9, color: 'white' });
          face(p, -4.55, -3.15, 1.5, 'dizzy');
        });
      },
    },
    {
      say: 'To find a rhythm, wind the shaking around a circle. At the wrong speed the bumps spread out. At its own rhythm, all bumps meet on one side.',
      alt: 'One smooth wave is wound around two circles at once. On the left circle the bumps go everywhere. On the right one every bump lands on the right side, so the curve leans over.',
      seconds: 9,
      still: 8,
      draw(p, t) {
        const s = clamp((t - 0.4) / 6.2) * 3, graph = axes(p, { x: 0, y: 3.2, w: 11.6, h: 2.9, from: [0, -8], to: [3, 8] });
        const wrong = 1.35, own = 2, left: Winding = { x: -3, y: -1.65, r: 1.4, gain: 0.14 }, right = { ...left, x: 3 };
        p.mat();
        axes(p, { x: 0, y: 3.2, w: 11.6, h: 2.9, from: [0, -8], to: [3, 8] });
        graph.curve((x) => at(ONE, x), 'signal', { points: 200, width: 0.1 });
        graph.now(s, 'player');
        graph.dot(s, at(ONE, s), 'player', 0.2);
        for (const [place, f] of [[left, wrong], [right, own]] as const) {
          wind(p, place, ONE, f, Math.max(0.02, s));
          const d = place.r + place.gain * at(ONE, s), a = TAU * f * s, k = ease(t, 6.8, 7.6), [mx, my] = average(ONE, f, 3);
          p.disc(place.x + d * Math.cos(a), place.y + d * Math.sin(a), 0.2, { fill: 'player', thick: 0.02 });
          p.arrow(place.x, place.y, mx * place.gain * 3 * k, my * place.gain * 3 * k, 'signal', { width: 0.26 });
          if (t > 7) p.label(f === own ? 'leans to one side' : 'no lean', place.x, place.y - 2.35, f === own ? 'goal' : 'signal', 'down');
        }
      },
    },
    {
      say: 'This shake has two rhythms. Turn up the {f:winding speed}: 1 Hz is one turn a second. The curve {m:leans} whenever you hit a rhythm.',
      alt: 'A messy shake is wound around a circle. A yellow knob changes the winding speed. At 2.5 and at 4.5 turns a second the curve leans over, and a tall green bar grows in the graph next to it.',
      seconds: 4,
      still: 2,
      drag: { f: { label: 'Winding speed', min: LOW, max: HIGH, value: LOW, step: 0.05, at: ({ f }) => [mix(0.6, 5.35, (f - LOW) / (HIGH - LOW)), -3.65] } },
      numbers({ f }) {
        const [x, y] = average(TWO, f, HEARD);
        return { x, y, A: (2 * Math.hypot(x, y)) / 1000 };
      },
      draw(p, t, { f, x, y, A }) {
        const place: Winding = { x: -2.95, y: -1.35, r: 1.45, gain: 0.1 }, s = (t / 4) * HEARD;
        p.mat();
        const graph = axes(p, { x: 0, y: 3.25, w: 11.6, h: 2.9, from: [0, -13], to: [HEARD, 13], names: ['time', ''] });
        graph.curve((k) => at(TWO, k), 'signal', { points: 320, width: 0.08 });
        graph.now(s, 'signal');
        wind(p, place, TWO, f, HEARD, 2.75);
        p.arrow(place.x, place.y, x * 0.42, y * 0.42, 'signal', { width: 0.3 });
        const base = -3.1, tall = 0.47;
        p.box(2.95, -1.1, 5.4, 4.6, { fill: 'white', round: 0.25 });
        for (const [hz, mm] of SPECTRUM) if (hz <= f + 1e-6) p.box(mix(0.6, 5.35, (hz - LOW) / (HIGH - LOW)), base + (mm * tall) / 2, 0.045, Math.max(0.03, mm * tall), { fill: mm > 3 ? 'goal' : 'signal', round: 0, thick: 0 });
        p.line([[0.5, base], [5.45, base]], 'signal', { width: 0.06 });
        const big = A * 1000 > 3;
        p.label(big ? `${num(f, 1)} Hz is in there` : `${num(f, 1)} Hz: nothing`, 2.95, 1, big ? 'goal' : 'signal', 'down');
      },
    },
    {
      say: 'The arrow points to the {m:average} of all points. They swing between 0 and the full shake, so it is half of it. Double it for the {A:shake}.',
      alt: 'A wound curve that leans to the right. A dark arrow points to the average of all its points. A green bracket marks the full shake, twice as long. When the shake doubles, both double.',
      seconds: 8,
      still: 6.4,
      formula: 'A = 2 * m',
      twice: 'Twice the {A:shake}: the curve {m:leans} twice as far, and the bar is twice as tall.',
      numbers(_, t) {
        const A = track(t, [[0, 0.004], [2.6, 0.004], [4, 0.008], [6.8, 0.008], [7.9, 0.004]]);
        return { A, m: A / 2 };
      },
      draw(p, t, { A, m }) {
        const mm = A * 1000, gain = 0.24, place: Winding = { x: -1.6, y: 0.2, r: 1.9, gain }, wave: Wave = [[2, mm]];
        p.mat();
        // The ring is drawn at zero shake: out is up, in is down.
        wind(p, place, wave, 2, 3, 4.1);
        const s = (t * 0.25) % 3, d = place.r + gain * at(wave, s), a = TAU * 2 * s;
        p.disc(place.x + d * Math.cos(a), place.y + d * Math.sin(a), 0.2, { fill: 'brass', thick: 0.02 });
        p.disc(place.x, place.y, 0.14, { fill: 'graphite', thick: 0 });
        p.arrow(place.x, place.y, m * 1000 * gain, 0, 'signal', { width: 0.32 });
        p.label(`lean ${num(m * 1000, 1)} mm`, place.x, place.y - 0.9, 'signal', 'down');
        p.measure([place.x + place.r, place.y], [place.x + place.r + mm * gain, place.y], '', 'goal', { off: 0 });
        const base = -3.2;
        p.box(4.6, 0, 1.6, 7.6, { fill: 'white', round: 0.2 });
        p.box(4.6, base + (mm * 0.72) / 2, 0.9, mm * 0.72, { fill: 'goal', round: 0.08, thick: 0.04 });
        p.label(`shake ${num(mm, 1)} mm`, 4.5, base + mm * 0.72, 'goal', 'up');
      },
    },
    {
      say: 'Robots listen to their own motors: a worn part shows up as a new peak, long before it breaks. Now find the peaks yourself.',
      alt: 'A robot next to a graph with one peak for its healthy motor. Slowly a second, red peak grows further right, and the robot starts to look worried.',
      seconds: 8,
      still: 6,
      draw(p, t) {
        const worn = ease(t, 2, 5.5) * (1 - ease(t, 7.4, 8)), peak = (x: number, where: number, tall: number) => tall * Math.exp(-(((x - where) / 0.16) ** 2));
        p.floor(-4);
        robot(p, -3.9, -4, { size: 4.6, mood: worn > 0.4 ? 'worried' : 'happy', look: 0.8, right: [-1.9, -0.9 + 0.12 * Math.sin(t * 30) * (0.4 + worn)] });
        if (worn > 0.4) sweat(p, -3.9, 0.7, t);
        const graph = axes(p, { x: 2, y: 1.6, w: 7.6, h: 6, from: [0, 0], to: [6, 10], names: ['rhythm', 'shake'] });
        const line = (x: number) => 0.35 + 0.15 * Math.sin(x * 23 + t * 3) + peak(x, 1.6, 8) + peak(x, 4.2, 5.5 * worn);
        graph.under((x) => peak(x, 4.2, 5.5 * worn), 'danger', 0.4, 3.6, 4.8);
        graph.curve(line, 'signal', { points: 240, width: 0.1 });
        p.label('motor', ...graph.at(1.6, 8), 'signal', 'right');
        if (worn > 0.3) p.label('worn part', ...graph.at(4.2, 5.5 * worn), 'danger', 'up');
      },
    },
  ],
  live: { formula: 'A = 2 * m', say: ({ f }) => `Winding at {f:${num(f, 1)}} turns a second.` },
  won: ({ first, second, third, last }) => `You took one messy shake apart: ${num(first, 1)}, ${num(second, 1)} and ${num(third, 1)} Hz. The last fan shook only {A:${num(last, 1)} mm}, but at its own rhythm the curve still leaned.`,
});
