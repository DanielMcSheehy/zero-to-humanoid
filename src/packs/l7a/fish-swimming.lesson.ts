import { axes, chance, clamp, cross, DEG, defineLesson, ease, face, mix, num, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';

// The fish of the game in still water, for every setting of its fin from 1 to 10 in halves: how fast it swims in cm/s, and how far the fin bends in degrees.
const SLOW = {
  beat: 2, v: [15, 24, 32, 35, 34, 31, 28, 26, 24, 22, 21, 20, 19, 19, 18, 18, 17, 17, 17],
  bend: [44, 45, 43, 39, 32, 26, 21, 17, 14, 11, 10, 8, 7, 6, 5, 5, 4, 4, 3],
};
const QUICK = {
  beat: 5, v: [20, 27, 36, 47, 58, 69, 77, 84, 89, 92, 92, 91, 89, 87, 84, 81, 78, 75, 72],
  bend: [53, 47, 49, 50, 50, 50, 49, 47, 45, 43, 40, 37, 34, 31, 28, 25, 23, 21, 19],
};
/** A value of such a row between its halves. */
function look(row: readonly number[], s: number): number {
  const at = clamp((s - 1) * 2, 0, 18), i = Math.min(17, Math.floor(at));
  return mix(row[i], row[i + 1], at - i);
}
const stiffness = (s: number) => 0.006 * s * s; // N·m/rad, as in the game
const SWING = 35 * DEG, PALE = [0xf7, 0xc3, 0xc0], DARK = [0x8f, 0x2f, 0x4f];
/** A stiffer fin is darker, as in the game. */
const finColor = (s: number) => `#${PALE.map((c, i) => Math.round(mix(c, DARK[i], (s - 1) / 9)).toString(16).padStart(2, '0')).join('')}`;

interface Swim { x: number; y: number; size: number; beats: number; bend: number; s: number; mood?: 'happy' | 'calm' | 'worried' | 'dizzy'; muscle?: number }
/** Where the tail is after so many beats: angles of the stalk and of the fin, and the middle of the fin. Seen from above, nose to the right. */
function tail({ x, y, size, beats, bend }: Swim): { stalk: number; fin: number; root: P; middle: P; tip: P; fast: number } {
  // The fin lags behind: it bends most while the tail swings fastest.
  const stalk = SWING * Math.sin(beats * TAU), fast = Math.cos(beats * TAU), fin = stalk - bend * DEG * fast;
  const from: P = [x - 0.09 * size, y], root: P = [from[0] - 0.07 * size * Math.cos(stalk), from[1] - 0.07 * size * Math.sin(stalk)];
  const on = (r: number): P => [root[0] - r * size * Math.cos(fin), root[1] - r * size * Math.sin(fin)];
  return { stalk, fin, root, middle: on(0.05), tip: on(0.1), fast };
}
function fish(p: Pen, swim: Swim): void {
  const { x, y, size, s, mood = 'calm', muscle } = swim, { stalk, fin, root } = tail(swim), oval = (rx: number, ry: number, ox = 0): P[] => Array.from({ length: 28 }, (_, i): P => [ox + rx * Math.cos((i * TAU) / 28), ry * Math.sin((i * TAU) / 28)]);
  p.at(...root, { turn: fin, scale: size }, () => p.shape([[0.008, 0.007], [-0.05, 0.0075], [-0.1, 0.002], [-0.1, -0.002], [-0.05, -0.0075], [0.008, -0.007]], { fill: finColor(s), thick: 0.003 }));
  p.at(x - 0.09 * size, y, { turn: stalk, scale: size }, () => {
    p.shape([[0.03, 0.022], [-0.035, 0.015], [-0.076, 0.006], [-0.076, -0.006], [-0.035, -0.015], [0.03, -0.022]], { fill: 'sky', thick: 0.004 });
    if (muscle !== undefined) for (const side of [-1, 1]) p.bar([0.018, side * 0.0125], [-0.06, side * 0.0055], mix(0.004, 0.011, muscle), { fill: finColor(mix(2, 9, muscle)), thick: 0.001 });
  });
  p.at(x, y, { scale: size }, () => {
    for (const side of [-1, 1]) p.shape([[0.05, side * 0.02], [0.0, side * 0.075], [-0.02, side * 0.07], [0.005, side * 0.02]], { fill: 'mint', thick: 0.003 });
    p.shape(oval(0.115, 0.036), { fill: 'sky', thick: 0.005 });
    face(p, 0.062, 0, 0.055, mood, 0.4);
  });
}
/** Puffs of water that the fin has thrown so far: straight off its broad side, and carried away by the stream. */
function wake(p: Pen, swim: Swim, t: number, rate: number, stream: number, throwing = 1): void {
  const every = 0.09;
  for (let i = Math.floor(t / every); i >= Math.max(0, Math.floor((t - 1.5) / every)); i--) {
    const born = i * every, age = t - born, { fin, middle, fast } = tail({ ...swim, beats: born * rate }), way = Math.sign(fast), hard = Math.abs(fast) * throwing;
    if (hard < 0.25) continue;
    // Thrown to the side that the fin moves to, off its broad side.
    const run = 2.7 * hard * (1 - Math.exp(-1.8 * age)), dx = Math.sin(fin) * way, dy = -Math.cos(fin) * way;
    p.bleed(() => p.fade(0.9 * (1 - age / 1.5), () => p.disc(middle[0] + dx * run - stream * age, middle[1] + dy * run, 0.13 + 0.1 * age, { fill: 'white', thick: 0 })));
  }
}
/** Where the fin throws the water right now. */
function throws(p: Pen, swim: Swim, long: number): void {
  const { fin, middle, fast } = tail(swim), dx = Math.sin(fin) * fast, dy = -Math.cos(fin) * fast;
  if (Math.abs(fast) > 0.3) p.arrow(middle[0] + 0.25 * dx, middle[1] + 0.25 * dy, dx * long, dy * long, 'white', { width: 0.24 });
}
/** Water from above, with floating bits that stream past the fish. */
function river(p: Pen, run: number, { y = 0, high = 14, seed = 1, fill = '#a8c8e8' } = {}): void {
  p.bleed(() => {
    p.box(0, y, 14, high, { fill, round: 0, thick: 0 });
    for (let i = 0; i < 30; i++) {
      const x = ((((chance(i, seed) * 13 - run) % 13) + 13) % 13) - 6.5;
      p.disc(x, y + (chance(i + 50, seed) - 0.5) * (high - 0.4), 0.045, { fill: 'white', thick: 0 });
    }
  });
}

export default defineLesson({
  symbols: {
    T: { name: 'twist by the water', color: 'torque', unit: 'mN·m', times: 1000 },
    k: { name: 'stiffness', color: 'player', unit: 'mN·m/°', times: 1000 * DEG, digits: 2 },
    b: { name: 'bend', color: 'signal', unit: '°', times: 1 / DEG },
  },

  steps: [
    {
      say: 'A robot tuna swims without a propeller. A stiff board throws the water to the {danger:sides}. A fin that bends throws it {goal:back}, and that pushes.',
      alt: 'Two robot fish from above. The upper one has a stiff fin: white puffs fly to both sides and it hardly moves. The lower one has a fin that bends: the puffs fly backwards and it swims fast.',
      seconds: 9,
      still: 5.9,
      draw(p, t) {
        const rate = 0.55;
        for (const [y, s, bend, v] of [[2.5, 10, 3, 17], [-2.5, 2.5, 39, 35]] as const) {
          const swim: Swim = { x: 1.6, y, size: 19, beats: t * rate, bend, s, mood: v > 20 ? 'happy' : 'worried' }, stream = v / 30;
          river(p, t * stream, { y: 1.4 * y, high: 6.94, seed: s });
          wake(p, swim, t, rate, stream);
          fish(p, swim);
          throws(p, swim, 1.7);
          p.label(v > 20 ? 'bends: water goes back' : 'stiff: water goes sideways', -2.7, y + 1.75, v > 20 ? 'goal' : 'danger', 'up');
          p.arrow(4.1, y, v / 24, 0, 'velocity', { width: 0.3 });
        }
      },
    },
    {
      say: 'Should the fin be as soft as possible? Try it. If it is too {signal:soft}, it folds flat, and the water just slips past.',
      alt: 'A robot fish from above. The player sets how stiff its fin is. Stiff, the fin stays straight. Very soft, it folds flat. In between, it bends by about 40 degrees and the fish is fastest.',
      seconds: 9,
      still: 5.9,
      drag: { s: { label: 'Fin: soft to stiff', min: 1, max: 10, value: 10, step: 0.5, text: (v) => String(v), at: ({ s }) => [mix(-3.6, 3.6, (s - 1) / 9), -4] } },
      numbers: ({ s }) => ({ v: look(SLOW.v, s), bend: look(SLOW.bend, s) }),
      draw(p, t, { s, v, bend }) {
        const rate = 0.55, swim: Swim = { x: 1, y: 0.6, size: 27, beats: t * rate, bend, s, mood: v > 32 ? 'happy' : v > 25 ? 'calm' : 'worried' }, stream = v / 20;
        river(p, t * stream);
        wake(p, swim, t, rate, stream, s < 2 ? 0.55 : 1);
        fish(p, swim);
        throws(p, swim, s < 2 ? 1 : 2);
        p.arrow(-1.9, 3.7, v / 8, 0, 'velocity', { width: 0.36 });
        p.label(`${num(v)} cm/s`, -2, 3.7, 'velocity', 'left');
        p.label(s < 2 ? 'folds flat' : v > 32 ? 'throws it back' : `bends only ${num(bend)}°`, -3.1, -1.7, v > 32 ? 'goal' : 'danger', 'down');
        p.line([[-3.6, -4], [3.6, -4]], 'white', { width: 0.2 });
        p.label('soft', -4.1, -4, 'signal', 'left');
        p.label('stiff', 4.1, -4, 'signal', 'right');
      },
    },
    {
      say: 'Now beat {velocity:faster}. The hill moves: the fin that was best for slow beats folds up, and a stiffer one wins.',
      alt: 'A graph of swimming speed over the stiffness of the fin. For slow beats it is a low hill at the soft side. For quick beats it is a high hill further to the stiff side.',
      seconds: 9,
      still: 7.6,
      draw(p, t) {
        p.mat();
        const graph = axes(p, { x: 0, y: -0.2, w: 11.4, h: 9, from: [1, 0], to: [10, 104], names: ['soft to stiff', 'swims, cm/s'], marksY: [50, 100] });
        const slow = (s: number) => look(SLOW.v, s), quick = (s: number) => look(QUICK.v, s), first = 1 + 9 * ease(t, 0.3, 2.6), second = 1 + 9 * ease(t, 3.6, 6.2);
        graph.under(slow, 'signal', 0.16, 1, first);
        graph.curve(slow, 'signal', { until: first, width: 0.14 });
        if (second > 1) {
          graph.under(quick, 'velocity', 0.14, 1, second);
          graph.curve(quick, 'velocity', { until: second, width: 0.14 });
        }
        if (t > 2.6) {
          graph.dot(2.6, slow(2.6), 'goal', 0.24);
          p.label('best', ...graph.at(2.6, slow(2.6)), 'goal', 'down');
          p.label('slow beats', ...graph.at(8, slow(8)), 'signal', 'down');
        }
        if (t > 6.2) {
          graph.dot(5.8, quick(5.8), 'goal', 0.24);
          p.label('best', ...graph.at(5.8, quick(5.8)), 'goal', 'down');
          p.label('quick beats', ...graph.at(8.4, quick(8.4)), 'velocity', 'down');
          p.arrow(...graph.at(3, 42), graph.at(5.3, 0)[0] - graph.at(3, 0)[0], graph.at(0, 80)[1] - graph.at(0, 42)[1], 'goal', { width: 0.24 });
        }
      },
    },
    {
      say: 'The water {T:twists} the fin, and the fin springs back. Quick beats twist harder, so only a {k:stiffer} fin still {b:bends} right.',
      alt: 'The tail from above in three pictures. Slow beats bend the soft fin by 39 degrees. Quick beats fold the same fin flat. A fin that is almost six times as stiff bends by 40 degrees again.',
      seconds: 12,
      still: 10.4,
      formula: 'T = k * b',
      twice: 'Twice as quick: about four times the {T:twist}. For the same {b:bend}: four times the {k:stiffness}.',
      numbers: (_, t) => {
        const s = t < 8 ? 2.5 : 6, b = (t < 4 ? look(SLOW.bend, s) : look(QUICK.bend, s)) * DEG, k = stiffness(s);
        return { k, b, T: k * b };
      },
      draw(p, t, { b, T }) {
        const quick = t >= 4, stiff = t >= 8, s = stiff ? 6 : 2.5, since = t % 4, rate = quick ? 1.5 : 0.6;
        // Held for a moment where the fin bends most, to look at the angle.
        const beats = since < 1.6 ? since * rate : Math.ceil(1.6 * rate), swim: Swim = { x: 3, y: 0.7, size: 31, beats, bend: b / DEG, s }, { root, fin, stalk } = tail(swim), held = since >= 1.6;
        river(p, t * 1.2);
        p.bleed(() => fish(p, swim));
        if (held) {
          const back: P = [root[0] - 3.6 * Math.cos(stalk), root[1] - 3.6 * Math.sin(stalk)];
          p.line([root, back], 'signal', { width: 0.07, dash: true });
          p.arc(...root, 2.7, Math.PI + fin, Math.PI + stalk, 'signal', { width: 0.12 });
          p.twist(...root, 1.35, Math.PI + 60 * DEG, -T * 32 - 0.35, 'torque', { width: 0.3 });
          p.label(`bends ${num(b / DEG)}°`, root[0] - 2.8, root[1] - 0.1, 'signal', 'down');
          p.label(`${num(1000 * T)} mN·m`, root[0] + 0.4, root[1] - 1.6, 'torque', 'down');
        }
        p.disc(...root, 0.22, { fill: 'player', thick: 0.05 });
        p.label(!quick ? '1. slow beats, soft fin' : stiff ? '3. quick beats, stiff fin' : '2. quick beats, soft fin', -1.6, 4, quick && !stiff ? 'danger' : 'goal', 'up');
        if (held && quick && !stiff) p.label('folds, water slips past', -2.4, -3.6, 'danger', 'down');
        if (held) (quick && !stiff ? cross : tick)(p, 4.4, 4, since - 1.6, 0.55);
      },
    },
    {
      say: 'Real fish tense their tail muscles for a sprint, and robot tuna copy them. In the game, watch how far the fin {b:bends}.',
      alt: 'A robot fish with two muscles along its tail. While it cruises, they are thin and pale. When it sprints, they get thick and dark, the fin stiffens, and the water rushes past.',
      seconds: 10,
      still: 7.5,
      draw(p, t) {
        const quick = ease(t, 4, 5) - ease(t, 9.2, 10), rate = mix(0.5, 1.25, quick), s = mix(2.5, 6, quick);
        // The beats so far, and the way through the water, with the change in between.
        const eased = (from: number) => { let sum = 0; for (let u = from; u < t; u += 0.05) sum += (ease(u, 4, 5) - ease(u, 9.2, 10)) * 0.05; return sum; };
        const more = eased(0), beats = 0.5 * t + 0.75 * more, run = 1.2 * t + 2.6 * more, bend = mix(39, 40, quick);
        const swim: Swim = { x: 1.5, y: 0.3, size: 28, beats, bend, s, mood: quick > 0.5 ? 'happy' : 'calm', muscle: quick };
        river(p, run);
        wake(p, { ...swim }, t, rate, 0.8 + 1.6 * quick);
        fish(p, swim);
        p.arrow(-1.5, 3.6, 1.35 + 2.2 * quick, 0, 'velocity', { width: 0.34 });
        p.label(quick > 0.5 ? 'sprint' : 'cruise', -1.7, 3.6, 'velocity', 'left');
        const [mx, my] = [1.5 - 0.09 * 28 - 0.6, 0.3];
        p.label(quick > 0.5 ? 'muscles tense: stiff tail' : 'muscles relaxed: soft tail', mx, my - 2.3, quick > 0.5 ? 'goal' : 'signal', 'down');
      },
    },
  ],

  live: {
    formula: 'T = k * b',
    every: 0.3,
    say: ({ f }) => (f > 3 ? 'Quick beats: the water twists hard.' : 'Slow beats: the water twists gently.'),
  },
  won: ({ sneak, sprint, soft, hard }) => `Sneaking, your fin bent {b:${num(sneak)}°}. In the rapids the water twisted harder, so you made it ${num(hard / soft, 1)} times as {k:stiff}, and it still bent only {b:${num(sprint)}°}.`,
});
