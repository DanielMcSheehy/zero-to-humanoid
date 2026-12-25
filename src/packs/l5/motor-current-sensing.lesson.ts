import { TAU, arm, battery, defineLesson, during, ease, face, limb, mix, motor, num, robot, track, wire } from '@lesson';
import type { P, Pen } from '@lesson';

const IDLE = 0.6, OLD = 1.7, BITE = 0.06; // amperes in the air, of an old drill, and for each newton in wood, as in the game

interface Look { mood?: 'calm' | 'worried' | 'happy'; old?: boolean; bit?: number }
/** A drill from the side, with its tip at x, y and a bit of this length. The band on its back glows with the current. */
function drill(p: Pen, x: number, y: number, turn: number, amps: number, { mood = 'calm', old = false, bit = 3 }: Look = {}): void {
  p.bar([x, y + 0.2], [x, y + bit], 0.3, { fill: 'steel' });
  for (let at = 0.25 + ((turn * 0.12) % 0.5); at < bit - 0.3; at += 0.5) p.line([[x - 0.15, y + at], [x + 0.15, y + at + 0.2]], '#6c768c', { width: 0.08 });
  p.box(x, y + bit, 0.7, 0.4, { fill: 'iron', round: 0.1 });
  p.box(x, y + bit + 0.75, 1.6, 1.15, { fill: old ? 'card' : 'shell', round: 0.25 });
  p.fade(Math.min(1, 0.25 + amps / 2.5), () => p.box(x, y + bit + 1.45, 1.1, 0.25, { fill: 'electric', round: 0.08, thick: 0.04 }));
  face(p, x, y + bit + 0.72, 1.25, mood);
}

/** Layers under the drill, from the top down: y of the upper edge, y of the lower edge, amperes in it, material. */
const LAYERS = [[-0.3, -1.3, 1.2, 'wood'], [-2.1, -3.3, 2.2, 'card']] as const;
const inWood = (y: number) => LAYERS.find(([top, low]) => y <= top && y > low)?.[2] ?? IDLE;
/** The current as the plot would draw it: it takes a moment to change. */
const smooth = (y: number) => (inWood(y + 0.12) + inWood(y + 0.06) + inWood(y)) / 3;

export default defineLesson({
  symbols: {
    I: { name: 'current in wood', color: 'electric', unit: 'A', digits: 1 },
    I_0: { name: 'in the air', color: 'signal', unit: 'A', digits: 1 },
    b: { name: 'bite', unit: 'A/N', digits: 2 },
    F: { name: 'push', color: 'force', unit: 'N' },
  },
  steps: [
    {
      say: 'A drilling robot cannot see when its bit is through, but its motor tells: in wood it draws more {I:current} than in air.',
      alt: 'A drill goes down through a board, through air and into a second, harder board. Next to it, at the same height, a line shows the current: it bulges out wherever there is wood.',
      seconds: 9,
      still: 8,
      draw(p, t) {
        const tip = track(t, [[0.3, 0], [8.4, -3.9]]), x = -3.2, left = 0.2, scale = 2, amps = smooth(tip);
        p.floor(-4.4);
        for (const [top, low, , fill] of LAYERS) for (const side of [-1, 1]) p.box(x + side * 1.22, (top + low) / 2, 2.1, top - low, { fill, round: 0.08 });
        p.box(2.8, -1.7, 6, 5.2, { fill: 'white', round: 0.25 });
        for (const [top, low, , fill] of LAYERS) p.area([[left - 0.3, top], [5.8, top], [5.8, low], [left - 0.3, low]], fill, 0.28);
        const line: P[] = [];
        for (let y = 0; y >= tip; y -= 0.05) line.push([left + smooth(y) * scale, y]);
        p.line(line, 'electric', { width: 0.14 });
        p.line([[left, 0.2], [left, -4]], '#8d97ad', { width: 0.05 });
        p.line([[x + 0.3, tip], [left + amps * scale, tip]], 'electric', { width: 0.05, dash: true });
        p.disc(left + amps * scale, tip, 0.2, { fill: 'electric' });
        drill(p, x, tip, t * 9, amps, { mood: amps > 1 ? 'worried' : 'calm', bit: 3.5 });
        p.label(`${num(amps, 1)} A`, left + amps * scale + 0.1, tip, 'electric', 'right');
      },
    },
    {
      say: '{I:Current} is what makes a motor twist. Hold its shaft back, and it needs a stronger twist to keep turning, so more current flows.',
      alt: 'A battery feeds a turning motor through a wire. When two pads squeeze the shaft, more beads run through the wire and the current goes from 0.6 to 2 amperes.',
      seconds: 7,
      still: 4,
      draw(p, t) {
        const hold = during(t, 1.6, 5.6, 0.8), amps = mix(IDLE, 2, hold), x = 2, y = 0.4, gap = mix(1.7, 0.86, hold), loop: P[] = [[-3.6, 1.7], [-3.6, 3.6], [x, 3.6], [x, 1.6]];
        p.mat();
        // More current is drawn as more beads at the same speed: fixed places, that light up one after the other.
        p.line(loop, 'graphite', { width: 0.24 });
        wire(p, loop, { color: 'graphite', flow: t * 0.16, beads: 3, width: 0.24 });
        p.fade(hold, () => { for (const shift of [1 / 15, 2 / 15, 3 / 15, 4 / 15]) wire(p, loop, { color: 'graphite', flow: t * 0.16 + shift, beads: 3, width: 0.24 }); });
        battery(p, -3.6, 0, { size: 3 });
        motor(p, x, y, 1.5, t * 6);
        p.disc(x, y, 0.75, { fill: 'steel' });
        p.at(x, y, { turn: t * 6 }, () => p.line([[0, 0], [0.62, 0]], 'graphite', { width: 0.16 }));
        for (const side of [-1, 1]) {
          p.box(x + side * (gap + 0.25), y, 0.5, 1.1, { fill: 'rubber', round: 0.1 });
          p.bar([x + side * (gap + 0.6), y], [x + side * (gap + 1.6), y], 0.4, { fill: 'sky' });
          p.arrow(x + side * 2.6, y - 1.1, -side * 1.3 * hold, 0, 'force', { width: 0.3 });
        }
        p.twist(x, y, 1.15, 30 * (TAU / 360), 0.7 + 1.9 * hold, 'torque', { width: 0.24 });
        p.label(`${num(amps, 1)} A`, -0.7, 3.4, 'electric', 'down');
        p.label(hold > 0.5 ? 'held back' : 'free', x, y - 2.1, hold > 0.5 ? 'force' : 'signal', 'down');
      },
    },
    {
      say: 'The {F:push} makes the bit bite, and the bite holds the motor back. Push harder, and the {I:current} climbs.',
      alt: 'A drill in wood with a push arrow, next to a column of current. The lower part, for turning in the air, stays the same. The upper part grows with the push.',
      seconds: 3,
      drag: { F: { label: 'Push on the drill', min: 0, max: 40, value: 4, step: 1, at: ({ F }) => [-4.9, 3 - F * 0.075] } },
      numbers: ({ F }) => ({ I_0: IDLE, b: BITE, I: IDLE + BITE * F }),
      formula: 'I = I_0 + b * F',
      twice: 'Twice the {F:push}: twice the extra current. The part {I_0:in the air} stays. The bite depends on the wood.',
      draw(p, t, { F, I, I_0 }) {
        const x = -2.4, low = -3.3, tall = 2.2, w = 1.7, col = 3;
        p.floor(-4.2);
        for (const side of [-1, 1]) p.box(x + side * 1.32, -2, 2.3, 3, { fill: 'wood', round: 0.1 });
        drill(p, x, -2.3, t * 9, I, { mood: F > 28 ? 'worried' : 'calm' });
        if (F > 1) for (let i = 0; i < 5; i++) {
          const k = (t + i * 0.6) % 1, side = i % 2 ? 1 : -1;
          p.fade(1 - k, () => p.box(x + side * (0.4 + k * (0.6 + i * 0.12)), -0.3 + 1.5 * k - 1.7 * k * k, 0.18, 0.14, { fill: 'card', turn: k * 5, thick: 0 }));
        }
        p.line([[-4.9, 3], [-4.9, 0]], '#aab4c8', { width: 0.16 });
        p.arrow(-4, 3.4, 0, -0.075 * F, 'force', { width: 0.34 });
        p.box(col, low + (3 * tall) / 2, w + 0.5, 3 * tall + 0.4, { fill: 'white', round: 0.2 });
        p.box(col, low + (I_0 * tall) / 2, w, I_0 * tall, { fill: 'signal', round: 0.06, thick: 0.04 });
        if (F > 0) p.box(col, low + (I_0 + (I - I_0) / 2) * tall, w, (I - I_0) * tall - 0.06, { fill: 'electric', round: 0.06, thick: 0.04 });
        p.label('in the air', col - 1.2, low + (I_0 * tall) / 2, 'signal', 'left');
        p.label(`${num(I, 1)} A`, col, low + I * tall + 0.1, 'electric', 'up');
        p.label(`${num(F)} N`, -3.7, 3.7, 'force', 'right');
      },
    },
    {
      say: 'An old, stiff drill draws a lot of {I:current} even in the air, so the number alone says nothing. When the current {I:drops}, the bit is through.',
      alt: 'A new and an old drill go through a board. The old one shows much more current all the time. Both lines step down at the moment the bit comes out below.',
      seconds: 8,
      still: 6.5,
      draw(p, t) {
        const k = ease(t, 0.4, 7.4), tip = mix(0.1, -3.4, k), top = -0.5, low = -2.4;
        const amps = (at: number, idle: number) => { const y = mix(0.1, -3.4, at); return idle + (y < top && y > low ? 0.9 : 0); };
        p.floor(-4.2);
        for (const [x, idle, old] of [[-4.4, IDLE, false], [1.6, OLD, true]] as const) {
          const card = x + 2.9, at = (s: number, a: number): P => [mix(card - 1.1, card + 1.1, s), mix(-2.6, 1.6, a / 3)];
          for (const side of [-1, 1]) p.box(x + side * 0.78, (top + low) / 2, 1.2, top - low, { fill: 'wood', round: 0.08 });
          p.box(card, -0.3, 2.7, 5, { fill: 'white', round: 0.2 });
          const line: P[] = [];
          for (let s = 0; s <= k; s += 0.01) line.push(at(s, amps(s, idle)));
          p.line(line, 'electric', { width: 0.13 });
          p.disc(...at(k, amps(k, idle)), 0.16, { fill: 'electric' });
          const out = tip < low;
          drill(p, x, tip, t * 9, amps(k, idle), { mood: out ? 'happy' : 'calm', old });
          p.label(`${num(amps(k, idle), 1)} A`, card, 2.4, 'electric', 'up');
          p.label(old ? 'old drill' : 'new drill', x + 1.4, -4.2, 'signal', 'down');
          if (out) p.spot(...at(0.72, idle + 0.45), 0.8, (t * 1.2) % 1);
        }
      },
    },
    {
      say: 'Robot arms feel a bump in the same way, without an extra sensor: the {I:current} jumps, and they stop. In the game, watch the line.',
      alt: 'A robot arm swings towards a friend and touches it. In the graph below the current jumps, and the arm stops and moves back.',
      seconds: 7,
      still: 3.9,
      draw(p, t) {
        const reach = track(t, [[0.4, 0], [3.2, 1], [3.7, 1], [5, 0.45], [7, 0]]), jump = ease(t, 3, 3.25) * (1 - ease(t, 3.6, 3.9)), base: P = [-4.6, 0.6];
        const hand: P = [mix(-0.4, 2.1, reach), 1.7], ground = 0;
        p.floor(ground);
        robot(p, 3.7, ground, { size: 4.2, mood: jump > 0.3 ? 'worried' : 'calm', look: -0.8, lean: -0.05 * ease(t, 3, 3.3) * (1 - ease(t, 4, 5)) });
        p.box(base[0], ground + 0.5, 1.6, 1, { fill: 'graphite' });
        limb(p, base, hand, { link: 3.6, width: 0.6 });
        arm(p, [base, base], { width: 0.7 });
        if (jump > 0.3) p.arrow(hand[0] + 0.1, hand[1] + 0.9, -1.5 * jump, 0, 'force', { width: 0.3 });
        const at = (s: number, a: number): P => [mix(-5.1, 5.1, s / 7), mix(-4.3, -1.6, a / 2)];
        const amps = (s: number) => 0.5 + 0.05 * Math.sin(s * 9) + 1.2 * ease(s, 3, 3.25) * (1 - ease(s, 3.6, 3.9));
        p.box(0, -2.9, 11, 3.4, { fill: 'white', round: 0.25 });
        const line: P[] = [];
        for (let s = 0; s <= t; s += 0.05) line.push(at(s, amps(s)));
        p.line(line, 'electric', { width: 0.13 });
        p.disc(...at(t, amps(t)), 0.18, { fill: 'electric' });
        if (t > 3.2) p.label('a bump: stop!', ...at(3.75, 1.7), 'danger', 'right');
      },
    },
  ],
  live: {
    formula: 'I = I_0 + b * F',
    say: ({ boards }) => (boards ? `{I:Now:} a lid with ${boards === 1 ? 'one board' : 'two boards'}.` : 'All lids are open.'),
  },
  won: ({ old, wood }) => `The old drill never went below {I_0:${num(old, 1)} A}, not even in the air. You let go when it fell from {I:${num(wood, 1)} A}. The drop told you more than the number.`,
});
