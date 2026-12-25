import { clamp, cross, DEG, defineLesson, during, ease, elbow, mix, motor, num, rope, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { handInFront, slideHand, sprayer } from './l8b-finger-pictures.ts';

// The trigger of the game: from its hinge to the fingertip, and where it sprays.
const LEVER = 0.027, SPRAYS = 0.4;
const CAP = 0.02; // m, half as wide as a bottle cap

/** Water from the nozzle at x, y. `k` runs from 0 to 1. */
function jet(p: Pen, x: number, y: number, length: number, k: number): void {
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < 9; i++) {
    const far = ((i / 9 + k * 3) % 1) * length;
    p.disc(x + far, y + 0.12 * Math.sin(i * 2.3) * (far / length), 0.1, { fill: 'signal', thick: 0 });
  }
}
function candle(p: Pen, x: number, foot: number, top: number, burns: boolean, t: number): void {
  p.box(x, (foot + top) / 2, 0.7, top - foot, { fill: 'white' });
  if (burns) p.shape([[x - 0.24, top + 0.25], [x, top + 0.95 + 0.1 * Math.sin(t * 9)], [x + 0.24, top + 0.25], [x, top + 0.05]], { fill: 'force', thick: 0, round: 0.1 });
  else p.arc(x, top + 0.5, 0.25, 0, 4, 'stone', { width: 0.08 });
}

export default defineLesson({
  symbols: {
    turn: { name: 'turn', text: (v) => `${num(v, 2)} (${num(v / DEG)}°)` },
    d: { name: 'fingertip moves', color: 'signal', unit: 'mm', digits: 1, times: 1000 },
    r: { name: 'lever length', unit: 'mm', times: 1000 },
  },
  steps: [
    {
      say: 'A two-finger gripper can hold a spray bottle, but it cannot pull the trigger as well. A hand holds with some fingers and works with others.',
      alt: 'A gripper with two pads holds a spray bottle and nothing happens. Then a hand holds the bottle with three fingers, the index finger pulls the trigger and water comes out.',
      seconds: 9, still: 6.9,
      draw(p, t) {
        const hand = t >= 3.8, s = hand ? t - 3.8 : t, x = -2, y = -3.4, pull = hand ? during(s, 1.6, 2.5) + during(s, 3.3, 4.2) : 0;
        p.floor(y);
        if (hand) {
          sprayer(p, x, y, pull);
          handInFront(p, x, y, ease(s, 0.2, 1), pull);
          jet(p, x + 1.7, y + 4.7, 5, pull > 0.6 ? (s * 0.9) % 1 : 0);
          tick(p, 3.6, 3.6, s - 2, 0.6);
        } else {
          p.at(x, y + 3, {}, () => slideHand(p, 0, 0, mix(1.1, 0.48, ease(s, 0.3, 0.9)), { reach: 3, wide: 3.4, pad: 1.2, mood: s > 1.8 ? 'worried' : 'calm' }));
          sprayer(p, x, y);
          cross(p, 3.6, 3.6, s - 2, 0.6);
        }
        p.label(hand ? 'three hold, one works' : 'holds, but cannot spray', 2.7, -1.6, hand ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'This hand has fourteen joints, but each finger has its own {force:cable} and motor. So one can curl while the others keep still.',
      alt: 'An open hand from the front with five motors below it. One motor after the other turns and curls its finger, while the other fingers stay straight.',
      seconds: 8, still: 3,
      draw(p, t) {
        const now = Math.min(4, Math.floor(t / 1.6)), k = during(t % 1.6, 0.1, 1.5, 0.5), names = ['thumb', 'index finger', 'middle finger', 'ring finger', 'little finger'];
        p.mat();
        for (let i = 0; i < 5; i++) {
          const mx = -3.6 + i * 1.8, bend = i === now ? k : 0, root: P = i === 0 ? [-1.9, 0] : [-2.55 + i * 1.02, 1.5], long = [0.95, 1, 1.12, 1.02, 0.82][i];
          rope(p, [[mx, -3.3], [root[0] * 0.8, -1.4], root], 0.09);
          motor(p, mx, -3.5, 0.5, 5 * bend);
          if (bend > 0.3) p.arrow(mx + 0.75, -2.6, 0, -1, 'force', { width: 0.22 });
          if (i === 0) continue;
          p.at(...root, {}, () => curl(p, long, bend));
        }
        p.box(0, 0.1, 4.2, 3.2, { fill: 'graphite', round: 0.6 });
        p.at(-1.9, -0.4, { turn: 50 * DEG }, () => curl(p, 0.95, now === 0 ? k : 0, 2));
        p.label(names[now], 4, 0.6, 'force', 'up');
      },
    },
    {
      say: 'Fingers can also turn a thing without letting go. Move the {d:fingertips} opposite ways, and the cap turns while the hand stays still.',
      alt: 'A bottle cap between two fingertips. When one fingertip goes up and the other down, the cap turns on the spot.',
      seconds: 3, still: 1.5,
      drag: { d: { label: 'Move the fingertips', min: -0.02, max: 0.02, value: -0.005, step: 0.001, at: ({ d }) => [2.05, 1.2 + d * 80] } },
      numbers: ({ d }) => ({ r: CAP, turn: d / CAP }),
      draw(p, t, { d, turn }) {
        const u = 80, r = CAP * u, y = 0.4;
        p.mat();
        p.box(0, -4.3, 6.6, 0.9, { fill: 'graphite', round: 0.3 });
        p.disc(0, y, r, { fill: 'sky' });
        for (let i = 0; i < 12; i++) p.line([[(r - 0.3) * Math.cos(turn + i * 30 * DEG), y + (r - 0.3) * Math.sin(turn + i * 30 * DEG)], [r * 0.96 * Math.cos(turn + i * 30 * DEG), y + r * 0.96 * Math.sin(turn + i * 30 * DEG)]], 'white', { width: 0.08 });
        p.arrow(-Math.cos(turn + 90 * DEG), y - Math.sin(turn + 90 * DEG), 2 * Math.cos(turn + 90 * DEG), 2 * Math.sin(turn + 90 * DEG), 'white', { width: 0.24 });
        for (const side of [-1, 1]) {
          const x = side * (r + 0.32), shift = side * d * u, low: P = [x, -1.6 + shift], root: P = [side * 2.7, -4], knee = elbow(root, low, 1.5, side);
          p.bar(root, knee, 0.6, { fill: 'shell' });
          p.bar(knee, low, 0.6, { fill: 'shell' });
          p.bar(low, [x, 2.2 + shift], 0.62, { fill: 'mint' });
          for (const at of [root, knee, low]) p.disc(...at, 0.3, { fill: 'steel' });
          if (Math.abs(d) > 0.0015) p.arrow(side * 3.3, y + 0.0, 0, shift * (1 + 0.06 * Math.sin((t / 3) * 4 * Math.PI)), 'signal', { width: 0.3 });
        }
        p.label(`turned ${num(Math.abs(turn) / DEG)}°`, 0, 3.4, Math.abs(turn) > 0.7 ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'A trigger works the same way: the {d:fingertip} pulls, and the lever turns. On this bottle, 11 mm of finger is enough to spray.',
      alt: 'Close view of a yellow trigger on its hinge. A fingertip pulls its end sideways, the lever turns past a green mark, and water sprays out.',
      seconds: 7, still: 3.9,
      formula: 'turn = d / r',
      twice: 'Twice the {d:way}: twice the turn. A turn of 1 is 57°: the finger moves as far as the lever is long.',
      numbers: (_, t) => {
        const d = 0.013 * (ease(t, 0.8, 3) - ease(t, 5, 6.4));
        return { d, r: LEVER, turn: d / LEVER };
      },
      draw(p, t, { turn }) {
        const u = 165, L = LEVER * u, hinge: P = [-0.6, 2.2], rest = -48 * DEG, a = rest - turn, on = (angle: number, far = L): [number, number] => [hinge[0] + far * Math.cos(angle), hinge[1] + far * Math.sin(angle)], tip = on(a), sprays = turn >= SPRAYS;
        p.mat();
        p.box(-1, 3.1, 5.6, 1.5, { fill: 'rose', round: 0.4 });
        p.box(2, 3.1, 0.6, 0.7, { fill: 'graphite', round: 0.08 });
        p.box(-2.8, -0.8, 1.6, 6.4, { fill: 'shell', round: 0.1 });
        p.line([on(rest - SPRAYS, 2.6), on(rest - SPRAYS, L + 0.5)], 'goal', { width: 0.12, dash: true });
        p.bar(hinge, tip, 0.55, { fill: 'player' });
        p.disc(...hinge, 0.42, { fill: 'steel' });
        const knuckle: P = [tip[0] + 2.1, Math.min(-1.6, tip[1] - 0.2)];
        p.bar(knuckle, [tip[0] + 0.55, tip[1]], 0.8, { fill: 'mint' });
        p.arc(...hinge, L + 0.2, a, rest, 'signal', { width: 0.2 });
        p.label(`${num(turn * LEVER * 1000, 1)} mm`, ...on(rest, L + 0.2), 'signal', 'right');
        jet(p, 2.4, 3.1, 3.2, sprays ? (t * 0.8) % 1 : 0);
        p.label(sprays ? 'sprays!' : 'sprays at the line', 1, -3.9, 'goal', 'down');
      },
    },
    {
      say: 'A hand is right for tools made for hands, but too much for a plain box. In the game, three fingers hold while two work.',
      alt: 'With a loose grip the bottle turns away when the thumb pushes the pump. With a firm grip the thumb pumps, the index finger sprays, and a candle goes out.',
      seconds: 10, still: 8.4,
      draw(p, t) {
        const firm = t >= 3.8, s = firm ? t - 3.8 : t, x = -2.6, y = -3.6, thumb = during(s, 1, 2.2), index = firm ? during(s, 2.9, 3.9) : 0, away = firm ? 0 : 0.3 * ease(s, 1.1, 1.7), hit = firm && s > 3.6;
        p.floor(y);
        // The thumb works behind the neck, on the pump.
        p.bar([x - 0.9, y + 3.95], [x + 1 - 0.35 * thumb, y + 3.95], 0.46, { fill: 'mint' });
        p.at(x, y, { turn: -away }, () => sprayer(p, 0, 0, index));
        handInFront(p, x, y, firm ? 1 : 0.2, index);
        candle(p, 4.4, y, y + 4.2, !hit, t);
        jet(p, x + 1.7, y + 4.7, 5, index > 0.6 ? (s * 0.9) % 1 : 0);
        if (thumb > 0.4) p.label('1. thumb pumps', x + 0.9, y + 4.4, 'force', 'up');
        if (index > 0.4) p.label('2. index sprays', x + 0.9, y + 4.9, 'signal', 'up');
        p.label(firm ? 'three hold firmly' : 'loose: it turns away', 1.2, y + 1.6, firm ? 'goal' : 'danger', 'right');
        if (firm) tick(p, 4.4, 3.4, s - 3.9, 0.5);
        else cross(p, 4.4, 3.4, s - 1.8, 0.5);
      },
    },
  ],
  live: {
    formula: 'turn = d / r',
    say: ({ grip, full }) => (grip < 8 ? 'Three fingers must hold the bottle first.' : full ? 'Pumped. {signal:The trigger sprays at 23°.}' : `Grip {force:${num(grip)} N}. No pressure yet: thumb first.`),
  },
  won: ({ hold }) => `Three fingers held the bottle with {force:${num(hold)} N}: tight enough for the push of the thumb, below the 35 N where it leaks. So the other two were free to pump, then turn the trigger past 23°.`,
});

/** A finger from the front, up from its knuckle. A finger that curls towards you looks shorter. */
function curl(p: Pen, long: number, bend: number, parts = 3): void {
  let y = 0;
  for (let i = 0; i < parts; i++) {
    const next = y + long * (i ? 0.72 : 1) * Math.cos(clamp(bend * (0.6 + 0.45 * i)) * 1.35);
    p.bar([0, y], [0, next], 0.72, { fill: i === parts - 1 ? 'mint' : 'shell' });
    p.disc(0, y, 0.24, { fill: 'steel', thick: 0.03 });
    y = next;
  }
}
