import { clamp, cross, DEG, defineLesson, during, ease, face, limb, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const F = 30, REACH = 0.36; // N and m: the parcel of the game, and how far out it is held
const FLOOR = -4.2;

interface Look { size: number; mood?: 'happy' | 'calm' | 'worried' | 'dizzy'; inside?: () => void }
/** The arm of the game from the side: `size` units for one metre, angle `a` above level. */
function station(p: Pen, [x, y]: P, a: number, { size, mood = 'calm', inside }: Look): void {
  const s = size / 10;
  p.box(x, FLOOR + 0.15, 2.4 * s, 0.3, { fill: 'graphite', round: 0.1 });
  p.box(x, (FLOOR + y) / 2, 0.7 * s, y - FLOOR, { fill: 'steel', round: 0.05 });
  p.box(x, y - 0.55 * s, 1.9 * s, 2.7 * s, { fill: 'shell', round: 0.25 * s });
  face(p, x, y - 1.2 * s, 1.35 * s, mood);
  p.at(x, y, { turn: a, scale: s }, () => {
    p.bar([0, 0], [2.2, 0], 0.55, { fill: 'shell' });
    p.box(2.15, 0, 0.3, 1.4, { fill: 'graphite', round: 0.06 });
    p.box(3.6, 0, 2.8, 2.2, { fill: 'card', round: 0.12 });
    if (inside) inside();
    else p.text('30 N', 3.6, 0, { size: 0.75 });
    p.disc(0, 0, 0.62, { fill: 'graphite' });
    p.disc(0, 0, 0.26, { fill: 'steel', thick: 0 });
  });
}

/** A point of the parcel: `out` metres along the arm, `up` metres across it. */
const on = ([x, y]: P, a: number, size: number, out = REACH, up = 0): [number, number] =>
  [x + size * (out * Math.cos(a) - up * Math.sin(a)), y + size * (out * Math.sin(a) + up * Math.cos(a))];

/** The motor's twist: 10 N·m is a third of a turn. */
const twist = (p: Pen, at: P, r: number, torque: number) => p.twist(...at, r, 20 * DEG, torque * 12 * DEG, 'torque', { width: 0.3 });

/** The angle after `t` seconds of an arm that always gets the torque for the level pose. */
function runaway(t: number, from: number): number {
  let a = from;
  for (let i = 0; i < t / 0.02 && a < 178 * DEG; i++) a += (0.02 * F * REACH * (1 - Math.cos(a))) / 4;
  return a;
}

const S: P = [-2.9, -0.3], LEFT: P = [-2.35, -0.9], RIGHT: P = [2.35, -0.9];

export default defineLesson({
  symbols: {
    F: { name: 'weight', color: 'force', unit: 'N' },
    r: { name: 'sideways distance', color: 'signal', unit: 'm', digits: 2 },
    T: { name: 'motor torque', color: 'torque', unit: 'N·m', digits: 1 },
  },
  steps: [
    {
      say: 'To teach a robot arm by hand, you must be able to move it with ease. This one stays where you leave it, as if the parcel had no weight.',
      alt: 'A hand pushes a robot arm with a parcel up, lets go, and pushes it down again. Each time the arm stays where it was left.',
      seconds: 8,
      still: 3.4,
      draw(p, t) {
        const a = track(t, [[1, -12], [2.6, 38], [4.6, 38], [6.2, -12]]) * DEG, up = t < 4;
        p.floor(FLOOR);
        station(p, S, a, { size: 10, mood: 'happy' });
        // The finger pushes from below, then from above, and is away in between.
        const touch = up ? ease(t, 0.3, 1) - ease(t, 2.7, 3.2) : ease(t, 4, 4.6) - ease(t, 6.3, 6.8);
        const [x, y] = on(S, a, 10, 0.44, up ? -0.135 : 0.135), away = (1 - touch) * 1.4;
        const hand: P = [x + 0.8 * away, y + (up ? -away : away)];
        p.bleed(() => limb(p, [6.6, up ? -3.4 : 4], hand, { link: 2.6, width: 0.6, bend: up ? 1 : -1 }));
        const free = during(t, 3, 4.2) + during(t, 6.6, 7.9);
        p.fade(free, () => p.label('hands off: it floats', 1.2, -3.1, 'goal', 'down'));
      },
    },
    {
      say: '{F:Gravity} pulls straight down, so only the {r:sideways distance} counts. Lift the arm, and the motor needs less {T:torque}.',
      alt: 'A plumb line hangs from the parcel down to a ruler. When the arm is lifted, the line comes closer to the shoulder and the violet arrow of the motor shrinks.',
      drag: { a: { label: 'Arm angle', min: -30, max: 90, value: -10, step: 1, unit: '°', at: ({ a }) => on(S, a * DEG, 10) } },
      numbers({ a }) {
        const r = REACH * Math.cos(a * DEG);
        return { F, r, T: F * r };
      },
      formula: 'F * r = T',
      twice: 'Half the {r:distance}: half the {T:torque}. Straight up, the motor can rest.',
      draw(p, t, { a, r, T }) {
        const [x, y] = on(S, a * DEG, 10), low = -3.45;
        p.floor(FLOOR);
        station(p, S, a * DEG, { size: 10, inside: () => {} });
        p.line([[x, y], [x, low - 0.25]], 'player', { width: 0.08 });
        p.arrow(x, y - 0.4, 0, -1.7 - 0.08 * Math.sin(t * 4), 'force', { width: 0.32 });
        p.label(`${F} N`, x, y - 1.6, 'force', 'right');
        twist(p, S, 1.35, T);
        p.label(`${num(T, 1)} N·m`, S[0] - 1.1, S[1] + 1.2, 'torque', 'up');
        if (r > 0.02) p.measure([S[0], low], [x, low], `${num(r, 2)} m`, 'signal', { side: 'down' });
      },
    },
    {
      say: 'The {danger:same torque} in every pose is right for a level arm, but far too much for a lifted one. {goal:Weight times distance} always fits.',
      alt: 'Two arms are lifted side by side. The left motor keeps its torque and the arm flips over backwards. The right motor gives less and less, and its arm stays.',
      seconds: 9,
      still: 5.6,
      draw(p, t) {
        const lift = 50 * DEG * ease(t, 1.2, 2.6), free = Math.max(0, t - 2.9), wild = free > 0 ? runaway(free, lift) : lift;
        p.floor(FLOOR);
        for (const [at, a, right] of [[LEFT, wild, false], [RIGHT, lift, true]] as const) {
          const torque = F * REACH * (right ? Math.cos(a) : 1), gone = !right && a > 100 * DEG;
          station(p, at, a, { size: 6.6, mood: gone ? 'dizzy' : right && t > 3.5 ? 'happy' : 'calm' });
          const push = during(t, 0.7, 2.9);
          if (push > 0.02) p.fade(push, () => {
            const [x, y] = on(at, a, 6.6, 0.45, -0.13);
            p.bleed(() => limb(p, [x + 0.9, FLOOR - 7], [x, y], { link: 4, width: 0.36 }));
          });
          twist(p, at, 0.95, torque);
          p.label(`${num(torque, 1)} N·m`, at[0], at[1] - 1.9, 'torque', 'down');
          p.label(right ? 'weight × distance' : 'same torque', at[0], 4.6, right ? 'goal' : 'danger', 'down');
        }
        cross(p, LEFT[0], 2.9, t - 5.2, 0.55);
        tick(p, RIGHT[0], 3.2, t - 5.2, 0.55);
      },
    },
    {
      say: 'A robot must guess where the weight sits in its load. A {player:wrong guess} can fit in one pose. Turn the arm, and the mistake shows.',
      alt: 'A parcel hides a ball. The yellow mark sits right below it, so both plumb lines agree while the arm is level. When the arm turns up, the lines part and the arm drifts.',
      seconds: 9,
      still: 5.6,
      draw(p, t) {
        const base: P = [-2.4, -0.7], out = 0.42, turned = 62 * ease(t, 2.2, 4.4), a = (turned + 11 * clamp((t - 5) / 3.6)) * DEG;
        const ball = on(base, a, 10, out, 0.06), mark = on(base, a, 10, out, -0.06), low = -3.6;
        p.floor(FLOOR);
        station(p, base, a, {
          size: 10, mood: t > 5.4 ? 'dizzy' : 'calm',
          inside: () => {
            p.fade(0.35 + 0.3 * Math.sin(t * 3) ** 2, () => p.disc(10 * out, 0.6, 0.4, { fill: 'iron' }));
            p.disc(10 * out, -0.6, 0.34, { fill: 'player' });
          },
        });
        p.line([ball, [ball[0], low]], 'signal', { width: 0.07, dash: true });
        p.line([mark, [mark[0], low]], 'player', { width: 0.09 });
        const gap = mark[0] - ball[0];
        if (gap > 0.35) p.line([[ball[0], low], [mark[0], low]], 'danger', { width: 0.2 });
        p.label('hidden ball', ...ball, 'signal', a > 0.5 ? 'left' : 'up');
        p.label('guess', ...mark, 'player', a > 0.5 ? 'right' : 'down');
        if (t < 2.2) p.label('one line: it floats', mark[0], low + 0.5, 'goal', 'right');
        else if (t > 4.6) p.label('too much torque: it rises', mark[0], low + 0.6, 'danger', 'right');
        if (t > 5) p.twist(...base, 3, a + 35 * DEG, 16 * DEG, 'velocity', { width: 0.24 });
      },
    },
  ],
  live: {
    formula: 'F * r = T',
    say: ({ moving, need, T }) => (moving < 0.5 ? 'Your mark says how much the motor gives.'
      : Math.abs(need) > Math.abs(T) ? 'It sinks: the motor gives too little {T:torque}.' : 'It rises: the motor gives too much {T:torque}.'),
  },
  won: ({ first, second }) => `Your marks were ${num(100 * first)} and ${num(100 * second)} cm off. That close, {F:weight} times {r:sideways distance} fits in every pose, and the arm floats.`,
});
