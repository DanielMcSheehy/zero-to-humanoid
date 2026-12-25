import { clamp, cross, DEG, defineLesson, ease, mix, num, swing, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { css, heat } from '../../viz/palette.ts';

// The muscle of the game: threads of fixed length wound around a tube, and an elbow with a pulley.
const LENGTH = 0.34, RADIUS = 0.015, ANGLE = 25 * DEG, THREAD = LENGTH / Math.cos(ANGLE);
const AREA = Math.PI * RADIUS ** 2, A = 3 / Math.tan(ANGLE) ** 2, B = 1 / Math.sin(ANGLE) ** 2;
const PULLEY = 0.04, FOREARM = 0.32, LEVEL = 90 * DEG, FULL = 125 * DEG;
const WEIGHT = 4.7; // N·m that hand and forearm ask of the elbow when they are level
const PUSH = 5; // N on the hand

const pull = (kpa: number, short: number) => Math.max(0, kpa * 1000 * AREA * (A * (1 - short) ** 2 - B));
/** Firmness (N/cm) that one muscle gives to the hand. */
const firm = (kpa: number, short: number) => ((kpa * 1000 * AREA * 2 * A * (1 - short)) / LENGTH) * (PULLEY / FOREARM) ** 2 / 100;
const frontShort = (elbow: number) => (PULLEY * elbow) / LENGTH, backShort = (elbow: number) => (PULLEY * (FULL - elbow)) / LENGTH;
/** Air for the front muscle (kPa) that holds the arm level against the air in the back one. */
const frontFor = (back: number) => (WEIGHT / PULLEY + pull(back, backShort(LEVEL))) / pull(1, frontShort(LEVEL));
/** Where the elbow comes to rest when something presses on the hand. */
function rest(front: number, back: number, push: number): number {
  let low = 0, high = FULL;
  for (let i = 0; i < 30; i++) {
    const a = (low + high) / 2;
    if ((pull(front, frontShort(a)) - pull(back, backShort(a))) * PULLEY > (WEIGHT + push * FOREARM) * Math.sin(a)) low = a;
    else high = a;
  }
  return low;
}

const tint = (kpa: number) => (kpa < 3 ? 'shell' : css(heat(0.1 + (0.9 * kpa) / 300)));
/** Radius along a tube that is tied at both ends, as a share of its middle. */
const bulge = (k: number) => 0.45 + 0.55 * Math.sqrt(Math.max(0, 1 - (2 * k - 1) ** 6));
function tube(p: Pen, x: number, top: number, long: number, r: number, fill: string): void {
  const side = (s: number) => Array.from({ length: 21 }, (_, i): P => [x + s * r * bulge(i / 20), top - (long * i) / 20]);
  p.shape([...side(1), ...side(-1).reverse()], { fill });
  for (const y of [top, top - long]) p.box(x, y, 0.8 * r + 0.2, 0.34, { fill: 'brass', round: 0.08, thick: 0.05 });
}
/** The tube in its braid. `long` in the units of the picture, `scale` units for one metre: the threads give the width. */
function muscle(p: Pen, x: number, top: number, long: number, scale: number, fill: string): number {
  const cos = Math.min(0.995, long / scale / THREAD), turns = (THREAD * Math.sin(ANGLE)) / (2 * Math.PI * RADIUS), r = (scale * THREAD * Math.sqrt(1 - cos * cos)) / (2 * Math.PI * turns);
  tube(p, x, top, long, r, fill);
  for (const way of [1, -1]) for (let i = 0; i < 8; i++) {
    let line: P[] = [];
    for (let k = 0; k <= 30; k++) {
      const a = (i / 8 + (way * turns * k) / 30) * 2 * Math.PI, seen = Math.sin(a) > -0.05;
      if (seen) line.push([x + r * bulge(k / 30) * Math.cos(a), top - (long * k) / 30]);
      if (!seen || k === 30) {
        p.line(line, 'graphite', { width: 0.055 });
        line = [];
      }
    }
  }
  return r;
}

interface Arm { x: number; y: number; scale: number; front: number; back: number; elbow: number }
/** The machine of the game from the side: two muscles, a pulley and a forearm. Returns the hand. */
function machine(p: Pen, { x, y, scale, front, back, elbow }: Arm): P {
  const r = PULLEY * scale, top = y + 0.46 * scale, hand: P = [x + FOREARM * scale * Math.sin(elbow), y - FOREARM * scale * Math.cos(elbow)];
  p.box(x, top + 0.2, 4.6 * r, 0.5, { fill: 'graphite', round: 0.12 });
  for (const [side, short, kpa] of [[1, frontShort(elbow), front], [-1, backShort(elbow), back]] as const) {
    const long = LENGTH * (1 - short) * scale;
    p.line([[x + side * r, top - long], [x + side * r, y]], 'graphite', { width: 0.12 });
    if (kpa > 0) muscle(p, x + side * r, top, long, scale, tint(kpa));
  }
  p.disc(x, y, r, { fill: 'brass' });
  p.bar([x, y], hand, 0.36, { fill: 'shell' });
  p.disc(x, y, 0.4 * r, { fill: 'graphite', thick: 0.04 });
  p.disc(...hand, 0.42, { fill: 'sky' });
  return hand;
}

export default defineLesson({
  symbols: {
    k: { name: 'firmness', color: 'force', unit: 'N/cm', digits: 1 },
    k_front: { name: 'front', color: 'force', unit: 'N/cm', digits: 1 },
    k_back: { name: 'back', color: 'force', unit: 'N/cm', digits: 1 },
  },
  steps: [
    {
      say: 'A rubber tube gets {danger:longer} when you blow it up. In a braid it gets {goal:shorter} and lifts: a soft muscle for robots that work close to people.',
      alt: 'Two hanging tubes with a weight are blown up. The plain one gets longer and its weight sinks. The one in a braid gets shorter and lifts.',
      seconds: 7,
      still: 4.5,
      draw(p, t) {
        const air = ease(t, 0.8, 3.2) - ease(t, 5.8, 6.8), top = 3.7;
        p.floor(-4.3);
        p.box(0, 4, 11, 0.5, { fill: 'graphite', round: 0.12 });
        const plain = mix(5.1, 6.15, air), braided = mix(5.1, 3.9, air);
        tube(p, -3, top, plain, mix(0.3, 0.75, air), tint(200 * air));
        muscle(p, 3, top, braided, 15, tint(200 * air));
        for (const [x, long] of [[-3, plain], [3, braided]]) {
          p.line([[x, top - long], [x, top - long - 0.5]], 'graphite', { width: 0.12 });
          p.box(x, top - long - 0.95, 1.7, 0.9, { fill: 'iron' });
          p.line([[x - 1.9, top - 6.05], [x + 1.9, top - 6.05]], '#8d97ad', { width: 0.06, dash: true });
        }
        if (air > 0.6) p.label('longer', -4, -0.4, 'danger', 'left');
        if (air > 0.6) p.label('shorter', 4.1, 0.6, 'goal', 'right');
        cross(p, -4.7, 2.2, t - 3, 0.5);
        tick(p, 4.9, 2.2, t - 3, 0.5);
      },
    },
    {
      say: 'Look at one diamond of the braid. Its threads cannot stretch, so when air makes it wider, it must get shorter.',
      alt: 'A braided muscle, and one of its diamonds drawn large. The four threads keep their length while the diamond gets wide and low.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const k = swing(t, 6), turn = mix(25, 43, k) * DEG, long = THREAD * Math.cos(turn);
        p.mat();
        const r = muscle(p, -4, 4.3, long * 24, 24, tint(260 * k));
        p.measure([-4 - r - 0.35, 4.3], [-4 - r - 0.35, 4.3 - long * 24], `${num(100 * long)} cm`, 'signal', { side: 'down' });
        const side = 4.1, w = side * Math.sin(turn), h = side * Math.cos(turn), x = 2, y = 0.3;
        const corners: P[] = [[x, y + h], [x + w, y], [x, y - h], [x - w, y]];
        p.area(corners, tint(260 * k), 0.7);
        corners.forEach((c, i) => p.bar(c, corners[(i + 1) % 4], 0.26, { fill: 'graphite' }));
        corners.forEach((c) => p.disc(...c, 0.24, { fill: 'steel', thick: 0.04 }));
        for (const s of [-1, 1]) p.arrow(x, y, s * (w - 0.3), 0, 'force', { width: 0.3 });
        p.measure([x - w, -3.95], [x + w, -3.95], 'width', 'signal', { side: 'down' });
        p.label('same length', x + w / 2 + 0.2, y + h / 2 + 0.1, 'signal', 'right');
      },
    },
    {
      say: 'But air is springy, and a muscle can only {force:pull}. Alone, it gives way at every knock. With a partner, it stands firm.',
      alt: 'Two arms get the same knock from a ball. The arm with one muscle swings far down. The arm with two muscles hardly moves.',
      seconds: 5,
      still: 1.5,
      draw(p, t) {
        p.mat();
        const hit = 1, s = t - hit, both = frontFor(120), scale = 10.8, level = -1.2;
        // Swings after the knock, each around its own firmness: the firm arm moves less, and faster.
        for (const [x, front, back, size, beat] of [[-4.7, frontFor(0), 0, 34, 3.2], [0.9, both, 120, 7, 8.5]]) {
          const drop = s > 0 ? size * DEG * Math.exp(-1.1 * s) * Math.sin(beat * s) * (1 - ease(t, 4.2, 4.9)) : 0;
          const hand = machine(p, { x, y: level, scale, front, back, elbow: LEVEL - drop });
          const bounce = s < 0 ? level + 0.85 + 4.9 * s * s : level + 0.85 + 2.6 * s - 4.9 * s * s, fall = Math.min(4, bounce);
          if (s < 0 || fall > -4.4) p.disc(hand[0] + Math.max(0, s) * 1.2, Math.max(-4.2, fall), 0.4, { fill: 'rubber' });
          p.line([[x + 0.8, level], [x + 4.7, level]], 'goal', { width: 0.08, dash: true });
        }
        p.label('one muscle', -3.1, -3.7, 'danger', 'down');
        p.label('two muscles', 2.9, -3.7, 'goal', 'down');
      },
    },
    {
      say: 'Pump air into both (100 kPa is 1 bar). They {force:pull} against each other, so the arm stays where it is, but the firmness of both adds up.',
      alt: 'An arm with two muscles and a weight pressing on the hand. With more air in both muscles, the pull arrows grow and the hand sinks less.',
      drag: { air: { label: 'Air in the back muscle', min: 0, max: 140, value: 0, step: 5, unit: 'kPa', at: ({ air }) => [-5.2, -3.4 + (6.6 * air) / 140] } },
      numbers({ air }) {
        const k_front = firm(frontFor(air), frontShort(LEVEL)), k_back = firm(air, backShort(LEVEL));
        return { k_front, k_back, k: k_front + k_back };
      },
      formula: 'k = k_front + k_back',
      twice: 'Twice the air in both muscles: twice the {k:firmness}.',
      seconds: 4,
      still: 2,
      draw(p, t, { air }) {
        const press = track(t, [[0, 0], [1, 1], [3, 1], [4, 0]]), front = frontFor(air), x = -1.4, y = -1, scale = 11.2;
        p.mat();
        p.box(-5.2, -0.1, 0.5, 7.2, { fill: 'white', round: 0.25 });
        if (air > 0) p.box(-5.2, -3.4 + (3.3 * air) / 140, 0.3, (6.6 * air) / 140 + 0.2, { fill: tint(air), round: 0.15, thick: 0 });
        const sunk = rest(front, air, PUSH), elbow = mix(LEVEL, sunk, press), hand = machine(p, { x, y, scale, front, back: air, elbow });
        for (const [side, kpa, short] of [[1, front, frontShort(LEVEL)], [-1, air, backShort(LEVEL)]] as const) {
          const force = pull(kpa, short);
          if (force === 0) continue;
          p.arrow(x + side * 1.25, y + 0.5, 0, force * 0.005, 'force', { width: 0.3 });
          p.label(`${num(force)} N`, x + side * 1.35, y + 0.5 + force * 0.0025, 'force', side > 0 ? 'right' : 'left');
        }
        const level = x + FOREARM * scale;
        p.line([[x + 0.6, y], [level + 1.4, y]], 'goal', { width: 0.08, dash: true });
        p.arrow(hand[0], hand[1] + 0.45 + 1.1 * clamp(press * 2), 0, -1.1 * clamp(press * 2), 'force', { width: 0.26 });
        if (press > 0.5) p.label(`gives way ${num(100 * FOREARM * Math.cos(sunk), 1)} cm`, hand[0], hand[1] - 0.5, 'signal', 'down');
      },
    },
    {
      say: 'Your own arm does this: tense both sides and it goes stiff. In the game, look who is coming, and watch both {force:pull} arrows.',
      alt: 'A robot arm holds a cup. Relaxed, a bump shakes it and water spills. With both muscles tense, the same bump hardly moves it.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const tense = ease(t, 3.6, 4.4), since = t < 4 ? t - 1 : t - 5.6, shake = since > 0 ? Math.exp(-1.6 * since) * Math.sin(since * mix(7, 16, tense)) * mix(0.3, 0.035, tense) : 0;
        p.floor(-4.2);
        const elbow: P = [-2.4, -2], shoulder: P = [-3.4, 3.2], hand: P = [elbow[0] + 5.4 * Math.cos(shake), elbow[1] + 5.4 * Math.sin(shake) + 0.5];
        for (const side of [1, -1]) p.at((elbow[0] + shoulder[0]) / 2 + side * 0.62, 0.8, { turn: 0.19 }, () => {
          const fat = mix(0.32, 0.62, side > 0 ? 0.35 + 0.65 * tense : tense);
          p.shape(Array.from({ length: 24 }, (_, i): P => [fat * Math.cos((i * 15) * DEG), 2 * Math.sin((i * 15) * DEG)]), { fill: tint(mix(40, 270, tense)) });
        });
        p.bar(shoulder, elbow, 0.62, { fill: 'shell' });
        p.bar(elbow, hand, 0.6, { fill: 'shell' });
        p.disc(...shoulder, 0.7, { fill: 'graphite' });
        p.disc(...elbow, 0.56, { fill: 'graphite' });
        p.disc(...hand, 0.5, { fill: 'sky' });
        p.shape([[hand[0] - 0.75, hand[1] + 2], [hand[0] - 0.55, hand[1] + 0.45], [hand[0] + 0.55, hand[1] + 0.45], [hand[0] + 0.75, hand[1] + 2]], { fill: 'rose', round: 0.12 });
        if (tense < 0.5 && since > 0.15) for (let i = 0; i < 4; i++) {
          const s = since - 0.15 - 0.08 * i, y = hand[1] + 2 + 3 * s - 5 * s * s;
          if (s > 0 && y > -4.1) p.disc(hand[0] + (i - 1.5) * (0.5 + s), y, 0.16, { fill: '#6db7e8', thick: 0 });
        }
        if (since > -0.5 && since < 0.25) p.arrow(hand[0] + 2.2, hand[1] - 1.7, -0.9, 0.9, 'force', { width: 0.34 });
        for (const side of [1, -1]) p.arrow(-2.9 + side * 1.65 , 0.1, -0.19, 0.6 + 1.3 * tense, 'force', { width: 0.3 });
        p.label(tense > 0.5 ? 'both tense: firm' : 'relaxed: soft', 2.6, 3.7, tense > 0.5 ? 'goal' : 'danger', 'up');
      },
    },
  ],
  live: { formula: 'k = k_front + k_back', say: ({ soft }) => (soft ? 'A friend will press the hand down with {force:8 N}.' : 'A ball will fall on the hand.') },
  won: ({ ball, friend, front, back }) => `{k:${num(ball, 1)} N/cm} for the ball, with ${num(front)} N against ${num(back)} N. {k:${num(friend, 1)} N/cm} for the friend. The pulls cancel, but the firmness adds up, so one arm can be soft or firm.`,
});
