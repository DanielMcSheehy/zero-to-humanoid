import { axes, clamp, cross, DEG, defineLesson, during, ease, mix, num, TAU, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { cog, polar, walker } from './learn-l9-gears.ts';

/** As in the game: kg that the rotor adds at the foot with a ratio of 1. It grows with the square of the ratio. */
const ONE = 0.006;

/** The flat motor of the game from the front: coils stand around, the rotor turns inside. `on` lets the coils glow. */
function flatMotor(p: Pen, x: number, y: number, r: number, turn: number, on: number): void {
  p.disc(x, y, r, { fill: 'graphite' });
  for (let i = 0; i < 12; i++) {
    const at = polar(r * 0.8, (i / 12) * TAU, x, y);
    p.disc(...at, r * 0.16, { fill: 'brass', thick: 0.03 });
    p.fade(on, () => p.disc(...at, r * 0.1, { fill: 'electric', thick: 0 }));
  }
  p.disc(x, y, r * 0.6, { fill: 'steel', thick: 0.05 });
  p.disc(x, y, r * 0.38, { fill: 'graphite', thick: 0 });
  p.disc(...polar(r * 0.49, turn, x, y), r * 0.09, { fill: 'player', thick: 0.02 });
}
/** A plate of glass on the floor, whole or cracked. */
function glass(p: Pen, x: number, cracked: boolean): void {
  p.box(x, -3.98, 3.4, 0.3, { fill: cracked ? 'rose' : 'glass', round: 0.05 });
  if (cracked) for (const [a, b] of [[-0.9, -1.3], [-0.2, 0.2], [0.6, 1.2]]) p.line([[x + a, -3.84], [x + (a + b) / 2 + 0.12, -3.98], [x + b, -4.12]], 'danger', { width: 0.07 });
}

export default defineLesson({
  symbols: {
    m: { name: 'felt at the foot', color: 'danger', unit: 'kg', digits: 1 },
    m_1: { name: 'rotor alone', color: 'signal', unit: 'g', times: 1000 },
    n: { name: 'gear ratio', color: 'velocity' },
  },
  steps: [
    {
      say: 'A leg must give way when it lands. With {n:30} motor turns for one knee turn, it is {danger:stiff} and lands hard. With {n:7}, the knee bends in time.',
      alt: 'Two robots land on glass. The left one has a ratio of 30 to 1, its leg stays straight and the glass cracks. The right one has 7 to 1, its knee bends and the glass holds.',
      seconds: 6,
      still: 1.9,
      draw(p, t) {
        const fall = track(t, [[0.4, 0], [0.8, 0.25], [1.4, 1]]), after = t - 1.4, land = clamp(after / 0.3);
        p.floor(-4.2);
        for (const [x, ratio] of [[-3, 30], [3, 7]] as const) {
          const stiff = ratio === 30, cracked = stiff && after > 0.1, back = ease(t, 5.3, 6);
          const ankle: P = [x + 0.1, mix(-1.9, -3.45, fall) + 1.55 * back], give = stiff ? 0.12 * land : 1.25 * ease(after, 0, 0.7) - 0.75 * ease(after, 0.9, 1.8);
          glass(p, x, cracked && back < 0.1);
          const knee = walker(p, [x - 0.1, ankle[1] + 2.95 - give * (1 - back)], ankle, { mood: after < 0 || back > 0.5 ? 'worried' : stiff ? 'dizzy' : 'happy', size: 0.95 });
          p.disc(...knee, 0.4, { fill: 'graphite' });
          p.disc(...knee, 0.2, { fill: 'player', thick: 0 });
          const blow = during(after, 0.02, stiff ? 0.7 : 1.3, 0.12);
          p.arrow(x - 1.25, -3.75, 0, (stiff ? 3.1 : 0.95) * blow, 'force', { width: 0.34 });
          p.label(`${ratio} : 1`, knee[0] + 0.45, knee[1], 'velocity', 'right');
          if (after > 0.1 && back < 0.1) (stiff ? cross : tick)(p, x + 1.9, 2.4, after - 0.1, 0.5);
        }
      },
    },
    {
      say: 'To be strong with few gears, a leg needs a big, flat {electric:motor}. Its coils push far from the middle, and this long lever gives a strong {torque:twist}.',
      alt: 'Left a slim motor: the push of its coils sits close to the shaft and gives a small twist. Right a flat motor: the same push sits far out and gives a large twist.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const on = 0.55 + 0.45 * Math.sin((t / 6) * 3 * TAU) ** 2, y = 0.3;
        p.mat();
        for (const [x, r, name] of [[-3.7, 1.15, 'slim'], [1.9, 3.1, 'flat']] as const) {
          const turn = -(t / 6) * TAU * (r > 2 ? 1 : 3);
          flatMotor(p, x, y, r, turn, on);
          p.bar([x, y], [x, y + r * 0.6], 0.16, { fill: 'signal' });
          p.arrow(x, y + r * 0.6, 1.5, 0, 'force', { width: 0.3 });
          p.twist(x, y, r * 0.32 + 0.06, 200 * DEG, r > 2 ? -260 * DEG : -96 * DEG, 'torque', { width: r > 2 ? 0.4 : 0.15 });
          p.label(`${name} motor`, x, y - r - 0.1, 'electric', 'down');
        }
        p.label('same push', -2.2, 2.3, 'force', 'up');
        p.label('long lever', 1.75, y + 1.3, 'signal', 'left');
      },
    },
    {
      say: 'Push the foot from outside: the rotor must spin along, {n:n times} faster. So the foot feels it n × n times as {m:heavy}. Try fewer gears.',
      alt: 'A hand pushes a foot up and down, and the motor in the knee spins along. The player lowers the gear ratio. The red square of weight shrinks, and the foot moves more easily.',
      seconds: 4,
      still: 1,
      drag: { n: { label: 'Gear ratio', min: 3, max: 30, value: 30, step: 1, at: ({ n }) => [0.9 + 0.148 * n, -3.6 + 0.148 * n] } },
      numbers: ({ n }) => ({ m_1: ONE, m: ONE * n ** 2 }),
      formula: 'm = m_1 * n^2',
      twice: 'Twice the {n:ratio}: the foot feels the rotor four times as {m:heavy}.',
      draw(p, t, { n, m }) {
        // The same push each time. Half a kilo is the foot itself.
        const give = Math.min(1.5, 1.05 / (0.5 + m)) * (0.5 - 0.5 * Math.cos((t / 4) * 2 * TAU)), press = Math.sin((t / 4) * 2 * TAU) > 0 ? 1 : 0.25;
        const hip: P = [-3.8, 2.7], ankle: P = [-3.8, -1.9 + give], knee: P = [-3.8 + Math.sqrt(Math.max(0, 2.6 ** 2 - ((4.6 - give) / 2) ** 2)), (hip[1] + ankle[1]) / 2];
        p.mat();
        p.bar(hip, knee, 0.62, { fill: 'sky' });
        p.bar(knee, ankle, 0.52, { fill: 'sky' });
        p.disc(...hip, 0.5, { fill: 'graphite' });
        p.box(ankle[0] + 0.2, ankle[1] - 0.3, 1.5, 0.4, { fill: 'rubber', round: 0.12 });
        // The knee bends by twice the angle of the shin; the rotor turns n times as far.
        flatMotor(p, ...knee, 1.15, -2 * Math.acos((4.6 - give) / 5.2) * n, 0);
        p.arrow(ankle[0], ankle[1] - 0.6 - 1.4, 0, 1.4 * press, 'force', { width: 0.36 });
        p.label('push', ankle[0] - 0.4, ankle[1] - 1.5, 'force', 'left');
        const side = 0.148 * n, x0 = 0.9, y0 = -3.6;
        p.box(x0 + 2.22, y0 + 2.22, 4.6, 4.6, { fill: 'white', round: 0.1, thick: 0.05 });
        p.area([[x0, y0], [x0 + side, y0], [x0 + side, y0 + side], [x0, y0 + side]], 'danger', 0.75);
        for (let i = 1; i < n; i++) {
          p.line([[x0 + 0.148 * i, y0], [x0 + 0.148 * i, y0 + side]], 'white', { width: 0.02 });
          p.line([[x0, y0 + 0.148 * i], [x0 + side, y0 + 0.148 * i]], 'white', { width: 0.02 });
        }
        p.box(x0 + 0.074, y0 + 0.074, 0.148, 0.148, { fill: 'signal', thick: 0, round: 0 });
        p.label('1 rotor: 6 g', x0 + 0.3, y0 - 0.15, 'signal', 'down');
        p.label(`rotor: ${num(n)} times faster`, -2.4, -3.1, 'velocity', 'down');
        p.label(`${num(n)} × ${num(n)} rotors: ${num(m, 1)} kg`, x0 + 2.2, 1.6, 'danger', 'up');
        p.label(m > 2 ? 'hard to move' : m > 0.6 ? 'gives a little' : 'gives way', -3.2, 4, m > 2 ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'The leg can also feel. With few gears, a small touch at the foot reaches the motor, and its {electric:current} shows it. Many gears swallow it.',
      alt: 'A ball bumps three times against a foot. Below are two curves of motor current. With 7 to 1 every bump makes a clear peak. With 30 to 1 the line only trembles.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const hits = [1.2, 3.4, 5.6], bump = (time: number) => hits.reduce((sum, h) => sum + (time > h ? Math.exp(-(time - h) * 5) * Math.min(1, (time - h) * 18) : 0), 0);
        const near = Math.min(...hits.map((h) => Math.abs(t - h))), kick = bump(t), hip: P = [-2.4, 4.1], ankle: P = [-2.3 - 0.45 * kick, 0.95];
        p.mat();
        p.bar(hip, [-1.2, 2.6], 0.55, { fill: 'sky' });
        p.bar([-1.2 - 0.15 * kick, 2.6], ankle, 0.46, { fill: 'sky' });
        flatMotor(p, -1.2 - 0.15 * kick, 2.6, 0.8, -kick * 2, kick);
        p.box(ankle[0] + 0.2, ankle[1] - 0.25, 1.3, 0.36, { fill: 'rubber', round: 0.12 });
        p.disc(-0.55 - 0.45 * kick + Math.min(3.4, 5 * near ** 1.2), 0.85, 0.42, { fill: 'rose' });
        for (const [x, ratio] of [[-3, 7], [3, 30]] as const) {
          const graph = axes(p, { x, y: -2.55, w: 5.5, h: 3.9, from: [0, -0.2], to: [8, 1.35], names: ['time', 'current'] });
          graph.curve((a) => (ratio === 7 ? bump(a) : 0.12 * bump(a) + 0.07 * Math.sin(a * 13) * Math.sin(a * 5.3)), 'electric', { until: t, points: 160 });
          p.label(`${ratio} : 1`, x + 1.6, -1, 'velocity', 'up');
        }
        if (kick > 0.4) p.label('felt it!', -4.1, 2.6, 'electric', 'left');
      },
    },
    {
      say: 'With too few {n:gears}, a leg cannot jump. Running humanoids take a small ratio in hip and knee. In the game, each load wants its own.',
      alt: 'Two robots jump for a bell. The left one with 3 to 1 hardly leaves the floor. The right one with a small but larger ratio rings the bell and lands softly.',
      seconds: 6,
      still: 1.6,
      draw(p, t) {
        const k = (t % 3) / 3, squat = 1.1 * ease(k, 0, 0.22) - 1.1 * ease(k, 0.22, 0.34), fly = clamp((k - 0.32) / 0.42), land = 0.9 * during(k, 0.72, 1, 0.12);
        p.floor(-4.2);
        for (const [x, ratio, high] of [[-3.5, 3, 0.35], [2.3, 7, 2.05]] as const) {
          const up = high * 4 * fly * (1 - fly), soft = land * (high > 1 ? 1 : 0.3), ankle: P = [x + 0.1, -3.8 + up], hip: P = [x - 0.1, ankle[1] + 2.9 - (squat + soft)];
          const rings = high > 1 && Math.abs(fly - 0.5) < 0.12;
          p.line([[x, 5.2], [x, 4.75]], 'graphite', { width: 0.1 });
          p.at(x - 0.1, 4.45, { turn: rings ? 0.16 * Math.sin(t * 40) : 0 }, () => {
            p.shape([[-0.62, -0.3], [-0.42, 0.1], [-0.25, 0.4], [0.25, 0.4], [0.42, 0.1], [0.62, -0.3]], { fill: 'brass' });
          });
          const knee = walker(p, hip, ankle, { mood: high > 1 ? 'happy' : 'worried', size: 0.95, look: 0 });
          p.disc(...knee, 0.42, { fill: 'graphite' });
          cog(p, ...knee, 9, 0.055, -ratio * (squat + soft) * 2, { fill: 'player', mark: false });
          p.label(high > 1 ? 'a few gears' : 'too few', knee[0] + 0.45, knee[1], high > 1 ? 'goal' : 'danger', 'right');
          if (rings) p.label('ding!', x + 0.8, 4.4, 'goal', 'right');
        }
      },
    },
  ],
  live: {
    formula: 'm = m_1 * n^2',
    say: ({ short, landing }) => (landing > 100 ? 'Too stiff: the {m:rotor} could not follow.' : short > 0 ? `${num(short)} cm short of the bell.` : 'So heavy the {m:rotor} feels to the foot.'),
  },
  won: ({ n, m }) => `With {n:${num(n)} : 1} the leg had the force to jump, and the rotor felt like only {m:${num(m, 1)} kg}, so the knee gave way. At 30 : 1 it would be 5.4 kg.`,
});
