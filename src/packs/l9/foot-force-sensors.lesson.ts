import { clamp, cross, defineLesson, ease, heat, num, tick } from '@lesson';
import type { Paint, Pen } from '@lesson';
import { BODY, HALF, facing } from './learn-l9-body.ts';

// Of the game: the weight on both soles without and with the bag, N, and half the width of a sole, metres.
const WEIGHT = 352, BAG = 9 * 9.81, SOLE = 0.045;
/** What the foot that will lift still carries, with the pressure point `s` metres towards the other one. */
const left = (s: number, weight = WEIGHT) => clamp((weight / 2) * (1 - s / HALF), 0, weight);

/** A foot seen from the front, on its sensor pad. The pad glows with the force. */
function scale(p: Pen, x: number, y: number, force: number, up = 0): void {
  p.box(x, y - 0.16, 1.7, 0.3, { fill: heat(clamp(force / WEIGHT)), round: 0.08 });
  p.box(x, y + 0.2 + up, 1.4, 0.36, { fill: 'graphite', round: 0.12 });
  p.box(x, y + 0.55 + up, 1.2, 0.36, { fill: 'shell', round: 0.12 });
  p.bar([x, y + 1 + up], [x, y + 1.7 + up], 0.75, { fill: 'shell' });
}

/** The whole robot from the front, with its body moved to the right and one foot perhaps in the air. */
function shifted(p: Pen, x: number, floor: number, M: number, { s = 0, up = 0, tip = 0, about = HALF, bag = 0, mood = 'calm' as 'calm' | 'worried' | 'dizzy' | 'happy' }): void {
  // It tips around `about`, a place on the floor.
  p.at(x + about * M, floor + 0.15 * M * Math.abs(Math.sin(tip)) ** 3, { scale: M, turn: tip }, () => {
    const hip = s - about;
    facing(p, hip, { feet: [[-HALF - about, up], [HALF - about, 0]], mood });
    if (bag > 0) p.fade(bag, () => {
      const y = BODY.hip + 0.24 + 0.25 * (1 - bag);
      p.line([[hip, y + 0.2], [hip + 0.25, y + 0.05]], 'graphite', { width: 0.015 });
      p.box(hip + 0.25, y - 0.06, 0.11, 0.2, { fill: 'wood', round: 0.02, thick: 0.012 });
    });
  });
}

const F_Y = -1.9; // floor of the large feet
const LARGE = 18; // units for one metre between them
const MID = 2.7;

/** Both feet large, the push of the floor under each, and the pressure point between them. */
function balance(p: Pen, s: number, force: number, weight: number, point: Paint = 'signal'): void {
  const long = (n: number) => (n / WEIGHT) * 1.75;
  p.box(MID, F_Y - 1.1, 5.8, 1.3, { fill: 'white', round: 0.2, thick: 0 });
  p.line([[MID - 2.85, F_Y - 0.36], [MID + 2.85, F_Y - 0.36]], 'graphite', { width: 0.1 });
  scale(p, MID - HALF * LARGE, F_Y, force);
  scale(p, MID + HALF * LARGE, F_Y, weight - force);
  p.arrow(MID - HALF * LARGE, F_Y - 0.4 - long(force), 0, long(force), 'force', { width: 0.36 });
  p.arrow(MID + HALF * LARGE, F_Y - 0.4 - long(weight - force), 0, long(weight - force), 'force', { width: 0.36 });
  const x = MID + s * LARGE;
  p.shape([[x, F_Y - 0.42], [x - 0.24, F_Y - 0.9], [x + 0.24, F_Y - 0.9]], { fill: point, thick: 0.04 });
}

export default defineLesson({
  symbols: {
    F: { name: 'force on that foot', color: 'force', unit: 'N' },
    W: { name: 'whole weight', color: 'force', unit: 'N' },
    s: { name: 'pressure point', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    a: { name: 'foot from middle', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'Lift a foot without leaning first, and you {danger:tip} to that side: this foot still carried half of you. Lean over the other one, and it comes off.',
      alt: 'Two humanoids from the front lift the same foot. The left one stays in the middle and falls towards the lifted foot. The right one first leans over the other foot, lifts, and stands.',
      seconds: 7,
      still: 5.2,
      draw(p, t) {
        const M = 4.9, floor = -3.6, back = 1 - ease(t, 6.3, 6.9), up = 0.09 * ease(t, 2.4, 3) * back, fall = 1.35 * ease(t, 2.7, 4.6) ** 2;
        p.floor(floor);
        shifted(p, -0.1, floor, M, { up: 0.09 * ease(t, 2.4, 3), tip: fall, mood: fall > 0.3 ? 'dizzy' : fall > 0.02 ? 'worried' : 'calm' });
        shifted(p, 3.9, floor, M, { s: HALF * ease(t, 0.8, 1.9) * back, up, mood: t > 3.4 ? 'happy' : 'calm' });
        if (fall < 0.1) p.label('no lean', -0.1, floor + 1.32 * M, 'danger', 'up');
        p.label('leans first', 3.9, floor + 1.32 * M, 'goal', 'up');
        cross(p, -2, 3.4, t - 4.4, 0.55);
        tick(p, 5.5, 1.9, t - 3.6, 0.5);
      },
    },
    {
      say: 'Sensors in the soles feel how hard the floor {F:pushes}. All pushes act at one {s:pressure point}. Move it over one foot, and the other is free.',
      alt: 'A humanoid leans as the player drags. Two large feet on sensor pads show the push of the floor under each. The closer the pressure point is to one foot, the longer its arrow, and the shorter the other.',
      seconds: 4,
      still: 2,
      drag: { s: { label: 'Pressure point', min: 0, max: HALF, value: 0, step: 0.005, at: ({ s }) => [MID + s * LARGE, F_Y - 2.2] } },
      numbers: ({ s }) => ({ W: WEIGHT, a: HALF, F: left(s) }),
      formula: 'F = W / 2 * (1 - s / a)',
      twice: 'Move the {s:point} twice as far: the foot loses twice as much {F:force}.',
      draw(p, t, { s, F }) {
        p.floor(-4.5);
        const free = F < 60, breath = 0.003 * Math.sin(t * Math.PI);
        shifted(p, -3.4, -4.5, 6, { s: s + breath, mood: free ? 'happy' : 'calm' });
        p.at(-3.4, -4.5, { scale: 6 }, () => p.line([[s, BODY.hip + 0.05], [s, 0]], 'signal', { width: 0.012, dash: true }));
        balance(p, s, F, WEIGHT);
        p.line([[MID + s * LARGE, F_Y - 0.9], [MID + s * LARGE, F_Y - 2.2]], 'signal', { width: 0.07 });
        p.label(`${num(F)} N`, MID - HALF * LARGE, F_Y + 2.1, free ? 'goal' : 'force', 'up');
        p.label(`${num(WEIGHT - F)} N`, MID + HALF * LARGE, F_Y + 2.1, 'force', 'up');
        p.label(free ? 'free to lift' : 'still carries', MID - HALF * LARGE, F_Y + 3.1, free ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'On one foot, the {s:pressure point} must stay inside that sole. Lean too far and it reaches the {danger:edge}. Then nothing holds the body any more.',
      alt: 'A sole from above with four sensor cells. The pressure point moves from its middle to the outer edge, and the outer cells turn red. Next to it the humanoid leans further and further, and tips over.',
      seconds: 7,
      still: 4.2,
      draw(p, t) {
        const s = 0.045 * ease(t, 0.8, 3.8), out = s / SOLE, fall = 0.75 * ease(t, 3.9, 5.6) ** 2, M = 5, floor = -3.9, W = 3.1, H = 6.2, x = -3.6, y = 0.1;
        p.floor(floor);
        // The sole from above, 9 cm wide and 21 cm long, with its four cells.
        p.box(x, y, W + 0.4, H + 0.4, { fill: 'graphite', round: 0.6 });
        for (const side of [-1, 1]) for (const end of [-1, 1]) {
          const share = clamp(0.5 + 0.5 * side * out) / 2;
          p.box(x + (side * W) / 4, y + (end * H) / 4, W / 2 - 0.12, H / 2 - 0.12, { fill: heat(fall > 0.4 ? 0 : 2 * share), round: 0.25, thick: 0.04 });
          if (fall < 0.4) p.text(`${num(share * WEIGHT)} N`, x + (side * W) / 4, y + end * H * 0.36, { size: 0.42, color: share > 0.4 ? 'white' : 'ink' });
        }
        p.line([[x + W / 2 + 0.08, y - H / 2], [x + W / 2 + 0.08, y + H / 2]], out > 0.9 ? 'danger' : 'goal', { width: 0.16 });
        if (fall < 0.4) p.disc(x + (out * W) / 2, y, 0.28, { fill: 'signal' });
        p.spot(x + (out * W) / 2, y, 0.55, (t * 0.8) % 1, out > 0.9 ? 'danger' : 'signal');
        p.label('pressure point', x + (out * W) / 2, y - 0.3, 'signal', 'down');
        shifted(p, 0.8, floor, M, { s: HALF + s, up: 0.07, tip: -fall, about: HALF + SOLE, mood: fall > 0.2 ? 'dizzy' : out > 0.7 ? 'worried' : 'calm' });
        p.label(out > 0.95 ? 'at the edge: it tips' : 'on one foot', 3.6, 3.9, out > 0.95 ? 'danger' : 'signal', 'up');
      },
    },
    {
      say: 'A bag moves the {s:pressure point}, though the robot stands straight. Lean as far as before, and it {danger:tips}. In the game, trust the pads.',
      alt: 'A bag is hung on one side of the humanoid. The force under that foot grows at once and the pressure point moves. The robot then leans as far as it did without the bag, and tips over.',
      seconds: 8,
      still: 3.2,
      draw(p, t) {
        const bag = ease(t, 0.9, 1.6), pull = (0.25 * BAG) / (WEIGHT + BAG), weight = WEIGHT + BAG * bag, lean = HALF * ease(t, 4, 5), s = pull * bag + lean, over = ease(t, 5, 6.6) ** 2;
        const M = 5.6, floor = -4.5, force = left(Math.min(HALF, s), weight);
        p.floor(floor);
        shifted(p, -4.1, floor, M, { s: lean, bag, tip: -0.5 * over, about: HALF + SOLE, mood: over > 0.2 ? 'dizzy' : lean > 0.05 ? 'worried' : 'calm' });
        balance(p, Math.min(s, HALF + SOLE), force, weight, s > HALF + SOLE - 0.005 ? 'danger' : 'signal');
        p.label(`${num(force)} N`, MID - HALF * LARGE, F_Y + 2.1, 'force', 'up');
        p.label(`${num(weight - force)} N`, MID + HALF * LARGE, F_Y + 2.1, 'force', 'up');
        p.label(t < 0.9 ? 'the same on both' : t < 4.2 ? 'the bag moved it' : over > 0.02 ? 'past the edge' : 'leaning as before', MID + Math.min(s, HALF) * LARGE, F_Y - 0.9, t < 4.2 ? 'signal' : 'danger', 'down');
        if (bag > 0.9 && over < 0.02) p.label('bag 9 kg', -4.1 + (lean + 0.3) * M, floor + (BODY.hip + 0.42) * M, 'force', 'up');
      },
    },
  ],
  live: {
    formula: 'F = W / 2 * (1 - s / a)',
    every: 0.2,
    say: ({ turn }) => (turn === 0 ? 'That foot is the {F:right one}. Free means: almost 0 N.' : 'Now it is the {F:left one}. The bag pulls to the right.'),
  },
  won: ({ first, second, lean, less }) => `The right foot felt only {F:${num(first)} N} when it left the floor, the left one {F:${num(second)} N}. ${less < lean
    ? `The bag had already moved the pressure point: {s:${num(100 * less, 1)} cm} of lean did what took {s:${num(100 * lean, 1)} cm} before.`
    : 'All the rest stood on the other sole, inside its edges.'}`,
});
