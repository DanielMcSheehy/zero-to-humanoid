import { axes, clamp, cross, defineLesson, during, ease, mix, num, resistor, robot, tick, track, wire } from '@lesson';
import type { P, Pen } from '@lesson';

const RAIL = 3.3, HISS = 0.5; // volts: the most that comes out, and the noise at the chip, as in the game
const SENSOR = 0.001; // volts for each newton
const gainOf = (dB: number) => 10 ** (dB / 20);
const times = (gain: number) => `×${gain >= 1000 ? Math.round(gain).toLocaleString('en-US') : num(gain)}`;

function berry(p: Pen, x: number, y: number, r: number, squeeze = 0): void {
  p.disc(x, y, r * (1 + 0.08 * squeeze), { fill: 'rose' });
  p.box(x, y + r * 0.95, r * 0.9, r * 0.3, { fill: 'mint', round: 0.1, thick: 0.03 });
}
/** The sign for an amplifier: a triangle, in on the left, out on the right. */
function amp(p: Pen, x: number, y: number, size: number, text = ''): void {
  p.shape([[x - size * 0.5, y + size * 0.62], [x + size * 0.6, y], [x - size * 0.5, y - size * 0.62]], { fill: 'sky', round: 0.12 });
  if (text) p.text(text, x - size * 0.14, y, { size: size * 0.3 });
}
/** The tube of the game: 0 V at the bottom, the rail on top, noise in the dark. */
function tube(p: Pen, x: number, low: number, high: number, w: number): (volts: number) => number {
  const y = (volts: number) => mix(low, high, volts / RAIL);
  p.box(x, (low + high) / 2, w + 0.2, high - low + 0.2, { fill: 'white', round: 0.12 });
  p.box(x, (y(0) + y(HISS)) / 2, w, y(HISS) - low, { fill: 'graphite', round: 0.05, thick: 0 });
  p.box(x, high + 0.12, w + 0.5, 0.26, { fill: 'steel', round: 0.08 });
  return y;
}
/** A squeeze that grows, holds and lets go: 0 to 1, over 8 s. */
const squeeze = (s: number) => track(s, [[0.6, 0], [3.2, 1], [4.6, 1], [6.8, 0]]) * (0.93 + 0.07 * Math.cos(s * 5));

const HINGE: P = [-5.2, -2.7], REACH = 10; // the lever
const THINGS = [{ want: 0.3 }, { want: 2.5 }, { want: 20 }]; // mV of a raspberry, a paper cup, a bottle

export default defineLesson({
  symbols: {
    V_in: { name: 'whisper', color: 'electric', unit: 'mV', digits: 2, times: 1000 },
    G: { name: 'gain', color: 'player' },
    V_out: { name: 'output', color: 'electric', unit: 'V', digits: 2 },
    U: { name: 'rail', color: 'danger', unit: 'V', digits: 1 },
  },

  steps: [
    {
      say: 'When a robot\'s finger feels a raspberry, its sensor {V_in:whispers} 0.3 mV. The chip listens for up to 3.3 V, so it would notice nothing.',
      alt: 'A robot touches a raspberry. Next to it stands a tall empty tube that reaches 3.3 volts. A magnifier shows a sliver of voltage at its bottom.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const press = during(t, 0.8, 5.2, 0.8), hand: P = [-1.75, -0.55 - 0.32 * press];
        p.floor(-4.2);
        p.box(-1.75, -3.1, 0.9, 2.1, { fill: 'stone' });
        berry(p, -1.75, -1.65, 0.42, press);
        robot(p, -3.85, -4.2, { size: 5.4, mood: press > 0.5 ? 'worried' : 'calm', look: 0.8, right: hand });
        const y = tube(p, 4.7, -4.05, 4, 1);
        for (const volts of [1, 2, 3]) p.text(`${volts} V`, 4.7, y(volts), { size: 0.45 });
        p.line([[4.2, -4], [2.9, -2.7]], 'graphite', { width: 0.3 });
        p.disc(1.55, -1.35, 2, { fill: 'graphite' });
        p.disc(1.55, -1.35, 1.78, { fill: '#e9f3fb', thick: 0 });
        p.window(1.55, -1.35, 1.78, () => {
          p.box(1.55, -2.6, 4, 1, { fill: 'steel', thick: 0, round: 0 });
          p.box(1.55, -2.1 + 0.27 * press, 2.6, 0.02 + 0.54 * press, { fill: 'electric', thick: 0, round: 0.03 });
        });
        if (press > 0.5) p.label('0.3 mV', 1.55, -1.4, 'electric', 'up');
        p.label('3.3 V', 4.1, 4.1, 'danger', 'left');
      },
    },
    {
      say: 'An op-amp with two resistors works like a lever. A tiny lift near the hinge is a big lift at the end. Closer to the hinge means more {G:gain}.',
      alt: 'A long lever with its hinge on the left. A small teal arrow lifts it close to the hinge, a long teal arrow shows the lift at its end. The small arrow moves closer to the hinge and the lift at the end grows.',
      seconds: 10,
      still: 7.4,
      draw(p, t) {
        const gain = 10 / track(t, [[3.6, 4], [5, 2]]), small = 1.3 * (0.5 - 0.5 * Math.cos(t * Math.PI * 0.8)) + 0.04, at = REACH / gain, high = small * gain, tilt = Math.atan2(high, REACH);
        const on = (d: number): P => [HINGE[0] + d, HINGE[1] + (high * d) / REACH];
        p.floor(-4.2);
        p.line([HINGE, [HINGE[0] + REACH + 0.4, HINGE[1]]], '#93a3b3', { width: 0.06, dash: true });
        p.text('0 V', 0.6, HINGE[1] - 0.45, { size: 0.45 });
        p.box(HINGE[0], (HINGE[1] - 4.2) / 2, 0.8, HINGE[1] + 4.2, { fill: 'graphite' });
        p.arrow(HINGE[0] + REACH, HINGE[1], 0, high - 0.15, 'electric', { width: 0.42 });
        p.arrow(HINGE[0] + at, HINGE[1], 0, small - 0.1, 'electric', { width: 0.42 });
        p.bar(HINGE, on(REACH), 0.2, { fill: 'steel' });
        for (const [from, to] of [[0, at], [at, REACH]]) resistor(p, ...on((from + to) / 2), { size: 1.25, turn: tilt });
        p.disc(...HINGE, 0.34, { fill: 'brass' });
        p.disc(...on(at), 0.24, { fill: 'graphite' });
        p.label('in', HINGE[0] + at, HINGE[1], 'electric', 'down');
        p.label(`out: ${num(gain, gain % 1 ? 1 : 0)} times`, HINGE[0] + REACH, HINGE[1], 'electric', 'down');
      },
    },
    {
      say: 'Turn the {G:gain}. With too little, the signal drowns in the noise of the chip. With too much, it hits the {U:rail}, and its top is cut off flat.',
      alt: 'A graph of the output while a finger squeezes. With little gain the curve stays in the grey noise. With too much gain it is cut off at 3.3 volts. In between the whole curve is visible.',
      seconds: 8,
      still: 7.9,
      drag: { dB: { label: 'Gain', min: 36, max: 80, value: 78, step: 2, unit: 'dB', at: ({ dB }) => [mix(-4, 4, (dB - 36) / 44), -4] } },
      numbers: ({ dB }) => ({ G: gainOf(dB), top: 2.5 * SENSOR * gainOf(dB) }),
      draw(p, t, { dB, G, top }) {
        p.mat();
        const graph = axes(p, { x: 0, y: 1.1, w: 11.4, h: 7, from: [0, 0], to: [8, 3.9], names: ['', 'output, volts'], marksY: [0, 1, 2, 3] });
        graph.band(0, HISS, 'graphite', 0.28);
        graph.line([[0, RAIL], [8, RAIL]], 'danger', { width: 0.12 });
        const real = (s: number) => squeeze(s) * top;
        if (top > RAIL) graph.curve((s) => Math.min(real(s), 3.88), 'electric', { width: 0.06, dash: true });
        graph.curve((s) => Math.min(RAIL, real(s)), 'electric', { width: 0.17, points: 120 });
        // The noise of the chip, on top of everything it sees.
        graph.line(Array.from({ length: 161 }, (_, i): P => [i / 20, 0.24 + 0.2 * Math.sin(i * 2.4) * Math.sin(i * 0.71 + 1)]), '#5b6480', { width: 0.05 });
        const now = clamp(t, 0, 8), [x] = graph.at(now, 0), [, y] = graph.at(now, Math.min(RAIL, real(now)));
        p.disc(x, y, 0.2, { fill: 'electric' });
        const fits = top <= RAIL && top >= 2 * HISS;
        p.label(top > RAIL ? 'cut off' : fits ? 'every wiggle is there' : 'lost in the noise', ...graph.at(3.9, top > RAIL ? 2.95 : Math.max(top, HISS) + 0.12), fits ? 'goal' : 'danger', top > RAIL ? 'down' : 'up');
        p.line([[-4, -4], [4, -4]], '#c4dcd3', { width: 0.2 });
        p.label(times(G), mix(-4, 4, (dB - 36) / 44), -3.7, 'player', 'up');
      },
    },
    {
      say: 'Engineers count {G:gain} in decibels. Every 20 dB makes the {V_in:whisper} ten times bigger.',
      alt: 'A small voltage of 3 millivolts goes through three amplifiers in a row. Each adds 20 decibels and makes it ten times bigger, up to 3 volts.',
      seconds: 9,
      still: 8,
      numbers: (_, t) => {
        const stage = clamp(Math.floor((t - 0.6) / 1.9), 0, 2), G = 10 ** (stage + 1);
        return { V_in: 0.003, G, V_out: 0.003 * G };
      },
      formula: 'V_out = G * V_in',
      twice: 'Twice the {G:gain}: twice the {V_out:output}, until it hits the rail.',
      draw(p, t, { G }) {
        const stage = Math.round(Math.log10(G)), spots = [-4.9, -1.65, 1.6, 4.85], volts = ['3 mV', '30 mV', '300 mV', '3 V'];
        p.mat();
        wire(p, [[-5.4, -0.6], [5.5, -0.6]], { flow: t * 0.12, beads: 7, width: 0.14 });
        for (let i = 0; i < 3; i++) {
          const x = spots[i] + 1.6, on = i < stage;
          p.fade(on ? 1 : 0.4, () => amp(p, x, -0.6, 1.9, '×10'));
          if (on) p.label('+20 dB', x, -2, 'player', 'down');
        }
        for (let i = 0; i <= stage; i++) p.label(volts[i], spots[i], 0.6, 'electric', 'up');
        // The same three steps on a ruler for decibels.
        const at = (dB: number) => mix(-4.6, 4.6, dB / 60), reach = stage === 1 ? 20 * ease(t, 0.2, 0.9) : 20 * (stage - 1) + 20 * ease(t, 0.6 + 1.9 * (stage - 1), 1.3 + 1.9 * (stage - 1));
        p.box(0, 3.4, 9.8, 0.9, { fill: 'white' });
        p.box((at(0) + at(reach)) / 2, 3.4, Math.max(0.02, at(reach) - at(0)), 0.5, { fill: 'player', thick: 0, round: 0.08 });
        for (const dB of [0, 20, 40, 60]) p.text(`${dB} dB`, at(dB), 2.45, { size: 0.5, color: 'white' });
        p.text(`${times(G)}`, 0, -4.1, { size: 1, color: 'white' });
      },
    },
    {
      say: 'Fingers, feet and wrists of a robot all give such faint signals. In the game you squeeze, and you feel only what the amplifier shows.',
      alt: 'Three tubes with the same gain. The raspberry stays in the noise, the paper cup fits, the bottle runs against the rail.',
      seconds: 7,
      still: 4,
      draw(p, t) {
        p.floor(-4.2);
        THINGS.forEach(({ want }, i) => {
          const x = -3.9 + 3.9 * i, press = during(t, 0.6 + 0.4 * i, 6.6, 0.9), wish = want * SENSOR * 600, volts = Math.min(RAIL, wish * press), y = tube(p, x, -1.2, 3.6, 1.3);
          p.box(x, (y(0) + y(volts)) / 2, 0.9, Math.max(0.01, y(volts) - y(0)), { fill: 'electric', thick: 0, round: 0.05 });
          p.box(x, -3.85, 1.6, 0.6, { fill: 'stone' });
          if (i === 0) berry(p, x, -3.15, 0.38, press);
          else if (i === 1) p.shape([[x - 0.62, -2.05], [x + 0.62, -2.05], [x + 0.44, -3.5], [x - 0.44, -3.5]], { fill: 'card', round: 0.08 });
          else {
            p.box(x, -2.75, 0.95, 1.5, { fill: 'sky', round: 0.25 });
            p.box(x, -1.86, 0.4, 0.28, { fill: 'shell', round: 0.05 });
          }
          const squeezeAt = 1.15 - 0.32 * press;
          for (const side of [-1, 1]) p.box(x + side * (squeezeAt + (i ? 0.1 : -0.05)), -2.95, 0.28, 1.15, { fill: 'graphite', round: 0.1 });
          p.label(`${want} mV`, x, 3.95, 'electric', 'up');
          if (press > 0.95) (i === 1 ? tick : cross)(p, x, 1.6, t - 1.6 - 0.4 * i, 0.5);
        });
      },
    },
  ],

  live: { formula: 'V_out = min(G * V_in, U)', say: ({ want }) => `This grip whispers {V_in:${num(want, 2)} mV} when it is right.` },
  won: ({ G1, G2, G3 }) => `The loud bottle needed only {G:${times(G3)}}, the paper cup {G:${times(G1)}}, the soft raspberry {G:${times(G2)}}. So each signal filled the tube and never hit the rail.`,
});
