import { DEG, axes, defineLesson, ease, mix, num, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { BODY, HALF, facing, humanoid, pace, plumb } from './learn-l9-body.ts';

const CROOKED = 5.5; // degrees by which the chip of the game sits crooked at first
const EDGE = 0.08; // metres: with the weight further off than this, the robot must step
const FLOOR = -4;

/** What the two senses say while it walks, and both mixed, in degrees, every 0.05 s. */
const SENSES = (() => {
  const list: { gyro: number; gravity: number; mixed: number }[] = [], dt = 0.01, drift = 1.6;
  let gyro = 0, mixed = 0;
  for (let i = 0; i <= 800; i++) {
    const t = i * dt, step = t % 0.55, tilt = 3 * Math.sin(0.9 * t), turning = 2.7 * Math.cos(0.9 * t);
    const gravity = tilt + 11 * Math.exp(-step / 0.16) * Math.sin(step * 34);
    gyro += (turning + drift) * dt;
    mixed += (turning + drift + (gravity - mixed) / 0.8) * dt;
    if (i % 5 === 0) list.push({ gyro, gravity, mixed });
  }
  return list;
})();

/** The chip in its frame on the chest, through a magnifier. Angles count as in the picture, left is positive. */
function mounted(p: Pen, x: number, y: number, r: number, frame: number, chip: number): void {
  p.disc(x, y, r + 0.18, { fill: 'graphite' });
  p.disc(x, y, r, { fill: 'mint', thick: 0 });
  p.at(x, y, { turn: frame, scale: r }, () => {
    p.box(0, -0.42, 1.5, 0.5, { fill: 'shell', round: 0.05, thick: 0.02 });
    for (const side of [-1, 1]) p.box(side * 0.68, 0, 0.1, 0.44, { fill: 'goal', round: 0.03, thick: 0.02 });
    p.box(0, -0.16, 1.3, 0.06, { fill: 'goal', round: 0.02, thick: 0.02 });
  });
  p.at(x, y, { turn: chip, scale: r }, () => {
    p.box(0, 0, 1.16, 0.14, { fill: '#2f6f8f', round: 0.03, thick: 0.03 });
    p.box(0, 0.14, 0.62, 0.16, { fill: 'rubber', round: 0.03, thick: 0.02 });
    for (const side of [-1, 1]) p.disc(side * 0.46, 0.08, 0.06, { fill: 'brass', thick: 0.01 });
    p.arrow(0, 0.3, 0, 0.5, 'signal', { width: 0.07 });
  });
}

/** From its side with both feet on the floor, leaning back by `lean` radians. */
function leaning(p: Pen, x: number, M: number, lean: number, mood: 'calm' | 'worried' | 'happy'): P {
  const hip = -BODY.hip * Math.sin(lean);
  p.at(x, FLOOR, { scale: M }, () => {
    humanoid(p, hip, { hip: BODY.hip * Math.cos(lean), feet: [[0.02, 0], [0.02, 0]], lean, mood });
    p.at(hip, BODY.hip, { turn: lean }, () => p.box(0.02, 0.37, 0.07, 0.03, { fill: 'rubber', round: 0.008, thick: 0.006 }));
  });
  return [x + (hip - 0.37 * Math.sin(lean)) * M, FLOOR + (BODY.hip + 0.37) * M];
}

export default defineLesson({
  symbols: {
    s: { name: 'weight off centre', color: 'danger', unit: 'cm', times: 100, digits: 1 },
    h: { name: 'height of weight', unit: 'm', digits: 2 },
    a: { name: 'lean', color: 'signal', unit: '°', times: 1 / DEG, digits: 1 },
  },
  steps: [
    {
      say: 'A humanoid balances by a chip in its chest. Each step shakes its sense of {acceleration:gravity}, and its {velocity:gyro} creeps away. Mixed, they are {goal:right}.',
      alt: 'A humanoid walks. In a graph the line of the gravity sense jumps with every step, the line of the gyro slowly climbs away, and the mixed line stays calm and close to the real tilt.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const M = 5.4, x = -4, now = Math.min(SENSES.length - 1, Math.floor(t / 0.05)), lean = -3 * DEG * Math.sin(0.9 * t);
        p.floor(FLOOR);
        p.at(x, FLOOR, { scale: M }, () => {
          humanoid(p, 0, { feet: pace(t / 0.55, 0.22), lean, swing: 0.07 * Math.sin((t / 0.55) * Math.PI) });
          p.at(0, BODY.hip, { turn: lean }, () => p.box(0.02, 0.37, 0.07, 0.03, { fill: 'rubber', round: 0.008, thick: 0.006 }));
        });
        const graph = axes(p, { x: 1.9, y: 0.4, w: 7.8, h: 6.6, from: [0, -14], to: [8, 18], names: ['seconds', 'tilt, °'], marksX: [2, 4], marksY: [-10, 0, 10] });
        const line = (key: 'gyro' | 'gravity' | 'mixed') => SENSES.slice(0, now + 1).map((s, i): P => [i * 0.05, Math.max(-14, Math.min(18, s[key]))]);
        graph.line(line('gravity'), 'acceleration', { width: 0.07, alpha: 0.75 });
        graph.line(line('gyro'), 'velocity', { width: 0.11 });
        graph.line(line('mixed'), 'goal', { width: 0.16 });
        const here = (key: 'gyro' | 'gravity' | 'mixed') => graph.at(Math.min(5.2, now * 0.05), SENSES[now][key]);
        if (t > 1.2) p.label('gyro: creeps away', ...graph.at(3.2, 14), 'velocity', 'up');
        if (t > 0.5) p.label('gravity: shaken', ...graph.at(3.2, -13), 'acceleration', 'up');
        if (t > 2.5) p.label('mixed', here('mixed')[0], graph.at(0, 3.5)[1], 'goal', 'up');
      },
    },
    {
      say: 'Now the chip sits {danger:crooked} on its screws. The computer keeps the chip level and not the body, so the body leans and still feels upright.',
      alt: 'A humanoid stands upright, and a magnifier shows the chip in its chest. The chip tips forward in its frame. Then the whole body leans back until the chip is level again.',
      seconds: 8,
      still: 6.5,
      draw(p, t) {
        const slip = CROOKED * DEG * ease(t, 1.6, 2.4) * (1 - ease(t, 7.4, 7.9)), lean = CROOKED * DEG * ease(t, 3.2, 4.4) * (1 - ease(t, 7.4, 7.9)), M = 6.3, x = -2.9, lens: P = [2.8, -0.2];
        p.floor(FLOOR);
        p.line([[x, FLOOR], [x, 4.6]], 'goal', { width: 0.08, dash: true });
        const chest = leaning(p, x, M, lean, slip > 0.02 && lean < 0.03 ? 'worried' : 'calm');
        p.line([chest, [lens[0] - 1.9, lens[1] + 1.8]], 'signal', { width: 0.06, dash: true });
        p.line([chest, [lens[0] - 1.9, lens[1] - 1.8]], 'signal', { width: 0.06, dash: true });
        mounted(p, ...lens, 2.6, lean, lean - slip);
        p.line([[lens[0] - 2.5, lens[1]], [lens[0] + 2.5, lens[1]]], 'signal', { width: 0.05, dash: true });
        p.label(`chip feels ${num((slip - lean) / DEG, 1)}°`, lens[0], lens[1] + 2.9, 'signal', 'up');
        p.label(lean > 0.005 ? `body leans ${num(lean / DEG, 1)}° back` : 'body upright', lens[0], lens[1] - 2.8, lean > 0.02 ? 'danger' : 'goal', 'down');
      },
    },
    {
      say: 'Turn the chip in its frame. The body leans just as far the other way, and its {s:weight} moves off the feet. Past the edge it has to step.',
      alt: 'The player tips the chip in the magnifier. The body leans back by the same angle. A plumb line from its weight moves over the floor, towards the end of a green area under the feet, and past it.',
      seconds: 4,
      still: 2,
      drag: { a: { label: 'Chip crooked by', min: 0, max: 9 * DEG, value: 2 * DEG, step: 0.5 * DEG, at: ({ a }) => [mix(0.9, 5, a / (9 * DEG)), -2.95] } },
      numbers: ({ a }) => ({ h: BODY.com, s: BODY.com * Math.sin(a) }),
      formula: 's = h * sin(a)',
      twice: 'Twice as crooked: the {s:weight} is twice as far off its place.',
      draw(p, t, { a, s, h }) {
        const M = 6.3, x = -2.8, past = s > EDGE, sway = 0.004 * Math.sin(t * Math.PI);
        p.floor(FLOOR);
        p.line([[x - EDGE * M, FLOOR - 0.16], [x + EDGE * M, FLOOR - 0.16]], 'goal', { width: 0.22 });
        leaning(p, x, M, a + sway, past ? 'worried' : 'calm');
        p.at(x, FLOOR, { scale: M }, () => plumb(p, -s, h, past ? 'danger' : 'signal'));
        p.line([[x, FLOOR], [x, FLOOR + 1.28 * M]], 'goal', { width: 0.06, dash: true });
        if (s > 0.01) p.arrow(x, FLOOR + h * M, -s * M, 0, 'danger', { width: 0.24 });
        p.label(`${num(100 * s, 1)} cm off`, x - s * M - 0.55, FLOOR + h * M, 'danger', 'left');
        p.label(past ? 'past the edge: it must step' : 'inside the feet', x, FLOOR - 0.3, past ? 'danger' : 'goal', 'down');
        mounted(p, 2.9, 0.7, 2.3, a, 0);
        p.line([[0.9, -2.95], [5, -2.95]], 'graphite', { width: 0.1 });
        for (const deg of [0, 3, 6, 9]) p.text(`${deg}°`, mix(0.9, 5, deg / 9), -2.4, { size: 0.36 });
      },
    },
    {
      say: 'In the game, a ball knocks the chip askew under its lid. See which way the body leans: the chip is tipped the {signal:other way}. Turn it back.',
      alt: 'From the front: a ball hits the chest, the chip in the magnifier slips to one side, and the body leans to the other side. Then the chip is turned flat into its frame, and the body stands upright.',
      seconds: 8,
      still: 3.8,
      draw(p, t) {
        const HIT = 1.3, slip = 7 * DEG * ease(t, HIT, HIT + 0.5) * (1 - ease(t, 4.8, 5.8)), lean = 7 * DEG * ease(t, HIT + 0.5, HIT + 1.5) * (1 - ease(t, 5, 6.1)), M = 6.2, x = -2.7, lens: P = [2.8, 0];
        const ball: P = t < HIT ? [mix(-5.6, x - 0.9, t / HIT), 0.9 + 1.2 * Math.sin((t / HIT) * Math.PI)] : [x - 0.9 - 1.8 * (t - HIT), 0.9 + 2.5 * (t - HIT) - 4.5 * (t - HIT) ** 2];
        p.floor(FLOOR);
        p.line([[x, FLOOR], [x, 4.4]], 'goal', { width: 0.08, dash: true });
        p.at(x, FLOOR, { scale: M }, () => {
          const hip = -BODY.hip * Math.sin(lean);
          facing(p, hip, { feet: [[-HALF, 0], [HALF, 0]], lean, mood: lean > 0.03 ? 'worried' : t > 6 ? 'happy' : 'calm' });
          p.at(hip, BODY.hip, { turn: lean }, () => p.box(0, 0.37, 0.07, 0.03, { fill: 'rubber', round: 0.008, thick: 0.006 }));
        });
        if (ball[1] > FLOOR + 0.3) p.disc(...ball, 0.45, { fill: 'rose' });
        mounted(p, ...lens, 2.5, lean, lean - slip);
        if (t > 4.5 && t < 6) p.arc(lens[0], lens[1], 2.95, 50 * DEG, (50 + 40 * ease(t, 4.7, 5.8)) * DEG, 'player', { width: 0.26 });
        if (lean > 0.03) {
          p.arrow(x + 0.2, 4.55, -1.5, 0, 'danger', { width: 0.26 });
          p.arrow(lens[0] - 0.2, 3.5, 1.5, 0, 'signal', { width: 0.26 });
          p.label('body', x + 0.3, 4.55, 'danger', 'right');
          p.label('chip', lens[0] - 0.3, 3.5, 'signal', 'left');
        }
        tick(p, 0.2, 3.6, t - 6.3, 0.55);
      },
    },
  ],
  live: {
    formula: 's = h * sin(a)',
    every: 0.25,
    say: ({ felt, a }) => `The chip feels {signal:${num(felt, 1)}°}. The body leans {danger:${num(a / DEG, 1)}°}.`,
  },
  won: ({ most, lost }) => `The chip felt upright all the time, while the body leaned by up to {a:${num(most / DEG, 1)}°}. ${lost > 0 ? 'Turned further from the body, it tipped over. Turned' : 'You turned the chip'} the same way as the body leaned, and ${lost > 0 ? 'the chip' : 'it'} came flat again.`,
});
