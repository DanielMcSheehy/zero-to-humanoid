import { arm, clamp, defineLesson, ease, elbow, face, mix, motor, num, robot, sweat, swing, TAU, tick, wheel } from '@lesson';
import type { P, Pen } from '@lesson';
import { dial, OIL, tube, weight } from './learn-l3b-push.ts';

const BAR = 1e5, CM2 = 1e-4, PUMP = 80 * BAR; // Pa; the pump of the game gives up at 80 bar
const CAR = 10000; // N, a small car

/** A small car from the side. x is its middle, y the ground. */
function car(p: Pen, x: number, y: number, mood: 'happy' | 'worried'): void {
  p.shape([[x - 1.1, y + 1], [x + 1, y + 1], [x + 0.6, y + 1.95], [x - 0.8, y + 1.95]], { fill: 'sky', round: 0.25 });
  p.box(x, y + 0.75, 3.7, 0.75, { fill: 'rose', round: 0.25 });
  face(p, x, y + 1.45, 0.95, mood);
  for (const side of [-1, 1]) wheel(p, x + side * 1.15, y + 0.42, 0.42);
}

/** One square centimetre lying flat, seen at a slant. */
const tile = (x: number, y: number, i: number, k: number): P[] => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]): P => [x + (i + a) * 1.15 + (k + b) * 0.55, y + (k + b) * 0.62]);

export default defineLesson({
  symbols: {
    F: { name: 'force', color: 'force', unit: 'N' },
    p: { name: 'pressure', color: 'pressure', unit: 'bar', times: 1e-5 },
    A: { name: 'piston area', color: 'signal', unit: 'cm²', times: 1e4, digits: 1 },
  },
  steps: [
    {
      say: 'Excavators lift tons with oil. Here a small robot leans on a thin piston, oil runs across, and the wide piston lifts 200 kg.',
      alt: 'A robot pushes a thin piston down with 250 newtons. Oil flows through a pipe under a wide piston, which slowly raises an iron weight of 200 kilograms.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const k = ease(t, 1, 5) - ease(t, 6.8, 7.8), low = 2.7 - 2.3 * k, high = 0.5 + 0.29 * k, y = -3.5, thin = -1.6, wide = 2.8, cap = y + low + 1.5, busy = t > 1 && t < 6.6;
        p.floor(-4.2);
        p.box((thin + wide) / 2, y - 0.38, wide - thin + 0.7, 0.62, { fill: 'steel', round: 0.1 });
        p.box((thin + wide) / 2, y - 0.38, wide - thin + 0.4, 0.34, { fill: OIL, thick: 0, round: 0.05 });
        tube(p, thin, y, { w: 0.8, h: 3.3, piston: low, fluid: OIL, rod: 1, rodWidth: 0.35 });
        tube(p, wide, y, { w: 2.26, h: 2, piston: high, fluid: OIL, rod: 1.4, rodWidth: 0.9 });
        for (const x of [thin, wide]) p.box(x, y - 0.12, x === thin ? 0.4 : 0.6, 0.34, { fill: OIL, thick: 0, round: 0 });
        const deck = y + high + 1.9;
        p.box(wide, deck + 0.12, 3.8, 0.24, { fill: 'graphite', round: 0.08 });
        weight(p, wide, deck + 0.24, 3, 2.1, '200 kg');
        robot(p, -4, -4.2, { size: 5, mood: busy ? 'worried' : 'happy', look: 0.6, lean: 0.12 * k, left: [thin - 0.35, cap + 0.1], right: [thin + 0.1, cap + 0.15] });
        p.box(thin, cap, 1.3, 0.24, { fill: 'graphite', round: 0.1 });
        if (busy) {
          p.arrow(thin + 0.9, cap + 1.1, 0, -0.75, 'force', { width: 0.24 });
          p.label('250 N', thin + 0.9, cap + 1.1, 'force', 'up');
          p.arrow(wide, y - 0.05, 0, 1.75, 'force', { width: 0.7, alpha: 0.9 });
          p.label('2000 N', wide + 1.5, y + 0.9, 'force', 'right');
        }
        if (t > 5) tick(p, wide, 3, t - 5, 0.6);
      },
    },
    {
      say: 'Squeezed oil pushes equally hard on {A:every square centimetre}. The wide piston has 8 of them, so it gets the same push 8 times.',
      alt: 'The oil below both pistons, drawn as squares of one square centimetre. The thin piston has one square with one arrow of 250 newtons. The wide one has eight squares with eight equal arrows.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const push = ease(t, 0.6, 2.2) - ease(t, 5, 5.8), long = 0.05 + 2 * push, y = -1.6;
        p.mat();
        for (const [x, n, m] of [[-4.7, 1, 1], [-1.1, 4, 2]] as const) {
          for (let k = m - 1; k >= 0; k--) for (let i = 0; i < n; i++) p.shape(tile(x, y, i, k), { fill: OIL, thick: k === 0 ? 0.12 : 0 });
          for (let k = m - 1; k >= 0; k--) for (let i = 0; i < n; i++) {
            const [a, , c] = tile(x, y, i, k);
            p.line([...tile(x, y, i, k), a], 'white', { width: 0.05 });
            p.arrow((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 0, long, 'force', { width: 0.3 });
          }
          const top = y + long + 0.35;
          p.fade(0.82, () => p.shape([[x, top], [x + n * 1.15, top], [x + n * 1.15 + m * 0.55, top + m * 0.62], [x + m * 0.55, top + m * 0.62]], { fill: 'steel', thick: 0.22 }));
        }
        p.label('1 cm²', -3.9, y - 0.3, 'signal', 'down');
        p.label('8 cm²', 1.6, y - 0.3, 'signal', 'down');
        if (push > 0.9) {
          p.label('250 N', -3.9, 1.9, 'force', 'up');
          p.label('8 × 250 N = 2000 N', 1.9, 2.5, 'force', 'up');
        }
      },
    },
    {
      say: 'This pump gives 80 bar, which is 800 N on each square centimetre. Make the {A:piston} wider until it can lift the car.',
      alt: 'A car on a lift above a cylinder. Dragging makes the piston wider, a view from above counts its square centimetres. From 12.5 square centimetres on, the car goes up.',
      seconds: 3,
      drag: { A: { label: 'Piston area', min: 2 * CM2, max: 20 * CM2, value: 4 * CM2, step: 0.5 * CM2, at: ({ A }) => [-2.2 + wideOf(A) / 2 + 0.1, -2.2] } },
      numbers: ({ A }) => ({ p: PUMP, F: PUMP * A }),
      formula: 'F = p * A',
      twice: 'Twice the {A:area}: twice the {F:force}, from the same pump.',
      draw(p, t, { A, F }) {
        const x = -2.2, y = -3.8, up = 1.1 * ease(F, CAR - 300, CAR), w = wideOf(A), lifts = up > 0.5, shake = lifts ? 0 : 0.02 * Math.sin(t * 40), deck = y + 1 + up + 2.3;
        p.floor(-4.3);
        tube(p, x, y, { w, h: 2.6, piston: 0.9 + up, fluid: OIL, rod: 1.8, rodWidth: w * 0.5 });
        p.box(x, deck + shake, 4.6, 0.24, { fill: 'graphite', round: 0.08 });
        car(p, x, deck + 0.12 + shake, lifts ? 'happy' : 'worried');
        p.arrow(x + 2.9, y + 0.1, 0, F / 4600, 'force', { width: 0.4 });
        p.label(`${num(F)} N`, x + 2.9, y + F / 4600, 'force', 'up');
        p.label('80 bar', x, y + 0.5, 'pressure', 'down');
        p.label(lifts ? 'up it goes' : 'needs 10000 N', x, 3.9, lifts ? 'goal' : 'danger', 'up');
        const r = Math.sqrt(A / CM2 / Math.PI) * 0.72, cx = 3.7, cy = 1.1;
        p.disc(cx, cy, r + 0.12, { fill: 'steel' });
        p.disc(cx, cy, r, { fill: OIL, thick: 0 });
        p.window(cx, cy, r, () => {
          for (let i = -3; i <= 3; i++) {
            p.line([[cx + i * 0.72, cy - 2.4], [cx + i * 0.72, cy + 2.4]], 'white', { width: 0.05 });
            p.line([[cx - 2.4, cy + i * 0.72], [cx + 2.4, cy + i * 0.72]], 'white', { width: 0.05 });
          }
        });
        p.label(`${num(A / CM2, 1)} cm²`, cx, cy + r, 'signal', 'up');
        p.label('from above', cx, cy - r - 0.1, 'signal', 'down');
      },
    },
    {
      say: 'Now close the valve and switch the pump off. Oil can hardly be squeezed, so the piston stands there like a steel post and uses no power.',
      alt: 'A pump fills a cylinder and lifts a weight. Then the valve closes and the pump stops. A second weight drops on top, but the piston does not sink.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const up = 1.6 * ease(t, 0.4, 2.6), closed = ease(t, 3, 3.5), y = -3.5, x = 2.2, deck = y + 1.9 + up, fall = clamp((t - 4.6) / 0.45), pipe: P[] = [[-3.6, y - 0.3], [x, y - 0.3]];
        p.floor(-4.2);
        p.line(pipe, 'steel', { width: 0.66 });
        p.line(pipe, OIL, { width: 0.4 });
        if (t > 0.4 && t < 2.6) for (let i = 0; i < 4; i++) p.disc(mix(-3.4, x, ((t * 0.45 + i / 4) % 1)), y - 0.3, 0.12, { fill: 'white', thick: 0 });
        tube(p, x, y, { w: 2, h: 3, piston: 0.6 + up, fluid: OIL, rod: 1, rodWidth: 0.8 });
        p.box(x, y - 0.12, 0.5, 0.34, { fill: OIL, thick: 0, round: 0 });
        motor(p, -4, y + 0.15, 0.85, -Math.min(t, 3) * 7);
        p.label(t < 3 ? 'pump on' : 'pump off', -4, y + 1.2, 'electric', 'up');
        p.disc(-1.2, y - 0.3, 0.5, { fill: 'graphite' });
        p.bar([-1.2 - 0.62 * Math.cos(closed * TAU / 4), y - 0.3 - 0.62 * Math.sin(closed * TAU / 4)], [-1.2 + 0.62 * Math.cos(closed * TAU / 4), y - 0.3 + 0.62 * Math.sin(closed * TAU / 4)], 0.24, { fill: closed > 0.5 ? 'goal' : 'steel' });
        p.label(closed > 0.5 ? 'valve closed' : 'valve open', -1.2, y + 0.4, closed > 0.5 ? 'goal' : 'signal', 'up');
        p.box(x, deck + 0.32, 3.4, 0.24, { fill: 'graphite', round: 0.08 });
        weight(p, x, deck + 0.44, 2.6, 1.2, '100 kg');
        if (t > 4.2) p.bleed(() => weight(p, x, mix(5.2, deck + 1.98, fall * fall), 2.2, 1, '100 kg'));
        if (t > 5.05) p.spot(x, deck + 1.8, 1.9, (t - 5.05) * 1.5, 'white');
        p.line([[x - 2.6, deck + 0.44], [x - 1.8, deck + 0.44]], 'goal', { width: 0.12 });
        if (t > 5.4) p.label('does not sink', x - 2.4, deck + 0.44, 'goal', 'left');
      },
    },
    {
      say: 'In the game you have two pistons like those of an excavator. The {A:thick} one is strong, but the pump needs longer to fill it.',
      alt: 'An excavator arm moves a weight out and back in. The further out it is, the higher the needle of the pressure gauge climbs towards the red part at 80 bar.',
      seconds: 7,
      still: 3.5,
      draw(p, t) {
        const out = swing(t, 7), hand: P = [mix(-0.6, 4.3, out), -0.6], foot: P = [-3.7, -1.9], share = mix(0.3, 0.77, out);
        const knee = elbow(foot, hand, 4.7, 1), on: P = [mix(foot[0], knee[0], 0.45), mix(foot[1], knee[1], 0.45)], base: P = [-2.7, -2.9];
        p.floor(-4.2);
        p.box(-3.9, -3.75, 2.8, 0.8, { fill: 'graphite', round: 0.4 });
        p.box(-4.1, -2.5, 2, 1.7, { fill: 'shell', round: 0.2 });
        face(p, -4.4, -2.2, 1, share > 0.7 ? 'worried' : 'calm', 0.6);
        p.bar(base, [mix(base[0], on[0], 0.62), mix(base[1], on[1], 0.62)], 0.62, { fill: 'graphite' });
        p.bar([mix(base[0], on[0], 0.55), mix(base[1], on[1], 0.55)], on, 0.3, { fill: 'steel' });
        arm(p, [foot, knee, hand], { width: 0.5, fill: 'brass' });
        p.line([hand, [hand[0], hand[1] - 0.5]], 'graphite', { width: 0.12 });
        weight(p, hand[0], hand[1] - 2.1, 1.7, 1.2, '40 kg');
        p.arrow(base[0] + 0.55, base[1] - 0.1, (on[0] - base[0]) * share * 0.9, (on[1] - base[1]) * share * 0.9, 'force', { width: 0.3 });
        dial(p, 3.6, 3, 1.35, share, 0.8);
        p.label('oil pressure', 2.1, 3, 'pressure', 'left');
        if (share > 0.7) sweat(p, -4.4, -1.6, t);
      },
    },
  ],
  live: {
    formula: 'F = p * A',
    say: () => 'The pump stops at {p:80 bar}, on any piston.',
  },
  won: ({ held, quickest }) => `At {p:80 bar} the thin piston, {A:2.3 cm²}, gives {F:1800 N}, the thick one, {A:7.1 cm²}, gives {F:5700 N}. In the box, 120 kg took {p:${num(held)} bar} of the thick one. The light one was up in ${num(quickest)} s.`,
});

/** Width of a round piston in the picture. */
function wideOf(area: number): number {
  return Math.sqrt((4 * area) / CM2 / Math.PI) * 0.62;
}
