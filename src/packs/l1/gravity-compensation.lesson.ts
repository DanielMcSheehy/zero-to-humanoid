import { arm, axes, battery, chance, clamp, DEG, defineLesson, ease, face, mix, num, robot, swing, wire } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

const G = 9.81, BAG = 4; // kg
const polar = ([x, y]: P, r: number, a: number): [number, number] => [x + r * Math.cos(a), y + r * Math.sin(a)];

/** A bag on a hook at x, y. */
function bag(p: Pen, x: number, y: number, text = '', fill: Paint = 'rose'): void {
  p.line([[x - 0.35, y - 0.65], [x, y], [x + 0.35, y - 0.65]], 'graphite', { width: 0.1 });
  p.box(x, y - 1.2, 1.3, 1.2, { fill, round: 0.18 });
  if (text) p.text(text, x, y - 1.2, { size: 0.48 });
}
/** The post of the arm with its face, below and above the shoulder. */
function post(p: Pen, x: number, y: number, floor: number, mood: 'calm' | 'happy' | 'worried' = 'calm'): void {
  p.box(x, floor + 0.2, 2, 0.4, { fill: 'graphite', round: 0.15 });
  p.bar([x, floor + 0.3], [x, y - 0.6], 0.6, { fill: 'steel' });
  p.box(x, y - 0.1, 1.3, 1.9, { fill: 'shell', round: 0.25 });
  p.box(x, y + 1.6, 1.4, 1.1, { fill: 'shell', round: 0.2 });
  face(p, x, y + 1.6, 1.1, mood);
}

export default defineLesson({
  symbols: {
    T: { name: 'bag torque', color: 'torque', unit: 'N·m', digits: 1 },
    m: { name: 'mass', color: 'force', unit: 'kg', digits: 1 },
    g: { name: 'gravity', unit: 'N/kg', digits: 1 },
    x: { name: 'sideways', color: 'signal', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'Let go of an arm in space and it stays right there. On Earth it drops. Could motors make it float down here, too?',
      alt: 'Two equal robot arms are let go. The one among the stars stays where it is, the one on Earth falls down and dangles.',
      seconds: 6, still: 3.6,
      draw(p, t) {
        p.floor(-3.8);
        p.bleed(() => {
          p.box(-20, 0, 40, 60, { fill: '#1d2750', round: 0, thick: 0 });
          for (let i = 0; i < 26; i++) p.disc(-0.4 - 7 * chance(i), -6 + 12 * chance(i, 2), 0.04 + 0.05 * chance(i, 3), { fill: 'white', thick: 0 });
        });
        const s = Math.max(0, t - 1.5), fall = clamp(s / 0.8) ** 2, swinging = s > 0.8 ? 0.35 * Math.sin((s - 0.8) * 5) * Math.exp(-(s - 0.8) * 1.3) : 0;
        for (const [x, drops] of [[-5, 0], [0.9, 1]] as const) {
          const k = fall * drops, shoulder: P = [x, 1], elbow = polar(shoulder, 2.1, mix(35, -84, k) * DEG + swinging * drops), hand = polar(elbow, 1.9, mix(-10, -92, k) * DEG + 1.6 * swinging * drops), float = drops ? 0 : 0.08 * Math.sin(t * 1.05);
          p.at(0, float, {}, () => {
            p.box(x, 0.9, 1.1, 2, { fill: 'shell', round: 0.25 });
            if (drops) p.bar([x, -3.6], [x, -0.3], 0.5, { fill: 'steel' });
            arm(p, [shoulder, elbow, hand], { width: 0.46, grip: 0.4 });
          });
          if (t > 0.5 && t < 1.7) p.label('let go', elbow[0] + 0.5, 3.4, 'signal', 'up');
        }
        p.label('in space', -3, -4, 'signal', 'down');
        p.label('on Earth', 3.2, -4, 'signal', 'down');
      },
    },
    {
      say: 'A shelf holds a bag for free. This motor has to {T:push back} all the time, even when nothing moves. No power: the arm drops.',
      alt: 'A bag on a shelf, and one that a robot arm holds. The battery of the arm gets empty while nothing moves. Then the arm drops its bag.',
      seconds: 8, still: 3.6,
      draw(p, t) {
        const charge = clamp(1 - (t - 0.4) / 4.8), dead = Math.max(0, t - 5.3), floor = -3.9, shoulder: P = [-0.7, 1.9], a = -78 * DEG * clamp(dead / 0.7) ** 2 + (dead > 0.7 ? 0.2 * Math.sin((dead - 0.7) * 6) * Math.exp(-(dead - 0.7) * 1.8) : 0), hand = polar(shoulder, 3.7, a);
        p.floor(floor);
        p.box(-4.2, -0.4, 2.6, 0.3, { fill: 'wood', round: 0.08 });
        for (const x of [-5.2, -3.2]) p.bar([x, floor + 0.1], [x, -0.7], 0.26, { fill: 'wood' });
        bag(p, -4.2, 1.6, '4 kg');
        p.bar([shoulder[0], floor + 0.2], shoulder, 0.7, { fill: 'shell' });
        bag(p, hand[0], hand[1], '4 kg');
        arm(p, [shoulder, hand], { width: 0.56 });
        wire(p, [[4.6, -3.2], [4.6, -3.6], [-0.7, -3.6], shoulder], { width: 0.16, beads: 9, flow: charge > 0 ? t * 0.16 : undefined });
        if (charge > 0) p.twist(...shoulder, 1.75, -35 * DEG, 75 * DEG, 'torque', { width: 0.34 });
        battery(p, 4.6, -2.4, { size: 2.1, charge });
        p.label(charge > 0 ? 'nothing moves' : 'no power', 2, 3.8, charge > 0 ? 'signal' : 'danger', 'up');
      },
    },
    {
      say: 'Two twists fight here: the bag pulls down, the {T:motor} pushes up. Set the motor until the bag just floats.',
      alt: 'An arm with a bag of 4 kilograms. An orange bent arrow turns it down, a violet one turns it up. With less motor it sinks, with more it rises, with equal arrows it stays.',
      seconds: 5, still: 3.2,
      drag: { m: { label: 'Motor carries', min: 0.5, max: 8, value: 1, step: 0.1, unit: 'kg', digits: 1, at: ({ m }) => polar([-2.6, 0.2], 2.5, (-150 + m * 26) * DEG) } },
      draw(p, t, { m }) {
        const floor = -4, shoulder: P = [-2.6, 0.2], off = m - BAG, floats = Math.abs(off) < 0.15, a = floats ? 0 : clamp(off * 0.22 * Math.max(0, t - 0.5) * (t < 4.7 ? 1 : 0), -0.4, 0.5), hand = polar(shoulder, 6, a), start = -150 * DEG, unit = 26 * DEG;
        p.floor(floor);
        post(p, shoulder[0], shoulder[1], floor, floats ? 'happy' : 'worried');
        p.line([[shoulder[0] + 1, shoulder[1]], [5.2, shoulder[1]]], 'white', { width: 0.07, dash: true });
        arm(p, [shoulder, hand], { width: 0.56 });
        bag(p, hand[0], hand[1], '4 kg');
        p.arc(...shoulder, 2.5, start, start + 8 * unit, 'white', { width: 0.36, alpha: 0.7 });
        p.arc(...shoulder, 2.5, start, start + m * unit, 'torque', { width: 0.36 });
        p.twist(...shoulder, 1.75, start + BAG * unit, -BAG * unit, 'force', { width: 0.36 });
        p.label('bag: 4.0 kg', -2.6, -2.7, 'force', 'down');
        p.label(`motor: ${num(m, 1)} kg`, -2.6, 3.4, 'torque', 'up');
        p.label(floats ? 'It floats!' : off < 0 ? 'It sinks' : 'It rises', 3, 3.4, floats ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'How hard is it to carry? The same bag needs more {T:torque} the further {x:sideways} it hangs. Close by, it is easy.',
      alt: 'An arm swings a bag of 4 kilograms from below to the side and up. A graph shows the motor torque: small below, 24 newton metres straight out, small again above.',
      seconds: 9, still: 3,
      formula: 'T = m * g * x',
      twice: 'Twice as far {x:sideways}: twice the {T:torque}, for the same bag.',
      numbers: (_, t) => {
        const a = mix(-62, 62, swing(t + 0.4, 9)) * DEG, x = 0.6 * Math.cos(a);
        return { a, x, m: BAG, g: G, T: BAG * G * x };
      },
      draw(p, t, { a, x, T }) {
        const shoulder: P = [-4.9, 1.2], U = 5.6, hand = polar(shoulder, 0.6 * U, a), up = t + 0.4 < 4.5;
        p.floor(-3.8);
        p.bar([shoulder[0], -3.6], shoulder, 0.7, { fill: 'shell' });
        const graph = axes(p, { x: 3.4, y: 0.7, w: 4.8, h: 6.6, from: [0, -70], to: [30, 70], names: ['N·m', 'arm angle °'], marksX: [0, 10, 20], marksY: [-60, 0, 60] });
        const line = Array.from({ length: 63 }, (_, i): P => [BAG * G * 0.6 * Math.cos((-62 + i * 2) * DEG), -62 + i * 2]);
        graph.line(line, 'torque', { width: 0.12, alpha: 0.3 });
        graph.line(up ? line.filter(([, deg]) => deg <= a / DEG) : line, 'torque', { width: 0.15 });
        graph.dot(T, a / DEG, 'torque', 0.2);
        bag(p, hand[0], hand[1], '4 kg');
        arm(p, [shoulder, hand], { width: 0.5 });
        p.label('39 N', hand[0] + 0.6, hand[1] - 1.2, 'force', 'right');
        p.twist(...shoulder, 1.4, -60 * DEG, T * 5 * DEG, 'torque', { width: 0.32 });
        p.measure([shoulder[0], -4.4], [hand[0], -4.4], '', 'signal');
        p.label(`${num(x, 2)} m`, hand[0] + 0.1, -4.4, 'signal', 'right');
        p.line([[hand[0], hand[1] - 1.8], [hand[0], -4.3]], 'signal', { width: 0.07, dash: true });
        p.label(`${num(T)} N·m`, ...graph.at(T, a / DEG), 'torque', a > 0 ? 'down' : 'up');
      },
    },
    {
      say: 'Now a light touch is enough, so people can teach a robot by hand. In the game, set the {T:torque} before the brake opens!',
      alt: 'A small robot leads the hand of a big floating arm with one hand. The arm draws a smooth curve and stays when it is let go.',
      seconds: 8, still: 5,
      draw(p, t) {
        const floor = -4, shoulder: P = [-4.6, -0.4], path = (k: number): P => [0.7 + 1.15 * Math.sin(k * 2 * Math.PI), 0.4 + 0.7 * Math.sin(k * 4 * Math.PI)], k = ease(t, 0.5, 6.2), hand = path(k), dx = hand[0] - shoulder[0], dy = hand[1] - shoulder[1], d = Math.hypot(dx, dy), link = 3.3, h = Math.sqrt(link * link - (d * d) / 4);
        const elbow: P = [shoulder[0] + dx / 2 - (dy / d) * h, shoulder[1] + dy / 2 + (dx / d) * h], letGo = ease(t, 6.4, 7);
        p.floor(floor);
        p.bar([shoulder[0], floor + 0.2], shoulder, 0.9, { fill: 'shell' });
        p.line(Array.from({ length: 80 }, (_, i) => path((i / 79) * k)), 'goal', { width: 0.14 });
        arm(p, [shoulder, elbow, hand], { width: 0.56 });
        p.disc(...hand, 0.34, { fill: 'player' });
        robot(p, 3.5, floor, { size: 6, mood: 'happy', look: -0.8, left: [mix(hand[0] + 0.25, 1.6, letGo), mix(hand[1] - 0.15, -2.4, letGo)] });
        p.twist(...shoulder, 1.3, -60 * DEG, (60 + 8 * dx) * DEG, 'torque', { width: 0.3 });
        if (letGo > 0.5) p.label('it stays', hand[0], hand[1] + 0.7, 'goal', 'up');
      },
    },
  ],
  live: {
    formula: 'T = m * g * x',
    say: ({ kg, x, m, brake, guide, empty, drift }) => (empty ? 'No bag: nothing to carry but the arm itself.'
      : brake ? `The brake holds {m:${num(kg)} kg} at {x:${num(x, 2)} m}. What must the motor give?`
      : guide ? 'It floats, and the {T:torque} follows the distance.'
      : Math.abs(drift) > 0.01 ? `${drift < 0 ? 'Sinking' : 'Rising'}: this {T:torque} is right for {m:${num(m, 1)} kg}, not for {m:${num(kg)} kg}.` : 'The brake is open. Hands off, and watch.'),
  },
  // After a miss the second bag is not the first one again.
  won: ({ kg_near, x_near, x_far, T_near, T_far, kg_far, kg_last, x_last, T_last }) => `The {m:${num(kg_near)} kg} bag took {T:${num(T_near, 1)} N·m} at {x:${num(x_near, 1)} m} and ${kg_far === kg_near ? '' : `the {m:${num(kg_far)} kg} bag `}{T:${num(T_far, 1)} N·m} at {x:${num(x_far, 1)} m}: ${kg_far === kg_near ? 'further out, more torque' : 'mass and distance both count'}. {m:${num(kg_last)} kg} at {x:${num(x_last, 1)} m} took {T:${num(T_last, 1)} N·m}. You knew before it moved.`,
});
