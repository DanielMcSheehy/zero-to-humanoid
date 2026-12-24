import { along, axes, battery, clamp, coil, cross, defineLesson, ease, mix, motor, num, tick } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { burst, flash, lever } from './learn-l4-drive.ts';

// The magnet of the game: 12 V through 4 Ω make 3 A. Its current fades with L / R = 0.5 s.
const FULL = 3, FADE = 0.5, L = 2, LIMIT = 60;

const LEFT = -4.4, RIGHT = 4.4, HIGH = 1.7, LOW = -3.6, ROUND = 4.2, NEAR = 2.3; // the circuit, and the way round the coil
/** Battery, coil and switch: plus on top. */
const MAIN: P[] = [[LEFT, -1], [LEFT, HIGH], [RIGHT, HIGH], [RIGHT, LOW], [LEFT, LOW], [LEFT, -1]];
/** From the coil through the diode and back into the coil. */
const LOOP: P[] = [[-NEAR, HIGH], [NEAR, HIGH], [NEAR, ROUND], [-NEAR, ROUND], [-NEAR, HIGH]];

function beads(p: Pen, way: readonly P[], flow: number, n: number, fill: Paint = 'electric', r = 0.24): void {
  for (let i = 0; i < n; i++) p.disc(...along(way, (flow + i / n) % 1), r, { fill, thick: 0 });
}
/** A diode lies from its plain end to its striped end along +x. Current passes only that way. */
function diode(p: Pen, x: number, y: number, size: number, turn = 0): void {
  p.at(x, y, { turn, scale: size }, () => {
    p.bar([-1.2, 0], [1.2, 0], 0.16, { fill: 'steel' });
    p.box(0, 0, 1.3, 0.7, { fill: 'graphite', round: 0.1 });
    p.box(0.42, 0, 0.18, 0.7, { fill: 'shell', round: 0, thick: 0 });
  });
}
/** The circuit without its current. `closed` is the switch. */
function circuit(p: Pen, closed: number, on: number, dead = false): void {
  p.line([[LEFT, 0], [LEFT, HIGH], [RIGHT, HIGH], [RIGHT, -0.1]], 'graphite', { width: 0.24 });
  p.line([[RIGHT, -1.9], [RIGHT, LOW], [LEFT, LOW], [LEFT, -2]], 'graphite', { width: 0.24 });
  coil(p, 0, HIGH, { w: 3.6, h: 1.7, turns: 8, on });
  lever(p, RIGHT, -1, 1.8, closed, { out: -1, fill: dead ? 'rubber' : 'steel', width: 0.34 });
  battery(p, LEFT, -1, { size: 2.2 });
}

export default defineLesson({
  symbols: {
    V: { name: 'voltage', color: 'danger', unit: 'V' },
    L: { name: 'size of the coil', unit: 'H' },
    I: { name: 'current', color: 'electric', unit: 'A', digits: 1 },
    t: { name: 'time to stop', color: 'signal', unit: 's', digits: 2 },
  },
  steps: [
    {
      say: 'Current in a coil is like a heavy train: it cannot stop at once. Open the switch, and it pushes on, until a {V:spark} jumps the gap.',
      alt: 'Beads of current run from a battery through a coil and a closed switch. The switch opens. The beads crowd in front of the gap, a red column of voltage shoots up, and a spark burns the switch.',
      seconds: 7,
      still: 4,
      draw(p, t) {
        const open = 2.2, gap = ease(t, open, open + 0.3), pushed = clamp((t - open - 0.1) / 1.4), bang = t > 3.7 && t < 4.8, dead = t >= 4.8, flow = Math.min(t, open) * 0.16;
        p.mat();
        circuit(p, 1 - gap, t < open ? 1 : 1 - pushed * (bang || dead ? 1 : 0.3), t > 4.2);
        if (t < open) beads(p, MAIN, flow, 18);
        else if (!dead) {
          // What still comes out of the coil finds no way on and crowds before the gap.
          const last = Math.round(9 * pushed);
          for (let i = 0; i < 9; i++) {
            const [x, y] = i < last ? along([[RIGHT, 0.2], [RIGHT, HIGH], [2, HIGH]], i * 0.085) : along([[-2, HIGH], [2, HIGH], [RIGHT, HIGH]], ((t * 0.5 + i / 9) % 1) * 0.6);
            p.disc(x, y, 0.24, { fill: 'electric', thick: 0 });
          }
        }
        const volts = 400 * pushed ** 2 * (dead ? 0 : 1), h = 4.6 * (volts / 400);
        if (volts > 4) p.box(1.7, LOW + 0.3 + h / 2, 0.7, h, { fill: 'danger', round: 0.1 });
        if (bang) {
          flash(p, [RIGHT, 0], [RIGHT, -1.9], t, 0.24);
          burst(p, RIGHT, -1, 1.35, ((t - 3.7) * 2.4) % 1);
        }
        cross(p, RIGHT, -1, t - 4.8, 0.75);
        p.label('coil', 0, HIGH + 1, 'electric', 'up');
        p.label(t < open ? 'switch' : dead ? 'switch burnt' : `${num(volts)} V`, t < open || dead ? 2.7 : 1.2, t < open || dead ? -1 : LOW + h, volts > 4 || dead ? 'danger' : 'signal', 'left');
      },
    },
    {
      say: 'How hard does it push? That depends on how fast you stop it. Give the {I:current} more {t:time}, and watch the {V:voltage}.',
      alt: 'A graph of the current falling from 3 amperes to zero. The faster it falls, the higher the red column of voltage next to it. A dashed line at 60 volts shows what a switch survives.',
      seconds: 4,
      still: 2,
      drag: { t: { label: 'Time to stop', min: 0.01, max: 0.5, value: 0.02, step: 0.01, at: ({ t }) => [-4.55 + ((0.05 + t) / 0.6) * 6.4, -3.45] } },
      numbers: ({ t }) => ({ L, I: FULL, V: (L * FULL) / t }),
      formula: 'V = L * I / t',
      twice: 'Twice the {t:time}: half the {V:voltage}. No time at all: no limit!',
      draw(p, now, { t, V }) {
        const start = 0.05, k = ((now % 2) / 2) * 0.6, falls = (a: number) => (a < start ? FULL : Math.max(0, FULL * (1 - (a - start) / t)));
        p.mat();
        const graph = axes(p, { x: -1.6, y: 0.1, w: 7.6, h: 8.6, from: [0, 0], to: [0.6, 3.6], names: ['seconds', 'A'], marksX: [0, 0.2, 0.4], marksY: [0, 3] });
        graph.under(falls, 'electric', 0.2);
        graph.line([[0, FULL], [start, FULL], [start + t, 0], [0.6, 0]], 'electric', { width: 0.16 });
        graph.dot(k, falls(k), 'electric', 0.22);
        // One scale for every voltage: a column as high as the picture is 600 V.
        const x = 4.1, low = -3.9, high = (volts: number) => (7.4 * volts) / 600;
        p.box(x, low + 3.9, 2.4, 8.4, { fill: 'white', round: 0.25 });
        p.box(x, low + high(V) / 2, 1.1, Math.max(0.06, high(V)), { fill: V > LIMIT ? 'danger' : 'goal', round: 0.05 });
        p.line([[x - 1.1, low + high(LIMIT)], [x + 1.1, low + high(LIMIT)]], 'signal', { width: 0.07, dash: true });
        p.label(`${num(V)} V`, x, low + Math.max(high(V), 1), V > LIMIT ? 'danger' : 'goal', 'up');
        p.label(V > LIMIT ? 'over 60 V: switch dies' : 'under 60 V: it lives', -0.6, 2.6, V > LIMIT ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'A diode is a one-way door for {I:current}. It opens towards the stripe. From the other side, the flow pushes it shut.',
      alt: 'A pipe with a flap, and a diode with a stripe below it. Beads from the left push the flap open and pass. Then they come from the right, and the flap stays shut.',
      seconds: 8,
      still: 2,
      draw(p, t) {
        const forward = t < 4, open = forward ? ease(t, 0.3, 0.9) : 1 - ease(t, 4.2, 4.6), y = 1.2;
        p.mat();
        p.box(0, y, 11, 3.4, { fill: 'steel', round: 0.3 });
        p.box(0, y, 11, 2.5, { fill: 'white', round: 0.2, thick: 0 });
        p.box(-0.32, y - 1.05, 0.35, 0.5, { fill: 'graphite', round: 0.05 });
        for (let i = 0; i < 11; i++) {
          // First they stream through, then they come back and crowd before the flap.
          const row = Math.floor(i / 2) * 0.62, x = forward ? -5.2 + ((i * 0.95 + 1.9 * Math.max(0, t - 0.6)) % 10.45) : Math.max(0.75 + row, 5.6 - 3 * (t - 4) + row);
          if (forward ? t < 0.6 + (x + 0.4) / 1.9 && x > -0.4 : x > 5.2) continue;
          p.disc(x, forward ? y - 0.55 + 0.55 * (i % 3) : y - 0.5 + (i % 2), 0.24, { fill: 'electric', thick: 0 });
        }
        const a = -Math.PI / 2 + open * 1.25;
        p.bar([0, y + 1.15], [2.2 * Math.cos(a), y + 1.15 + 2.2 * Math.sin(a)], 0.24, { fill: 'graphite' });
        p.disc(0, y + 1.15, 0.24, { fill: 'brass' });
        diode(p, 0, -2.9, 2.2);
        p.arrow(forward ? -5.4 : 5.4, -2.9, forward ? 2.2 : -2.2, 0, 'electric', { width: 0.36 });
        if (forward) p.arrow(3.2, -2.9, 2.2, 0, 'electric', { width: 0.36, alpha: open });
        else cross(p, -4.2, -2.9, t - 4.8, 0.6);
        p.label('stripe', 0.95, -2.15, 'signal', 'up');
      },
    },
    {
      say: 'Put it across the coil, stripe to plus. Switch on: it is {signal:shut}. Switch off: the {I:current} runs round through it, and fades in peace.',
      alt: 'The circuit with a diode above the coil. With the switch closed, the current runs through battery and switch. After it opens, the current circles through coil and diode, slower and slower.',
      seconds: 9,
      still: 4,
      draw(p, t) {
        // Four times slower than the magnet of the game.
        const open = 3, tau = 4 * FADE, after = Math.max(0, t - open), I = Math.exp(-after / tau), gap = ease(t, open, open + 0.3);
        p.mat();
        p.line([[-NEAR, HIGH], [-NEAR, ROUND], [NEAR, ROUND], [NEAR, HIGH]], 'graphite', { width: 0.24 });
        circuit(p, 1 - gap, I);
        diode(p, 0, ROUND, 1.15, Math.PI);
        if (t < open) beads(p, MAIN, t * 0.16, 18);
        else p.fade(clamp(I * 3), () => beads(p, LOOP, 0.35 * tau * (1 - I), 11));
        p.label(`${num(FULL * I, 1)} A`, 0, HIGH - 0.8, 'electric', 'down');
        p.label(t < open ? 'on' : '13 V, no spark', RIGHT - 0.4, -1.1, t < open ? 'signal' : 'goal', 'left');
        p.label('stripe', -1.3, ROUND, 'signal', 'left');
        tick(p, RIGHT - 0.4, -2.7, t - open - 0.8, 0.6);
      },
    },
    {
      say: 'The magnet lets go late. A resistor in line with the diode makes it {t:quicker}, for more {V:volts}. In the game: how quick may it be?',
      alt: 'A magnet on a trolley holds a steel puck. The switch opens, the current bar shrinks, and only when it is half empty the puck falls, a good way further on.',
      seconds: 6,
      still: 3.1,
      draw(p, t) {
        // It holds four times the weight, so it lets go at half the current: 0.35 s, here five times slower.
        const off = 1.6, slow = 5, I = t < off ? 1 : Math.exp(-(t - off) / (FADE * slow)), drop = off + FADE * slow * Math.LN2, x = mix(-3.3, 3.6, clamp(t / 5.4)), at = mix(-3.3, 3.6, drop / 5.4), offAt = mix(-3.3, 3.6, off / 5.4);
        const fall = Math.max(0, t - drop), y = Math.max(-3.55, -0.15 - 3.2 * fall * fall), free = t > drop, px = free ? Math.min(at + fall * 1.28, at + 1.3) : x;
        p.floor(-4);
        p.box(0, 3.6, 11.6, 0.4, { fill: 'steel', round: 0.15 });
        motor(p, x, 3.3, 0.5, 0);
        p.bar([x, 3], [x, 1.8], 0.3, { fill: 'steel' });
        coil(p, x, 0.9, { w: 1.9, h: 1.5, turns: 5, on: I });
        p.box(px, y, 1.7, 0.7, { fill: 'iron', round: 0.12 });
        p.line([[offAt, 2.9], [offAt, -3.9]], 'signal', { width: 0.07, dash: true, alpha: t > off ? 1 : 0 });
        if (t > off) p.label('off', offAt, -3, 'signal', 'left');
        if (free) p.label('0.35 s late', at, -1.6, 'goal', at > 1 ? 'left' : 'right');
        p.box(-4.9, 0.4, 0.8, 4.4, { fill: 'white', round: 0.15 });
        p.box(-4.9, -1.7 + 2.1 * I, 0.56, 4.2 * I, { fill: 'electric', round: 0.08, thick: 0 });
        p.label(`${num(FULL * I, 1)} A`, -4.9, -1.8, 'electric', 'down');
      },
    },
  ],
  live: {
    formula: 'V = L * I / t',
    say: ({ state, amps, limit }) => (state === 3 ? 'All five in the cup.' : state === 2 ? 'Off! The {I:current} runs round and fades.' : state === 1 ? 'Soon the switch opens.' : `Now {I:${num(amps)} A}, and a switch for {V:${num(limit)} V}. How quick?`),
  },
  won: ({ I_slow, V_slow, limit_slow, I_quick, V_quick, limit_quick }) => `{I:${num(I_slow)} A} behind a ${num(limit_slow)} V switch had to stop slowly, with {V:${num(V_slow)} V}. {I:${num(I_quick)} A} behind ${num(limit_quick)} V could stop in {t:0.05 s}, with {V:${num(V_quick)} V}. Both switches live.`,
});
