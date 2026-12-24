import { clamp, DEG, defineLesson, during, head, mix, num, robot, track } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

const SOUND = 343, GAP = 0.2; // m/s, metres between left and right, as in the game
const M = 20; // units of the picture for one metre

/** How bright an ear is, `t` seconds after the sound reached it. */
const flash = (t: number) => (t < 0 ? 0 : Math.exp(-t * 2.2));
function mic(p: Pen, x: number, y: number, color: Paint, lit: number, r = 0.42): void {
  if (lit > 0.05) p.fade(lit * 0.5, () => p.disc(x, y, r * 1.9, { fill: color, thick: 0 }));
  p.disc(x, y, r, { fill: color });
  p.disc(x, y, r * 0.55, { fill: lit > 0.3 ? 'white' : 'graphite', thick: 0 });
}
/** The loudspeaker box of the game, from above. It looks towards the robot. */
function speaker(p: Pen, x: number, y: number, towards: P, size = 1): void {
  p.at(x, y, { turn: Math.atan2(towards[1] - y, towards[0] - x), scale: size }, () => {
    p.box(0, 0, 1.1, 1.1, { fill: 'card', round: 0.1 });
    p.box(0.52, 0, 0.18, 0.8, { fill: 'graphite', round: 0.06, thick: 0.03 });
  });
}
/** One line of the recorder: flat, then a bump `at` units after its start. */
function trace(p: Pen, x: number, y: number, w: number, at: number, until: number, color: Paint): void {
  const points: P[] = [];
  for (let a = 0; a <= Math.min(w, until); a += 0.05) points.push([x + a, y + 0.42 * Math.exp(-(((a - at) / 0.3) ** 2)) * Math.cos((a - at) * 9)]);
  p.line(points, color, { width: 0.1 });
}

export default defineLesson({
  symbols: {
    s: { name: 'extra way', color: 'danger', unit: 'cm', digits: 1, times: 100 },
    d: { name: 'gap of the ears', color: 'signal', unit: 'cm', times: 100 },
    a: { name: 'angle', color: 'player', unit: '°', times: 1 / DEG, sign: 'θ' },
    c: { name: 'speed of sound', unit: 'm/s' },
    t: { name: 'delay', color: 'goal', unit: 'ms', digits: 2, times: 1000 },
  },
  steps: [
    {
      say: 'Eyes shut, and still you know where a voice comes from. The sound reaches one ear a moment {t:earlier}.',
      alt: 'A robot head with closed eyes. Rings of sound come from the left. The left ear lights up first, then the right one.',
      seconds: 6, still: 3.35,
      draw(p, t) {
        const x = 1, y = -0.5, from: P = [-5.2, 1], r = 2.9 * (t - 0.5), reach = (side: number) => Math.hypot(x + side * 2.25 - from[0], y - from[1]) / 2.9 + 0.5;
        const left = reach(-1), right = reach(1);
        p.floor(-3.6);
        for (let i = 0; i < 4; i++) if (r > i * 0.5) p.bleed(() => p.arc(...from, r - i * 0.5, -75 * DEG, 65 * DEG, 'signal', { width: 0.13, alpha: 0.75 - i * 0.18 }));
        p.box(x, -2.9, 1.3, 1.6, { fill: 'graphite', round: 0.2 });
        head(p, x, y, 3.2, 'calm');
        // Eyes shut
        p.box(x, y, 3.14, 1.94, { fill: '#1b2036', round: 0.5, thick: 0 });
        for (const s of [-1, 1]) p.line([[x + s * 0.72 - 0.36, y + 0.06], [x + s * 0.72, y - 0.1], [x + s * 0.72 + 0.36, y + 0.06]], '#8ff3ff', { width: 0.18 });
        for (const [s, at] of [[-1, left], [1, right]] as const) mic(p, x + s * 2.25, y, s < 0 ? 'electric' : 'velocity', flash(t - at), 0.5);
        p.box(from[0] + 0.1, from[1], 0.9, 1.5, { fill: 'card', round: 0.12 });
        p.disc(from[0] + 0.3, from[1], 0.32, { fill: 'graphite', thick: 0.03 });
        if (t > left) p.label('first', x - 2.5, y + 1, 'electric', 'up');
        if (t > right) p.label('0.6 ms later', x + 2.4, y + 1, 'velocity', 'up');
      },
    },
    {
      say: 'From above, very slowly. The near ear has it. To the far one, the sound still has an {s:extra way} to go: that takes {t:time}.',
      alt: 'From above: a ring of sound grows from a loudspeaker. It touches the right microphone first. A red line shows the way still to go to the left one.',
      seconds: 7, still: 6.4,
      numbers: () => { const s = Math.hypot(5.6, 3.1) - Math.hypot(1.6, 3.1); return { s: s / M, c: SOUND, t: s / M / SOUND }; },
      formula: 's = c * t',
      draw(p, t, { s, t: delay }) {
        const y = 0.2, from: P = [3.6, y + 3.1], L: P = [-2, y], R: P = [2, y], near = Math.hypot(1.6, 3.1), far = near + s * M, speed = 1.5, r = Math.max(0, t - 0.4) * speed;
        p.mat();
        for (let i = 0; i < 3; i++) if (r > i * 0.4 && r < 9) p.bleed(() => p.arc(...from, r - i * 0.4, 150 * DEG, 285 * DEG, 'signal', { width: 0.12, alpha: 0.9 - i * 0.3 }));
        p.bar(L, R, 0.2, { fill: 'steel' });
        // What is left of the way when the near ear has heard it
        const ux = (from[0] - L[0]) / far, uy = (from[1] - L[1]) / far, k = clamp((r - near) / (far - near));
        p.line([from, R], 'white', { width: 0.05, dash: true });
        p.line([from, L], 'white', { width: 0.05, dash: true });
        if (r > near) p.line([[L[0] + ux * s * M, L[1] + uy * s * M], [L[0] + ux * s * M * (1 - k), L[1] + uy * s * M * (1 - k)]], 'danger', { width: 0.24 });
        speaker(p, ...from, [0, y]);
        const heard = (way: number) => flash((r - way) / speed);
        mic(p, ...L, 'electric', heard(far));
        mic(p, ...R, 'velocity', heard(near));
        if (r > near) p.label(`${num(s * 100 * k, 1)} cm extra`, -1, y + 1.5, 'danger', 'up');
        // The recorder
        p.box(0, -2.95, 11.5, 2.9, { fill: 'white', round: 0.25 });
        const x0 = -5.4, px = 1.6; // units for one unit of way
        trace(p, x0, -2.05, 10.8, (near - 1.9) * px, (r - 1.9) * px, 'velocity');
        trace(p, x0, -3.65, 10.8, (far - 1.9) * px, (r - 1.9) * px, 'electric');
        if (r > far + 0.2) p.measure([x0 + (near - 1.9) * px, -2.8], [x0 + (far - 1.9) * px, -2.8], `${num(delay * 1000, 2)} ms`, 'goal');
      },
    },
    {
      say: 'Walk the voice around. Straight ahead, both ears hear it together. The more to the {a:side}, the longer the {s:extra way}.',
      alt: 'A voice that can be moved from straight ahead to the side. A right triangle on the two ears shows the extra way to the far ear.',
      seconds: 4, still: 1,
      drag: { a: { label: 'Voice', min: 0, max: 90 * DEG, value: 12 * DEG, step: 3 * DEG, at: ({ a }) => [4.9 * Math.sin(a), -2.1 + 5.4 * Math.cos(a)] } },
      numbers: ({ a }) => ({ a, d: GAP, s: GAP * Math.sin(a), t: (GAP * Math.sin(a)) / SOUND }),
      formula: 's = d * sin(a)',
      twice: 'Ears twice as far {d:apart}: twice the {s:extra way}, so the angle is easier to hear.',
      draw(p, t, { a, s, t: delay }) {
        const y = -2.1, half = 2.4, L: P = [-half, y], R: P = [half, y], ux = Math.sin(a), uy = Math.cos(a), way = 2 * half * ux, foot: P = [L[0] + ux * way, L[1] + uy * way];
        p.mat();
        // Wave fronts: straight lines across the way of the sound, drawn between the voice and the ears
        for (let i = 0; i < 6; i++) {
          const far = 4.4 - ((t * 1.2 + i * 0.8) % 4.8), wide = 1.1;
          if (far > 0.6) p.line([[ux * far - uy * wide, y + uy * far + ux * wide], [ux * far + uy * wide, y + uy * far - ux * wide]], 'signal', { width: 0.09, alpha: 0.4 });
        }
        p.line([[0, y], [0, y + 5]], 'white', { width: 0.06, dash: true });
        p.arc(0, y, 1.5, 90 * DEG - a, 90 * DEG, 'player', { width: 0.14 });
        p.bar(L, R, 0.2, { fill: 'steel' });
        // The front that touches the near ear, and what is left to the far one
        p.line([R, foot], 'signal', { width: 0.1, dash: true });
        if (way > 0.15) p.line([L, foot], 'danger', { width: 0.26 });
        mic(p, ...L, 'electric', 0, 0.45);
        mic(p, ...R, 'velocity', 0.6, 0.45);
        p.label(`${num(s * 100, 1)} cm = ${num(delay * 1000, 2)} ms`, mix(L[0], foot[0], 0.5) - 0.2, mix(L[1], foot[1], 0.5) + 0.3, 'danger', way > 1 ? 'up' : 'left');
        p.measure([L[0], y - 1], [R[0], y - 1], '20 cm', 'signal', { side: 'down' });
        p.label(`${num(a / DEG)}°`, 0.75 * Math.sin(a / 2) * 2.4, y + 1.6, 'signal', 'up');
      },
    },
    {
      say: 'One trap: a voice {signal:in front} and one {danger:behind} give two ears the same delay. A {energy:third ear} at the back tells them apart.',
      alt: 'A voice in front and a voice behind reach the left and right ear with the same delay. The pink rear ear hears the front one last and the rear one first.',
      seconds: 10, still: 8.6,
      draw(p, t) {
        const y = 0.3, back = t >= 5, s = back ? t - 5 : t, L: P = [-2.4, y], R: P = [-0.4, y], B: P = [-1.4, y - 1.2], spots: P[] = [[0.6, y + 3.4], [0.6, y - 3.4]], from = spots[back ? 1 : 0], r = Math.max(0, s - 0.3) * 1.9;
        const ways = [L, R, B].map(([a, b]) => Math.hypot(from[0] - a, from[1] - b)), colors = ['electric', 'velocity', 'energy'] as const;
        p.mat();
        for (let i = 0; i < 3; i++) if (r > i * 0.35 && r < 6) p.bleed(() => p.arc(...from, r - i * 0.35, 0, 360 * DEG, 'signal', { width: 0.1, alpha: 0.8 - i * 0.25 }));
        p.fade(back ? 0.35 : 1, () => speaker(p, ...spots[0], [-1.4, y], 0.95));
        p.fade(back ? 1 : 0.35, () => speaker(p, ...spots[1], [-1.4, y], 0.95));
        p.disc(-1.4, y - 0.2, 0.75, { fill: 'shell' });
        p.shape([[-1.65, y + 0.5], [-1.4, y + 0.95], [-1.15, y + 0.5]], { fill: 'graphite', round: 0.05, thick: 0.04 });
        [L, R, B].forEach((at, i) => mic(p, ...at, colors[i], flash((r - ways[i]) / 1.9), 0.36));
        p.label(back ? 'behind' : 'in front', from[0] - 0.7, from[1], back ? 'danger' : 'signal', 'left');
        // Recorder on the right, one line for each ear
        p.box(3.85, y - 0.1, 3.7, 5.4, { fill: 'white', round: 0.25 });
        const scale = 1.05, zero = 2.1;
        [2.1, 0.1, -1.5].forEach((h, i) => trace(p, 2.2, y + h, 3.3, (ways[i] - zero) * scale, (r - zero) * scale, colors[i]));
        const pick = Math.min(ways[0], ways[1]), done = r > 5.6;
        p.fade(during(r, ways[0], 60, 0.4), () => p.line([ways[1], ways[0]].map((w): P => [2.2 + (w - zero) * scale, y + 0.85]), 'goal', { width: 0.12 }));
        if (r > ways[0]) p.label('same delay', 3.9, y + 0.8, 'goal', 'up');
        if (done) p.label(ways[2] < pick ? 'rear first' : 'rear last', 3.9, y - 2.2, 'energy', 'down');
      },
    },
    {
      say: 'So a robot can turn to whoever speaks. In the game, three ears hear one chirp. Which of the eight boxes was it?',
      alt: 'A robot stands between two smaller robots. Whoever speaks sends out rings, and the robot in the middle turns its face to them.',
      seconds: 8, still: 2.6,
      draw(p, t) {
        const road = -3.6, right = t > 0.6 && t < 4.3, look = track(t, [[1.1, -1], [2, 1], [5, 1], [5.9, -1], [8, -1]]);
        p.floor(road);
        for (const side of [-1, 1]) {
          const speaks = (side > 0) === right, x = side * 4.5, s = side > 0 ? t - 0.6 : t > 4.3 ? t - 4.3 : t + 3.7, mouth: P = [x - side * 0.7, road + 2.4];
          robot(p, x, road, { size: 2.9, mood: speaks ? 'happy' : 'calm', look: -side * 0.7, ...(speaks ? { [side > 0 ? 'left' : 'right']: [x - side * 1.1, road + 2.5 + 0.25 * Math.sin(t * 7)] as P } : {}) });
          if (speaks) for (let i = 0; i < 3; i++) {
            const r = ((s * 1.6 + i * 0.9) % 2.7) + 0.1, mid = side > 0 ? Math.PI : 0;
            p.arc(...mouth, r, mid - 0.55, mid + 0.55, 'signal', { width: 0.12, alpha: 1 - r / 2.9 });
          }
          if (speaks) p.label('Over here!', x, road + 3.5, 'signal', 'up');
        }
        robot(p, 0, road, { size: 5.4, mood: 'calm', look });
        const [first, second] = right ? ['velocity', 'electric'] as const : ['electric', 'velocity'] as const, beat = ((right ? t - 0.6 : t + 3.7) * 1.6) % 2.7;
        // The viewer sees its face, so its right ear is on the left of the picture; the ears here are marked by side of the picture.
        const lit = (after: number) => flash(Math.max(0, beat - after) * 1.6) * (beat > after ? 1 : 0);
        mic(p, right ? 1.08 : -1.08, road + 4.15, first, lit(0.3), 0.26);
        mic(p, right ? -1.08 : 1.08, road + 4.15, second, lit(1), 0.26);
      },
    },
  ],
  live: { formula: 's = c * t' },
  won: ({ s, t, side, rear, turned }) => `${side === 0 ? 'At last left and right heard it together' : `At last the ${side > 0 ? 'left' : 'right'} ear was first by {t:${num(t * 1000, 2)} ms}, {s:${num(s * 100)} cm} of 20`}, and the rear ear came ${rear < -0.1 ? 'first' : rear > 0.1 ? 'last' : 'in between'}. Only the box at ${num(Math.abs(turned))}°${turned === 0 || Math.abs(turned) === 180 ? '' : ` to the ${turned > 0 ? 'right' : 'left'}`} fits.`,
});
