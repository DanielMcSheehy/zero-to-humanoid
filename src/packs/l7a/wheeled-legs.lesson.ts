import { battery, clamp, defineLesson, ease, mix, num, track, wheel } from '@lesson';
import type { P } from '@lesson';
import { ROLLER, roller, weight } from './learn-l7a-legs.ts';

const { r: R, stand: STAND, pairs: PAIRS } = ROLLER;
const LOAD = 27; // N, a third of the robot on each pair
const CAN = 33; // N that the other two pairs can push without slipping: 0.6 of their load
const LIFT = 18, METRE = 3; // % of the battery, as in the game
const SHIFT = 0.09, STEP = 0.1; // m: how far the body leans, height of the platform

/** Push in newtons that takes a loaded wheel up an edge of height `h`. */
const needed = (h: number) => LOAD * Math.tan(Math.acos((R - h) / R));

/** The wheels of a robot that walks over `s` metres of flat ground, one pair after the other, 0.2 m for each lift. */
function stepping(s: number): { wheels: P[]; lifts: number } {
  const stride = 0.2, one = stride / 3;
  let lifts = 0;
  const wheels = PAIRS.map((x, i): P => {
    // Pair i swings while the body goes from i to i + 1 parts of the stride.
    const at = s / stride - i / 3, n = Math.floor(at), k = clamp((at - n) * 3);
    lifts += Math.max(0, n + (at - n > 0 ? 1 : 0));
    return [x + (n + (k * k * (3 - 2 * k))) * stride + i * one - s + 0.03, R + 0.07 * Math.sin(Math.PI * k)];
  });
  return { wheels, lifts };
}

export default defineLesson({
  symbols: {
    U: { name: 'battery used', color: 'electric', unit: '%' },
    s: { name: 'metres rolled', color: 'signal', unit: 'm', digits: 1 },
    n: { name: 'lifts' },
  },
  steps: [
    {
      say: 'Legs climb stairs, but they drain the {U:battery}. These equal robots cross the same metre of flat floor: one rolls, the other steps.',
      alt: 'Two robots with wheels on their legs cross a flat floor. The rolling one hardly uses its battery, the stepping one is almost empty at the end.',
      seconds: 9,
      still: 7.6,
      draw(p, t) {
        const s = track(t, [[0.5, 0], [7.4, 1]]), size = 5.4, X = -3.1, walk = stepping(Math.min(s, 0.9999)), lifts = Math.min(5, Math.ceil(s * 5));
        for (const [y, walks] of [[0.75, false], [-4.2, true]] as const) {
          const left = 100 - (walks ? lifts * LIFT : 0) - METRE * s, x = X + s * size;
          p.box(0, y - 0.25, 11.6, 0.5, { fill: 'mint', round: 0.15 });
          p.at(x, y, { scale: size }, () => roller(p, 0, STAND, walks ? walk.wheels : PAIRS.map((at): P => [at, R]), walks ? 0 : -s / R, walks && left < 30 ? 'worried' : 'calm'));
          battery(p, -5, y + 2.9, { size: 1.35, charge: left / 100 });
          p.label(`${num(left)} %`, -4.5, y + 2.9, 'electric', 'right');
        }
      },
    },
    {
      say: 'So it should roll whenever it can. But the edge of a step pushes a wheel back. Change the step: how hard must the robot {force:push}?',
      alt: 'A big wheel meets a step. An orange arrow from the edge to the hub lifts the wheel at a low step and only pushes it back at a high one. The push it needs grows and grows.',
      drag: { h: { label: 'Step', min: 0.005, max: 0.1, value: 0.08, step: 0.005, unit: 'cm', times: 100, digits: 1, at: ({ h }) => [1.6, FLOOR2 + h * BIG] } },
      rule: 'A pushed wheel climbs only steps well below its {signal:hub}. The higher the edge, the more it pushes back, not up.',
      seconds: 4.5,
      still: 1.4,
      draw(p, t, { h }) {
        const r = R * BIG, edge = 1.6, high = h * BIG, F = h < R - 0.001 ? needed(h) : Infinity, can = F <= CAN;
        // At the edge the wheel turns around it, if the push is strong enough.
        const a = Math.acos(clamp((R - Math.min(h, R)) / R)), start = -r * Math.sin(a), roll = ease(t, 0, 1), up = can ? ease(t, 1.8, 3.2) : 0, now = a * (1 - up);
        const shake = !can && t > 1.8 && t < 3.6 ? 0.05 * Math.sin(t * 40) : 0, over = can ? ease(t, 3.2, 4.4) * 2 : 0;
        const x = edge + (up > 0 ? -r * Math.sin(now) + over : start - 1.6 * (1 - roll)) + shake, y = up > 0 ? FLOOR2 + high + r * Math.cos(now) : FLOOR2 + r;
        p.floor(FLOOR2);
        p.bleed(() => p.box(edge + 5, FLOOR2 + high / 2, 10, high, { fill: 'stone', round: 0.08 }));
        wheel(p, x, y, r, -x / r);
        p.line([[-5.8, FLOOR2 + r], [5.8, FLOOR2 + r]], 'signal', { width: 0.05, dash: true, alpha: 0.55 });
        if (roll === 1 && up < 0.9) {
          const corner: P = [edge, FLOOR2 + Math.min(high, r)], dx = x - corner[0], dy = y - corner[1], long = Math.hypot(dx, dy);
          // The edge pushes back as hard as the robot pushes, and more when it also carries the wheel.
          const back = -dx / long, edgePush = Math.min(CAN / back, F < Infinity ? LOAD / (dy / long) : CAN) * 0.06;
          p.arrow(...corner, (dx / long) * edgePush, (dy / long) * edgePush, 'force', { width: 0.36 });
          p.arrow(x - r - 0.2 - CAN * 0.06, y, CAN * 0.06, 0, 'force', { width: 0.36 });
          p.label(high >= r ? 'the edge: only back' : 'the edge: back and up', corner[0] + 0.3, FLOOR2 - 0.5, 'force', 'down');
        }
        p.label(can ? `needs ${num(F)} N: it rolls up` : F < 400 ? `needs ${num(F)} N` : 'no push is enough', 0, 4.4, can ? 'goal' : 'danger', 'up');
        p.label(`it can push ${CAN} N`, -3.6, FLOOR2 + 2 * r + 0.2, 'force', 'up');
      },
    },
    {
      say: 'If the edge is too high, it steps up. First the body leans, until its {goal:weight} is between the wheels that stay down. Then a pair lifts.',
      alt: 'A robot stands in front of a platform. Its body shifts back, its front wheels rise, it rolls ahead and puts them on the platform.',
      seconds: 9,
      still: 3.4,
      draw(p, t) {
        const size = 10, floor = -3.6, lean = SHIFT * (ease(t, 0.8, 1.9) - ease(t, 7.4, 8.4)), up = ease(t, 2.1, 3.1), down = ease(t, 6, 6.8), go = 0.2 * ease(t, 3.8, 5.6);
        const X = -0.23 + go, edge = 0.1, high = mix(0.125 * up, STEP, down), x = X - lean, zone: [number, number] = [X + (up > 0 && down < 1 ? PAIRS[1] : PAIRS[0]), X + PAIRS[2]];
        p.floor(floor);
        p.at(0, floor, { scale: size }, () => {
          p.bleed(() => p.box(edge + 0.5, STEP / 2, 1, STEP, { fill: 'stone', round: 0.01, thick: 0.012 }));
          p.bar([zone[1], -0.03], [zone[0], -0.03], 0.03, { fill: 'goal', thick: 0 });
          roller(p, x, STAND + 0.02 * up, PAIRS.map((at, i): P => [X + at, R + (i === 0 ? high : 0)]), -go / R, down > 0.9 ? 'happy' : 'calm');
          p.line([[x + 0.02, STAND], [x + 0.02, 0]], 'goal', { width: 0.012, dash: true });
          weight(p, x + 0.02, STAND, 0.034);
        });
        const [say, when] = t < 2.1 ? ['1. lean back', 0.8] : t < 3.6 ? ['2. lift', 2.1] : t < 6 ? ['3. roll', 3.6] : ['4. down', 6];
        if (t > when) p.label(say as string, 0, 1.6, 'signal', 'up');
      },
    },
    {
      say: 'Here, one lift costs as much as rolling six metres. In the game, look at each obstacle and ask whether the {s:wheels} can do it.',
      alt: 'Two bars of battery blocks. Six metres of rolling take six small blocks. One lift takes a single block of the same length.',
      seconds: 9,
      still: 8.4,
      numbers: (_, t) => {
        const s = 6 * ease(t, 0.4, 4.4), n = t > 5.6 ? 1 : 0;
        return { s, n, U: METRE * s + LIFT * n };
      },
      formula: 'U = 3 * s + 18 * n',
      twice: 'Twice the {s:metres}: twice their 3 %. But one {n:lift} more costs as much as six metres.',
      draw(p, t, { s, n }) {
        const x0 = -5.2, unit = 1.6, lift = ease(t, 5, 6) - ease(t, 6.6, 7.4), size = 5;
        p.floor(-0.4);
        p.bleed(() => { for (let i = -1; i < 9; i++) p.box(i * 2.4 - ((s * 5) % 2.4) - 4.8, -0.54, 0.9, 0.12, { fill: 'white', thick: 0, round: 0.05 }); });
        p.at(0.4, -0.4, { scale: size * 1.7 }, () => roller(p, -lift * SHIFT, STAND, PAIRS.map((at, i): P => [at, R + (i === 0 ? 0.125 * lift : 0)]), -s * 3, 'calm'));
        for (let i = 0; i < 6; i++) {
          const k = clamp(s - i);
          if (k > 0.05) p.box(x0 + (i + k / 2) * unit, -2.1, unit * k - 0.08, 0.85, { fill: 'electric', round: 0.12 });
        }
        if (n > 0) p.box(x0 + 3 * unit, -3.9, 6 * unit - 0.08, 0.85, { fill: 'electric', round: 0.12 });
        p.label(`${num(s)} m: ${num(METRE * s)} %`, x0 + 3 * unit, -1.68, 'signal', 'up');
        if (n > 0) p.label('1 lift: 18 %', x0 + 3 * unit, -3.48, 'electric', 'up');
      },
    },
  ],
  live: {
    formula: 'U = 3 * s + 18 * n',
    say: ({ U, spare }) => `${num(100 - U)} % left: enough for ${num(spare)} ${spare === 1 ? 'lift' : 'lifts'}.`,
  },
  won: ({ s, n }) => `You rolled ${num(s, 1)} m for {U:${num(METRE * s)} %} of the battery. The ${num(n)} lifts took {U:${num(LIFT * n)} %}${n > 3 ? ', and three would have done' : ', all of them for the step that no wheel can climb'}.`,
});

const BIG = 36, FLOOR2 = -3;
