import { axes, clamp, defineLesson, ease, flag, mix, num, rover, TAU, track, wheel } from '@lesson';
import type { P, Pen } from '@lesson';

const R = 0.03, ROUND = TAU * R; // the wheel of the game, metres

/** A wheel with a blob of paint on its rim. `x` is how far it has rolled; the blob starts at the bottom. */
function painted(p: Pen, x0: number, x: number, road: number, r: number): void {
  const a = -Math.PI / 2 - x / r;
  for (let i = 0; i * TAU * r <= x + 1e-6; i++) p.box(x0 + i * TAU * r, road + 0.03, 0.5, 0.16, { fill: 'velocity', round: 0.07, thick: 0 });
  wheel(p, x0 + x, road + r, r, a);
  p.disc(x0 + x + (r - 0.12) * Math.cos(a), road + r + (r - 0.12) * Math.sin(a), 0.2, { fill: 'velocity', thick: 0.02 });
}
const ghost = (p: Pen, x: number, road: number, size: number, wheels?: number) => p.fade(0.5, () => rover(p, x, road, { size, fill: 'velocity', wheels }));
function ice(p: Pen, a: number, b: number, road: number): void {
  p.box((a + b) / 2, road - 0.08, b - a, 0.34, { fill: '#e2f3ff', round: 0.1, thick: 0.03 });
  for (let x = a + 0.5; x < b - 0.4; x += 1.1) p.line([[x, road - 0.12], [x + 0.35, road + 0.02]], 'white', { width: 0.06 });
}

export default defineLesson({
  symbols: {
    d: { name: 'distance', color: 'signal', unit: 'm', digits: 2 },
    n: { name: 'turns', color: 'velocity', digits: 2 },
    r: { name: 'wheel radius', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'Without a camera, a robot vacuum measures distance by its wheels. Paint on the rim shows how: one mark per {n:turn}, every {d:step} the same length.',
      alt: 'A big and a small wheel roll along, each with a blob of blue paint on the rim. They print blue marks, far apart for the big wheel, close together for the small one.',
      seconds: 8, still: 7,
      draw(p, t) {
        const x = 9 * clamp(t / 7), top = 0.6, low = -3.4, x0 = -4.6;
        p.floor(low);
        p.bleed(() => p.box(0, top - 0.14, 16, 0.28, { fill: 'stone', round: 0, thick: 0.08 }));
        painted(p, x0, x, top, 1.25);
        painted(p, x0, x, low, 0.62);
        const big = TAU * 1.25, small = TAU * 0.62;
        if (x > big + 0.3) p.measure([x0, top - 0.75], [x0 + big, top - 0.75], 'one turn', 'signal', { side: 'down' });
        if (x > small + 0.3) p.measure([x0, low - 0.8], [x0 + small, low - 0.8], 'one turn', 'signal', { side: 'down' });
      },
    },
    {
      say: 'Roll the wheel yourself. Its rim lays itself flat on the road, like tape. Count the {n:turns}, and you know the {d:distance}.',
      alt: 'A wheel that can be rolled along. A dark tape comes off its rim and lies on the road: 18.8 centimetres for every turn.',
      seconds: 4, still: 1,
      drag: { n: { label: 'Turns of the wheel', min: 0, max: 2, value: 0.3, step: 0.05, at: ({ n }) => [-4.9 + n * 4.9, 1.1] } },
      numbers: ({ n }) => ({ n, r: R, d: n * ROUND }),
      formula: 'd = n * 2 pi r',
      twice: 'Twice the {n:turns}, or a wheel twice as big: twice the {d:distance}.',
      draw(p, t, { n, d }) {
        const road = -1.1, circle = 4.9, r = circle / TAU, x0 = -4.9, x = x0 + n * circle;
        // The wheel is drawn with its true rim: one turn is exactly one length of tape.
        p.floor(road);
        for (let i = 0; i <= 2; i++) {
          p.line([[x0 + i * circle, road - 0.3], [x0 + i * circle, road - 0.75]], 'white', { width: 0.09 });
          p.text(`${i}`, x0 + i * circle, road - 1.1, { size: 0.5 });
        }
        p.line([[x, road + r], [x, 1.1]], 'steel', { width: 0.14 });
        wheel(p, x, road + r, r, -n * TAU);
        const left = clamp(1 - (n % 1 || (n > 0 ? 1 : 0)));
        if (left > 0.01) p.arc(x, road + r, r + 0.04, -Math.PI / 2, -Math.PI / 2 + left * TAU, 'signal', { width: 0.2 });
        if (n > 0) p.line([[x0, road + 0.06], [x, road + 0.06]], 'signal', { width: 0.24 });
        const a = -Math.PI / 2 - n * TAU;
        p.disc(x + r * 0.8 * Math.cos(a), road + r + r * 0.8 * Math.sin(a), 0.15 + 0.03 * Math.sin((t * TAU) / 2), { fill: 'velocity', thick: 0 });
        p.label(`${num(n, 2)} turns`, x, 1.3, 'velocity', 'up');
        if (n > 0) p.measure([x0, road - 1.9], [x, road - 1.9], `${num(d, 2)} m`, 'signal', { side: 'down' });
      },
    },
    {
      say: 'On ice, the count goes wrong. {n:Spinning} wheels count too much. Braked wheels stop counting, but the robot {danger:slides} on.',
      alt: 'Two rovers on ice, each with a blue ghost at its counted place. One spins its wheels and its ghost runs ahead. The other brakes, slides on, and its ghost stays behind.',
      seconds: 8, still: 6.2,
      draw(p, t) {
        const size = 2.5, r = 0.36 * (size / 2);
        const row = (road: number, real: number, count: number, text: string) => {
          ice(p, -2, 5.8, road);
          const gap = Math.abs(count - real);
          if (gap > 0.1) ghost(p, count, road, size, -count / r);
          rover(p, real, road, { size, wheels: -count / r });
          if (gap > 0.4) p.measure([real, road + 2.5], [count, road + 2.5], '', 'danger');
          p.label(gap > 0.4 ? text : 'real place', gap > 0.4 ? (real + count) / 2 : real, road + 2.5, gap > 0.4 ? 'danger' : 'goal', 'up');
        };
        const top = 0.8, low = -3.6, spin = track(t, [[0.3, -4.4], [6.2, 4.2]]), hold = track(t, [[0.3, -4.4], [3.4, -0.6]]), glide = t < 2.6 ? hold : mix(track(2.6, [[0.3, -4.4], [3.4, -0.6]]), 3.8, 1 - (1 - clamp((t - 2.6) / 3.6)) ** 2);
        p.floor(low);
        p.bleed(() => p.box(0, top - 0.14, 16, 0.28, { fill: 'stone', round: 0, thick: 0.08 }));
        row(top, spin < -1 ? spin : -1 + (spin + 1) * 0.2, spin, 'counted too much');
        row(low, glide, Math.min(hold, glide), 'counted too little');
      },
    },
    {
      say: 'After the ice, the wheels count well again, but the {danger:gap} stays in the sum for good. The wheels cannot take it back.',
      alt: 'A graph of the counted distance and the real one. They part on the ice and then run side by side, never meeting again.',
      seconds: 8, still: 7.6,
      draw(p, t) {
        const graph = axes(p, { x: 0, y: 1.1, w: 11.7, h: 7.2, from: [0, 0], to: [10, 10], names: ['time', 'distance'] }), now = clamp(t / 6.6) * 10;
        const real = (a: number) => (a < 3 ? a : a < 5 ? 3 + 0.2 * (a - 3) : a - 1.6), count = (a: number) => a;
        p.area([graph.at(3, 0), graph.at(5, 0), graph.at(5, 10), graph.at(3, 10)], '#7fb6de', 0.35);
        p.text('ice', ...graph.at(4, 9.2), { size: 0.5 });
        graph.curve(real, 'goal', { until: now, width: 0.15 });
        graph.curve(count, 'velocity', { until: now, width: 0.15 });
        const [x, y] = graph.at(now, count(now)), [, low] = graph.at(now, real(now));
        if (now > 3.6) p.line([[x, y], [x, low]], 'danger', { width: 0.16 });
        for (const a of [6, 7.2, 8.4]) if (now > a) p.line([graph.at(a, count(a)), graph.at(a, real(a))], 'danger', { width: 0.07, alpha: 0.6 });
        graph.dot(now, count(now), 'velocity', 0.2);
        graph.dot(now, real(now), 'goal', 0.2);
        p.label('counted', x, y, 'velocity', 'left');
        if (now > 1.5) p.label('real', x, low - 0.1, 'goal', 'down');
        const road = -4.1, at = (way: number) => -4.4 + way * 0.9;
        p.floor(road);
        ice(p, at(2.2), at(4.4), road);
        if (now > 3.4) ghost(p, at(count(now)), road, 1.5);
        rover(p, at(real(now)), road, { size: 1.5, wheels: -(count(now) * 0.9) / 0.27 });
      },
    },
    {
      say: 'So robots look for a {goal:known mark} now and then and start the count afresh. In the game one flag stands just before the ice.',
      alt: 'A rover and its blue ghost drive apart. The rover sees a flag at a known place, and the ghost jumps back onto it.',
      seconds: 8, still: 5.2,
      draw(p, t) {
        const road = -2.8, x = track(t, [[0.2, -4.2], [7.6, 3.2]]), drift = mix(0.9, 1.7, clamp(t / 4)) * (1 - ease(t, 4.3, 4.8)), mark = 1.9, sees = t > 3.2 && t < 5;
        p.floor(road);
        p.at(mark, road, { scale: 1.9 }, () => flag(p, 0, 0));
        if (sees) p.area([[x + 0.8, road + 1.8], [mark + 0.1, road + 2.6], [mark + 0.1, road + 1.2]], 'signal', 0.25);
        if (drift > 0.05) ghost(p, x + drift, road, 2.7);
        rover(p, x, road, { size: 2.7, mood: t > 4.6 ? 'happy' : 'calm' });
        p.label(t > 4.6 ? 'count corrected' : 'counted', x + drift, road + 2.7, 'velocity', 'up');
        const ends: P = [mark, road - 0.5];
        p.label('flag: 6.0 m', ...ends, 'goal', 'down');
      },
    },
  ],
  live: {
    formula: 'd = n * 2 pi r',
    say: ({ need, left }) => (left ? `The green hatch is {d:${num(need, 2)} m} from the start.` : 'All four balls are in.'),
  },
  won: ({ slip, resets, time, dry, icy }) => `Four balls in ${num(time)} s, with up to ${num(dry, 2)} m/s on the dry floor and ${num(icy, 2)} m/s on ice. ${resets > 0 ? 'The count had slipped, and the flag set it right.' : `Ghost and robot were never more than ${num(Math.max(0.1, slip * 100), 1)} cm apart at a hatch.`} The {d:distance} is true only while the {n:turns} grip.`,
});
