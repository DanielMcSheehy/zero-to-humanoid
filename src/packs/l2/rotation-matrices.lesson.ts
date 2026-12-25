import { DEG, defineLesson, ease, head, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { table } from './learn-l2-arm.ts';

/** The pegs and bars of the letter in the game, in arrow lengths. */
const PEGS: readonly P[] = [[-0.4, -0.8], [-0.4, 0.8], [0.2, 0.8], [0.47, 0.43], [0.2, 0.07], [-0.4, 0.07], [0.47, -0.8]];
const BARS = [[0, 5], [5, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6]] as const;

/** A picture that hangs on two arrows: x lands at a, c and z lands at b, d. `u` is the length of 1. */
interface Sheet { o: P; u: number; a: number; b: number; c: number; d: number }
const on = ({ o, u, a, b, c, d }: Sheet, x: number, z: number): [number, number] => [o[0] + u * (x * a + z * b), o[1] + u * (x * c + z * d)];
const pure = (o: P, u: number, turn: number): Sheet => ({ o, u, a: Math.cos(turn), b: -Math.sin(turn), c: Math.sin(turn), d: Math.cos(turn) });

function paper(p: Pen, s: Sheet, half = 1): void {
  p.area([on(s, -half, -half), on(s, half, -half), on(s, half, half), on(s, -half, half)], 'white', 0.55);
  for (let i = -half; i <= half + 0.01; i += 0.5) {
    p.line([on(s, i, -half), on(s, i, half)], 'white', { width: 0.05 });
    p.line([on(s, -half, i), on(s, half, i)], 'white', { width: 0.05 });
  }
}

function letter(p: Pen, s: Sheet, thick = 0.13): void {
  for (const [i, k] of BARS) p.line([on(s, ...(PEGS[i] as [number, number])), on(s, ...(PEGS[k] as [number, number]))], 'signal', { width: thick * s.u * 0.55 });
  for (const [x, z] of PEGS) p.disc(...on(s, x, z), 0.075 * s.u, { fill: 'sky', thick: 0.05 });
}

/** The two arrows, yellow as in the game. `gap` keeps their names clear of a knob. */
function arrows(p: Pen, s: Sheet, gap = 0.42): void {
  for (const [x, z, name] of [[1, 0, 'x'], [0, 1, 'z']] as const) {
    const [tx, tz] = on(s, x, z), dx = tx - s.o[0], dz = tz - s.o[1], long = Math.hypot(dx, dz);
    p.arrow(...s.o, dx, dz, 'player', { width: 0.26 });
    p.text(name, tx + (gap * dx) / long, tz + (gap * dz) / long, { size: 0.62 });
  }
  p.disc(...s.o, 0.17, { fill: 'graphite', thick: 0.04 });
}

const yellow = () => 'player' as const;

export default defineLesson({
  symbols: {
    turn: { name: 'turn', color: 'signal', unit: '°', times: 1 / DEG },
    r: { name: 'to the right', color: 'goal', digits: 2 }, n_x: { name: 'steps x' }, n_z: { name: 'steps z' },
    a: { name: 'arrow x', color: 'player', digits: 2 }, b: { name: 'arrow z', color: 'player', digits: 2 }, c: { name: 'up', color: 'player', digits: 2 },
    L: { name: 'length', color: 'signal', digits: 2 },
  },
  steps: [
    {
      say: 'If a robot\'s camera hangs crooked, every point it sees has to be turned back. Two {player:arrows} are enough to turn all seven pegs of this R.',
      alt: 'A letter R made of seven pegs turns. Every peg draws an arc of another length. Then two yellow arrows show up that turn along with it.',
      seconds: 8, still: 6.6,
      draw(p, t) {
        const o: P = [0, -0.2], turn = 70 * DEG * (ease(t, 0.8, 3.4) - ease(t, 7.3, 8)), s = pure(o, 3.9, turn), k = ease(t, 3.8, 4.5) - ease(t, 7.2, 7.6);
        p.mat();
        p.fade(0.25, () => letter(p, pure(o, 3.9, 0)));
        for (const [x, z] of PEGS) p.arc(...o, 3.9 * Math.hypot(x, z), Math.atan2(z, x), Math.atan2(z, x) + turn, 'velocity', { width: 0.1, alpha: 1 - 0.75 * k });
        letter(p, s);
        p.fade(k, () => arrows(p, s));
      },
    },
    {
      say: 'The sheet hangs on its two {player:arrows}. Turn it and note where both tips land: those numbers are the columns of the {signal:matrix}.',
      rule: 'How far right the tip of x lands is called the cosine of the turn. How far up is its sine.',
      alt: 'A sheet with the letter R turns with two arrows. A small table next to it shows for each arrow tip how far right and how far up it lands.',
      drag: { turn: { label: 'Turn', min: -180 * DEG, max: 180 * DEG, value: 20 * DEG, step: DEG, at: ({ turn }) => [-2.5 + 2.45 * Math.cos(turn), 2.45 * Math.sin(turn)] } },
      draw(p, t, { turn }) {
        const s = pure([-2.5, 0], 2.45, turn), [tx, tz] = on(s, 1, 0);
        p.mat();
        paper(p, s, 0.95);
        letter(p, s);
        p.line([s.o, [tx, s.o[1]], [tx, tz]], 'signal', { width: 0.08, dash: true, alpha: 0.75 + 0.25 * Math.sin(t * 4) });
        arrows(p, s, 0.75);
        const at = table(p, 3.95, 0, [[s.a, s.b], [s.c, s.d]], { w: 1.4, h: 1.15, size: 0.56, tint: yellow });
        p.text('x', at(0, 0)[0], 1.8, { size: 0.7 });
        p.text('z', at(0, 1)[0], 1.8, { size: 0.7 });
        p.text('right', 2.05, at(0, 0)[1], { size: 0.42, align: 'right' });
        p.text('up', 2.05, at(1, 0)[1], { size: 0.42, align: 'right' });
      },
    },
    {
      say: 'This peg sits 2 steps along x and 1 along z, and it still does after the turn. So walk the same steps along the {player:turned arrows}.',
      alt: 'A path of two steps along x and one step along z leads to a peg. The arrows turn, the path turns with them and leads to the new place of the peg.',
      seconds: 9, still: 8,
      formula: 'r = n_x * a + n_z * b', twice: 'Twice the {n_x:steps along x}: twice the first part. The row below gives "up" in the same way.',
      numbers(_, t) {
        const turn = 30 * DEG * ease(t, 2.6, 4.4);
        return { turn, n_x: 2, n_z: 1, a: Math.cos(turn), b: -Math.sin(turn), r: 2 * Math.cos(turn) - Math.sin(turn) };
      },
      draw(p, t, { turn, a, r }) {
        const s = pure([-3.6, -2.6], 2.35, turn), u = s.u, walk = t < 2.6 ? 3 * ease(t, 0.3, 2.2) : 3 * ease(t, 4.8, 7), [px, pz] = on(s, 2, 1);
        p.mat();
        for (let i = 0; i <= 2; i++) p.line([on(s, i, 0), on(s, i, 1)], 'white', { width: 0.06 });
        for (let i = 0; i <= 1; i++) p.line([on(s, 0, i), on(s, 2, i)], 'white', { width: 0.06 });
        p.arrow(...s.o, u * s.a, u * s.c, 'player', { width: 0.22 });
        p.arrow(...s.o, u * s.b, u * s.d, 'player', { width: 0.22 });
        const steps: P[] = [s.o, on(s, Math.min(2, walk), 0)];
        if (walk > 2) steps.push(on(s, 2, walk - 2));
        p.line(steps, 'signal', { width: 0.16 });
        p.disc(...s.o, 0.17, { fill: 'graphite', thick: 0.04 });
        p.disc(px, pz, 0.34, { fill: 'goal' });
        p.disc(...steps[steps.length - 1], 0.2, { fill: 'signal', thick: 0.05 });
        p.measure([s.o[0], -4.1], [s.o[0] + u * r, -4.1], `${num(r, 2)} right`, 'goal', { side: 'down' });
        table(p, 3.3, 3.1, [[a, -Math.sin(turn)], [Math.sin(turn), a]], { w: 1.4, h: 0.95, tint: (row) => (row === 0 ? 'player' : undefined) });
      },
    },
    {
      say: 'If only one arrow turns, the picture leans. If one gets longer, it is pulled wide. In a pure turn both are {L:1 long} and 90° apart.',
      alt: 'The letter R leans over when only its x arrow turns. It gets too wide when the x arrow is too long. With both arrows of length one at a right angle it is whole.',
      seconds: 10, still: 9,
      formula: 'L = sqrt(a^2 + c^2)',
      numbers(_, t) {
        const turn = 35 * DEG * ease(t, 0.6, 1.8), L = 1 + 0.45 * (ease(t, 4.4, 5.2) - ease(t, 6.6, 7.4));
        return { turn, a: L * Math.cos(turn), c: L * Math.sin(turn), L };
      },
      draw(p, t, { turn, a, c, L }) {
        const other = turn * ease(t, 3.4, 4.2), s: Sheet = { o: [-0.2, -0.4], u: 3, a, c, b: -Math.sin(other), d: Math.cos(other) };
        const leans = turn - other > 3 * DEG, wide = L > 1.03, bad = leans || wide;
        p.mat();
        paper(p, s, 0.9);
        letter(p, s);
        arrows(p, s);
        p.arc(...s.o, 0.9, turn, other + 90 * DEG, leans ? 'danger' : 'goal', { width: 0.12 });
        p.label(`${num(90 + (other - turn) / DEG)}°`, ...on(s, 0.3, 0.42), leans ? 'danger' : 'goal', 'up');
        const [mx, mz] = on(s, 0.55, 0);
        p.label(`x is ${num(L, 2)} long`, mx, mz, wide ? 'danger' : 'signal', 'down');
        if (t > 1.2) p.label(leans ? 'It leans' : wide ? 'Pulled wide' : 'A pure turn', -4.4, 3.9, bad ? 'danger' : 'goal', 'up');
        tick(p, -4.4, 2.7, t - 7.4, 0.6);
      },
    },
    {
      say: 'With such a table, a robot sets every point of a crooked picture straight. In the game, y points away from you and stays 0, 1, 0.',
      alt: 'A camera leans to and fro, and the letter in its picture leans the other way. A table of nine numbers follows, and in the head of the robot the letter stays upright.',
      seconds: 7, still: 2.4,
      draw(p, t) {
        const lean = 30 * DEG * track(t, [[0, 0], [1.6, 1], [3.2, 1], [5, -0.8], [6, -0.8], [7, 0]]);
        p.mat();
        // What the camera sees: when it leans to the left, the world in its picture leans to the right.
        p.box(-3.5, 1.1, 3.9, 3.7, { fill: 'graphite', round: 0.3 });
        p.box(-3.5, 1.1, 3.5, 3.3, { fill: 'white', round: 0.15, thick: 0 });
        letter(p, pure([-3.5, 1.1], 1.6, -lean));
        p.at(-3.5, 3.75, { turn: lean }, () => {
          p.box(0, 0, 1.7, 1, { fill: 'graphite', round: 0.2 });
          p.box(-0.15, 0, 1.1, 0.66, { fill: 'sky', round: 0.08, thick: 0 }); // its back, with the screen
          p.disc(0.62, 0.2, 0.1, { fill: 'rose', thick: 0 });
        });
        p.label('the camera leans', -1.2, 3.9, 'signal', 'right');
        head(p, 3.1, 1.1, 2.9);
        p.box(3.1, 1.13, 2.9, 1.8, { fill: '#1b2036', round: 0.45, thick: 0 });
        p.box(3.1, 1.13, 1.8, 1.62, { fill: 'white', round: 0.15, thick: 0 });
        letter(p, pure([3.1, 1.13], 0.72, 0));
        p.arrow(-1.35, 1.1, 2, 0, 'signal', { width: 0.22 });
        const at = table(p, 0, -2.95, [[Math.cos(lean), 0, -Math.sin(lean)], [0, 1, 0], [Math.sin(lean), 0, Math.cos(lean)]], { w: 1.5, h: 0.85, tint: (_, col) => (col === 1 ? undefined : 'player') });
        for (const [i, name] of ['x', 'y', 'z'].entries()) p.text(name, at(0, i)[0], -1.1, { size: 0.6 });
      },
    },
  ],
  live: { formula: 'L = sqrt(a^2 + c^2)', say: ({ other, angle }) => `z is ${num(other, 2)} long, ${num(angle)}° ahead of x.` },
  won: ({ turn, apart }) => `The last board stood almost upside down. Your column x pointed to {turn:${num(turn / DEG)}°}, column z ${num(apart)}° ahead of it, both 1 long. So the R turned and kept its shape.`,
});
