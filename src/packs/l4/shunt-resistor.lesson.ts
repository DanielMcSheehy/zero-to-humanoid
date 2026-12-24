import { arm, axes, battery, clamp, crate, defineLesson, ease, mix, motor, noise, num, robot, rope, track, wire } from '@lesson';
import type { P, Pen } from '@lesson';
import { burst, ran, warmth } from './learn-l4-drive.ts';

const TINY = 0.01; // ohms: the shunt of the second picture
const DRUMS = [{ R: 0.005, h: 1.9 }, { R: 0.01, h: 1.2 }, { R: 0.025, h: 0.6 }] as const; // three shunts: fewer ohms, more metal
const READ = 0.05; // volts on all three

/** A shunt from the side: a strip of metal between two brass blocks. */
function shunt(p: Pen, x: number, y: number, w: number, h: number): void {
  p.box(x, y, w, h, { fill: 'steel', round: 0.1 });
  for (const s of [-1, 1]) p.box(x + (s * w) / 2, y, 0.55, h + 0.5, { fill: 'brass', round: 0.12 });
}
/** Beads on a straight wire, `gap` apart and shifted by `way`. */
function stream(p: Pen, a: number, b: number, y: number, way: number, r = 0.2): void {
  const gap = 0.9;
  for (let x = a + ((way % gap) + gap) % gap; x < b; x += gap) p.disc(x, y, r, { fill: 'electric', thick: 0 });
}
/** Which of the three shunts the formula is about at moment t. */
const turnOf = (t: number) => Math.min(2, Math.floor(t / 3));

export default defineLesson({
  symbols: {
    I: { name: 'current', color: 'electric', unit: 'A', digits: 1 },
    V: { name: 'voltage', color: 'signal', unit: 'mV', times: 1000 },
    R: { name: 'shunt', unit: 'mΩ', times: 1000 },
  },
  steps: [
    {
      say: 'Two sealed crates. Which one is heavy? The motors know: the one that works harder drinks more {I:current}. But how do you look into a wire?',
      alt: 'Two motors lift two crates that look the same. More beads of current run to the right motor. At the end the crates show their weight: 4 and 8 kilograms.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const up = ease(t, 0.8, 3), shown = ease(t, 5.6, 6);
        p.floor(-4.2);
        for (const [x, kg, amps] of [[-3, 4, 1], [3, 8, 2]] as const) {
          const y = mix(-3.2, -0.7, up), on = up > 0.02 ? 1 : 0;
          wire(p, [[x, 4.8], [x, 2]], { flow: on ? (t * amps) / 5 : 0, beads: on * 3, width: 0.22 });
          rope(p, [[x, 1.6], [x, y + 1]], 0.14);
          motor(p, x, 1.6, 1, ran((s) => ease(s, 0.8, 1.2) * (1 - ease(s, 2.6, 3)) * 5, t));
          crate(p, x, y, 2, shown > 0.5 ? `${kg} kg` : '?');
        }
        robot(p, 0, -4.2, { size: 4.2, mood: shown > 0.5 ? 'happy' : 'calm', look: Math.sin(t * 2.2) });
        if (up > 0.02) {
          p.label('a little', -3.2, 3.6, 'electric', 'left');
          p.label('a lot', 3.2, 3.6, 'electric', 'right');
        }
      },
    },
    {
      say: 'Make it cross a tiny resistor, a shunt. On the way it loses a few thousandths of a {V:volt}: a small step down. Send more {I:current}!',
      alt: 'Beads of current run along a road, down a slope through a piece of steel, and on. The more current, the deeper the step. A chip measures its height in millivolts.',
      seconds: 4,
      still: 2,
      drag: { I: { label: 'Current', min: 0, max: 10, value: 1, step: 0.5, at: ({ I }) => [-4.5 + 0.9 * I, -4.1] } },
      numbers: ({ I }) => ({ R: TINY, V: I * TINY }),
      formula: 'V = I * R',
      twice: 'Twice the {I:current}: twice the {V:voltage}. The shunt itself never changes.',
      draw(p, t, { I, V }) {
        const high = 3.2, drop = V * 45, road = (x: number) => high - drop * clamp((x + 1.6) / 3.2), way = t * I * 0.45;
        p.mat();
        p.shape([[-1.6, high - 0.3], [1.6, high - 0.3 - drop], [1.6, high - 1.5 - drop], [-1.6, high - 1.5]], { fill: 'steel' });
        p.bleed(() => {
          p.line([[-7, high - 0.3], [-1.6, high - 0.3]], 'graphite', { width: 0.3 });
          p.line([[1.6, high - 0.3 - drop], [7, high - 0.3 - drop]], 'graphite', { width: 0.3 });
        });
        for (let x = -5.6 + (way % 0.9); x < 5.6; x += 0.9) p.disc(x, road(x) + 0.08, 0.23, { fill: 'electric', thick: 0 });
        p.label('10 mΩ', -1.5, high - 1.3 - drop * 0.35, 'signal', 'left');
        // The chip only looks at the height of the step.
        p.line([[1.6, high - 0.3], [4.9, high - 0.3]], 'signal', { width: 0.06, dash: true });
        if (drop > 0.1) p.measure([4.2, high - 0.3 - drop], [4.2, high - 0.3], '', 'signal');
        p.label(`${num(V * 1000)} mV`, 4.2, high - 0.1, 'signal', 'up');
        p.line([[-4.5, -4.1], [4.5, -4.1]], 'steel', { width: 0.24 });
        p.label(`${num(I, 1)} A`, -4.6, high + 0.3, 'electric', 'up');
      },
    },
    {
      say: 'Now backwards. The chip reads {V:50\u00a0mV} three times. Is that much {I:current}? You cannot say, until you look at the shunt.',
      alt: 'Three shunts, thick, medium and thin. Each shows 50 millivolts. But most current runs through the thick one, and least through the thin one.',
      seconds: 9,
      still: 1.5,
      numbers: (_, t) => {
        const { R } = DRUMS[turnOf(t)];
        return { V: READ, R, I: READ / R };
      },
      formula: 'I = V / R',
      twice: 'Twice the {V:voltage}: twice the {I:current}. Twice the ohms, same {V:voltage}: only half the {I:current}.',
      draw(p, t) {
        const now = turnOf(t);
        p.mat();
        DRUMS.forEach(({ R, h }, i) => {
          const y = 3.2 - 3.15 * i, amps = READ / R;
          if (i === now) p.box(0, y, 11.4, 2.95, { fill: 'white', round: 0.3, thick: 0.05 });
          p.line([[-5.3, y], [5.3, y]], 'graphite', { width: 0.3 });
          stream(p, -5.3, -1.9, y, t * amps * 0.3, 0.23);
          stream(p, 1.9, 5.3, y, t * amps * 0.3, 0.23);
          shunt(p, 0, y, 3, h);
          p.text(`${num(R * 1000)} mΩ`, 0, y, { size: 0.5 });
          p.label('50 mV', -1.6, y + 0.55, 'signal', 'left');
          if (t > i * 3 + 0.8) p.label(`${num(amps)} A`, 1.9, y + 0.55, 'electric', 'right');
        });
      },
    },
    {
      say: 'Why so tiny? With almost no ohms, the {V:reading} drowns in hiss. With too many, the shunt eats the volts, gets {energy:hot}, and the motor starves.',
      alt: 'Left, a reading that is only noise. Right, a big resistor glows and a motor cannot lift its crate off the ground.',
      seconds: 7,
      still: 4,
      draw(p, t) {
        p.floor(-4.4);
        const graph = axes(p, { x: -3, y: 0.3, w: 5.7, h: 6.4, from: [0, -30], to: [7, 60], names: ['time', 'mV'] }), line: P[] = [];
        for (let i = 0; i <= 70 && i / 10 <= t; i++) line.push([i / 10, 3 * ease(i / 10, 2, 2.4) + 9 * noise(i)]);
        graph.line([[0, 0], [7, 0]], 'steel', { width: 0.05 });
        graph.line(line, 'signal', { width: 0.09 });
        p.label('too few ohms', -3, 3.7, 'signal', 'up');
        p.label(t > 2.4 ? 'did it lift? who knows' : 'motor off', -3, -3.1, 'danger', 'down');
        const on = ease(t, 1, 1.6), tug = 0.06 * on * Math.sin(t * 30);
        battery(p, 1.2, 0.8, { size: 1.7 });
        wire(p, [[1.2, 1.7], [1.2, 2.5], [4.9, 2.5], [4.9, 0.4]], { flow: t * 0.06 * on, beads: 6 * Math.round(on), width: 0.2 });
        shunt(p, 3, 2.5, 1.5, 0.45);
        if (on > 0.5) warmth(p, 3, 3, 1.4, t, 0.9 * ease(t, 1.6, 4));
        p.line([[1.2, -0.2], [1.2, -0.9], [4.9, -0.9]], 'graphite', { width: 0.2 });
        rope(p, [[4.9, -0.4], [4.9, -2.6]], 0.12);
        motor(p, 4.9, -0.4, 0.75, tug * 2);
        crate(p, 4.7, -3.5 + Math.abs(tug), 1.75, '8 kg');
        p.label('too many ohms', 3, 4.3, 'signal', 'up');
        p.label('cannot lift', 3.6, -2.4, 'danger', 'left');
      },
    },
    {
      say: 'An arm that touches something feels it: the {I:current} jumps. In the game, let the crate hang still first: speeding up takes current too.',
      alt: 'A robot arm swings down until it touches a robot. In the graph below, the current jumps at the moment of contact and the arm backs off.',
      seconds: 7,
      still: 3.4,
      draw(p, t) {
        const hit = 3, a = track(t, [[0.6, 0.85], [hit, 0.25], [hit + 0.4, 0.25], [5, 0.6], [6.6, 0.85]]), shoulder: P = [-4.2, 0.6], elbow: P = [shoulder[0] + 3.3 * Math.cos(a), shoulder[1] + 3.3 * Math.sin(a)], hand: P = [elbow[0] + 2.7 * Math.cos(a - 0.35), elbow[1] + 2.7 * Math.sin(a - 0.35)];
        // Speeding up, moving, and the jump when something is in the way.
        const amps = (s: number) => 1.2 + 1.1 * ease(s, 0.6, 0.9) * (1 - ease(s, 1.1, 1.5)) + 3.6 * ease(s, hit, hit + 0.18) * (1 - ease(s, hit + 0.3, hit + 0.6)) + 0.8 * ease(s, 3.7, 4) * (1 - ease(s, 4.2, 4.5));
        p.floor(-1.1);
        p.box(shoulder[0], -0.4, 1.5, 1.6, { fill: 'shell', round: 0.2 });
        robot(p, 3.1, -1.1, { size: 3.4, mood: t > hit && t < 5 ? 'worried' : 'happy', look: -1 });
        arm(p, [shoulder, elbow, hand], { width: 0.6 });
        if (t > hit && t < hit + 0.6) burst(p, hand[0] + 0.2, hand[1], 0.9, (t - hit) / 0.6);
        p.label(t > hit && t < hit + 0.6 ? 'stop!' : 'moving', -4.2, 3.3, t > hit && t < hit + 0.6 ? 'danger' : 'signal', 'up');
        const graph = axes(p, { x: 0, y: -3.1, w: 11.2, h: 3.4, from: [0, 0], to: [7, 5.4], names: ['time', 'current'] });
        graph.curve(amps, 'electric', { until: t, width: 0.14 });
        graph.dot(t, amps(t), 'electric');
        if (t > 1) p.label('speeding up', ...graph.at(1.1, 2.5), 'signal', 'up');
        if (t > hit + 0.2) p.label('contact', ...graph.at(hit + 0.4, 4.3), 'danger', 'right');
      },
    },
  ],
  live: {
    formula: 'I = V / R',
    every: 0.4,
    say: ({ hangs, still, full, wild }) => (!hangs ? 'Nothing hangs on the motor yet.' : full ? 'The chip reads 150 mV at most: this is not the truth.' : wild ? 'The numbers jump: more hiss than signal.' : still ? 'It hangs still: the {I:current} only carries the weight.' : 'It moves: speeding up takes {I:current} too.'),
  },
  won: ({ light, heavy, R }) => `Your light crates took about {I:${num(light, 1)} A}, the heavy ones {I:${num(heavy, 1)} A}. Across {R:${num(R * 1000)} mΩ} that is {V:${num(light * R * 1000)} mV} or {V:${num(heavy * R * 1000)} mV}: the shunt weighed them for you.`,
});
