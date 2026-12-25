import { cross, defineLesson, ease, mix, motor, num, rope, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { finger, palm, wrap } from './l8b-finger-pictures.ts';
import type { Finger, Round } from './l8b-finger-pictures.ts';

const CRUSH = 7; // N on one spot, the pear of the game

/** A pear around x, y: what the fingers feel, and how it looks. */
const pear = (x: number, y: number): Round[] => [[x, y, 1.3], [x + 0.2, y + 1.15, 0.8]];
function drawPear(p: Pen, x: number, y: number, dent = 0): void {
  p.line([[x + 0.25, y + 1.8], [x + 0.45, y + 2.35]], 'graphite', { width: 0.14 });
  p.disc(x + 0.2, y + 1.15, 0.8, { fill: 'mint' });
  p.disc(x, y, 1.3, { fill: 'mint' });
  p.disc(x + 0.2, y + 1.15, 0.72, { fill: 'mint', thick: 0 });
  if (dent > 0) for (const side of [-1, 1]) p.disc(x + side * 1.1, y + 0.1, 0.42 * dent, { fill: '#8a6b3f', thick: 0 });
}
function drawBone(p: Pen, x: number, y: number): void {
  p.bar([x - 1, y], [x + 1, y], 0.8, { fill: 'white' });
  for (const side of [-1, 1]) for (const up of [-1, 1]) p.disc(x + side * 1.1, y + up * 0.36, 0.5, { fill: 'white', thick: 0.05 });
}
const bone = (x: number, y: number): Round[] => [[x - 1.1, y, 0.8], [x, y, 0.4], [x + 1.1, y, 0.8]];
const block = (x: number, y: number): Round[] => [[x - 0.6, y, 0.9], [x + 0.6, y, 0.9]];

/** Both fingers of the hand, whose palm ends at y. */
function pair(x: number, y: number, cable: number, things: readonly Round[], free = true): Finger[] {
  return [-1, 1].map((side) => wrap([x + side * 1.05, y - 0.1], side, cable, things, { free }));
}
const count = (fingers: readonly Finger[]) => fingers.reduce((n, { spots }) => n + spots.filter(Boolean).length, 0);

/** An arrow on every spot, longer with more force. */
function pushes(p: Pen, fingers: readonly Finger[], length: number): void {
  for (const { spots } of fingers) for (const spot of spots) if (spot) p.arrow(spot.at[0] - spot.into[0] * (length + 0.35), spot.at[1] - spot.into[1] * (length + 0.35), spot.into[0] * length, spot.into[1] * length, 'force', { width: 0.32 });
}

export default defineLesson({
  symbols: {
    p: { name: 'press per spot', color: 'force', unit: 'N', digits: 1 },
    S: { name: 'press in all', color: 'force', unit: 'N' },
    n: { name: 'spots that touch', color: 'signal' },
  },
  steps: [
    {
      say: 'A robot that picks pears with stiff fingers touches them at two spots. A gentle squeeze lets them drop, and a harder one crushes them.',
      alt: 'Two straight fingers lift a pear. First they hold it gently and it falls. Then they press hard, and brown dents appear.',
      seconds: 9, still: 7.4,
      draw(p, t) {
        const hard = t >= 4.5, s = t % 4.5, floor = -3.8, close = 0.8 * (ease(s, 0.5, 1.2) - ease(s, 4.1, 4.5)), lift = 1.3 * ease(s, 1.4, 2.3), drop = hard ? 0 : lift * ease(s, 2.3, 2.7), y = floor + 1.3 + lift - drop, top = 1 + lift;
        // They stay as far apart as the pear made them, also when it has slipped away.
        const lost = !hard && s > 2.3, held = pair(0, top, close * 0.72, pear(0, floor + 1.3 + lift), false), fingers = lost ? held.map(({ points }): Finger => ({ points, spots: [] })) : held;
        p.floor(floor);
        drawPear(p, 0, y, hard ? ease(s, 1.7, 2.6) : 0);
        fingers.forEach((f) => finger(p, f));
        palm(p, 0, top, 3, s > 2.2 ? 'worried' : 'calm');
        if (count(fingers) > 0) pushes(p, fingers, hard ? 0.8 + 0.9 * ease(s, 1.3, 2.4) : 0.8);
        cross(p, 4.4, 2.6, s - 2.7, 0.6);
        p.label(s < 2.3 ? (hard ? 'squeeze hard' : 'squeeze gently') : hard ? 'crushed' : 'dropped', -3.9, 3.2, 'danger', 'up');
      },
    },
    {
      say: 'Now cut the finger into three parts on one {force:cable}. A part that touches stops, and the pull goes on and bends the next one.',
      alt: 'A finger with three parts bends around a ball. The first part touches and glows, then the second part bends until it touches, then the last.',
      seconds: 8, still: 5.2,
      draw(p, t) {
        const ball: Round = [-0.55, 1.3, 1.2], base: P = [0.9, 2.5], cable = 3.6 * track(t, [[0.6, 0], [5.6, 1], [7, 1], [7.8, 0]]), f = wrap(base, 1, cable, [ball], { spread: 0.9 });
        const now = f.spots.findIndex((spot) => !spot), pull = t > 0.4 && t < 6.9 ? 1 : 0;
        p.mat();
        p.disc(ball[0], ball[1], ball[2], { fill: 'rose' });
        p.box(0.2, 3, 2.6, 0.9, { fill: 'graphite', round: 0.2 });
        finger(p, f);
        // The cable runs along the inside of all three parts to the motor.
        rope(p, [[-3.6, 3.6], [0.9, 3.4], ...f.points], 0.09);
        motor(p, -4, 3.4, 0.7, -cable * 2);
        p.arrow(-0.4, 4.2, -2 * pull, 0, 'force', { width: 0.26 });
        const names = ['first part', 'second part', 'third part'];
        f.spots.forEach((spot, i) => { if (spot) p.label(`${names[i]} stops`, 2.6, 0.9 - 1.6 * i, 'force', 'right'); });
        if (cable > 0.05 && now >= 0 && t < 7) p.spot(...f.points[now], 0.5, (t * 1.2) % 1, 'signal');
      },
    },
    {
      say: 'Pull the cable yourself. One motor moves six joints, and nobody tells the fingers what shape it is. They find out by touching.',
      alt: 'A cable with a yellow knob closes two fingers with three parts each around a pear. Part after part touches, until up to six glow.',
      seconds: 3, still: 1.5,
      drag: { c: { label: 'Pull the cable', min: 0, max: 3.4, value: 0.3, step: 0.05, text: (v) => `${num((v / 3.4) * 100)} %`, at: ({ c }) => [4.6, 2.9 - 1.7 * c] } },
      numbers: ({ c }) => ({ n: count(pair(-1, 1.9, c, pear(-1.05, -0.4))) }),
      draw(p, t, { c, n }) {
        const fingers = pair(-1, 1.9, c, pear(-1.05, -0.4));
        p.mat();
        drawPear(p, -1.05, -0.4);
        fingers.forEach((f) => finger(p, f));
        rope(p, [[-1, 2.6], [-1, 4.4], [4.6, 4.4], [4.6, 2.9 - 1.7 * c]], 0.12);
        p.disc(4.4, 4.2, 0.42, { fill: 'steel' });
        palm(p, -1, 1.9, 3, n > 3 ? 'happy' : 'calm');
        pushes(p, fingers, 0.55 + 0.1 * Math.sin((t / 3) * 4 * Math.PI));
        p.label(n === 1 ? '1 part touches' : `${n} parts touch`, -1, -3.9, n > 3 ? 'goal' : 'signal', 'down');
      },
    },
    {
      say: 'All {n:spots} share the {S:press}. 24 N on 2 spots is 12 N each, too much for a pear. On 6 spots it is 4 N each.',
      alt: 'On the left stiff fingers press on two spots with long arrows and crush a pear. On the right bent fingers press on six spots with short arrows.',
      seconds: 8, still: 6.4,
      formula: 'p = S / n',
      twice: 'Twice the {n:spots}: half the {p:press} on each.',
      numbers: (_, t) => {
        const n = t < 4 ? 2 : 6;
        return { S: 24, n, p: 24 / n };
      },
      draw(p, t, { n, p: each }) {
        const free = n > 2, s = t % 4, x = -1.5, fingers = pair(x, 1.9, 4 * ease(s, 0.1, free ? 1.5 : 0.9), pear(x - 0.05, -0.4), free), closed = count(fingers) === n, u = 0.3;
        p.mat();
        drawPear(p, x - 0.05, -0.4, free ? 0 : ease(s, 1.2, 2));
        fingers.forEach((f) => finger(p, f));
        palm(p, x, 1.9, 3, free ? 'happy' : 'worried');
        if (closed) pushes(p, fingers, each * 0.13);
        const h = closed ? each * u * ease(s, 1.2, 1.9) : 0;
        p.box(4.2, -3 + h / 2, 1.2, Math.max(0.1, h), { fill: 'force', round: 0.06 });
        p.line([[3.2, -3 + CRUSH * u], [5.2, -3 + CRUSH * u]], 'danger', { width: 0.1, dash: true });
        p.label(`pear crushes: ${CRUSH} N`, 4.2, -3 + CRUSH * u, 'danger', free ? 'up' : 'down');
        if (h > 0.3) p.label(`${num(each)} N each`, 4.2, -3 + h, 'force', 'up');
        p.label(`${n} spots`, x, -3.9, 'signal', 'down');
      },
    },
    {
      say: 'These fingers hold odd shapes, but not at an exact place. In the game, finger parts turn red when they press too hard.',
      alt: 'The same hand wraps a pear, a bone and a rock, each in its own way. Then a key held by it hangs askew next to its lock.',
      seconds: 10, still: 9.4,
      draw(p, t) {
        const lock = t >= 6.6, i = Math.min(2, Math.floor(t / 2.2)), s = lock ? t - 6.6 : t % 2.2, y = !lock && i === 0 ? -0.3 : 0.1;
        const things = lock ? [[0, y, 0.8] as const] : [pear(0, y), bone(0, y), block(0, y)][i], fingers = pair(0, 2, 4 * (lock ? 1 : ease(s, 0.1, 1.1) - ease(s, 1.9, 2.2)), things);
        p.mat();
        if (lock) {
          const askew = mix(0.1, 0.32, ease(s, 0.2, 1));
          p.box(4.6, y - 0.4, 1.4, 2.4, { fill: 'brass', round: 0.2 });
          p.disc(4.2, y - 0.4, 0.28, { fill: 'graphite', thick: 0 });
          p.at(0, y, { turn: askew }, () => {
            p.bar([0, 0], [3.1, 0], 0.36, { fill: 'steel' });
            p.box(2.8, -0.35, 0.5, 0.5, { fill: 'steel', round: 0.05 });
            p.disc(0, 0, 0.8, { fill: 'steel' });
          });
        } else if (i === 0) drawPear(p, 0, y);
        else if (i === 1) drawBone(p, 0, y);
        else p.shape([[-1.5, y - 0.5], [-0.9, y + 0.8], [0.4, y + 0.95], [1.5, y + 0.4], [1.3, y - 0.7], [-0.3, y - 0.95]], { fill: 'stone', round: 0.2 });
        fingers.forEach((f) => finger(p, f));
        palm(p, 0, 2, 3, lock ? 'worried' : 'happy');
        if (lock) cross(p, -4.3, 2.6, s - 0.8, 0.6);
        else tick(p, -4.3, 2.6, s - 1.1, 0.6);
        p.label(lock ? 'key: not exact' : ['pear', 'bone', 'rock'][i], 0, -3.8, lock ? 'danger' : 'goal', 'down');
      },
    },
  ],
  live: {
    formula: 'p = S / n',
    every: 0.25,
    say: ({ free, crush, weight }) => (free ? `Weighs {force:${num(weight, 1)} N}, one spot may take {force:${num(crush)} N}.` : '{danger:Locked joints} touch at few spots.'),
  },
  won: ({ n0, n1, n2, hard0 }) => `Free joints found every shape by themselves: {n:${num(n0)}, ${num(n1)} and ${num(n2)} spots} shared the press. So the pear felt at most {p:${num(hard0, 1)} N} on one spot, and it breaks at ${CRUSH} N.`,
});
