import { DEG, TAU, cross, defineLesson, ease, mix, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

// The disc of the game: the rings begin at 45 mm and end at 150 mm, and one light eye sees 13.3 mm.
const HUB = 0.3, EYE = 0.0887;
const RINGS = [2, 3, 4, 5, 6, 7, 8];
const DARK = '#1f2743', LIGHT = '#f4f6fb';

const at = (x: number, y: number, r: number, a: number): [number, number] => [x + r * Math.cos(a), y + r * Math.sin(a)];

/** Ring 0 is the innermost. True is a light patch, for slice `s` of this ring. */
const light = (s: number, gray: boolean) => (gray ? s + Math.floor(s / 2) : s) % 2 === 1;

/** The coded disc, read by a row of eyes on its right side. `angle` in radians. */
function codeDisc(p: Pen, x: number, y: number, r: number, angle: number, rings: number, blurred = false): void {
  const hub = HUB * r, wide = (r - hub) / rings;
  p.disc(x, y, r + 0.12, { fill: 'steel' });
  p.disc(x, y, r, { fill: LIGHT, thick: 0 });
  p.fade(blurred ? 0.55 : 1, () => {
    for (let k = 0; k < rings; k++) {
      const n = 2 ** (k + 1), middle = hub + (k + 0.5) * wide;
      // Slice s passes the eyes while the arm is between s and s + 1 slices.
      for (let s = 0; s < n; s += 2) {
        const from = angle - ((s + 1) * TAU) / n, points = Math.max(1, Math.ceil(36 / n)), patch: P[] = [];
        for (let i = 0; i <= points; i++) patch.push(at(x, y, middle - wide * 0.47, from + (i * TAU) / n / points));
        for (let i = points; i >= 0; i--) patch.push(at(x, y, middle + wide * 0.47, from + (i * TAU) / n / points));
        p.shape(patch, { fill: DARK, thick: 0 });
      }
    }
  });
  p.disc(x, y, hub * 0.9, { fill: 'graphite' });
}
/** One eye for each ring, in a row from the middle to the right. Teal sees light. */
function eyes(p: Pen, x: number, y: number, r: number, angle: number, rings: number, blurred = false): void {
  const hub = HUB * r, wide = (r - hub) / rings, turn = (((angle / TAU) % 1) + 1) % 1;
  for (let k = 0; k < rings; k++) p.disc(x + hub + (k + 0.5) * wide, y, Math.max(EYE * r / 2, 0.13), { fill: blurred ? 'danger' : light(Math.floor(turn * 2 ** (k + 1)), false) ? 'electric' : 'iron', thick: 0.04 });
}

/** The pattern unrolled: rows are rings, columns are slices. The eyes look at column `u`, some a little early or late. */
const CROOKED = [0.24, -0.2, -0.26, -0.16];
function strip(p: Pen, y: number, u: number, gray: boolean): void {
  const wide = 0.68, high = 0.62, from = 2, x = (column: number) => (column - 8) * wide;
  p.box(0, y, 12 * wide + 0.3, 4 * high + 0.3, { fill: 'white', round: 0.15 });
  let number = 0, last = 0;
  for (let k = 0; k < 4; k++) {
    const row = y + (1.5 - k) * high;
    for (let c = from; c < from + 12; c++) p.box(x(c + 0.5), row, wide * 0.98, high * 0.9, { fill: light(Math.floor(c / 2 ** (3 - k)), gray) ? LIGHT : DARK, round: 0, thick: 0 });
    const seen = light(Math.floor((u + CROOKED[k]) / 2 ** (3 - k)), gray) ? 1 : 0;
    last = gray ? seen ^ last : seen;
    number = 2 * number + last;
    p.disc(x(u + CROOKED[k]), row, 0.2, { fill: seen ? 'electric' : 'iron', thick: 0.04 });
  }
  const top = y + 2 * high + 0.25, wrong = Math.abs(number + 0.5 - u) > 1.2;
  p.line([[x(u), top], [x(u), top + 0.32]], 'signal', { width: 0.14 });
  if (wrong) p.line([[x(u), top + 0.32], [x(Math.min(13.6, number + 0.5)), top + 0.32]], 'danger', { width: 0.07, dash: true });
  p.disc(x(Math.min(13.6, number + 0.5)), top + 0.32, 0.22, { fill: wrong ? 'danger' : 'goal' });
  p.label(wrong ? 'robot thinks: here!' : 'robot thinks', x(Math.min(12.6, number + 0.5)), top + 0.45, wrong ? 'danger' : 'goal', 'up');
}

export default defineLesson({
  symbols: {
    s: { name: 'one step', color: 'signal', unit: '°', digits: 1 },
    N: { name: 'rings' },
  },
  steps: [
    {
      say: 'An encoder that counts slots forgets its count in a power cut. The robot must {danger:swing the arm} to find its zero mark, and this one crashes.',
      alt: 'The light goes out and on again. The robot does not know where its arm is: a question mark. It swings the arm up to a green mark and knocks over a glass on the way.',
      seconds: 8,
      still: 6.2,
      draw(p, t) {
        const shoulder: P = [-0.6, 0.6], a = track(t, [[0, -70], [3.4, -70], [5.4, 78]]) * DEG, hand = at(...shoulder, 3.1, a), hit = ease(t, 4.72, 5.5);
        const awake = t < 1.2 || t > 2.6;
        p.floor(-4.2);
        p.box(-2.1, 0.2, 2.6, 3.6, { fill: 'shell', round: 0.4 });
        p.box(-2.1, -2.8, 1.7, 2.6, { fill: 'graphite', round: 0.2 });
        p.box(-2.1, 3.1, 2.3, 1.7, { fill: 'shell', round: 0.35 });
        p.box(-2.1, 3.1, 1.7, 1, { fill: '#1b2036', round: 0.25, thick: 0 });
        if (awake) for (const side of [-0.4, 0.4]) p.line([[-2.1 + side, t > 5 ? 2.95 : 2.85], [-2.1 + side, t > 5 ? 3.25 : 3.35]], '#8ff3ff', { width: 0.2 });
        p.box(3.4, -0.2, 1.6, 0.24, { fill: 'wood' });
        p.bar([3.7, -0.3], [3.7, -4.1], 0.2, { fill: 'steel' });
        p.at(mix(2.95, 4.6, hit), mix(0.42, -3.7, hit * hit), { turn: -1.6 * hit }, () => {
          p.box(0, 0, 0.75, 1, { fill: 'sky', round: 0.1 });
          p.box(0, -0.18, 0.55, 0.5, { fill: 'rose', round: 0.06, thick: 0 });
        });
        p.disc(...at(...shoulder, 3.1, 78 * DEG), 0.42, { fill: 'goal', thick: 0 });
        p.label('zero mark', ...at(...shoulder, 3.3, 84 * DEG), 'goal', 'up');
        p.bar(shoulder, hand, 0.5, { fill: 'sky' });
        p.disc(...hand, 0.42, { fill: 'mint' });
        p.disc(...shoulder, 0.62, { fill: 'graphite' });
        if (t > 1.2 && t < 2.6) p.area([[-5.8, -4.8], [5.8, -4.8], [5.8, 4.8], [-5.8, 4.8]], DARK, 0.55);
        p.label(t < 1.2 ? 'count: 312' : t < 2.6 ? 'power cut' : t < 5.4 ? 'count: 0 ?' : 'found, too late', -3.6, 4.2, t < 1.2 ? 'signal' : 'danger', 'up');
        cross(p, 4.6, 2.2, t - 5, 0.55);
      },
    },
    {
      say: 'An absolute encoder never counts. One eye looks at each ring and sees light or dark. Every {s:slice} has a pattern of its own.',
      alt: 'A disc with three rings of light and dark turns past three eyes. A table lists eight patterns with their angles. The row that matches the eyes lights up, always just one.',
      seconds: 9,
      still: 3.2,
      draw(p, t) {
        // It rests in the middle of a slice, then goes on to the next one that it shows.
        const slice = track(t, [[0, 1], [1.5, 1], [2.4, 2], [4, 2], [5.2, 5], [6.8, 5], [7.8, 7]]), angle = ((slice + 0.5) * TAU) / 8;
        const x = -2, y = 0, r = 2.65;
        p.mat();
        p.bar([x, y], at(x, y, 3.45, angle), 0.5, { fill: 'sky' });
        p.disc(...at(x, y, 3.45, angle), 0.36, { fill: 'mint' });
        codeDisc(p, x, y, r, angle, 3);
        eyes(p, x, y, r, angle, 3);
        p.label('3 eyes', x + 1.75, -0.2, 'electric', 'down');
        p.box(3.95, 0, 3.5, 8.4, { fill: 'white', round: 0.25 });
        for (let i = 0; i < 8; i++) {
          const row = 3.55 - i * 1.01, on = Math.floor(angle / TAU * 8) === i;
          if (on) p.box(3.95, row, 3.25, 0.92, { fill: '#cfe0ff', round: 0.12, thick: 0 });
          for (let k = 0; k < 3; k++) p.box(2.7 + k * 0.55, row, 0.48, 0.6, { fill: light(i >> (2 - k), false) ? 'electric' : 'iron', round: 0.08, thick: 0.03 });
          p.text(`${i * 45}°`, 5.45, row, { size: 0.5, color: on ? 'signal' : '#8d97ad', align: 'right' });
        }
      },
    },
    {
      say: 'Add rings. Each one cuts every {s:slice} in half, so the robot knows its arm better. But a ring thinner than an eye is a blur.',
      alt: 'A disc with an arm. The player adds rings and the see-through slice that may hold the arm gets narrower: 90 degrees with 2 rings, 2.8 with 7. With 8 rings the pattern blurs and the eyes turn red.',
      seconds: 5,
      still: 2.5,
      drag: { N: { label: 'Rings on the disc', min: 2, max: 8, value: 2, step: 1, at: ({ N }) => [-3 + (N - 2), -4.3] } },
      numbers: ({ N }) => ({ s: 360 / 2 ** N }),
      formula: 's = 360 / 2^N',
      twice: 'Twice the rings, 3 to 6: not half the {s:step}, but an eighth. Every ring halves it again.',
      draw(p, t, { N, s }) {
        const x = 0, y = 0.55, r = 2.5, blurred = N > 7;
        const angle = (38 + 9 * Math.sin((t / 5) * TAU)) * DEG, from = Math.floor(angle / DEG / s) * s * DEG;
        p.mat();
        const fan: P[] = [[x, y]];
        for (let i = 0; i <= 16; i++) fan.push(at(x, y, 4.1, from + (s * DEG * i) / 16));
        if (blurred) p.area([[x, y], ...Array.from({ length: 41 }, (_, i): P => at(x, y, 3.7, (i / 40) * TAU))], 'danger', 0.25);
        else p.area(fan, 'signal', 0.4);
        p.bar([x, y], at(x, y, 3.7, angle), 0.3, { fill: 'sky' });
        p.disc(...at(x, y, 3.7, angle), 0.3, { fill: 'mint' });
        codeDisc(p, x, y, r, angle, N, blurred);
        eyes(p, x, y, r, angle, N, blurred);
        p.label(blurred ? 'too thin: a blur' : `${num(s, 1)}° wide`, -3.2, 3.6, blurred ? 'danger' : 'signal', 'up');
        p.line([[-3, -4.3], [3, -4.3]], 'white', { width: 0.12 });
        for (const n of RINGS) p.text(String(n), -3 + (n - 2), -3.65, { size: 0.45, color: 'white' });
      },
    },
    {
      say: 'At this border all four rings change, and no eye is perfectly in line, so the robot reads {danger:nonsense}. In {goal:Gray code} only one ring changes.',
      alt: 'Two strips of the pattern with four eyes that move over a border. In the upper, plain one the guess jumps far to the right. In the lower one, Gray code, it only steps to the next column.',
      seconds: 9,
      still: 4.5,
      draw(p, t) {
        const u = track(t, [[0, 6.5], [0.6, 6.5], [3.2, 8], [6, 8], [8.4, 9.5]]);
        p.mat();
        strip(p, 1.85, u, false);
        strip(p, -2.95, u, true);
        p.label('plain counting', -4.2, 0.55, 'danger', 'down');
        p.label('Gray code', -4.4, -4.15, 'goal', 'down');
      },
    },
    {
      say: 'With a disc in every joint, a humanoid knows its pose the moment it wakes, and stands up. In the game, see where it thinks its arm is.',
      alt: 'A robot sits crumpled and dark. Its eyes light up, all its joints flash with a small coded disc, and then it stands up calmly.',
      seconds: 8,
      still: 3.4,
      draw(p, t) {
        const on = t > 1.4, know = ease(t, 1.8, 2.6), up = ease(t, 3.8, 5.8), s = 1.95, y = -4.3;
        const hip = mix(0.9, 1.2, up) * s, foot = (side: number): P => [side * 0.75, y + 0.3];
        const knee = (side: number): P => [side * mix(2.3, 0.85, up), y + mix(1.75, 1.35, up)];
        const chest = y + hip + 1.45, shoulder = (side: number): P => [side * 1.75, chest + 0.75];
        const elbow = (side: number): P => [side * mix(2.75, 2.5, up), chest + mix(-0.55, 0.1, up)], hand = (side: number): P => [side * mix(1.95, 2.65, up), chest + mix(-1.9, -1.35, up)];
        p.floor(y);
        for (const side of [-1, 1]) {
          p.bar([side * 0.75, y + hip], knee(side), 0.62, { fill: 'shell' });
          p.bar(knee(side), foot(side), 0.55, { fill: 'shell' });
          p.box(foot(side)[0] + side * 0.15, y + 0.2, 1.1, 0.4, { fill: 'graphite', round: 0.12 });
        }
        p.box(0, chest, 2.9, 2.5, { fill: 'shell', round: 0.5 });
        p.at(0, chest + 2.3, { turn: -0.25 * (1 - up) }, () => {
          p.box(0, 0, 2.3, 1.75, { fill: 'shell', round: 0.35 });
          p.box(0, 0, 1.75, 1.05, { fill: '#1b2036', round: 0.25, thick: 0 });
          if (on) for (const side of [-0.42, 0.42]) p.line(up > 0.9 ? [[side - 0.2, -0.08], [side, 0.14], [side + 0.2, -0.08]] : [[side, -0.16], [side, 0.16]], '#8ff3ff', { width: 0.2 });
        });
        for (const side of [-1, 1]) {
          p.bar(shoulder(side), elbow(side), 0.6, { fill: 'sky' });
          p.bar(elbow(side), hand(side), 0.55, { fill: 'sky' });
          p.disc(...hand(side), 0.36, { fill: 'mint' });
        }
        for (const [i, joint] of [shoulder(-1), shoulder(1), elbow(-1), elbow(1), [-0.75, y + hip] as P, [0.75, y + hip] as P, knee(-1), knee(1)].entries()) {
          p.disc(...joint, 0.42, { fill: 'graphite' });
          if (know > 0) p.fade(know, () => codeDisc(p, joint[0], joint[1], 0.44, (i * 0.7 + 1) + up, 2));
        }
        p.label(!on ? 'no power' : t < 4.4 ? 'knows all angles' : 'stands up', 3.6, 3.2, !on ? 'danger' : t < 4.4 ? 'signal' : 'goal', 'up');
        tick(p, -4.2, 3.2, t - 6, 0.6);
      },
    },
  ],
  live: { formula: 's = 360 / 2^N', say: ({ exact }) => `The hand may miss the green by {goal:${num(exact, exact % 1 && 1)}°}.` },
  won: ({ N, s }) => `Your last disc had ${num(N)} rings, so one step was {s:${num(s, 1)}°}. In Gray code only one ring changes at a border. That is how a humanoid knows its pose at power-on, before it moves.`,
});
