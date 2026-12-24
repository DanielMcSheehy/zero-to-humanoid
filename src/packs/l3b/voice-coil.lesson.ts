import { axes, clamp, defineLesson, during, ease, mix, num, rings, robot, spring, TAU, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const PUSH = 5, STIFF = 270; // N per ampere and N per metre, the motor and the springs of the game
const MM = 0.055; // units of the picture for one millimetre of lens travel

/** An iron pot with a magnet in its middle, cut open. x is its open right end, y the axis. */
function magnet(p: Pen, x: number, y: number): void {
  p.box(x - 3.15, y, 0.7, 4.6, { fill: 'iron', round: 0.1 });
  for (const side of [-1, 1]) p.box(x - 1.4, y + side * 1.95, 2.8, 0.7, { fill: 'iron', round: 0.08 });
  p.box(x - 1.9, y, 1.9, 1.7, { fill: '#c65b62', round: 0.05, thick: 0.05 });
  p.box(x - 0.5, y, 1, 1.7, { fill: 'iron', round: 0.08, thick: 0.05 });
}

/** The coil in the gap of that magnet, cut open: a dot is current towards you, a cross is current away from you. */
function windings(p: Pen, x: number, y: number, amps: number): void {
  const on = clamp(Math.abs(amps) / 1.2);
  for (const side of [-1, 1]) {
    p.box(x + 0.55, y + side * 1.02, 2.9, 0.12, { fill: 'card', round: 0.02, thick: 0 });
    for (let i = 0; i < 4; i++) {
      const at: P = [x - 0.62 + i * 0.42, y + side * 1.28];
      p.disc(...at, 0.2, { fill: '#b06a3b', thick: 0 });
      p.fade(on, () => p.disc(...at, 0.2, { fill: 'electric', thick: 0 }));
      if (on < 0.05) continue;
      if (side * amps > 0) p.disc(...at, 0.07, { fill: 'white', thick: 0 });
      else for (const k of [-1, 1]) p.line([[at[0] - 0.09, at[1] - 0.09 * k], [at[0] + 0.09, at[1] + 0.09 * k]], 'white', { width: 0.05 });
    }
  }
}

/** The lens of the game on its coil, held by two springs. `shift` in metres, x is where it rests without current. */
function lens(p: Pen, x: number, y: number, shift: number, amps: number): void {
  const at = x + shift * 1000 * MM;
  magnet(p, x - 2.6, y);
  windings(p, at - 3, y, amps);
  p.box(x + 4.1, y, 0.4, 3.6, { fill: 'graphite', round: 0.1 });
  for (const side of [-1, 1]) spring(p, [at + 0.2, y + side * 1.15], [x + 3.9, y + side * 1.15], { turns: 6, width: 0.7 });
  p.box(at - 0.6, y, 0.9, 2.2, { fill: 'card', round: 0.08, thick: 0.05 });
  p.box(at, y, 0.5, 3.3, { fill: 'sky', round: 0.25 });
}

/** Music: a few tones at once, about -1 to 1. */
const music = (t: number) => 0.5 * Math.sin(t * 9) * (0.6 + 0.4 * Math.sin(t * 2.1)) + 0.35 * Math.sin(t * 23 + 1) + 0.15 * Math.sin(t * 41);

// The camera of the game: the chip and the robot stand still, the lens moves. Metres.
const CHIP = -0.6, STAR = 0.62, FOCAL = 0.2;
const at = (x: number): number => (x - 0.01) * 8.2;

export default defineLesson({
  symbols: {
    F: { name: 'push', color: 'force', unit: 'N', digits: 1 },
    I: { name: 'current', color: 'electric', unit: 'A', digits: 2 },
    K: { name: 'push per ampere', unit: 'N/A' },
    k: { name: 'stiffness', unit: 'N/mm', times: 0.001, digits: 2 },
    x: { name: 'shift', color: 'signal', unit: 'mm', times: 1000, digits: 1 },
  },
  steps: [
    {
      say: 'Touch a loudspeaker: it trembles with the music. A small {electric:coil} behind the paper cone shakes it. That is a voice coil.',
      alt: 'A loudspeaker cut open from the side. A coil in a magnet moves quickly back and forth and shakes a paper cone. Sound waves reach a dancing robot.',
      seconds: 8,
      still: 3.1,
      draw(p, t) {
        const s = music(t) * 0.42, y = 0.2, x = -2.7, beat = Math.sin(t * 6);
        p.floor(-3.9);
        p.at(0, y, { scale: 0.82 }, () => {
          magnet(p, x, 0);
          windings(p, x + s, 0, music(t) * 3);
        });
        const root = (x + s) * 0.82 + 1.62;
        for (const side of [-1, 1]) {
          p.line([[x * 0.82, y + side * 1.9], [0.2, y + side * 3.4]], 'graphite', { width: 0.24 });
          p.line([[root, y + side * 0.86], [mix(root, 0.2, 0.92) + s * 0.1, y + side * 3], [0.2, y + side * 3.35]], 'card', { width: 0.26 });
        }
        p.arc(root - 0.2, y, 0.95, -1.15, 1.15, 'card', { width: 0.24 });
        rings(p, 0.2, y, t, { r: 3.2, every: 0.5, from: -0.75, to: 0.75 });
        robot(p, 4.2, -3.9 + 0.22 * Math.abs(beat), { size: 4.6, mood: 'happy', look: -0.7, lean: 0.08 * beat, left: [2.7, 0.5 + 0.7 * beat], right: [5.6, 0.5 - 0.7 * beat] });
        p.line([[-2.35, y - 1.05], [-2.35, y - 2.5]], 'electric', { width: 0.09 });
        p.label('coil', -2.35, y - 2.4, 'electric', 'down');
      },
    },
    {
      say: 'The coil sits in the gap of a magnet. {electric:Current} one way and the magnet {F:pushes} it out. Turn the current round and it {F:pulls} it in.',
      alt: 'The motor cut open. With current in one direction the coil moves right, with current in the other direction it moves left. Dots and crosses show the current.',
      seconds: 8,
      still: 2.2,
      draw(p, t) {
        const amps = 1.6 * (during(t, 0.8, 3.6, 0.3) - during(t, 4.4, 7.2, 0.3)), s = (ease(t, 0.9, 2) - ease(t, 3.4, 4.2) - ease(t, 4.5, 5.6) + ease(t, 7, 7.8));
        p.mat();
        p.at(-0.4, 0.3, { scale: 1.3 }, () => {
          magnet(p, 0, 0);
          windings(p, s, 0, amps);
          p.box(s + 2.1, 0, 0.4, 2.7, { fill: 'sky', round: 0.15 });
        });
        p.arrow(3.1 + s * 1.3, 0.3, amps * 0.8, 0, 'force', { width: 0.5 });
        p.label('magnet', -2.9, -2.75, 'signal', 'down');
        p.label(amps > 0.1 ? 'current one way' : amps < -0.1 ? 'the other way round' : 'no current', 1.6, 3.6, 'electric', 'up');
      },
    },
    {
      say: 'Not just on or off: a little {I:current} gives a little {F:push}, twice as much gives twice the push. Below zero, it pulls.',
      alt: 'A lens on a coil and two springs. Moving the current from minus 2 to 2 amperes makes the orange push arrow longer, or turns it round, and shifts the lens.',
      seconds: 3,
      drag: { I: { label: 'Current', min: -2, max: 2, value: 0.2, step: 0.1, digits: 1, at: ({ I }) => [I * 2.2, -3.6] } },
      numbers: ({ I }) => ({ K: PUSH, F: PUSH * I }),
      formula: 'F = K * I',
      twice: 'Twice the {I:current}: exactly twice the {F:push}.',
      draw(p, t, { I, F }) {
        const x = 0.7, y = 0.6, shift = F / STIFF + 0.0004 * Math.sin(t * TAU);
        p.mat();
        lens(p, x, y, shift, I);
        p.arrow(x + shift * 1000 * MM + (F < 0 ? -0.4 : 0.4), y, F * 0.23, 0, 'force', { width: 0.45 });
        p.label(`${num(F, 1)} N`, x + shift * 1000 * MM, y + 1.9, 'force', 'up');
        p.box(0, -3.6, 10, 0.24, { fill: 'white', round: 0.12, thick: 0.04 });
        p.line([[0, -3.6], [I * 2.2, -3.6]], 'electric', { width: 0.26 });
        for (let i = -2; i <= 2; i++) p.line([[i * 2.2, -3.25], [i * 2.2, -3.95]], 'white', { width: i ? 0.06 : 0.12 });
        p.text('\u22122 A', -4.4, -4.35, { size: 0.42 });
        p.text('0', 0, -4.35, { size: 0.42 });
        p.text('2 A', 4.4, -4.35, { size: 0.42 });
      },
    },
    {
      say: 'Why does the lens stop? The further it goes, the harder the springs pull back. Where both are equal, it rests: every {F:push} has its {x:place}.',
      alt: 'The coil pushes with 5, 10 and minus 5 newtons. Each time the lens moves until the arrow of the springs is as long as the arrow of the coil. A straight line links push and shift.',
      seconds: 9,
      still: 2.4,
      numbers: (_, t) => {
        const F = t < 3 ? 5 : t < 6 ? 10 : -5;
        return { F, k: STIFF, x: F / STIFF };
      },
      formula: 'F / k = x',
      twice: 'Springs twice as {k:stiff}: half the {x:shift}.',
      draw(p, t, { F }) {
        const rest = F / STIFF, now = track(t, [[0.3, t < 3 ? 0 : 5 / STIFF], [1.5, 5 / STIFF], [3.3, 5 / STIFF], [4.5, 10 / STIFF], [6.3, 10 / STIFF], [7.8, -5 / STIFF]]);
        const x = 0.6, y = 2.2, here = x + now * 1000 * MM, back = -now * STIFF;
        p.mat();
        p.at(x, y, { scale: 0.86 }, () => lens(p, 0, 0, now / 0.86, F / PUSH));
        p.arrow(here + Math.sign(F) * 0.3, y + 0.3, F * 0.2, 0, 'force', { width: 0.4 });
        p.arrow(here + Math.sign(back) * 0.3, y - 0.5, back * 0.2, 0, 'force', { width: 0.4 });
        p.label('coil', here + Math.sign(F) * 1, y + 1.5, 'force', 'up');
        if (Math.abs(back) > 2) p.label('springs', here + Math.sign(back) * 1, y - 1.7, 'force', 'down');
        const graph = axes(p, { x: 0, y: -2.7, w: 11, h: 4, from: [-10, -40], to: [12, 45], names: ['push, N', 'shift, mm'], marksX: [-5, 0, 5], marksY: [0] });
        graph.curve((f) => (f / STIFF) * 1000, 'signal');
        graph.dot(F, now * 1000, 'force', 0.2);
        if (Math.abs(now - rest) < 0.002) p.label(`${num(rest * 1000, 1)} mm`, ...graph.at(F, rest * 1000), 'signal', F > 7 ? 'left' : 'right');
      },
    },
    {
      say: 'Your phone focuses with one of these. In the game, a sharp photo needs the lens in one {x:place}, and every camera has its own springs.',
      alt: 'Light from a lamp on a robot goes through a lens to a camera chip. As the lens moves, the light meets before, on or behind the chip, and the photo turns from blurred to sharp.',
      seconds: 8,
      still: 4,
      draw(p, t) {
        const d = STAR - CHIP, best = CHIP + (d - Math.sqrt(d * d - 4 * FOCAL * d)) / 2, x = best + track(t, [[0.4, 0.05], [3.2, 0], [5, 0], [7.6, 0.05]]);
        const out = STAR - x, image = 1 / (1 / FOCAL - 1 / out), back = x - CHIP, axis = -1.9, high = 1.5, lamp = 1.5, meet = -(lamp * image) / out, blur = Math.abs(image - back) / image;
        p.floor(-4.3);
        p.box(at(CHIP) - 0.15, axis, 0.3, 3.9, { fill: 'graphite', round: 0.08 });
        robot(p, at(STAR) - 0.1, -4.3, { size: 3, mood: 'happy', look: -0.8 });
        p.disc(at(STAR) - 0.1, axis + lamp, 0.24, { fill: 'rose', thick: 0.02 });
        p.box(at(x), axis, 0.42, high * 2 + 0.5, { fill: 'sky', round: 0.21, thick: 0.04 });
        for (const side of [-0.85, 0, 0.85]) {
          const hit = side * high, end = hit + ((meet - hit) * back) / image;
          p.line([[at(STAR) - 0.1, axis + lamp], [at(x), axis + hit], [at(CHIP), axis + end]], 'signal', { width: 0.07 });
        }
        p.box(0, 3.05, 4, 3.3, { fill: 'white', round: 0.12 });
        const dots: P[] = [];
        for (let i = 0; i <= 5; i++) dots.push([-1 + i * 0.4, 1], [-1 + i * 0.4, -0.9]);
        for (let i = 1; i <= 4; i++) dots.push([-1, 1 - i * 0.38], [1, 1 - i * 0.38]);
        dots.push([-0.42, 0.42], [0.42, 0.42], [-0.45, -0.25], [-0.15, -0.42], [0.15, -0.42], [0.45, -0.25]);
        const r = 0.1 + blur * 1.7;
        p.fade(clamp((0.1 / r) ** 1.1, 0.09, 1), () => { for (const [a, b] of dots) p.disc(a, 3 + b, r, { fill: 'ink', thick: 0 }); });
        p.label(blur < 0.02 ? 'sharp' : 'blurred', 2.1, 3, blur < 0.02 ? 'goal' : 'danger', 'right');
        if (t > 3.2 && t < 5.1) tick(p, -2.9, 3, t - 3.2, 0.6);
      },
    },
  ],
  live: {
    formula: 'F = K * I',
    say: ({ k }) => `These springs push back with {k:${num(k / 1000, 2)} N} for every mm.`,
  },
  won: ({ best_I, best_k, best_x }) => `Your strongest shot: {I:${num(best_I, 2)} A} gave {F:${num(PUSH * best_I, 1)} N}. Springs of {k:${num(best_k / 1000, 2)} N/mm} hold against that after {x:${num(best_x * 1000)} mm}, and there the photo is sharp.`,
});
