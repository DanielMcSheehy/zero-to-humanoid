import { TAU, axes, clamp, coil, defineLesson, ease, mix, num, onAxes } from '@lesson';
import type { P, Pen } from '@lesson';

const at = (x: number, y: number, r: number, a: number): [number, number] => [x + r * Math.cos(a), y + r * Math.sin(a)];
/** Where the three coils sit, and the colours of their wires. */
const COILS = [TAU / 4, TAU / 4 + TAU / 3, TAU / 4 + (2 * TAU) / 3] as const;
const WIRES = ['brass', 'stone', 'mint'] as const;
/** The six steps of a turn: which wire hangs on plus, which on minus. The field then points a sixth of a turn further each time. */
const STEPS = [[0, 1], [2, 1], [2, 0], [1, 0], [1, 2], [0, 2]] as const;
/** Direction in which the coils pull during a step: along plus, away from minus. */
function fieldOf([plus, minus]: readonly [number, number]): number {
  return Math.atan2(Math.sin(COILS[plus]) - Math.sin(COILS[minus]), Math.cos(COILS[plus]) - Math.cos(COILS[minus]));
}

/** A motor cut open: three coils that stand still, and a magnet that turns. The red end points along `turn`. */
function motor3(p: Pen, x: number, y: number, r: number, turn: number, plus = -1, minus = -1): void {
  p.disc(x, y, r, { fill: 'graphite', thick: 0.14 });
  p.disc(x, y, r * 0.9, { fill: 'shell', thick: 0 });
  COILS.forEach((a, i) => {
    const on = i === plus || i === minus ? 1 : 0;
    if (on) p.fade(0.4, () => p.disc(...at(x, y, r * 0.68, a), r * 0.3, { fill: 'electric', thick: 0 }));
    coil(p, ...at(x, y, r * 0.68, a), { w: r * 0.34, h: r * 0.36, turn: a, on, turns: 4 });
  });
  p.at(x, y, { turn }, () => {
    p.box(r * 0.2, 0, r * 0.4, r * 0.24, { fill: 'rose', round: 0.06 });
    p.box(-r * 0.2, 0, r * 0.4, r * 0.24, { fill: 'sky', round: 0.06 });
  });
  p.disc(x, y, r * 0.08, { fill: 'steel' });
}

/** Volts against current, as in the game: the coil makes the current follow slowly, and the measurement is a moment old. */
const ASKED = 0.5, WIDE = 2.4, DT = 0.01, LAG = 9;
const askedAt = (t: number) => (t % 1.2 >= 0.1 && t % 1.2 < 0.75 ? ASKED : 0);
function currents(correction: number): number[] {
  const now = [0];
  for (let i = 0; i * DT < WIDE; i++) {
    const volts = correction * (askedAt(i * DT) - (now[i - LAG] ?? 0));
    now.push(clamp(now[i] + (DT / 0.35) * (volts - 0.5 * now[i]), -1, 1));
  }
  return now;
}
const GRAPH = { x: 0, y: 1.75, w: 11.4, h: 5.9, from: [0, -30], to: [WIDE, 100], names: ['time', 'current, %'], marksY: [0, 50, 100] } as const;

export default defineLesson({
  symbols: {
    U: { name: 'voltage', sign: 'V', color: 'electric', unit: 'V', digits: 1 },
    K: { name: 'correction', digits: 1 },
    w: { name: 'asked', color: 'signal', unit: '%', times: 100 },
    I: { name: 'measured', color: 'electric', unit: '%', times: 100 },
  },
  steps: [
    {
      say: 'A joint motor has three wires. Put a battery on two of them, and the magnet turns, lines up and stays there. Then the {torque:pull} is gone.',
      alt: 'A motor cut open: three coils around a magnet. A battery is plugged into two wires, two coils glow, the magnet swings round, wobbles and stops. A violet arrow shrinks to nothing.',
      seconds: 7,
      still: 4.8,
      draw(p, t) {
        const x = 1.9, y = 0.2, r = 3.6, aim = fieldOf(STEPS[0]), on = t > 1, s = Math.max(0, t - 1);
        const gap = -2.3 * Math.exp(-1.5 * s) * Math.cos(3.1 * s), turn = aim + (on ? gap : -2.3);
        p.mat();
        const plus: P = [-4.4, 1.35], minus: P = [-4.4, -1.35], plug = 1.3 * (1 - ease(t, 0.5, 1));
        COILS.forEach((a, i) => {
          const [cx, cy] = at(x, y, r * 0.95, a), end: P = i === 0 ? plus : i === 1 ? minus : [-2.6, -4];
          p.line(i === 0 ? [[cx, cy], [cx, 4.4], [-4.4, 4.4], [end[0], end[1] + plug]] : i === 1 ? [[cx, cy], [-3, cy], [-4.4, -2.6], [end[0], end[1] - plug]] : [[cx, cy], [cx, -4], end], on && i < 2 ? 'electric' : WIRES[i], { width: 0.22 });
        });
        p.box(-4.4, 0, 1.6, 2.5, { fill: 'graphite', round: 0.2 });
        p.text('+', -4.4, 0.75, { size: 0.8, color: 'white' });
        p.text('\u2212', -4.4, -0.8, { size: 0.8, color: 'white' });
        motor3(p, x, y, r, turn, on ? 0 : -1, on ? 1 : -1);
        if (on) p.twist(x, y, 1.35, turn, clamp(-gap * 0.9, -2.2, 2.2), 'torque', { width: 0.34 });
        if (t > 4.3) p.label('lined up: no pull', x, y - r, 'torque', 'down');
      },
    },
    {
      say: 'A motor driver moves the {U:current} on to the next two wires before the magnet arrives. So the {torque:pull} never stops.',
      alt: 'Six switches in three pairs sit between plus and minus. Two are closed at a time. The glowing coils step around the motor, and the magnet chases them without ever arriving.',
      seconds: 9,
      still: 3.4,
      draw(p, t) {
        const x = 2.35, y = 0.4, r = 2.85, sixth = TAU / 6, turn = (t / 9) * 2 * TAU, step = Math.floor(turn / sixth);
        // The first step pulls along 60 degrees; the magnet starts there, so the driver always runs one to two steps ahead.
        const now = STEPS[(((step + 2) % 6) + 6) % 6], start = fieldOf(STEPS[0]), field = fieldOf(now), magnet = start + turn;
        p.mat();
        p.box(-3.5, 0.2, 4.4, 5.6, { fill: 'white', round: 0.25 });
        p.line([[-5.4, 2.55], [-1.6, 2.55]], 'danger', { width: 0.16 });
        p.line([[-5.4, -2.15], [-1.6, -2.15]], 'signal', { width: 0.16 });
        p.text('+', -5.3, 3.55, { size: 0.7, color: 'white' });
        p.text('\u2212', -5.3, -3.15, { size: 0.7, color: 'white' });
        COILS.forEach((a, i) => {
          const cx = -4.9 + i * 1.4, wire = i === now[0] || i === now[1], [mx, my] = at(x, y, r * 0.95, a);
          p.line([[cx, 0.2], [cx + 0.45, 0.2]], wire ? 'electric' : WIRES[i], { width: 0.18 });
          p.line(i === 0 ? [[cx + 0.45, 0.2], [cx + 0.45, 3.9], [mx, 3.9], [mx, my]] : i === 1 ? [[cx + 0.45, 0.2], [cx + 0.45, -3.4], [mx, -3.4], [mx, my]] : [[cx + 0.45, 0.2], [cx + 0.45, -4.1], [mx, -4.1], [mx, my]], wire ? 'electric' : WIRES[i], { width: 0.18 });
          for (const high of [true, false]) {
            const on = high ? i === now[0] : i === now[1], top = high ? 2.55 : 0.2, low = high ? 0.2 : -2.15, middle = (top + low) / 2;
            p.line([[cx, top], [cx, middle + 0.45]], on ? 'electric' : 'graphite', { width: 0.16 });
            p.line([[cx, middle - 0.45], [cx, low]], on ? 'electric' : 'graphite', { width: 0.16 });
            p.line([[cx, middle - 0.45], on ? [cx, middle + 0.45] : [cx - 0.42, middle + 0.4]], on ? 'electric' : 'graphite', { width: 0.24 });
            p.disc(cx, middle - 0.45, 0.13, { fill: 'graphite', thick: 0 });
            p.disc(cx, middle + 0.45, 0.13, { fill: 'graphite', thick: 0 });
          }
        });
        motor3(p, x, y, r, magnet, now[0], now[1]);
        p.arrow(...at(x, y, r * 1.02, field), 0.75 * Math.cos(field), 0.75 * Math.sin(field), 'electric', { width: 0.3 });
        p.twist(x, y, 1.15, magnet, (((field - magnet) % TAU) + TAU) % TAU - 0.35, 'torque', { width: 0.3 });
      },
    },
    {
      say: 'The robot\'s brain {w:asks} for a current, because that sets the pull. The driver {I:measures} it, and the more is missing, the harder it pushes.',
      alt: 'Two columns: asked, at 50 percent, and measured, which rises towards it. A bracket marks what is missing, and an arrow for the voltage shrinks as the gap closes.',
      seconds: 7,
      still: 2.2,
      formula: 'U = K * (w - I)',
      twice: 'Twice as much missing: twice the {U:voltage}. Twice the correction: twice the {U:voltage} too.',
      numbers(_, t) {
        const w = 0.5, I = Math.round(44 * (1 - Math.exp(-1.1 * Math.max(0, t - 0.9)))) / 100;
        return { K: 8, w, I, U: 8 * (w - I) };
      },
      draw(p, _, { w, I, U }) {
        const low = -3.6, high = 11.5, column = (x: number, value: number, color: 'signal' | 'electric') => {
          p.box(x, low + 3.2, 1.7, 6.6, { fill: 'white', round: 0.15 });
          if (value > 0.004) p.box(x, low + (value * high) / 2, 1.4, value * high, { fill: color, round: 0.08, thick: 0.05 });
        };
        p.mat();
        column(-4, w, 'signal');
        column(-0.2, I, 'electric');
        p.line([[-3.1, low + w * high], [1.6, low + w * high]], 'signal', { width: 0.07, dash: true });
        p.measure([1.05, low + I * high], [1.05, low + w * high], `missing ${num(100 * (w - I))} %`, 'danger', { off: 0, side: 'right' });
        p.arrow(4.6, low, 0, U * 1.45, 'electric', { width: 0.9 });
        p.label(`asked ${num(100 * w)} %`, -4, low + 6.7, 'signal', 'up');
        p.label(`measured ${num(100 * I)} %`, -0.2, low + 6.7, 'electric', 'up');
        p.label(`pushes ${num(U, 1)} V`, 4.6, low - 0.1, 'electric', 'down');
      },
    },
    {
      say: 'Tune it. If it is too gentle, the {I:current} comes late and weak. If it is too hard, it overshoots, because the reading is a moment old.',
      alt: 'A graph with the asked current as blocks and the measured one as a line. With little correction the line crawls, with much it swings wildly. A robot arm below follows the line.',
      seconds: 6,
      still: 2.6,
      drag: { K: { label: 'Correction', min: 0.5, max: 10, value: 0.5, step: 0.5, at: ({ K }) => [-3.4 + (K / 10) * 7.6, -4.4] } },
      draw(p, t, { K }) {
        const now = currents(K), s = (t / 6) * WIDE, i = Math.min(now.length - 1, Math.round(s / DT));
        p.mat();
        const graph = axes(p, GRAPH);
        graph.line(Array.from({ length: 241 }, (_, k): P => [k * DT, 100 * askedAt(k * DT)]), 'signal', { width: 0.09 });
        graph.line(now.slice(0, 241).map((v, k): P => [k * DT, clamp(100 * v, -30, 100)]), 'electric', { width: 0.07, alpha: 0.35 });
        graph.line(now.slice(0, i + 1).map((v, k): P => [k * DT, clamp(100 * v, -30, 100)]), 'electric', { width: 0.15 });
        p.disc(...onAxes(GRAPH)(s, clamp(100 * now[i], -30, 100)), 0.2, { fill: 'electric' });
        // An arm that is lifted by this current.
        const shoulder: P = [-0.4, -2.6], lift = (v: number) => -0.4 + 1.6 * clamp(v, -0.2, 1);
        p.bar(shoulder, at(...shoulder, 2.6, lift(askedAt(s))), 0.12, { fill: 'signal', thick: 0 });
        p.bar(shoulder, at(...shoulder, 2.6, lift(now[i])), 0.42, { fill: 'sky' });
        p.disc(...at(...shoulder, 2.6, lift(now[i])), 0.34, { fill: 'mint' });
        p.disc(...shoulder, 0.46, { fill: 'graphite' });
        p.line([[-3.4, -4.4], [4.2, -4.4]], 'white', { width: 0.12 });
        p.label(K < 2 ? 'late and weak' : K <= 3.5 ? 'it follows' : K < 5 ? 'overshoots a little' : 'jumps back and forth', -3.3, -2.6, K < 2 || K >= 5 ? 'danger' : K <= 3.5 ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'A humanoid has a driver in every joint, correcting thousands of times a second. In the game, tune them until the {I:current} does as {w:asked}.',
      alt: 'A robot lifts its feet in turn. A teal light in every joint of its arms and legs glows when that joint works.',
      seconds: 6,
      still: 1.5,
      draw(p, t) {
        const y = -4.3, s = 2.05, lift = Math.sin((t / 3) * TAU), joints: [number, number, number][] = [];
        p.floor(y);
        for (const side of [-1, 1]) {
          const up = Math.max(0, side * lift), hip: P = [side * 0.36 * s, y + 1.35 * s], foot: P = [side * 0.42 * s, y + 0.2 + 1.1 * up], knee: P = [side * (0.42 + 0.34 * up) * s, mix(y + 0.8 * s, y + 1.05 * s, up)];
          p.bar(hip, knee, 0.6, { fill: 'shell' });
          p.bar(knee, foot, 0.55, { fill: 'shell' });
          p.box(foot[0] + side * 0.1, foot[1] - 0.02, 1.15, 0.42, { fill: 'graphite', round: 0.12 });
          joints.push([...hip, up] as [number, number, number], [...knee, up] as [number, number, number], [foot[0], foot[1] + 0.45, up]);
        }
        p.box(0, y + 2.1 * s, 1.55 * s, 1.35 * s, { fill: 'shell', round: 0.5 });
        p.box(0, y + 3.35 * s, 1.2 * s, 0.9 * s, { fill: 'shell', round: 0.35 });
        p.box(0, y + 3.35 * s, 0.9 * s, 0.55 * s, { fill: '#1b2036', round: 0.22, thick: 0 });
        for (const side of [-0.42, 0.42]) p.line([[side - 0.2, y + 3.31 * s], [side, y + 3.42 * s], [side + 0.2, y + 3.31 * s]], '#8ff3ff', { width: 0.2 });
        for (const side of [-1, 1]) {
          const up = Math.max(0, -side * lift), shoulder: P = [side * 0.95 * s, y + 2.5 * s], elbow: P = [side * 1.35 * s, y + 1.95 * s], hand: P = [side * (1.4 + 0.25 * up) * s, y + (1.35 + 0.85 * up) * s];
          p.bar(shoulder, elbow, 0.58, { fill: 'sky' });
          p.bar(elbow, hand, 0.52, { fill: 'sky' });
          p.disc(...hand, 0.36, { fill: 'mint' });
          joints.push([...shoulder, up] as [number, number, number], [...elbow, up] as [number, number, number]);
        }
        for (const [x, jy, on] of joints) {
          p.disc(x, jy, 0.46, { fill: 'graphite' });
          p.fade(0.25 + 0.75 * on, () => p.disc(x, jy, 0.33, { fill: 'electric', thick: 0 }));
        }
        p.label('motor driver', 0.95 * s + 0.4, y + 2.6 * s, 'electric', 'right');
      },
    },
  ],
  live: { formula: 'U = K * (w - I)', say: ({ heat }) => (heat > 0.3 ? '{danger:It overshoots, and the driver heats up.}' : 'What is missing decides the voltage.') },
  won: ({ first, second, third, fourth }) => {
    const k = (value: number) => num(value, value % 1 && 1);
    return `Slow motors followed at a correction of ${k(first)}, quick ones at ${second === fourth ? k(second) : `${k(second)} and ${k(fourth)}`}, the third at ${k(third)}. No number fits all: you looked at how each {I:current} followed what was {w:asked}.`;
  },
});
