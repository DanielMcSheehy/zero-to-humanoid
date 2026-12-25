import { clamp, cross, defineLesson, ease, face, mix, num, tick } from '@lesson';
import type { P, Pen } from '@lesson';

// The first puck of the game: metres, seconds, and a magnet that pulls with K / distance².
const START: State = { x: -0.62, y: -0.2, vx: 0.8, vy: 0 }, GATE = 0.6, K = 0.046, MAGNET = [0, 0.06] as const, SOFT = 0.05;
interface State { x: number; y: number; vx: number; vy: number }

function pull(x: number, y: number): [number, number] {
  const dx = MAGNET[0] - x, dy = MAGNET[1] - y, r2 = dx * dx + dy * dy + SOFT * SOFT, k = K / (r2 * Math.sqrt(r2));
  return [k * dx, k * dy];
}

/** One slice, exactly as the robot in the game does it. */
function slice({ x, y, vx, vy }: State, h: number, peek = false): State {
  let [ax, ay] = pull(x, y), ux = vx, uy = vy;
  if (peek) {
    ux += (ax * h) / 2;
    uy += (ay * h) / 2;
    [ax, ay] = pull(x + (vx * h) / 2, y + (vy * h) / 2);
  }
  return { x: x + ux * h, y: y + uy * h, vx: vx + ax * h, vy: vy + ay * h };
}

function walk(h: number, peek = false, from = START): State[] {
  const all = [from];
  while (all[all.length - 1].x < GATE && all.length < 2000) all.push(slice(all[all.length - 1], h, peek));
  return all;
}
/** Height at which a path passes the glove. */
function exit(all: State[]): number {
  const a = all[all.length - 2], b = all[all.length - 1];
  return mix(a.y, b.y, (GATE - a.x) / (b.x - a.x));
}

const FINE = 0.002, LATER = 0.3, TRUE = walk(FINE, true), TIME = (TRUE.length - 1) * FINE;
const real = (s: number) => TRUE[Math.min(TRUE.length - 1, Math.max(0, Math.round(s / FINE)))];

/** The air table from above. `size` is one metre, and x0, y0 is where the picture has its middle. */
interface View { size: number; x0: number; y0: number }
const on = ({ size, x0, y0 }: View, x: number, y: number): [number, number] => [(x - x0) * size, (y - y0) * size];
const TABLE: View = { size: 8, x0: 0.04, y0: -0.03 };

function magnet(p: Pen, view: View): void {
  const [x, y] = on(view, ...MAGNET);
  p.disc(x, y, 0.62, { fill: 'iron' });
  p.disc(x, y, 0.42, { fill: 'rose', thick: 0.04 });
}
const puck = (p: Pen, [x, y]: P, r = 0.34) => p.disc(x, y, r, { fill: 'brass' });
const truth = (p: Pen, view: View, until = TIME, alpha = 1) => p.line(Array.from({ length: 60 }, (_, i): P => { const s = real((until * i) / 59); return on(view, s.x, s.y); }), 'velocity', { width: 0.12, alpha });

function glove(p: Pen, x: number, y: number, mood: 'happy' | 'calm' | 'worried'): void {
  p.box(x + 0.55, y, 0.3, 1.5, { fill: 'sky', round: 0.1 });
  for (const side of [-1, 1]) p.box(x + 0.25, y + side * 0.72, 0.75, 0.22, { fill: 'sky', round: 0.1 });
  face(p, x + 0.62, y + 1.35, 0.95, mood);
}

export default defineLesson({
  symbols: {
    p: { name: 'place', color: 'signal', unit: 'm', digits: 2 },
    p_new: { name: 'new place', color: 'signal', unit: 'm', digits: 2 },
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 2 },
    dt: { name: 'slice', color: 'player', unit: 's', digits: 2, sign: 'Δt' },
    n: { name: 'looks' },
    look: { name: 'one look', color: 'signal', unit: 'ms', times: 1000 },
    think: { name: 'thinking time', color: 'signal', unit: 's', digits: 2 },
  },
  steps: [
    {
      say: 'A robot that wants to catch this puck must know where it will come out. But the {force:pull} is different at every place, so the path keeps bending.',
      alt: 'An air table from above. A puck glides past a magnet. An orange arrow on the puck grows and turns towards the magnet as it passes, and the path bends upwards.',
      seconds: 7,
      still: 3.2,
      draw(p, t) {
        const s = clamp((t - 0.5) / 5) * TIME, now = real(s), [x, y] = on(TABLE, now.x, now.y), [ax, ay] = pull(now.x, now.y);
        p.mat();
        magnet(p, TABLE);
        truth(p, TABLE, Math.max(FINE, s));
        puck(p, [x, y]);
        p.arrow(x, y, ax * 1.9, ay * 1.9, 'force', { width: 0.28 });
        const gx = on(TABLE, GATE, 0)[0], gone = ease(t, 5, 5.5);
        p.fade(1 - gone, () => [-1.5, 0.5, 2.5].forEach((gy) => p.text('?', gx, gy, { size: 1.1, color: 'white' })));
        if (gone > 0) p.label('here!', gx - 0.3, on(TABLE, 0, exit(TRUE))[1], 'velocity', 'up');
      },
    },
    {
      say: 'So cut time into {dt:slices}. In one slice, go straight on at the {v:speed} you have. Then let the {force:pull} turn the speed, and repeat.',
      alt: 'Slow motion of four time slices. In each one the puck moves along its blue speed arrow in a straight line. Then an orange arrow bends the speed arrow for the next slice.',
      seconds: 10,
      still: 5.8,
      formula: 'p_new = p + v * dt',
      twice: 'Twice the {dt:slice}: twice as far in one straight line, before you look at the {force:pull} again.',
      numbers(_, t) {
        const dt = 0.25, all = walk(dt, false, real(LATER)), i = Math.min(3, Math.floor(t / 2.4));
        return { dt, i, p: all[i].x - all[0].x, v: all[i].vx, p_new: all[i + 1].x - all[0].x };
      },
      draw(p, t, { dt, i }) {
        const view: View = { size: 9.6, x0: 0.165, y0: -0.02 }, all = walk(dt, false, real(LATER)), u = t - i * 2.4, a = all[i], b = all[i + 1], go = ease(u, 0.5, 1.3), bend = ease(u, 1.5, 2.1);
        const spot = (s: State) => on(view, s.x, s.y), from = spot(a), to = spot(b), here: [number, number] = [mix(from[0], to[0], go), mix(from[1], to[1], go)];
        p.mat();
        magnet(p, view);
        // A ruler along the table: places to the right of the start.
        const floor = -4.1;
        const zero = spot(all[0])[0];
        p.bar([zero, floor], [zero + 1.08 * view.size, floor], 0.26, { fill: 'white', thick: 0.04 });
        for (let k = 0; k <= 5; k++) p.text((k * 0.2).toFixed(1), zero + k * 0.2 * view.size, floor - 0.46, { size: 0.4, color: 'white' });
        p.line([[here[0], floor], here], 'signal', { width: 0.06, dash: true });
        for (let k = 0; k <= i; k++) {
          if (k > 0) p.line([spot(all[k - 1]), spot(all[k])], 'signal', { width: 0.12 });
          p.disc(...spot(all[k]), 0.16, { fill: 'signal', thick: 0.02 });
        }
        p.line([from, here], 'signal', { width: 0.12 });
        puck(p, here);
        // The speed arrow is as long as the way of one slice.
        const v = view.size * dt, [ax, ay] = pull(a.x, a.y), vx = a.vx * v, vy = a.vy * v, fx = ax * dt * v, fy = ay * dt * v;
        if (go < 1) p.arrow(...from, vx, vy, 'velocity', { width: 0.26, alpha: go > 0 ? 0.5 : 1 });
        else {
          p.arrow(...here, vx, vy, 'velocity', { width: 0.26, alpha: bend > 0 ? 0.3 : 1 });
          if (bend > 0) p.arrow(...here, vx + fx * bend, vy + fy * bend, 'velocity', { width: 0.26 });
          p.arrow(here[0] + vx, here[1] + vy, fx, fy, 'force', { width: 0.22 });
        }
        p.label(`slice ${i + 1}: ${num(dt, 2)} s`, -3.4, 4.2, 'player', 'down');
      },
    },
    {
      say: 'Big {dt:slices} cut the corner, because the pull changes in between and nobody looks. Small slices follow the bend, but need more looks.',
      alt: 'The blue line is the real path, the dark beads are the forecast. With big slices the forecast ends far from the real path. A yellow knob makes the slices smaller, and the two come together.',
      seconds: 5,
      still: 3.5,
      drag: { dt: { label: 'Time slice', min: 0.02, max: 0.4, value: 0.4, step: 0.01, at: ({ dt }) => on(TABLE, START.x + START.vx * dt, START.y) } },
      draw(p, t, { dt }) {
        const all = walk(dt), y = exit(all), off = Math.abs(y - exit(TRUE)) * 100, spots = all.map((s) => on(TABLE, s.x, s.y)), end: P = on(TABLE, GATE, y), s = real(clamp((t - 0.3) / 3.4) * TIME);
        p.mat();
        magnet(p, TABLE);
        truth(p, TABLE);
        p.line([...spots.slice(0, -1), end], 'signal', { width: 0.1 });
        for (const spot of spots.slice(0, -1)) p.disc(...spot, dt < 0.05 ? 0.1 : 0.17, { fill: 'signal', thick: 0.02 });
        glove(p, end[0] - 0.1, end[1], off < 4 ? 'happy' : 'worried');
        puck(p, on(TABLE, s.x, s.y));
        p.label(`${all.length - 1} looks`, -3.6, -3.6, 'signal', 'down');
        p.label(off < 0.5 ? 'less than 1 cm off' : `${num(off)} cm off`, 3.4, -3.6, off < 4 ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'It helps to {goal:peek halfway}: see how fast you will be there, go back, and take that speed for the whole {dt:slice}. That is far more exact.',
      alt: 'One slice, enlarged. Going straight ends far below the real curve. The robot walks half of the way, reads the steeper speed arrow there, carries it back to the start, and lands on the curve.',
      seconds: 9,
      still: 8.4,
      draw(p, t) {
        // One slice under a steady pull: the real path is a parabola from `from` to `to`.
        const from: P = [-4.9, -2.7], wide = 8.2, rise = 4.6, to: P = [from[0] + wide, from[1] + rise], half: P = [from[0] + wide / 2, from[1]];
        const plain = ease(t, 0.6, 1.5), old = ease(t, 2.3, 2.7), go = ease(t, 2.7, 3.5), read = ease(t, 3.8, 4.4), back = ease(t, 5, 6), full = ease(t, 6.2, 7);
        p.mat();
        p.line(Array.from({ length: 41 }, (_, i): P => [from[0] + (wide * i) / 40, from[1] + rise * (i / 40) ** 2]), 'velocity', { width: 0.15 });
        p.label('real path', ...to, 'velocity', 'up');
        if (plain > 0) p.arrow(...from, wide * plain, 0, 'signal', { width: 0.26, alpha: 1 - 0.65 * old });
        if (plain === 1) p.label('straight on', to[0], from[1] - 0.2, 'danger', 'down');
        if (go > 0) {
          p.disc(mix(from[0], half[0], go), half[1], 0.24, { fill: 'goal', thick: 0.04 });
          // The pull has turned the speed by then.
          if (read > 0 && back < 0.5) p.arrow(half[0] + wide / 2, half[1], 0, (rise / 2) * read, 'force', { width: 0.24 });
          if (back === 0) p.label(read > 0 ? 'speed here' : 'halfway', half[0], half[1] - 0.2, 'goal', 'down');
        }
        const long = (1 + full) / 2;
        if (read > 0) p.arrow(mix(half[0], from[0], back), from[1], wide * long, rise * long * read, 'goal', { width: 0.28 });
        if (full === 1) p.label('peek halfway', from[0] + wide * 0.45, from[1] + rise * 0.5 + 0.3, 'goal', 'up');
        puck(p, from);
      },
    },
    {
      say: 'Every simulator steps into the future like this. But each look takes time, and in the game the puck is already on its way.',
      alt: 'A puck glides along a line to a robot glove. Below, a bar fills with looks. With tiny slices the puck arrives before the robot is done. With bigger slices the robot is ready in time.',
      seconds: 10,
      still: 9.2,
      formula: 'n * look = think',
      twice: 'Half the {dt:slice}: twice the {n:looks}, so twice the {think:thinking time}.',
      numbers: (_, t) => {
        const n = t < 5 ? Math.ceil(TIME / 0.01) : Math.ceil(TIME / 0.04);
        return { n, look: 0.02, think: n * 0.02 };
      },
      draw(p, t, { n, look, think }) {
        const u = t < 5 ? t : t - 5, s = clamp((u - 0.4) / 2.6) * TIME, from = -5.1, wide = 9.4, gone = s / TIME, late = think > TIME, over = u > 3;
        const x = from + wide * gone, done = Math.min(n, Math.floor(s / look)), W = 10.8;
        p.floor(0.4);
        p.line([[from, 0.75], [from + wide, 0.75]], 'white', { width: 0.1 });
        glove(p, from + wide - 0.1, late ? 1.9 : mix(1.9, 0.9, ease(s, think, think + 0.2)), over ? (late ? 'worried' : 'happy') : 'calm');
        puck(p, [late || !over ? x + (over ? Math.min(0.7, (u - 3) * 2) : 0) : x, 0.76]);
        p.label(`the puck needs ${num(TIME, 1)} s`, -2.2, 1.6, 'velocity', 'up');
        // One box for every look. The finished ones are filled.
        const per = late ? 31 : 13, rows = Math.ceil(n / per), w = W / per, h = 3.1 / rows;
        p.box(0, -2.5, W + 0.5, 3.6, { fill: 'white', round: 0.2 });
        for (let i = 0; i < n; i++) p.box(-W / 2 + ((i % per) + 0.5) * w, -0.95 - (Math.floor(i / per) + 0.5) * h, w * 0.84, h * 0.84, { fill: i < done ? 'signal' : '#d5d8e6', round: 0.06, thick: 0 });
        p.label(`${late ? 'tiny' : 'bigger'} slices: ${n} looks`, -2.8, -4.4, 'signal', 'down');
        if (over && late) cross(p, 0, -2.5, u - 3, 0.8);
        if (!late) tick(p, 0, -2.5, (s - think) * 3, 0.8);
      },
    },
  ],
  live: { formula: 'n * look = think', say: ({ flight }) => `The puck is there after {velocity:${num(flight, 2)} s}.` },
  won: ({ sharp, slow, n, think, flight }) => `Slices of ${num(1000 * sharp)} ms followed the sharp bend. With slow looks you took ${num(1000 * slow)} ms: ${num(n)} looks in {think:${num(think, 1)} s}, and the puck needed {velocity:${num(flight, 1)} s}.`,
});
