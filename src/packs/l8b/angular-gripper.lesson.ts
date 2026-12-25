import { cross, DEG, defineLesson, during, ease, mix, num, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { bottle, slideHand, swingHand } from './l8b-finger-pictures.ts';

// The hand of the game, in metres: bottles it fits, hinge to pad, and the time its fingers take.
const FIT = 0.038, LENGTH = 0.084, CLOSES = 0.5;
const SLOW = 0.08, FAST = 0.38; // m/s, the slowest and the fastest bottles of the game

/** The belt, or the rim of the turning table, with its top at `y`. */
function belt(p: Pen, y: number, moved: number): void {
  p.bleed(() => {
    p.box(0, y - 0.3, 16, 0.6, { fill: 'graphite', round: 0.3 });
    for (let i = -6; i < 6; i++) p.box(i * 1.6 + (moved % 1.6), y - 0.3, 0.5, 0.16, { fill: 'steel', thick: 0, round: 0.08 });
  });
}

export default defineLesson({
  symbols: {
    v: { name: 'bottle speed', color: 'velocity', unit: 'cm/s', times: 100 },
    t: { name: 'closing time', unit: 's', digits: 2 },
    d: { name: 'distance it moves', color: 'signal', unit: 'cm', times: 100 },
    W: { name: 'width', color: 'signal', unit: 'mm', times: 1000 },
  },
  steps: [
    {
      say: 'On a busy belt, sliding fingers hang in the way even when they are wide open. Fingers on {signal:hinges} swing right up, and everything passes below.',
      alt: 'A bottle on a belt runs into an open sliding finger and falls over. Below a hand whose fingers have swung out flat, the bottles pass.',
      seconds: 10, still: 8.2,
      draw(p, t) {
        const swings = t >= 4.6, s = swings ? t - 4.6 : t, y = -3.4, pace = 1.9;
        belt(p, y, s * pace);
        if (swings) {
          p.bleed(() => { for (let i = 0; i < 6; i++) bottle(p, -4 - 2.7 * i + s * pace + 2.7, y, { fill: i % 3 === 1 ? 'rose' : 'mint' }); });
          swingHand(p, 0, 1.4, 88 * DEG, { mood: 'happy' });
          tick(p, 0, 0, s - 1.2, 0.6);
        } else {
          const hit = 1.65, x = -5.2 + pace * Math.min(s, hit), fall = ease(s, hit, hit + 0.55), on = 0.6 * ease(s, hit, hit + 0.5);
          bottle(p, x + on, y + 0.5 * fall, { fill: 'rose', turn: 88 * DEG * fall });
          slideHand(p, 0.2, y + 1.3, 1.5, { reach: 3.2, mood: s > hit ? 'worried' : 'calm' });
          cross(p, 3.4, 0, s - hit - 0.4, 0.6);
        }
        p.label(swings ? 'swung out: free road' : 'open, but in the way', 0, 4.4, swings ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'One pull turns both fingers about their {signal:hinges}, like pliers. The pads turn with them, and stand up straight only at the end.',
      alt: 'Two fingers swing down from flat to upright around their hinges and close on a bottle. The pads turn with the fingers.',
      seconds: 6, still: 2.4,
      draw(p, t) {
        const a = 88 * DEG * (1 - ease(t, 0.7, 3) + ease(t, 4.4, 5.8)), y = 1.7, hinge = 1.05;
        p.mat();
        bottle(p, 0, -3.1, { fill: 'rose', size: 1.1 });
        for (const side of [-1, 1]) p.arc(side * hinge, y, 3.8, -90 * DEG, side > 0 ? 0 : -180 * DEG, 'signal', { width: 0.07, dash: true, alpha: 0.6 });
        swingHand(p, 0, y, a, { fit: 1.1, mood: a < 0.1 ? 'happy' : 'calm' });
        p.arrow(0, y + 0.1, 0, -1.1 * during(t, 0.4, 3.9), 'force', { width: 0.3 });
        for (const side of [-1, 1]) p.spot(side * hinge, y, 0.55, (t * 0.7) % 1, 'signal');
        p.label(a < 2 * DEG ? 'pads parallel' : `${num(a / DEG)}° open`, 0, -3.7, a < 2 * DEG ? 'goal' : 'signal', 'down');
      },
    },
    {
      say: 'So this hand fits one {W:width}, 38 mm. On wider things the pads lean and push them out. On thinner ones they push up. Try it.',
      alt: 'Two hinged fingers hold a block from above. On a wide block the pads lean and their arrows point down and out. On a thin one they point up. At 38 millimetres they are level.',
      seconds: 3, still: 1.6,
      drag: { W: { label: 'Width of the thing', min: 0.01, max: 0.1, value: 0.09, step: 0.002, at: ({ W }) => [W * 30, -3.2] } },
      rule: 'Hinged pads are parallel at one {W:width} only: the one the hand was made for.',
      numbers: ({ W }) => ({ lean: Math.asin((W - FIT) / 2 / LENGTH) }),
      draw(p, t, { W, lean }) {
        const u = 60, L = LENGTH * u, y = 2.6, half = (W / 2) * u, at = y - L * Math.cos(lean), push = 1.5 + 0.12 * Math.sin((t / 3) * 4 * Math.PI);
        const flat = Math.abs(lean) < 3 * DEG, out = lean > 0;
        p.mat();
        p.box(0, -2.75, 2 * half, 2.6, { fill: 'sky', round: 0.08 });
        // `swingHand` measures its angle at the finger, the pad face sits beside it.
        swingHand(p, 0, y, lean, { length: L + 0.5, fit: FIT * u, pad: 1, mood: flat ? 'happy' : 'worried' });
        for (const side of [-1, 1]) p.arrow(side * (half + 0.55 + push * Math.cos(lean)), at + push * Math.sin(lean), -side * push * Math.cos(lean), -push * Math.sin(lean), 'force', { width: 0.3 });
        if (!flat) p.arrow(0, out ? -2.4 : -3.2, 0, out ? -1.2 : 1.2, 'danger', { width: 0.36 });
        p.label(`${num(W * 1000)} mm`, -half, -3.9, 'signal', 'down');
        p.label(flat ? 'flat: firm grip' : out ? 'pushes it out' : 'pushes it up', -4.2, 0.2, flat ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'Swinging down takes {t:time}, and the bottle rolls on. So start early, by just the {d:distance} it moves while the fingers close.',
      alt: 'Fingers start to swing while the bottle is still to the left, and close just as it arrives. On a belt almost five times as fast they must start much earlier.',
      seconds: 9, still: 7.6,
      formula: 'd = v * t',
      twice: 'Twice the {v:speed}: start twice as early.',
      numbers: (_, t) => {
        const v = t < 4.5 ? SLOW : FAST;
        return { v, t: CLOSES, d: v * CLOSES };
      },
      draw(p, t, { v, d }) {
        // Slowed down five times: the closing takes 2.4 s here.
        const s = t % 4.5, u = 26, y = -2.6, close = ease(s, 1, 3.4), left = Math.min(1, (s - 1) / 2.4), x = -d * u * (1 - left), start: P = [-d * u, y];
        belt(p, y, (s * v * u) / 4.8);
        p.fade(0.35, () => bottle(p, start[0], y, { fill: 'rose' }));
        if (x > -6.4) p.bleed(() => bottle(p, x, y, { fill: 'rose' }));
        swingHand(p, 0, 2.1, 88 * DEG * (1 - (s < 1 ? 0 : close)), { mood: s > 3.4 ? 'happy' : 'calm' });
        p.measure([start[0], y - 0.95], [0, y - 0.95], `${num(d * 100)} cm`, 'signal', { side: 'down' });
        p.arrow(-5.6, 3.3, 0.4 + v * 6, 0, 'velocity', { width: 0.3 });
        p.label(t < 4.5 ? 'slow' : 'almost 5 times as fast', -4.4, 3.5, 'velocity', 'up');
        if (s > 0.9 && s < 2) p.label('start!', 3.2, 0.4, 'goal', 'up');
        tick(p, 3.4, 0.4, s - 3.5, 0.6);
      },
    },
    {
      say: 'This suits rows of equal parts that never stop, not many sizes. When you play, think how far a bottle gets while the fingers close.',
      alt: 'On top, a hinged hand picks equal bottles off a belt. Below, it closes on a thin, a fitting and a wide block, and only the fitting one is held flat.',
      seconds: 9, still: 8.2,
      draw(p, t) {
        const beat = t % 3, moving = (t % 3) * 1.5, y = 0.5, low = -4.3;
        belt(p, y, t * 1.5);
        const close = during(beat, 0.7, 3, 0.6), up = 0.5 * during(beat, 1.5, 2.6, 0.4);
        p.bleed(() => { for (let i = -2; i < 3; i++) if (i !== 0 || beat < 1.35) bottle(p, (i * 4.5) - 2.0 + moving, y, { fill: 'rose', size: 0.7 }); });
        p.at(0, 3.4 + up, { scale: 0.55 }, () => {
          if (beat >= 1.35) p.fade(1 - ease(beat, 2, 2.35), () => bottle(p, 0, -5.2, { fill: 'rose', size: 1.27 }));
          swingHand(p, 0, -0.1, 85 * DEG * (1 - close), { fit: 1.27, length: 4.6, mood: 'happy' });
        });
        tick(p, 4.9, 3.8, t - 0.8, 0.5);
        ([[-4, 0.3, 'sky'], [0, 1.1, 'rose'], [4, 2.6, 'wood']] as const).forEach(([x, wide, fill], i) => {
          const s = t - 0.8 - i * 1.6, lean = Math.asin((wide - 1.1) / 2 / 3), a = mix(38 * DEG, lean, ease(s, 0, 0.7));
          p.at(x, low, { scale: 0.62 }, () => {
            p.box(0, 1, wide, 2, { fill, round: 0.1 });
            swingHand(p, 0, 4.1, a, { fit: 1.1, length: 3.5, pad: 1 });
          });
          if (i === 1) tick(p, x + 1.5, low + 0.6, s - 0.7, 0.4);
          else cross(p, x + (i ? 1.5 : 1.4), low + 0.6, s - 0.7, 0.4);
        });
      },
    },
  ],
  live: {
    formula: 'd = v * t',
    say: ({ swings }) => (swings ? 'So far a bottle moves while the fingers close.' : '{danger:The open fingers hang in the road.}'),
  },
  won: ({ first, last, slow, fast }) => `You closed the fingers {d:${num(first * 100)} cm} before the bottle at ${num(slow * 100)} cm/s, and {d:${num(last * 100)} cm} before it at {v:${num(fast * 100)} cm/s}: a faster bottle gets further while they swing.`,
});
