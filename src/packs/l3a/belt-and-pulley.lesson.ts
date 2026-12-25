import { along, axes, clamp, DEG, defineLesson, during, ease, face, gear, meshed, num, robot, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';

// The belt drive of the game: it can pull half as hard as it is tight, and the fan pulley is three times as big.
const GRIP = 0.5, SMALL = 0.04;
/** N of pull that the motor (1 N·m) has left when a belt with this tension squeezes the bearings. */
const spare = (tension: number) => (0.99 - 0.008 * tension) / SMALL;

interface Wheel { x: number; y: number; r: number }
/**
 * The way of a belt that runs clockwise around the wheels, listed in the order it meets them.
 * A radius below 0 is a roller that presses on the belt from outside.
 */
function loop(wheels: readonly Wheel[]): P[] {
  const n = wheels.length, points: P[] = [];
  const heading = wheels.map((a, i) => {
    const b = wheels[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y;
    return Math.atan2(dy, dx) - Math.asin((a.r - b.r) / Math.hypot(dx, dy));
  });
  for (let i = 0; i < n; i++) {
    const { x, y, r } = wheels[i], from = heading[(i + n - 1) % n];
    let bend = (((from - heading[i]) * Math.sign(r)) % TAU + TAU) % TAU;
    if (bend > 350 * DEG) bend = 0;
    for (let k = 0; k <= 24; k++) {
      const a = from - Math.sign(r) * bend * (k / 24);
      points.push([x - r * Math.sin(a), y + r * Math.cos(a)]);
    }
  }
  return [...points, points[0]];
}
/** A belt with light marks, so that its motion shows. `travel` is how far it has run. */
function belt(p: Pen, points: readonly P[], travel: number, width = 0.24): void {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  p.line(points, 'graphite', { width });
  const marks = Math.round(total / 1.5);
  for (let i = 0; i < marks; i++) {
    const k = (((travel / total + i / marks) % 1) + 1) % 1;
    if (k * total < total - 0.3) p.line([along(points, k), along(points, k + 0.12 / total), along(points, k + 0.25 / total)], 'sky', { width: width * 0.75 });
  }
}
function pulley(p: Pen, x: number, y: number, r: number, turn: number, fill: 'steel' | 'brass'): void {
  p.disc(x, y, r, { fill });
  p.at(x, y, { turn }, () => {
    for (let i = 0; i < 3; i++) p.disc(r * 0.58 * Math.cos((i * TAU) / 3), r * 0.58 * Math.sin((i * TAU) / 3), r * 0.2, { fill: i ? 'graphite' : 'white', thick: 0 });
  });
  p.disc(x, y, Math.max(0.12, r * 0.18), { fill: 'graphite', thick: 0.03 });
}
function blades(p: Pen, x: number, y: number, r: number, turn: number): void {
  p.at(x, y, { turn }, () => {
    for (let i = 0; i < 4; i++) p.at(0, 0, { turn: i * 90 * DEG }, () => p.shape([[0.2, -0.12], [r * 0.5, -0.45], [r, -0.35], [r, 0.4], [r * 0.5, 0.3], [0.2, 0.12]], { fill: 'sky', round: 0.12 }));
  });
  p.disc(x, y, 0.34, { fill: 'graphite' });
}

export default defineLesson({
  symbols: {
    F: { name: 'strongest pull', color: 'force', unit: 'N', digits: 1 },
    mu: { name: 'grip', sign: 'μ', digits: 2 },
    T: { name: 'tension', color: 'force', unit: 'N' },
  },

  steps: [
    {
      say: 'A motor often sits far from the part it drives. A row of gears between them rattles and wears. One {goal:belt} does the same job, light and quiet.',
      alt: 'A motor on the left drives a fan on the right through a row of four gears that shake. Then the gears are gone, and a single belt around two wheels turns the fan.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        const y = 0.2, m = 0.2, turn = -t * 1.8, swap = ease(t, 4, 4.8) * (1 - ease(t, 8.6, 9)), shake = 0.035 * Math.sin(t * 50), at = [-4.6, -2.6, -0.2, 3.4], teeth = [8, 12, 12, 24];
        p.floor(-4);
        p.box(-4.6, -2.2, 1.7, 3.4, { fill: 'shell', round: 0.25 });
        face(p, -4.6, -2, 1.4, swap > 0.5 ? 'happy' : 'worried');
        p.box(3.4, -2.2, 0.5, 3.6, { fill: 'graphite', round: 0.1 });
        p.fade(1 - swap, () => {
          let a = turn;
          for (let i = 0; i < 4; i++) {
            if (i) a = meshed(a, teeth[i - 1], teeth[i]);
            if (i === 1 || i === 2) p.box(at[i], -2, 0.3, 4, { fill: 'graphite', round: 0.08 });
            gear(p, at[i], y + (i % 2 ? shake : -shake), teeth[i], m, a, { fill: i ? 'brass' : 'steel' });
          }
          blades(p, 3.4, y, 2.4, -turn / 3 - 60 * DEG);
          for (const [i, x] of [-3.8, -1.4, 1].entries()) p.arc(x, y + 1.5, 0.3 + 0.25 * ((t * 2 + i / 3) % 1), 50 * DEG, 130 * DEG, 'danger', { width: 0.09, alpha: 1 - ((t * 2 + i / 3) % 1) });
        });
        p.fade(swap, () => {
          pulley(p, -4.6, y, 0.8, turn, 'steel');
          pulley(p, 3.4, y, 2.4, turn / 3, 'brass');
          belt(p, loop([{ x: -4.6, y, r: 0.86 }, { x: 3.4, y, r: 2.46 }]), t * 1.8 * 0.8);
          blades(p, 3.4, y, 2.2, turn / 3);
        });
        p.label(swap > 0.5 ? 'one belt' : 'rattle, rattle', -1, 4, swap > 0.5 ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'Nothing hooks the belt to its wheel. It holds by friction alone, so it needs {T:tension} that {force:presses} it on.',
      alt: 'Close view of the motor wheel. With a loose belt the wheel spins and the belt stands still. When the belt is pulled tight, orange arrows press it on the wheel, and both move together.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        // Seconds that the belt has really moved along: hardly at first, then as fast as the rim.
        const tight = ease(t, 3.4, 4.4), R = 2.3, x = -1.9, w = 1.3, moved = 0.12 * Math.min(t, 4) + Math.max(0, t - 4), loose = 0.3 * (1 - tight), slack = 0.55 * (1 - tight);
        p.mat();
        pulley(p, x, 0, R, -w * t, 'steel');
        const points: P[] = [];
        for (let i = 0; i <= 16; i++) points.push([5.9 - (i / 16) * (5.9 - x), -R - 0.14 - loose - slack * Math.sin((i / 16) * Math.PI)]);
        for (let i = 1; i <= 40; i++) points.push([x - (R + 0.14 + loose) * Math.sin((i / 40) * Math.PI), -(R + 0.14 + loose) * Math.cos((i / 40) * Math.PI)]);
        for (let i = 1; i <= 16; i++) points.push([x + (i / 16) * (5.9 - x), R + 0.14 + loose - slack * Math.sin((i / 16) * Math.PI)]);
        p.bleed(() => belt(p, points, moved * w * R, 0.36));
        for (let i = 0; i < 7; i++) {
          const a = (90 + 30 * i) * DEG, c = Math.cos(a), s = Math.sin(a), long = 1.17 * tight;
          p.arrow(x + (R + 0.4 + loose + long) * c, (R + 0.4 + loose + long) * s, -long * c, -long * s, 'force', { width: 0.24 });
        }
        for (const side of [-1, 1]) p.arrow(3, side * (R + 0.69), 0.4 + 1.8 * tight, 0, 'force', { width: 0.26 });
        p.label(tight > 0.5 ? 'pressed on: it grips' : 'loose: it slips', 2.6, 0.5, tight > 0.5 ? 'goal' : 'danger', 'up');
        p.label('tension', 4.1, R + 0.9, 'force', 'up');
      },
    },
    {
      say: 'Push the roller down. The {T:tighter} the belt, the harder it can {F:pull}. This fan needs 10 N before it follows.',
      alt: 'A belt drive with a roller under a yellow knob. Lower is tighter. A bar for the strongest pull grows. Below a mark at 10 newtons the belt slips, above it the fan runs with the motor.',
      seconds: 6,
      drag: { T: { label: 'Tension', min: 6, max: 40, value: 8, step: 1, at: ({ T }) => [-0.7, 3.25 - 0.036 * T + 0.36] } },
      numbers: ({ T }) => ({ mu: GRIP, F: GRIP * T }),
      formula: 'F = mu * T',
      twice: 'Twice the {T:tension}: twice the {F:pull} before the belt slips.',
      draw(p, t, { T, F }) {
        const need = 10, grips = F >= need, y = 1.1, roller = 3.25 - 0.036 * T, run = t * (grips ? 2 : 0.5) * 0.62, x0 = -5, wide = 0.41;
        p.mat();
        p.box(-0.7, roller + 0.9, 0.3, 1.1, { fill: 'graphite', round: 0.1 });
        pulley(p, -4.3, y, 0.62, (-t * 1.24) / 0.62 * (grips ? 1 : 2.5), 'steel');
        pulley(p, 3.4, y, 1.75, -run / 1.75, 'brass');
        belt(p, loop([{ x: -4.3, y, r: 0.7 }, { x: -0.7, y: roller, r: -0.45 }, { x: 3.4, y, r: 1.84 }]), run);
        p.disc(-0.7, roller, 0.36, { fill: 'graphite' });
        blades(p, 3.4, y, 1.7, -run / 1.75);
        p.label(grips ? 'the fan follows' : 'it slips!', grips ? 3.4 : -4.3, grips ? y - 2 : y - 0.8, grips ? 'goal' : 'danger', 'down');
        p.box(0, -3.1, 11.2, 1.9, { fill: 'white', round: 0.25 });
        p.box(x0 + (F * wide) / 2, -3.1, F * wide, 0.7, { fill: 'force', round: 0.1, thick: 0.05 });
        p.line([[x0 + need * wide, -2.3], [x0 + need * wide, -3.9]], 'signal', { width: 0.1 });
        p.label('fan needs 10 N', x0 + need * wide, -3.85, 'signal', 'down');
        p.label(`${num(F, 1)} N`, x0 + F * wide, -3.1, 'force', 'right');
      },
    },
    {
      say: 'A belt can also be too {T:tight}. Then it squeezes the shafts, their bearings rub, and the motor has too little {torque:strength} left for the fan.',
      alt: 'Above, a belt squeezes two shafts towards each other. Below, a graph over tension: the pull that grips climbs, the pull the motor has left falls. Only between them the fan gets enough.',
      seconds: 9,
      still: 3.9,
      rule: 'Tighten a belt until it just does not slip under its hardest load, and no further.',
      draw(p, t) {
        const T = track(t, [[0, 6], [3.6, 36], [4.4, 36], [7.6, 78], [8.4, 78], [9, 6]]), y = 2.7, pull = Math.min(GRIP * T, spare(T)), k = T / 80;
        const speed = clamp(pull / 13), run = t * 1.4;
        p.mat();
        pulley(p, -4, y, 0.62, 0, 'steel');
        pulley(p, 3.6, y, 1.4, 0, 'brass');
        belt(p, loop([{ x: -4, y, r: 0.72 }, { x: 3.6, y, r: 1.5 }]), run * speed);
        // The belt drags both shafts together, and they grind in their bearings.
        p.arrow(-3.9, y, 0.2 + 2 * k, 0, 'force', { width: 0.36 });
        p.arrow(3.5, y, -0.2 - 2 * k, 0, 'force', { width: 0.36 });
        for (const x of [-4, 3.6]) p.arc(x, y, 0.34, 0, TAU, 'danger', { width: 0.16, alpha: ease(T, 40, 75) });
        const g = axes(p, { x: 0, y: -2, w: 11.4, h: 5, from: [0, 0], to: [82, 27], names: ['tension', 'pull'] });
        const fine: P[] = [g.at(26, 13)];
        for (let a = 26; a <= 58.75; a += 0.75) fine.push(g.at(a, Math.min(GRIP * a, spare(a))));
        p.area([...fine, g.at(58.75, 13)], 'goal', 0.3);
        g.curve((a) => GRIP * a, 'force', { until: 52 });
        g.curve(spare, 'torque');
        p.line([g.at(0, 13), g.at(82, 13)], 'signal', { width: 0.06, dash: true });
        g.dot(T, pull, 'signal', 0.24);
        p.label(pull >= 13 ? 'enough for the fan' : T < 40 ? 'slips' : 'bearings rub', ...g.at(T, pull), pull >= 13 ? 'goal' : 'danger', pull >= 13 ? 'up' : T < 40 ? 'right' : 'down');
        p.label('grip', ...g.at(51, 25.5), 'force', 'right');
        p.label('left in the motor', ...g.at(20, spare(20)), 'torque', 'up');
        p.label('fan needs', ...g.at(73, 13), 'signal', 'up');
      },
    },
    {
      say: 'Belts move printer heads and distant robot joints. In the game, the fan needs more {F:pull} and then less again: watch for slip and heat.',
      alt: 'A printer head is clamped to a belt between two wheels. The belt carries it left and right while it prints a small robot, layer by layer.',
      seconds: 8,
      still: 6,
      draw(p, t) {
        const x = 2.4 * Math.sin((t / 8) * TAU * 4), y = 3.2, layers = clamp(t / 7.2), top = -3.5 + 3.4 * layers, turn = -x / 0.6;
        p.floor(-4);
        for (const side of [-1, 1]) p.box(side * 5.1, -0.2, 0.7, 7.6, { fill: 'graphite', round: 0.15 });
        pulley(p, -5.1, y, 0.6, turn, 'steel');
        pulley(p, 5.1, y, 0.6, turn, 'steel');
        belt(p, loop([{ x: -5.1, y, r: 0.68 }, { x: 5.1, y, r: 0.68 }]), x);
        p.box(0, -3.75, 5.6, 0.4, { fill: 'steel', round: 0.1 });
        // The finished robot, uncovered from below.
        p.fade(0.18, () => robot(p, 0, -3.5, { size: 3.6 }));
        p.window(0, top - 6, 6, () => robot(p, 0, -3.5, { size: 3.6, mood: 'happy' }));
        p.box(x, y - 0.68, 1.5, 0.5, { fill: 'sky', round: 0.1 });
        const tip = Math.max(-2.9, Math.min(1.6, top + 0.5));
        p.box(x, (y - 0.9 + tip + 0.4) / 2, 0.5, y - 0.9 - tip - 0.2, { fill: 'shell', round: 0.12 });
        p.shape([[x - 0.35, tip + 0.4], [x + 0.35, tip + 0.4], [x + 0.08, tip - 0.1], [x - 0.08, tip - 0.1]], { fill: 'brass' });
        const speed = Math.cos((t / 8) * TAU * 4) * during(t, 0, 8, 0.2);
        p.arrow(x + Math.sign(speed) * 0.9, y - 0.7, 1.3 * speed, 0, 'velocity', { width: 0.28 });
      },
    },
  ],

  live: {
    formula: 'F = mu * T',
    say: ({ need }) => `Right now the fan needs {F:${num(need)} N} of pull.`,
  },
  won: ({ most }) => `With its blades wide open the fan needed {F:${num(most)} N} of pull: only a belt with ${num(most / GRIP)} N of {T:tension} grips that hard. When they closed, a loose belt was enough, and the bearings could cool.`,
});
