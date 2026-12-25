import { axes, clamp, cross, DEG, defineLesson, during, ease, head, num, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { along, link } from './learn-l3a-linkages.ts';

const R = 0.1, L = 0.24, PUSH = 44; // the engine of the game: crank and rod in metres, one shot in newtons

/** Crank pin and piston pin in metres, seen from the axle. The crank stands at `turn`, clockwise from the top. */
function pose(turn: number): { pin: P; top: number } {
  const x = R * Math.sin(turn), y = R * Math.cos(turn);
  return { pin: [x, y], top: y + Math.sqrt(L * L - x * x) };
}
/** Where the line of the rod crosses the level of the axle: the arm of the push. Right is positive. */
function armOf(turn: number): number {
  const { pin: [x, y], top } = pose(turn);
  return (x * top) / (top - y);
}

interface Look { wheel?: number; face?: 'happy' | 'calm' | 'worried' | 'dizzy'; spark?: number }
/** The engine cut open. x, y is its axle and one metre is `size` units. Returns the way from metres to the picture. */
function engine(p: Pen, x: number, y: number, size: number, turn: number, { wheel = 0.2, face, spark = 0 }: Look = {}): (at: P) => P {
  const on = ([u, w]: P): P => [x + u * size, y + w * size], { pin, top } = pose(turn), wide = 0.034 * size;
  p.box(...on([0, 0.32]), 0.17 * size, 0.27 * size, { fill: '#dbe7f2', round: 0.02 * size, thick: 0 });
  for (const side of [-1, 1]) p.box(...on([side * 0.078, 0.32]), 0.022 * size, 0.27 * size, { fill: 'iron', round: 0.008 * size });
  p.disc(x, y, wheel * size, { fill: 'graphite' });
  p.disc(x, y, wheel * 0.85 * size, { fill: 'steel', thick: 0 });
  // Everything on the wheel turns with it, so that the turning is easy to see.
  for (let i = 0; i < 5; i++) p.disc(...on([wheel * 0.62 * Math.sin(turn + ((i + 0.5) * TAU) / 5), wheel * 0.62 * Math.cos(turn + ((i + 0.5) * TAU) / 5)]), wheel * 0.14 * size, { fill: 'iron', thick: 0 });
  if (spark > 0.02) p.fade(spark, () => p.box(...on([0, (top + 0.05 + 0.455) / 2]), 0.13 * size, Math.max(0.05, 0.4 - top) * size, { fill: '#ffb55a', round: 0.2, thick: 0 }));
  p.box(...on([0, top + 0.012]), 0.134 * size, 0.07 * size, { fill: 'mint', round: 0.012 * size });
  p.box(...on([0, top + 0.033]), 0.134 * size, 0.01 * size, { fill: 'graphite', thick: 0, round: 0 });
  link(p, on([0, 0]), on(pin), 'brass', wide * 1.15);
  link(p, on([0, top]), on(pin), 'steel', wide * 0.85);
  p.disc(...on(pin), wide * 0.62, { fill: 'brass', thick: 0.03 });
  if (face) head(p, ...on([0, 0.5]), 0.14 * size, face);
  else p.box(...on([0, 0.46]), 0.2 * size, 0.035 * size, { fill: 'shell', round: 0.01 * size });
  return on;
}

// A push that never stops speeds the wheel up on the way down and takes the same away on the way up.
const SPEED = (turn: number) => Math.sqrt(0.55 + 26 * (pose(0).top - pose(turn).top));
const TIMES: number[] = [0];
for (let i = 1; i <= 360; i++) TIMES.push(TIMES[i - 1] + DEG / SPEED((i - 0.5) * DEG));
/** Angle after a share `k` of one turn. */
function carried(k: number): number {
  const time = clamp(k) * TIMES[360], i = Math.max(1, TIMES.findIndex((x) => x >= time));
  return (i - 1 + (time - TIMES[i - 1]) / (TIMES[i] - TIMES[i - 1])) * DEG;
}

export default defineLesson({
  symbols: {
    F: { name: 'push', color: 'force', unit: 'N' },
    x: { name: 'arm', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    T: { name: 'torque', color: 'torque', unit: 'N·m', digits: 1 },
  },

  steps: [
    {
      say: 'Engines, pumps and some hopping robots need this pair. A rod and a crank join a part that goes {signal:up and down} to a wheel that goes {velocity:round}.',
      alt: 'An engine with a robot head, cut open. A mint piston slides up and down in a cylinder. A steel rod joins it to a brass crank on a spinning wheel.',
      seconds: 6,
      still: 1.3,
      draw(p, t) {
        const turn = (t / 6) * 3 * TAU;
        engine(p, 0, -2.15, 11.2, turn, { face: 'happy', spark: Math.max(0, Math.cos(turn - 0.5)) ** 3 * (Math.sin(turn) > 0 ? 1 : 0) });
        const down = Math.sin(turn);
        p.floor(-4.55);
        p.arrow(-1.9, 1.7 + 1.2 * down, 0, -2.4 * down, 'signal', { width: 0.36 });
        p.twist(0, -2.15, 2.8, 130 * DEG, -80 * DEG, 'velocity', { width: 0.34 });
        p.label('up and down', -2.3, 1.7, 'signal', 'left');
        p.label('round and round', 2.2, 0.2, 'velocity', 'right');
      },
    },
    {
      say: 'Both engines get the same {F:push}. In the left one, rod and crank form one straight line at the top, so the push only presses on the axle.',
      alt: 'Two engines get the same push from above. In the left one, rod and crank stand in one line and the wheel stays still. In the right one the crank points to the side and the wheel turns.',
      seconds: 5,
      still: 2.7,
      draw(p, t) {
        const push = during(t, 0.9, 3, 0.25), go = 62 * DEG + 1.15 * ease(t, 1.1, 3.6), y = -2.1, size = 11.4;
        p.floor(-4.6);
        for (const [x, turn] of [[-3, 0], [3, go]] as const) {
          const on = engine(p, x, y, size, turn, { face: turn === 0 && push > 0.3 ? 'worried' : 'calm', spark: push * 0.8 }), { top, pin } = pose(turn), [, py] = on([0, top + 0.05]);
          if (turn === 0) p.line([on([0, top]), on([0, -0.05])], 'danger', { width: 0.12, dash: true });
          else p.line([on([0, top]), on(along([0, top], pin, 1.25))], 'goal', { width: 0.12, dash: true });
          p.arrow(x, py + 1.5 * push, 0, -1.5 * push, 'force', { width: 0.4 });
        }
        p.twist(3, y, 1.75, 20 * DEG, -1.5 * push, 'torque', { width: 0.28 });
        cross(p, -5.2, 1.9, t - 1.5, 0.55);
        tick(p, 5.2, 1.9, t - 1.9, 0.55);
        p.label('dead centre', -3, -4.1, 'danger', 'down');
        p.label('it turns', 3, -4.1, 'goal', 'down');
      },
    },
    {
      say: 'Follow the line of the rod to the level of the axle: that distance is the {x:arm} of the push. Turn the {player:crank} and watch it.',
      alt: 'An engine with a yellow knob on its crank. The line of the rod runs on to a white level line through the axle. The distance from the axle to that crossing is the arm. A violet arrow shows the torque.',
      seconds: 4,
      still: 2,
      drag: { turn: { label: 'Crank angle', min: 0, max: 360, value: 8, step: 1, unit: '°', at: ({ turn }) => { const [x, y] = pose(turn * DEG).pin; return [-1.6 + 12.6 * x, -1.9 + 12.6 * y]; } } },
      numbers: ({ turn }) => ({ F: PUSH, x: armOf(turn * DEG), T: PUSH * armOf(turn * DEG) }),
      formula: 'F * x = T',
      twice: 'Twice the {x:arm}: twice the {T:torque}. No arm at the {signal:dead centres}: no torque, however hard you push.',
      draw(p, t, { turn, x, T }) {
        const size = 12.6, X = -1.6, Y = -1.9, { top } = pose(turn * DEG), beat = 0.15 * Math.sin((t / 4) * 2 * TAU);
        p.mat();
        const on = engine(p, X, Y, size, turn * DEG), [, py] = on([0, top + 0.05]);
        p.line([on([-0.27, 0]), on([0.27, 0])], 'white', { width: 0.08 });
        const foot = on([x, 0]);
        p.line([on([0, top]), foot], 'signal', { width: 0.1, dash: true });
        p.line([on([0, 0]), foot], 'signal', { width: 0.3 });
        p.disc(...foot, 0.16, { fill: 'signal', thick: 0 });
        p.arrow(X, py + 1.3 + beat, 0, -1.3 - beat, 'force', { width: 0.44 });
        p.twist(X, Y, 2.8, 90 * DEG, -T * 0.42, 'torque', { width: 0.36 });
        p.label(`${PUSH} N`, X + 0.3, py + 0.8, 'force', 'right');
        p.label(`arm ${num(100 * Math.abs(x), 1)} cm`, X + 3.4, Y, 'signal', 'right');
        p.label(Math.abs(T) < 0.3 ? 'dead centre' : T > 0 ? `turns right: ${num(T, 1)} N·m` : `turns left: ${num(-T, 1)} N·m`, 3.5, 2.6, Math.abs(T) < 0.3 ? 'danger' : 'torque', 'up');
      },
    },
    {
      say: 'If you never stop pushing, you gain nothing. What the right half of the turn gives, the left half takes back.',
      alt: 'An engine above a graph of its torque over one turn. The curve is above zero for the right half of the turn and just as far below zero for the left half. The wheel speeds up, then slows down again.',
      seconds: 7,
      still: 5.4,
      draw(p, t) {
        const turn = carried(t / 7), deg = turn / DEG, x = -2.4, y = 1, size = 8.2;
        p.mat();
        const on = engine(p, x, y, size, turn), [, py] = on([0, pose(turn).top + 0.05]);
        p.arrow(x, py + 0.9, 0, -0.9, 'force', { width: 0.34 });
        p.twist(x, y, 2.1, 90 * DEG, -0.62 * SPEED(turn), 'velocity', { width: 0.3 });
        p.label(deg < 180 ? 'getting faster' : 'braked again', 1.2, 2.6, deg < 180 ? 'goal' : 'danger', 'right');
        const graph = axes(p, { x: 0, y: -2.95, w: 11.2, h: 3.7, from: [0, -5.6], to: [360, 5.6], names: ['crank °', 'torque N·m'], marksX: [0, 90, 180, 270], marksY: [0] });
        const T = (a: number) => PUSH * armOf(a * DEG);
        const area = (a0: number, a1: number): P[] => [graph.at(a0, 0), ...Array.from({ length: 41 }, (_, i): P => { const a = a0 + ((a1 - a0) * i) / 40; return graph.at(a, T(a)); }), graph.at(a1, 0)];
        p.area(area(0, Math.min(deg, 180)), 'goal', 0.4);
        if (deg > 180) p.area(area(180, deg), 'danger', 0.35);
        graph.curve(T, 'torque');
        graph.dot(deg, T(deg), 'torque', 0.2);
      },
    },
    {
      say: 'With three pistons on one shaft, one of them always has an arm. In the game you have just one, so watch its {signal:brass pin}.',
      alt: 'Three engines side by side turn together, each a third of a turn behind the last. The one that is pushed changes all the time, so that no dead centre ever stops the shaft.',
      seconds: 6,
      still: 1.1,
      draw(p, t) {
        const turn = (t / 6) * 2 * TAU;
        p.floor(-4.4);
        p.box(0, -2.2, 11.6, 0.5, { fill: 'steel', round: 0.1 });
        [-3.9, 0, 3.9].forEach((x, i) => {
          const own = turn - (i * TAU) / 3, push = clamp(Math.sin(own) * 1.6), on = engine(p, x, -2.2, 12.2, own, { wheel: 0.145, spark: push * 0.8 }), [, py] = on([0, pose(own).top + 0.05]);
          p.arrow(x, py + 1.4 * push, 0, -1.4 * push, 'force', { width: 0.4 });
          if (push > 0) p.twist(x, -2.2, 1.45, 100 * DEG, -2 * push, 'torque', { width: 0.26 });
        });
      },
    },
  ],

  live: {
    formula: 'F * x = T',
    say: () => 'Pin right of the axle: {x:+}. Pin left: {x:−}.',
  },
  won: ({ right, left, rightArm, leftArm }) => `Right took ${num(right)} shots with the arm at {x:${num(100 * rightArm, 1)} cm} on average, left took ${num(left)} at {x:${num(100 * leftArm, 1)} cm}. The piston only ever pushed down: the side of the arm chose the way.`,
});
