import { DEG, TAU, clamp, defineLesson, during, ease, face, mix, num, robot, track, wheel } from '@lesson';
import type { P, Pen } from '@lesson';
import { polar } from './learn-l7a-wheels.ts';

const WEIGHT = 4 * 9.81; // N, the robot of the game
const MUD = 85 / 0.0046; // Pa for every metre that the mud of the game sinks
const BROWN = '#8a6d55', SNOW = '#cfe0f3';

/** A track from the side: a belt around rollers, that has been driven `way` to the right. One link is marked. */
function belt(p: Pen, x: number, y: number, front: number, r: number, way: number): void {
  const n = 26, loop = 4 * front + TAU * r, at = (s: number): { q: P; a: number } => {
    let d = ((s % loop) + loop) % loop;
    if (d < 2 * front) return { q: [x - front + d, y + r], a: 0 };
    if ((d -= 2 * front) < Math.PI * r) { const [dx, dy] = polar(r, 90 * DEG - d / r); return { q: [x + front + dx, y + dy], a: -d / r }; }
    if ((d -= Math.PI * r) < 2 * front) return { q: [x + front - d, y - r], a: Math.PI };
    d -= 2 * front;
    const [dx, dy] = polar(r, -90 * DEG - d / r);
    return { q: [x - front + dx, y + dy], a: Math.PI - d / r };
  };
  for (const side of [-1, 1]) wheel(p, x + side * front, y, r - 0.12, -way / (r - 0.12));
  for (let i = 1; i < 4; i++) wheel(p, x + mix(-front, front, i / 4), y - r + 0.52, 0.4, -way / 0.4);
  p.bar([x - front * 0.5, y + 0.3], [x + front * 0.5, y + 0.3], 0.3, { fill: 'steel' });
  for (let k = 0; k < n; k++) {
    const i = (k + 12) % n, mark = i === 11, { q, a } = at((i * loop) / n + way);
    p.box(...q, (loop / n) * (mark ? 1 : 0.84), mark ? 0.36 : 0.24, { fill: mark ? '#ff6fa5' : 'rubber', turn: a, round: 0.05, thick: 0.03 });
  }
}
/** A piece of track from above, running along x. */
function tread(p: Pen, x: number, y: number, long: number, wide: number, way: number): void {
  p.box(x, y, long, wide, { fill: 'rubber', round: 0.14 });
  const n = Math.round(long / 0.34), gap = long / n;
  for (let i = 0; i < n; i++) {
    const at = x - long / 2 + ((((i * gap + way) % long) + long) % long);
    p.line([[at, y - wide * 0.36], [at, y + wide * 0.36]], '#5a6278', { width: 0.07 });
  }
}
/** The hull of the robot of the game from the side. */
function hull(p: Pen, x: number, y: number, long: number, mood: 'happy' | 'calm' | 'worried'): void {
  p.box(x, y, long, 0.7, { fill: 'shell', round: 0.2 });
  p.box(x - long * 0.14, y + 0.62, long * 0.46, 0.7, { fill: 'mint', round: 0.12 });
  p.box(x + long * 0.27, y + 0.66, long * 0.24, 0.8, { fill: 'graphite', round: 0.12 });
  face(p, x + long * 0.27, y + 0.68, long * 0.2, mood, 0.5);
}

export default defineLesson({
  symbols: {
    F: { name: 'weight', color: 'force', unit: 'N' },
    A: { name: 'area on the ground', color: 'signal', unit: 'cm²', times: 1e4 },
    p: { name: 'pressure', color: 'danger', unit: 'kPa', times: 1e-3, digits: 2 },
  },

  steps: [
    {
      say: 'Rescue robots have to cross snow and mud. These two have the same {F:weight}, but the one with the small feet sinks into the snow.',
      alt: 'Two equal robots step into deep snow. The left one stands on its small feet and sinks in to its belly. The right one wears wide snowshoes and stays on top.',
      seconds: 7,
      still: 5,
      draw(p, t) {
        const top = -1.5, land = ease(t, 0.3, 0.9), sink = land * 0.3 + 1.7 * ease(t, 0.9, 2.6), stay = 0.3 * land, drop = 0.6 * (1 - land), step = 0.12 * Math.abs(Math.sin(t * 3)) * during(t, 3, 6.6);
        p.floor(-4.4);
        const feet = [top - sink + drop, top - stay + drop + 0.12 + step];
        p.bleed(() => p.box(0, (top - 4.4) / 2, 30, -4.4 - top < 0 ? 4.4 + top : 0, { fill: SNOW, round: 0, thick: 0 }));
        for (const side of [-1, 1]) p.bar([3 + side * 0.95 - 0.75, feet[1]], [3 + side * 0.95 + 0.75, feet[1]], 0.26, { fill: 'wood' });
        robot(p, -3, feet[0], { size: 4.6, mood: sink > 1 ? 'worried' : 'calm' });
        robot(p, 3, feet[1] + 0.1, { size: 4.6, mood: t > 2 ? 'happy' : 'calm' });
        // The snow in front of the robots.
        p.bleed(() => p.area([[-15, top], [15, top], [15, -4.4], [-15, -4.4]], SNOW, 0.72));
        p.bleed(() => p.line([[-15, top], [15, top]], 'white', { width: 0.2 }));
        for (const [x, y] of [[-3, feet[0]], [3, feet[1]]] as const) p.arrow(x + 1.75, y + 3.2, 0, -1.7, 'force', { width: 0.34 });
        p.label('same weight', 0, 2.6, 'force', 'up');
        if (t > 2) p.label('small feet', -3, -4.1, 'danger', 'up');
        if (t > 2) p.label('wide shoes', 3, -2.4, 'goal', 'down');
      },
    },
    {
      say: 'Wheels touch the ground in small {danger:spots}. A track lays its own {goal:road}: the pink link lies still while the robot rolls over it.',
      alt: 'Above, a robot on two wheels with a small red spot under each. Below, the same robot on a belt with a long green line under it. One pink link stays on the ground until the robot has passed.',
      seconds: 7,
      still: 3.4,
      draw(p, t) {
        const way = mix(0, 6, t / 7), x = -3 + way, r = 0.85, front = 1.7;
        p.floor(-4.3);
        p.bleed(() => p.box(0, 0.45, 30, 0.5, { fill: 'stone', round: 0, thick: 0.1 }));
        hull(p, x, 2.2, 4, 'worried');
        for (const side of [-1, 1]) {
          wheel(p, x + side * front, 0.7 + r, r, -way / r);
          p.line([[x + side * front - 0.3, 0.68], [x + side * front + 0.3, 0.68]], 'danger', { width: 0.26 });
        }
        belt(p, x, -4.3 + r + 0.12, front, r, way);
        hull(p, x, -2.45, 3.6, 'happy');
        p.line([[x - front - 0.2, -4.42], [x + front + 0.2, -4.42]], 'goal', { width: 0.26 });
        p.label('all the weight on small spots', x, 4.2, 'danger', 'up');
        p.label('the same weight, spread out', x, -1, 'goal', 'up');
      },
    },
    {
      say: 'Each block is 1 N of {F:weight}. Pull the plate wider, and the pile gets lower. That is less {p:pressure}, so the plate sinks less.',
      alt: 'A pile of 39 orange blocks stands on a plate in brown mud. Pulled wider, the plate carries a low, wide pile and hardly sinks. Pushed together, the pile is high and the plate sinks deep.',
      seconds: 4,
      still: 2,
      drag: { A: { label: 'Area on the ground', min: 0.04, max: 0.12, value: 0.04, step: 0.005, at: ({ A }) => [A * WIDE, SURFACE - deep(A)] } },
      numbers: ({ A }) => ({ F: WEIGHT, p: WEIGHT / A }),
      formula: 'p = F / A',
      twice: 'Twice the {A:area}: half the {p:pressure}, with the same robot.',
      draw(p, t, { A, p: pressure }) {
        const half = A * WIDE, y = SURFACE - deep(A), across = Math.round(A / 0.005), w = (2 * half) / across, h = 0.8, breath = 0.03 * Math.sin((t / 4) * TAU);
        p.bleed(() => p.shape([[-20, SURFACE], [-half - 0.35, SURFACE], [-half - 0.08, y - 0.2], [half + 0.08, y - 0.2], [half + 0.35, SURFACE], [20, SURFACE], [20, -9], [-20, -9]], { fill: BROWN, thick: 0 }));
        // The push goes on into the mud, and spreads and fades with the depth.
        p.bleed(() => { for (let i = 0; i < 4; i++) p.area([[-half, y - 0.2 - i * 0.45], [half, y - 0.2 - i * 0.45], [half + 0.1, y - 0.6 - i * 0.45], [-half - 0.1, y - 0.6 - i * 0.45]], 'danger', clamp((pressure / 1100) * (0.8 - i * 0.2))); });
        p.box(0, y - 0.05 + breath, 2 * half + 0.1, 0.3, { fill: 'steel', round: 0.1 });
        for (let i = 0; i < 39; i++) p.box(-half + ((i % across) + 0.5) * w, y + 0.1 + breath + (Math.floor(i / across) + 0.5) * h, w - 0.07, h - 0.07, { fill: 'force', round: 0.07, thick: 0.04 });
        const high = y + 0.1 + h * Math.ceil(39 / across);
        p.label(`${num(WEIGHT)} blocks = ${num(WEIGHT)} N`, 0, high, 'force', 'up');
        p.label(`${num(pressure / 1000, 2)} kPa`, 0, y - 0.3, 'danger', 'down');
        p.measure([-4.9, SURFACE], [-4.9, y - 0.2], '', 'signal');
        p.label(`sinks ${num((100 * pressure) / MUD, 1)} cm`, -4.9, SURFACE + 0.1, 'signal', 'up');
      },
    },
    {
      say: 'But in a turn, a long track {danger:scrapes} sideways. So rescue robots can fold theirs. When you play, the ground shows when to do it.',
      alt: 'Two robots from above try to turn. On the left all four flippers lie on the ground: red arrows at their ends, and it hardly moves. On the right the flippers are folded up, and it turns round easily.',
      seconds: 6,
      still: 2.4,
      draw(p, t) {
        const m = 11.5, go = track(t, [[0.4, 0], [5.4, 1]]), effort = during(t, 0.4, 5.6, 0.4);
        p.mat();
        p.line([[0, -4.4], [0, 4.4]], 'white', { width: 0.08, alpha: 0.8 });
        for (const [x, long, turn] of [[-2.95, true, (4 * go + 0.8 * Math.sin(t * 24) * effort) * DEG], [3, false, 330 * DEG * go]] as const) {
          const reach = (long ? 0.21 : 0.075) * m, across = 0.128 * m, ends = Math.hypot(reach, across), from = Math.atan2(across, reach);
          for (const a of [from, Math.PI - from, Math.PI + from, -from]) p.arc(x, 0, ends, a + 90 * DEG, a + 90 * DEG + (long ? 7 * DEG * go : turn), 'danger', { width: long ? 0.6 : 0.16, alpha: long ? 0.5 : 0.16 });
          p.at(x, 0, { turn: 90 * DEG + turn }, () => {
            for (const side of [-1, 1]) {
              const roll = side * (long ? 0.4 : 6) * go;
              if (long) for (const end of [-1, 1]) tread(p, end * 0.1 * m, side * 0.128 * m, 0.22 * m, 0.036 * m, roll);
              tread(p, 0, side * 0.085 * m, 0.15 * m, 0.042 * m, roll);
              // Folded up, a flipper is seen from its end.
              if (!long) for (const end of [-1, 1]) p.box(end * 0.055 * m, side * 0.128 * m, 0.09 * m, 0.036 * m, { fill: 'graphite', round: 0.15, thick: 0.16 });
            }
            p.box(0, 0, 0.17 * m, 0.12 * m, { fill: 'shell', round: 0.2 });
            p.box(-0.03 * m, 0, 0.09 * m, 0.09 * m, { fill: 'mint', round: 0.12 });
            p.at(0.052 * m, 0, { turn: -90 * DEG }, () => face(p, 0, 0, 0.075 * m, long && effort > 0.5 ? 'worried' : 'happy'));
            if (long) for (const side of [-1, 1]) for (const end of [-1, 1]) p.arrow(end * reach, side * 0.128 * m, 0, end * 1.15 * effort, 'danger', { width: 0.3 });
          });
        }
        p.label('long track: stuck', -3, 3.9, 'danger', 'up');
        p.label('short track: turns', 3, 3.9, 'goal', 'up');
      },
    },
  ],

  live: {
    formula: 'p = F / A',
    say: ({ A, deep: cm }) => (A > 0 ? `It has sunk ${num(cm, 1)} cm into the mud.` : 'Rock carries any pressure. Mud does not.'),
  },
  won: ({ felt, most }) => `With the flippers down, your {F:39 N} pressed with only {p:${num(felt / 1000, 2)} kPa}, so you sank no more than ${num(most, 1)} cm. Folded up, the short track turned without scraping.`,
});
/** The mud in the third picture: its surface, half the plate for one square metre, and how deep the plate sinks, 3 cm for one unit. */
const SURFACE = -1.5, WIDE = 34;
function deep(area: number): number {
  return ((WEIGHT / area / MUD) * 100) / 3;
}
