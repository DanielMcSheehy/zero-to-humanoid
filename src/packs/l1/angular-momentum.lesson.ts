import { clamp, DEG, defineLesson, during, ease, face, head, mix, num, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';

// The jumping robot of the game: hands and feet of 0.5 kg each, which pull in by 0.2 m.
const HAND = 0.38, FOOT = 0.355, REACH = 0.2, BODY = 0.0176; // m from the middle, and the kg·m² of the rest
const inertia = (tuck: number) => BODY + 2 * 0.5 * ((HAND - REACH * tuck) ** 2 + (FOOT - REACH * tuck) ** 2);
const JUMP = 0.41; // kg·m²/s, what the springboard gives for the first jump

/** The angle after t seconds when the spin at each moment is `spin`. */
function turned(t: number, spin: (time: number) => number): number {
  const n = 160;
  let angle = 0;
  for (let i = 0; i < n; i++) angle += (spin(((i + 0.5) * t) / n) * t) / n;
  return angle;
}
const polar = (r: number, a: number): P => [r * Math.cos(a), r * Math.sin(a)];

/** The robot of the game in the air. `size` is one metre, `arms` turns them against the body, both in radians. */
function jumper(p: Pen, x: number, y: number, turn: number, tuck: number, size: number, mood: 'happy' | 'calm' | 'worried' | 'dizzy' = 'calm', arms = 0): void {
  const limb = (dx: number, dz: number, long: number, draw: (tip: P) => void) => {
    const d = Math.hypot(dx, dz), u: P = [dx / d, dz / d], tip: P = [u[0] * (long - REACH * tuck), u[1] * (long - REACH * tuck)];
    p.bar([u[0] * 0.06, u[1] * 0.06], tip, 0.03, { fill: 'graphite', thick: 0.008 });
    p.bar([u[0] * 0.06, u[1] * 0.06], [u[0] * (long - REACH), u[1] * (long - REACH)], 0.046, { fill: 'steel', thick: 0.008 });
    draw(tip);
  };
  p.at(x, y, { turn, scale: size }, () => {
    for (const side of [-1, 1]) limb(side * 0.13, -0.33, FOOT, (tip) => p.box(...tip, 0.14, 0.065, { fill: 'graphite', round: 0.02, thick: 0.01 }));
    p.at(0, 0, { turn: arms }, () => { for (const side of [-1, 1]) limb(side * 0.3, 0.13, HAND, (tip) => p.disc(...tip, 0.047, { fill: 'sky', thick: 0.01 })); });
    p.box(0, 0, 0.16, 0.17, { fill: 'shell', round: 0.03, thick: 0.01 });
    p.box(0, 0.155, 0.18, 0.12, { fill: 'shell', round: 0.03, thick: 0.01 });
    face(p, 0, 0.155, 0.145, mood);
  });
}
/** The Moon: grey ground with craters, seen from the side. */
function moon(p: Pen, y: number): void {
  p.floor(y);
  for (const [x, w] of [[-4.6, 1], [0.4, 1.5], [4.2, 0.8]]) p.box(x, y - 0.14, w, 0.12, { fill: 'white', thick: 0, round: 0.06 });
}

export default defineLesson({
  symbols: {
    I: { name: 'moment of inertia', unit: 'kg·m²', digits: 2 },
    w: { name: 'spin', sign: 'ω', color: 'velocity', unit: 'rad/s', digits: 1 },
    L: { name: 'angular momentum', color: 'signal', unit: 'kg·m²/s', digits: 2 },
  },
  steps: [
    {
      say: 'In the air a robot has nothing to push against, yet it can change its spin. This one pulls its weights in and turns three times as fast.',
      alt: 'Seen from above, a robot sits on a turntable with a weight in each hand. After one push it turns slowly. When it pulls the weights in it whirls round, when it stretches out it slows down.',
      seconds: 9,
      still: 4.6,
      draw(p, t) {
        const reach = (time: number) => mix(4, 1.75, ease(time, 2.6, 3.6) - ease(time, 6.3, 7.3));
        // The body has 0.18 of the inertia of the stretched weights: 1.18 parts stretched, 0.37 pulled in.
        const spin = (time: number) => (1.12 * ease(time, 0, 0.6)) / ((reach(time) / 4) ** 2 + 0.18), r = reach(t), a = turned(t, spin) - 0.3;
        p.mat();
        p.disc(0, 0, 2.5, { fill: 'graphite' });
        p.disc(0, 0, 2.2, { fill: 'stone', thick: 0 });
        const [hx, hy] = polar(r, a);
        for (const side of [-1, 1]) {
          p.bar([0, 0], [side * hx, side * hy], 0.42, { fill: 'sky' });
          p.disc(side * hx, side * hy, 0.62, { fill: 'brass', thick: 0.14 });
          p.disc(side * hx, side * hy, 0.26, { fill: 'graphite', thick: 0.02 });
        }
        p.at(0, 0, { turn: a }, () => {
          p.box(0, 0, 1.9, 1.15, { fill: 'shell', round: 0.4 });
          head(p, 0, 0, 1.05, t > 2.8 && t < 6.6 ? 'dizzy' : 'happy');
        });
        p.twist(0, 0, 2.75, 100 * DEG, Math.min(5, spin(t) * 0.95), 'velocity', { width: 0.3 });
        if (t < 0.9) p.arrow(3.8, -3.6, 0, 1.5 * during(t, 0, 0.9, 0.2), 'force', { width: 0.36 });
        p.label(t < 2.6 ? 'one push, then hands off' : t < 6.3 ? 'weights in: fast' : 'weights out: slow', -3.7, -4.2, t < 2.6 ? 'force' : 'velocity', 'down');
      },
    },
    {
      say: 'Swing the arms one way, and the body turns the other way. The {L:angular momentum} of both together stays the same, because nothing pushes them.',
      alt: 'A robot floats above the Moon. Its arms swing to one side and its body turns to the other side. When the arms stop, the body stops too.',
      seconds: 7,
      still: 2.4,
      draw(p, t) {
        // Arms and the rest have about the same moment of inertia, so they turn by the same angle.
        const angle = (time: number) => 50 * DEG * (ease(time, 1, 2.8) - ease(time, 4, 5.8)), a = angle(t), rate = (angle(t + 0.02) - angle(t - 0.02)) / 0.04;
        moon(p, -4.2);
        const y = 0.7 + 0.25 * Math.sin((t / 7) * TAU);
        jumper(p, 0, y, -a, 0, 8, Math.abs(rate) > 0.1 ? 'worried' : 'calm', 2 * a);
        const twist = rate * 1.5;
        if (Math.abs(twist) > 0.15) {
          p.twist(0, y, 4.05, (twist > 0 ? 20 : 160) * DEG, twist, 'signal', { width: 0.3 });
          p.twist(0, y, 2.55, (twist > 0 ? -20 : 200) * DEG, -twist, 'signal', { width: 0.3 });
          p.label(twist > 0 ? 'arms +' : 'arms −', 4, y + 2.6, 'signal', 'up');
          p.label(twist > 0 ? 'body −' : 'body +', 4, y - 2.6, 'signal', 'down');
        }
        p.label('together: 0', -4.2, -3.6, 'signal', 'up');
      },
    },
    {
      say: 'Pull the weights in. In every half second, each one sweeps a slice of the {L:same size}. So a shorter slice has to be a wider one.',
      alt: 'Two weights on a light bar, seen from above, each sweeping a slice of a pie. When the yellow knob pulls the weights in, the slices get shorter and much wider.',
      seconds: 3,
      still: 2.6,
      drag: { r: { label: 'Weight from the middle', min: 0.18, max: 0.38, value: 0.38, step: 0.01, unit: 'm', digits: 2, at: ({ r }) => [r * 11.6, -0.45] } },
      numbers: ({ r }) => ({ w: 0.15 / (r * r) }),
      draw(p, t, { r, w }) {
        // Two weights of 0.5 kg: the inertia is r² kg·m², so with 0.15 kg·m²/s the spin is 0.15 / r².
        const R = r * 11.6, y = -0.45, all = w * 0.5, now = all * clamp((t % 3) / 2.4);
        p.mat();
        for (const flip of [0, Math.PI]) {
          const from = flip, rim = (a: number): P => { const [dx, dy] = polar(R, a); return [dx, y + dy]; };
          p.area([[0, y], ...Array.from({ length: 31 }, (_, i) => rim(from + (all * i) / 30))], 'signal', 0.3);
          p.area([[0, y], ...Array.from({ length: 31 }, (_, i) => rim(from + (now * i) / 30))], 'signal', 0.4);
          p.arc(0, y, R, 0, TAU, 'white', { width: 0.06, alpha: 0.35 });
        }
        p.twist(0, y, R + 0.75, 0.16, Math.max(0.3, all - 0.1), 'velocity', { width: 0.26 });
        for (const flip of [0, Math.PI]) {
          const [dx, dy] = polar(R, flip + now), [x0] = polar(R, flip);
          p.bar([0, y], [dx, y + dy], 0.24, { fill: 'steel' });
          p.fade(0.4, () => p.disc(x0, y, 0.5, { fill: 'brass' }));
          p.disc(dx, y + dy, 0.5, { fill: 'brass' });
        }
        p.disc(0, y, 0.36, { fill: 'graphite' });
        p.label(`${num((all * 180) / Math.PI)}° in half a second`, 0, 4.6, 'velocity', 'down');
        p.label('same size', -R * 0.6, y - 0.4 - R * 0.25, 'signal', 'down');
      },
    },
    {
      say: '{I:Moment of inertia} says how hard it is to turn something. Tuck in, and it drops, so the {w:spin} must rise. One turn a second is 6.3 rad/s.',
      alt: 'A robot turns in the air. Tucked in, its grey bar for the moment of inertia is low and the blue bar for the spin is high. Stretched out, it is the other way round. The dark bar stays.',
      seconds: 9,
      still: 5,
      formula: 'I * w = L',
      twice: 'Half the {I:moment of inertia}: twice the {w:spin}. The {L:angular momentum} stays. One turn a second is 6.3 rad/s.',
      numbers(_, t) {
        const I = inertia(tucked(t));
        return { I, L: JUMP, w: JUMP / I };
      },
      draw(p, t, { I, w }) {
        moon(p, -4.2);
        const slow = 0.5, a = turned(t, (time) => (slow * JUMP) / inertia(tucked(time)));
        jumper(p, -2.35, 0.5, -a, tucked(t), 7.2, w > 3 ? 'dizzy' : 'happy');
        p.twist(-2.35, 0.5, 3.15, 80 * DEG, -w * 0.62, 'velocity', { width: 0.28 });
        const base = -2.7;
        for (const [x, high, color, name] of [[1.75, I * 18, 'steel', 'I'], [3.35, w * 0.95, 'velocity', 'ω'], [4.95, JUMP * 8, 'signal', 'L']] as const) {
          p.box(x, base + 2.75, 1.2, 5.7, { fill: 'white', round: 0.16 });
          p.box(x, base + high / 2, 0.9, high, { fill: color, round: 0.1, thick: 0.04 });
          p.text(name, x, base - 0.65, { size: 0.8 });
        }
      },
    },
    {
      say: 'A spinning satellite turns more slowly once it unfolds its panels. In the game, you use arms and legs in the same way.',
      alt: 'A satellite with a robot face whirls round among the stars. It unfolds two long blue panels and turns slowly.',
      seconds: 8,
      still: 6.5,
      draw(p, t) {
        p.bleed(() => p.box(0, 0, 40, 40, { fill: '#1c2444', thick: 0, round: 0 }));
        for (let i = 0; i < 26; i++) p.disc(-5.7 + ((i * 4.37) % 11.4), -4.6 + ((i * 2.71) % 9.2), 0.03 + 0.02 * (i % 3), { fill: 'white', thick: 0 });
        const open = (time: number) => ease(time, 2.6, 4.6) - ease(time, 7.2, 8), spin = (time: number) => 4.4 / (1 + 5 * open(time) ** 2), k = open(t);
        p.at(0, 0, { turn: -turned(t, spin) }, () => {
          for (const side of [-1, 1]) {
            p.bar([0, 0], [side * mix(1.4, 4.5, k), 0], 0.16, { fill: 'steel' });
            for (let i = 0; i < 3; i++) p.box(side * (1.35 + mix(0.1, 1.15, k) * i + 0.35 * k), 0, mix(0.3, 1.05, k), 1.7, { fill: i % 2 ? '#3f6fb5' : '#4b80cc', round: 0.06 });
          }
          p.box(0, 0, 2.1, 2.1, { fill: 'shell', round: 0.3 });
          face(p, 0, 0, 1.5, k > 0.5 ? 'happy' : 'dizzy');
          p.bar([0, 1.05], [0, 1.6], 0.1, { fill: 'steel' });
          p.disc(0, 1.75, 0.22, { fill: 'rose' });
        });
        p.twist(0, 0, 3.1, 150 * DEG, -spin(t) * 0.75, 'velocity', { width: 0.28 });
        p.label(k > 0.5 ? 'panels out: slow' : 'folded: fast', -4, -4.9, 'velocity', 'up');
      },
    },
  ],
  live: {
    formula: 'I * w = L',
    say: () => 'In the air, you can only change your shape.',
  },
  won: ({ slowest, fastest }) => `On your last jump you turned at {w:${num(slowest, 1)} rad/s} stretched out and {w:${num(fastest, 1)} rad/s} tucked in, with the same {L:angular momentum}. Only your shape changed.`,
});

/** 0 is stretched out, 1 is tucked in. */
function tucked(t: number): number {
  return track(t, [[0, 0], [2, 0], [2.8, 1], [6.4, 1], [7.2, 0], [9, 0]]);
}
