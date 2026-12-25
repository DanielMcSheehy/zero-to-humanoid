import { arm, axes, clamp, crate, defineLesson, DEG, ease, flag, head, mix, num, rover, spring, track } from '@lesson';
import type { P, Pen } from '@lesson';

// The robot of the game: 3 kg, on a road of up to 20 degrees. Its wheels must spin up too, and its motor answers a moment late.
const MASS = 3, MOVED = 5.3, DRAG = 15, LAG = 0.04, STEEP = 20, DT = 0.005, LATE = 3;
const pullOf = (slope: number) => MASS * 9.81 * Math.sin(slope * DEG);

/** The gap to the flag in metres and the push in newtons, one value every `DT`. */
function drive(K: number, from: number, seconds: number): { gap: number[]; push: number[] } {
  const gap = [from], push = [0];
  let vel = 0;
  for (let i = 0; i < seconds / DT; i++) {
    push.push(push[i] + (clamp(K * gap[Math.max(0, i - LATE)], -45, 45) - push[i]) * (DT / LAG));
    vel += ((push[i + 1] - DRAG * vel) / MOVED) * DT;
    gap.push(gap[i] - vel * DT);
  }
  return { gap, push };
}

const N = 0.16; // units for one newton
interface Road { foot: P; slope?: number; flagAt: number; cm: number }
/** The road with the flag, the robot `gap` metres before it, and what hangs between them. `more` draws in the road's own coordinates. */
function road(p: Pen, { foot, slope = 0, flagAt, cm }: Road, gap: number, { mood = 'calm' as 'happy' | 'calm' | 'worried' | 'dizzy', K = 0, push = 0, length = 11.4 }, more?: (x: number) => void): void {
  p.at(...foot, { turn: slope * DEG }, () => {
    const x = flagAt - gap * 100 * cm;
    p.box(length / 2, -0.17, length, 0.34, { fill: 'wood', round: 0.1 });
    p.box(flagAt, 0.01, 0.5, 0.1, { fill: 'goal', round: 0.03, thick: 0 });
    p.line([[flagAt, 0], [flagAt, 2.5]], 'player', { width: 0.1 });
    p.at(flagAt, 1.45, {}, () => flag(p, 0, 0, 'player'));
    if (K > 0) spring(p, [x, 2.35], [flagAt, 2.35], { turns: 7, width: 0.25 + K / 700 });
    if (K > 0) p.line([[x, 1.5], [x, 2.45]], 'graphite', { width: 0.12 });
    rover(p, x, 0, { size: 2, mood, wheels: gap * 100 * cm / 0.36 });
    if (Math.abs(push) > 0.3) p.arrow(x + Math.sign(push) * 0.95, 0.75, push * N, 0, 'force', { width: 0.32 });
    more?.(x);
  });
}

const GAIN: P = [-5, 3.7], WIDTH = 5, LEAST = 50, MOST = 300;
export default defineLesson({
  symbols: {
    F: { name: 'push', color: 'force', unit: 'N' },
    K: { name: 'gain', color: 'player', unit: 'N/m' },
    d: { name: 'gap', color: 'signal', unit: 'cm', times: 100, digits: 1 },
  },

  steps: [
    {
      say: 'A robot that must stop at a flag needs a rule for its {F:push}. Here it is: big when the flag is far, small when it is near, none at the flag.',
      alt: 'A robot drives to a yellow flag. The orange arrow that pushes it is long at first and gets shorter with the gap, until it is gone at the flag.',
      seconds: 6,
      still: 1,
      draw(p, t) {
        const { gap, push } = drive(45, 0.4, 6), i = Math.floor(Math.max(0, t - 0.4) * 0.7 / DT), d = gap[i], F = t < 0.4 ? 0 : push[i];
        p.floor(-2.6);
        road(p, { foot: [-5.7, -1.6], flagAt: 9, cm: 0.2 }, d, { push: F * 1.2, mood: Math.abs(d) < 0.01 ? 'happy' : 'calm' });
        const x = 3.3 - d * 20;
        if (d > 0.012) p.measure([x, -2], [3.3, -2], `gap ${num(d * 100)} cm`, 'signal', { side: 'down' });
        p.label(`push ${num(F)} N`, clamp(x, -4, 3), 0.75, 'force', 'up');
      },
    },
    {
      say: 'It works like a spring to the flag. On a hill, the weight pulls the spring long. The {d:gap} stays, because without it there is no {F:push}.',
      alt: 'A spring runs from the robot to the flag. The road tilts up, the robot slides back and the spring gets longer, until its pull is as strong as the weight. On the flat the robot comes back to the flag.',
      seconds: 8,
      still: 4.4,
      draw(p, t) {
        const slope = STEEP * (ease(t, 1, 3.4) - ease(t, 5.4, 7.6)), W = pullOf(slope), K = 90, gap = W / K;
        p.floor(-4.2);
        p.box(-5.35, -3.7, 0.7, 0.9, { fill: 'graphite' });
        if (slope > 0.5) p.bar([4.9, -4.1], [4.9 - 0.4 * (slope / STEEP), -3.4 + 10.2 * Math.sin(slope * DEG)], 0.35, { fill: 'graphite' });
        road(p, { foot: [-5.35, -3.1], slope, flagAt: 9, cm: 0.3 }, gap, { K, push: W * 1.15, mood: gap > 0.03 ? 'worried' : 'happy' }, (x) => {
          if (W > 0.8) p.arrow(x - 0.95, 0.75, -W * 1.15 * N, 0, 'force', { width: 0.32, alpha: 0.6 });
          if (gap > 0.015) p.measure([x, -0.6], [9, -0.6], `gap ${num(100 * gap)} cm`, 'signal', { side: 'down' });
          if (W > 3) {
            p.label('push', x + 1.6, 1, 'force', 'up');
            p.label('weight', x - 1.6, 1, 'force', 'up');
          }
        });
      },
    },
    {
      say: 'The {K:gain} is how stiff that spring is. The hill always needs the same {F:push}, so a stiffer spring leaves a smaller gap. Try it.',
      alt: 'The robot on a 20 degree road, with a yellow knob for the gain. With a small gain the robot hangs far below the flag. With a large gain the gap is small, but never zero. The push stays 10 newtons.',
      drag: { K: { label: 'Gain', min: LEAST, max: MOST, value: LEAST, step: 5, at: ({ K }) => [GAIN[0] + (WIDTH * (K - LEAST)) / (MOST - LEAST), GAIN[1]] } },
      numbers: ({ K }) => ({ F: pullOf(STEEP), d: pullOf(STEEP) / K }),
      formula: 'F = K * d',
      twice: 'Twice the {K:gain}: half the {d:gap} does the same {F:push}.',
      seconds: 4,
      draw(p, t, { K, d, F }) {
        const bob = 0.02 * Math.sin(t * Math.PI);
        p.floor(-4.2);
        p.box(-5.35, -3.7, 0.7, 0.9, { fill: 'graphite' });
        p.bar([4.5, -4.1], [4.5, 0.1], 0.35, { fill: 'graphite' });
        p.line([GAIN, [GAIN[0] + WIDTH, GAIN[1]]], '#aab4c8', { width: 0.24 });
        p.label('soft', GAIN[0] - 0.3, GAIN[1] - 0.35, 'player', 'down');
        p.label('stiff', GAIN[0] + WIDTH, GAIN[1] - 0.35, 'player', 'down');
        road(p, { foot: [-5.35, -3.1], slope: STEEP, flagAt: 9.6, cm: 0.32 }, d, { K, push: F * 1.15 + bob, mood: d < 0.04 ? 'happy' : 'worried' }, (x) => {
          p.measure([x, -0.6], [9.6, -0.6], `${num(100 * d, 1)} cm`, 'signal', { side: 'down' });
          p.label('10 N', x - 1, 1, 'force', 'left');
        });
      },
    },
    {
      say: 'A giant {K:gain} does not work. The motor answers a moment late, so each big push goes too far, and the robot {danger:shakes}.',
      alt: 'Two graphs of the gap over time. With a gain of 100 the robot runs calmly to the flag. With a gain of 400 it shoots past the flag again and again, more wildly each time.',
      seconds: 7,
      still: 6.9,
      draw(p, t) {
        const at = (values: number[], s: number) => values[Math.min(values.length - 1, Math.floor(s / DT))], calm = drive(100, 0.05, 2.7), wild = drive(400, 0.05, 2.7), s = Math.min(2.5, t * 0.4), d = at(wild.gap, s);
        p.floor(4.9 - 4.7);
        road(p, { foot: [-5.7, 1.1], flagAt: 6.2, cm: 0.28 }, d, { push: clamp(at(wild.push, s) * 0.55, -13, 13), mood: Math.abs(d) > 0.02 && s > 0.3 ? 'dizzy' : 'calm' });
        const graph = axes(p, { x: 0, y: -2.6, w: 11.4, h: 4.4, from: [0, -10], to: [3, 10], names: ['time', 'cm to the flag'], marksY: [-5, 0, 5] });
        graph.curve((a) => 100 * at(calm.gap, a), 'goal', { until: s, points: 120 });
        graph.curve((a) => 100 * at(wild.gap, a), 'danger', { until: s, points: 200 });
        const tip = Math.max(0.35, s - 0.1);
        p.label('gain 100', ...graph.at(tip, 100 * at(calm.gap, tip)), 'goal', 'right');
        p.label('gain 400', ...graph.at(tip, 100 * at(wild.gap, tip)), 'danger', at(wild.gap, tip) > 0 ? 'up' : 'down');
      },
    },
    {
      say: 'Loaded robot arms hang a little below their {goal:aim} for the same reason. In the game the road tilts, so watch the {d:gap}.',
      alt: 'A robot arm holds its hand at a green aim. When a crate is put into the hand, the arm sinks a little below the aim and stays there. Without the crate it comes back up.',
      seconds: 7,
      still: 4,
      draw(p, t) {
        const load = track(t, [[0, 0], [1.4, 0], [2.4, 1], [5.2, 1], [6.2, 0]]), sink = 13 * DEG * load, shoulder: P = [-3.6, 1], reach = (k: number, a: number): P => [shoulder[0] + k * Math.cos(a), shoulder[1] - k * Math.sin(a)];
        const hand = reach(7, sink), aim = reach(7, 0);
        p.floor(-4);
        p.box(shoulder[0], -1.6, 2.2, 4.8, { fill: 'shell', round: 0.4 });
        head(p, shoulder[0], 2.7, 1.7, load > 0.5 ? 'worried' : 'calm', 0.8);
        p.fade(0.4, () => arm(p, [shoulder, reach(3.5, 0), aim], { width: 0.6, fill: 'goal' }));
        arm(p, [shoulder, reach(3.5, sink), hand], { width: 0.6 });
        const drop = mix(3.4, 0, ease(t, 0.6, 1.5)), leave = 3.4 * ease(t, 5.2, 6.2);
        p.fade(1 - ease(t, 5.6, 6.1), () => p.bleed(() => crate(p, hand[0], hand[1] + 0.95 + Math.max(drop, leave), 1.3)));
        p.label('aim', aim[0] + 0.4, aim[1], 'goal', load > 0.3 ? 'right' : 'down');
        if (load > 0.4) p.measure([hand[0] + 0.7, aim[1]], [hand[0] + 0.7, hand[1]], '', 'signal');
        if (load > 0.4) p.label('gap', hand[0] + 0.6, hand[1] - 0.2, 'signal', 'down');
      },
    },
  ],

  live: {
    formula: 'F = K * d',
    say: ({ F, W }) => (Math.abs(F) > 45 ? 'The motor can only give {F:45 N}.' : Math.abs(W) > 0.5 ? `The hill pulls ${W > 0 ? 'back' : 'ahead'} with {F:${num(Math.abs(W))} N}.` : 'On the flat, nothing pulls back.'),
  },
  won: ({ up, down, pushUp, pushDown }) => `Uphill your flag led by {d:${num(100 * up, 1)} cm}, downhill it trailed by {d:${num(100 * down, 1)} cm}. Times your {K:gain}, that made {F:${num(pushUp)} N} and {F:${num(pushDown)} N}: just what balanced the weight.`,
});
