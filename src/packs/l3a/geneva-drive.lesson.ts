import { axes, clamp, cross, DEG, defineLesson, during, ease, mix, num, robot, TAU, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

// The same wheel as in the game, in metres: six slots, axles 0.42 apart.
const C = 0.42, CRANK = C * Math.sin(30 * DEG), R = C * Math.cos(30 * DEG), LOCK = 0.15, PIN = 0.014;
const TURN = 2.5; // seconds for one turn of the motor at the start of the game

const polar = (r: number, a: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];
const WHEEL: P[] = Array.from({ length: 6 }, (_, i) => {
  const seen = (r: number) => Math.acos((C * C + r * r - (LOCK + 0.002) ** 2) / (2 * C * r)), half: [number, number][] = [];
  for (const r of [0.165, R]) half.push(polar(r, 30 * DEG - Math.asin(PIN / r)));
  for (let r = R; r > C - LOCK; r -= 0.012) half.push(polar(r, seen(r)));
  const lobe = [...half.map(([x, y]): [number, number] => [x, -y]), ...half.reverse()], [c, s] = polar(1, (30 + 60 * i) * DEG);
  return lobe.map(([x, y]): P => [x * c - y * s, x * s + y * c]);
}).flat();
const DISC: P[] = [...Array.from({ length: 41 }, (_, i): P => polar(LOCK, (60 + i * 6) * DEG)), polar(0.05, 325 * DEG), polar(0.05, 0), polar(0.05, 35 * DEG)];

/** Angle of the wheel for an angle of the motor. The pin points at the wheel at 0, and is in a slot from -60 to 60 degrees. */
function follows(motor: number): number {
  const turns = Math.round(motor / TAU), a = clamp(motor - turns * TAU, -60 * DEG, 60 * DEG);
  return -(turns * 60 * DEG + Math.atan2(CRANK * Math.sin(a), C - CRANK * Math.cos(a)));
}
const inSlot = (motor: number) => Math.abs(motor - Math.round(motor / TAU) * TAU) < 60 * DEG;

interface Place { x?: number; y?: number; size?: number }
/** The machine from above. One metre is `size` units, x and y are between the axles. */
function machine(p: Pen, motor: number, { x = 0.15, y = 0, size = 10.8 }: Place = {}, slip = 0): { wheel: P; driver: P; pin: P } {
  const driver: P = [x - 0.315 * size, y], wheel: P = [driver[0] + C * size, y], [px, py] = polar(CRANK * size, motor), pin: P = [driver[0] + px, y + py];
  p.at(...wheel, { turn: follows(motor) + slip, scale: size }, () => {
    p.shape(WHEEL, { fill: 'sky', thick: 0.012 });
    for (let i = 0; i < 6; i++) p.disc(...polar(0.25, (30 + 60 * i) * DEG), 0.042, { fill: i === 0 ? 'goal' : 'stone', thick: 0.006 });
    p.disc(0, 0, 0.03, { fill: 'graphite', thick: 0.005 });
  });
  p.at(...driver, { turn: motor, scale: size }, () => {
    p.shape(DISC, { fill: 'brass', thick: 0.012 });
    p.bar([0, 0], [CRANK, 0], 0.03, { fill: 'graphite', thick: 0.006 });
    p.disc(0, 0, 0.03, { fill: 'graphite', thick: 0.005 });
    p.disc(CRANK, 0, 0.022, { fill: 'velocity', thick: 0.006 });
  });
  return { wheel, driver, pin };
}

/** Cups on a belt, seen from the side. */
function cup(p: Pen, x: number, y: number, full: boolean): void {
  if (full) p.disc(x, y + 0.7, 0.36, { fill: 'rose' });
  p.shape([[x - 0.62, y + 1], [x - 0.48, y], [x + 0.48, y], [x + 0.62, y + 1]], { fill: 'stone', round: 0.1 });
}

export default defineLesson({
  symbols: {
    t_wait: { name: 'wait', color: 'goal', unit: 's', digits: 2 },
    t_turn: { name: 'motor turn', color: 'velocity', unit: 's', digits: 2 },
  },

  steps: [
    {
      say: 'A machine that fills cups must let each cup {goal:stop and wait}, but its motor spins on. While the belt keeps moving, the balls miss.',
      alt: 'A robot drops balls onto cups on a belt. While the belt runs all the time, the balls land between the cups. When the belt stops for each cup, they land inside.',
      seconds: 9,
      still: 8,
      draw(p, t) {
        const steps = t >= 4.5, s = steps ? t - 4.5 : t, beat = 1.5, n = Math.floor(s / beat), k = s / beat - n, gap = 3;
        // Running all the time, a cup is under the hand when the ball leaves it, and gone when the ball arrives.
        const moved = gap * (n + (steps ? ease(k, 0, 0.35) : k)), belt = -2.3, fall = clamp((k - 0.4) / 0.33), hand: P = [0.9, 2.4], ballY = mix(1.9, belt + (steps ? 0.7 : 0.36), fall ** 2);
        p.floor(-4);
        robot(p, 3.2, -4, { size: 7, mood: steps ? 'happy' : 'worried', look: -0.8, left: hand });
        p.bleed(() => {
          p.box(0, belt - 0.35, 14, 0.5, { fill: 'graphite', round: 0.25 });
          for (let i = -2; i < 7; i++) {
            const x = 0.9 + (i - 3) * gap + (moved % gap) + (steps ? 0 : -0.4 * gap), mine = i === 3;
            cup(p, x, belt - 0.1, steps && (mine ? k > 0.73 : x > 0.95 && i - 3 <= n));
          }
        });
        const slide = steps || k < 0.73 ? 0 : (k - 0.73) * gap;
        if (k > 0.05 && !(steps && k > 0.73)) p.bleed(() => p.disc(0.9 + slide, ballY, 0.36, { fill: 'rose' }));
        if (!steps && k > 0.75) cross(p, -0.9, 0.6, (k - 0.75) * beat, 0.55);
        if (steps && k > 0.75) tick(p, -0.9, 0.6, (k - 0.75) * beat, 0.55);
        p.label(steps ? 'stop and go' : 'never stops', -3.6, 3.6, steps ? 'goal' : 'danger');
      },
    },
    {
      say: 'This wheel can do it. The {velocity:pin} of the motor slips into a slot, pushes the wheel one step on, and leaves again.',
      alt: 'A round disc with a pin turns next to a wheel with six slots. The pin enters a slot, turns the wheel by a sixth of a turn, and comes out.',
      seconds: 9,
      still: 4.5,
      draw(p, t) {
        // Slow while the pin is in the slot: that is the moment to see.
        const motor = track(t, [[0, -180], [2, -66], [7, 66], [9, 180]]) * DEG;
        p.mat();
        const { wheel, pin } = machine(p, motor), busy = inSlot(motor);
        if (busy) p.twist(...wheel, 1.5, 60 * DEG, -100 * DEG, 'signal', { width: 0.26 });
        p.spot(...pin, 0.6, (t * 0.8) % 1, 'velocity');
        p.label(busy ? 'one step: 60°' : 'wheel waits', wheel[0], wheel[1] - 0.5, busy ? 'signal' : 'goal', 'down');
        p.label('motor', -3.25, -2.4, 'velocity', 'down');
      },
    },
    {
      say: 'Between two steps, the round disc sits in a hollow of the wheel, so nothing can push the wheel out of place.',
      alt: 'The round part of the motor disc glides along a hollow in the wheel. An arrow pushes against the wheel, but it does not turn.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const motor = (95 + (t / 6) * 170) * DEG, push = during(t, 0.8, 5.4, 0.5), shake = 0.006 * Math.sin(t * 34) * push;
        p.mat();
        const { wheel, driver } = machine(p, motor, {}, shake), from = 25 * DEG;
        p.arc(...driver, LOCK * 10.8 + 0.06, -Math.min(48 * DEG, from + 23 * DEG), 48 * DEG, 'goal', { width: 0.2, alpha: 0.5 + 0.5 * Math.sin(t * 5) ** 2 });
        p.arrow(wheel[0] + 1.6, 4.6, 0.001, -1.6 * push, 'force', { width: 0.34 });
        p.label('push!', wheel[0] + 1.8, 4.1, 'force', 'right');
        p.label('locked', wheel[0], wheel[1] - 0.5, 'goal', 'down');
      },
    },
    {
      say: 'Turn the motor yourself. For one third of its turn the wheel moves. For the other two thirds it {t_wait:waits}.',
      alt: 'The machine above a graph. While the motor turns from 0 to 360 degrees, the wheel stays at 0, climbs to 60 between 120 and 240 degrees, and stays there.',
      drag: { m: { label: 'Motor angle', min: 0, max: 360, value: 60, step: 1, unit: '°', at: ({ m }) => {
        const [x, y] = polar(CRANK * 7.4, (m - 180) * DEG);
        return [0.1 - 0.315 * 7.4 + x, 1.85 + y];
      } } },
      draw(p, _, { m }) {
        const wheel = (a: number) => -follows((a - 180) * DEG) / DEG + 30, busy = m > 120 && m < 240;
        p.mat();
        machine(p, (m - 180) * DEG, { x: 0.1, y: 1.85, size: 7.4 });
        const graph = axes(p, { x: 0, y: -3.15, w: 11, h: 3.2, from: [0, -4], to: [360, 66], names: ['motor °', 'wheel °'], marksX: [0, 120, 240], marksY: [0, 60] });
        p.area([graph.at(0, -4), graph.at(120, -4), graph.at(120, 66), graph.at(0, 66)], 'goal', 0.16);
        p.area([graph.at(240, -4), graph.at(360, -4), graph.at(360, 66), graph.at(240, 66)], 'goal', 0.16);
        graph.curve(wheel, 'signal');
        graph.dot(m, wheel(m), 'velocity', 0.2);
        p.label(busy ? 'turning' : 'waiting', ...graph.at(m, wheel(m)), busy ? 'signal' : 'goal', m > 200 ? 'left' : 'right');
      },
    },
    {
      say: 'With six slots, these shares are always the same. In the game, drop right after the stop, because a faster motor leaves less {t_wait:wait}.',
      alt: 'A dial around the motor: two thirds green for waiting, one third dark for turning. Below, a time line. When the motor turns twice as fast, the green waits are half as long.',
      seconds: 10,
      still: 9.9,
      formula: 't_wait = 2 / 3 * t_turn',
      twice: 'Motor twice as fast: half the {t_wait:wait}.',
      numbers: (_, t) => {
        const t_turn = t < 5 ? TURN : TURN / 2;
        return { t_turn, t_wait: (2 / 3) * t_turn };
      },
      draw(p, t, { t_turn }) {
        // The clock starts with the pin just out of its slot, so each turn is a wait and then a step.
        const turns = t < 5 ? t / TURN : 2 + (t - 5) / (TURN / 2), motor = (60 + 360 * turns) * DEG, x0 = -5.2, wide = 1.04, y = -3.4;
        p.mat();
        const { driver } = machine(p, motor, { x: 0.1, y: 1.3, size: 7.4 }), r = CRANK * 7.4 + 0.35;
        p.arc(...driver, r, 60 * DEG, 300 * DEG, 'goal', { width: 0.24 });
        p.arc(...driver, r, -57 * DEG, 57 * DEG, 'signal', { width: 0.24, alpha: 0.75 });
        p.box(0, y, 11, 1.7, { fill: 'white', round: 0.25 });
        let start = 0;
        while (start < t - 0.01) {
          const T = start < 5 ? TURN : TURN / 2, wait = Math.min(t, start + (2 / 3) * T), end = Math.min(t, start + T);
          p.box(x0 + ((start + wait) / 2) * wide, y, Math.max(0.05, (wait - start) * wide - 0.05), 0.9, { fill: 'goal', round: 0.08, thick: 0.04 });
          if (end > wait) p.box(x0 + ((wait + end) / 2) * wide, y, Math.max(0.05, (end - wait) * wide - 0.05), 0.5, { fill: 'signal', round: 0.06, thick: 0.04 });
          start += T;
        }
        p.label(t < 5 ? 'slow motor' : 'twice as fast', x0 + (t < 5 ? 2.5 : 7.5) * wide, y + 0.75, 'velocity', 'up');
        p.label(`waits ${num((2 / 3) * t_turn, 2)} s`, driver[0] - 0.6, driver[1] - r - 0.05, 'goal', 'down');
      },
    },
  ],

  live: {
    formula: 't_wait = 2 / 3 * t_turn',
    say: ({ turning }) => (turning ? '{signal:Pin in a slot}: the wheel turns.' : '{goal:Pin outside}: the wheel waits, locked.'),
  },
  won: ({ after, t_wait }) => `You let go ${after < 0.1 ? 'right' : `about ${num(after, 1)} s`} after each stop. At the end the wheel waited only {t_wait:${num(t_wait, 1)} s}, and a ball needs 0.2 s to fall.`,
});
