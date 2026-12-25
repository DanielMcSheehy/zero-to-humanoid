import { DEG, crate, cross, defineLesson, during, ease, face, mix, motor, num, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { link, meet } from './l8a-parallel-lesson.ts';

// The arm of the game, in metres. The shoulder is the origin here.
const UPPER = 0.38, FORE = 0.36, EAR = 0.09, PAD = 0.11, PEEL = 25 * DEG; // the pad loses a box that tips more
const U = 10.2, FLOOR = -4.3;
const S: P = [-3.7, -0.9]; // the shoulder in the picture
const along = (a: number, r: number): P => [r * Math.cos(a), r * Math.sin(a)];
const plus = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
/** Angles of upper arm and forearm that bring the wrist to x, y metres from the shoulder. */
function solve(x: number, y: number): [number, number] {
  const knee = meet([0, 0], [x, y], UPPER, FORE);
  return [Math.atan2(knee[1], knee[0]), Math.atan2(y - knee[1], x - knee[0])];
}
const HOME = solve(0.34, 0.07); // where the pad is level without rods

interface Look { rods?: boolean; tilt?: number; box?: boolean; pad?: 'mint' | 'player' }
/** The arm from the side. With rods the pad stays level; without them it keeps its angle to the forearm. */
function pallet(p: Pen, upper: number, fore: number, { rods = true, tilt = rods ? 0 : fore - HOME[1], box = true, pad = 'mint' }: Look = {}): { knee: P; wrist: P; box: P } {
  const knee = plus(S, along(upper, UPPER * U)), wrist = plus(knee, along(fore, FORE * U)), e = EAR * U;
  p.box(S[0], (S[1] + FLOOR) / 2 - 0.1, 1.5, S[1] - FLOOR + 0.2, { fill: 'shell', round: 0.25 });
  face(p, S[0], (S[1] + FLOOR) / 2 - 0.1, 1);
  if (rods) {
    const left: P = [-e, 0], up: P = [0, e];
    p.bar(plus(S, left), S, 0.24, { fill: 'iron' });
    link(p, plus(S, left), plus(knee, left), 'brass', 0.22);
    link(p, plus(knee, up), plus(wrist, up), 'brass', 0.22);
    p.shape([plus(knee, left), plus(knee, up), knee], { fill: 'brass', round: 0.1 });
  }
  link(p, S, knee, 'sky', 0.52);
  link(p, knee, wrist, 'sky', 0.42);
  motor(p, ...S, 0.5, upper);
  p.at(...wrist, { turn: tilt }, () => {
    if (rods) p.bar([0, 0], [0, e], 0.2, { fill: pad });
    p.box(0, -0.45, 0.26, 0.9, { fill: 'graphite' });
    p.disc(0, 0, 0.24, { fill: 'graphite' });
    p.box(0, -PAD * U + 0.1, 1.3, 0.24, { fill: pad });
    if (box) crate(p, 0, -PAD * U - 0.66, 1.24, '8 kg');
  });
  return { knee, wrist, box: [wrist[0] + (PAD * U + 0.66) * Math.sin(tilt), wrist[1] - (PAD * U + 0.66) * Math.cos(tilt)] };
}
const deg = (a: number) => `${num(a / DEG)}°`;
const PLATE = 3.4, BAR = 3.9; // the parallelogram of step 2, in the picture

export default defineLesson({
  symbols: {
    T: { name: 'torque', color: 'torque', unit: 'N·m' },
    m: { name: 'mass at the hand', unit: 'kg', digits: 1 },
    g: { name: 'gravity', unit: 'm/s²', digits: 1 },
    r: { name: 'reach', color: 'signal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'A robot that stacks boxes must hold them level. When this arm reaches out, its stiff wrist tips along, and it loses the {danger:box}.',
      alt: 'An arm holds a box below its stiff wrist. As the arm reaches out and up, the hand tips further and further, until the box slides off and falls.',
      seconds: 8, still: 3.2,
      draw(p, t) {
        const k = ease(t, 0.6, 4.2), [upper, fore] = solve(mix(0.34, 0.68, k), mix(0.07, 0.2, k)), tilt = fore - HOME[1], lost = tilt > PEEL;
        p.floor(FLOOR);
        const { wrist, box } = pallet(p, upper, fore, { rods: false, box: !lost });
        p.twist(...wrist, 1.5, -90 * DEG, Math.min(tilt, 1.4), lost ? 'danger' : 'signal', { width: 0.18 });
        p.label(`tips ${deg(tilt)}`, wrist[0], wrist[1] + 0.4, lost ? 'danger' : 'signal', 'up');
        if (lost) {
          // The moment at which the pad lets go, found on the same track.
          let from = 0.6;
          while (solve(mix(0.34, 0.68, ease(from, 0.6, 4.2)), mix(0.07, 0.2, ease(from, 0.6, 4.2)))[1] - HOME[1] < PEEL) from += 0.02;
          const s = t - from, y = Math.max(FLOOR + 0.62, box[1] - 4 * s * s), landed = y === FLOOR + 0.62;
          crate(p, Math.min(4.6, box[0] - 0.15 + 0.4 * Math.min(s, 1)), y, 1.24, '8 kg', landed ? 0 : PEEL);
          if (landed) cross(p, 1.2, -3.4, s - 0.8, 0.6);
        }
      },
    },
    {
      say: 'Two equal rods side by side help. However they swing, the upper plate stays {goal:parallel} to the lower one. With only one rod, it tips.',
      alt: 'A plate with a cup stands on two equal rods. The rods swing left and right and the plate stays level. Then one rod is gone, the plate tips with the other, and the cup slides off.',
      seconds: 10, still: 2.4,
      rule: 'Four bars, opposite ones equally long: a parallelogram. Opposite sides always stay parallel.',
      draw(p, t) {
        const both = t < 6, swingBy = both ? 32 * DEG * Math.sin((t / 6) * 2 * Math.PI) : 32 * DEG * ease(t, 6.6, 8), a = 90 * DEG - swingBy, foot: P = [0, -3.1], tilt = both ? 0 : -swingBy;
        const top = plus(foot, along(a, BAR)), slip = both ? 0 : ease(t, 7.4, 8.4);
        p.floor(FLOOR);
        p.box(0, -3.6, PLATE + 1.2, 1, { fill: 'graphite' });
        if (both) {
          for (const side of [-1, 1]) link(p, [side * PLATE / 2, foot[1]], [top[0] + side * PLATE / 2, top[1]], 'brass', 0.34);
          p.line([[-5.4, top[1]], [5.4, top[1]]], 'goal', { width: 0.07, dash: true });
        } else link(p, foot, top, 'brass', 0.34);
        p.at(...top, { turn: tilt }, () => {
          p.box(0, 0.15, PLATE + 1.2, 0.36, { fill: 'mint' });
          if (slip < 1) p.at(slip * 2.2, 0.33, {}, () => {
            p.shape([[-0.6, 1.5], [-0.45, 0], [0.45, 0], [0.6, 1.5]], { fill: 'rose', round: 0.1 });
            p.line([[-0.5, 1.3], [0.5, 1.3]], 'white', { width: 0.12 });
          });
        });
        if (both) tick(p, 4.8, 3.9, t - 0.8, 0.6);
        else cross(p, -4.8, 3.9, t - 7.6, 0.6);
        p.label(both ? 'two rods: level' : 'one rod: it tips', -3.6, 3.9, both ? 'goal' : 'danger', both ? 'up' : 'right');
      },
    },
    {
      say: 'Turn both motors. The rods along the arm pass "level" on from the base to the hand. The {danger:red} hand is stiff and has no rods.',
      alt: 'Two yellow knobs swing the upper arm and the forearm. Brass rods run along both arms, and the hand with its box always stays level. A red shadow of a stiff hand tips with the forearm.',
      drag: {
        u: { label: 'Upper arm', min: 48 * DEG, max: 100 * DEG, value: 92 * DEG, step: DEG, unit: '°', times: 1 / DEG, at: ({ u }) => plus(S, along(u, UPPER * U)) },
        f: { label: 'Forearm', min: -50 * DEG, max: 12 * DEG, value: -8 * DEG, step: DEG, unit: '°', times: 1 / DEG, at: ({ u, f }) => plus(S, plus(along(u, UPPER * U), along(f, FORE * U))) },
      },
      draw(p, _, { u, f }) {
        const tilt = f - HOME[1], wrist = plus(S, plus(along(u, UPPER * U), along(f, FORE * U)));
        p.floor(FLOOR);
        p.fade(0.55, () => p.at(...wrist, { turn: tilt }, () => {
          p.box(0, -0.6, 0.26, 1.1, { fill: 'danger', thick: 0 });
          p.box(0, -PAD * U - 0.5, 1.24, 1.5, { fill: 'danger', thick: 0 });
        }));
        const { box } = pallet(p, u, f, { box: true });
        p.label('level: 0°', box[0], box[1] - 0.7, 'goal', 'down');
        p.label(`stiff: ${deg(tilt)}`, 3.6, 4.1, Math.abs(tilt) > PEEL ? 'danger' : 'signal', 'up');
      },
    },
    {
      say: 'A motor in the wrist could keep it level too. But the shoulder would carry its {m:weight} on every trip, and the {r:reach} multiplies it.',
      alt: 'An arm reaches out with a heavy motor in its wrist. The violet arrow around its shoulder grows with the reach. Thin rods in its place need only a small arrow.',
      seconds: 10, still: 4,
      formula: 'T = m * g * r', twice: 'Twice the {r:reach}: twice the {T:torque}. Thin rods weigh little, so they need little.',
      numbers: (_, t) => {
        const r = mix(0.4, 0.7, ease(t % 5, 0.4, 3.6)), m = t < 5 ? 5 : 0.5;
        return { m, g: 9.8, r, T: m * 9.8 * r };
      },
      draw(p, t, { T, r, m }) {
        const wristMotor = t < 5, [upper, fore] = solve(r, 0.12);
        p.floor(FLOOR);
        const { wrist } = pallet(p, upper, fore, { rods: !wristMotor, tilt: 0, box: false });
        if (wristMotor) motor(p, ...wrist, 0.66, 0.4);
        p.arrow(wrist[0], wrist[1] - 1.5, 0, -0.4 * m, 'force', { width: 0.3 });
        p.label(wristMotor ? `motor ${num(m)} kg` : `rods ${num(m, 1)} kg`, wrist[0], wrist[1] + 1, wristMotor ? 'danger' : 'goal', 'up');
        p.twist(...S, 1.25, 80 * DEG, -T * 5.5 * DEG, 'torque', { width: 0.3 });
        p.label(`${num(T)} N·m`, S[0] + 1.7, S[1] - 0.5, 'torque', 'right');
        p.measure([S[0], FLOOR + 0.5], [wrist[0], FLOOR + 0.5], `${num(100 * r)} cm`, 'signal');
      },
    },
    {
      say: 'Many desk lamps have the same rods: move the arm, and the light still points down. In the game, watch the {signal:tilt} of the hand.',
      alt: 'A desk lamp with two pairs of rods. Its arm moves up, down, near and far, and its shade keeps pointing straight down at an open book.',
      seconds: 8, still: 5,
      draw(p, t) {
        const s = (t / 8) * 2 * Math.PI, [upper, fore] = solve(0.46 + 0.13 * Math.sin(s), 0.17 + 0.08 * Math.sin(2 * s)), foot: P = [-3.4, -3.3], e = 0.6;
        const knee = plus(foot, along(upper, 4.4)), head = plus(knee, along(fore, 4.2)), left: P = [-e, 0], up: P = [0, e];
        p.floor(FLOOR);
        p.area([plus(head, [-0.8, -1.2]), plus(head, [0.8, -1.2]), [head[0] + 2, FLOOR], [head[0] - 2, FLOOR]], '#ffd84a', 0.4);
        p.box(1, FLOOR + 0.16, 3.2, 0.24, { fill: 'shell' });
        p.box(foot[0] - 0.2, FLOOR + 0.3, 2.4, 0.5, { fill: 'graphite' });
        p.box(foot[0] - 0.3, -3.6, 0.9, 0.9, { fill: 'graphite' });
        link(p, plus(foot, left), plus(knee, left), 'brass', 0.18);
        link(p, plus(knee, up), plus(head, up), 'brass', 0.18);
        p.shape([plus(knee, left), plus(knee, up), knee], { fill: 'brass', round: 0.08 });
        link(p, foot, knee, 'sky', 0.3);
        link(p, knee, head, 'sky', 0.3);
        p.bar(head, plus(head, up), 0.2, { fill: 'graphite' });
        p.shape([plus(head, [-0.4, 0.1]), plus(head, [0.4, 0.1]), plus(head, [1, -1.2]), plus(head, [-1, -1.2])], { fill: 'rose', round: 0.15 });
        p.fade(during(t, 0.4, 7.6), () => p.label('always points down', head[0], head[1] + 0.8, 'goal', 'up'));
      },
    },
  ],
  live: {
    every: 0.2,
    say: ({ fore, tilt }) => `Forearm turned ${num(Math.abs(fore))}°, hand tips {${Math.abs(tilt) > 8 ? 'danger' : 'goal'}:${num(Math.abs(tilt))}°}.`,
  },
  won: ({ swung, most }) => `With each box the forearm turned by up to ${num(swung)}°, and yet the hand never tipped more than {goal:${num(most, 1)}°}. The rods did that, with no motor in the wrist.`,
});
