import { chance, cross, DEG, defineLesson, during, ease, face, mix, num, tick, track } from '@lesson';
import type { Mood, P, Pen } from '@lesson';
import { bell } from './learn-l8b-stick.ts';

// The rule of the game: six rows of hairs on the pad.
const REST = 3.6, SHARE = 0.8; // N away from the glass without any pull along it, and more for every newton along
const ROW = 4.6; // N along the hairs for a row on clean glass
const GLASS = 19.6; // N
const PULL = 12; // N in the step with the knob

const GREEN = '#7fc48a', DARK = '#5da06b';
/** A gecko from above, nose up. Each foot is given in the picture, because a foot that holds does not move. */
function gecko(p: Pen, x: number, y: number, feet: readonly { at: P; up: number }[], sway: number): void {
  const tail: P[] = Array.from({ length: 14 }, (_, i) => [x - 0.55 * sway * Math.sin(i * 0.33) * (i / 13), y - 1.3 - i * 0.16]);
  tail.forEach(([a, b], i) => p.disc(a, b, 0.34 - i * 0.022, { fill: GREEN, thick: 0.03 }));
  feet.forEach(({ at, up }, i) => {
    const side = i % 2 ? 1 : -1, hip: P = [x + side * 0.5, y + (i < 2 ? 0.95 : -0.95)], knee: P = [(hip[0] + at[0]) / 2 + side * 0.1, (hip[1] + at[1]) / 2 + (i < 2 ? 0.25 : -0.05)];
    p.bar(hip, knee, 0.34, { fill: GREEN });
    p.bar(knee, at, 0.28, { fill: GREEN });
    for (let k = -2; k <= 2; k++) {
      const a = 90 * DEG - side * 25 * DEG + k * 36 * DEG, tip: P = [at[0] + (0.48 - 0.12 * up) * Math.cos(a), at[1] + (0.48 - 0.12 * up) * Math.sin(a)];
      p.line([at, tip], DARK, { width: 0.12 });
      p.disc(...tip, 0.12, { fill: up > 0.3 ? DARK : 'force', thick: 0.02 });
    }
  });
  p.shape(Array.from({ length: 28 }, (_, i): P => { const a = (i / 28) * Math.PI * 2; return [x + 0.72 * Math.cos(a), y + 1.5 * Math.sin(a)]; }), { fill: GREEN });
  p.shape([[x - 0.5, y + 1.3], [x - 0.72, y + 2], [x - 0.3, y + 2.65], [x + 0.3, y + 2.65], [x + 0.72, y + 2], [x + 0.5, y + 1.3]], { fill: GREEN, round: 0.3 });
  for (const side of [-1, 1]) {
    p.disc(x + side * 0.52, y + 2.05, 0.2, { fill: 'white', thick: 0.02 });
    p.disc(x + side * 0.54, y + 2.1, 0.1, { fill: 'graphite', thick: 0 });
  }
  for (const [a, b] of [[0, 0.7], [-0.25, 0.1], [0.25, -0.1], [0, -0.7]]) p.disc(x + a, y + b, 0.12, { fill: DARK, thick: 0 });
}

const HAIR = '#8a7560';
/** One hair from its root to the glass at x = `wall`. `lies` from 0 to 1: how much of it lies flat on the glass. It hangs down. */
function hair(p: Pen, root: P, wall: number, long: number, lies: number, width: number): void {
  const flat = lies * long * 0.5, free = long - flat, dx = Math.min(wall - root[0], free), foot = root[1] - Math.sqrt(Math.max(0, free * free - dx * dx)) * 0.92, x = root[0] + dx;
  const bent: P[] = Array.from({ length: 13 }, (_, i) => {
    const k = i / 12, c: P = lies > 0.02 ? [x, mix(root[1], foot, 0.45)] : [(root[0] + x) / 2, (root[1] + foot) / 2];
    return [(1 - k) ** 2 * root[0] + 2 * k * (1 - k) * c[0] + k * k * x, (1 - k) ** 2 * root[1] + 2 * k * (1 - k) * c[1] + k * k * foot];
  });
  p.line([...bent, [x, foot - flat]], HAIR, { width });
  if (flat > 0.03) p.line([[x + width * 0.3, foot + 0.05], [x + width * 0.3, foot - flat]], 'force', { width: width * 0.9 });
}

/** The pad of the game from the side: black pad, white wrist with a face, rod to the left. `x` is the face that touches. */
function pad(p: Pen, x: number, y: number, mood: Mood, high = 2.6): void {
  p.bleed(() => p.box(x - 7, y, 11, 0.36, { fill: 'steel', round: 0 }));
  p.box(x - 0.95, y, 1.3, high * 0.8, { fill: 'shell', round: 0.2 });
  p.box(x - 0.15, y, 0.3, high, { fill: 'rubber', round: 0.05 });
  face(p, x - 0.98, y + 0.1, 0.85, mood, 0.5);
}

export default defineLesson({
  symbols: {
    P: { name: 'hold', color: 'goal', unit: 'N', digits: 1 },
    P_0: { name: 'a little', unit: 'N', digits: 1 },
    b: { name: 'share', digits: 1 },
    F: { name: 'pull along', color: 'force', unit: 'N', digits: 1 },
  },
  steps: [
    {
      say: 'A gecko runs up a window without glue, suction or claws. Robots copy its {F:toes}, because they stick and come off again in a blink.',
      alt: 'A green gecko climbs a window. Two feet hold on, their toes orange, while the other two let go and step up.',
      seconds: 8, still: 3,
      draw(p, t) {
        p.bleed(() => {
          p.box(0, 0, 40, 40, { fill: '#cfe4f5', round: 0, thick: 0 });
          for (const x of [-4.6, 4.6]) p.box(x, 0, 0.5, 40, { fill: 'wood', round: 0 });
          for (const [x, y] of [[-3.4, 2.6], [2.4, -1.6]]) for (const d of [0, 0.5]) p.line([[x + d, y - 0.9], [x + 1.2 + d, y + 0.9]], 'white', { width: 0.12 });
        });
        // One step a second: feet 0 and 3 go first, then 1 and 2.
        const step = 0.75, beat = t / 1, whole = Math.floor(beat), k = ease(beat - whole, 0.15, 0.85), from = -2.6, y = from + step * 0.5 * (whole + k), stride = (pair: number) => {
          const moves = Math.floor((whole + (pair ? 0 : 1)) / 2), going = whole % 2 === pair;
          return { dy: from + step * ((going && !pair ? moves - 1 : moves) + (going ? k : 0)), up: going ? during(beat - whole, 0.15, 0.85, 0.15) : 0 };
        };
        p.bleed(() => gecko(p, 0, y, [[-1.5, 1.5, 0], [1.5, 1.5, 1], [-1.5, -1.2, 1], [1.5, -1.2, 0]].map(([x, dy, pair]) => ({ at: [x, stride(pair).dy + dy] as P, up: stride(pair).up })), Math.sin(beat * Math.PI)));
      },
    },
    {
      say: 'Very close up, you see tiny hairs. Pull them {F:along} the glass, and they lie down. Now each one touches with its whole side and sticks.',
      alt: 'Under a magnifying glass, hairs reach from a pad to a sheet of glass. First only their tips touch. Then the glass pulls down, the hairs lie flat on it, and long orange patches show where they stick.',
      seconds: 8, still: 5,
      draw(p, t) {
        const k = ease(t, 1.6, 3.8) - ease(t, 6.9, 7.8), wall = 1.6, top: P = [0, 0.1], R = 4.5;
        p.mat();
        p.disc(...top, R + 0.25, { fill: 'graphite' });
        p.disc(...top, R, { fill: 'white', thick: 0 });
        p.window(...top, R, () => {
          p.box(wall + 3, 0, 6, 12, { fill: '#cfe4f5', round: 0, thick: 0 });
          for (let i = -4; i < 5; i++) p.line([[wall + 1.6, i * 1.7 - 0.7 * k], [wall + 2.4, i * 1.7 + 0.8 - 0.7 * k]], 'white', { width: 0.1 });
          for (let i = -4; i < 6; i++) hair(p, [mix(-1.7, -0.7, k), i * 1.05 + 0.4], wall, 3.5, k * 0.4, 0.17);
          p.box(mix(-4.7, -3.7, k), 0, 6, 12, { fill: 'rubber', round: 0, thick: 0 });
        });
        p.text('pad', -2.9, 1.6, { size: 0.6, color: 'white' });
        p.text('glass', 2.95, 1.6, { size: 0.6 });
        p.arrow(2.9, 0.7, 0, -2.2 * k, 'force', { width: 0.36 });
        p.label(k > 0.5 ? 'whole sides stick' : 'only tips touch', 0, -4, k > 0.5 ? 'force' : 'signal', 'down');
      },
    },
    {
      say: 'Pull with 12 N, but turn the pull. {F:Along} the glass, the hairs lie flat and hold. {danger:Away} from it, they stand up and peel off.',
      alt: 'A pad on a window, pulled by a rope. Pulled down along the glass it stays. The more the pull turns away from the glass, the longer the red arrow and the shorter the green limit, until the pad peels off.',
      seconds: 4, still: 2,
      drag: { a: { label: 'Angle to the glass', min: 0, max: 90, value: 80, step: 1, unit: '°', at: ({ a }) => [0.9 - 3.9 * Math.sin(a * DEG), 1.8 - 3.9 * Math.cos(a * DEG)] } },
      numbers: ({ a }) => ({ F: PULL * Math.cos(a * DEG), away: PULL * Math.sin(a * DEG), P_0: REST, b: SHARE, P: REST + SHARE * PULL * Math.cos(a * DEG) }),
      formula: 'P = P_0 + b * F',
      twice: 'Each newton {F:along} the glass adds 0.8 N of {P:hold}. Twice as much along adds twice that.',
      draw(p, t, { a, F, P, away }) {
        const wall = 2.6, holds = away < P, off = holds ? 0 : 0.8 + 0.08 * Math.sin((t / 4) * Math.PI * 2), y = 1.8, x = wall - 0.45 - off, u = 0.27, lies = holds ? 0.25 + 0.5 * Math.cos(a * DEG) : 0;
        p.bleed(() => {
          p.box(wall + 10, 0, 20, 40, { fill: '#cfe4f5', round: 0 });
          for (const s of [-3, 3]) p.line([[wall + 1, s], [wall + 2.2, s + 1.6]], 'white', { width: 0.12 });
        });
        for (let i = 0; i < 6; i++) hair(p, [x - 0.05, y + 1.35 - i * 0.44], wall, holds ? 0.95 : 0.62, lies, 0.08);
        p.box(x - 0.15, y, 0.3, 2.9, { fill: 'rubber', round: 0.05 });
        p.box(x - 0.8, y, 1, 2.2, { fill: 'shell', round: 0.2 });
        face(p, x - 0.8, y + 0.4, 0.75, holds ? 'happy' : 'worried', 0.5);
        const hook: P = [x - 1.2, y], tip: P = [0.9 - 3.9 * Math.sin(a * DEG), y - 3.9 * Math.cos(a * DEG)];
        p.line([hook, tip], 'graphite', { width: 0.12 });
        p.arrow(wall + 0.7, y, 0, -F * u, 'force', { width: 0.32 });
        p.label(`along ${num(F, 1)} N`, wall + 0.9, y - F * u, 'force', 'down');
        // What pulls away, against what the hairs hold.
        const low = -4.2, x0 = wall - 0.1;
        p.box(x0 - (P * u) / 2, low, P * u, 0.55, { fill: 'goal', round: 0.05, thick: 0.03 });
        p.arrow(x0, low + 0.8, -away * u, 0, 'danger', { width: 0.32 });
        p.label(`away ${num(away, 1)} N`, x0, low + 0.8, 'danger', 'right');
        p.label(`hold ${num(P, 1)} N`, x0, low, 'goal', 'right');
        p.label(holds ? 'sticks' : 'peels off', -3.6, 4.2, holds ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'Hairs need clean, smooth glass, because on dust they only grab the dust. The clean pane hangs, the dusty one slides down.',
      alt: 'Two pads hold a pane of glass. On the clean pane all six rows of hairs are green, and the pane stays up. On the other one three rows sit on dust and are red, and the pane slides off.',
      seconds: 7, still: 4,
      draw(p, t) {
        p.floor(-3.9);
        [0, 3].forEach((dirty, side) => {
          const x = side ? 3.1 : -2.7, y = 1.2 + 0.7 * ease(t, 0.6, 1.8), slide = dirty ? Math.min(2.55, 0.9 * Math.max(0, t - 1.9) ** 1.6) : 0, rise = 0.7 * ease(t, 0.6, 1.8), base = -2.4 + rise - slide, tall = 5.4, mood = t < 2.1 ? 'calm' : dirty ? 'worried' : 'happy';
          p.box(x + 0.35, base + tall / 2, 0.7, tall, { fill: '#cfe4f5', round: 0.04 });
          p.line([[x + 0.35, base + 3.4], [x + 0.35, base + 4.8]], 'white', { width: 0.12 });
          if (dirty) for (let i = 0; i < 46; i++) p.disc(x - 0.06 + 0.12 * chance(i, 5), base + 0.15 + 3.3 * chance(i, 6), 0.06 + 0.07 * chance(i, 7), { fill: '#a08a68', thick: 0 });
          p.box(x - 1.45, y, 1.5, 2.2, { fill: 'shell', round: 0.2 });
          p.box(x - 0.5, y, 0.35, 2.9, { fill: 'rubber', round: 0.05 });
          face(p, x - 1.5, y, 1, mood, 0.5);
          for (let i = 0; i < 6; i++) {
            const row = y + 1.2 - i * 0.48, bad = dirty > 0 && row < base + slide + 3.45; // the dust stays on the hairs
            hair(p, [x - 0.33, row], x - 0.05, 0.46, bad ? 0 : 0.6, 0.08);
            p.box(x - 0.5, row, 0.28, 0.26, { fill: bad ? 'danger' : 'goal', round: 0.05, thick: 0 });
          }
          p.arrow(x + 1.1, base + 3, 0, -GLASS * 0.07, 'force', { width: 0.3 });
          p.label('glass 20 N', x + 1.1, base + 1.6, 'force', 'down');
          p.label(dirty ? `dusty: ${num(3.3 * ROW)} N` : `clean: ${num(6 * ROW)} N`, x - 0.9, 3.4, dirty ? 'danger' : 'goal', 'up');
          if (dirty) cross(p, x - 1.2, -1.2, t - 3.6, 0.5);
          else tick(p, x - 1.2, -1.2, t - 3.6, 0.5);
        });
      },
    },
    {
      say: 'In space there is no air for a cup, but a gecko pad works. When you play, ask where the glass is clean and {F:which way} to pull.',
      alt: 'Between stars drifts a solar panel. A suction cup touches it and comes away with nothing. A gecko pad touches it, pulls along it, and tows it away.',
      seconds: 10, still: 8,
      draw(p, t) {
        const second = t >= 4.4, s = second ? t - 4.4 : t, touch = second ? 1.2 : 1.1, wall = 1.2, x = track(s, [[0, -5], [touch, 0], [touch + 1, 0], [touch + 2.2, second ? 0 : -5], [6, second ? 0 : -5]]), tow = second ? 2.1 * ease(s, touch + 0.9, touch + 3.6) : 0;
        p.bleed(() => {
          p.box(0, 0, 60, 60, { fill: '#1b2240', round: 0, thick: 0 });
          for (let i = 0; i < 60; i++) p.disc(-9 + 18 * chance(i, 2), -9 + 18 * chance(i, 3), 0.03 + 0.05 * chance(i, 4), { fill: 'white', thick: 0 });
        });
        p.at(wall, -0.6 + tow + 0.12 * Math.sin(t * 0.9) * (1 - ease(s, touch - 0.2, touch) * (second ? 1 : 0)), {}, () => {
          p.box(0.3, 0, 0.5, 5, { fill: '#3e63b8', round: 0.05 });
          for (let i = -2; i <= 2; i++) p.line([[0.08, i * 0.95], [0.52, i * 0.95]], '#a8c8e8', { width: 0.06 });
          p.box(1.5, 0, 1.9, 1.7, { fill: 'brass', round: 0.15 });
          p.box(2.9, 0, 0.9, 0.35, { fill: 'steel', round: 0.05 });
          p.disc(3.5, 0, 0.55, { fill: 'shell' });
        });
        p.bleed(() => {
          if (second) {
            const y = -0.6 + tow;
            pad(p, wall + 0.05 + x, y, s > touch + 1 ? 'happy' : 'calm');
            if (s > touch) p.arrow(wall - 0.8, y + 1.5, 0, 1.5 * ease(s, touch + 0.4, touch + 0.9), 'force', { width: 0.34 });
          } else {
            const mood = s > touch + 0.4 ? 'worried' : 'calm';
            p.box(wall - 7.5 + x, -0.6, 11, 0.36, { fill: 'steel', round: 0 });
            p.box(wall - 2 + x, -0.6, 1.4, 1.9, { fill: 'shell', round: 0.2 });
            face(p, wall - 2 + x, -0.5, 0.9, mood, 0.5);
            p.at(wall + 0.05 + x, -0.6, { turn: 90 * DEG }, () => bell(p, 0, 0, 1.2));
          }
        });
        if (second) tick(p, -4, 3.6, s - touch - 2.4, 0.6);
        else cross(p, -4, 3.6, s - touch - 0.8, 0.6);
      },
    },
  ],
  live: { formula: 'P = P_0 + b * F', say: ({ clean, weight }) => (weight > 0 ? `${num(clean)} of 6 rows stick to clean glass. It weighs ${num(weight)} N.` : '') },
  won: ({ carried, held }) => `In the air the glass pulled {F:${num(carried)} N} along the hairs, so they could hold {P:${num(held)} N} against peeling. In the rack that pull was gone, and the pad came off by itself.`,
});
