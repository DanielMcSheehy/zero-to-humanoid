import { chip, clamp, cross, defineLesson, ease, mix, num, robot, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { humanoid, pace } from './learn-l9-body.ts';

// Of the game: shares of the computer, seconds until a vision job runs, and how far ahead it sees, metres.
const BALANCE = 0.3, JOB = 0.5, START = 0.5, SIGHT = 0.95, SPEED = 0.32;
const FALLEN = 0.55; // radians: nothing holds it any more
const SLOW = 5; // the fall is shown this many times slower

/**
 * A body that is nudged, and a computer that corrects it every `late` seconds. Between two results the push stays as it was,
 * as in the game: from about 50 ms on, every push does more than it should. Returns the tilt so far in radians, every 5 ms.
 */
function tilts(late: number, seconds: number): number[] {
  const dt = 0.001, list: number[] = [];
  let angle = 0, speed = 0.8, push = 0, next = 0;
  for (let i = 0; i <= seconds / dt; i++) {
    if (i * dt >= next - 1e-9) {
      push = -40 * speed - 200 * angle;
      next += Math.max(dt, late);
    }
    if (i % 5 === 0) list.push(angle);
    if (Math.abs(angle) < FALLEN) {
      speed += push * dt;
      angle += speed * dt;
    }
  }
  return list;
}

/** Its body in one piece, tipped around its feet. */
const tipped = (p: Pen, x: number, floor: number, scale: number, angle: number) =>
  p.at(x, floor, { scale, turn: angle }, () => humanoid(p, 0, { mood: Math.abs(angle) > 0.5 ? 'dizzy' : Math.abs(angle) > 0.06 ? 'worried' : 'calm' }));

const FLOOR = -4;
const CYCLE = 4.6, X0 = -5.6; // width of one turn of the computer, and where it starts

export default defineLesson({
  symbols: {
    L: { name: 'load', color: 'electric', unit: '%', times: 100 },
    B: { name: 'balance', color: 'signal', unit: '%', times: 100 },
    n: { name: 'vision jobs' },
    J: { name: 'one vision job', unit: '%', times: 100 },
  },
  steps: [
    {
      say: 'Balance a broom on your hand. Look away for a moment, and it {danger:falls}. A humanoid is such a broom, and its computer must never look away.',
      alt: 'A robot balances a broom on its hand with small quick moves. It looks away, the hand stops, and the broom tips over and falls.',
      seconds: 8,
      still: 5.4,
      draw(p, t) {
        const away = ease(t, 3.4, 3.8), s = Math.max(0, t - 3.8), x = -2.4, sway = 0.13 * Math.sin(t * 5) * (1 - away);
        const fall = Math.min(1.75, 0.05 * Math.sinh(2.3 * s)) * (s > 0 ? 1 : 0), hand: P = [x + 2.7 + 0.35 * Math.sin(t * 5 - 0.5) * (1 - away), -0.4];
        p.floor(FLOOR);
        const drop = Math.max(0, fall - 1.2) * 4, foot: P = [hand[0] + 0.1, hand[1] + 0.25 - drop];
        p.at(...foot, { turn: -(sway + fall) }, () => {
          p.bar([0, 0], [0, 3.4], 0.2, { fill: 'wood' });
          p.box(0, 3.6, 1.5, 0.35, { fill: 'graphite', round: 0.08 });
          p.shape([[-0.75, 3.7], [0.75, 3.7], [0.9, 4.5], [-0.9, 4.5]], { fill: 'brass', round: 0.08 });
        });
        robot(p, x, FLOOR, { size: 6, look: mix(0.8, -1, away), mood: fall > 0.4 ? 'worried' : 'calm', right: hand });
        p.label(away > 0.5 ? 'it looks away' : 'it looks and corrects', -2.4, 3.2, away > 0.5 ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'Its computer feels each tilt and pushes back. Drag how {danger:late} that comes. Too late, and the push fits a tilt that is long gone.',
      alt: 'A humanoid is nudged. With results a few milliseconds old it stands still again. From fifty milliseconds on each correction overshoots more than the last, and it falls. A line shows its tilt.',
      seconds: 6,
      still: 4.4,
      drag: { late: { label: 'Each result is late by', min: 5, max: 100, value: 75, step: 5, unit: 'ms', at: ({ late }) => [mix(-4.6, 4.6, (late - 5) / 95), 4.35] } },
      rule: 'A walking body falls in about a second. So its balance must be worked out hundreds of times a second, and always on time.',
      draw(p, t, { late }) {
        const time = Math.max(0, t - 0.8) / SLOW, list = tilts(late / 1000, 1.04), now = Math.min(list.length - 1, Math.floor(time / 0.005)), x0 = 0.6, w = 5, y = 0.1;
        // It always falls to the left, into the free part of the picture.
        const side = list[list.length - 1] < 0 ? -1 : 1, angle = side * list[now], most = Math.max(...list.slice(Math.max(0, now - 22), now + 1).map(Math.abs));
        const state = most > 0.5 ? 'it falls' : most > 0.02 ? 'it shakes' : time > 0.1 ? 'it stands' : 'a push';
        p.floor(FLOOR);
        p.line([[-4.6, 4.35], [4.6, 4.35]], 'graphite', { width: 0.1 });
        for (const ms of [5, 50, 100]) p.text(`${ms} ms`, mix(-4.6, 4.6, (ms - 5) / 95), 3.65, { size: 0.38 });
        // The tilt over time, with a mark for every new result.
        p.box(x0 + w / 2, y, w + 0.4, 5.2, { fill: 'white', round: 0.25 });
        p.line([[x0, y], [x0 + w, y]], 'goal', { width: 0.06, dash: true });
        const at = (i: number, a: number): P => [x0 + (w * i) / (list.length - 1), y + clamp(a * 3.6, -2.1, 2.1)];
        for (let ms = 0; ms <= 1040; ms += late) p.line([[at(ms / 5, 0)[0], y - 2.45], [at(ms / 5, 0)[0], y - 2.2]], 'signal', { width: late < 10 ? 0.02 : 0.08, alpha: ms <= time * 1000 ? 1 : 0.25 });
        p.line(list.slice(0, now + 1).map((a, i) => at(i, side * a)), most > 0.12 ? 'danger' : 'signal', { width: 0.12 });
        p.label('tilt', x0 + 0.1, y + 2.5, 'signal', 'right');
        p.label('each mark: a new result', x0 + w / 2, y - 2.7, 'signal', 'down');
        tipped(p, -1.9, FLOOR, 5.1, angle);
        const shove = 1.4 * ease(t, 0.2, 0.8);
        if (t < 1.1) p.arrow(side < 0 ? -4.1 : 0.3, FLOOR + 4, -side * shove, 0, 'force', { width: 0.3 });
        p.label(state, -3.7, 2.4, most > 0.12 ? 'danger' : most > 0.02 ? 'signal' : 'goal', 'up');
      },
    },
    {
      say: 'The same computer also runs the eyes, one job after the other. Switch on more {J:vision jobs}: past {danger:100 %}, the next {B:balance} has to wait.',
      alt: 'Three rows show three turns of the computer. Each has a balance block and up to two vision blocks. With two, the blocks reach past the end of the turn, and in every row balance starts later. The robot next to it falls.',
      seconds: 6,
      still: 5,
      drag: { n: { label: 'Vision jobs', min: 0, max: 2, value: 2, step: 1, at: ({ n }) => [X0 + CYCLE * (BALANCE + n * JOB), 3.95] } },
      numbers: ({ n }) => ({ B: BALANCE, J: JOB, L: BALANCE + n * JOB }),
      formula: 'L = B + n * J',
      twice: 'One {J:vision job}: 80 %, all on time. A second one: 130 %, too much for one computer.',
      draw(p, t, { n, L }) {
        const over = Math.max(0, L - 1), row = 1.25, done = clamp((t - 0.3) / 4) * 3, falls = over > 0 ? 1.45 * ease(t, 3, 4.4) ** 2 : 0;
        p.floor(-4.5);
        p.line([[X0, 3.95], [X0 + CYCLE * 1.3, 3.95]], 'graphite', { width: 0.1 });
        p.box(X0 + CYCLE / 2, 0.6, CYCLE, 5, { fill: 'white', round: 0.1, thick: 0.06 });
        for (let k = 0; k < 3; k++) {
          const wait = k * over, y = 2.25 - k * 1.65, shown = clamp(done - k) * L;
          let from = 0;
          for (const [name, share, fill] of [['balance', BALANCE, 'signal'], ['boxes', JOB, 'sky'], ['carts', JOB, 'rose']] as const) {
            if (name === 'carts' ? n < 2 : name === 'boxes' && n < 1) continue;
            const wide = clamp(shown - from, 0, share) * CYCLE, x = X0 + (wait + from) * CYCLE;
            if (wide > 0.05) p.box(x + wide / 2, y, wide - 0.06, row, { fill, round: 0.1 });
            if (wide > share * CYCLE * 0.8) p.text(name, x + wide / 2, y, { size: 0.32, color: name === 'balance' ? 'white' : 'ink' });
            from += share;
          }
          if (wait > 0 && shown > 0.1) p.arrow(X0, y, wait * CYCLE - 0.05, 0, 'danger', { width: 0.2 });
        }
        p.line([[X0 + CYCLE, -2], [X0 + CYCLE, 3.2]], over > 0 ? 'danger' : 'goal', { width: 0.1, dash: true });
        p.label('one turn: 100 %', X0 + CYCLE, -2, over > 0 ? 'danger' : 'goal', 'down');
        if (over > 0 && done > 1.2) p.label('late', X0 + 0.3, -0.2, 'danger', 'down');
        p.label(`load ${num(100 * L)} %`, 4.1, 3.2, 'electric', 'up');
        tipped(p, 4.4, -4.5, 3.9, falls);
      },
    },
    {
      say: 'A vision job needs {electric:half a second} to start. So switch it on before the box is close. Real humanoids give the eyes a chip of their own.',
      alt: 'Two robots walk towards a box. One switches its eyes on early, sees the box and steps around it. The other one switches late, and its job is still loading when it bumps into the box.',
      seconds: 9,
      still: 7.4,
      draw(p, t) {
        const M = 3, from = -1.2, box = 0.35, touch = box - 0.17, real = t * 0.85; // metres and seconds of the robot
        for (const [floor, on, early] of [[0.75, 0.9, true], [-3.9, 3.95, false]] as const) {
          const walked = from + SPEED * real, hit = !early && walked >= touch, x = hit ? touch : walked, load = clamp((real - on) / START), sees = load === 1 && x < box && box - x < SIGHT;
          p.box(0, floor - 0.3, 11.6, 0.9, { fill: 'stone', round: 0.1 });
          p.box(box * M + 0.3, floor + 0.2, 0.45, 0.45, { fill: sees || (early && x >= box) ? 'goal' : 'wood', round: 0.05, thick: 0.05 });
          // Around the box means towards the viewer: a little further down in the picture.
          const aside = early ? 0.4 * ease(x, box - 0.6, box - 0.2) * (1 - ease(x, box + 0.35, box + 0.6)) : 0;
          p.at(x * M, floor - 0.05 - aside, { scale: M }, () => humanoid(p, 0, { feet: hit ? undefined : pace(x / 0.16, 0.16), lean: hit ? -0.14 : 0, mood: hit ? 'dizzy' : sees ? 'happy' : 'calm' }));
          if (sees && !hit && box - x > 0.2) p.line([[x * M + 0.35, floor + 1.17 * M], [box * M + 0.2, floor + 0.4]], 'signal', { width: 0.07 });
          chip(p, -5, floor + 3.1, 'eyes', { w: 1.5, h: 0.9 });
          p.box(-5, floor + 2.25, 1.5, 0.3, { fill: '#e3e7f0', round: 0.1, thick: 0 });
          if (load > 0.02) p.box(-5 - 0.75 * (1 - load), floor + 2.25, 1.5 * load, 0.3, { fill: 'electric', round: 0.1, thick: 0 });
          p.label(load === 0 ? 'off' : load < 1 ? 'starts' : 'sees', -5, floor + 2.1, load === 1 ? 'goal' : 'electric', 'down');
          if (hit) cross(p, 4.9, floor + 2.6, t - (touch - from) / SPEED / 0.85, 0.5);
          if (early) tick(p, 4.9, floor + 2.6, (x - box - 0.3) * 4, 0.5);
        }
      },
    },
  ],
  live: {
    formula: 'L = B + n * J',
    say: ({ late, ahead, kind }) => (late > 0 ? `{danger:Overload}: each balance result is ${num(late)} ms late.` : kind === 0 ? 'Nothing more in its way.' : `Next in its way: ${kind === 1 ? 'a box' : 'a cart'}, {signal:${num(ahead, 1)} m} ahead.`),
  },
  won: ({ most, over, switches }) => (most > 1
    ? `For ${num(over, 1)} s you ran both jobs: {L:130 %}, and balance came late. It was short enough. With one job at a time, {L:80 %}, there is always time for balance.`
    : `Never more than {L:${num(100 * most)} %}: with one vision job at a time, every balance result came on time. You switched ${num(switches)} times, each time before the next thing was close.`),
});
