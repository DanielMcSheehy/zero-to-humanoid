import { axes, clamp, cross, defineLesson, during, ease, mix, num, resistor, robot, rover, sweat, tick, track, wire } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

const U = 3.3, LOW = 0.4 * U; // volts: the rail, and the line below which the chip reads "pressed", as in the game
const SWITCH = 100; // the closed switch holds far better than any resistor here
/** What a pin reads that nothing holds: the air, a motor nearby. */
const drift = (t: number) => clamp(1.75 + 1.15 * Math.sin(2.9 * t + 0.4) + 0.75 * Math.sin(5.3 * t + 1), 0.05, 3.25);
const ohms = (R: number) => (R >= 1e6 ? '1 MΩ' : R >= 1000 ? `${num(R / 1000)} kΩ` : `${num(R)} Ω`);

interface Circuit { x: number; high: number; low: number; pressed: number; volts: number; flow?: number; side?: number; paint?: Paint }
/** Rail on top, ground below, the pin in the middle, a switch down to ground. The holder is drawn by the step. */
function circuit(p: Pen, { x, high, low, pressed, volts, flow, side = 1, paint = 'graphite' }: Circuit): P {
  const mid = (high + low) / 2, pin: P = [x, mid], blade: P = [x + side * 0.95 * (1 - pressed), low + 1.55 - 0.12 * (1 - pressed)];
  p.line([pin, [x, low + 1.55]], 'graphite', { width: 0.13 });
  if (flow !== undefined) wire(p, [[x, high], [x, low]], { flow, beads: 9, color: paint, width: paint === 'graphite' ? 0.12 : 0.24 });
  p.bar([x, low + 0.35], blade, 0.2, { fill: 'brass' });
  for (const y of [low + 0.35, low + 1.65]) p.disc(x, y, 0.2, { fill: 'steel' });
  p.disc(x, mid, 0.27, { fill: volts < LOW ? 'danger' : 'electric' });
  return pin;
}
const rails = (p: Pen, x: number, w: number, high: number, low: number) => {
  p.box(x, high + 0.2, w, 0.4, { fill: 'brass', round: 0.08 });
  p.box(x, low - 0.2, w, 0.4, { fill: 'graphite', round: 0.08 });
};
/** The voltage tube of the game: a ball that floats as high as the voltage. */
function meter(p: Pen, x: number, low: number, high: number, volts: number): void {
  p.box(x, (low + high) / 2, 0.75, high - low + 0.6, { fill: 'white', round: 0.35 });
  p.line([[x - 0.36, mix(low, high, LOW / U)], [x + 0.36, mix(low, high, LOW / U)]], 'danger', { width: 0.06 });
  p.disc(x, mix(low, high, volts / U), 0.3, { fill: volts < LOW ? 'danger' : 'electric' });
}

export default defineLesson({
  symbols: {
    I: { name: 'current', color: 'electric', unit: 'mA', digits: 2, times: 1000 },
    U: { name: 'voltage across', sign: 'V', unit: 'V', digits: 1 },
    R: { name: 'resistor', color: 'signal', unit: 'kΩ', times: 0.001 },
  },

  steps: [
    {
      say: 'This rover stops although nothing touched its bumper. While the switch is open, the {electric:pin} of the chip hangs in the air and reads anything.',
      alt: 'A rover drives over an empty table. A graph of its bumper pin wanders up and down. When it falls below a red line, the rover stops as if it had hit something.',
      seconds: 8,
      still: 5.4,
      draw(p, t) {
        // It drives until its pin falls under the line for the first time.
        const pin = (s: number) => mix(2.35 + 0.55 * Math.sin(2.9 * s + 0.4) + 0.35 * Math.sin(5.3 * s + 1), 0.75 + 0.3 * Math.sin(4.1 * s) + 1.1 * ease(s, 6.2, 7.6), ease(s, 4.3, 4.9));
        const hit = t > 4.75, x = track(t, [[0, -3.6], [4.75, 1.4], [5.1, 1.2], [6.8, 0.2]]), y = -4;
        p.floor(y);
        rover(p, x, y, { size: 3.2, mood: hit ? 'dizzy' : 'calm' });
        p.box(x + 1.85, y + 1, 0.22, 1.2, { fill: 'rose', round: 0.1 });
        p.line([[x + 1.5, y + 1], [x + 1.75, y + 1]], 'steel', { width: 0.16 });
        const graph = axes(p, { x: 0, y: 2.6, w: 11.4, h: 4.3, from: [0, 0], to: [8, U], names: ['', 'pin, volts'], marksY: [0, U] });
        graph.line([[0, LOW], [8, LOW]], 'danger', { width: 0.07, dash: true });
        graph.curve(pin, 'electric', { until: Math.max(0.03, t), width: 0.13 });
        p.disc(...graph.at(t, pin(t)), 0.18, { fill: pin(t) < LOW ? 'danger' : 'electric' });
        if (hit) p.label('Bump?!', x + 0.1, y + 3.1, 'danger', 'up');
        if (t < 4) p.label('below: "pressed"', ...graph.at(6.6, LOW), 'danger', 'down');
      },
    },
    {
      say: 'A resistor to 3.3 V holds the {electric:pin} high, but only softly. Press the switch, and ground pulls much harder and wins.',
      alt: 'A pin between a 3.3 volt rail and ground. Its voltage jumps about until a resistor to the rail holds it up. A finger closes the switch, the pin falls to zero, and when the finger leaves it rises again.',
      seconds: 9,
      still: 6.2,
      draw(p, t) {
        const held = ease(t, 1.9, 2.4), pressed = ease(t, 4.6, 4.8) * (1 - ease(t, 7.2, 7.4)), high = 3.7, low = -3.7, x = -0.4;
        const volts = pressed > 0.5 ? U / (1 + SWITCH) : mix(drift(1.4 * t), U, held);
        p.mat();
        rails(p, -0.4, 7.6, high, low);
        if (held === 1) p.line([[x, high], [x, 0]], 'graphite', { width: 0.13 });
        const pin = circuit(p, { x, high, low, pressed, volts, side: -1, flow: pressed > 0.5 ? t * 0.35 : undefined });
        resistor(p, mix(-5, x, ease(t, 1, 2)), 1.9, { size: 1.9, turn: Math.PI / 2 });
        p.line([[x + 0.3, 0], [3.2, 0]], 'graphite', { width: 0.13 });
        meter(p, 3.6, -3, 3, volts);
        // The finger that presses.
        const tip = x - mix(1.75, 0.5, pressed);
        p.bar([tip - 2.4, low + 1.1], [tip, low + 1.1], 0.55, { fill: 'sky' });
        p.disc(tip, low + 1.1, 0.36, { fill: 'graphite' });
        p.label('3.3 V', -3.3, high - 0.1, 'electric', 'down');
        p.label('ground', 1.8, low + 0.1, 'signal', 'up');
        p.label(held < 0.5 ? 'pin: held by nothing' : pressed > 0.5 ? 'pin: pressed' : 'pin: held up', pin[0] - 0.3, pin[1], held < 0.5 ? 'danger' : 'electric', 'left');
        p.label(`${num(volts, 1)} V`, 4, mix(-3, 3, volts / U), volts < LOW ? 'danger' : 'electric', 'right');
      },
    },
    {
      say: 'Choose the {R:resistor}. If it is too small, a pressed switch burns power. If it is too big, the pin starts to drift again.',
      alt: 'On the left a closed switch with beads of current: a small resistor glows hot. On the right the open pin: with a huge resistor its voltage wobbles below the safe band.',
      seconds: 6,
      still: 2.2,
      drag: { z: { label: 'Zeros of the resistor', min: 1, max: 6, value: 1, step: 1, at: ({ z }) => [mix(-3.6, 3.6, (z - 1) / 5), -4] } },
      numbers: ({ z }) => ({ ohm: 10 ** z, amps: U / 10 ** z }),
      draw(p, t, { z, ohm, amps }) {
        const high = 3.6, low = -2, x = -3.6, watts = U * amps, hot = clamp(watts / 0.5), stray = 1e-6; // amperes that noise and leaks steal from the pin
        p.mat();
        rails(p, x, 3.6, high, low);
        p.line([[x, high], [x, 1]], 'graphite', { width: 0.13 });
        circuit(p, { x, high, low, pressed: 1, volts: 0, flow: t * (z === 1 ? 1 : z === 2 ? 0.6 : 0.6 * 0.4 ** (z - 2)) });
        if (hot > 0.1) p.spot(x, 2.15, 1.1, (t * 1.5) % 1, 'danger');
        resistor(p, x, 2.15, { size: 1.5, turn: Math.PI / 2 });
        if (hot > 0.1) p.fade(hot * 0.6, () => p.box(x, 2.15, 0.5, 1.35, { fill: 'danger', thick: 0, round: 0.2 }));
        p.label(`${amps >= 0.001 ? num(amps * 1000) : num(amps * 1000, amps < 1e-5 ? 3 : 2)} mA`, x + 0.4, 2.15, hot > 0.5 ? 'danger' : 'electric', 'right');
        p.label('pressed', x + 0.3, low + 1, 'signal', 'right');
        const graph = axes(p, { x: 2.3, y: 1, w: 6.6, h: 6, from: [0, 0], to: [6, 3.6], names: ['', 'open pin, volts'], marksY: [0, 1, 2, 3] });
        graph.band(0.7 * U, U, 'goal', 0.2);
        const open = (s: number) => U - stray * ohm * (1.1 + 0.6 * Math.sin(7 * s) + 0.35 * Math.sin(16.3 * s + 1));
        graph.curve(open, 'electric', { width: 0.12, points: 160 });
        p.disc(...graph.at(t, open(t)), 0.18, { fill: 'electric' });
        const bad = z === 6;
        p.label(bad ? 'pressed or not?' : 'surely high', ...graph.at(3, bad ? 1.1 : 2.2), bad ? 'danger' : 'goal', 'down');
        p.line([[-3.6, -4], [3.6, -4]], '#c4dcd3', { width: 0.2 });
        p.label(ohms(ohm), mix(-3.6, 3.6, (z - 1) / 5), -3.7, 'signal', 'up');
      },
    },
    {
      say: 'The {R:resistor} decides how much {I:current} passes while the switch is closed. A bare wire lets far too much through: a short circuit.',
      alt: 'Two circuits with closed switches. In the left one a resistor lets a few beads of current pass. In the right one a bare wire sparks and the supply gives up.',
      seconds: 8,
      still: 6.8,
      formula: 'I = U / R',
      twice: 'Twice the {R:resistor}: half the {I:current}.',
      numbers: (_, t) => {
        const R = t < 4 ? 10_000 : 5000;
        return { U, R, I: U / R };
      },
      draw(p, t, { R, I }) {
        const high = 3.2, low = -3.4, a = -3, b = 3.1, closed = ease(t, 0.9, 1.1), boom = t > 1.1;
        p.mat();
        for (const x of [a, b]) rails(p, x, 4.6, high, low);
        const way = t < 4 ? 0.16 * t : 0.64 + 0.32 * (t - 4);
        p.line([[a, high], [a, 0]], 'graphite', { width: 0.13 });
        circuit(p, { x: a, high, low, pressed: closed, volts: closed > 0.5 ? 0 : U, flow: boom ? way : undefined });
        resistor(p, a, 1.6, { size: 1.6, turn: Math.PI / 2 });
        p.label(`${R / 1000} kΩ`, a - 0.35, 1.6, 'signal', 'left');
        if (boom) p.label(`${num(I * 1000, 2)} mA`, a + 0.35, 1.6, 'electric', 'right');
        p.line([[b, high], [b, 0]], 'brass', { width: 0.24 });
        circuit(p, { x: b, high, low, pressed: closed, volts: closed > 0.5 ? 0 : U, flow: boom ? t * 1.7 : undefined, paint: 'brass' });
        if (boom) {
          const flash = (t * 3) % 1;
          p.fade(0.75 - 0.4 * flash, () => { for (let i = 0; i < 8; i++) { const angle = (i * Math.PI) / 4 + 0.3; p.line([[b + 0.5 * Math.cos(angle), low + 1.6 + 0.5 * Math.sin(angle)], [b + (0.9 + 0.5 * flash) * Math.cos(angle), low + 1.6 + (0.9 + 0.5 * flash) * Math.sin(angle)]], 'danger', { width: 0.12 }); } });
          cross(p, b + 1.3, 1.7, t - 1.3, 0.55);
          p.label('short circuit', b, high + 0.5, 'danger', 'up');
        }
        tick(p, a + 1.3, 0.1, t - 1.6, 0.5);
      },
    },
    {
      say: 'Stop buttons and limit switches all need such a resistor. In the game, look where the switch pulls. Who holds the pin when it is open?',
      alt: 'A robot next to a big red stop button. It presses the button, the pin voltage drops cleanly to zero, and rises again.',
      seconds: 7,
      still: 3,
      draw(p, t) {
        const down = ease(t, 1.6, 1.9) * (1 - ease(t, 4.2, 4.5)), top = -1.75 - 0.35 * down, hand: P = [-0.35, top + 0.75 + 1.1 * (1 - during(t, 0.9, 5.2, 0.6))];
        p.floor(-4.2);
        robot(p, -3, -4.2, { size: 4.7, mood: down > 0.5 ? 'worried' : 'calm', look: 0.8, right: hand });
        p.box(-0.35, -3.2, 2.3, 2, { fill: '#f0c945', round: 0.2 });
        p.box(-0.35, top - 0.15, 0.8, 0.8, { fill: 'steel', round: 0.05 });
        p.box(-0.35, top + 0.18, 1.7, 0.56, { fill: 'danger', round: 0.25 });
        const graph = axes(p, { x: 1.6, y: 2.75, w: 8.2, h: 4, from: [0, 0], to: [7, U], names: ['', 'pin, volts'], marksY: [0, U] });
        const pin = (s: number) => U * (1 - ease(s, 1.75, 1.85) + ease(s, 4.3, 4.45));
        graph.curve(pin, 'electric', { until: Math.max(0.03, t), width: 0.14, points: 160 });
        p.disc(...graph.at(t, pin(t)), 0.18, { fill: 'electric' });
        if (down > 0.5) sweat(p, -3, 0.1, t);
        p.label(down > 0.5 ? 'motors off' : 'motors on', 3.4, -2.2, down > 0.5 ? 'danger' : 'goal', 'up');
        p.box(3.4, -3.3, 2.6, 1.7, { fill: 'rubber', round: 0.12 });
        p.text(down > 0.5 ? '0' : '1', 3.4, -3.3, { size: 0.9, color: 'white' });
        wire(p, [[0.8, -3.6], [2.05, -3.6]], {});
      },
    },
  ],

  live: { formula: 'I = U / R', say: ({ left, right }) => `Left pin: ${held(left)}. Right pin: ${held(right)}.` },
  won: ({ peak }) => `Open, each resistor held its pin at the rail that its switch does not touch. Pressed, only {I:${num(peak * 1000, 2)} mA} came through, so the switch won.`,
});

/** 0 nothing, 1 up, 2 down, 3 both. */
function held(by: number): string {
  return ['held by nothing', 'held up', 'held at 0 V', 'pulled both ways'][by];
}
