import { chip, clamp, cross, DEG, defineLesson, during, ease, mix, num, robot, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { warmth } from './learn-l4-power.ts';

// The chip of the game: 5 V out, at least 0.3 V more in, 110 °C for every watt, off at 150 °C.
const OUT = 5, LEAST = 5.3, ROOM = 25, PER_WATT = 110, LIMIT = 150;
const ripple = (t: number) => 0.88 * Math.sin(t) + 0.12 * Math.sin(2.3 * t);

/** A thermometer from 0 to 200 °C. */
function thermometer(p: Pen, x: number, y: number, tall: number, degrees: number): void {
  const k = clamp(degrees / 200), hot = degrees > LIMIT;
  p.box(x, y + tall / 2, 0.7, tall + 0.4, { fill: 'white', round: 0.35 });
  p.disc(x, y, 0.55, { fill: hot ? 'danger' : 'energy' });
  p.box(x, y + (tall * k) / 2, 0.3, tall * k, { fill: hot ? 'danger' : 'energy', round: 0.1, thick: 0 });
  p.line([[x - 0.45, y + (tall * LIMIT) / 200], [x + 0.45, y + (tall * LIMIT) / 200]], 'danger', { width: 0.1 });
}

export default defineLesson({
  symbols: {
    P: { name: 'heat', color: 'energy', unit: 'W', digits: 2 },
    V_in: { name: 'volts in', color: 'electric', unit: 'V', digits: 1 },
    V_out: { name: 'volts out', color: 'electric', unit: 'V', digits: 1 },
    I: { name: 'current', color: 'signal', unit: 'A', digits: 2 },
  },

  steps: [
    {
      say: 'With bumpy volts, a robot\'s camera sees stripes. A small chip called an {electric:LDO} takes the bumps off, and the picture is clean.',
      alt: 'A bumpy line of volts runs into a camera and its picture is full of stripes. Then a small chip slides into the wire. The line behind it is flat, and the picture shows a clean smiling face.',
      seconds: 8,
      still: 6.8,
      draw(p, t) {
        const on = ease(t, 3.2, 4), y = -2, gate = -1.2, clean = ease(t, 4.2, 4.8);
        p.floor(-4.3);
        const line: P[] = [];
        for (let x = -5.9; x <= 2.9; x += 0.05) {
          const calm = x > gate ? on * clamp((t - 3.8) * 6 - (x - gate)) : 0;
          line.push([x, y + 0.9 + (1 - calm) * 0.75 * ripple(x * 4 - t * 7) - calm * 0.75]);
        }
        p.line(line, 'electric', { width: 0.2 });
        // What the chip shaves off flies away as sparks of heat.
        if (on > 0.9) for (let i = 0; i < 5; i++) {
          const k = (t * 0.9 + i / 5) % 1;
          p.fade(1 - k, () => p.disc(gate - 0.5 + 0.35 * Math.sin(i * 2.1), y + 2 + k * 1.4, 0.16, { fill: 'energy', thick: 0 }));
        }
        p.fade(on, () => chip(p, gate, y + 0.6 + 3 * (1 - on), 'LDO', { w: 2, h: 2, legs: 3 }));
        // The camera and what it sees.
        p.box(4.2, y + 0.5, 2.6, 2, { fill: 'shell', round: 0.3 });
        p.disc(4.2, y + 0.5, 0.75, { fill: 'graphite' });
        p.disc(4.2, y + 0.5, 0.42, { fill: '#5fb4e8', thick: 0 });
        p.box(1.6, 2.8, 6.4, 3.6, { fill: 'graphite', round: 0.25 });
        p.box(1.6, 2.8, 6, 3.2, { fill: '#cfe9f7', round: 0.1, thick: 0 });
        robot(p, 1.6, 1.3, { size: 2.9, mood: 'happy' });
        p.fade(1 - clean, () => {
          for (let i = 0; i < 9; i++) p.box(1.6, 1.4 + ((i * 0.36 + t * 0.9) % 2.9), 5.9, 0.14, { fill: i % 2 ? '#1b2036' : '#ffffff', thick: 0, round: 0.02 });
        });
        if (clean < 0.5) cross(p, -2.8, 2.8, t - 0.8, 0.6);
        else tick(p, -2.8, 2.8, t - 4.6, 0.6);
      },
    },
    {
      say: 'Inside, a valve moves all the time and drops exactly what is {energy:too much}. It needs 0.3 V itself, so a dip below {danger:5.3 V} gets through.',
      alt: 'A tank with a bobbing level on the left, a valve, and a tank with a flat level of 5 volts on the right. When the left level dips below a red line, the valve is wide open and the right level sinks too.',
      seconds: 9,
      still: 6.7,
      draw(p, t) {
        // A calm start, then one deep dip.
        const vin = 6.6 + 0.6 * Math.sin(t * 2.4) * (1 - during(t, 4.9, 8.2, 0.6)) - 2.1 * during(t, 5.4, 8, 0.9), vout = Math.min(OUT, vin - 0.3), base = -3.6, volt = 0.95, low = vin < LEAST;
        const level = (v: number) => base + v * volt, open = clamp(1.25 - (vin - vout) / 2.2, 0.12, 1);
        p.mat();
        for (const [x, v] of [[-3.5, vin], [3.5, vout]] as const) {
          p.box(x, 0.2, 3.7, 7.8, { fill: '#e4eef6', round: 0.2 });
          p.box(x, (base + level(v)) / 2, 3.4, level(v) - base, { fill: 'electric', round: 0.05, thick: 0 });
        }
        if (vin > vout) p.box(-3.5, (level(vin) + level(vout)) / 2, 3.4, (vin - vout) * volt, { fill: 'energy', round: 0.03, thick: 0 });
        p.line([[-5.4, level(LEAST)], [-1.6, level(LEAST)]], 'danger', { width: 0.12 });
        p.line([[1.6, level(OUT)], [5.4, level(OUT)]], 'goal', { width: 0.1, dash: true });
        // The pipe and the valve.
        p.box(0, -2.5, 3.4, 1.1, { fill: 'electric', round: 0.05, thick: 0 });
        p.line([[-1.65, -1.95], [1.65, -1.95]], 'graphite', { width: 0.16 });
        p.line([[-1.65, -3.05], [1.65, -3.05]], 'graphite', { width: 0.16 });
        p.at(0, -2.5, { turn: (90 - 82 * open) * DEG }, () => p.box(0, 0, 1.2, 0.22, { fill: 'graphite', round: 0.1 }));
        p.disc(0, -2.5, 0.2, { fill: 'steel' });
        p.label(low ? 'wide open' : 'valve', 0, -1.9, low ? 'danger' : 'signal', 'up');
        p.label(`in ${num(vin, 1)} V`, -3.5, 4.1, low ? 'danger' : 'electric', 'down');
        p.label(`out ${num(vout, 1)} V`, 3.5, 4.1, low ? 'danger' : 'electric', 'down');
        if (!low) p.label('too much', -1.7, (level(vin) + level(vout)) / 2, 'energy', 'right');
      },
    },
    {
      say: 'Move the {V_in:input}. If it is too low, the dips reach the camera. If it is too high, the chip must burn off more and more {energy:volts}.',
      alt: 'A bumpy band of volts before the chip, pink above 5 volts, and what comes out behind it. A low input lets dips through, a high input heats the chip above 150 degrees.',
      seconds: 6,
      still: 3,
      drag: { V: { label: 'Input voltage', min: 5, max: 10, value: 9.5, step: 0.1, unit: 'V', digits: 1, at: ({ V }) => [-5.3, -3.9 + V * 0.76] } },
      numbers: ({ V }) => ({ V, watts: (Math.max(V, LEAST) - OUT) * 0.4 }),
      draw(p, t, { V, watts }) {
        const base = -3.9, volt = 0.76, gate = 0.5, degrees = ROOM + PER_WATT * watts, hot = degrees > LIMIT, dips = V - 0.6 < LEAST, y = (v: number) => base + v * volt;
        p.mat();
        const flow: P[] = [[-4.9, base]], waste: P[] = [[-4.9, y(OUT)]], back: P[] = [];
        for (let x = -4.9; x <= 3.4; x += 0.07) {
          const vin = V + 0.6 * ripple(x * 3.6 - t * 5), kept = Math.min(OUT, x < gate ? vin : vin - 0.3);
          flow.push([x, y(kept)]);
          if (x < gate) {
            waste.push([x, y(Math.max(OUT, vin))]);
            back.unshift([x, y(Math.min(OUT, vin))]);
          }
        }
        p.area([...flow, [3.4, base]], 'electric', 0.95);
        p.area([...waste, [gate, y(OUT)]], 'energy', 0.95);
        p.line([[-4.9, y(LEAST)], [gate, y(LEAST)]], 'danger', { width: 0.1 });
        p.box(gate, base + 2.1, 1.1, 4.6, { fill: hot ? 'danger' : 'graphite', round: 0.15 });
        p.text('LDO', gate, base + 1.6, { size: 0.42, color: 'white' });
        warmth(p, gate, base + 4.7, t, clamp((degrees - 50) / 150), 1.2);
        thermometer(p, 4.8, base + 0.6, 6, degrees);
        p.label(`${num(degrees)} °C`, 4.8, base + 6.9, hot ? 'danger' : 'energy');
        p.label(hot ? 'too hot: it switches off' : dips ? 'dips go through' : 'smooth and cool enough', 0.9, 4.4, hot || dips ? 'danger' : 'goal', 'down');
      },
    },
    {
      say: 'Think of the power as a block: the {V_in:volts} make it high, the {I:current} makes it wide. The {P:pink part} above 5 V is the heat.',
      alt: 'A block seen from the front, 6 volts high. Its lower part goes to the robot, the pink part on top is heat. As the current grows from 0.1 to 0.8 ampere the block gets eight times as wide, and the pink part too.',
      seconds: 9,
      still: 5,
      formula: 'P = (V_in - V_out) * I',
      twice: 'Twice the {I:current}: twice the {P:heat}, although no volt has changed.',
      numbers: (_, t) => {
        const I = track(t, [[0.8, 0.1], [2, 0.2], [2.8, 0.2], [4.2, 0.8], [8, 0.8], [8.8, 0.1]]), V_in = 6;
        return { V_in, V_out: OUT, I, P: (V_in - OUT) * I };
      },
      draw(p, t, { V_in, I, P }) {
        const base = -3.2, volt = 0.95, w = I * 7.4, x = -2.1, y = (v: number) => base + v * volt, degrees = ROOM + PER_WATT * P;
        p.floor(base);
        p.box(x, y(OUT / 2), w, OUT * volt, { fill: 'electric', round: 0.04 });
        p.box(x, y((V_in + OUT) / 2), w, (V_in - OUT) * volt, { fill: 'energy', round: 0.04 });
        warmth(p, x, y(V_in) + 0.15, t, clamp(P / 0.9), Math.max(0.8, w * 0.8));
        p.measure([x - w / 2, base - 0.55], [x + w / 2, base - 0.55], `${num(I, 2)} A`, 'signal', { side: 'down' });
        p.label(`heat ${num(P, 2)} W`, x + w / 2, y(5.5), 'energy', 'right');
        p.label(`${num(OUT * I, 1)} W for the robot`, x, y(2.5), 'electric', 'up');
        thermometer(p, 4.8, base + 0.9, 5.4, degrees);
        p.label(`${num(degrees)} °C`, 4.8, base + 6.7, 'energy');
      },
    },
    {
      say: 'A buck converter takes the big step, an LDO the small last one. In the game, look at the supply: how deep are its dips, how big its current?',
      alt: 'Stairs of voltage. A ball of charge jumps from 48 volts down to about 6 at the buck converter, which stays cool, and then takes a tiny step to 5 volts at the LDO, before a gyro sensor.',
      seconds: 6,
      still: 4,
      draw(p, t) {
        const floor = -4, step = (v: number) => floor + 0.5 + v * 0.13, a = step(48), b = step(6) + 0.35, c = step(5);
        p.floor(floor);
        p.shape([[-5.8, floor], [-5.8, a], [-4, a], [-1, b], [-1, floor]], { fill: 'sky' });
        p.shape([[-1, floor], [-1, b], [1.4, b], [2, c], [5.8, c], [5.8, floor]], { fill: 'mint' });
        p.text('48 V', -4.95, a - 0.6, { size: 0.7 });
        p.text('6 V', 0.1, b - 0.5, { size: 0.6 });
        p.text('5 V', 4.7, c - 0.6, { size: 0.6 });
        for (let i = 0; i < 4; i++) {
          const k = ((t / 6) * 2 + i / 4) % 1, x = mix(-5.5, 4.1, k), top = track(x, [[-4, a], [-1, b], [1.4, b], [2, c]]), slope = x < -4 ? a : x < -1 ? mix(a, b, (x + 4) / 3) : top, bump = x > -1 && x < 1.4 ? 0.14 * (1 + Math.sin(t * 9 + i)) : 0;
          p.disc(x, slope + 0.33 + bump, 0.27, { fill: 'electric' });
        }
        chip(p, -3.5, -1.7, 'BUCK', { w: 2.5, h: 1.3, legs: 5 });
        chip(p, 1.8, -3.35, 'LDO', { w: 1.5, h: 0.7, legs: 3 });
        warmth(p, 1.8, b + 0.7, t, 0.25, 0.8);
        chip(p, 4.7, c + 0.95, 'GYRO', { w: 2, h: 1.4, legs: 4 });
        p.label('big step, stays cool', -1.9, 1, 'signal', 'right');
        p.label('small step, a little heat', 1.5, b + 1.4, 'energy');
      },
    },
  ],

  live: {
    formula: '(V_in - V_out) * I = P',
    every: 0.4,
    say: ({ T }) => `The chip has {P:${num(T)} °C} and gives up at ${LIMIT}.`,
  },
  won: ({ wavy, wide, hottest }) => `You gave {V_in:${num(wavy, 1)} V} for the deep ripples, so no dip got through, and {V_in:${num(wide, 1)} V} for the big current, to waste little. The chip never passed {P:${num(hottest)} °C}.`,
});
