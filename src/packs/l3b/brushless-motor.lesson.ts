import { axes, DEG, defineLesson, during, ease, num, robot, spring, swing, TAU } from '@lesson';
import type { P, Pen } from '@lesson';
import { clock, coilRing, magnet, pointer } from './learn-l3b-electric.ts';

const STRONGEST = 1.6; // N·m of the motor in the game, with the field exactly across

/**
 * The motor of the game: six coils stand still in the middle, the rim with the magnets turns around them.
 * `turn` is where the magnets point, `field` where the coils pull, both counted like a clock.
 */
function outrunner(p: Pen, x: number, y: number, r: number, turn: number, field: number): void {
  p.disc(x, y, r, { fill: 'rubber', thick: 0.14 });
  p.disc(x, y, r * 0.88, { fill: 'shell', thick: 0 });
  for (let i = 0; i < 16; i++) {
    const a = turn + ((i + 0.5) * TAU) / 16;
    p.box(...clock(r * 0.78, a, x, y), r * 0.24, r * 0.16, { fill: i < 4 || i > 11 ? 'rose' : 'sky', turn: -a, round: r * 0.03, thick: 0.03 });
  }
  p.disc(x, y, r * 0.2, { fill: 'iron', thick: 0 });
  coilRing(p, x, y, r * 0.42, 6, r * 0.25, (_, a) => Math.abs(Math.cos(field - a)));
}

export default defineLesson({
  symbols: {
    T: { name: 'twist', color: 'torque', unit: 'N·m', digits: 1 },
    T_max: { name: 'strongest twist', color: 'torque', unit: 'N·m', digits: 1 },
    a: { name: 'lead', sign: 'α', color: 'electric', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'Carry a magnet around a compass. The {signal:needle} chases it, round and round. Nothing touches it, so nothing wears out.',
      alt: 'A bar magnet moves in a circle around a compass. The needle follows a little behind.',
      seconds: 6,
      still: 2,
      draw(p, t) {
        const a = (t / 6) * TAU + 0.4;
        p.mat();
        p.disc(0, 0, 2.75, { fill: 'brass', thick: 0.16 });
        p.disc(0, 0, 2.45, { fill: 'white', thick: 0 });
        for (let i = 0; i < 24; i++) p.line([clock(i % 6 ? 2.2 : 2, (i * TAU) / 24), clock(2.35, (i * TAU) / 24)], 'graphite', { width: 0.05 });
        magnet(p, 0, 0, 3.7, 0.5, a - 0.45);
        p.disc(0, 0, 0.22, { fill: 'graphite' });
        magnet(p, ...clock(3.85, a), 1.5, 0.9, a);
        p.twist(0, 0, 2.6, Math.PI / 2 - a + 0.45 - 0.15, -0.9, 'signal', { width: 0.24, alpha: 0.85 });
      },
    },
    {
      say: 'Now six coils do it, and stand still. Electronics switch them in turn: the {a:field} runs round, and the rim of {signal:magnets} chases it.',
      alt: 'A wheel with magnets in its rim turns around six fixed coils. The glow of the coils and a teal arrow run ahead, a dark arrow on the rim follows.',
      seconds: 8,
      still: 3,
      draw(p, t) {
        const turn = (t / 8) * TAU, field = turn + 90 * DEG;
        p.mat();
        outrunner(p, 0, 0.1, 4.3, turn, field);
        pointer(p, 0, 0.1, 2.6, turn, 'signal', 0.32);
        pointer(p, 0, 0.1, 2.6, field, 'electric', 0.4);
        p.label('field', ...clock(3.1, field, 0, 0.1), 'electric', 'up');
        p.label('magnets', ...clock(3.1, turn, 0, 0.1), 'signal', 'up');
      },
    },
    {
      say: 'How far {a:ahead} should the field run? Turn it. Only the part that pulls {T:sideways} turns the wheel.',
      alt: 'The magnets point up. The player turns the field arrow. The violet twist is zero when both point the same way and largest at a quarter turn.',
      seconds: 3,
      still: 1.2,
      drag: { a: { label: 'Lead of the field', min: 0, max: Math.PI, value: 15 * DEG, step: 5 * DEG, at: ({ a }) => clock(3.1, a, 0, -0.5) } },
      numbers: ({ a }) => ({ T: STRONGEST * Math.sin(a) }),
      draw(p, _, { a, T }) {
        const x = 0, y = -0.5, tip = clock(3.1, a, x, y), pull = T / STRONGEST;
        p.mat();
        // The wheel gives way a little: that is what the twist does.
        outrunner(p, x, y, 3.75, 0, a);
        p.arc(x, y, 1.1, 90 * DEG - a, 90 * DEG, 'electric', { width: 0.12 });
        pointer(p, x, y, 2.6, 0, 'signal', 0.32);
        p.line([[x, tip[1]], [x, y]], 'electric', { width: 0.08, dash: true });
        pointer(p, x, y, 3.1, a, 'electric', 0.4);
        if (pull > 0.05) p.arrow(x, tip[1], tip[0] - x - 0.3, 0, 'torque', { width: 0.3 });
        p.twist(x, y, 4.35, 118 * DEG, -pull * 95 * DEG, 'torque', { width: 0.42 });
        p.label(`${num(T, 1)} N·m`, -4.1, 3, 'torque', 'up');
        p.label(a > 170 * DEG ? 'straight against: no twist' : pull < 0.02 ? 'the same way: no twist' : pull < 0.3 ? 'mostly along: little twist' : pull > 0.99 ? 'all sideways' : 'partly sideways', 0, -4.4, 'electric', 'down');
      },
    },
    {
      say: 'This curve is a {T:sine}. No lead, no twist. A quarter turn ahead pulls hardest. Further round, it fades again.',
      alt: 'A field arrow turns from zero to half a turn ahead of the magnets. The wheel stretches a spring. A dot runs over a hill: zero, 1.6 newton metres at 90 degrees, zero.',
      seconds: 8,
      still: 4,
      formula: 'T = T_max * sin(a)',
      twice: 'Twice the current: twice the {T_max:strongest twist}. The {a:lead} decides how much of it you get.',
      numbers: (_, t) => {
        const a = Math.PI * (ease(t, 0.4, 3.6) + ease(t, 4.4, 7.6)) / 2;
        return { a, T_max: STRONGEST, T: STRONGEST * Math.sin(a) };
      },
      draw(p, _, { a, T }) {
        const x = -2.9, y = 2.05;
        p.mat();
        outrunner(p, x, y, 2.45, 0, a);
        pointer(p, x, y, 1.75, 0, 'signal', 0.26);
        pointer(p, x, y, 2.05, a, 'electric', 0.32);
        // The twist pulls a spring, which gets longer the more it is pulled.
        const wx = 3, wy = 3, end = 0.75 + 1.1 * (T / STRONGEST);
        p.box(wx, 0, 3.4, 0.4, { fill: 'graphite', round: 0.1 });
        p.bar([wx, wy], [wx, 0.1], 0.34, { fill: 'graphite' });
        spring(p, [wx - 0.95, 0.1], [wx - 0.95, end], { turns: 5, width: 0.6 });
        p.disc(wx, wy, 0.95, { fill: 'steel' });
        p.disc(wx, wy, 0.3, { fill: 'graphite' });
        p.line([[wx - 0.95, wy], [wx - 0.95, end]], 'graphite', { width: 0.09 });
        p.twist(wx, wy, 1.4, 165 * DEG, -(T / STRONGEST) * 170 * DEG, 'torque', { width: 0.3 });
        const graph = axes(p, { x: 0, y: -2.7, w: 11.2, h: 4, from: [0, 0], to: [180, 1.8], names: ['lead °', 'twist, N·m'], marksX: [0, 45, 90, 135], marksY: [0.8, 1.6] });
        const twist = (deg: number) => STRONGEST * Math.sin(deg * DEG);
        graph.under(twist, 'torque', 0.2, 0, a / DEG);
        graph.curve(twist, 'torque');
        graph.now(a / DEG, 'electric');
        graph.dot(a / DEG, T, 'torque', 0.2);
        p.label(`${num(T, 1)} N·m`, ...graph.at(a / DEG, T), 'torque', a < 1.5 ? 'left' : 'right');
      },
    },
    {
      say: 'Drones, e-bikes and humanoid joints do this all the time. In the game, the {signal:magnets} stand anywhere: you point the {a:field}.',
      alt: 'A robot waves. In each shoulder a small motor turns: teal arrow ahead, dark arrow behind. A drone hovers next to it.',
      seconds: 6,
      still: 1.5,
      draw(p, t) {
        const s = 1.9, x = -1.9, y = -4.1, raise = swing(t, 3), lift = swing(t, 6);
        const shoulders: P[] = [[x - 0.86 * s, y + 2.2 * s], [x + 0.86 * s, y + 2.2 * s]];
        const hand: P = [x + 2 * s, y + (2.2 + 0.2 + 0.75 * raise) * s];
        p.floor(y);
        robot(p, x, y, { size: 4 * s, mood: 'happy', look: 0.8, right: hand });
        shoulders.forEach((at, i) => {
          const turn = i ? 1.4 - 1.4 * raise : 0, way = i ? (Math.sin((t / 3) * TAU) > 0 ? -1 : 1) : 0;
          outrunner(p, ...at, 0.95, turn, turn + way * 90 * DEG);
          pointer(p, ...at, 0.6, turn, 'signal', 0.16);
          if (way) pointer(p, ...at, 0.75, turn + way * 90 * DEG, 'electric', 0.2);
        });
        const dx = 3.8, dy = 2.6 + 0.5 * lift;
        p.bar([dx - 1.4, dy], [dx + 1.4, dy], 0.22, { fill: 'graphite' });
        p.box(dx, dy - 0.1, 1.1, 0.6, { fill: 'shell', round: 0.2 });
        for (const side of [-1, 1]) {
          p.box(dx + side * 1.3, dy + 0.3, 0.5, 0.45, { fill: 'iron', round: 0.06 });
          p.box(dx + side * 1.3, dy + 0.62, 0.4 + 1.1 * Math.abs(Math.cos(t * 23 + side)), 0.1, { fill: 'sky', round: 0.05, thick: 0.03 });
          p.arrow(dx + side * 1.3, dy + 0.75, 0, 0.8 + 0.15 * during(t, 1, 3), 'force', { width: 0.22 });
        }
      },
    },
  ],
  live: { formula: 'T = T_max * sin(a)', say: ({ need }) => `A ramp needs {T:${num(need, 1)} N·m}.` },
  won: ({ a, T, need }) => `On the last climb your field ran {a:${num(Math.abs(a / DEG))}°} ahead of the magnets, to the ${a < 0 ? 'left' : 'right'}. So {T:${num(Math.abs(T), 1)} N·m} pulled sideways, and the ramp needs ${num(need, 1)}.`,
});
