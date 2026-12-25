import { TAU, cross, defineLesson, during, ease, mix, num, onAxes, axes, tick, track } from '@lesson';
import type { Axes, P, Pen } from '@lesson';
import { air, hand, turnOf } from './learn-l8b-soft.ts';

// As in the game: a disc 14 cm wide, a wafer of 30 g, air of 1.2 kg per cubic metre.
const AREA = Math.PI * 0.07 ** 2, RHO = 1.2, WAFER = 0.03 * 9.81;
const lift = (v: number) => 0.5 * RHO * v * v * AREA;

/** The plate from the side, with its nozzle. Its underside is at `y`. */
function plate(p: Pen, x: number, y: number, w: number, mood: 'calm' | 'happy' | 'worried' = 'calm'): void {
  hand(p, x, y + 0.95, 2.4, mood);
  p.box(x, y + 0.75, 1.3, 0.5, { fill: 'steel', round: 0.05 });
  p.box(x, y + 0.28, w, 0.56, { fill: 'shell', round: 0.12 });
  p.box(x, y + 0.45, 0.42, 1, { fill: 'white', round: 0.05, thick: 0 });
}
/** Balls of air: down the nozzle, then outwards in the gap and out into the room. They start fast and get slow. */
function flow(p: Pen, x: number, y: number, w: number, gap: number, t: number, speed: number, count = 9): void {
  if (speed <= 0) return;
  for (let i = 0; i < count; i++) {
    const u = (t * speed + i / count) % 1, side = i % 2 ? 1 : -1;
    if (u < 0.2) air(p, x, mix(y + 1.1, y - gap / 2, u / 0.2), 0.1);
    else {
      const way = Math.sqrt((u - 0.2) / 0.8);
      air(p, x + side * way * (w / 2 + 1), y - gap / 2, 0.1, during(u, 0, 1.02, 0.15));
    }
  }
}
const disc = (p: Pen, x: number, y: number, w: number, fill = 'iron', thick = 0.24) => p.box(x, y - thick / 2, w, thick, { fill, round: 0.06, thick: 0.06 });

// --- From above. A ball of air that spreads evenly passes ever larger rings, so its speed falls as 1 / way.
const RIM = 4.3, HOLE = 0.55;
const spread = (u: number) => Math.sqrt(HOLE ** 2 + (RIM ** 2 - HOLE ** 2) * u);

// --- Pressure in the gap: missing most where the air is fast. x in cm from the middle, y in Pa below the room.
const HUB = 1.2, WIDE = 7;
function missing(r: number): number {
  const a = Math.abs(r);
  if (a >= WIDE) return 0;
  // In the very middle the jet hits the disc and pushes a little.
  if (a < HUB) return mix(-5, 34, ease(a, 0.35, HUB));
  return (34 * ((HUB / a) ** 2 - (HUB / WIDE) ** 2)) / (1 - (HUB / WIDE) ** 2);
}
const GRAPH: Axes = { x: 0, y: -2.5, w: 11.2, h: 4.1, from: [-9, -42], to: [9, 10], names: ['', 'pressure under the plate'] };

// --- The drag: where the disc hangs, and how it flutters when the air is far too strong.
const LOW = -2.2, UNDER = 1.7, STRONG = Math.sqrt(2.9);

export default defineLesson({
  symbols: {
    L: { name: 'lift', color: 'force', unit: 'N', digits: 2 },
    r: { name: 'air density', unit: 'kg/m³', digits: 1, sign: 'ρ' },
    v: { name: 'air speed', color: 'velocity', unit: 'm/s', digits: 1 },
    A: { name: 'area of the disc', unit: 'cm²', times: 1e4 },
  },
  steps: [
    {
      say: 'A fingerprint ruins a silicon wafer, so nothing may touch it. This gripper blows straight down on it, and the disc {goal:jumps up} and hangs there.',
      alt: 'A plate with a nozzle comes down over a disc. Air streams down and out over the rim. The disc jumps up, stops just below the plate, and travels with it.',
      seconds: 9, still: 6,
      draw(p, t) {
        const table = -3.5, on = ease(t, 1.8, 2.3), jump = ease(t, 2.7, 3.1), up = 2.6 * ease(t, 4, 5.6), plateY = mix(table + 4, table + 1.75, ease(t, 0.2, 1.4)) + up, gap = 0.55, top = mix(table + 0.9, plateY - gap, jump);
        p.floor(table);
        p.box(0, table + 0.33, 3, 0.65, { fill: 'wood' });
        plate(p, 0, plateY, 6.4, jump > 0.5 ? 'happy' : 'calm');
        disc(p, 0, top + (jump > 0.99 ? 0.03 * Math.sin(t * 9) : 0), 6.8);
        flow(p, 0, plateY, 6.4, plateY - top, t, on > 0.5 ? 0.9 : 0);
        if (t > 1.9 && t < 4) p.label('air down', 0.4, plateY + 1.1, 'velocity', 'right');
        if (t > 4.6) p.measure([3.8, plateY], [3.8, top], '', 'goal');
        if (t > 4.6) p.label('a gap of air', 4, plateY - gap / 2, 'goal', 'right');
      },
    },
    {
      say: 'Look down through the plate. Near the hole the air is squeezed into a tiny ring, so it is {velocity:fast}. Further out it has room and slows down.',
      alt: 'The gap seen from above. Balls of air leave a hole in the middle and spread out over the round disc. Arrows show that they are fast near the hole and slow at the rim.',
      seconds: 8, still: 4,
      draw(p, t) {
        p.mat();
        p.disc(0, 0, RIM + 0.15, { fill: 'iron' });
        const k = (t / 8) * 3 % 1;
        for (const r of [1.3, 2.6, 3.9]) p.arc(0, 0, r, 0, TAU, 'white', { width: 0.05, alpha: 0.5 });
        for (let i = 0; i < 18; i++) for (let j = 0; j < 4; j++) {
          const u = (t * 0.5 + j / 4 + (i % 3) / 12) % 1, a = (i / 18) * TAU, r = spread(u);
          air(p, r * Math.cos(a), r * Math.sin(a), 0.11, during(u, -0.1, 1.05, 0.12));
        }
        // One ring of air on its way out.
        const now = spread(k);
        p.arc(0, 0, now, 0, TAU, 'velocity', { width: 0.12, alpha: 0.8 * (1 - k) });
        p.disc(0, 0, HOLE, { fill: 'graphite' });
        for (const [r, a] of [[0.75, 0.6], [2.6, -0.5]] as const) {
          const long = 1.55 * (0.75 / r) * 0.95;
          p.arrow(r * Math.cos(a), r * Math.sin(a), long * Math.cos(a), long * Math.sin(a), 'velocity', { width: 0.36 });
        }
        p.label('fast', 1.4, 1.4, 'velocity', 'up');
        p.label('slow', 3, -2.2, 'velocity', 'down');
      },
    },
    {
      say: 'It slows down because the {pressure:pressure} ahead is higher. So it is lowest around the hole, and only at the rim is it as high as in the room.',
      alt: 'The plate from the side, with a graph below it. Around the middle the pressure is far below the line of the room, and it climbs back to it at the rim. Arrows from the room push the disc up.',
      seconds: 9, still: 6,
      draw(p, t) {
        p.floor(-9);
        const y = 2.5, gap = 0.6, k = ease(t, 0.8, 2.8), scale = 11.2 - 0.75, u = scale / 18, push = ease(t, 4.2, 5.4);
        const [mid] = onAxes(GRAPH)(0, 0);
        plate(p, mid, y, 13 * u);
        disc(p, mid, y - gap, 14 * u);
        flow(p, mid, y, 13 * u, gap, t, 0.75, 14);
        const graph = axes(p, GRAPH);
        graph.line([[-9, 0], [9, 0]], 'signal', { width: 0.07, dash: true });
        graph.curve((r) => -missing(r) * k, 'pressure', { points: 200, width: 0.14 });
        p.area([...Array.from({ length: 57 }, (_, i): P => graph.at(-7 + i / 4, -missing(-7 + i / 4) * k)), graph.at(7, 0), graph.at(-7, 0)], 'pressure', 0.3);
        // A walker on the curve: the air on its way out has to climb.
        const w = (t * 0.3) % 1, r = mix(HUB, WIDE, Math.sqrt(w));
        for (const side of [-1, 1]) graph.dot(side * r, -missing(r) * k, 'velocity', 0.14);
        p.label('room', ...graph.at(7.6, 1), 'signal', 'up');
        if (k > 0.6) p.label('low', ...graph.at(1.6, -30), 'pressure', 'right');
        // The calm room below pushes evenly.
        if (push > 0) for (const x of [-3, -1.5, 0, 1.5, 3]) p.arrow(mid + x, y - gap - 1.35, 0, 0.95 * push, 'force', { width: 0.3 });
      },
    },
    {
      say: 'Now the calm room below pushes harder than the fast air above. Turn up the {v:air} until the {L:lift} carries the 0.29 N of this wafer.',
      alt: 'A yellow knob turns up the air. Two arrows compare the lift with the weight of a wafer. With little air it stays on its stand. With enough it hangs below the plate. With far too much it flutters and hits the plate.',
      seconds: 4, still: 2,
      drag: { v: { label: 'Air speed', min: 0, max: 12, value: 2, step: 0.2, at: ({ v }) => [-4.2 + v * 0.7, -4.3] } },
      numbers: ({ v }) => ({ r: RHO, A: AREA, L: lift(v) }),
      formula: 'L = 1/2 * r * v^2 * A',
      twice: 'Twice the {v:speed}: four times the {L:lift}. A little more air does a lot.',
      draw(p, t, { v, L }) {
        const wild = v > STRONG * 5.64, hangs = L >= WAFER, beat = wild ? 0.42 * Math.abs(Math.sin(t * TAU * 2.5)) : 0.05 * Math.sin(t * TAU), tilt = wild ? 0.05 * Math.sin(t * TAU * 1.5) : 0, y = 0.6, top = hangs ? y - 0.55 + beat : LOW + 0.35, u = UNDER * 1.55;
        p.floor(-3.3);
        p.box(-1.6, -2.75, 2.2, 1.1, { fill: 'wood' });
        plate(p, -1.6, y, 5.4, wild ? 'worried' : hangs ? 'happy' : 'calm');
        flow(p, -1.6, y, 5.4, Math.max(0.3, y - top), t, v > 0 ? Math.round(4 * (0.2 + v * 0.09)) / 4 : 0);
        p.at(-1.6, top, { turn: tilt }, () => disc(p, 0, 0, 5.8));
        // Both on one scale.
        p.arrow(3.3, -0.6, 0, Math.min(L * u, 4.4), 'force', { width: 0.42 });
        p.arrow(4.6, -0.6 + WAFER * u, 0, -WAFER * u, 'force', { width: 0.42 });
        p.label(`${num(L, 2)} N`, 3.3, -0.8, 'force', 'down');
        p.label('wafer', 4.8, -0.6 + WAFER * u, 'force', 'up');
        p.label(wild ? 'flutters: a scratch' : hangs ? 'it hangs' : 'too weak', -1.6, -1.2, wild ? 'danger' : hangs ? 'goal' : 'signal', 'down');
        p.line([[-4.2, -4.3], [4.2, -4.3]], 'velocity', { width: 0.12 });
      },
    },
    {
      say: 'It suits {goal:thin, flat things} such as wafers and solar cells. But it hardly holds {danger:sideways}, so go gently in the game.',
      alt: 'A plate carries a wafer gently across. Then it tries an iron block, which stays on the table. Then it jerks to the side and the wafer slides off and falls.',
      seconds: 11, still: 3,
      draw(p, t) {
        const [i, s] = turnOf(t, 3.7, 3), table = -3.5, jerk = i === 2;
        p.floor(table);
        const x = i === 0 ? mix(-1.7, 1.7, ease(s, 0.6, 3.1)) : jerk ? track(s, [[0, -2.4], [0.8, -2.4], [1.2, 2.2]]) : 0;
        const y = i === 1 ? mix(1.4, -0.95, ease(s, 0.2, 0.9)) + 2 * ease(s, 2, 3) : 1, gap = 0.5;
        plate(p, x, y, 4.6, i === 0 ? 'happy' : (i === 1 ? s > 2.3 : s > 1.2) ? 'worried' : 'calm');
        flow(p, x, y, 4.6, gap, t, 0.9);
        if (i === 0) disc(p, x, y - gap, 5);
        else if (i === 1) {
          p.box(0, table + 1, 4.6, 2, { fill: 'iron' });
          p.text('5 kg', 0, table + 1, { size: 0.65, color: 'white' });
        } else {
          // It lags behind, runs out of the air cushion, and falls.
          const fall = Math.max(0, s - 1.25), dx = track(s, [[0, -2.4], [0.8, -2.4], [1.4, -0.9], [2, -0.5]]), dy = Math.max(table + 0.3, y - gap - 5 * fall * fall);
          p.at(dx, dy, { turn: -Math.min(0.5, fall * 1.4) * (dy > table + 0.31 ? 1 : 0) }, () => disc(p, 0, 0, 5));
          p.arrow(x - 1 - 1.4 * during(s, 0.8, 1.6, 0.2), 3.9, 1.7 * during(s, 0.8, 1.6, 0.2), 0, 'velocity', { width: 0.36 });
        }
        p.label(['gently', 'too heavy', 'too quick'][i], 0, table - 0.3, i === 0 ? 'goal' : 'danger', 'down');
        if (i === 0) tick(p, 4.7, 3.4, s - 2.9, 0.6);
        else cross(p, 4.7, 3.4, s - (i === 1 ? 2.5 : 1.8), 0.6);
      },
    },
  ],
  live: {
    formula: 'L = 1/2 * r * v^2 * A',
    say: ({ W, near }) => (near > 0 ? `This disc weighs {force:${num(W, 2)} N}.` : 'No disc below: nothing to lift.'),
    every: 0.25,
  },
  won: ({ a0, a1, a2 }) => `You matched the air to each weight: {v:${num(a0)} %} for the wafer, {v:${num(a1)} %} for the heavy glass, {v:${num(a2)} %} for the light cell. The room pushed them up, and nothing touched.`,
});
