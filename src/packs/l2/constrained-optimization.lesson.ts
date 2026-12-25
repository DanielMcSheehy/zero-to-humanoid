import { arm, axes, clamp, crate, cross, DEG, defineLesson, during, ease, face, mix, num, track } from '@lesson';
import type { P, Pen } from '@lesson';

// The launcher of the game at full speed, in metres and seconds.
const G = 9.81, SPEED = 3.7, MUZZLE = 0.16, BALL = 0.024, BAR = 0.014, LOW = 0.37, HIGH = 0.62;
interface Throw { vx: number; vz: number; seconds: number; far: number; top: number }

function fly(deg: number): Throw {
  const vx = SPEED * Math.cos(deg * DEG), vz = SPEED * Math.sin(deg * DEG), seconds = (vz + Math.sqrt(vz * vz + 2 * G * (MUZZLE - BALL))) / G;
  return { vx, vz, seconds, far: vx * seconds, top: MUZZLE + (vz * vz) / (2 * G) + BALL };
}
/** Free best angle: a little below 45°, because the ball starts above the floor. */
const FREE = Math.atan(SPEED / Math.sqrt(SPEED ** 2 + 2 * G * (MUZZLE - BALL))) / DEG;
/** Steepest angle that stays below bars at this height. */
const steepest = (bar: number) => Math.asin(Math.min(1, Math.sqrt(2 * G * (bar - BAR - BALL - MUZZLE)) / SPEED)) / DEG;
/** When the ball touches the bars, or undefined. */
const touch = ({ vz, top }: Throw, bar: number) => (top <= bar - BAR ? undefined : (vz - Math.sqrt(vz * vz - 2 * G * (bar - BAR - BALL - MUZZLE))) / G);

/** The table with the launcher: x and floor are the foot of the muzzle, `size` is one metre. */
interface Place { x: number; floor: number; size: number }
const at = ({ x, floor, size }: Place, { vx, vz }: Throw, s: number): [number, number] => [x + vx * s * size, floor + (MUZZLE + vz * s - (G * s * s) / 2) * size];
const path = (place: Place, f: Throw, until: number): P[] => Array.from({ length: 31 }, (_, i): P => at(place, f, (until * i) / 30));

function launcher(p: Pen, { x, floor, size }: Place, deg: number, mood: 'happy' | 'calm' | 'dizzy' = 'calm'): void {
  p.at(x, floor, { scale: size }, () => {
    p.box(-0.03, 0.045, 0.17, 0.09, { fill: 'shell', round: 0.02, thick: 0.01 });
    face(p, -0.03, 0.045, 0.1, mood);
    p.at(0, MUZZLE, { turn: deg * DEG }, () => {
      p.box(-0.05, 0, 0.12, 0.075, { fill: 'sky', round: 0.012, thick: 0.01 });
      p.box(0.01, 0, 0.03, 0.06, { fill: 'graphite', round: 0.005, thick: 0.005 });
    });
  });
}

/** Red bars, seen from their ends. Their lower edge is the limit. */
function ceiling(p: Pen, { x, floor, size }: Place, bar: number, post = true): void {
  const y = floor + bar * size, r = 0.17, middle = y - BAR * size + r;
  if (post) for (const px of [0.16, 1.18]) p.bar([x + px * size, floor], [x + px * size, middle], 0.12, { fill: 'graphite' });
  p.line([[x + 0.1 * size, middle], [x + 1.24 * size, middle]], 'graphite', { width: 0.1 });
  for (let i = 0; i < 6; i++) p.disc(x + (0.13 + i * 0.216) * size, middle, r, { fill: 'danger', thick: 0.04 });
}

const BIG: Place = { x: -5, floor: -3.4, size: 6.8 }, SMALL: Place = { x: -5, floor: -4.2, size: 6.4 };
const ANGLES = [15, 24, 33, FREE, 52, 61, 70];

/** The hill of all throws: distance for every angle, and what the bars forbid. */
function hill(p: Pen, bar: number) {
  const graph = axes(p, { x: 0, y: 2.55, w: 11.6, h: 4.6, from: [0, 0], to: [85, 1.75], names: ['angle °', 'distance, m'], marksX: [20, 40, 60], marksY: [0.5, 1, 1.5] });
  const limit = steepest(bar);
  if (limit < 85) p.area([graph.at(limit, 0), graph.at(85, 0), graph.at(85, 1.75), graph.at(limit, 1.75)], 'danger', 0.28);
  graph.curve((deg) => fly(deg).far, 'signal', { width: 0.13 });
  return { graph, limit };
}

export default defineLesson({
  symbols: {
    d: { name: 'distance', color: 'goal', unit: 'm', digits: 2 },
    h: { name: 'best height', color: 'goal', unit: 'm', digits: 2 },
    f: { name: 'free best', color: 'signal', unit: 'm', digits: 2 },
    c: { name: 'ceiling', color: 'danger', unit: 'm', digits: 2 },
    a: { name: 'angle', color: 'player', unit: '°' },
  },
  steps: [
    {
      say: 'The best way to do a job must still respect a robot\'s limits. First without a limit: the throw at a middle angle goes {d:furthest}.',
      alt: 'A small launcher throws balls at seven angles, from flat to steep. Their paths stay visible. The throw at 42 degrees lands furthest away and turns green.',
      seconds: 9,
      still: 8.4,
      draw(p, t) {
        const each = 1, now = Math.min(6, Math.floor(t / each)), done = t > 7.1;
        p.floor(BIG.floor);
        for (let i = 0; i <= now; i++) {
          const f = fly(ANGLES[i]), s = i < now || t > 7 ? f.seconds : f.seconds * clamp((t - i * each) / 0.85), best = done && i === 3;
          p.line(path(BIG, f, s), best ? 'goal' : 'velocity', { width: best ? 0.2 : 0.1, alpha: best || i === now ? 1 : 0.45 });
          p.disc(...at(BIG, f, s), 0.17, { fill: 'brass' });
        }
        launcher(p, BIG, done ? FREE : ANGLES[now], done ? 'happy' : 'calm');
        if (done) p.label(`${num(FREE)}°: ${num(fly(FREE).far, 2)} m`, BIG.x + fly(FREE).far * BIG.size, BIG.floor - 0.1, 'goal', 'down');
      },
    },
    {
      say: 'Now bars come down, and the best throw is {c:forbidden}. The best one that is left passes just below the bars.',
      alt: 'Red bars come down over the launcher. The throws that touch them turn red and fade. The highest throw below the bars turns green: it is the furthest one left.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const bar = mix(1.05, LOW, ease(t, 0.6, 3.2)), edge = steepest(LOW), left = t > 4.4;
        p.floor(BIG.floor);
        for (const deg of [...ANGLES, edge - 0.4]) {
          const f = fly(deg), hit = touch(f, bar), mine = deg === edge - 0.4;
          if (mine && !left) continue;
          if (hit === undefined) p.line(path(BIG, f, f.seconds), mine ? 'goal' : deg === FREE ? 'goal' : 'velocity', { width: mine || deg === FREE ? 0.2 : 0.1, alpha: mine || !left ? 1 : 0.4 });
          else {
            p.line(path(BIG, f, hit), 'danger', { width: 0.1, alpha: left ? 0.25 : 0.8 });
            if (!left) p.disc(...at(BIG, f, hit), 0.15, { fill: 'brass' });
          }
        }
        ceiling(p, BIG, bar);
        launcher(p, BIG, left ? edge : FREE, left ? 'happy' : t > 2.6 ? 'dizzy' : 'calm');
        if (left) p.label('best of the allowed', BIG.x + 0.95 * BIG.size, BIG.floor - 0.1, 'goal', 'down');
        else if (bar < fly(FREE).top) p.label('not allowed', BIG.x + 0.7 * BIG.size, BIG.floor + 0.62 * BIG.size, 'danger');
      },
    },
    {
      say: 'Every angle is a place on this hill, and higher means further. The red part is forbidden. How high can you get?',
      alt: 'A graph shows the distance for every angle as a hill. Its top lies inside a red area. A yellow knob moves along the hill, and below it the ball flies at that angle, or bumps into the bars.',
      seconds: 3,
      still: 2.2,
      drag: { a: { label: 'Angle', min: 5, max: 75, value: 8, step: 1, at: ({ a }) => [-4.75 + (a / 85) * 10.2, 0.98 + (fly(a).far / 1.75) * 3.15] } },
      draw(p, t, { a }) {
        const f = fly(a), hit = touch(f, LOW), { limit } = hill(p, LOW), s = Math.min(f.seconds, (t / 2.2) * fly(FREE).seconds);
        p.floor(SMALL.floor);
        ceiling(p, SMALL, LOW);
        p.line(path(SMALL, f, Math.min(s, hit ?? 9)), hit === undefined ? 'velocity' : 'danger', { width: 0.12 });
        p.disc(...at(SMALL, f, Math.min(s, hit ?? 9)), 0.17, { fill: 'brass' });
        launcher(p, SMALL, a, hit !== undefined ? 'dizzy' : limit - a < 4 ? 'happy' : 'calm');
        if (hit !== undefined) cross(p, ...at(SMALL, f, hit), s - hit + 0.18, 0.4);
        if (hit !== undefined) p.label('forbidden', at(SMALL, f, hit)[0] + 0.4, SMALL.floor + 1.2, 'danger', 'right');
        else p.label(`${num(f.far, 2)} m`, SMALL.x + f.far * SMALL.size, SMALL.floor, limit - a < 4 ? 'goal' : 'signal', 'down');
      },
    },
    {
      say: 'With low bars, the best throw goes right up to the {c:limit}. High bars are not in the way, and the {f:free best} wins. Take the smaller one.',
      alt: 'The bars move up and the red area on the graph moves right. The green best point climbs the hill beside the red edge, then stays on the top while the bars rise further.',
      seconds: 9,
      still: 1,
      formula: 'h = min(f, c)',
      twice: 'Twice the {c:ceiling} helps only up to the {f:free best}. Above that, more room changes nothing.',
      numbers(_, t) {
        const bar = track(t, [[0, LOW], [1.4, LOW], [4.6, HIGH + 0.02], [6.4, HIGH + 0.02], [8.6, LOW]]);
        return { bar, c: bar - BAR, f: fly(FREE).top, h: fly(Math.min(FREE, steepest(bar))).top };
      },
      draw(p, t, { bar, c, h, f: most }) {
        const { graph, limit } = hill(p, bar), best = Math.min(FREE, limit), f = fly(best), free = limit > FREE + 0.5;
        graph.dot(best, f.far, 'goal', 0.28);
        p.label(free ? 'top of the hill' : 'at the limit', ...graph.at(best, f.far), 'goal', free ? 'up' : 'left');
        p.floor(SMALL.floor);
        ceiling(p, SMALL, bar);
        const wish = fly(FREE);
        p.line(path(SMALL, wish, wish.seconds), 'signal', { width: 0.07, dash: true });
        p.line(path(SMALL, f, f.seconds), 'goal', { width: 0.16 });
        p.disc(...at(SMALL, f, f.seconds * ((t / 1.5) % 1)), 0.17, { fill: 'brass' });
        launcher(p, SMALL, best, 'happy');
        const x = SMALL.x + (f.vx * f.vz * SMALL.size) / G;
        p.measure([x, SMALL.floor], [x, SMALL.floor + h * SMALL.size], `${num(h, 2)} m`, 'goal', { side: 'left' });
        p.label(`${num(c, 2)} m`, SMALL.x + 1.25 * SMALL.size, SMALL.floor + bar * SMALL.size, 'danger', 'right');
        p.label(`free best ${num(most, 2)} m`, SMALL.x + (wish.vx * wish.vz * SMALL.size) / G, SMALL.floor + most * SMALL.size, 'signal', 'up');
      },
    },
    {
      say: 'An arm with a crate has the same task: reach far, but stay below the {c:motor limit}. In the game the limit moves, and you move with it.',
      alt: 'A robot arm holds a crate and reaches out. A bar shows the load of its motor. The bar grows up to a red line. Beyond the line the arm sinks, so it pulls back until it is just below.',
      seconds: 8,
      still: 6.8,
      draw(p, t) {
        // The load grows with the reach: 10 kg·m/s² at 1 unit per 0.1 m, with a limit at 6 units.
        const reach = track(t, [[0.4, 3], [3, 5.9], [3.8, 7.2], [4.8, 7.2], [6, 5.85], [7.4, 5.85], [8, 3]]), over = reach > 6, sink = 1.1 * during(t, 3.5, 5.5, 0.7);
        const shoulder: P = [-3.4, 0.6], hand: P = [-3.4 + reach, 1.2 - sink], dx = reach / 2, up = Math.sqrt(Math.max(0, 3.9 ** 2 - dx ** 2));
        p.floor(-3.6);
        p.box(shoulder[0], -1.7, 1.8, 3.8, { fill: 'shell', round: 0.35 });
        face(p, shoulder[0], -0.9, 1.3, over ? 'dizzy' : reach > 5.5 ? 'happy' : 'calm');
        p.line([hand, [hand[0], hand[1] - 0.6]], 'graphite', { width: 0.14 });
        crate(p, hand[0], hand[1] - 1.2, 1.3, '2 kg');
        arm(p, [shoulder, [shoulder[0] + dx, (shoulder[1] + hand[1]) / 2 + up], hand], { width: 0.54 });
        const x = 5.1, base = -3.1, high = (reach / 6) * 3.6;
        p.box(x, base + 2.5, 1, 5, { fill: 'white', round: 0.15 });
        p.box(x, base + high / 2, 0.7, high, { fill: over ? 'danger' : 'torque', round: 0.08, thick: 0.03 });
        p.line([[x - 0.75, base + 3.6], [x + 0.75, base + 3.6]], 'danger', { width: 0.14 });
        p.label('motor', x, base + 5, 'torque');
        if (!over && reach > 5.7) p.label('as far as it may', hand[0], hand[1] - 1.9, 'goal', 'down');
      },
    },
  ],
  live: { say: ({ h, c }) => `This throw rises to {velocity:${num(h, 2)} m}. The bars: {c:${num(c, 2)} m}.` },
  won: ({ first, last, under }) => `The high bars were not in the way, so {a:${num(first)}°} could win. The low ones were: at {a:${num(last)}°} the ball passed ${num(100 * under, 1)} cm below the {c:limit}.`,
});
