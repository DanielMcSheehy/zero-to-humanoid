import { clamp, cross, DEG, defineLesson, ease, mix, num, tick } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { slideHand } from './l8b-finger-pictures.ts';

// The numbers of the game: how well the pieces rub, and what one weighs.
const FRICTION = 0.25, WEIGHT = 0.35 * 9.81;
const LIMIT = Math.atan(FRICTION); // a face that leans further slides along the pad

/** A piece with straight sides: half its width at the bottom and at the top. x, y is the middle of its foot. */
const wedge = (p: Pen, x: number, y: number, low: number, top: number, high: number, fill: Paint) => p.shape([[x - low, y], [x + low, y], [x + top, y + high], [x - top, y + high]], { fill, round: 0.08 });

const LEAN = 25 * DEG, ALONG = Math.tan(LEAN);
/** The leaning piece of the game: both faces lean the same way, so they are parallel. x, y is its middle. */
const slab = (p: Pen, x: number, y: number, turn = 0) => p.at(x, y, { turn }, () => p.shape([[-0.95 - 1.5 * ALONG, -1.5], [0.95 - 1.5 * ALONG, -1.5], [0.95 + 1.5 * ALONG, 1.5], [-0.95 + 1.5 * ALONG, 1.5]], { fill: 'mint', round: 0.08 }));

export default defineLesson({
  symbols: {
    F: { name: 'squeeze', color: 'force', unit: 'N' },
    mu: { name: 'grip number', digits: 2, sign: 'µ' },
    hold: { name: 'holds up to', color: 'goal', unit: 'N', digits: 1 },
    lean: { name: 'lean', color: 'signal', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'The most common robot hand has two flat pads that slide together. It lifts a block well, but a cone shoots out like a wet pip.',
      alt: 'A gripper with two flat pads lifts a block. Then it squeezes a cone and lifts, and the cone slips down out of the pads.',
      seconds: 10, still: 8,
      draw(p, t) {
        const cone = t >= 5, s = t % 5, floor = -3.7, close = ease(s, 1.1, 1.6) - ease(s, 4.5, 4.9), lift = 2.2 * (ease(s, 1.9, 3) - ease(s, 4, 4.5)), down = ease(s, 0.1, 0.9);
        const drop = cone ? 2.2 * clamp((s - 2.15) / 0.3) ** 2 : 0, y = floor + Math.max(0, lift - drop), pads = floor + 1.5 + lift + 0.9 * (1 - down);
        // Half as wide as the thing is between the pads.
        const half = cone ? clamp(1.55 - (pads - 0.45 - y) * 0.34, 0.1, 1.55) : 1;
        p.floor(floor);
        if (cone) wedge(p, 0, y, 1.55, 0.5, 3.1, 'rose');
        else p.box(0, y + 1.45, 2, 2.9, { fill: 'wood' });
        slideHand(p, 0, pads, mix(1.75, half, close), { mood: cone && s > 2.3 ? 'worried' : s > 2 ? 'happy' : 'calm' });
        if (cone) cross(p, 4.2, 0.6, s - 2.5, 0.7);
        else tick(p, 4.2, 0.6, s - 2.7, 0.7);
        p.label(cone ? 'faces lean' : 'faces parallel', -3.9, 0.6, cone ? 'danger' : 'goal');
      },
    },
    {
      say: 'Pads push straight in. If a face {lean:leans}, part of the push shoves it down, and {goal:friction} can stop only a little. Stand the faces up.',
      alt: 'Two pads squeeze a piece whose sides lean. A green fan shows how much lean friction can hold. With more than 14 degrees the piece slides down and out.',
      seconds: 4, still: 1.8,
      drag: { lean: { label: 'Lean of the faces', min: 0, max: 35 * DEG, value: 28 * DEG, step: DEG, at: ({ lean }) => [1.75 + 1.8 * Math.tan(lean), -1.4] } },
      draw(p, t, { lean }) {
        const slope = Math.tan(lean), holds = lean <= LIMIT, slid = holds ? 0 : 1.7 * clamp((t - 1.9) / 0.7) ** 2, mid = 0.4, foot = -1.4 - slid;
        const half = 1.75 - slope * (mid - 0.45 - foot - 1.8), pad = Math.max(0.1, half);
        p.floor(-4);
        wedge(p, 0, foot, 1.75 + 1.8 * slope, 1.75 - 1.8 * slope, 3.6, holds ? 'wood' : 'rose');
        slideHand(p, 0, mid, pad, { reach: 2.5, wide: 7.2, mood: holds ? 'happy' : 'worried' });
        for (const side of [-1, 1]) {
          // The fan of friction stands square on the face: a push inside it holds.
          const x = side * (pad - 0.02), base = side > 0 ? Math.PI + lean : -lean, fan: P[] = [[x, mid - 0.45]];
          for (let i = -4; i <= 4; i++) fan.push([x + 1.6 * Math.cos(base + (i / 4) * LIMIT), mid - 0.45 + 1.6 * Math.sin(base + (i / 4) * LIMIT)]);
          if (pad > 0.7) p.area(fan, 'goal', 0.55);
          p.arrow(side * (pad + 2.3), mid - 0.45, -side * (2.3 + Math.min(0.9, pad * 0.6)), 0, 'force', { width: 0.24 });
          if (!holds) p.arrow(side * (pad * 0.6 + 0.2), foot + 0.9, 0, -1.1, 'danger', { width: 0.26 });
        }
        p.label(`lean ${num(lean / DEG)}°`, -1.75 - 1.8 * slope, -1.7, 'signal', 'down');
        p.label(holds ? 'It holds' : 'More than 14°: it slips out', 0, -3.4, holds ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'Here both faces lean the same way, so they are still {goal:parallel}. Tilt the hand, and the pads lie flat.',
      alt: 'A slanted piece. An upright gripper touches it only at the corners, and it twists out. A gripper tilted by 25 degrees lies flat on both faces and lifts it.',
      seconds: 10, still: 8,
      draw(p, t) {
        const second = t >= 4.6, s = second ? t - 4.6 : t, floor = -3.7, close = ease(s, 0.9, 1.5) - ease(s, second ? 5 : 4.2, second ? 5.4 : 4.5), foot = floor + 1.55;
        const tilt = -LEAN * (second ? ease(s, 0.1, 0.8) : 0), lift = second ? 1.5 * ease(s, 1.8, 2.8) : 1.5 * ease(s, 1.9, 2.8);
        const twist = second ? 0 : LEAN * ease(s, 1.2, 2.2), drop = second ? 0 : lift * ease(s, 2.5, 2.9), y = foot + lift - drop + 0.56 * (twist / LEAN); // turned, it stands on a corner
        // Upright pads meet the corners first; flat ones meet the whole face.
        const wide = second ? 0.95 * Math.cos(LEAN) : 0.95 + 0.42 * ALONG * (1 - twist / LEAN), open = mix(2, wide, close);
        p.floor(floor);
        slab(p, 0, y, twist);
        slideHand(p, 0, foot + lift, open, { turn: tilt, reach: 2.7, mood: second ? (s > 1.8 ? 'happy' : 'calm') : s > 2.4 ? 'worried' : 'calm' });
        if (second) tick(p, -4.2, -1, s - 2.6, 0.7);
        else cross(p, -4.2, -1, s - 2.5, 0.7);
        p.label(second ? 'hand tilted 25°' : 'hand upright', -3.8, 3.4, second ? 'goal' : 'danger');
      },
    },
    {
      say: 'Flat pads rub on both sides, so more {F:squeeze} gives more grip. It must be more than the {force:weight} of the piece, 3.4 N.',
      alt: 'Two pads squeeze a block. At first the green bar for the grip is lower than the weight, and the block slides. With more squeeze the bar grows past it, and the block stays.',
      seconds: 8, still: 6.4,
      formula: 'hold = 2 * mu * F',
      twice: 'Twice the {F:squeeze}: twice the grip. The 2 is there because two pads rub.',
      numbers: (_, t) => {
        const F = 4 + 16 * ease(t, 2.4, 4.6);
        return { F, mu: FRICTION, hold: 2 * FRICTION * F };
      },
      draw(p, t, { F, hold }) {
        const x = -2.1, slid = 0.9 * ease(t, 0.5, 2.9), y = 0.6 - slid, u = 0.42, foot = -3.2;
        p.mat();
        p.box(x, y, 1.9, 3, { fill: 'wood' });
        slideHand(p, x, 0.2, 0.95, { reach: 2.6, wide: 4.2, mood: hold > WEIGHT ? 'happy' : 'worried' });
        for (const side of [-1, 1]) {
          p.arrow(x + side * (1.6 + 0.085 * F), 0.2, -side * 0.085 * F, 0, 'force', { width: 0.34 });
          p.arrow(x + side * 0.7, 0.2, 0, u * hold / 2, 'goal', { width: 0.26 });
        }
        p.arrow(x, y - 0.9, 0, -WEIGHT * u, 'force', { width: 0.34 });
        p.box(3, foot + (hold * u) / 2, 1.1, Math.max(0.1, hold * u), { fill: 'goal', round: 0.06 });
        p.box(4.5, foot + (WEIGHT * u) / 2, 1.1, WEIGHT * u, { fill: 'force', round: 0.06 });
        p.label(`${num(F)} N`, x - 1.6 - 0.085 * F * 0.5, 0.5, 'force', 'up');
        p.label(`holds ${num(hold, 1)} N`, 3, foot + hold * u, 'goal', 'up');
        p.label('weight 3.4 N', 4.4, foot, 'force', 'down');
      },
    },
    {
      say: 'This hand is right for boxes, books and tins, but a ball turns in it. In the game, look first where two edges run parallel.',
      alt: 'Four small grippers close: on a box and a tin, with green ticks, and on a ball that turns and a cone that slips, with red crosses.',
      seconds: 8, still: 7.2,
      draw(p, t) {
        p.mat();
        ([['box', -2.9, 0.75], ['tin', 2.9, 0.75], ['ball', -2.9, -4], ['cone', 2.9, -4]] as const).forEach(([name, x, y], i) => {
          const s = t - i * 1.7, close = ease(s, 0.2, 0.8), good = i < 2, slip = good ? 0 : ease(s, 0.9, 1.6);
          p.at(x, y, { scale: 0.62 }, () => {
            if (name === 'box') p.box(0, 1.2, 2.2, 2.4, { fill: 'card' });
            if (name === 'tin') {
              p.box(0, 1.2, 1.8, 2.4, { fill: 'steel', round: 0.15 });
              p.box(0, 1.2, 1.8, 1.3, { fill: 'rose', round: 0, thick: 0 });
            }
            if (name === 'ball') {
              const a = 2.2 * slip;
              p.disc(0, 1.2, 1.15, { fill: 'sky' });
              p.line([[-1.05 * Math.cos(a), 1.2 - 1.05 * Math.sin(a)], [1.05 * Math.cos(a), 1.2 + 1.05 * Math.sin(a)]], 'white', { width: 0.2 });
            }
            if (name === 'cone') wedge(p, 0, 0, 1.3, 0.25, 2.8, 'rose');
            const rise = name === 'cone' ? 0.9 * slip : 0, half = { box: 1.1, tin: 0.9, ball: 1.15, cone: 1.3 - 0.375 * (0.85 + rise) }[name];
            slideHand(p, 0, 1.3 + rise, mix(1.65, half, close), { reach: 2.4, mood: slip > 0.5 ? 'worried' : 'calm' });
          });
          if (good) tick(p, x + 2, y + 0.6, s - 0.9, 0.5);
          else cross(p, x + 2, y + 0.6, s - 1.5, 0.5);
          p.text(name, x - 2, y + 0.55, { size: 0.5 });
        });
      },
    },
  ],
  live: {
    formula: 'hold = 2 * mu * F',
    every: 0.2,
    say: ({ off, limit, need }) => (off > limit ? `{danger:Pads ${num(off / DEG)}° off the face.} Up to 14° can hold.` : `This piece weighs {force:${num(need, 1)} N}.`),
  },
  won: ({ firm, worst, thrown }) => `Your pads lay ${worst < DEG / 2 ? 'flat' : `within ${num(worst / DEG)}° of flat`} on parallel faces, so {F:${num(firm)} N} of squeeze could hold {hold:${num(2 * FRICTION * firm)} N}: ${num((2 * FRICTION * firm) / WEIGHT)} times the weight of a piece.${thrown ? ' Leaning faces had pushed it out.' : ''}`,
});
