import { axes, clamp, cross, defineLesson, during, ease, heat, num, sweat, wire } from '@lesson';
import type { P } from '@lesson';
import { smoke, warmth } from '../l4/learn-l4-power.ts';
import { BODY, cutaway, humanoid, pace } from './learn-l9-body.ts';

// Of the game: strongest knee, heating at that torque and cooling, 1/s, and how deep it ducks, metres.
const STRONGEST = 140, WARM = 3, COOL = 0.24, DUCK = 0.14;
const LOAD = 164; // N on each knee while it stands on both feet
const heating = (torque: number) => WARM * (torque / STRONGEST) ** 2;
/** How far the knee is ahead of the line of the weight, metres, with the body `down` metres lower. */
const lever = (down: number) => BODY.bone * Math.sin(Math.acos((BODY.hip - down - BODY.ankle) / (2 * BODY.bone))) - 0.014;
/** Warmth of the coils after `t` seconds of the same heating. */
const after = (warm: number, heats: number, t: number) => heats / COOL + (warm - heats / COOL) * Math.exp(-COOL * t);

// Two ways through the same time: low all the way, or low, tall, low. Walking low takes 46 N·m on average, walking tall 23.
const LOW = heating(46), TALL = heating(12), FIRST = 3, REST = 8, LAST = 11;
const BURNT = Math.log((LOW / COOL - 0.1) / (LOW / COOL - 1)) / COOL; // seconds until the first one is burnt
const always = (t: number) => after(0.1, LOW, Math.min(t, BURNT));
const inTurns = (t: number) => {
  const one = after(0.1, LOW, Math.min(t, FIRST)), two = after(one, TALL, clamp(t - FIRST, 0, REST - FIRST));
  return after(after(two, LOW, clamp(t - REST, 0, LAST - REST)), TALL, Math.max(0, t - LAST));
};
const FLOOR = -4.1;

export default defineLesson({
  symbols: {
    H: { name: 'heating', color: 'danger', unit: '%/s', times: 100 },
    H_max: { name: 'heating at most', color: 'danger', unit: '%/s', times: 100 },
    T: { name: 'torque', color: 'torque', unit: 'N·m' },
    T_max: { name: 'strongest torque', color: 'torque', unit: 'N·m' },
  },
  steps: [
    {
      say: 'Hold half a squat. Nothing moves, yet your thighs burn. A humanoid has a brushless motor in each knee. It gets {danger:hot} the same way.',
      alt: 'Two humanoids stand still. One stands tall and its knees stay blue. The other has bent knees, and they turn from blue to red.',
      seconds: 7,
      still: 6,
      draw(p, t) {
        const down = DUCK * ease(t, 0.3, 1.2), time = 3 * Math.max(0, t - 0.8), low = after(0.08, heating(31), time), M = 6.3;
        p.floor(FLOOR);
        p.at(-3.7, FLOOR, { scale: M }, () => humanoid(p, 0, { knees: [heat(0.08), heat(0.08)] }));
        p.at(1.4, FLOOR, { scale: M }, () => humanoid(p, 0, { hip: BODY.hip - down, knees: [heat(low), heat(low)], mood: low > 0.4 ? 'worried' : 'calm' }));
        if (low > 0.4) sweat(p, 1.4, FLOOR + (BODY.hip - down + 0.69) * M, t);
        p.label('coils 8 %', -2.9, FLOOR + 0.33 * M, 'signal', 'right');
        p.label(`coils ${num(100 * low)} %`, 2.8, FLOOR + 0.27 * M, low > 0.4 ? 'danger' : 'signal', 'right');
      },
    },
    {
      say: 'Why? Without {electric:current} the knee folds. Current in the coils holds it, and it has to flow all the time. That {H:heats} the wire.',
      alt: 'A motor cut open, with a leg on its shaft. While no current flows, the leg folds. Then the coils light up, the leg rises and stays, and the coils slowly turn red.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const on = ease(t, 2.2, 2.8), warm = clamp(after(0.1, 0.16, 3 * Math.max(0, t - 2.4)));
        const fold = 0.5 * ease(t, 0.4, 1.6) - 0.5 * ease(t, 2.4, 3.4), angle = 0.75 - fold, x = -0.9, y = -0.6;
        const tip: P = [x + 4.6 * Math.cos(angle), y + 4.6 * Math.sin(angle)];
        p.floor(-4.4);
        p.bar([x, y], [x + 0.55, -3.9], 0.9, { fill: 'shell' });
        p.bar([x, y], tip, 0.9, { fill: 'sky' });
        p.box(tip[0], tip[1] + 0.35, 1.6, 0.8, { fill: 'shell', round: 0.2 });
        cutaway(p, x, y, 1.9, 6 * angle, 0.55 * on, heat(warm));
        wire(p, [[-5.8, -2.9], [-3.6, -2.9], [-3.6, -0.6], [-2.75, -0.6]], { flow: on > 0.5 ? 0.45 * (t - 2.5) : undefined, width: 0.14 });
        p.arrow(tip[0], tip[1] + 2.2, 0, -1.4, 'force', { width: 0.36 });
        p.label('weight', tip[0] + 0.1, tip[1] + 1.8, 'force', 'right');
        if (on > 0.3) p.twist(x, y, 2.4, 1.2, 1.7 * on, 'torque', { width: 0.32 });
        p.label(on > 0.5 ? 'current: it holds' : 'no current', -3.7, -2.95, 'electric', 'down');
        warmth(p, x, y + 2.5, t, ease(t, 4, 7) * 0.9, 2);
        if (t > 4.6) p.label(`coils ${num(100 * warm)} %`, -4.1, 1.6, 'danger', 'up');
      },
    },
    {
      say: 'Pull the hip down. The knee sticks out further, so its motor must {T:hold} more. The {H:heat} grows like a square: with torque times torque.',
      alt: 'A humanoid whose hip can be pulled down. Its knee moves ahead of the line of its weight. Next to it a red square has the torque as its side, and its area is the heating.',
      seconds: 4,
      still: 2,
      drag: { c: { label: 'Duck', min: 0, max: DUCK, value: 0.02, step: 0.005, unit: 'cm', times: 100, at: ({ c }) => [-4.7, FLOOR + (BODY.hip - c) * 6.4] } },
      numbers: ({ c }) => { const T = LOAD * lever(c); return { T, T_max: STRONGEST, H_max: WARM, H: heating(T) }; },
      formula: 'H = H_max * (T / T_max)^2',
      twice: 'Twice the {T:torque}: four times the {H:heating}.',
      draw(p, t, { c, T, H }) {
        const M = 6.4, X = -3, hip = BODY.hip - c, knee: P = [X + (lever(c) + 0.014) * M, FLOOR + (BODY.ankle + (hip - BODY.ankle) / 2) * M], side = T * 0.1, shake = 0.02 * Math.sin(t * 30) * clamp(T / 30);
        p.floor(FLOOR);
        p.line([[-4.5, FLOOR + hip * M], [X, FLOOR + hip * M]], 'player', { width: 0.12 });
        p.at(X + shake, FLOOR, { scale: M }, () => humanoid(p, 0, { hip, knees: [heat(H * 5), heat(H * 5)], mood: T > 22 ? 'worried' : 'calm' }));
        p.line([[X + 0.09, FLOOR + 1.35 * M], [X + 0.09, FLOOR]], 'force', { width: 0.08, dash: true });
        p.measure([X + 0.09, knee[1]], knee, '');
        p.twist(...knee, 0.95, -0.9, 0.35 + T * 0.055, 'torque', { width: 0.26 });
        p.label(`${num(T)} N·m`, knee[0] + 0.9, knee[1], 'torque', 'right');
        // The square: its side is the torque, its area the heating. Steps of 5 N·m.
        const x0 = 1.6, y0 = -0.6;
        p.box(x0 + side / 2, y0 + side / 2, side, side, { fill: 'danger', round: 0.03, thick: 0.05 });
        for (let k = 0.5; k < side; k += 0.5) {
          p.line([[x0 + k, y0], [x0 + k, y0 + side]], 'white', { width: 0.03, alpha: 0.6 });
          p.line([[x0, y0 + k], [x0 + side, y0 + k]], 'white', { width: 0.03, alpha: 0.6 });
        }
        p.line([[x0, y0 - 0.25], [x0 + side, y0 - 0.25]], 'torque', { width: 0.16 });
        p.line([[x0 - 0.25, y0], [x0 - 0.25, y0 + side]], 'torque', { width: 0.16 });
        p.label(`heats ${num(100 * H)} % a second`, 3, y0 + side + 0.15, 'danger', 'up');
      },
    },
    {
      say: 'The heat leaves slowly. Low for too long {danger:burns} the coils; tall in between {goal:cools} them. In the game, watch the colour of the knees.',
      alt: 'A graph of the heat in the knees. Low all the way, the line climbs to one hundred percent and the motor burns. Low, then tall, then low again, it stays below.',
      seconds: 10,
      still: 9,
      draw(p, t) {
        const time = Math.min(13, 1.4 * t), graph = axes(p, { x: 0, y: -2, w: 11.4, h: 5.6, from: [0, 0], to: [13, 110], names: ['seconds', 'coils, %'], marksX: [0, 4, 8], marksY: [50, 100] });
        graph.line([[0, 100], [13, 100]], 'danger', { width: 0.06, dash: true });
        graph.curve((s) => 100 * always(s), 'danger', { until: Math.min(time, BURNT) });
        graph.curve((s) => 100 * inTurns(s), 'goal', { until: time });
        graph.dot(time, 100 * inTurns(time), 'goal');
        const lower = (s: number) => DUCK * (during(s, -1, FIRST, 0.6) + during(s, REST, LAST, 0.6)), still = time > FIRST + 0.4 && time < REST, M = 2.9, floor = 1.05;
        p.line([[-5.7, floor - 0.04], [5.7, floor - 0.04]], 'graphite', { width: 0.08 });
        const walker = (x: number, warm: number, down: number, moves: boolean, mood: 'calm' | 'worried' | 'dizzy') => p.at(x, floor, { scale: M }, () => humanoid(p, 0, {
          hip: BODY.hip - down, knees: [heat(warm), heat(warm)], mood, feet: moves ? pace(time / 0.6, 0.2) : undefined,
        }));
        const burnt = time >= BURNT, gone = ease(time, BURNT, BURNT + 1);
        walker(-3, always(time), DUCK + 0.12 * gone, !burnt, burnt ? 'dizzy' : always(time) > 0.7 ? 'worried' : 'calm');
        walker(2.6, inTurns(time), lower(time), !still, inTurns(time) > 0.7 ? 'worried' : 'calm');
        if (burnt) {
          smoke(p, -2.5, floor + 0.9, t);
          cross(p, -4.7, floor + 1.7, t - BURNT / 1.4, 0.5);
        }
        p.label('always low', -4.3, floor + 3.2, 'danger', 'up');
        p.label(lower(time) < DUCK / 2 ? 'tall: it cools' : 'low', 4.1, floor + 3.2, 'goal', 'up');
      },
    },
  ],
  live: {
    formula: 'H = H_max * (T / T_max)^2',
    every: 0.3,
    say: ({ warm, lose }) => `The coils are at {danger:${num(100 * warm)} %} and lose ${num(100 * lose)} % a second.`,
  },
  won: ({ left, entered, top }) => (left - entered > 0.05
    ? `The first roof left the coils at {danger:${num(100 * left)} %}. Standing tall cooled them to {goal:${num(100 * entered)} %}, so the second roof only took them to {danger:${num(100 * top)} %}.`
    : `You ducked under the second roof with the coils at {danger:${num(100 * entered)} %}, and came out at {danger:${num(100 * top)} %}. Standing tall for a few seconds would have cooled them first.`),
});
