import { along, axes, battery, chip, clamp, coil, defineLesson, ease, mix, num, resistor, robot, wire } from '@lesson';
import type { P, Pen } from '@lesson';
import { warmth } from './learn-l4-power.ts';

const BATTERY = 48;

/** The knife switch of the game, from its hinge at x, y to a contact on the right. `open` from 0 to 1. */
function knife(p: Pen, x: number, y: number, long: number, open: number): void {
  const a = 0.65 * open;
  p.disc(x + long, y, 0.2, { fill: 'brass' });
  p.bar([x, y], [x + long * Math.cos(a), y + long * Math.sin(a)], 0.26, { fill: 'player' });
  p.disc(x, y, 0.2, { fill: 'brass' });
}

/** A coil, a tank and a load, slowly switched. Volts in steady state, for the pictures with a time line. */
const PERIOD = 1.5;
const closed = (t: number, share: number) => ((t % PERIOD) + PERIOD) % PERIOD < share * PERIOD;
/** Current in the coil, around its average: it climbs while the switch is closed and falls while it is open. */
function wave(t: number, share: number): number {
  const k = (((t % PERIOD) + PERIOD) % PERIOD) / PERIOD;
  return k < share ? k / share - 0.5 : 0.5 - (k - share) / (1 - share);
}

export default defineLesson({
  symbols: {
    D: { name: 'share of time on', color: 'player', unit: '%', times: 100 },
    V_in: { name: 'battery', unit: 'V' },
    V_out: { name: 'volts out', color: 'electric', unit: 'V' },
  },

  steps: [
    {
      say: 'The battery has 48 V, this robot wants 12. A resistor can do that, but it turns {energy:three quarters} of the power into heat.',
      alt: 'Packets of power leave a battery four at a time. At a glowing resistor three of them go up as heat, and only one arrives at the robot.',
      seconds: 6,
      still: 3.9,
      draw(p, t) {
        const y = -1.2, path: P[] = [[-4.3, y], [2.6, y]], hot = ease(t, 1.2, 2.4);
        p.floor(-4);
        wire(p, path, { width: 0.18 });
        battery(p, -4.6, -1.9, { size: 3.6 });
        p.text('48 V', -4.6, -2.2, { size: 0.75, color: 'white' });
        warmth(p, -0.9, -0.1, t, hot, 2.4);
        resistor(p, -0.9, y, { size: 3 });
        p.fade(0.65 * hot, () => p.box(-0.9, y, 2.7, 1.02, { fill: 'energy', round: 0.42, thick: 0 }));
        robot(p, 4, -4, { size: 4.8, mood: t > 4 ? 'happy' : 'calm', look: -0.8 });
        // Four packets of 36 W: 3 A times 48 V leaves the battery, 3 A times 12 V arrives.
        for (let i = 0; i < 4; i++) {
          const start = 0.3 + 0.35 * i, go = clamp((t - start) / 1.3), burns = i > 0, at: P = [mix(-3.6, -0.9, go), y];
          if (t < start || t > 5.7) continue;
          if (go < 1) p.box(at[0], at[1], 0.62, 0.62, { fill: 'energy', round: 0.12 });
          else if (burns) {
            const rise = ease(t, start + 1.3, start + 2.3);
            p.box(mix(-0.9, -2.2 + i * 0.95 - 0.6, rise), mix(y, 2.6, rise), 0.8, 0.8, { fill: 'energy', round: 0.14 });
          } else {
            const on = clamp((t - start - 1.3) / 1.5);
            p.box(...along([[-0.9, y], [2.7, y], [3.6, -2]], on), 0.62, 0.62, { fill: 'energy', round: 0.12 });
          }
        }
        if (t > 3.6) p.label('108 W: only heat', -0.9, 3.2, 'energy');
        if (t > 3.6) p.label('36 W for the robot', 3.7, 1.2, 'energy');
      },
    },
    {
      say: 'A {D:switch} is fully on or fully off, so it stays cool. But volts that jump shake the robot. A {electric:coil} smooths them.',
      alt: 'A yellow switch opens and closes. A graph shows volts that jump between 48 and 0, and the robot shakes. Then a coil slides into the wire: the volts at the robot settle at a calm level.',
      seconds: 9,
      still: 7.6,
      draw(p, t) {
        const share = 0.25, on = closed(t, share), smooth = ease(t, 4.1, 5.2), y = 2.9, shake = on && smooth < 0.5 ? 0.12 * Math.sin(t * 60) : 0;
        p.floor(-4.4);
        wire(p, [[-4.4, y], [-3.2, y]], { width: 0.16 });
        wire(p, [[-1.6, y], [4.05, y], [4.05, 0.8]], { width: 0.16, ...((on || smooth > 0.5) && { flow: t * 0.35, beads: 6 }) });
        battery(p, -5, 2.5, { size: 2.2 });
        knife(p, -3.2, y, 1.6, on ? 0 : 1);
        p.fade(smooth, () => coil(p, 1.2, y + 2 * (1 - smooth), { w: 2.4, h: 1.2, turns: 8, on: 0.75 + 0.25 * wave(t, share) }));
        robot(p, 4.05 + shake, -4.4, { size: 5, mood: smooth > 0.9 ? 'happy' : t > 0.8 ? 'dizzy' : 'worried', look: -0.6 });
        const graph = axes(p, { x: -2, y: -1.7, w: 7.4, h: 5, from: [0, -3], to: [9, 54], names: ['time', 'volts'], marksY: [0, 12, 48] });
        const chopped: P[] = [];
        for (let s = 0; s <= t; s += 0.02) chopped.push([s, closed(s, share) ? BATTERY : 0]);
        graph.line(chopped, 'player', { width: 0.1, alpha: 1 - 0.55 * smooth });
        const calm: P[] = [];
        for (let s = 4.4; s <= t; s += 0.05) calm.push([s, 12 + 1.6 * wave(s, share)]);
        graph.line(calm, 'electric', { width: 0.16 });
        p.label(smooth < 0.5 ? '48, 0, 48, 0 ...' : 'calm 12 V', 4.05, 1.3, smooth < 0.5 ? 'player' : 'electric');
      },
    },
    {
      say: 'Switch on: the battery drives the {electric:current} through the coil. Switch off: the coil keeps it going, round the small loop.',
      alt: 'A circuit in two moments. With the switch closed, beads run from the battery through the coil to the robot and back. With the switch open, they still run through coil and robot, but return through a one-way path.',
      seconds: 8,
      still: 6,
      draw(p, t) {
        const on = t < 4, left = -4.4, node = -1.5, right = 4.3, up = 2.3, low = -3.1, run = t * 0.16;
        p.mat();
        const big: P[] = [[left, up], [right, up], [right, low], [left, low], [left, up]], small: P[] = [[node, low], [node, up], [right, up], [right, low], [node, low]];
        if (!on) wire(p, [[node, low], [left, low], [left, up], [-3.6, up]], { width: 0.16 });
        else wire(p, [[node, low], [node, up]], { width: 0.16 });
        wire(p, on ? big : small, { width: 0.2, flow: run * (on ? 0.8 : 1), beads: on ? 24 : 19 });
        knife(p, -3.6, up, 1.75, on ? 0 : 1);
        battery(p, left, -0.6, { size: 2.6 });
        coil(p, 1.2, up, { w: 2.6, h: 1.4, turns: 8, on: on ? clamp(0.35 + (0.65 * t) / 4) : clamp(1 - (0.65 * (t - 4)) / 4) });
        // The one-way valve for current: a diode.
        p.shape([[node - 0.5, -0.9], [node + 0.5, -0.9], [node, -0.05]], { fill: on ? 'stone' : 'electric' });
        p.bar([node - 0.5, 0.05], [node + 0.5, 0.05], 0.16, { fill: 'graphite' });
        robot(p, right - 0.35, -2.6, { size: 3.8, mood: 'calm' });
        p.label(on ? 'on: battery pushes' : 'off: battery cut off', -2.7, up + 0.9, 'player');
        p.label(on ? 'coil fills' : 'coil pushes on', 1.4, up - 0.8, 'electric', 'down');
        if (!on) p.label('one way only', node, -1.1, 'electric', 'down');
      },
    },
    {
      say: 'Pour the tall {D:on} blocks out until they are flat. That level is what comes {V_out:out}. Move the share and pour again!',
      alt: 'Yellow blocks, 48 volts high, stand on a time line. They melt sideways until they touch, and make one flat level. Wider blocks give a higher level.',
      seconds: 7,
      still: 4.6,
      drag: { D: { label: 'Share of time on', min: 0.05, max: 1, value: 0.15, step: 0.01, at: ({ D }) => [-4.3 + 3.2 * D, -3.9] } },
      numbers: ({ D }) => ({ V_in: BATTERY, V_out: D * BATTERY }),
      formula: 'V_out = D * V_in',
      twice: 'Twice the {D:share}: twice the {V_out:volts}. Always on: the full 48 V.',
      draw(p, t, { D, V_out }) {
        const pour = ease(t, 1.2, 3.4) - ease(t, 6.3, 6.9), x0 = -4.3, wide = 3.2, base = -3.2, volt = 6.6 / 50, k = mix(D, 1, pour), high = (V_out / k) * volt;
        p.mat();
        p.box(0.35, 0.2, 10.7, 7.9, { fill: 'white', round: 0.25 });
        for (const v of [0, 48]) p.text(`${v}`, x0 - 0.18, base + v * volt, { size: 0.38, color: '#566080', align: 'right' });
        p.line([[x0, base + 48 * volt], [x0 + 3 * wide, base + 48 * volt]], '#aab4c8', { width: 0.05, dash: true });
        for (let i = 0; i < 3; i++) {
          p.box(x0 + (i + D / 2) * wide, base + 24 * volt, D * wide, 48 * volt, { fill: '#fff1c4', thick: 0, round: 0.02 });
          p.box(x0 + (i + k / 2) * wide, base + high / 2, k * wide - 0.03, high, { fill: pour > 0.98 ? 'electric' : 'player', thick: 0, round: 0.02 });
        }
        p.line([[x0, base], [x0 + 3 * wide, base]], '#8d97ad', { width: 0.07 });
        p.text('time', x0 + 3 * wide, base - 0.35, { size: 0.38, color: '#566080', align: 'right' });
        if (pour > 0.98) p.label(`${num(V_out)} V`, x0 + 1.5 * wide, base + V_out * volt, 'electric', V_out > 34 ? 'down' : 'up');
      },
    },
    {
      say: 'One battery feeds them all, each with its own rhythm, 100,000 times a second. In the game, set the {D:share} before you see the lift move.',
      alt: 'A 48 volt battery feeds two converters. One is on half of the time and drives a gripper with 24 volts. The other is on for short moments and feeds a sensor with 5 volts.',
      seconds: 6,
      still: 3.4,
      draw(p, t) {
        p.mat();
        battery(p, -4.7, 0, { size: 3.4 });
        p.text('48 V', -4.7, -0.3, { size: 0.7, color: 'white' });
        for (const [y, share, name, volts] of [[2.4, 0.5, 'gripper', 24], [-2.4, 5 / 48, 'sensor', 5]] as const) {
          wire(p, [[-3.65, 0], [-3, 0], [-3, y], [-2, y]], { width: 0.14 });
          wire(p, [[1.8, y], [3.6, y]], { width: 0.14, flow: t * 0.5, beads: 3 });
          p.box(-0.1, y, 4, 2.6, { fill: 'graphite', round: 0.25 });
          const line: P[] = [], shift = t * 0.9;
          for (let x = -1.7; x <= 1.5; x += 0.02) line.push([x, y + ((((x - shift) % 1.05) + 1.05) % 1.05 < share * 1.05 ? 0.75 : -0.75)]);
          p.line(line, 'player', { width: 0.1 });
          p.line([[-1.7, y - 0.75 + 1.5 * share], [1.5, y - 0.75 + 1.5 * share]], 'electric', { width: 0.12 });
          if (volts === 24) {
            const grip = 0.5 + 0.5 * Math.sin(t * 2.1);
            p.box(3.9, y, 0.7, 1.5, { fill: 'steel', round: 0.12 });
            for (const s of [-1, 1]) p.box(4.75, y + s * (0.35 + 0.3 * grip), 1.2, 0.28, { fill: 'steel', round: 0.1 });
          } else {
            chip(p, 4.4, y, 'IMU', { w: 1.6, h: 1.2, legs: 4 });
          }
          p.label(`${name}: ${volts} V`, 4.1, y - 1.1, 'electric', 'down');
        }
      },
    },
  ],

  live: {
    formula: 'D * V_in = V_out', // of the last run, or an example before the first one: the next one is the game
    say: ({ left, running, battery, want }) => (!left ? 'The lift hit all three zones.' : running ? `The lift wants {goal:${num(want)} V}.` : `Next: ${num(battery)} V battery, the lift wants {goal:${num(want)} V}.`),
  },
  won: ({ D, V_in, V_out, heat }) => `In your last run the switch was on {D:${num(D * 100)} %} of the time, so ${num(V_in)} V became {V_out:${num(V_out)} V}. The coil kept the current going in the pauses, and only about ${num(heat)} W became heat.`,
});
