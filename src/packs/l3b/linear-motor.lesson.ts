import { axes, clamp, defineLesson, ease, face, head, mix, num, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { currentColor } from './learn-l3b-push.ts';

const POLES = 0.2, PULL = 8; // metres of one wave and its strongest pull in newtons, as in the game
const pullAt = (lag: number) => PULL * Math.sin((TAU * lag) / POLES);

/** Coils in a row, `every` apart, coloured by a wave of length `long` that has a top at `wave`. y is their upper edge. */
function coils(p: Pen, y: number, wave: number, long: number, on = 1): void {
  const every = long / 6, n = Math.ceil(9 / every);
  p.bleed(() => {
    p.box(0, y - 0.75, 20, 0.5, { fill: 'shell', round: 0.1 });
    for (let i = -n; i <= n; i++) p.box(i * every, y - 0.45, every * 0.8, 0.9, { fill: currentColor(on * Math.cos((TAU * (i * every - wave)) / long)), round: 0.06, thick: 0.04 });
  });
}

/** The cart of the game: magnets below, a face in front. x is its middle, y its lower edge, `long` the wave it was made for. */
function cart(p: Pen, x: number, y: number, long: number, mood: 'happy' | 'calm' | 'worried' | 'dizzy' = 'calm'): void {
  for (const i of [-1, 0, 1]) p.box(x + (i * long) / 2, y + 0.17, long * 0.44, 0.34, { fill: currentColor(i ? 1 : -1), round: 0.06, thick: 0.03 });
  p.box(x, y + 0.34 + long * 0.12, long * 1.5, long * 0.24, { fill: 'sky', round: 0.14 });
  face(p, x, y + 0.34 + long * 0.12, long * 0.3, mood, 0.5);
}

// The motor of the first step: the ring is as long as the straight track will be.
const RING = 1.7, LONG = TAU * RING, SLOTS = 18, INNER = 0.75, MAGNETS = 6;
/** A point `s` along the ring and `up` towards its middle, when the ring is bent by `bend` (1 closed, 0 flat). */
function bent(s: number, up: number, bend: number): { at: P; turn: number } {
  const k = Math.max(1e-4, bend) / RING, a = s * k;
  return { at: [Math.sin(a) * (1 / k - up), -1.9 + 1 / k - Math.cos(a) * (1 / k - up)], turn: a };
}

export default defineLesson({
  symbols: {
    F_max: { name: 'strongest pull', color: 'force', unit: 'N' },
    F: { name: 'pull', color: 'force', unit: 'N', digits: 1 },
    d: { name: 'lag', color: 'signal', unit: 'mm', times: 1000 },
    m: { name: 'mass', unit: 'kg' },
    a: { name: 'fastest start', color: 'acceleration', unit: 'm/s²', digits: 1 },
  },
  steps: [
    {
      say: 'Gears and screws wear and have play. Cut a round motor open and roll it out flat, and it pushes in a straight line without any of them.',
      alt: 'A round motor with coils around a turning rotor is cut at the top and unrolls into a straight track. Three magnets of the rotor become a cart that slides along it.',
      seconds: 10,
      still: 8.4,
      draw(p, t) {
        const bend = 1 - ease(t, 2.6, 5.4), flat = 1 - bend, spin = (t < 2.6 ? t : 2.6) * (LONG / 2.6);
        const run = 3.1 * ease(t, 5.6, 7) - 6.2 * ease(t, 7.2, 9.4), wave = spin + run, long = LONG / 3;
        p.floor(-3.4);
        p.at(0, mix(1.45, 0, flat) - 0.2, { scale: mix(1.5, 1, flat) }, () => {
          for (let i = 0; i < SLOTS; i++) {
            const s = ((i + 0.5) / SLOTS - 0.5) * LONG, { at, turn } = bent(s, 0, bend), back = bent(s, -0.42, bend);
            p.box(...back.at, 0.68, 0.34, { fill: 'shell', turn: back.turn, round: 0.05, thick: 0.04 });
            p.box(...at, 0.42, 0.55, { fill: currentColor(Math.cos((TAU * (s - wave)) / long)), turn, round: 0.06, thick: 0.03 });
          }
          if (bend > 0.98) p.disc(...bent(0, RING, 1).at, 0.72, { fill: 'steel' });
          else p.fade(1 - flat * 4, () => p.disc(...bent(0, RING, bend).at, 0.72, { fill: 'steel' }));
          for (let i = 0; i < MAGNETS; i++) {
            const s = (((i * long) / 2 + wave + LONG / 2) % LONG + LONG) % LONG - LONG / 2, mine = Math.min(i, MAGNETS - i) <= 1;
            const { at, turn } = bent(flat > 0 && mine ? (i > 1 ? i - MAGNETS : i) * (long / 2) + run : s, INNER, bend);
            p.fade(mine ? 1 : 1 - flat * 3, () => p.box(...at, mix(0.62, 1.55, flat), 0.42, { fill: currentColor(i % 2 ? 1 : -1), turn, round: 0.06, thick: 0.03 }));
          }
          p.fade(ease(t, 4.6, 5.4), () => {
            p.box(run, -0.45, 5.4, 0.95, { fill: 'sky', round: 0.16 });
            face(p, run, -0.45, 1.2, 'happy', t > 7.2 ? -0.7 : 0.7);
          });
        });
        if (t > 1.5 && t < 3) p.line([[0, 4.2], [0, 1.9]], 'danger', { width: 0.14, dash: true });
        if (t > 1.5 && t < 3) p.label('cut here', 0.2, 3.8, 'danger', 'right');
        if (t < 1.5) p.label('round motor', 0, 3.9, 'signal', 'up');
        if (t > 5.4) p.label('linear motor', 0, 0.9, 'signal', 'up');
      },
    },
    {
      say: 'The coils take turns, so their {electric:magnetic wave} runs along the track. The magnets of the cart hold on to it and ride along.',
      alt: 'Coils change colour one after another, and a teal wave runs to the right below them. A cart with magnets moves along at exactly the speed of the wave.',
      seconds: 8,
      still: 4,
      draw(p, t) {
        const long = 3, x = -3.4 + 6.8 * ease(t, 0.8, 7.2), y = 1.1;
        p.floor(-4.2);
        coils(p, y, x, long);
        p.bleed(() => p.line(Array.from({ length: 121 }, (_, i): P => [-7 + i * 0.1167, -1.9 + 1.1 * Math.cos((TAU * (-7 + i * 0.1167 - x)) / long)]), 'electric', { width: 0.16 }));
        p.line([[x, y - 1.05], [x, -0.8]], 'electric', { width: 0.08, dash: true });
        p.disc(x, -0.8, 0.22, { fill: 'electric', thick: 0.04 });
        cart(p, x, y + 0.06, long, 'happy');
        p.label('magnets', x - long / 2, y + 1.1, 'signal', 'up');
        p.label('wave', x, -0.9, 'electric', 'down');
        const v = ease(t, 0.8, 1.8) - ease(t, 6.2, 7.2);
        if (v > 0.1) p.arrow(x + 0.4, y + 1.7, 1.5 * v, 0, 'velocity', { width: 0.24 });
      },
    },
    {
      say: 'The cart hangs a little {d:behind} the wave, as if on a rubber band. Move the wave ahead, and the {F:pull} grows, but only up to 8 N.',
      alt: 'A cart on a track and a teal wave top that can be dragged ahead of it. A graph below shows the pull: it grows to 8 newtons at 50 millimetres, then falls back to nothing.',
      seconds: 4,
      drag: { d: { label: 'Wave ahead of the cart', min: 0, max: 0.1, value: 0.01, step: 0.005, at: ({ d }) => [-2.2 + d * 40, 4.2] } },
      numbers: ({ d }) => ({ F: Math.max(0, pullAt(d)) }),
      draw(p, t, { d, F }) {
        const x = -2.2, long = 4, y = 1.1, slips = d > 0.052;
        p.floor(-4.6);
        coils(p, y, x + d * 40, long);
        cart(p, x + (slips ? 0.06 * Math.sin(t * 30) : 0), y + 0.06, long * 0.8, slips ? 'dizzy' : 'calm');
        p.line([[x, y + 1.6], [x, 4.2]], 'signal', { width: 0.07, dash: true });
        p.line([[x + d * 40, y + 0.05], [x + d * 40, 4.2]], 'electric', { width: 0.14 });
        if (d > 0.012) p.measure([x, 3.2], [x + d * 40, 3.2], `${num(d * 1000)} mm`, 'signal', { side: 'down' });
        p.arrow(x + 2.5, y + 0.8, F * 0.32, 0, 'force', { width: 0.34 });
        const graph = axes(p, { x: 0, y: -2.5, w: 11, h: 3.9, from: [0, 0], to: [100, 9], names: ['lag, mm', 'pull, N'], marksX: [0, 50], marksY: [0, 8] });
        graph.curve((a) => pullAt(a / 1000), 'force');
        graph.dot(d * 1000, F, 'force', 0.22);
        p.label(slips ? 'too far: it slips' : `${num(F, 1)} N`, ...graph.at(d * 1000, F), slips ? 'danger' : 'force', d > 0.03 && d < 0.07 ? 'down' : 'up');
      },
    },
    {
      say: 'All three carts get the full 8 N. The {m:heavier} the cart, the more slowly it {a:starts}. A faster wave would leave it behind.',
      alt: 'A race of three carts of 1, 4 and 9 kilograms with the same orange pull. The light one shoots away, the heavy one needs three times as long.',
      seconds: 9,
      still: 2.2,
      numbers: (_, t) => {
        const m = t < 3 ? 1 : t < 5 ? 4 : 9;
        return { F_max: PULL, m, a: PULL / m };
      },
      formula: 'F_max / m = a',
      twice: 'Twice the {m:mass}: only half as fast a {a:start}.',
      draw(p, t, { m: shown }) {
        const slow = 0.28, metre = 9; // a fast race, shown slowed down
        p.floor(-4.5);
        [1, 4, 9].forEach((kg, i) => {
          const y = 1.9 - i * 2.75, a = PULL / kg, s = Math.max(0, t - 0.6) * slow, gone = Math.min(0.84, (a * s * s) / 2), x = -4 + gone * metre, running = t > 0.6 && gone < 0.84;
          p.box(0, y - 0.2, 11.6, 0.4, { fill: 'shell', round: 0.1 });
          for (let k = 0; k < 28; k++) p.box(-5.6 + k * 0.415, y - 0.16, 0.3, 0.24, { fill: currentColor(Math.cos((TAU * (-5.6 + k * 0.415 - x)) / 1.6)), round: 0.03, thick: 0 });
          p.line([[4.55, y + 0.05], [4.55, y + 1.6]], 'goal', { width: 0.1 });
          p.box(x, y + 0.4, 1.9, 0.6, { fill: 'sky', round: 0.12 });
          const load = Math.cbrt(kg) * 0.62;
          p.box(x, y + 0.7 + load / 2, load * 1.25, load, { fill: kg === 9 ? 'iron' : 'wood', round: 0.08 });
          if (kg === shown) p.spot(x, y + 0.9, 1.35, 0.35, 'white');
          p.label(`${kg} kg`, x - 0.95, y + 0.75, 'signal', 'left');
          if (running) p.arrow(x + 0.95, y + 0.45, 1.5, 0, 'force', { width: 0.26 });
          if (running) p.arrow(x + 0.95, y + 1.1, a * 0.3, 0, 'acceleration', { width: 0.2 });
        });
      },
    },
    {
      say: 'Maglev trains and chip machines ride such a wave. In the game, you make the wave: watch how far it gets ahead of the cart.',
      alt: 'A white train floats over a track of coils past hills and trees. A teal wave runs along the track with it.',
      seconds: 8,
      draw(p, t) {
        const ride = track(t, [[0, 0], [8, 8]]), v = 2.6, bob = 0.05 * Math.sin(t * 5);
        p.floor(-3.6);
        p.bleed(() => {
          for (let i = -2; i < 6; i++) p.disc(i * 4.6 - ((ride * 0.5) % 4.6), -3.9, 2.2 + 0.5 * (i % 2 ? 1 : 0), { fill: 'mint', thick: 0 });
          p.box(0, -8, 30, 10, { fill: '#e4d3c9', thick: 0, round: 0 });
          for (let i = -2; i < 6; i++) {
            const x = i * 4 - ((ride * v) % 4);
            p.box(x, -2.6, 0.7, 2.4, { fill: 'stone', round: 0.05 });
          }
          p.box(0, -1.35, 30, 0.35, { fill: 'shell', round: 0 });
          for (let i = -12; i < 14; i++) {
            const x = i * 0.6 - ((ride * v) % 0.6), cell = i + Math.floor((ride * v) / 0.6 + 1e-9);
            p.box(x, -1.05, 0.44, 0.34, { fill: currentColor(Math.cos((TAU * (cell * 0.6 - ride * v + 0.2)) / 3.6)), round: 0.04, thick: 0 });
          }
        });
        p.shape([[-4.6, -0.6 + bob], [4.7, -0.6 + bob], [4.1, 0.5 + bob], [2.7, 1.5 + bob], [-4.6, 1.5 + bob]], { fill: 'shell', round: 0.35 });
        p.box(-0.4, -0.35 + bob, 8, 0.22, { fill: 'sky', round: 0.1, thick: 0 });
        for (let i = 0; i < 3; i++) p.box(-3.6 + i * 1.9, 0.75 + bob, 1.3, 0.75, { fill: 'graphite', round: 0.2, thick: 0 });
        head(p, 2.1, 0.68 + bob, 0.72, 'happy', 0.7);
        for (const i of [-2, -1, 0, 1, 2]) p.box(i * 1.8 - 0.2, -0.72 + bob, 1.4, 0.22, { fill: currentColor(i % 2 ? -1 : 1), round: 0.05, thick: 0 });
        p.arrow(-1.4, 2.6, 2.6 * clamp(t), 0, 'velocity', { width: 0.32 });
        p.label('no wheels, no gears', 0, 3.2, 'signal', 'up');
      },
    },
  ],
  live: {
    formula: 'F_max / m = a',
    say: ({ F }) => `The wave pulls with {F:${num(Math.abs(F))} N} of 8 N now.`,
  },
  won: ({ took, slips }) => `{F:8 N} on the cart with the big iron, {m:17 kg}, allow a start of only {a:0.5 m/s²}. ${slips > 0 ? 'Whenever your wave was hastier, it slipped away.' : 'Your wave never slipped away.'} You brought it home in ${num(took, 1)} s.`,
});
