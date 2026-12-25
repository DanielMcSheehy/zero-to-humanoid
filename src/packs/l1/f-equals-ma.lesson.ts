import { axes, clamp, crate, cross, DEG, defineLesson, ease, face, flag, mix, num, rover, tick, wheel } from '@lesson';
import type { Pen } from '@lesson';

const N = 0.4; // units of the picture for one newton
const MS2 = 0.9; // and for one m/s²

/** The cart of the game, 2.6 wide. x, y is the ground under its middle. `iron` is the size of the block on it. */
function cart(p: Pen, x: number, y: number, iron = 0): void {
  for (const side of [-0.8, 0.8]) wheel(p, x + side, y + 0.4, 0.4, -x / 0.4);
  p.box(x, y + 0.9, 2.6, 0.32, { fill: 'shell' });
  if (iron > 0) p.box(x + 0.4, y + 1.06 + iron / 2, iron * 1.2, iron, { fill: 'iron' });
}
/** The tall passenger, on its left lower edge. `tipped` in radians, backwards. */
function passenger(p: Pen, x: number, y: number, tipped = 0, mood: 'calm' | 'happy' | 'dizzy' = 'calm'): void {
  p.at(x, y, { turn: tipped }, () => {
    p.box(0.33, 1.4, 0.66, 2.8, { fill: 'mint', round: 0.1 });
    face(p, 0.33, 2.2, 0.6, mood);
  });
}
/** An arrow to the right that stays an arrow when it is short. */
const ahead = (p: Pen, x: number, y: number, long: number, color: 'force' | 'velocity' | 'acceleration') => p.arrow(x, y, long, 0, color, { width: Math.min(0.32, long * 0.4) });
// A race of its own: 1.4 s for 1.2 m. The passenger tips above 1.96 m/s², as in the game.
const WAY = 1.2, TIME = 1.4, LOAD = 9, TIPS = 1.96;

export default defineLesson({
  symbols: {
    F: { name: 'push', color: 'force', unit: 'N', digits: 1 },
    m: { name: 'mass', color: 'signal', unit: 'kg' },
    a: { name: 'acceleration', color: 'acceleration', unit: 'm/s²', digits: 1 },
  },
  steps: [
    {
      say: 'To stop where it should, a robot must know what a push does. A steady {F:push} makes this cart gain the same {velocity:speed} every second.',
      alt: 'A steady orange arrow pushes a cart. Marks on the floor, one for each second, are further and further apart. A graph of the speed climbs in a straight line.',
      seconds: 7, still: 5.2,
      draw(p, t) {
        const s = clamp(t - 0.5, 0, 5), at = (k: number) => 6.2 * (k / 5) ** 2, x = -2.5 + at(s), floor = -3;
        p.floor(floor);
        for (let k = 0; k <= Math.floor(s + 0.001); k++) {
          p.line([[-2.5 + at(k), floor - 0.1], [-2.5 + at(k), floor - 0.6]], 'signal', { width: 0.1 });
          if (k > 1) p.text(`${k} s`, -2.5 + at(k), floor - 1, { size: 0.48 });
        }
        cart(p, x, floor);
        passenger(p, x - 0.7, floor + 1.06);
        ahead(p, x - 2.95, floor + 0.9, 1.5, 'force');
        p.label('same push', x - 2.3, floor + 1.25, 'force', 'up');
        ahead(p, x + 0.35, floor + 1.7, 0.32 * s, 'velocity');
        const graph = axes(p, { x: 0, y: 3.05, w: 11.4, h: 3.5, from: [0, 0], to: [5, 5.4], names: ['time', 'speed'] });
        graph.curve((k) => k, 'velocity', { until: s });
        graph.dot(s, s, 'velocity', 0.2);
      },
    },
    {
      say: 'Both carts get the same {F:push}, but one has four times the {m:mass}. It gains speed four times more slowly.',
      alt: 'Two carts are pushed by equal orange arrows. The cart of 2 kilograms shoots to its flag. The cart of 8 kilograms has only come a quarter of the way.',
      seconds: 7, still: 5.6,
      draw(p, t) {
        const s = clamp((t - 0.8) / 4, 0, 1), way = 5.3 * s * s, floor = -3.9, shelf = 0.7;
        p.floor(floor);
        p.bleed(() => p.box(0, shelf - 0.15, 60, 0.3, { fill: 'stone', round: 0 }));
        for (const [y, kg, iron] of [[shelf, 2, 0], [floor, 8, 1.3]] as const) {
          const x = -2.6 + (way * 2) / kg, a = 4 / kg;
          flag(p, 4.1, y);
          cart(p, x, y, iron);
          if (t > 0.6) ahead(p, x - 2.95, y + 0.9, 4 * N, 'force');
          p.label('4 N', x - 2.3, y + 1.2, 'force', 'up');
          p.label(`${kg} kg`, x + (iron ? 1.2 : 0), y + (iron ? 1.75 : 1.15), 'signal', iron ? 'right' : 'up');
          if (t > 1.4) {
            const high = y + (iron ? 2.95 : 2.4);
            ahead(p, x - 0.4, high, a * MS2, 'acceleration');
            p.label(`${num(a, 1)} m/s²`, iron ? x - 0.3 + a * MS2 : x + 0.5, high + (iron ? 0 : 0.2), 'acceleration', iron ? 'right' : 'up');
          }
        }
        tick(p, 0.6, 4, t - 4.8, 0.5);
      },
    },
    {
      say: 'Bring this 9 kg cart to the flag before the clock has gone round. Mind the tall passenger: too much {a:acceleration} tips him over.',
      alt: 'A cart with a tall passenger and a clock. A small push is too late at the flag, a big push throws the passenger over, one in between works.',
      seconds: 6, still: 5.4,
      drag: { F: { label: 'Push', min: 0, max: 24, value: 3, step: 0.5, unit: 'N', digits: 1, at: ({ F }) => [-3.4 + (F / 24) * 6.8, -4.2] } },
      numbers: ({ F }) => ({ m: LOAD, a: F / LOAD }),
      draw(p, t, { F, a }) {
        // Half speed, so that one can see it. Real seconds:
        const fell = a > TIPS, end = fell ? 0.75 : Math.min(TIME, a > 0 ? Math.sqrt((2 * WAY) / a) : TIME), real = clamp((t - 0.6) / 2, 0, end), over = (t - 0.6) / 2 > end;
        const start = -2.3, x = start + (4.4 * 0.5 * a * real ** 2) / WAY, floor = -2.7, inTime = !fell && a * TIME ** 2 / 2 >= WAY;
        p.floor(floor);
        p.line([[-3.4, -4.2], [3.4, -4.2]], '#8fa3bd', { width: 0.2 });
        p.text('0', -4.4, -4.2, { size: 0.5 });
        p.text('24 N', 4.5, -4.2, { size: 0.5 });
        flag(p, start + 4.4 + 1.45, floor);
        cart(p, x, floor);
        passenger(p, x - 0.9, floor + 1.06, fell ? 88 * DEG * clamp(real / end) ** 2.5 : 0, over ? (fell ? 'dizzy' : inTime ? 'happy' : 'calm') : 'calm');
        if (!over || !fell) {
          ahead(p, x - 1.45 - F * 0.09, floor + 0.9, F * 0.09, 'force');
          p.label(`${num(F, 1)} N`, x - 2.1, floor + 1.2, 'force', 'up');
        }
        ahead(p, x + 0.1, floor + 1.8, a * MS2, 'acceleration');
        p.label(`${num(a, 1)} m/s²`, x + 1.3, floor + 2, 'acceleration', 'up');
        p.disc(0, 3.2, 1.25, { fill: 'white' });
        p.arc(0, 3.2, 1, 90 * DEG, (90 - 360 * clamp(real / TIME)) * DEG, real >= TIME && !inTime ? 'danger' : 'signal', { width: 0.24 });
        p.text(`${num(real, 1)} s`, 0, 3.2, { size: 0.55 });
        if (!over) return;
        if (inTime) tick(p, 2.4, 3.2, 1, 0.6);
        else cross(p, 2.4, 3.2, 1, 0.6);
        p.label(fell ? 'He tips over!' : inTime ? 'In time, still standing' : 'Too late', 0, 1.8, inTime ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'Every single kilogram needs its own small {F:push}. Add them all up, and you have the push for the whole cart.',
      alt: 'One-kilogram blocks on a cart, each with its own orange arrow of 1.5 newtons. Two blocks need 3 newtons, four blocks need 6, for the same acceleration.',
      seconds: 8, still: 7,
      formula: 'F = m * a',
      twice: 'Twice the {m:mass}: twice the {F:push}, for the same {a:acceleration}.',
      numbers: (_, t) => {
        const m = t < 3.8 ? 2 : 4;
        return { m, a: 1.5, F: m * 1.5 };
      },
      draw(p, t, { m, a, F }) {
        const s = t < 3.8 ? t : t - 3.8, x = -1.3 + 0.1 * Math.max(0, s - 0.4) ** 2, floor = -4, size = 1.3, base = floor + 1.06, top = base + m * size + (t >= 3.8 ? 1.2 * (1 - ease(s, 0, 0.4)) : 0);
        p.floor(floor);
        cart(p, x, floor);
        for (let i = 0; i < m; i++) {
          const fresh = t >= 3.8 && i > 1 ? 1 - ease(s, 0, 0.4) : 0, y = base + (i + 0.5) * size + fresh * 1.2;
          p.box(x, y, 1.5, size - 0.06, { fill: 'iron', round: 0.1 });
          p.text('1 kg', x, y, { size: 0.5, color: 'white' });
          p.fade(1 - fresh, () => p.arrow(x - 1 - 1.5 * 1.3, y, 1.5 * 1.3, 0, 'force', { width: 0.3 }));
        }
        p.label('1.5 N for each', x - 2.3, top - 0.25, 'force', 'up');
        p.label(`${m} × 1.5 N = ${num(F)} N`, x + 0.9, base + (m * size) / 2, 'force', 'right');
        p.label(`${m} kg`, x + 0.9, base + (m * size) / 2 - 0.9, 'signal', 'right');
        ahead(p, x - 0.2, top + 0.5, a * 1.2, 'acceleration');
        p.label(`${num(a, 1)} m/s²`, x + 1.7, top + 0.5, 'acceleration', 'right');
      },
    },
    {
      say: 'Empty or loaded, a robot should start just as smoothly. In the game, sand pours in while you {F:push}, so keep an eye on the {m:mass}.',
      alt: 'Two rovers drive side by side with equal cyan arrows. The empty one needs a short orange arrow, the one with crates on its back a long one.',
      seconds: 6, still: 3.4,
      draw(p, t) {
        const s = clamp((t - 0.6) / 4), x = mix(-1.2, 3.6, s * s), floor = -4.1, shelf = 1;
        p.floor(floor);
        p.bleed(() => p.box(0, shelf - 0.15, 60, 0.3, { fill: 'stone', round: 0 }));
        for (const [y, kg] of [[shelf, 4], [floor, 12]] as const) {
          const F = kg * 1.5, long = F * 0.16;
          rover(p, x, y, { size: 2.3, mood: 'happy' });
          if (kg > 4) crate(p, x + 0.05, y + 2.65, 1.4, '8 kg');
          if (t > 0.4) {
            ahead(p, x - 1.45 - long, y + 0.9, long, 'force');
            ahead(p, x - 0.6, y + (kg > 4 ? 3.85 : 2.5), 1.5 * MS2, 'acceleration');
          }
          p.label(`${num(F)} N`, x - 1.5 - long / 2, y + 1.2, 'force', 'up');
        }
      },
    },
  ],
  live: {
    formula: 'F = m * a',
    say: ({ filling }) => (filling > 0 ? 'More {m:mass}: the same {F:push} does less.' : filling < 0 ? 'Less {m:mass}: the same {F:push} does more.' : 'One steady {F:push} makes one steady {a:acceleration}.'),
  },
  won: ({ F_light, m_light, a_light, F_heavy, m_heavy, a_heavy }) => `The {m:${num(m_heavy)} kg} cart took {F:${num(F_heavy, 1)} N} to gain {a:${num(a_heavy, 1)} m/s²}. The {m:${num(m_light)} kg} cart got {a:${num(a_light, 1)} m/s²} from only {F:${num(F_light, 1)} N}: every kilogram needs its own share of the push.`,
});
