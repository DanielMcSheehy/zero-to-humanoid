import { chip, crate, DEG, defineLesson, during, ease, gear, meshed, num, robot, rope, swing, track, wire } from '@lesson';
import type { P, Pen } from '@lesson';
import { bow, clock } from './learn-l3b-electric.ts';

const MIDDLE = 1.5, EACH = 90; // the servo of the game: 1.5 ms is straight, and 1 ms more would be 90 degrees further

/** The blue box of a small servo, with its white arm on the shaft. `a` counts like a clock, 0 is up. */
function servo(p: Pen, x: number, y: number, size: number, a: number, long = 3): void {
  p.at(x, y, { scale: size }, () => {
    p.box(0, -0.75, 3.5, 0.34, { fill: 'graphite', round: 0.08 });
    p.box(0, -0.55, 2.5, 3, { fill: 'sky', round: 0.22, thick: 0.14 });
    p.disc(0, 0, 0.85, { fill: 'graphite', thick: 0.05 });
  });
  const tip = clock(long, a, x, y);
  p.bar([x, y], tip, 0.62 * size, { fill: 'shell' });
  p.disc(x, y, 0.3 * size, { fill: 'steel' });
  for (let i = 2; i < 5; i++) p.disc(...clock((long * i) / 5, a, x, y), 0.08 * size, { fill: 'graphite', thick: 0 });
}

export default defineLesson({
  symbols: {
    a: { name: 'angle', color: 'signal', unit: '°' },
    k: { name: 'degrees per ms', unit: '°/ms' },
    p: { name: 'pulse', color: 'electric', unit: 'ms', digits: 2 },
    p_mid: { name: 'middle pulse', unit: 'ms', digits: 1 },
  },
  steps: [
    {
      say: 'A robot\'s arm should stay where you put it. Push this one away, and it swings back to its {a:angle}. A plain motor would not. This is a servo.',
      alt: 'A finger pushes the white arm of a small blue servo to the side. As soon as the finger lets go, the arm swings back to a dashed line.',
      seconds: 7,
      still: 1.7,
      draw(p, t) {
        const x = -0.6, y = -1.6, home = 20 * DEG;
        const off = 34 * DEG * (ease(t, 0.7, 1.7) - ease(t, 2.2, 2.6)) - 34 * DEG * (ease(t, 3.8, 4.8) - ease(t, 5.3, 5.7)), a = home + off;
        const push = during(t, 0.4, 2.2, 0.2) - during(t, 3.5, 5.3, 0.2), tip = clock(4, a, x, y);
        p.mat();
        p.line([[x, y], clock(5.4, home, x, y)], 'signal', { width: 0.08, dash: true });
        servo(p, x, y, 1.15, a, 4.7);
        if (Math.abs(off) > 0.03) p.twist(x, y, 2, 90 * DEG - a + Math.sign(off) * 0.2, off * 2.4, 'torque', { width: 0.34 });
        if (Math.abs(push) > 0.05) {
          // The finger, on the side it pushes from.
          const side = Math.sign(push), gap = 0.75, long = 1.6 * Math.abs(push);
          p.at(...tip, { turn: -a }, () => p.arrow(-side * (gap + long - 0.35), 0, side * long, 0, 'force', { width: 0.42 }));
        }
        p.label('its angle', ...clock(5.4, home, x, y), 'signal', 'right');
      },
    },
    {
      say: 'In the box are a small motor, gears and a {a:sensor} on the shaft. A chip compares asked and measured, and any {danger:gap} makes the motor turn.',
      alt: 'Inside the servo a small gear turns a big one. A sensor sends the measured angle to a chip. The red gap between the asked and the real angle shrinks to nothing.',
      seconds: 8,
      still: 1.45,
      draw(p, t) {
        const asked = (t > 0.8 && t < 4.6 ? 55 : -20) * DEG;
        const a = t < 0.8 ? -20 * DEG : t < 4.6 ? (55 - 75 * Math.exp(-1.5 * (t - 0.8))) * DEG : (-20 + 75 * Math.exp(-1.5 * (t - 4.6))) * DEG;
        const gap = asked - a, x = 1.5, y = 0.4, big = 32 * 0.13 / 2, small = 8 * 0.13 / 2, mx = x - big - small;
        p.mat();
        p.box(-0.1, 0.1, 9.4, 5.2, { fill: 'sky', round: 0.4, thick: 0.18 });
        p.box(-0.1, 0.1, 8.8, 4.6, { fill: 'white', round: 0.25, thick: 0 });
        p.box(mx, y, 1.9, 1.9, { fill: 'graphite', round: 0.4 });
        const turn = Math.PI / 2 - a;
        gear(p, x, y, 32, 0.13, turn, { mark: false });
        gear(p, mx, y, 8, 0.13, meshed(turn, 32, 8, Math.PI), { fill: 'steel', mark: false });
        if (Math.abs(gap) > 0.02) p.area([[x, y], ...bow(x, y, 3.7, a, asked)], 'danger', 0.4);
        p.line([[x, y], clock(3.9, asked, x, y)], 'electric', { width: 0.16, dash: true });
        p.bar([x, y], clock(3.5, a, x, y), 0.44, { fill: 'shell' });
        p.disc(x, y, 0.42, { fill: 'signal' });
        if (Math.abs(gap) > 0.05) p.twist(mx, y, 1.35, 100 * DEG, Math.sign(gap) * Math.min(2.6, 0.4 + 2.4 * Math.abs(gap)), 'torque', { width: 0.3 });
        wire(p, [[x, y - 0.4], [x, -3.7], [-0.7, -3.7]], { color: 'signal', width: 0.1, flow: t * 0.5, beads: 5, bead: 'white' });
        wire(p, [[-2.4, -3.2], [mx, -3.2], [mx, y - 0.95]], { color: 'graphite', width: 0.1, flow: Math.abs(gap) > 0.05 ? t * 0.8 : 0, beads: 4, bead: 'electric' });
        chip(p, -1.6, -3.7, 'chip', { w: 1.9, h: 1, legs: 3 });
        p.label('sensor', x + 0.2, -2.9, 'signal', 'right');
        p.label('asked', ...clock(3.9, asked, x, y), 'electric', 'right');
        if (Math.abs(gap) > 0.12) p.label('gap', ...clock(2.9, (a + asked) / 2, x, y), 'danger', 'up');
      },
    },
    {
      say: 'You ask for an {a:angle} with a {p:pulse}: a wire goes on for one or two thousandths of a second. The length of the pulse is the message.',
      alt: 'A graph shows a pulse whose end the player drags. Below, the arm of a servo turns: a short pulse to the left, 1.5 milliseconds straight, a long pulse to the right.',
      seconds: 3,
      still: 1.5,
      formula: 'a = k * (p - p_mid)',
      twice: 'Twice as far from the {p_mid:middle pulse}: twice the {a:angle}. Shorter than the middle turns left.',
      drag: { p: { label: 'Length of the pulse', min: 1, max: 2, value: 1.1, step: 0.05, at: ({ p }) => [-4.4 + 4.2 * p, 3.1] } },
      numbers: ({ p }) => ({ k: EACH, p_mid: MIDDLE, a: EACH * (p - MIDDLE) }),
      draw(p, _, { p: pulse, a }) {
        const at = (ms: number) => -4.4 + 4.2 * ms, low = 2, high = 4.2, x = 0, y = -3.2;
        p.mat();
        p.box(0, 2.85, 11.2, 3.7, { fill: 'white', round: 0.25 });
        for (const ms of [0, 1, 1.5, 2]) {
          p.line([[at(ms), low - 0.12], [at(ms), low + 0.12]], '#8d97ad', { width: 0.06 });
          p.text(ms === 2 ? '2 ms' : String(ms), at(ms), 1.5, { size: 0.42, color: '#566080' });
        }
        p.line([[at(MIDDLE), low], [at(MIDDLE), high + 0.15]], '#8d97ad', { width: 0.05, dash: true });
        p.area([[at(0), low], [at(0), high], [at(pulse), high], [at(pulse), low]], 'electric', 0.25);
        p.line([[-5.2, low], [at(0), low], [at(0), high], [at(pulse), high], [at(pulse), low], [5.2, low]], 'electric', { width: 0.16 });
        for (let d = -45; d <= 45; d += 15) p.line([clock(3.5, d * DEG, x, y), clock(d % 45 ? 3.75 : 3.95, d * DEG, x, y)], 'white', { width: 0.09 });
        p.line([[x, y], [x, y + 3.95]], 'white', { width: 0.05, dash: true });
        if (Math.abs(a) > 2) p.area([[x, y], ...bow(x, y, 2.5, 0, a * DEG)], 'signal', 0.3);
        servo(p, x, y, 0.72, a * DEG, 3.2);
        p.label(`${num(pulse, 2)} ms`, at(pulse / 2), 3.1, 'electric', 'up');
        p.label(`${a > 0.5 ? '+' : ''}${num(a)}°`, ...clock(3.4, a * DEG, x, y), 'signal', a < 0 ? 'left' : 'right');
      },
    },
    {
      say: 'Now hang a weight on it. For the same {p:pulse} you still get the same {a:angle}: the servo feels the gap and pushes harder with its {torque:motor}.',
      alt: 'A crate is hung on the arm. The arm dips, then the violet torque arrow grows and lifts it back to the dashed line.',
      seconds: 7,
      still: 4.8,
      draw(p, t) {
        const x = -2.4, y = -0.6, asked = 62 * DEG, hung = t > 1.8, load = ease(t, 1.7, 2);
        const a = asked + (hung ? 17 * DEG * ease(t, 1.8, 2.2) * (1 - 0.94 * ease(t, 2.3, 3.4)) : 0), tip = clock(5, a, x, y);
        const twist = 0.25 + 2.2 * load * (0.35 + 0.65 * ease(t, 2, 3.2));
        p.mat();
        p.line([[x, y], clock(6, asked, x, y)], 'electric', { width: 0.1, dash: true });
        servo(p, x, y, 1.05, a, 5);
        p.twist(x, y, 1.75, 90 * DEG - a - 0.2, twist, 'torque', { width: 0.36 });
        const drop = hung ? 0 : 1.6 * (1 - ease(t, 0.8, 1.8)), by = tip[1] - 2.1 - drop;
        rope(p, [hung ? tip : [tip[0], by + 1.7], [tip[0], by]], 0.1);
        crate(p, tip[0], by - 0.7, 1.5, '0.5 kg');
        p.label(t < 2 ? 'little to do' : t < 3 ? 'it dips' : 'pushes harder', x - 0.4, 1.9, t > 2 && t < 3 ? 'danger' : 'torque', 'up');
        p.label('same pulse', ...clock(5.4, asked, x, y), 'electric', 'up');
      },
    },
    {
      say: 'Toy robots have a servo in every joint, and you only say {a:which angle}. In the game, find the {p:pulse} that aims the pipe.',
      alt: 'A small robot dances. Next to each arm a row of short and long pulses shows the angle that the arm is sent.',
      seconds: 6,
      still: 2.4,
      draw(p, t) {
        const s = 1.95, x = 0, y = -4.1, left = track(t, [[0, 0], [1, 1], [2.4, 1], [3.4, 0.2], [4.6, 0.8], [6, 0]]), right = swing(t, 3);
        const reach = 1.42 * s;
        p.floor(y);
        const hand = (side: number, k: number): P => {
          const a = (-40 + 95 * k) * DEG;
          return [x + side * (0.86 * s + reach * Math.cos(a)), y + 2.2 * s + reach * Math.sin(a)];
        };
        robot(p, x, y, { size: 4 * s, mood: 'happy', left: hand(-1, left), right: hand(1, right) });
        for (const [side, k] of [[-1, left], [1, right]] as const) {
          p.box(x + side * 0.86 * s, y + 2.2 * s, 0.95, 0.95, { fill: 'graphite', round: 0.2 });
          p.disc(x + side * 0.86 * s, y + 2.2 * s, 0.28, { fill: 'steel', thick: 0.03 });
          const cx = side * 4.25, cy = -2.9, long = 0.45 + 0.55 * k, w = 2.9;
          p.box(cx, cy, w + 0.3, 1.5, { fill: 'white', round: 0.2 });
          const points: P[] = [];
          for (let i = 0; i < 2; i++) {
            const from = cx - w / 2 + 0.15 + i * (w / 2);
            points.push([from, cy - 0.4], [from, cy + 0.4], [from + long, cy + 0.4], [from + long, cy - 0.4], [from + w / 2, cy - 0.4]);
          }
          p.line(points.slice(0, 9), 'electric', { width: 0.12 });
        }
      },
    },
  ],
  live: {
    formula: 'a = k * (p - p_mid)',
    say: ({ measured }) => `The sensor measures {a:${num(measured)}°}.`,
  },
  won: ({ p, a, T }) => `At the end {p:${num(p, 2)} ms} meant {a:${num(a)}°}, weight or not. The servo measured its angle and held the weight by itself, with up to {torque:${num(T, 1)} N·m}.`,
});
