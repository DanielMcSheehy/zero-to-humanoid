import { DEG, defineLesson, ease, head, limb, mix, num, track } from '@lesson';
import type { Mood, P, Pen } from '@lesson';

// The game's numbers in metres, 18 units to a metre: the cut is at x = 0, the table at height 0.
const U = 18, FLOOR = -4.3, SKIN = 0.27, LIFTED = 0.35, TIP = 0.09, TOOL = 0.36, LEAN = 20 * DEG;
const at = (x: number, z: number): P => [x * U, FLOOR + z * U];
/** The tool leans by `a` and goes through the pivot; its tip stays at one depth. */
function tool(pivot: number, a: number, depth = TIP): { tip: P; hand: P } {
  const x = -(pivot - depth) * Math.tan(a);
  return { tip: at(x, depth), hand: at(x + TOOL * Math.sin(a), depth + TOOL * Math.cos(a)) };
}

interface Look { skin?: number; pivot: number; a: number; mood?: Mood; fan?: number; knob?: boolean; depth?: number }

/** The belly cut open, with the tool through the cut, held by an arm. The skin goes wherever the tool drags it. */
function operate(p: Pen, { skin = SKIN, pivot, a, mood = 'calm', fan = 0, knob = false, depth = TIP }: Look): number {
  const { tip, hand } = tool(pivot, a, depth), pull = (skin - pivot) * Math.tan(a), sore = Math.abs(pull) > 0.007;
  const [, y] = at(0, skin), cut = pull * U, wall = 3.9;
  p.floor(FLOOR);
  p.box(-5.2, -2, 0.9, 4.6, { fill: 'mint', round: 0.2 });
  limb(p, [-5.2, 0.5], hand, { link: 3.6, width: 0.62 });
  // Inside the belly.
  p.box(0, (y + FLOOR) / 2, 2 * wall, y - FLOOR, { fill: '#f6dcda', round: 0.25, thick: 0 });
  p.disc(-2.3, FLOOR + 0.75, 0.62, { fill: 'rose' });
  p.disc(2.2, FLOOR + 0.7, 0.55, { fill: 'rose' });
  if (fan > 0) {
    // Every lean at once: an hourglass with its waist at the pivot.
    const l = tool(pivot, -fan, depth), r = tool(pivot, fan, depth), waist = at(0, pivot);
    p.area([l.tip, waist, r.tip], 'sky', 0.6);
    p.area([l.hand, waist, r.hand], 'sky', 0.6);
  }
  p.bar(hand, tip, 0.22, { fill: 'steel' });
  p.disc(...tip, 0.2, { fill: 'brass' });
  p.disc(...hand, 0.34, { fill: 'graphite' });
  // The skin: two halves with the small cut between them. Pulled, the cut becomes a tear.
  const left = Math.min(0, cut) - 0.24, right = Math.max(0, cut) + 0.24;
  p.bar([-wall, y], [left, y], 0.34, { fill: 'rose' });
  p.bar([right, y], [wall, y], 0.34, { fill: 'rose' });
  if (sore) p.line([[left + 0.1, y], [right - 0.1, y]], 'danger', { width: 0.16 });
  if (!knob) p.disc(...at(0, pivot), 0.24, { fill: 'player' });
  head(p, 5.05, FLOOR + 1, 1.15, sore ? 'worried' : mood);
  return y;
}
/** The tool swings to and fro. */
const sway = (t: number, period: number) => Math.sin((t / period) * 2 * Math.PI);

export default defineLesson({
  symbols: {
    s: { name: 'tool off the cut', color: 'danger', unit: 'cm', digits: 1, times: 100 },
    p: { name: 'pivot', color: 'player', unit: 'cm', times: 100 }, z: { name: 'skin', color: 'goal', unit: 'cm', times: 100 },
    a: { name: 'lean', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'A surgeon works through a tiny cut, because it heals faster. An ordinary arm swings the tool from the hand, and the skin gets {s:pulled} along.',
      alt: 'A robot arm holds a long tool that goes through a small cut into a belly. The tool swings from the top and tears the cut wide open.',
      seconds: 11, still: 4,
      draw(p, t) {
        const a = -LEAN * 1.15 * track(t, [[0, 0], [1, 0], [3.6, 1], [5, 1], [8, -1], [9.4, -1], [11, 0]]), y = operate(p, { pivot: 0.42, a });
        const pull = (SKIN - 0.42) * Math.tan(a) * U;
        if (Math.abs(pull) > 0.7) p.label('Ouch!', pull, y, 'danger', pull > 0 ? 'right' : 'left');
        else p.label('small cut', 0.3, y + 0.3, 'goal', 'right');
      },
    },
    {
      say: 'A surgical arm ties every move to one point, the {p:pivot}. When the hand goes right, the tip goes left, and the cut stays in place.',
      alt: 'The tool now turns about a yellow pivot in the cut. Hand and tip swing in opposite directions and the skin does not move.',
      seconds: 11, still: 2.7,
      draw(p, t) {
        const a = 32 * DEG * sway(t, 5.5), way = Math.cos((t / 5.5) * 2 * Math.PI), y = operate(p, { pivot: SKIN, a, mood: 'happy', fan: 32 * DEG }), { tip, hand } = tool(SKIN, a);
        p.arrow(hand[0], hand[1] + 0.62, 1.7 * way, 0, 'velocity', { width: 0.24 });
        p.arrow(tip[0], tip[1] - 0.55, -1.7 * way, 0, 'velocity', { width: 0.24 });
        p.label('stands still', 0.5, y + 0.55, 'goal', 'right');
      },
    },
    {
      say: 'The blue shape is everywhere the tool can lean. Drag its waist, the {p:pivot}, to where it hurts the {z:skin} least.',
      alt: 'The tool leans to and fro and fills a blue hourglass. A yellow knob moves its waist up and down. A red mark shows how far the skin is pulled.',
      drag: { p: { label: 'Pivot height', min: 0.2, max: 0.43, value: 0.42, step: 0.01, at: ({ p }) => at(0, p) } },
      numbers: ({ p }) => ({ p, z: SKIN, a: LEAN, s: Math.abs(p - SKIN) * Math.tan(LEAN) }),
      formula: 's = abs(p - z) * tan(a)', twice: 'Twice as far from the {z:skin}: twice the {s:pull}. On the skin: none, however far you lean.',
      seconds: 12, still: 1.5,
      draw(p, t, { p: pivot, s }) {
        const y = operate(p, { pivot, a: LEAN * sway(t, 6), mood: s < 0.007 ? 'happy' : 'calm', fan: LEAN, knob: true });
        p.line([[-3.9, y], [3.9, y]], 'goal', { width: 0.07, dash: true });
        p.label('pivot', -0.6, at(0, pivot)[1], 'player', 'left');
        if (s > 0.003) p.measure([0, y], [s * U, y], `${num(100 * s, 1)} cm`, 'danger', { off: 0.5, side: 'right' });
        else p.label('no pull', 0.5, y + 0.55, 'goal', 'right');
      },
    },
    {
      say: 'So a big job fits through a small hole. In the game, gas lifts the belly halfway through. Watch what that does to the cut.',
      alt: 'The belly swells up with gas. The pivot stays where it was, now below the skin, and the leaning tool pulls at the cut again.',
      seconds: 12, still: 9,
      draw(p, t) {
        const up = ease(t, 3.5, 6), skin = mix(SKIN, LIFTED, up) - (LIFTED - SKIN) * ease(t, 11, 12), y = operate(p, { skin, pivot: SKIN, a: 26 * DEG * sway(t, 4), fan: 26 * DEG });
        if (t > 3.5 && t < 6.5) for (const x of [-3, 3]) p.arrow(x, y + 0.45, 0, 1.3, 'pressure', { width: 0.26 });
        p.label(up < 0.5 ? 'before the gas' : 'and now?', 0.5, y + 0.95, up < 0.5 ? 'goal' : 'danger', 'right');
      },
    },
  ],
  live: { formula: 's = abs(p - z) * tan(a)', say: ({ felt }) => `The skin feels {s:${num(felt)} mm}. It bears 7.` },
  won: ({ p, z, a, felt }) => `At the last spot the tool leaned ${num(a / DEG)}°, and the {p:pivot} was ${num(100 * Math.abs(p - z), 1)} cm from the {z:skin}. Hand and tip swung, the point between them stood still: only ${num(felt)} mm of {s:pull}.`,
});
