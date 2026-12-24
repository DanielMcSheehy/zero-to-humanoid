import { DEG, clamp, cross, defineLesson, ease, mix, num, swing, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { PARTS, SOFT, air, chain, curl, drawCurl, hand, plates, puffer, turnOf } from './learn-l8b-soft.ts';
import type { Ball } from './learn-l8b-soft.ts';

/** Two rubber fingers of the hand, from the side. Both feel the thing between them. */
function fingers(p: Pen, x: number, y: number, half: number, part: number, kPa: number, balls: readonly Ball[] = []): { at: P; into: P; press: number }[] {
  return [-1, 1].flatMap((side) => {
    const root: P = [x + side * half, y], { bends, spots } = curl(root, side, part, kPa, balls);
    drawCurl(p, root, side, part, bends);
    return spots;
  });
}

/** A tank of water that the hand reaches into. */
const water = (p: Pen, floor: number) => p.fade(0.35, () => p.box(0, floor + 2.6, 7, 5.2, { fill: 'sky', round: 0.2, thick: 0 }));

/** The finger cut open: chambers on a strip that keeps its length. `bend` is the angle of each chamber. */
const ROOM = 1.7, TALL = 1.7;
function cutOpen(p: Pen, x: number, y: number, bend: number, count: number, t: number, kPa: number): void {
  const low: P[] = [[x, y]], top: P[] = [[x, y + TALL]];
  let a = 0;
  for (let i = 0; i < count; i++) {
    const [lx, ly] = low[i], mid = a - bend / 2, next = a - bend;
    const lx2 = lx + ROOM * Math.cos(mid), ly2 = ly + ROOM * Math.sin(mid), out = (u: number, w: number): P => {
      // u runs along the chamber, w from the strip outwards.
      const turn = mix(a, next, u);
      return [mix(lx, lx2, u) - w * TALL * Math.sin(turn), mix(ly, ly2, u) + w * TALL * Math.cos(turn)];
    };
    p.shape([out(0.03, 0), out(0.97, 0), out(0.97, 0.97), out(0.5, 1.04), out(0.03, 0.97)], { fill: 'rose', round: 0.12 });
    p.shape([out(0.15, 0.16), out(0.85, 0.16), out(0.85, 0.84), out(0.15, 0.84)], { fill: 'white', round: 0.16, thick: 0 });
    p.fade(0.1 + kPa / 130, () => p.shape([out(0.15, 0.16), out(0.85, 0.16), out(0.85, 0.84), out(0.15, 0.84)], { fill: 'pressure', round: 0.16, thick: 0 }));
    const balls = Math.round(mix(2, 7, clamp(kPa / 60)));
    for (let k = 0; k < balls; k++) air(p, ...out(mix(0.24, 0.76, swing(t + k * 1.7, 1.9 + 0.23 * k)), mix(0.26, 0.74, swing(t + k * 0.9, 1.5 + 0.31 * k))), 0.1);
    low.push([lx2, ly2]);
    a = next;
    top.push([lx2 - TALL * Math.sin(a), ly2 + TALL * Math.cos(a)]);
  }
  p.line(low, 'shell', { width: 0.26 });
  p.line(low, 'signal', { width: 0.07 });
  p.line(top, 'pressure', { width: 0.12 });
}

const ROOT: P = [0.1, 3.1], PART = 0.86, HALF = 1.25, REACH = 0.72;
const tipAt = (kPa: number): P => chain(ROOT, 1, PART, new Array<number>(PARTS).fill(kPa * SOFT))[PARTS];

export default defineLesson({
  symbols: {
    a: { name: 'curl', color: 'goal', unit: '°', times: 1 / DEG },
    p: { name: 'air pressure', color: 'pressure', unit: 'kPa' },
    c: { name: 'softness', unit: '°/kPa', digits: 1, times: 1 / DEG },
  },
  steps: [
    {
      say: 'A pufferfish is soft, slippery and alive. Hard jaws {danger:hurt} it. Rubber fingers full of air close around it {goal:gently}.',
      alt: 'Two hard plates squeeze a pufferfish, which looks unhappy. Then a hand with two rubber fingers curls them around the fish and lifts it.',
      seconds: 10, still: 8.6,
      draw(p, t) {
        const [i, s] = turnOf(t, 5, 2), floor = -4, r = 1.3, shut = ease(s, 1, 2), up = i === 1 ? 0.9 * ease(s, 2.4, 3.4) : 0, y = floor + 2.9 + up, top = y + 2.75 + 1.2 * (1 - ease(s, 0, 0.9));
        p.floor(floor);
        water(p, floor);
        if (i === 0) {
          hand(p, 0, top, 4.6, s > 1.8 ? 'worried' : 'calm');
          const squash = 0.16 * ease(s, 1.6, 2);
          puffer(p, 0, y, r - squash, t * (s > 1.6 ? 2.4 : 1), s > 1.6 ? -1 : 1);
          plates(p, 0, top, mix(2, r - squash + 0.02, shut), 3.5);
          if (s > 1.7) for (const side of [-1, 1]) p.arrow(side * (r + 2), y, -side * 1.3, 0, 'force', { width: 0.34 });
          cross(p, 4.3, 1.6, s - 2, 0.6);
        } else {
          hand(p, 0, top, 4.2, s > 2.2 ? 'happy' : 'calm');
          puffer(p, 0, y, r, t);
          fingers(p, 0, top, HALF, REACH, mix(-14, 40, shut), [{ x: 0, y, r }]);
          tick(p, 4.3, 1.6, s - 3, 0.6);
        }
      },
    },
    {
      say: 'Cut one open. {p:Air} makes the chambers longer. The {signal:strip} underneath cannot stretch. One side grows, one cannot: the finger curls.',
      alt: 'A rubber finger cut open: a row of chambers on a flat strip. Air balls stream in, the top gets longer than the strip, and the row bends down like an arch.',
      seconds: 9, still: 5,
      draw(p, t) {
        const k = ease(t, 1.4, 4.6) - ease(t, 7.8, 8.8), kPa = 60 * k, count = 4, bend = 0.29 * k;
        p.mat();
        p.box(-5.3, 2.65, 1, 2.4, { fill: 'graphite' });
        if (t > 1.1 && t < 4.7) for (let i = 0; i < 4; i++) air(p, -5.7 + ((t * 1.4 + i * 0.3) % 1.2), 2.7, 0.13);
        cutOpen(p, -4.8, 1.8, bend, count, t, kPa);
        // The two lengths, drawn straight, to compare.
        const strip = ROOM * count, long = strip + TALL * bend * count;
        p.box(-4.8 + long / 2 - 0.6, -2.6, long, 0.3, { fill: 'pressure', round: 0.08 });
        p.box(-4.8 + strip / 2 - 0.6, -3.8, strip, 0.3, { fill: 'signal', round: 0.08 });
        p.label('top grows', -4.8 + long - 0.6, -2.6, 'pressure', 'right');
        p.label('strip stays', -4.8 + strip - 0.6, -3.8, 'signal', 'right');
      },
    },
    {
      say: 'Drag the tip. Air in curls the finger. Air out bends it the {signal:other way}: that opens the hand wide.',
      alt: 'A rubber finger with a yellow knob at its tip. With more air it curls into a hook. With suction it bends outwards.',
      seconds: 4, still: 2,
      drag: { p: { label: 'Air pressure', min: -20, max: 50, value: 0, step: 1, at: ({ p }) => tipAt(p) } },
      numbers: ({ p }) => ({ c: PARTS * SOFT, a: PARTS * SOFT * p }),
      formula: 'a = c * p',
      twice: 'Twice the {p:pressure}: twice the {a:curl}, as long as nothing is in the way.',
      draw(p, _, { p: kPa, a }) {
        const bends = new Array<number>(PARTS).fill(kPa * SOFT), tip = tipAt(kPa), last = a, r = 0.9;
        p.mat();
        p.box(ROOT[0], ROOT[1] + 0.45, 1.7, 0.9, { fill: 'graphite', round: 0.15 });
        p.line([ROOT, [ROOT[0], ROOT[1] - PARTS * PART]], 'white', { width: 0.07, dash: true });
        drawCurl(p, ROOT, 1, PART, bends, 0.75);
        if (Math.abs(a) > 0.03) p.twist(...ROOT, 1.8, -Math.PI / 2, -clamp(last, -2, 3.4), kPa < 0 ? 'signal' : 'goal', { width: 0.24 });
        if (kPa !== 0) {
          // Where the tip points.
          p.arrow(tip[0] - Math.sin(a) * 0.5, tip[1] - Math.cos(a) * 0.5, -Math.sin(a) * r, -Math.cos(a) * r, kPa < 0 ? 'signal' : 'goal', { width: 0.2 });
        }
        // The gauge.
        p.box(4.6, 0, 1, 7, { fill: 'white', round: 0.25 });
        p.line([[4.2, -1.6], [5, -1.6]], '#8d97ad', { width: 0.06 });
        p.box(4.6, -1.6 + (kPa * 0.08) / 2, 0.6, Math.max(0.03, Math.abs(kPa) * 0.08), { fill: 'pressure', round: 0.05, thick: 0 });
        p.label(kPa < 0 ? 'suction' : `${num(kPa)} kPa`, 4.1, -1.6 + kPa * 0.08, 'pressure', 'left');
        p.label(kPa < 0 ? `opens ${num(-a / DEG)}°` : `curls ${num(a / DEG)}°`, ROOT[0] - 0.6, -3.8, kPa < 0 ? 'signal' : 'goal', 'down');
      },
    },
    {
      say: 'A fish stops the curl: the finger takes its shape. {p:More air} cannot bend it further now, so it {force:presses harder}.',
      alt: 'Two rubber fingers curl until they lie on a fish. Dashed lines show how far they would curl alone. As the air gauge climbs, the fingers hardly move but the arrows on the fish grow until it hurts.',
      seconds: 10, still: 5,
      draw(p, t) {
        const kPa = track(t, [[0, 0], [0.4, 0], [3, 35], [5, 35], [8, 90], [9.4, 90]]), top = 3.3, r = 1.75, ball = { x: -0.8, y: -0.4, r }, hurt = kPa > 72;
        p.mat();
        hand(p, ball.x, top, 5, hurt ? 'worried' : 'calm');
        if (kPa > 4) for (const side of [-1, 1]) p.line(chain([ball.x + side * 1.75, top], side, 0.84, new Array<number>(PARTS).fill(Math.min(kPa, 45) * SOFT)).slice(0, 8), 'white', { width: 0.08, dash: true });
        puffer(p, ball.x, ball.y, r, t * (hurt ? 2 : 1), hurt ? -1 : 1);
        const spots = fingers(p, ball.x, top, 1.75, 0.84, kPa, [ball]);
        for (const { at, into, press } of spots) p.arrow(at[0] - into[0] * (0.55 + press * 6), at[1] - into[1] * (0.55 + press * 6), into[0] * press * 6, into[1] * press * 6, 'force', { width: 0.26 });
        p.box(5.1, -0.4, 0.9, 6.6, { fill: 'white', round: 0.25 });
        p.box(5.1, -3.5 + (kPa * 0.066) / 2, 0.55, Math.max(0.03, kPa * 0.066), { fill: 'pressure', round: 0.05, thick: 0 });
        p.label(`${num(kPa)} kPa`, 5.1, 3, 'pressure', 'up');
        if (kPa > 34) p.label(hurt ? 'too hard' : 'holds', ball.x, -4.2, hurt ? 'danger' : 'goal', 'down');
      },
    },
    {
      say: 'Good for fish, fruit and bread. Bad for {danger:heavy or prickly} things. In the game, look: do the open fingers fit around the fish?',
      alt: 'The rubber hand lifts an apple, then a loaf of bread. Then it grabs a cactus: a thorn pricks a finger, air leaks out, and the finger goes straight and limp.',
      seconds: 10.5, still: 6,
      draw(p, t) {
        const [i, s] = turnOf(t, 3.5, 3), prick = i === 2, floor = -3.7, r = [1.15, 1.25, 1][i], leak = prick ? ease(s, 1.7, 2.6) : 0, shut = ease(s, 0.9, 1.6) - (prick ? 0 : ease(s, 3.2, 3.5));
        const up = prick ? 0 : 1 * (ease(s, 1.7, 2.3) - ease(s, 2.7, 3.2)), y = floor + 2.9 + up, top = y + 2.75 + 1.2 * (1 - ease(s, 0.1, 0.8));
        p.floor(floor);
        p.box(0, floor + (2.9 - r) / 2, 0.8, 2.9 - r, { fill: 'wood', round: 0.05 });
        hand(p, 0, top, 4.2, leak > 0.4 ? 'worried' : up > 0.6 ? 'happy' : 'calm');
        if (i === 0) {
          p.line([[0, y + r * 0.8], [0.12, y + r + 0.35]], 'graphite', { width: 0.12 });
          p.disc(0, y, r, { fill: '#d9483b' });
          p.shape([[0.1, y + r + 0.1], [0.55, y + r + 0.45], [0.75, y + r + 0.15]], { fill: '#4f9a4f', round: 0.08, thick: 0.03 });
        } else if (i === 1) {
          p.box(0, y, 2 * r, 1.9 * r, { fill: '#d29a57', round: 0.8 });
          for (const x of [-0.6, 0, 0.6]) p.line([[x - 0.18, y + 0.35], [x + 0.18, y + 0.85]], '#a86f35', { width: 0.12 });
        } else {
                    p.box(0, y, 1.6 * r, 2.1 * r, { fill: '#58a05c', round: 0.75 });
          for (let k = 0; k < 6; k++) for (const side of [-1, 1]) p.line([[side * 0.78, y - 0.8 + k * 0.33], [side * 1.12, y - 0.75 + k * 0.33]], 'ink', { width: 0.05 });
        }
        fingers(p, 0, top, HALF, REACH, mix(-12, 38, shut) * (1 - leak), [{ x: 0, y, r: prick ? 0.95 : r }]);
        if (leak > 0) for (let k = 0; k < 4; k++) { const u = (s * 1.3 + k / 4) % 1; air(p, 1.6 + 2 * u, y + 0.3 + 0.5 * u * (k - 1.5), 0.12, 1 - u); }
        p.label(['apple', 'bread', leak > 0.1 ? 'air leaks out' : 'cactus'][i], 0, floor - 0.3, prick ? 'danger' : 'goal', 'down');
        if (prick) cross(p, 4.4, 1.6, s - 2.3, 0.6);
        else tick(p, 4.4, 1.6, s - 2.2, 0.6);
      },
    },
  ],
  live: {
    formula: 'a = c * p',
    say: ({ p, F }) => (F > 0.2 ? `The fish stops the curl and feels {force:${num(F, 1)} N}.` : p < -2 ? 'Suction: the fingers open wide.' : 'Nothing in the way: air only bends.'),
    every: 0.25,
  },
  won: ({ open, hold, most }) => `${open < -2 ? `Suction (${num(open)} kPa) opened the fingers around the big fish. Then ` : ''}{p:${num(hold)} kPa} curled the fingers until the fish stopped them. The rest pressed with {force:${num(most, 1)} N} at most.`,
});
