import { axes, battery, chance, chip, clamp, defineLesson, during, ease, mix, num, robot, track, wire } from '@lesson';
import type { P, Pen } from '@lesson';
import { burst, fan, flash, glow, mosfet, ran, warmth } from './learn-l4-drive.ts';

// A MOSFET that a 3.3 V pin can open, with a fan that takes 5 A from 12 V.
const CELL = 12, FAN = 2.4, OPEN_OHMS = 0.01, THRESHOLD = 1.4, GAIN = 8;
/** What flows, and the volts that are left across the MOSFET, for a voltage at its gate. */
function flows(gate: number): { I: number; V: number } {
  const most = GAIN * Math.max(0, gate - THRESHOLD) ** 2, wish = CELL / (FAN + OPEN_OHMS), I = Math.min(most, wish);
  return { I, V: wish <= most ? I * OPEN_OHMS : CELL - I * FAN };
}
const HALF = THRESHOLD + Math.sqrt(2.5 / GAIN); // volts at the gate for half the current

/** Battery, fan and MOSFET in one loop. */
const LOOP: P[] = [[-4.4, 0.6], [-4.4, 3.7], [3.9, 3.7], [3.9, -3.4], [-4.4, -3.4], [-4.4, 0.6]];

/** Volts on the pin in the first picture. */
const pin = (t: number) => during(t, 1, 3.4, 0.15) + during(t, 4.6, 7.2, 0.15);

/** One fan and what drives it: a gate that opens by `gate` volts. */
function corner(p: Pen, x: number, t: number, share: number, turn: number, P: number, volts: (at: number) => number, name: string): void {
  p.box(x, 0.2, 5.4, 9, { fill: 'white', round: 0.35 });
  fan(p, x, 2.7, 1.45, turn);
  mosfet(p, x - 0.9, -0.6, 1.25, glow(P));
  warmth(p, x - 0.9, 0.7, 1.3, t, P / 15);
  p.label(name, x + 1.15, 0, 'signal', 'down');
  p.label(P > 0 ? `${num(P)} W` : '0.1 W', x + 1.15, -1.1, 'energy', 'down');
  // The voltage at the gate, over a few milliseconds.
  const left = x - 2.2, wide = 4.4, low = -3.5, high = 1.05, line: P[] = [];
  for (let i = 0; i <= 88; i++) line.push([left + (wide * i) / 88, low + (high * volts(i / 88 + share)) / 3.3]);
  p.line([[left, low], [left + wide, low]], '#8d97ad', { width: 0.04 });
  p.line(line, 'electric', { width: 0.12 });
}

export default defineLesson({
  symbols: {
    P: { name: 'heat', color: 'energy', unit: 'W', digits: 1 },
    V: { name: 'volts across', color: 'signal', unit: 'V', digits: 2 },
    I: { name: 'current', color: 'electric', unit: 'A', digits: 1 },
  },
  steps: [
    {
      say: 'The pin of a chip has 3.3\u00a0V and almost no {I:current}. The fan needs 5\u00a0A. The black part between them is a MOSFET: a switch without a lever.',
      alt: 'A chip is joined by a thin wire to a MOSFET in a thick loop with a battery and a fan. When the pin goes to 3.3 volts, 5 amperes run round the loop and the fan spins.',
      seconds: 8,
      still: 2.6,
      draw(p, t) {
        const on = pin(t), at: P = [-0.7, -2.6];
        p.mat();
        wire(p, LOOP, { flow: ran((s) => pin(s) * 0.12, t), beads: on > 0.02 ? 20 : 0, width: 0.24, bead: 'electric' });
        p.line([[-0.7, 0.2], at], on > 0.5 ? 'electric' : 'brass', { width: 0.09 });
        battery(p, -4.4, 0.1, { size: 2.5 });
        fan(p, 3.9, 0.2, 1.7, -ran((s) => 9 * ease(s, 1, 2) * (1 - ease(s, 3.4, 4.8)) + 9 * ease(s, 4.6, 5.6) * (1 - 0.7 * ease(s, 7.2, 8)), t));
        chip(p, -0.7, 1.1, on > 0.5 ? 'pin on' : 'pin off', { w: 2.8, h: 1.7 });
        p.box(at[0], -3.4, 2.4, 1.5, { fill: 'rubber', round: 0.15 });
        p.text('MOSFET', at[0], -3.4, { size: 0.46, color: 'white' });
        p.label(on > 0.5 ? '3.3 V, ~0 A' : '0 V', -0.7, -0.9, 'signal', 'right');
        p.label(on > 0.5 ? '5 A' : '0 A', -0.2, 3.7, 'electric', 'down');
      },
    },
    {
      say: 'Cut it open. The {signal:gate} is a plate behind glass. Its volts pull {I:electrons} into a bridge. Too few volts: no bridge. Too many {danger:break} the glass.',
      alt: 'A cut through a MOSFET. Two islands full of dots stand left and right. As the voltage of the metal plate above rises, dots gather below the glass, join the islands, and run across. Far too many volts crack the glass.',
      seconds: 9,
      still: 6.5,
      draw(p, t) {
        const gate = track(t, [[0.8, 0], [4.4, 2.8], [6.4, 2.8], [7.2, 9]]), broken = t > 7.2, k = clamp((gate - 0.7) / 1.6), open = gate > THRESHOLD + 0.1, shift = ran((s) => 1.6 * ease(s, 3.2, 4.6) * (1 - ease(s, 7.1, 7.2)), t);
        p.mat();
        p.box(0, -1.9, 11, 4, { fill: 'stone', round: 0.25 });
        for (const s of [-1, 1]) {
          p.box(s * 3.8, -1.2, 3, 2.3, { fill: 'mint', round: 0.35, thick: 0 });
          p.bar([s * 4.4, 0.25], [s * 4.4, 3.2], 0.42, { fill: 'brass' });
          for (let i = 0; i < 16; i++) p.disc(s * 3.8 - 1.2 + 2.4 * chance(i, 3 + s), -2.1 + 1.7 * chance(i + 40, 3 + s) + 0.05 * Math.sin(t * 4 + i), 0.13, { fill: 'electric', thick: 0 });
        }
        // The bridge: pulled up from below, and running once it is closed.
        for (let i = 0; i < 18; i++) {
          const x = -2.3 + ((((i + 0.5) / 18) * 4.6 + shift) % 4.6), near = clamp(k * 1.7 - 0.7 * chance(i, 9));
          p.fade(near, () => p.disc(x, mix(-3.2, -0.22 - 0.24 * (i % 2), near), 0.13, { fill: 'electric', thick: 0 }));
        }
        p.box(0, 0.28, 4.8, 0.36, { fill: 'glass', round: 0.05, thick: 0 });
        p.box(0, 0.85, 4.6, 0.74, { fill: 'steel', round: 0.1 });
        p.bar([0, 1.2], [0, 3.2], 0.24, { fill: 'brass' });
        const plus = Math.min(8, Math.round(gate * 2.5));
        for (let i = 0; i < plus; i++) p.text('+', (i - (plus - 1) / 2) * 0.58, 0.84, { size: 0.6, color: 'ink' });
        p.label(broken ? '9 V: broken' : `gate ${num(gate, 1)} V`, 0, 3.4, broken ? 'danger' : 'signal', 'up');
        p.label('from battery \u2212', -4, 3.4, 'electric', 'up');
        p.label('to the fan', 4.2, 3.4, 'electric', 'up');
        p.label('glass', -2.4, 0.3, 'signal', 'left');
        if (broken) {
          flash(p, [0.5, 0.7], [0.1, -1.4], t, 0.2);
          burst(p, 0.3, 0, 2.2, (t - 7.2) / 0.9);
        }
        if (open && !broken) p.arrow(-1.6, -1.5, 3.2, 0, 'electric', { width: 0.28 });
      },
    },
    {
      say: 'Open the gate slowly. The pink block is {P:heat}: as wide as the {V:volts} across the MOSFET, as high as the {I:current} through it.',
      alt: 'A graph of current against the volts across the MOSFET. A dot slides along a line as the gate opens. The block between the dot and the corner is the heat: flat when off, thin when fully on, fat in the middle.',
      seconds: 4,
      still: 2,
      drag: { G: { label: 'Volts at the gate', min: 0, max: 3.3, value: 1.95, step: 0.05, unit: 'V', digits: 2, at: ({ G }) => [-4.9, -3.4 + 1.75 * G] } },
      numbers: ({ G }) => {
        const { I, V } = flows(G);
        return { I, V, P: V * I };
      },
      formula: 'P = V * I',
      twice: 'No {I:current}: no {P:heat}. No {V:volts} across it: no {P:heat} either. Half of both is the worst.',
      draw(p, t, { G, I, V, P }) {
        p.mat();
        p.line([[-4.9, -3.4], [-4.9, 2.4]], 'steel', { width: 0.24 });
        mosfet(p, -3.4, -1.4, 1.5, glow(P));
        warmth(p, -3.4, 0.2, 1.5, t, P / 15);
        p.label(`${num(P, 1)} W`, -3.4, -3.4, 'energy', 'down');
        p.label(I < 0.05 ? 'off' : V < 0.5 ? 'fully on' : 'half open', -3.6, 3.2, 'signal', 'up');
        const graph = axes(p, { x: 1.95, y: -0.1, w: 7.3, h: 8.4, from: [0, 0], to: [13, 5.8], names: ['volts across', 'A'], marksX: [0, 6], marksY: [0, 5] });
        graph.line([[CELL, 0], [0, CELL / FAN]], 'signal', { width: 0.06, dash: true });
        const [x0, y0] = graph.at(0, 0), [x1, y1] = graph.at(V, I);
        if (I > 0) {
          p.area([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 'energy', 0.55);
          p.line([[x0, y0], [x0, y1]], 'electric', { width: 0.16 });
        }
        p.line([[x0, y0], [Math.max(x1, x0 + 0.05), y0]], 'signal', { width: 0.16 });
        graph.dot(V, I, G > 0 ? 'electric' : 'signal', 0.2);
      },
    },
    {
      say: 'Half speed? Half open {P:cooks} it. Fully on, fully off, thousands of times a second, stays cool, and the fan feels the average.',
      alt: 'Two fans turn equally fast. The left MOSFET has a steady half voltage and glows. The right one gets a voltage that jumps between nothing and full, and stays cool.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const turn = -t * 5, warm = 15 * ease(t, 0.3, 2.5);
        p.floor(-4.4);
        corner(p, -2.95, t, 0, turn, warm, () => HALF, 'half open');
        corner(p, 2.95, t, t * 0.35, turn, 0, (at) => ((at * 5) % 1 < 0.5 ? 3.3 : 0), 'on, off');
      },
    },
    {
      say: 'Behind every joint motor of a humanoid sit six of these. In the game, every chip has another {signal:pin voltage}. Which gate suits it?',
      alt: 'A humanoid robot moves its arms. Lines lead from its shoulder to a board with six MOSFETs that switch on and off in turn.',
      seconds: 6,
      still: 2,
      draw(p, t) {
        const up = 1.3 * Math.sin((t / 6) * 2 * Math.PI);
        p.floor(-4.2);
        p.line([[-3.2, -1], [-0.6, -1], [-0.6, 3.2], [1.2, 3.2]], 'graphite', { width: 0.16 });
        robot(p, -3.1, -4.2, { size: 6.6, mood: 'happy', look: 0.6, right: [-1 + up * 0.4, 1.5 - Math.abs(up) * 0.2], left: [-4.9, -2.4 - up * 0.5] });
        p.box(3.4, 0.6, 4.8, 6.4, { fill: 'mint', round: 0.3 });
        for (let i = 0; i < 6; i++) {
          const x = 1.95 + 1.45 * (i % 3), y = i < 3 ? 2.1 : -0.9, lit = Math.floor(t * 3) % 3 === i % 3 !== i > 2;
          mosfet(p, x, y, 1.15);
          if (lit) p.disc(x, y - 0.05, 0.24, { fill: 'electric', thick: 0 });
        }
        p.label('on, off, on, off', 3.4, -3, 'electric', 'down');
      },
    },
  ],
  live: {
    formula: 'P = V * I',
    say: ({ G, I, V, pin, over }) => (over ? 'All eggs are down.' : G === 0 ? `The pin will give {signal:${pin} V}. Which gate suits it?` : I < 0.05 ? 'The gate is still shut.' : V > 0.5 ? 'Half open: {V:volts} and {I:amps} at once.' : 'Fully open: hardly any {V:volts} left across it.'),
  },
  won: ({ I_top, V_top, P_top, least, most }) => `Your pins gave ${num(least, 1)} to ${num(most)} V, and each opened its MOSFET fully: {I:${num(I_top, 1)} A} through, only {V:${num(V_top, 2)} V} across, {P:${num(P_top, 1)} W} of heat. Half open would have burnt.`,
});
