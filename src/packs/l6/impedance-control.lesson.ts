import { axes, chip, clamp, crate, cross, defineLesson, during, ease, face, mix, motor, num, robot, rope, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { ghostSpring, sideArm } from './learn-l6-touch.ts';

// From the game: a visitor leans 10 cm into the hand at 0.14 m/s and likes 16 N at most; a load pulls with 10 N.
const LEAN = 0.1, PACE = 0.14, OUCH = 16, LOAD = 10, NEAR = 0.035;

/** 0 is let go, 1 is home again, with a small swing. */
const back = (s: number) => (s <= 0 ? 0 : 1 - Math.exp(-2.6 * s) * Math.cos(5 * s));
const wire = (k: number) => 0.07 + 0.2 * (k / 800);
/** A visitor of the game: a soft belly in front, a body on wheels. `x`, `y` is where the belly touches. */
function visitor(p: Pen, x: number, y: number, ground: number, mood: 'happy' | 'calm' | 'dizzy' | 'worried' = 'happy', size = 1): void {
  const h = (ground - y) / size;
  p.at(x, y, { scale: size }, () => {
    p.bar([1.35, -0.8], [1.35, h + 0.35], 0.32, { fill: 'graphite' });
    for (const side of [-0.42, 0.42]) p.disc(1.35 + side, h + 0.35, 0.35, { fill: 'rubber' });
    p.box(1.35, -0.25, 1.4, 1.7, { fill: 'shell', round: 0.2 });
    p.box(0.35, 0, 0.7, 1.15, { fill: 'rose', round: 0.34 });
    p.box(1.35, 1.2, 1.3, 1.05, { fill: 'rose', round: 0.2 });
    face(p, 1.3, 1.2, 1.02, mood, -0.6);
  });
}

export default defineLesson({
  symbols: {
    F: { name: 'push back', color: 'force', unit: 'N', digits: 1 },
    k: { name: 'stiffness', unit: 'N/m' },
    x: { name: 'pushed in', color: 'signal', unit: 'cm', digits: 1, times: 100 },
    b: { name: 'damping', unit: 'N·s/m' },
    v: { name: 'speed', color: 'velocity', unit: 'cm/s', times: 100 },
  },
  steps: [
    {
      say: 'People will bump into a robot, so its hand should give way. This one yields and comes back as if a spring held it, but there is none inside.',
      alt: 'A robot leans on the hand of a robot arm. The hand gives way and swings back. Then a magnifying glass over the elbow shows a motor and a chip, no spring.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        const lean = ease(t, 0.8, 2), x = 0.6 - 1.6 * (lean - (t > 2.7 ? back(t - 2.7) : 0)), glass = ease(t, 5, 5.8) - ease(t, 8.4, 9);
        p.floor(-4.2);
        p.fade(during(t, 0.1, 5), () => {
          p.line([[-3.2, 0.1], [-3.2, 1.7]], '#7c869b', { width: 0.14, alpha: 0.7 });
          ghostSpring(p, [-3.2, 0.9], [x - 0.5, 0.9], { width: 0.8, alpha: 0.7 });
        });
        const elbow = sideArm(p, [-4.6, -4.2], [x, 0.9], { bend: -1, height: 3.4, link: 3.3, r: 0.55, mood: lean > 0.5 && t < 2.9 ? 'worried' : 'calm' });
        visitor(p, t < 2.7 ? x + 0.55 + 1 - ease(t, 0.1, 0.8) : mix(-0.45, 2.6, ease(t, 2.7, 3.4)), 0.9, -4.2, 'happy', 1.35);
        if (glass <= 0) return;
        p.at(...elbow, { scale: glass }, () => {
          p.disc(0, 0, 2.05, { fill: 'graphite' });
          p.disc(0, 0, 1.85, { fill: 'white', thick: 0 });
          motor(p, -0.75, 0.1, 0.75, 0.6 * Math.sin(t * 3));
          chip(p, 0.95, 0.1, 'CPU', { w: 1.25, h: 0.9, legs: 3 });
          p.line([[0.1, 0.1], [0.32, 0.1]], 'electric', { width: 0.12 });
        });
        p.label('a motor that acts like a spring', elbow[0], elbow[1] + 2.1, 'signal', 'up');
      },
    },
    {
      say: 'You choose the {k:stiffness}. Try to please both: the visitor who leans on the hand, and the load that hangs on it.',
      alt: 'Left, a visitor leans ten centimetres into a hand on a spring. Right, a crate hangs on the same hand. A stiff spring hurts the visitor, a soft one lets the crate sag.',
      seconds: 4,
      still: 2,
      drag: { k: { label: 'Stiffness', min: 40, max: 800, value: 600, log: true, at: ({ k }) => [mix(-3.4, 3.4, Math.log(k / 40) / Math.log(20)), -4.2] } },
      numbers: ({ k }) => ({ F: k * LEAN, x: LOAD / k }),
      draw(p, t, { k, F, x }) {
        const M = 12, sway = 0.03 * Math.sin((t / 4) * TAU), hurt = F > OUCH, sags = x > NEAR, hand: P = [-3.1 - LEAN * M + sway, 0.2], hang: P = [2.9, 2.6 - x * M + sway], w = wire(k);
        p.floor(-3.2);
        p.line([[-3.4, -4.2], [3.4, -4.2]], '#8d97ad', { width: 0.14 });
        for (const side of [-1, 1]) ghostSpring(p, [side * 4.3, -3.85], [side * 5.3, -3.85], { turns: 4, width: 0.45, wire: side < 0 ? wire(40) : wire(800) });
        // Left: the visitor pushes the hand in by 10 cm, whatever the spring says.
        p.box(-5.85, 0.2, 0.3, 1.8, { fill: 'graphite' });
        ghostSpring(p, [-5.7, 0.2], [hand[0] - 0.4, 0.2], { turns: 5, wire: w, alpha: 1 });
        p.arc(-3.1, 0.2, 0.45, 0, TAU, 'goal', { width: 0.07 });
        visitor(p, hand[0] + 0.42, 0.2, -3.2, hurt ? 'dizzy' : 'happy', 1.1);
        p.disc(...hand, 0.42, { fill: 'brass' });
        p.arrow(hand[0], 2.9, Math.min(4.2, 0.25 + F * 0.05), 0, 'force', { width: 0.34 });
        p.label(`${num(F)} N`, hand[0] + 0.2, 3.1, 'force', 'up');
        (hurt ? cross : tick)(p, -5.3, 3.9, 1, 0.42);
        // Right: the same spring, upright, with 1 kg on it.
        p.box(2.9, 4.65, 1.8, 0.3, { fill: 'graphite' });
        ghostSpring(p, [2.9, 4.5], [hang[0], hang[1] + 0.4], { turns: 5, wire: w, alpha: 1 });
        p.arc(2.9, 2.6, 0.45, 0, TAU, 'goal', { width: 0.07 });
        rope(p, [hang, [hang[0], hang[1] - 0.9]]);
        crate(p, hang[0], hang[1] - 1.5, 1.3, '10 N');
        p.disc(...hang, 0.42, { fill: 'brass' });
        p.measure([4, 2.6], [4, hang[1]], `${num(100 * x, 1)} cm`, 'signal', { side: 'right' });
        (sags ? cross : tick)(p, 5.1, 3.9, 1, 0.42);
      },
    },
    {
      say: 'The {F:push back} has two parts. The spring part grows the further you {x:push in}. The damper part is there only while you {v:move}.',
      alt: 'A visitor walks into the hand, then stands still. A graph below stacks two parts of the push: one grows with the distance, the other is a block that ends when the visitor stops.',
      seconds: 9,
      still: 3.4,
      formula: 'F = k * x + b * v',
      twice: 'Twice the {k:stiffness}: twice the spring part. The {b:damping} calms the swing when the visitor leaves.',
      numbers(_, t) {
        const real = clamp((t - 0.6) / 4.4, 0, LEAN / PACE), v = t > 0.6 && real < LEAN / PACE ? PACE : 0;
        return { k: 60, b: 30, v, x: PACE * real, F: 60 * PACE * real + 30 * v };
      },
      draw(p, t, { F, x, v }) {
        const M = 20, hand: P = [-0.6 - x * M, 2.4], graph = axes(p, { x: 0, y: -2.9, w: 11.4, h: 4, from: [0, 0], to: [1.8, 13], names: ['time', 'push, N'], marksY: [0, 5, 10] });
        const seen = clamp((t - 0.6) / 4.4 + 0.12, 0, 1.75), stop = 0.12 + LEAN / PACE, spring = (s: number) => 60 * PACE * clamp(s - 0.12, 0, LEAN / PACE);
        p.fade(1 - ease(t, 8.6, 9), () => {
          p.area([...[0.12, Math.min(seen, stop), seen].map((s) => graph.at(s, spring(s))), graph.at(seen, 0), graph.at(0.12, 0)], 'signal', 0.45);
          if (seen > 0.121) p.area([graph.at(0.12, 0), graph.at(0.12, 30 * PACE), ...[Math.min(seen, stop)].flatMap((s) => [graph.at(s, spring(s) + 30 * PACE), graph.at(s, spring(s))])], 'velocity', 0.55);
          graph.dot(seen, F, 'force');
          if (seen > 0.4) p.label('spring', ...graph.at(Math.max(0.62, Math.min(1.35, seen - 0.2)), 2), 'signal', 'right');
          if (seen > 0.55) p.label('damper', ...graph.at(0.4, spring(0.4) + 30 * PACE + 0.3), 'velocity', 'up');
          p.box(-5.6, 2.4, 0.3, 2, { fill: 'graphite' });
          ghostSpring(p, [-5.45, 2.4], [hand[0] - 0.5, 2.4], { turns: 7, wire: 0.12, alpha: 1, width: 0.9 });
          p.arc(-0.6, 2.4, 0.55, 0, TAU, 'goal', { width: 0.07 });
          visitor(p, hand[0] + 0.52, 2.4, -0.4, 'calm', 1.25);
          p.disc(...hand, 0.52, { fill: 'brass' });
          p.arrow(hand[0] - 0.5, 3.7, F * 0.2, 0, 'force', { width: 0.3 });
          p.label(`${num(F, 1)} N`, hand[0] - 0.5, 3.9, 'force', 'up');
          if (v > 0) p.arrow(hand[0] + 5.2, 2.2, -1.6, 0, 'velocity', { width: 0.24 });
          p.label(v > 0 ? 'walking in' : t < 0.7 ? 'ready?' : 'standing still', Math.max(hand[0], -1.4) + 4.4, 2.5, v > 0 ? 'velocity' : 'signal', 'up');
        });
      },
    },
    {
      say: 'Every direction has its own spring. The same {F:10 N} from all sides makes the hand draw an ellipse, which is long where the hand is soft.',
      alt: 'A hand between a sideways spring and an upright one. An arrow pushes it from all around, and the hand draws a flat ellipse. Then the springs swap, and the ellipse stands upright.',
      seconds: 10,
      still: 4,
      draw(p, t) {
        const swap = ease(t, 4.7, 5.3) - ease(t, 9.6, 10), kx = 1 / mix(1 / 90, 1 / 500, swap), kz = 1 / mix(1 / 500, 1 / 90, swap), a = (t / 5) * TAU * 1.25, M = 29, mid: P = [1.1, 0.4];
        const at = (angle: number): P => [mid[0] + ((LOAD * Math.cos(angle)) / kx) * M, mid[1] + ((LOAD * Math.sin(angle)) / kz) * M], hand = at(a);
        p.floor(-4.3);
        p.box(-5.6, mid[1], 0.3, 1.7, { fill: 'graphite' });
        p.box(mid[0], -4.15, 1.7, 0.3, { fill: 'graphite' });
        ghostSpring(p, [-5.45, mid[1]], [hand[0] - 0.5, hand[1]], { turns: 6, wire: wire(kx * 1.3), alpha: 1, width: 0.75 });
        ghostSpring(p, [mid[0], -4], [hand[0], hand[1] - 0.5], { turns: 6, wire: wire(kz * 1.3), alpha: 1, width: 0.75 });
        p.line(Array.from({ length: 49 }, (_, i) => at((i / 48) * TAU)), 'signal', { width: 0.1 });
        p.disc(...hand, 0.5, { fill: 'brass' });
        p.arrow(hand[0] - 2.4 * Math.cos(a), hand[1] - 2.4 * Math.sin(a), 1.85 * Math.cos(a), 1.85 * Math.sin(a), 'force', { width: 0.3 });
        p.label(swap < 0.5 ? 'soft' : 'stiff', -3.6, mid[1] + 0.5, 'signal', 'up');
        p.label(swap < 0.5 ? 'stiff' : 'soft', mid[0] + 0.5, -2.6, 'signal', 'right');
      },
    },
    {
      say: 'A robot waiter is soft when you bump into it, but stiff under the tray. In the game the ellipse is yours: see who pushes and what pulls.',
      alt: 'A robot holds a tray with two cups. Another robot bumps into the tray. It slides aside and comes back, but it never sinks.',
      seconds: 7,
      still: 2.6,
      draw(p, t) {
        const bump = ease(t, 1.2, 2.4), x = 0.5 - 1.2 * (bump - (t > 3.2 ? back(t - 3.2) : 0)), y = 0.5;
        p.floor(-4);
        robot(p, -3.3, -4, { size: 6.6, mood: 'happy', look: 0.7, right: [x - 1.2, y - 0.3] });
        p.box(x, y, 3.8, 0.28, { fill: 'steel', round: 0.1 });
        for (const side of [-0.9, 0.9]) {
          p.shape([[x + side - 0.42, y + 1.4], [x + side - 0.3, y + 0.16], [x + side + 0.3, y + 0.16], [x + side + 0.42, y + 1.4]], { fill: side < 0 ? 'brass' : 'mint', round: 0.05 });
          p.arrow(x + side, y - 0.3, 0, -1.3, 'force', { width: 0.24 });
        }
        visitor(p, t < 3.2 ? x + 1.95 + 0.9 * (1 - ease(t, 0.3, 1.1)) : mix(x + 1.95, 3.2, ease(t, 3.2, 3.8)), y, -4, t > 1.2 && t < 3.2 ? 'worried' : 'calm', 1.25);
        p.fade(during(t, 1.2, 3.2), () => p.arrow(x + 4, 3.2, -1.6, 0, 'force', { width: 0.3 }));
      },
    },
  ],
  live: {
    formula: 'F = k * x + b * v',
    every: 0.25,
    say: ({ side, load }) => `Visitor from ${side ? 'the side' : 'above'}. ${load === 0 ? 'No load.' : load === 1 ? '{F:10 N} pull down.' : '{F:10 N} pull sideways.'}`,
  },
  won: ({ peak, soft, stiff, sag }) => `The last visitor felt only {F:${num(peak)} N}: ${num(soft)} N/m is soft. The load pulled with {F:10 N}, but against ${num(stiff)} N/m the hand moved just {x:${num(100 * sag, 1)} cm}.`,
});
