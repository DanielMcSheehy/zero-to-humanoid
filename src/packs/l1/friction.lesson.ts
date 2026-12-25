import { cross, clamp, defineLesson, during, ease, face, mix, num, robot, sweat, tick, wheel } from '@lesson';
import type { P, Pen } from '@lesson';

const WEIGHT = 12; // N, the climbing robot of the game

/** The climbing robot of the game from the side, nose up, with its wheels on a wall at `x`. */
function climber(p: Pen, x: number, y: number, mood: 'calm' | 'happy' | 'worried', roll = 0): void {
  p.box(x - 1.95, y, 0.4, 2, { fill: 'mint', round: 0.15 });
  p.box(x - 1.15, y, 1.3, 3.1, { fill: 'shell', round: 0.25 });
  for (const side of [-1.05, 1.05]) wheel(p, x - 0.55, y + side, 0.55, roll);
  face(p, x - 1.2, y + 0.15, 0.85, mood, 0.4);
}

// Two rough edges under a magnifying glass, x for every y.
const wallEdge = (y: number) => 1.3 + 0.3 * Math.sin(1.9 * y + 0.4) + 0.17 * Math.sin(5.1 * y + 1) + 0.08 * Math.sin(11 * y);
const tyreEdge = (y: number) => 0.27 * Math.sin(2.7 * y + 2.2) + 0.16 * Math.sin(6.3 * y) + 0.07 * Math.sin(13 * y + 1);

/** How well rubber holds on them: the numbers of the game. */
const WALLS = [{ name: 'brick', mu: 1, fill: 'rose' }, { name: 'wood', mu: 0.6, fill: 'wood' }, { name: 'glass', mu: 0.3, fill: 'sky' }] as const;
const TILE = 0.4; // a wall that is not in the game

export default defineLesson({
  symbols: {
    f_max: { name: 'most grip', color: 'force', unit: 'N' },
    mu: { name: 'grip number', color: 'signal', digits: 2, sign: 'µ' },
    N: { name: 'press', color: 'force', unit: 'N' },
  },
  steps: [
    {
      say: 'Wheels only drive and grippers only hold because of friction. Here it holds up a book. {N:Press} less, and the book slides down the wall.',
      alt: 'A robot presses a book against a wall with one hand. When the orange arrow of its press gets short, the book slides down the wall.',
      seconds: 8, still: 5.4,
      draw(p, t) {
        const press = 1 - 0.75 * ease(t, 2.8, 3.8), slide = 4.1 * ease(t, 3.6, 6.4) ** 1.5, y = 1.7 - slide, floor = -4, wall = 3.4, hand: P = [wall - 0.95, 1.7 - 0.25 * slide];
        p.floor(floor);
        p.bleed(() => p.box(wall + 6, 2, 12, 12, { fill: 'rose', round: 0 }));
        p.box(wall - 0.36, y, 0.6, 2.6, { fill: 'velocity', round: 0.08 });
        p.box(wall - 0.36, y, 0.6, 1.5, { fill: 'white', round: 0, thick: 0 });
        robot(p, -2.2, floor, { size: 6.4, look: 0.8, mood: slide > 0.1 ? 'worried' : 'happy', right: hand });
        if (slide > 0.1) sweat(p, -2.2, 1.6, t);
        p.arrow(wall - 0.8 - 2.6 * press, 2.7 - 0.25 * slide, 2.6 * press, 0, 'force', { width: 0.36 });
        p.label(slide > 0.05 ? 'press less' : 'press', wall - 0.9 - 1.3 * press, 3.1 - 0.25 * slide, 'force', 'up');
        cross(p, wall + 1.2, 0, t - 5.4, 0.6);
      },
    },
    {
      say: 'Seen very close, even flat things touch only at a few tips. {N:Press} harder and more tips touch, which gives more {f_max:grip}.',
      alt: 'A magnifying glass shows two rough edges, a rubber wheel and a wall. Pressed gently they touch at a few orange spots, pressed hard at many.',
      seconds: 7, still: 4.2,
      draw(p, t) {
        const k = ease(t, 1.2, 3.6) - ease(t, 5.6, 6.8), base = mix(0.72, 1.24, k), top: P = [0, 0.2], R = 4.5;
        const ys = Array.from({ length: 241 }, (_, i) => -4.5 + i * 0.0392), edge = ys.map((y): P => [Math.min(wallEdge(y), base + tyreEdge(y)), y]);
        p.mat();
        p.disc(...top, R + 0.25, { fill: 'graphite' });
        p.disc(...top, R, { fill: 'white', thick: 0 });
        p.window(...top, R, () => {
          p.shape([[-6, -5], ...edge, [-6, 5]], { fill: 'rubber', thick: 0 });
          p.shape([[6, -5], ...ys.map((y): P => [wallEdge(y), y]), [6, 5]], { fill: 'rose', thick: 0 });
          let spot: P[] = [];
          for (const [i, y] of ys.entries()) {
            const touches = base + tyreEdge(y) >= wallEdge(y) && y > -4.4 && y < 4.8;
            if (touches) spot.push([wallEdge(y), y], [wallEdge(y), y + 0.02]);
            if ((!touches || i === ys.length - 1) && spot.length > 0) {
              p.line(spot, 'force', { width: 0.26 });
              spot = [];
            }
          }
        });
        p.arrow(-3.7, 0.2, 1 + 2 * k, 0, 'force', { width: 0.42 });
        p.text('wheel', -1.9, 2.4, { size: 0.6, color: 'white' });
        p.text('wall', 2.9, 2.4, { size: 0.6 });
        p.label(k > 0.5 ? 'pressed hard: many spots' : 'pressed gently: few spots', 0, -4.1, 'force', 'down');
      },
    },
    {
      say: 'Friction gives just what the robot needs, here 12 N, but never more than its {f_max:limit}. {N:Press} harder and the limit grows.',
      alt: 'A robot on a tiled wall. With a small press the wall slips past it. When the pale arrow, the most grip there can be, is longer than its weight, it holds.',
      seconds: 5, still: 2.5,
      drag: { N: { label: 'Press', min: 4, max: 50, value: 10, step: 1, unit: 'N', at: ({ N }) => [0.75 - N * 0.11, 0] } },
      numbers: ({ N }) => ({ mu: TILE, f_max: TILE * N }),
      draw(p, t, { N, f_max }) {
        const wall = 3, holds = f_max >= WEIGHT, gone = holds ? 0 : (WEIGHT - f_max) * 0.32 * t, u = 0.2; // the wall runs past, as if we slid along
        p.bleed(() => {
          p.box(wall + 10, 0, 20, 40, { fill: 'sky', round: 0 });
          for (let i = -12; i < 12; i++) p.line([[wall + 0.05, i * 1.4 + (gone % 1.4)], [30, i * 1.4 + (gone % 1.4)]], 'white', { width: 0.09 });
        });
        climber(p, wall, 0, holds ? 'happy' : 'worried');
        p.arrow(0.75 - N * 0.11, 0, N * 0.11, 0, 'force', { width: 0.36 });
        p.label(`press ${num(N)} N`, 0.75 - N * 0.11, 0.35, 'force', 'up');
        p.arrow(1.85, -1.75, 0, -WEIGHT * u, 'force', { width: 0.34 });
        p.label('weight 12 N', 1.5, -3.2, 'force', 'left');
        p.area([[wall + 0.2, -1], [wall + 1.2, -1], [wall + 1.2, -1 + f_max * u], [wall + 0.2, -1 + f_max * u]], 'force', 0.35);
        p.line([[wall + 0.1, -1 + f_max * u], [wall + 1.3, -1 + f_max * u]], 'force', { width: 0.14 });
        p.arrow(wall + 0.7, -1, 0, Math.min(WEIGHT, f_max) * u, 'force', { width: 0.34 });
        p.label(`limit ${num(f_max)} N`, wall + 0.9, -1 + f_max * u, 'force', 'up');
        p.label(holds ? 'It holds' : 'It slips', 1.8, 2.3, holds ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'The {mu:grip number} says how much of your {N:press} comes back as {f_max:grip}. On brick it is all of it, on glass only a part.',
      alt: 'Three wheels with the same press of 30 newtons, on brick, wood and glass. Bars behind the wall show the most grip: 30, 18 and only 9 newtons.',
      seconds: 9, still: 4.5,
      formula: 'f_max = mu * N',
      twice: 'Twice the {N:press}: twice the {f_max:grip}, on any wall.',
      numbers: (_, t) => {
        const { mu } = WALLS[Math.min(2, Math.floor(t / 3))];
        return { mu, N: 30, f_max: mu * 30 };
      },
      draw(p, t, { N }) {
        const now = Math.min(2, Math.floor(t / 3)), u = 0.125;
        p.mat();
        WALLS.forEach(({ name, mu, fill }, i) => {
          const y = 3 - 3 * i, on = i === now, grow = i < now ? 1 : on ? ease(t - 3 * i, 0.3, 1.1) : 0;
          p.box(0, y, 0.7, 2.9, { fill, round: 0.05 });
          p.text(name, 0.65, y + 0.95, { size: 0.55, align: 'left', color: 'white' });
          p.fade(on ? 1 : 0.4, () => {
            wheel(p, -1, y, 0.62);
            p.arrow(-1.75 - N * u, y, N * u, 0, 'force', { width: 0.36 });
            if (grow > 0) p.box(0.5 + (N * u * mu * grow) / 2, y - 0.1, N * u * mu * grow, 0.8, { fill: 'force', round: 0.08 });
          });
          if (on) p.label(`${num(N)} N`, -3.6, y + 0.3, 'force', 'up');
          if (on && grow > 0.9) {
            p.label(`${num(N * mu)} N`, 0.6 + N * u * mu, y - 0.1, 'force', 'right');
            p.label(`µ = ${num(mu, 2)}`, -1, y - 0.6, 'signal', 'down');
          }
        });
      },
    },
    {
      say: 'A gripper has the same problem with an egg: too weak a {N:press} and it slips, too strong and it cracks. In the game, pressing costs battery.',
      alt: 'Two fingers hold an egg. With short arrows it slips out, with longer ones it is held, with very long ones it cracks.',
      seconds: 9, still: 4.6,
      draw(p, t) {
        const phase = Math.min(2, Math.floor(t / 3)), s = t - 3 * phase, close = ease(s, 0.1, 0.6), press = [0.7, 1.4, 2.6][phase] * close * (1 - during(s, 2.7, 3.2)), lift = 1.3 * ease(s, 0.7, 1.6);
        const drop = phase === 0 ? Math.min(3.05, 6 * Math.max(0, s - 1.1) ** 2) : 0, floor = -3.6, y = floor + 1.75 + (phase === 0 ? Math.max(0, lift - drop) : lift), hand = floor + 2 + lift, gap = 1.42 + 0.5 * (1 - close), cracked = phase === 2 && s > 1.7;
        p.floor(floor);
        p.box(0, hand + 3, 5, 0.9, { fill: 'shell', round: 0.3 });
        for (const side of [-1, 1]) p.box(side * (gap + 0.28), hand + 0.9, 0.5, 3.6, { fill: 'graphite', round: 0.15 });
        p.shape(Array.from({ length: 40 }, (_, i): P => {
          const a = (i / 40) * 2 * Math.PI, r = 1.38 - 0.14 * Math.sin(a);
          return [r * Math.cos(a), y + 1.72 * Math.sin(a)];
        }), { fill: '#fbeedd' });
        if (cracked) p.line([[-1.3, y], [-0.8, y + 0.4], [-0.4, y - 0.3], [0.1, y + 0.45], [0.5, y - 0.25], [0.9, y + 0.35], [1.3, y]], 'signal', { width: 0.12 });
        for (const side of [-1, 1]) p.arrow(side * (gap + 0.65 + press), hand, -side * press, 0, 'force', { width: 0.36 });
        p.label(['too little', 'just enough', 'too much'][phase], 0, 4.1, phase === 1 ? 'goal' : 'danger', 'up');
        if (phase === 1) tick(p, 4.2, 3, s - 1.7, 0.6);
        else cross(p, 4.2, 3, s - 1.7, 0.6);
      },
    },
  ],
  live: { formula: 'f_max = mu * N', every: 0.3, say: () => 'The robot weighs {f_max:12 N}. The grip must hold that.' },
  won: ({ wet, brick, left }) => `On average you pressed with {N:${num(wet)} N} on wet glass and {N:${num(brick)} N} on brick. Wet glass gives back only a fifth of the press, brick all of it. ${num(clamp(left) * 100)} % of the battery was left.`,
});
