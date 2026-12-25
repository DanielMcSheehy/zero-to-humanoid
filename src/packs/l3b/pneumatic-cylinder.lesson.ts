import { chance, clamp, cross, defineLesson, during, ease, mix, num, robot, rover, tick, track } from '@lesson';
import type { Pen } from '@lesson';
import { AIR, dial, OIL, tube, weight } from './learn-l3b-push.ts';

const BAR = 1e5, FULL = 0.24; // Pa; metres of air in the drag step before anybody pushes

/** Beads of air that fly about below a piston, always the same number. x, y is the inner bottom left. */
function beads(p: Pen, x: number, y: number, w: number, h: number, t: number, n = 26): void {
  const bounce = (k: number) => 1 - Math.abs((((k % 2) + 2) % 2) - 1); // there and back again
  for (let i = 0; i < n; i++) {
    const a = bounce(chance(i, 3) * 2 + (chance(i, 5) - 0.5) * 1.1 * t), b = bounce(chance(i, 7) * 2 + (0.35 + chance(i, 9) * 0.4) * (i % 2 ? 1 : -1) * t);
    p.disc(x + 0.14 + a * (w - 0.28), y + 0.14 + b * (h - 0.28), 0.11, { fill: '#4a86c5', thick: 0 });
  }
}

/** Sinks from 0 to 1 and swings around it, like a load on a spring. */
const settle = (t: number, beat = 7) => (t <= 0 ? 0 : 1 - Math.exp(-1.5 * t) * Math.cos(beat * t));

export default defineLesson({
  symbols: {
    p: { name: 'pressure', color: 'pressure', unit: 'bar', times: 1e-5, digits: 1 },
    h: { name: 'height of the air', color: 'signal', unit: 'cm', times: 100 },
    N: { name: 'trapped air', unit: 'bar·cm', times: 1e-3 },
  },
  steps: [
    {
      say: 'Many grippers run on air because it is quick and cheap. But air is soft: the weight that oil simply holds bounces on this piston.',
      alt: 'The same weight lands on a piston full of oil and on a piston full of air. The oil piston does not move. The air piston sinks far, and bounces up and down.',
      seconds: 7,
      still: 5.5,
      draw(p, t) {
        const y = -3.6, fall = clamp((t - 0.8) / 0.5), hit = t - 1.3;
        p.floor(-4.1);
        for (const [x, air] of [[-2.9, 0], [2.9, 1]] as const) {
          const piston = 3.4 - (air ? 1.7 * settle(hit, 6) : 0), deck = y + piston + 1.5;
          tube(p, x, y, { w: 2.2, h: 4.2, piston, fluid: air ? AIR : OIL, rod: 0.9, rodWidth: 0.6 });
          if (air) beads(p, x - 1.1, y, 2.2, piston, t * 0.7);
          p.box(x, deck, 3, 0.24, { fill: 'graphite', round: 0.08 });
          p.bleed(() => weight(p, x, hit > 0 ? deck + 0.12 : mix(4.6, deck + 0.12, fall * fall), 2.2, 1.3, '20 kg'));
          p.line([[x - 2.4, y + 3.5 + 1.52], [x - 1.6, y + 3.5 + 1.52]], 'white', { width: 0.1 });
          p.label(air ? 'air' : 'oil', x, y + 0.5, 'signal', 'up');
        }
      },
    },
    {
      say: 'Air is mostly empty space. Push the piston down, and its {signal:particles} crowd together, hit it more often and {force:push back} harder.',
      alt: 'A cylinder with 26 beads flying about. A piston comes down. The same beads now fly in half of the space, and the orange arrows on the piston grow.',
      seconds: 8,
      still: 4.6,
      draw(p, t) {
        const h = 6 - 3 * (ease(t, 1.2, 3.6) - ease(t, 6, 7.6)), y = -4, share = 6 / h;
        p.mat();
        tube(p, -0.6, y, { w: 5, h: 6.6, piston: h, fluid: AIR, rod: 6.9 - h, rodWidth: 0.9 });
        beads(p, -3.1, y, 5, h, t);
        for (const x of [-2.4, -0.6, 1.2]) p.arrow(x, y + h - 1.1 * share, 0, 1.05 * share, 'force', { width: 0.36, alpha: 0.85 });
        p.measure([2.7, y], [2.7, y + h], h > 5.9 ? 'all the space' : h < 3.1 ? 'half the space' : '', 'signal', { side: 'right' });
        p.label(h < 3.1 ? 'twice the push' : '26 beads', -0.6, y + h * 0.45, h < 3.1 ? 'force' : 'signal', 'down');
      },
    },
    {
      say: 'Squeeze it yourself. No air gets out, so {h:height} times {p:pressure} stays the same number. One bar is the air around us.',
      alt: 'A closed cylinder with beads. Dragging the piston from 24 down to 6 centimetres raises the gauge from 1 to 4 bar.',
      seconds: 6,
      still: 3,
      drag: { h: { label: 'Height of the air', min: 0.06, max: FULL, value: 0.22, step: 0.01, at: ({ h }) => [-2.6, -3.9 + h * 25 + 0.25] } },
      numbers: ({ h }) => ({ N: BAR * FULL, p: (BAR * FULL) / h }),
      formula: 'p * h = N',
      twice: 'Half the {h:height}: twice the {p:pressure}.',
      draw(p, t, { h, p: pressure }) {
        const y = -3.9, high = h * 25;
        p.mat();
        tube(p, -2.6, y, { w: 3.6, h: 6.6, piston: high, fluid: AIR, rod: 7.6 - high, rodWidth: 0.8 });
        beads(p, -4.4, y, 3.6, high, t);
        p.measure([-0.3, y], [-0.3, y + high], `${num(h * 100)} cm`, 'signal', { side: 'right' });
        dial(p, 3.3, 1.9, 1.7, pressure / BAR / 5);
        p.label(`${num(pressure / BAR, 1)} bar`, 3.3, 0, 'pressure', 'down');
        p.arrow(1.4, y, 0, (pressure / BAR) * 0.8, 'pressure', { width: 0.4 });
      },
    },
    {
      say: 'So a lift on trapped air sinks as soon as somebody steps on. The easy way to stay halfway is to press against something {goal:solid}.',
      alt: 'First a rover rolls onto a lift that stands on trapped air, and the lift sinks below the floor. Then the lift is pressed up against a solid stop, and stays level.',
      seconds: 10,
      still: 8.6,
      draw(p, t) {
        const second = t >= 5, s = second ? t - 5 : t, y = -4, x = -1.6, on = ease(s, 0.8, 2.2), sink = second ? 0 : 1.7 * settle(s - 1.9, 6) * ease(s, 1.7, 2), deck = y + 5.3 - sink, floor = y + 5.42;
        p.floor(-4.5);
        p.box(4, floor - 0.2, 4, 0.4, { fill: 'mint', round: 0.05 });
        p.box(5.4, (floor - 4.9) / 2, 0.5, floor + 4.3, { fill: 'stone', round: 0.05 });
        tube(p, x, y, { w: 1.9, h: 3.6, piston: 2.9 - sink, fluid: AIR, rod: 1.75, rodWidth: 0.5 });
        beads(p, x - 0.95, y, 1.9, 2.9 - sink, t, second ? 40 : 18);
        p.box(x, deck, 6.6, 0.24, { fill: 'sky', round: 0.08 });
        p.box(-4.9, 0.1, 0.4, 8.2, { fill: 'steel', round: 0.05 });
        if (second) p.box(-4.7, deck + 0.38, 1.3, 0.5, { fill: 'graphite', round: 0.1 });
        if (second) p.label('solid stop', -4.4, deck + 0.7, 'goal', 'up');
        rover(p, mix(4, x + 0.4, on), mix(floor, deck + 0.12, s > 1.7 ? 1 : 0), { size: 2.3, mood: s > 1.9 && !second ? 'worried' : 'happy', wheels: on * 5 });
        p.line([[x - 3, floor], [5, floor]], 'goal', { width: 0.07, dash: true });
        if (!second && s > 2.8) cross(p, 2.7, 3.4, s - 2.8, 0.7);
        if (second && s > 2.4) tick(p, 2.7, 3.4, s - 2.4, 0.7);
      },
    },
    {
      say: 'Air suits moves that go all the way out or all the way in, like this kicker. Watch what a load does to the air when you play.',
      alt: 'Seen from above, boxes ride on a belt. An air piston shoots out and kicks the rose-coloured box off the belt to a robot, then snaps back with a puff.',
      seconds: 6,
      still: 2.95,
      draw(p, t) {
        const k = t % 3, out = 3.2 * (ease(k, 1.35, 1.6) - ease(k, 1.9, 2.15)), y = 0.9;
        p.mat();
        p.box(0.35, -3.5, 2.2, 1.6, { fill: 'card', round: 0.15 });
        p.bleed(() => {
          p.box(0, y, 14, 2.2, { fill: 'graphite', round: 0 });
          for (let i = -8; i < 9; i++) p.box(i + (t % 1), y, 0.08, 2.1, { fill: '#4a526b', thick: 0, round: 0 });
          // Two boxes pass in 3 s; every second one is kicked off in front of the piston.
          for (let i = -6; i < 6; i++) {
            const x = 0.1 + i * 1.5 + k - 1.4;
            if (i % 2) p.box(x, y, 1.15, 1.15, { fill: 'wood', round: 0.12 });
            else if (i < 0) p.box(x, y, 1.15, 1.15, { fill: 'rose', round: 0.12 });
            else if (i === 0) p.fade(1 - ease(k, 2.6, 2.95), () => p.box(Math.min(x, 0.35), y - track(k, [[1.42, 0], [1.6, 1.85], [2.2, 4.35]]), 1.15, 1.15, { fill: 'rose', round: 0.12 }));
          }
        });
        p.box(0.1, 3.9 - out / 2, 0.35, 1.6 + out, { fill: 'steel', round: 0.05 });
        p.box(0.1, 4.05, 1.3, 1.5, { fill: 'shell', round: 0.15 });
        p.box(0.1, 3.05 - out, 1.2, 0.3, { fill: 'graphite', round: 0.08 });
        const puff = clamp((k - 1.9) / 0.7);
        if (puff > 0 && puff < 1) for (let i = 0; i < 5; i++) p.fade(0.8 * (1 - puff), () => p.disc(0.95 + puff * (0.8 + 0.5 * chance(i)), 4.1 + (chance(i, 4) - 0.5) * (0.4 + puff), 0.18 + 0.25 * puff, { fill: 'white', thick: 0 }));
        if (puff > 0 && puff < 1) p.label('pffft', 2.2, 4.1, 'signal', 'right');
        robot(p, 3.6, -4.6, { size: 3.6, mood: during(k, 1.6, 2.8) > 0.3 ? 'happy' : 'calm', look: -0.7, left: [1.5, -3] });
      },
    },
  ],
  live: {
    formula: 'p * h = N',
    say: ({ kg }) => (kg > 1 ? `${num(kg)} kg on board squeeze the air.` : '{p:Pressure}: the gauge plus 1 bar of air around us.'),
  },
  won: ({ p_before, N_before, p_after, N_after }) => `The 30 kg robot raised the pressure from {p:${num(p_before / BAR, 1)}} to {p:${num(p_after / BAR, 1)} bar}. To stay level, the trapped air had to grow from ${num(N_before / 1000)} to ${num(N_after / 1000)} bar·cm, and you let it in while it rolled on.`,
});
