import { axes, crate, DEG, defineLesson, during, ease, head, mix, num, TAU } from '@lesson';
import type { Pen } from '@lesson';
import { clock, coilRing, pointer } from './learn-l3b-electric.ts';

const PEAK = 0.75, GRIP = 0.4; // the motor of the game: it pulls hardest, 0.75 N·m, at 0.4 turns a second of slip
const pull = (slip: number) => (slip > 1e-6 ? (2 * PEAK) / (slip / GRIP + GRIP / slip) : 0);

/** The motor of the game from above: six coils, and a cage of twelve copper bars that glow with their current. */
function cage(p: Pen, x: number, y: number, r: number, field: number, rotor: number, slip: number): void {
  p.disc(x, y, r, { fill: 'graphite', thick: 0.14 });
  p.disc(x, y, r * 0.66, { fill: 'shell', thick: 0 });
  coilRing(p, x, y, r * 0.82, 6, r * 0.3, (_, a) => Math.abs(Math.cos(field - a)));
  p.disc(x, y, r * 0.56, { fill: 'iron', thick: 0.06 });
  for (let i = 0; i < 12; i++) {
    const a = rotor + (i * TAU) / 12, at = clock(r * 0.47, a, x, y), glow = Math.min(1, slip / GRIP) * Math.abs(Math.cos(field - a));
    p.disc(...at, r * 0.075, { fill: '#c9783a', thick: 0.02 });
    p.fade(glow, () => p.disc(...at, r * 0.075, { fill: 'electric', thick: 0 }));
  }
}

/** Closed loops of current in the copper, drawn as rings. */
function swirls(p: Pen, x: number, y: number, r: number, t: number): void {
  for (const side of [-1, 1]) p.twist(x + side * r * 1.45, y, r, side * t * 5, side * 4.9, 'electric', { width: 0.16 });
}

export default defineLesson({
  symbols: {
    s: { name: 'slip', color: 'signal', unit: 'turns/s', digits: 2 },
    n_f: { name: 'field', color: 'electric', unit: 'turns/s', digits: 2 },
    n_r: { name: 'rotor', color: 'signal', unit: 'turns/s', digits: 2 },
  },
  steps: [
    {
      say: 'Factory motors must run for years, so nothing in them should rub. This magnet never touches the copper disc, yet the disc {n_r:comes along}.',
      alt: 'Seen from above, a bar magnet turns above a copper disc. The disc starts to turn as well, a little slower.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const a = 0.5 * TAU * t, catching = 0.36 * TAU * (t - 1.2 * (1 - Math.exp(-t / 1.2)));
        p.mat();
        p.disc(0, 0, 4.4, { fill: '#c9783a', thick: 0.16 });
        for (let i = 0; i < 8; i++) p.line([clock(3.2, catching + (i * TAU) / 8), clock(4.1, catching + (i * TAU) / 8)], 'white', { width: i ? 0.08 : 0.3, alpha: i ? 0.45 : 1 });
        p.disc(0, 0, 0.35, { fill: 'steel' });
        p.at(0.12, -0.3, { turn: -a }, () => p.fade(0.16, () => p.box(0, 0, 1.15, 5.7, { fill: 'ink', thick: 0, round: 0.2 })));
        p.at(0, 0, { turn: -a }, () => {
          p.box(0, 1.4, 1.1, 2.8, { fill: 'rose', round: 0.12 });
          p.box(0, -1.4, 1.1, 2.8, { fill: 'sky', round: 0.12 });
          p.disc(0, 0, 0.3, { fill: 'graphite', thick: 0 });
        });
        p.label('magnet', ...clock(2.2, a), 'signal', 'up');
        p.label('copper disc', 0, -4.3, 'signal', 'up');
      },
    },
    {
      say: 'A magnet that {n_f:runs past} makes currents swirl in the copper, and they are dragged along. At equal speed nothing swirls, so nothing pulls.',
      alt: 'Two lanes. Above, a magnet overtakes a copper plate: currents swirl and an orange arrow drags the plate. Below, magnet and plate move at the same speed: no currents, no arrow.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        p.mat();
        const lane = (y: number, magnetX: number, plateX: number, slip: boolean) => {
          const over = slip ? during(t, 0.2, 5.8, 0.5) : 0;
          p.box(plateX, y - 0.55, 7, 1.9, { fill: '#c9783a', round: 0.15 });
          for (let i = -3; i <= 3; i++) p.line([[plateX + i, y + 0.3], [plateX + i, y + 0.1]], 'white', { width: 0.06, alpha: 0.6 });
          if (over > 0.05) p.fade(over, () => swirls(p, magnetX, y - 0.6, 0.55, t));
          p.box(magnetX, y + 1.35, 1.15, 0.75, { fill: 'rose', round: 0.12 });
          p.box(magnetX, y + 2.1, 1.15, 0.75, { fill: 'sky', round: 0.12 });
          p.arrow(magnetX + 0.8, y + 1.7, slip ? 1.5 : 0.8, 0, 'electric', { width: 0.28 });
          if (over > 0.05) p.arrow(plateX + 3.6, y - 0.55, 1.3 * over, 0, 'force', { width: 0.36 });
        };
        lane(1.75, mix(-3.7, 3.1, t / 6), mix(-1.9, 0.7, t / 6), true);
        lane(-2.75, mix(-1.9, 0.7, t / 6), mix(-1.9, 0.7, t / 6), false);
        p.label('overtakes: pull', 0, 0.15, 'force', 'down');
        p.label('side by side: no pull', 0, -4.35, 'danger', 'down');
      },
    },
    {
      say: 'Now six coils make a {n_f:field} run round a copper cage. The cage has to lag behind, and this lag is the {s:slip}. Try how much is good.',
      alt: 'The motor from above over a graph of pull against slip. The pull climbs steeply, is largest at 0.4 turns a second, and sinks slowly after that.',
      seconds: 5,
      still: 1,
      drag: { s: { label: 'Slip', min: 0, max: 1.2, value: 1, step: 0.05, at: ({ s }) => [-4.85 + 7.55 * s, -4 + 2.51 * pull(s)] } },
      draw(p, t, { s }) {
        const n = 0.6, field = (n + s) * TAU * t, rotor = n * TAU * t, x = -2.2, y = 1.75, T = pull(s);
        p.mat();
        cage(p, x, y, 2.5, field, rotor, s);
        pointer(p, x, y, 1.75, field, 'electric', 0.3);
        pointer(p, x, y, 1.15, rotor, 'signal', 0.26);
        p.twist(x, y, 2.85, 130 * DEG, -(T / PEAK) * 120 * DEG, 'torque', { width: 0.34 });
        const graph = axes(p, { x: 0, y: -2.95, w: 11.4, h: 3.6, from: [0, 0], to: [1.35, 0.85], names: ['slip, turns/s', 'pull, N·m'], marksX: [0, 0.4, 0.8], marksY: [0.75] });
        graph.curve(pull, 'torque');
        p.label(`${num(T, 2)} N·m`, 3.3, 3.6, 'torque', 'up');
        p.label(s < 0.02 ? 'no slip: no pull' : s <= 0.45 ? 'more slip, more pull' : 'too much: it lets go', 3.3, 2.1, s < 0.02 || s > 0.45 ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: '{s:Slip} is how much slower the rotor turns than the field. Load the motor, and the slip grows until the pull is enough.',
      alt: 'Two bars show the speed of the field and of the rotor. A brake shoe presses on the rotor, its bar gets shorter, and the gap between the bars doubles.',
      seconds: 9,
      still: 7,
      formula: 's = n_f - n_r',
      twice: 'Twice the load: about twice the {s:slip}, as long as the motor does not lose its grip.',
      numbers(_, t) {
        const s = mix(0.08, 0.17, ease(t, 3, 4.6)), n_f = 0.9;
        return { n_f, s, n_r: n_f - s };
      },
      draw(p, t, { n_f, n_r, s }) {
        // Half speed, so that the eye can follow both arrows. The angle that the rotor lost to the brake is its slip, added up.
        const k = Math.min(1, Math.max(0, (t - 3) / 1.6)), grown = 1.6 * (k ** 3 - k ** 4 / 2) + Math.max(0, t - 4.6);
        const field = 0.5 * n_f * TAU * t, rotor = field - 0.5 * TAU * (0.08 * t + 0.09 * grown);
        const x = -2.35, y = 1.75, braked = ease(t, 2.6, 3.2);
        p.mat();
        cage(p, x, y, 2.9, field, rotor, s);
        pointer(p, x, y, 1.85, field, 'electric', 0.3);
        pointer(p, x, y, 1.2, rotor, 'signal', 0.26);
        // The shaft turns a drum on the right, where the brake rubs.
        p.disc(3.4, y, 1.35, { fill: 'steel' });
        p.line([clock(0.3, rotor, 3.4, y), clock(1.1, rotor, 3.4, y)], 'graphite', { width: 0.16 });
        p.box(3.4, y + 2.35 - 0.7 * braked, 1.5, 0.6, { fill: 'rubber', round: 0.1 });
        if (braked > 0.1) p.arrow(3.4, y + 3.1, 0, -0.75 * braked, 'force', { width: 0.34 });
        p.label(braked > 0.5 ? 'brake on' : 'free', 3.4, y - 1.4, braked > 0.5 ? 'force' : 'signal', 'down');
        const from = -4.4, scale = 9.4;
        p.box(0, -3.15, 11.4, 2.9, { fill: 'white', round: 0.25 });
        p.box(from + (n_f * scale) / 2, -2.5, n_f * scale, 0.62, { fill: 'electric', round: 0.1, thick: 0.05 });
        p.box(from + (n_r * scale) / 2, -3.35, n_r * scale, 0.62, { fill: 'signal', round: 0.1, thick: 0.05 });
        p.measure([from + n_r * scale, -3.35], [from + n_f * scale, -3.35], '', 'signal');
        p.text('field', from + 0.25, -2.52, { size: 0.42, color: 'white', align: 'left' });
        p.text('rotor', from + 0.25, -3.37, { size: 0.42, color: 'white', align: 'left' });
        p.label(`slip ${num(s, 2)}`, from + ((n_r + n_f) / 2) * scale, -3.65, 'signal', 'down');
      },
    },
    {
      say: 'Factories and some cars run on this motor. It has no magnets and no brushes. In the game, turn the {n_f:field} so that the {n_r:rotor} is right.',
      alt: 'A motor with cooling ribs drives a conveyor belt with crates. Its rotor stays a little behind the turning field, and a robot looks on.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const y = -1.6, move = 0.55 * t, x = -3.5, my = 2.3;
        p.floor(-4.1);
        for (const side of [-1, 1]) p.box(side * 3.6, -3.1, 0.5, 2, { fill: 'graphite', round: 0.08 });
        p.box(0, y, 11, 0.95, { fill: 'rubber', round: 0.47 });
        for (let i = 0; i < 6; i++) {
          p.disc(-4.75 + i * 1.9, y, 0.33, { fill: 'steel' });
          p.line([[-4.75 + i * 1.9, y], clock(0.27, (move * 1.2) / 0.33, -4.75 + i * 1.9, y)], 'graphite', { width: 0.08 });
        }
        for (let i = 0; i < 4; i++) {
          const cx = -4.6 + ((move * 1.2 + i * 2.7) % 10.8);
          p.fade(Math.min(1, (cx + 4.6) / 0.5, (6.2 - cx) / 0.9), () => p.bleed(() => crate(p, Math.min(cx, 5), y + 1.15, 1.3)));
        }
        const field = 0.45 * TAU * t, rotor = 0.38 * TAU * t;
        cage(p, x, my, 2, field, rotor, 0.2);
        pointer(p, x, my, 1.25, field, 'electric', 0.22);
        pointer(p, x, my, 0.85, rotor, 'signal', 0.2);
        p.line([[x - 1.9, my - 0.5], [-4.95, y + 0.1]], 'graphite', { width: 0.12 });
        p.line([[x + 1.75, my - 0.9], [-4.4, y + 0.25]], 'graphite', { width: 0.12 });
        head(p, 2.6, 2.4, 2.3, 'happy', -0.7);
      },
    },
  ],
  live: {
    formula: 's = n_f - n_r',
    say: ({ pull: T }) => `This {s:slip} pulls with {torque:${num(T, 2)} N·m}.`,
  },
  won: ({ slip_1, slip_2, braked }) => `Free, the rotor lagged {s:${num(slip_1, 2)} turns/s} behind. The brake asked for more pull, so it lagged {s:${num(slip_2, 2)}}: with the {n_f:field} at ${num(braked, 2)} the chairs still flew.`,
});
