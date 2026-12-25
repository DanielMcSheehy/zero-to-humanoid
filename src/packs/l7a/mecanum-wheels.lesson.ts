import { DEG, clamp, defineLesson, during, ease, face, mix, num, track } from '@lesson';
import type { P, Pen } from '@lesson';

const SPEED = 0.22; // m/s, how fast each wheel rolls in the game
type Lean = 1 | -1;

/**
 * A mecanum wheel from above, driving up. Its rollers show on top and run along with `rolled`.
 * `lean` 1 grips the floor along a line to the upper left, -1 to the upper right; on top the rollers lie the other way round.
 */
function mecanum(p: Pen, x: number, y: number, long: number, lean: Lean, rolled = 0): void {
  const wide = long * 0.52;
  p.box(x, y, wide * 0.9, long * 0.9, { fill: 'steel', round: 0.08, thick: 0.05 });
  for (let i = 0; i < 9; i++) {
    const a = ((((i * 40) * DEG + (2 * rolled) / long) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (a > Math.PI - 0.2 || a < 0.2) continue;
    const ty = y - Math.cos(a) * long * 0.46, s = Math.sin(a), dx = wide * 0.4, dy = wide * 0.4 * (0.35 + 0.65 * s) * lean;
    p.bar([x - dx, ty - dy], [x + dx, ty + dy], long * 0.13 * (0.5 + 0.5 * s), { fill: i % 3 ? 'rubber' : 'mint', thick: 0.03 });
  }
}
const CORNERS = [[-1, 1, -1], [1, 1, 1], [-1, -1, 1], [1, -1, -1]] as const; // side, front or back, lean
/** The robot of the game from above, driving up. `m` is one metre; `rolled` are the ways of the four wheels. */
function robot(p: Pen, x: number, y: number, turn: number, m: number, rolled: readonly number[] = [0, 0, 0, 0], load = true): void {
  p.at(x, y, { turn }, () => {
    p.box(0, 0, 0.13 * m, 0.27 * m, { fill: 'shell', round: 0.02 * m });
    for (const s of [-1, 1]) p.box(0, s * 0.125 * m, 0.21 * m, 0.024 * m, { fill: 'graphite', round: 0.01 * m });
    CORNERS.forEach(([sx, sy, lean], i) => mecanum(p, sx * 0.085 * m, sy * 0.085 * m, 0.08 * m, lean, rolled[i] * m));
    if (load) p.box(0, -0.03 * m, 0.095 * m, 0.1 * m, { fill: 'card', round: 0.01 * m });
    face(p, 0, 0.068 * m, 0.07 * m, 'calm');
  });
}
/** One arrow of a wheel: half of its rolling goes ahead, half goes to the side. */
const push = (v: number, lean: Lean): [number, number] => [(-lean * v) / 2, v / 2];

export default defineLesson({
  symbols: {
    a: { name: 'front left', color: 'velocity', unit: 'm/s', digits: 2 },
    b: { name: 'front right', color: 'velocity', unit: 'm/s', digits: 2 },
    s: { name: 'to the right', color: 'goal', unit: 'm/s', digits: 2 },
  },

  steps: [
    {
      say: 'A warehouse robot slides {goal:sideways} into a gap that it could never steer into. Yet its wheels can only roll forward and back.',
      alt: 'From above: a robot drives along a row of parcels, stops next to a gap and slides sideways into it without turning.',
      seconds: 9,
      still: 5.6,
      draw(p, t) {
        const m = 13.5, y = track(t, [[0.2, -2.6], [3, 0.4], [6.6, 0.4], [8.6, -2.6]]), x = -2.6 + 4 * (ease(t, 3.4, 5.2) - ease(t, 5.8, 6.7)), shift = (x + 2.6) / m, ahead = (y + 2.6) / m;
        p.mat();
        for (const [cy, h, fill] of [[3.85, 1.1, 'rose'], [-3.15, 2.5, 'mint']] as const) p.box(1.4, cy, 3, h, { fill, round: 0.15 });
        p.box(4.4, 0, 2.4, 8.8, { fill: 'wood', round: 0.15 });
        robot(p, x, y, 0, m, [ahead + shift, ahead - shift, ahead - shift, ahead + shift]);
        const side = during(t, 3.5, 5.1) - during(t, 5.8, 6.6);
        p.fade(Math.abs(side), () => p.arrow(x - 1.1 * Math.sign(side), y + 2.35, 2.2 * Math.sign(side), 0, 'goal', { width: 0.32 }));
        p.fade(during(t, 0.3, 2.9) + during(t, 6.8, 8.6), () => p.arrow(x + 1.9, y - (t > 5 ? -1 : 1), 0, t > 5 ? -2 : 2, 'velocity', { width: 0.3 }));
      },
    },
    {
      say: 'Look through one wheel at the floor. Its small rollers spin freely, so it only grips along a roller. That is why it pushes {velocity:at a slant}.',
      alt: 'A see-through wheel with one slanted roller on the floor. Pushed across, the roller spins and gives way. Along its length it holds, and a blue arrow points that way.',
      seconds: 8,
      still: 6,
      draw(p, t) {
        const give = during(t, 0.6, 3.4, 0.4), grip = ease(t, 4, 4.6), slip = 0.5 * Math.sin(clamp((t - 0.6) / 2.8) * 2 * Math.PI), along = polar45(1), across = polar45(-1), x = across[0] * slip, y = across[1] * slip - 0.1;
        p.mat();
        p.fade(0.3, () => p.box(x, y, 3.9, 7, { fill: 'steel', round: 0.9 }));
        p.line([[x - 1.95, y - 2.8], [x - 1.95, y + 2.8]], 'white', { width: 0.1, alpha: 0.8 });
        p.line([[x + 1.95, y - 2.8], [x + 1.95, y + 2.8]], 'white', { width: 0.1, alpha: 0.8 });
        // The rollers before and after the one on the floor are already up in the air.
        for (const k of [-1, 1]) p.fade(0.35, () => p.bar([x - 1.25, y + 2.4 * k - 1.25], [x + 1.25, y + 2.4 * k + 1.25], 0.8, { fill: 'rubber' }));
        p.bar([x - 1.35, y - 1.35], [x + 1.35, y + 1.35], 1.05, { fill: 'rubber', thick: 0.14 });
        // Stripes on the roller run across it while it spins.
        for (let i = -1; i <= 1; i++) {
          const k = ((((i * 0.33 + slip * 1.6) % 1) + 1.5) % 1) - 0.5, ox = across[0] * k * 0.95, oy = across[1] * k * 0.95;
          p.line([[x - 1.2 + ox, y - 1.2 + oy], [x + 1.2 + ox, y + 1.2 + oy]], 'mint', { width: 0.12 * (1 - 1.4 * Math.abs(k)) + 0.03 });
        }
        const way = Math.sign(Math.cos(clamp((t - 0.6) / 2.8) * 2 * Math.PI)) || 1;
        p.fade(give, () => {
          p.arrow(x - across[0] * 3.1 * way, y - across[1] * 3.1 * way, across[0] * 2.3 * way, across[1] * 2.3 * way, 'force', { width: 0.34 });
          p.label('push: it rolls away', x - across[0] * 3 * way, y - across[1] * 3 * way, 'force', way > 0 ? 'up' : 'down');
        });
        p.fade(grip, () => {
          p.arrow(x - along[0] * 0.2, y - along[1] * 0.2, along[0] * 4.6 * grip, along[1] * 4.6 * grip, 'velocity', { width: 0.36 });
          p.label('grips: 45°', x + 3, y + 1.9, 'velocity', 'down');
        });
        const roll = during(t, 4.6, 7.8);
        p.fade(roll, () => p.arrow(-4.4, -1.6, 0, 3.2, 'velocity', { width: 0.26, alpha: 0.55 }));
        if (roll > 0.5) p.label('wheel rolls', -4.4, 1.7, 'velocity', 'up');
      },
    },
    {
      say: 'Each front wheel gives half its speed ahead, half to the side. Slow the {b:right wheel} down, then let it run backwards. Watch the {goal:sum}.',
      alt: 'The front of the robot with two slanted arrows at its wheels. Above, the same arrows are laid tip to tail; the green arrow from start to end swings from forward to sideways.',
      seconds: 3,
      still: 1,
      drag: { b: { label: 'Front right wheel', min: -SPEED, max: SPEED, value: SPEED, step: 0.01, at: ({ b }) => [5.1, -2.5 + b * 8] } },
      numbers: ({ b }) => ({ a: SPEED, s: (SPEED - b) / 2 }),
      formula: 's = (a - b) / 2',
      twice: 'Twice the {velocity:difference}: twice as much {s:to the right}. Equal wheels: the side parts cancel.',
      draw(p, t, { a, b, s }) {
        const k = 15, ahead = (a + b) / 2, wx = 2.9, wy = -2.5, start: P = [-2.2, 0.55];
        p.mat();
        p.box(0, 2.35, 11, 4.5, { fill: 'white', round: 0.3 });
        for (let i = 1; i < 5; i++) p.line([[-5.2, 0.55 + i * 0.9], [5.2, 0.55 + i * 0.9]], '#e8ecf4', { width: 0.03 });
        const [ax, ay] = push(a, -1), [bx, by] = push(b, 1), tip: P = [start[0] + ax * k, start[1] + ay * k];
        // Front half of the robot, off the lower edge.
        p.bleed(() => {
          p.box(0, -5, 4.2, 6.2, { fill: 'shell', round: 0.6 });
          p.box(0, -1.7, 7, 0.6, { fill: 'graphite', round: 0.25 });
          mecanum(p, -wx, wy, 2.4, -1, a * t * 5);
          mecanum(p, wx, wy, 2.4, 1, b * t * 5);
          face(p, 0, -3.3, 2.1, 'calm');
        });
        p.arrow(-wx, wy, ax * k, ay * k, 'velocity', { width: 0.32 });
        p.arrow(wx, wy, bx * k, by * k, 'velocity', { width: 0.32 });
        p.line([[5.1, wy - SPEED * 8], [5.1, wy + SPEED * 8]], 'white', { width: 0.12, alpha: 0.7 });
        p.arrow(...start, ax * k, ay * k, 'velocity', { width: 0.24, alpha: 0.75 });
        p.arrow(...tip, bx * k, by * k, 'velocity', { width: 0.24, alpha: 0.75 });
        p.arrow(...start, s * k, ahead * k, 'goal', { width: 0.42 });
        p.disc(...start, 0.14, { fill: 'graphite', thick: 0 });
        p.label(s < 1e-6 ? 'straight ahead' : ahead < 1e-6 ? 'only sideways' : 'a bit of both', 3.2, 3.7, 'goal', 'up');
        p.label(`right ${num(s, 2)} m/s`, 3.2, 2.7, 'goal', 'up');
      },
    },
    {
      say: 'When both pairs pull {goal:together}, the robot slides. When they pull {danger:apart}, it spins. Read the arrows first when you play.',
      alt: 'Two robots. On the left, front and back pair pull to the same side and the robot slides. On the right they pull to opposite sides and the robot spins.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const m = 13, go = ease(t, 0.8, 5), seen = during(t, -0.4, 6, 0.4);
        p.mat();
        p.line([[0, -4.4], [0, 4.4]], 'white', { width: 0.08, alpha: 0.8 });
        const pair = (x: number, y: number, turn: number, front: number, back: number) => p.at(x, y, { turn }, () => {
          for (const [y0, way] of [[1.95, front], [-1.95, back]] as const) p.arrow(-0.75 * way, y0, 1.7 * way, 0, 'velocity', { width: 0.36 });
        });
        const slide = mix(-4.2, -1.75, go), spin = -200 * DEG * go;
        const way = (slide + 4.2) / m, round = -spin * 0.17;
        p.fade(seen, () => {
          robot(p, slide, 0, 0, m, [way, -way, -way, way], false);
          pair(slide, 0, 0, 1, 1);
          robot(p, 3.1, 0, spin, m, [round, -round, round, -round], false);
          pair(3.1, 0, spin, 1, -1);
        });
        p.label('together: it slides', -3, 3.3, 'goal', 'up');
        p.label('apart: it spins', 3.1, 3.3, 'danger', 'up');
      },
    },
  ],

  live: {
    formula: 's = (a - b) / 2',
    say: ({ s, back }) => `Front pair ${pulls(s)}, back pair ${pulls(back)}.`,
  },
  won: ({ slid, turned }) => `You slid ${num(slid, 2)} m sideways and never turned more than ${num(turned)}°. Front and back pair pulled to the same side, and their {velocity:forward parts} cancelled.`,
});
const pulls = (side: number) => (side > 0.01 ? 'pulls right' : side < -0.01 ? 'pulls left' : 'pulls straight');
/** A step along the roller (1), or across it to the lower right (-1). */
function polar45(way: 1 | -1): [number, number] {
  return [Math.SQRT1_2, way * Math.SQRT1_2];
}
