import { axes, clamp, defineLesson, DEG, ease, face, num, TAU } from '@lesson';
import type { Mood, P, Pen } from '@lesson';
import { hover } from './l6-loops.ts';

// The ball of the game: every degree of tilt makes it 12.2 cm/s faster in a second. The beam follows a moment late.
const ROLL = (5 / 7) * 981 * DEG, LAG = 0.02, DT = 0.01, MOST = 12;
type Over = (t: number) => number;
interface Run { off: number[]; tilt: number[]; P: number[]; I: number[]; D: number[]; slope: number[] }
/** The ball for some seconds, one value every `DT`: its gap to the mark in cm, how fast that changes, and the degrees that P, I and D ask for. */
function roll(seconds: number, from: number, [p, i, d]: readonly [p: number, i: Over, d: number], lean: Over = () => 0): Run {
  const r: Run = { off: [from], tilt: [0], P: [p * from], I: [0], D: [0], slope: [0] };
  for (let k = 0; k < seconds / DT; k++) {
    const e = r.off[k], v = r.slope[k], t = k * DT;
    r.P.push(p * e);
    r.I.push(r.I[k] + i(t) * e * DT);
    r.D.push(d * v);
    r.tilt.push(r.tilt[k] + (clamp(r.P[k + 1] + r.I[k + 1] + r.D[k + 1], -MOST, MOST) - r.tilt[k]) * (DT / LAG));
    r.slope.push(v - (r.tilt[k + 1] - lean(t)) * ROLL * DT);
    r.off.push(e + r.slope[k + 1] * DT);
  }
  return r;
}
const at = (values: readonly number[], t: number) => values[Math.min(values.length - 1, Math.floor(t / DT))];

const CM = 0.125; // units for one centimetre
interface Look { y?: number; mark?: number; lean?: number; mood?: Mood }
/** The robot with the beam on its shaft. The ball is `off` cm before the mark. `more` draws in the beam's own coordinates. */
function bench(p: Pen, off: number, tilt: number, { y = 0, mark = 20, lean = 0, mood = 'calm' }: Look, more?: (ball: number, mark: number) => void): void {
  const foot = y - 3.7;
  p.at(0, foot, { turn: -lean * DEG }, () => {
    p.box(0, 0.15, 4.2, 0.3, { fill: 'wood', round: 0.08 });
    p.box(0, 1.55, 2, 2.3, { fill: 'shell', round: 0.35 });
    face(p, 0, 1.75, 1.7, mood);
    p.bar([0, 2.8], [0, 3.6], 0.45, { fill: 'graphite' });
  });
  p.at(3.7 * Math.sin(lean * DEG), y, { turn: -(tilt - lean) * DEG }, () => {
    const x = (mark - off) * CM;
    p.box(0, 0, 84 * CM, 0.24, { fill: 'steel', round: 0.06 });
    for (const side of [-1, 1]) p.box(side * 42 * CM, 0.28, 0.2, 0.7, { fill: 'rubber', round: 0.08 });
    p.box(mark * CM, 0.13, 0.5, 0.1, { fill: 'goal', round: 0.03, thick: 0 });
    p.line([[mark * CM, 0.12], [mark * CM, 1.3]], 'goal', { width: 0.09 });
    p.disc(0, 0, 0.27, { fill: 'brass' });
    p.disc(x, 0.5, 0.36, { fill: 'rose' });
    p.line([[x, 0.5], [x + 0.28 * Math.cos((-x / 0.36)), 0.5 + 0.28 * Math.sin(-x / 0.36)]], 'graphite', { width: 0.08 });
    more?.(x, mark * CM);
  });
}
/** Three columns: how many degrees each of the three asks for. Up tilts towards the right. */
function columns(p: Pen, x: number, y: number, values: readonly (readonly [name: string, degrees: number, color: 'signal' | 'energy' | 'velocity'])[], s = 0.16): void {
  const wide = values.length * 1.25 + 0.3;
  p.box(x, y, wide, 3.6, { fill: 'white', round: 0.25 });
  p.line([[x - wide / 2 + 0.2, y], [x + wide / 2 - 0.2, y]], '#8d97ad', { width: 0.05 });
  values.forEach(([name, degrees, color], i) => {
    const cx = x + (i - (values.length - 1) / 2) * 1.25, h = clamp(degrees * s, -1.6, 1.6);
    if (Math.abs(h) > 0.03) p.box(cx, y + h / 2, 0.7, Math.abs(h), { fill: color, round: 0.06, thick: 0.03 });
    p.text(name, cx, y + (h > 0 ? -0.36 : 0.36), { size: 0.6, color });
  });
}

const never: Over = () => 0;
const FREE = roll(9, 18, [0.4, never, 0]), BRAKED = roll(9, 40, [0.5, never, 0.4]);
const WAIT = 4; // seconds until I is switched on
const CROOKED = roll(12, 30, [0.5, (t) => (t > WAIT ? 0.3 : 0), 0.4], () => 4);
const LONG = 5, CURVE = roll(LONG, 20, [0.5, () => 0.3, 0.4], () => 4);
const WINDY = roll(10, 0, [0.5, () => 0.5, 0.4], (t) => 9 * (ease(t, 1.5, 2) - ease(t, 7, 7.5)));

/** The card of the graph in the fourth step. Its knob must know the place of a moment. */
const CARD = { x: 0, y: 0.6, w: 11.4, h: 8.2, at: (t: number): P => [-5.7 + 0.85 + (t / LONG) * (11.4 - 0.85 - 0.35), 0] };

export default defineLesson({
  symbols: {
    e: { name: 'gap now', color: 'signal', unit: 'cm', digits: 1 },
    A: { name: 'gap so far', color: 'energy', unit: 'cm·s' },
    v: { name: 'its change', color: 'velocity', unit: 'cm/s', digits: 1 },
    k_P: { name: 'P', digits: 1 },
    k_I: { name: 'I', digits: 1 },
    k_D: { name: 'D', digits: 1 },
    u: { name: 'tilt', unit: '°', digits: 1 },
    P: { name: 'P', color: 'signal', unit: '°', digits: 1 },
    I: { name: 'I', color: 'energy', unit: '°', digits: 1 },
    D: { name: 'D', color: 'velocity', unit: '°', digits: 1 },
  },

  steps: [
    {
      say: 'Drones, ovens and robot joints rely on three helpers. The first, {e:P}, tilts more when the gap is big. Alone, it lets the ball roll past.',
      alt: 'A robot tilts a beam towards a green mark. The ball on it speeds up, rolls past the mark, comes back and rolls past again.',
      seconds: 8,
      still: 0.5,
      draw(p, t) {
        const off = at(FREE.off, t), push = at(FREE.P, t), y = -0.6;
        p.floor(y - 3.8);
        bench(p, off, at(FREE.tilt, t), { y, mark: 4, mood: 'worried' }, (ball, mark) => {
          if (Math.abs(off) > 1.5) p.measure([ball, 1.5], [mark, 1.5], `gap ${num(Math.abs(off))} cm`, 'signal');
        });
        columns(p, -4.6, 3, [['P', push, 'signal']]);
        p.label(`P asks for ${num(Math.abs(push))}°`, -3.6, 3, 'signal', 'right');
      },
    },
    {
      say: '{D:D} looks at the speed. The faster the ball rolls, the more it tilts against it. This works as a brake, and the ball stops on the mark.',
      alt: 'The ball rolls to the green mark. While it is fast, the blue column of D works against the dark column of P, and the beam tilts back before the ball is there. The ball stops on the mark.',
      seconds: 5,
      still: 1.3,
      draw(p, t) {
        const s = Math.max(0, t - 0.4) * 0.8, off = at(BRAKED.off, s), speed = -at(BRAKED.slope, s), y = -0.9;
        p.floor(y - 3.8);
        bench(p, off, at(BRAKED.tilt, s), { y, mood: Math.abs(off) < 1.2 ? 'happy' : 'calm' }, (ball) => {
          if (speed > 1.5) p.arrow(ball + 0.45, 0.5, speed * 0.05, 0, 'velocity', { width: 0.3 });
        });
        columns(p, -4, 2.8, [['P', at(BRAKED.P, s), 'signal'], ['D', at(BRAKED.D, s), 'velocity']]);
        if (speed > 6) p.label('brake', -2.6, 1.9, 'velocity', 'right');
      },
    },
    {
      say: 'On a crooked floor, the ball stops short of the mark. {I:I} adds up that gap, second after second, until it is gone.',
      alt: 'The robot stands on a crooked floor. The ball rests 8 centimetres before the mark. Then the pink column of I starts to grow, the beam tilts more, and the ball creeps to the mark.',
      seconds: 11,
      still: 6.2,
      draw(p, t) {
        const off = at(CROOKED.off, t), y = -0.9, sum = at(CROOKED.I, t);
        p.floor(y - 3.8);
        bench(p, off, at(CROOKED.tilt, t), { y, lean: 4, mood: Math.abs(off) < 1.2 ? 'happy' : t > 2.5 ? 'worried' : 'calm' }, (ball, mark) => {
          if (Math.abs(off) > 1.5) p.measure([ball, 1.5], [mark, 1.5], `gap ${num(Math.abs(off))} cm`, 'signal');
        });
        columns(p, -3.7, 2.8, [['P', at(CROOKED.P, t), 'signal'], ['I', sum, 'energy'], ['D', at(CROOKED.D, t), 'velocity']]);
        if (t < WAIT && t > 2.5) p.label('P only holds it here', -1.5, 3.4, 'signal', 'right');
        else if (t > WAIT + 0.4) p.label(Math.abs(off) > 1.2 ? 'I grows' : 'I remembers', -1.5, 3.4, 'energy', 'right');
      },
    },
    {
      say: 'All three read the same line. {e:P} takes its height now, {A:I} the area so far, and {v:D} how steep it is. Move the time.',
      alt: 'A graph of the gap over time. A yellow knob moves along the time. A dark line shows the height of the curve there, a pink area what is under it so far, and a blue line how steep it is.',
      seconds: 4,
      drag: { t: { label: 'Time', min: 0, max: LONG, value: 0, step: 0.05, unit: 's', digits: 1, at: ({ t }) => [CARD.at(t)[0], -4.35] } },
      numbers({ t }) {
        const e = at(CURVE.off, t), A = at(CURVE.I, t) / 0.3, v = at(CURVE.slope, t);
        return { k_P: 0.5, k_I: 0.3, k_D: 0.4, e, A, v, u: 0.5 * e + 0.3 * A + 0.4 * v };
      },
      formula: 'u = k_P * e + k_I * A + k_D * v',
      twice: 'Twice the {e:gap}: P tilts twice as much. A line that trembles is steep everywhere: D trembles too.',
      draw(p, clock, { t, e, A, v }) {
        p.floor(-4.35);
        const graph = axes(p, { ...CARD, from: [0, -5], to: [LONG, 22], names: ['time', 'gap in cm'], marksY: [0, 10, 20] });
        const off = (a: number) => at(CURVE.off, a), n = Math.max(1, Math.round(t / 0.05));
        // What lies below the zero line counts back: paler.
        for (const side of [1, -1]) p.area([graph.at(0, 0), ...Array.from({ length: n + 1 }, (_, i): P => graph.at((t * i) / n, side * Math.max(0, side * off((t * i) / n)))), graph.at(t, 0)], 'energy', side > 0 ? 0.4 : 0.15);
        graph.curve(off, 'signal', { points: 120 });
        const [x, y] = graph.at(t, e), cut = Math.min(0.55, 8 / Math.max(1, Math.abs(v)));
        const ends = [-1, 1].map((side): P => graph.at(clamp(t + side * cut, 0, LONG), clamp(e + v * (clamp(t + side * cut, 0, LONG) - t), -4.7, 21.5)));
        p.line(ends, 'velocity', { width: 0.2 });
        p.line([graph.at(t, 0), [x, y]], 'signal', { width: 0.22 });
        p.line([[x, -4.35], graph.at(t, -5)], 'player', { width: 0.1, dash: true });
        p.spot(x, y, 0.4, (clock * 0.75) % 1);
        p.label(`P: ${num(e, 1)} cm high`, x, y, 'signal', t > 4 ? 'up' : 'right');
        p.label(`D: ${num(v, 1)} cm/s steep`, 5.5, 3.4, 'velocity', 'left');
        p.label(`I: ${num(A)} cm·s of area`, ...graph.at(0.9, t < 0.3 ? -0.5 : 4), 'energy', t < 0.3 ? 'down' : 'right');
      },
    },
    {
      say: 'This drone holds its place in the wind with all three. In the game, the graph shows which of them is at work.',
      alt: 'A drone hovers in a green ring. Wind from the right pushes it away. D and P answer at once, then I takes over and the drone leans into the wind, back in the ring.',
      seconds: 10,
      still: 5.6,
      draw(p, t) {
        const off = at(WINDY.off, t), wind = ease(t, 1.5, 2) - ease(t, 7, 7.5), x = 0.9 - off * 0.2, y = -0.9;
        p.floor(-4.4);
        p.arc(0.9, y, 1.9, 0, TAU, 'goal', { width: 0.14 });
        if (wind > 0.05) for (let i = 0; i < 5; i++) {
          const k = (t * 0.6 + i * 0.37) % 1, wy = -3.4 + i * 1.5;
          p.fade(wind * Math.sin(k * Math.PI), () => p.bleed(() => p.line([[7 - 12 * k, wy], [8.6 - 12 * k, wy + 0.12]], 'white', { width: 0.16 })));
        }
        p.at(x, y, { turn: -at(WINDY.tilt, t) * DEG * 1.6 }, () => hover(p, 0, 0, { on: true, t, mood: Math.abs(off) < 1.5 ? 'happy' : 'worried' }));
        columns(p, -3.7, 2.8, [['P', at(WINDY.P, t), 'signal'], ['I', at(WINDY.I, t), 'energy'], ['D', at(WINDY.D, t), 'velocity']]);
        if (wind > 0.5) p.label('wind', 4.6, 3.4, 'signal', 'left');
      },
    },
  ],

  live: {
    formula: 'P + I + D = u',
    every: 0.3,
    say: ({ u }) => (Math.abs(u) > MOST ? 'The beam tilts 12° at most.' : 'Plus tilts to the right.'),
  },
  won: ({ I, inGusts, inFog }) => `In gusts you braked with {D:${num(inGusts, 2)}}. In fog only with {D:${num(inFog, 2)}}, or D would shake with every wrong guess. And {I:I} held {I:${num(I, 1)}°} all the time, just what the crooked floor needs.`,
});
