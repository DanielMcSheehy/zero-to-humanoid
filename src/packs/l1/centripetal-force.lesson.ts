import { clamp, cross, DEG, defineLesson, ease, face, mix, num, TAU } from '@lesson';
import type { P, Pen } from '@lesson';

const KG = 2, ROPE = 1; // the robot of the game, on a longer rope than there (m)
const polar = (r: number, a: number): P => [r * Math.cos(a), r * Math.sin(a)];

/** The skating robot from above: its hat, and its face so that you know it. */
function skater(p: Pen, x: number, y: number, mood: 'happy' | 'calm' | 'worried' | 'dizzy' = 'calm', size = 1): void {
  p.disc(x, y, 0.62 * size, { fill: 'sky' });
  p.disc(x, y, 0.5 * size, { fill: 'shell', thick: 0.04 });
  face(p, x, y, 0.82 * size, mood);
}
function pole(p: Pen, x: number, y: number): void {
  p.disc(x, y, 0.34, { fill: 'iron' });
  p.disc(x, y, 0.15, { fill: 'brass', thick: 0.04 });
}
/** The rover from above, driving along `turn`. */
function buggy(p: Pen, x: number, y: number, turn: number): void {
  p.at(x, y, { turn, scale: 1.3 }, () => {
    for (const [a, b] of [[-0.45, -0.5], [-0.45, 0.5], [0.45, -0.5], [0.45, 0.5]]) p.box(a, b, 0.5, 0.26, { fill: 'rubber', round: 0.08 });
    p.box(0, 0, 1.6, 0.86, { fill: 'shell', round: 0.2 });
    p.box(0.3, 0, 0.5, 0.62, { fill: '#1b2036', round: 0.12, thick: 0 });
    for (const side of [-0.15, 0.15]) p.disc(0.38, side, 0.07, { fill: '#8ff3ff', thick: 0 });
  });
}

export default defineLesson({
  symbols: {
    F: { name: 'rope pull', color: 'force', unit: 'N', digits: 1 },
    m: { name: 'mass', unit: 'kg' },
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 2 },
    r: { name: 'radius', color: 'signal', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'In a bend, a robot that is too fast slides off the road. A rope shows why: cut it, and the skater does not fly outwards but {v:straight on}.',
      alt: 'Seen from above, a robot circles a pole on a rope. The rope is cut. A dashed line outwards gets a red cross. The robot leaves along the blue arrow, straight on.',
      seconds: 7,
      still: 5,
      draw(p, t) {
        // One turn and a bit, cut exactly on the right: outwards is to the right, straight on is up.
        const R = 2.9, c: P = [-2.3, -1.3], cut = 3.4, speed = 5.2, a = Math.min(0, t - cut) * (speed / R), gone = Math.max(0, t - cut) * speed * 0.42;
        const [dx, dy] = polar(R, a), x = c[0] + dx, y = c[1] + dy + gone;
        p.mat();
        p.arc(...c, R, 0, TAU, 'white', { width: 0.12, alpha: 0.7 });
        if (t > cut) {
          const k = ease(t, cut, cut + 0.5);
          p.fade(k, () => {
            p.line([[c[0] + R + 0.7, c[1]], [4.5, c[1]]], 'danger', { width: 0.1, dash: true });
            cross(p, 5, c[1], t - cut - 0.4, 0.5);
            p.label('not outwards', 3.4, c[1] - 0.2, 'danger', 'down');
            p.line([[c[0] + R, c[1]], [c[0] + R, 4.6]], 'white', { width: 0.1, dash: true });
          });
          p.line([c, [c[0] + 1.3, c[1] - 0.25], [c[0] + 1.9, c[1] - 0.8]], 'graphite', { width: 0.1 });
        } else p.line([c, [x, y]], 'graphite', { width: 0.1 });
        pole(p, ...c);
        if (y < 4.3) {
          const go = a + 90 * DEG;
          if (y < 2.6) p.arrow(x, y, ...polar(2.1, go), 'velocity', { width: 0.3 });
          skater(p, x, y, t > cut ? 'worried' : 'happy', 1.15);
        } else p.bleed(() => skater(p, x, y, 'worried', 1.15));
        if (t > cut + 0.5) p.label('straight on', c[0] + R, 1.6, 'velocity', 'left');
      },
    },
    {
      say: 'By itself the skater would go {v:straight on}. The rope keeps pulling it {F:inwards}, and the two together make the circle.',
      alt: 'The circle is built in ten strides. In each one a blue arrow goes straight on and leaves the circle, and an orange arrow pulls the robot back to it.',
      seconds: 11,
      still: 2.75,
      draw(p, t) {
        const R = 3.45, n = 10, turn = TAU / n, out = R / Math.cos(turn), now = Math.min(t, n - 0.001), i = Math.floor(now), k = now - i;
        const spot = (j: number) => polar(R, j * turn - 90 * DEG), far = (j: number) => polar(out, (j + 1) * turn - 90 * DEG);
        p.mat();
        p.arc(0, 0, R, 0, TAU, 'white', { width: 0.12, alpha: 0.7 });
        for (let j = 0; j <= i; j++) {
          const [a, b, c] = [spot(j), far(j), spot(j + 1)], go = j < i ? 1 : ease(k, 0, 0.55), back = j < i ? 1 : ease(k, 0.55, 0.95), alpha = j < i ? 0.45 : 1;
          p.arrow(...a, (b[0] - a[0]) * go, (b[1] - a[1]) * go, 'velocity', { width: 0.24, alpha });
          p.arrow(...b, (c[0] - b[0]) * back, (c[1] - b[1]) * back, 'force', { width: 0.24, alpha });
        }
        const a = spot(i), b = far(i), c = spot(i + 1), go = ease(k, 0, 0.55), back = ease(k, 0.55, 0.95), x = mix(mix(a[0], b[0], go), c[0], back), y = mix(mix(a[1], b[1], go), c[1], back);
        p.line([[0, 0], [x, y]], 'graphite', { width: 0.1 });
        pole(p, 0, 0);
        skater(p, x, y, 'calm', 0.95);
        p.label('straight on', -0.2, 1.6, 'velocity', 'up');
        p.label('pulled in', -0.2, -1.1, 'force', 'down');
      },
    },
    {
      say: 'Drag the tip of the blue arrow to skate {v:faster} on the same circle. The {F:pull} grows much faster than the speed.',
      alt: 'A robot on a circle of one metre. A yellow knob stretches its blue speed arrow. The orange rope pull towards the pole grows much faster than the blue arrow.',
      seconds: 6,
      drag: { v: { label: 'Speed', min: 0.4, max: 1.6, value: 0.5, step: 0.1, unit: 'm/s', digits: 1, at: ({ v }) => [-3.6 + 5.4 * v, -3.4] } },
      numbers: ({ v }) => ({ m: KG, r: ROPE, F: (KG * v * v) / ROPE }),
      draw(p, t, { v, F }) {
        const x = -3.6, y = -3.4, R = 6.6, unit = 1.12;
        p.mat();
        p.bleed(() => {
          p.arc(x, y + R, R, 0, TAU, 'white', { width: 0.12, alpha: 0.7 });
          // Dots run along the circle as fast as the robot skates.
          for (let i = 0; i < 24; i++) p.disc(...((a: number): P => [x + R * Math.cos(a), y + R + R * Math.sin(a)])((i / 24) * TAU + (v * t) / ROPE - 90 * DEG), 0.13, { fill: 'white', thick: 0.02 });
          p.line([[x, y], [x, y + R]], 'graphite', { width: 0.1 });
        });
        pole(p, x, y + R);
        p.line([[x, y], [5.9, y]], 'white', { width: 0.1, dash: true });
        p.arrow(x, y, 5.4 * v, 0, 'velocity', { width: 0.36 });
        p.arrow(x, y, 0, unit * F, 'force', { width: 0.36 });
        skater(p, x, y, v > 1.2 ? 'worried' : 'calm', 1.15);
        p.label(`${num(v, 1)} m/s`, x + 5.4 * v * 0.6 + 0.4, y - 0.1, 'velocity', 'down');
        p.label(`${num(F, 1)} N`, x + 0.2, y + Math.max(1.3, unit * F * 0.6), 'force', 'right');
        // The pull for every speed: what the player draws by dragging.
        const g0: P = [1.1, -0.6], w = 3.9, h = 4.4, on = (s: number): P => [g0[0] + (w * s) / 1.7, g0[1] + (h * 2 * s * s) / 5.8];
        p.box(g0[0] + w / 2, g0[1] + h / 2, w + 0.8, h + 0.8, { fill: 'white', round: 0.2 });
        p.line([[g0[0], g0[1] + h], g0, [g0[0] + w, g0[1]]], '#8d97ad', { width: 0.06 });
        p.line(Array.from({ length: 41 }, (_, i) => on((v * i) / 40)), 'force', { width: 0.16 });
        p.disc(...on(v), 0.2, { fill: 'force', thick: 0.03 });
        p.text('speed', g0[0] + w, g0[1] + 0.35, { size: 0.42, color: '#566080', align: 'right' });
        p.text('pull', g0[0] + 0.2, g0[1] + h - 0.1, { size: 0.42, color: '#566080', align: 'left' });
      },
    },
    {
      say: 'At twice the speed, the {v:arrow} is twice as long and also swings round twice as fast. So its tip travels {F:4 times} as far.',
      alt: 'Two robots on the same circle, one twice as fast. Below, their speed arrows turn for one second. The tip of the long arrow draws an orange arc four times as long.',
      seconds: 9,
      still: 8.5,
      formula: 'F = m * v^2 / r',
      twice: 'Twice the {v:speed}: four times the {F:pull}. Twice the {r:radius}: half the pull.',
      numbers(_, t) {
        const v = t < 4 ? 0.8 : 1.6;
        return { m: KG, r: ROPE, v, F: (KG * v * v) / ROPE };
      },
      draw(p, t) {
        p.mat();
        for (const [x, v, from] of [[-3.7, 0.8, 0.6], [1.9, 1.6, 4.3]] as const) {
          const time = clamp((t - from) / 2.8), swept = (v * time) / ROPE, on = t >= from - 0.3, R = 1.7, y = 2.75, long = v * 2.6, tail: P = [x - (v > 1 ? 0.7 : 0.4), -4.3];
          p.fade(on ? 1 : 0.35, () => {
            const [dx, dy] = polar(R, swept - 90 * DEG);
            p.arc(x, y, R, 0, TAU, 'white', { width: 0.12, alpha: 0.7 });
            p.line([[x, y], [x + dx, y + dy]], 'graphite', { width: 0.1 });
            pole(p, x, y);
            p.measure([x, y], [x, y + R], '1 m', 'signal', { side: 'left' });
            p.arrow(x + dx, y + dy, ...polar(v * 1.5, swept), 'velocity', { width: 0.24 });
            skater(p, x + dx, y + dy, 'calm', 0.75);
            p.arrow(...tail, long, 0, 'velocity', { width: 0.26, alpha: 0.35 });
            if (swept > 0.02) p.twist(...tail, long, 0, swept, 'force', { width: 0.24 });
            p.arrow(...tail, ...polar(long - 0.1, swept), 'velocity', { width: 0.26 });
            p.disc(...tail, 0.16, { fill: 'graphite' });
          });
          if (time >= 1) p.label(v > 1 ? '4 × as far' : '1 ×', tail[0] + long * Math.cos(swept / 2) + (v > 1 ? -0.3 : 0.2), tail[1] + long * Math.sin(swept / 2), 'force', v > 1 ? 'left' : 'right');
        }
      },
    },
    {
      say: 'A rover has no rope. The grip of its tyres pulls it round, and without {F:grip}, on ice, it slides straight on. In the game, you are the grip.',
      alt: 'A rover seen from above drives round a bend, pulled inwards by an orange arrow. Then ice covers the bend. The arrow disappears and the rover slides straight off the road.',
      seconds: 8,
      still: 6.7,
      draw(p, t) {
        // A road that comes from the left and bends up: radius 4 around (-1, 2.2).
        const c: P = [-0.6, 2.2], R = 4, y = c[1] - R, speed = 4, icy = t > 4, s = (icy ? t - 4 : t) * speed - 5.8 - c[0], bend = R * 90 * DEG;
        p.mat();
        const road: P[] = [[-9, y], ...Array.from({ length: 25 }, (_, i): P => { const a = (i / 24 - 1) * 90 * DEG; return [c[0] + R * Math.cos(a), c[1] + R * Math.sin(a)]; }), [c[0] + R, 9]];
        p.bleed(() => {
          p.line(road, '#4a536b', { width: 2 });
          p.line(road, 'white', { width: 0.1, dash: true });
        });
        if (icy) p.fade(0.9 * ease(t, 4, 4.4), () => p.shape(Array.from({ length: 48 }, (_, i): P => { const a = (i / 48) * TAU, r = 1.55 + 0.22 * Math.sin(3 * a + 1); return [c[0] + 1.5 + 1.25 * r * Math.cos(a), y + 0.6 + r * Math.sin(a)]; }), { fill: '#d9f1fb', thick: 0.05 }));
        const slide = icy && s > 0, a = slide ? 0 : clamp(s / R, 0, 90 * DEG);
        const x = c[0] + R * Math.sin(a) + (slide ? s : Math.min(0, s)), up = c[1] - R * Math.cos(a) + (slide ? 0 : Math.max(0, s - bend));
        p.bleed(() => buggy(p, x, up, a));
        if (!slide && s > 0 && s < bend) p.arrow(x, up, ...polar(2, a + 90 * DEG), 'force', { width: 0.32 });
        if (!slide && s > 0 && s < bend) p.label('grip', c[0], c[1] - 0.6, 'force', 'up');
        if (slide) p.label('no grip: straight on', c[0] + 1.2, 1.6, 'velocity', 'up');
      },
    },
  ],
  live: {
    formula: 'F = m * v^2 / r',
    say: ({ free, ring, open }) => (free ? 'Your last lap. Without a {F:pull} it goes straight on.'
      : open ? 'Let go, and it follows the {v:blue arrow}.' : `The circle that this {F:pull} makes. The ring: {r:${num(ring, 2)} m}.`),
  },
  won: ({ v1, F1, v2, F2 }) => `On the same ring, {v:${num(v1, 2)} m/s} needed {F:${num(F1, 1)} N} and {v:${num(v2, 2)} m/s} needed {F:${num(F2, 1)} N}: ${num(v2 / v1, 1)} times the speed, ${num(F2 / F1, 1)} times the pull. The pull grows with the square of the speed.`,
});
