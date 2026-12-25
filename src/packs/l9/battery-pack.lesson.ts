import { axes, clamp, defineLesson, ease, heat, mix, num, onAxes, rope, sweat } from '@lesson';
import type { P } from '@lesson';
import { BODY, backpack, humanoid, pace } from './learn-l9-body.ts';

// Of the game: energy in 1 kg of battery, energy that 1 kg costs on one round, and the heavy crate.
const JOULES = 370, COST = 32, CRATE = 17;
const BARE = BODY.kg + CRATE, ALONE = JOULES / COST; // kg without the battery, and rounds that a battery could carry only itself
const rounds = (kg: number) => (ALONE * kg) / (BARE + kg);
const TOO_MUCH = 9; // kg of battery: more than this, and the heavy crate is too much for the knees
const FLOOR = -4.1;
const GRAPH = { x: 2.6, y: 1.25, w: 6.5, h: 6.4, from: [0, 0] as P, to: [24, 4] as P, names: ['battery, kg', 'rounds'] as const, marksX: [5, 10], marksY: [1, 2, 3] };

export default defineLesson({
  symbols: {
    N: { name: 'rounds', color: 'goal', digits: 1 },
    N_max: { name: 'battery alone', color: 'goal', digits: 1 },
    m: { name: 'battery', color: 'electric', unit: 'kg', digits: 1 },
    R: { name: 'robot and crate', color: 'force', unit: 'kg' },
  },
  steps: [
    {
      say: 'On a cable, a robot walks only as far as the cable is long. So a humanoid carries its {m:battery}, the heaviest single part of its body.',
      alt: 'A humanoid on a cable walks until the cable is tight, and stops. Then it carries a battery on its back and walks on out of the picture.',
      seconds: 9,
      still: 7.5,
      draw(p, t) {
        const M = 6, plug: P = [-5.6, FLOOR + 2.6], free = t > 5, tight = ease(t, 2.3, 2.6) * (1 - ease(t, 3.8, 4)), lands = ease(t, 4, 4.8);
        const x = t < 2.6 ? mix(-3.6, -0.6, t / 2.6) : free ? mix(-0.6, 4.4, (t - 5) / 4) : -0.6, going = t < 2.6 || free;
        const back: P = [x - 0.14 * M, FLOOR + (BODY.hip + 0.3) * M], sag = 2 * (1 - (back[0] - plug[0]) / 4.2) * (1 - tight);
        p.floor(FLOOR);
        p.box(-5.75, plug[1], 0.5, 1.1, { fill: 'stone', round: 0.1 });
        if (t < 3.9) rope(p, Array.from({ length: 21 }, (_, i): P => { const k = i / 20; return [mix(plug[0], back[0], k), mix(plug[1], back[1], k) - 4 * sag * k * (1 - k)]; }), 0.14);
        p.at(x, FLOOR, { scale: M }, () => humanoid(p, 0, { feet: going ? pace((x + 4) / (0.25 * M), 0.25) : undefined, lean: -0.05 * tight, mood: tight > 0.4 ? 'worried' : lands > 0.9 ? 'happy' : 'calm', swing: going ? 0.08 * Math.sin(((x + 4) / (0.25 * M)) * Math.PI) : 0 }));
        if (lands > 0) p.at(x, FLOOR, { scale: M }, () => backpack(p, -0.19, mix(1.27, BODY.hip + 0.34, lands), 12, 1));
        if (tight > 0.4) p.label('the end of the cable', -2.6, back[1] + 0.3, 'danger', 'up');
        if (lands > 0.9) p.label('12 kg of battery', x - 1.2, back[1] + 0.7, 'electric', 'left');
      },
    },
    {
      say: 'Each step lifts the whole body a little. So every kilogram costs {energy:energy} on the way, and the {m:battery} has to carry itself too.',
      alt: 'Two humanoids walk the same way. The one with the crate and the big battery is heavier. Below, its energy bar grows faster.',
      seconds: 7,
      still: 6,
      draw(p, t) {
        const way = clamp((t - 0.4) / 5.6), going = way > 0 && way < 1, M = 4.6, floor = -1.9;
        p.line([[-5.8, floor - 0.05], [5.8, floor - 0.05]], 'graphite', { width: 0.1 });
        for (const [k, pack, crate] of [[0, 4, 0], [1, 12, CRATE]]) {
          const kg = BODY.kg + pack + crate, x = k ? 2.6 : -3, used = kg * COST * way, y = k ? -4.25 : -3.1, phase = (way * 5.6) / 0.5;
          p.at(x, floor, { scale: M }, () => humanoid(p, 0, { feet: going ? pace(phase, 0.24) : undefined, pack, crate, charge: 1 - used / (JOULES * pack), hip: BODY.hip - 0.02 * (going ? 0.5 + 0.5 * Math.cos(phase * 2 * Math.PI) : 0), swing: going ? 0.07 * Math.sin(phase * Math.PI) : 0, mood: k ? 'worried' : 'calm' }));
          p.label(`${kg} kg`, x + 0.2, floor + 1.32 * M, 'force', 'up');
          p.box(0.3, y, 7.8, 0.75, { fill: '#e3e7f0', round: 0.12, thick: 0 });
          if (used > 20) p.box(-3.6 + used * 0.00185, y, used * 0.0037, 0.75, { fill: 'energy', round: 0.12, thick: 0.04 });
          p.text(`${kg} kg`, -4.7, y, { size: 0.5 });
          p.text(`${num(used)} J`, 4.1, y, { size: 0.5, align: 'right' });
        }
      },
    },
    {
      say: 'Give it more {m:battery}. The {N:rounds} grow, but ever slower, because what counts is the battery\'s share of the whole weight.',
      alt: 'A humanoid with a heavy crate and a battery that can be made taller. A curve shows how many rounds it can walk. It rises steeply, then bends. Behind nine kilograms the graph is red.',
      seconds: 4,
      still: 2,
      drag: { m: { label: 'Battery', min: 1, max: 24, value: 2, step: 0.5, at: ({ m, N }) => onAxes(GRAPH)(m, N) } },
      numbers: ({ m }) => ({ N_max: ALONE, R: BARE, N: rounds(m) }),
      formula: 'N = N_max * m / (R + m)',
      twice: 'Twice the {m:battery}: less than twice the {N:rounds}. It carries itself, too.',
      draw(p, t, { m, N }) {
        const M = 5.9, x = -3.3, bad = m > TOO_MUCH, load = clamp(0.25 + (0.5 * (m + CRATE)) / 22), dip = 0.006 * m + 0.004 * Math.sin(t * Math.PI);
        p.floor(FLOOR);
        p.at(x, FLOOR, { scale: M }, () => {
          humanoid(p, 0, { hip: BODY.hip - dip, crate: CRATE, knees: [heat(load), heat(load)], mood: bad ? 'dizzy' : m > 7 ? 'worried' : 'calm' });
          backpack(p, -0.19, BODY.hip - dip + 0.34, m, 1);
        });
        if (bad) sweat(p, x, FLOOR + 1.21 * M, t);
        const graph = axes(p, GRAPH);
        p.area([graph.at(TOO_MUCH, 0), graph.at(24, 0), graph.at(24, 4), graph.at(TOO_MUCH, 4)], 'danger', 0.12);
        graph.line([[0, 1], [24, 1]], 'goal', { width: 0.06, dash: true });
        graph.under(rounds, 'goal', 0.2, 0, m);
        graph.curve(rounds, 'goal');
        p.label('too heavy for the knees', ...graph.at(17, 3.7), 'danger', 'down');
        p.label(`${num(N, 1)} rounds`, ...graph.at(m, N), 'goal', m > 14 ? 'down' : 'up');
        // The whole weight, and the part of it that is battery.
        const kilo = 0.078, start = -0.6;
        p.box(start + (BARE * kilo) / 2, -3, BARE * kilo, 0.7, { fill: 'force', round: 0.1, thick: 0.05 });
        p.box(start + (BARE + m / 2) * kilo, -3, m * kilo, 0.7, { fill: 'electric', round: 0.1, thick: 0.05 });
        p.text(`robot and crate ${BARE} kg`, start + (BARE * kilo) / 2, -3, { size: 0.36, color: 'white' });
        if (m > 9) p.text(`${num(m, 1)}`, start + (BARE + m / 2) * kilo, -3, { size: 0.36, color: 'white' });
      },
    },
    {
      say: 'The knees must carry it all, so a {R:heavy crate} leaves room for only a small {m:battery}. In the game, watch the knees and the charge.',
      alt: 'Two robots walk. The left one has a heavy crate and a small battery, the right one a light crate and a big battery. When the left one also gets a big battery, its knees turn red and it sinks down.',
      seconds: 8,
      still: 6.5,
      draw(p, t) {
        const M = 5.6, swap = ease(t, 3, 4), sink = ease(t, 4.6, 5.8), left = mix(6, 12, swap), phase = t / 0.55;
        const step = (moving: boolean) => (moving ? pace(phase, 0.22) : undefined);
        p.floor(FLOOR);
        p.at(-3, FLOOR, { scale: M }, () => humanoid(p, 0, { crate: CRATE, pack: left, feet: step(sink < 0.05), hip: BODY.hip - 0.2 * sink, lean: 0.06 * sink, knees: [heat(0.45 + 0.55 * swap), heat(0.4 + 0.6 * swap)], mood: sink > 0.5 ? 'dizzy' : swap > 0.3 ? 'worried' : 'calm' }));
        p.at(2.7, FLOOR, { scale: M }, () => humanoid(p, 0, { crate: 2, pack: 12, feet: step(true), knees: [heat(0.4), heat(0.35)], mood: 'happy' }));
        p.label(`${num(left)} kg`, -4.2, FLOOR + (BODY.hip + 0.44 - 0.2 * sink) * M, 'electric', 'left');
        p.label(`crate ${CRATE} kg`, -2, FLOOR + (BODY.hip + 0.27 - 0.2 * sink) * M, 'force', 'right');
        p.label('12 kg', 1.5, FLOOR + (BODY.hip + 0.44) * M, 'electric', 'left');
        p.label('crate 2 kg', 3.7, FLOOR + (BODY.hip + 0.27) * M, 'force', 'right');
        if (sink > 0.5) p.label('the knees give in', -2, FLOOR + 0.25 * M, 'danger', 'right');
      },
    },
  ],
  live: {
    formula: 'N = N_max * m / (R + m)',
    every: 0.4,
    say: ({ laps }) => (laps > 1 ? 'The light crate has to go round {goal:twice}.' : 'The heavy crate has to go round {goal:once}.'),
  },
  won: ({ one, two }) => `{m:${num(one, 1)} kg} of battery took the heavy crate round once. The light crate left room for {m:${num(two, 1)} kg}, enough for two rounds, although every step then cost more.`,
});
