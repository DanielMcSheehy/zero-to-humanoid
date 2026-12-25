import { axes, clamp, defineLesson, during, ease, face, mix, num, onAxes, robot, track, wheel } from '@lesson';
import type { Axes, P, Pen } from '@lesson';

const WAY = 1.3; // metres from table to table, as in the game
const TIPS = 9.81 * (0.036 / 0.15); // m/s²: the tower of the game tips when it is pushed harder, half its width by half its height

/** Metres driven after `t` seconds: speed up for `ramp` seconds, drive at `top`, slow down for `ramp` seconds. */
function driven(t: number, top: number, ramp: number): number {
  const trip = WAY / top + ramp, s = clamp(t, 0, trip);
  if (s < ramp) return (top * s * s) / (2 * ramp);
  if (s > trip - ramp) return WAY - (top * (trip - s) ** 2) / (2 * ramp);
  return top * (s - ramp / 2);
}
const speedAt = (t: number, top: number, ramp: number) => top * Math.max(0, Math.min(1, t / ramp, (WAY / top + ramp - t) / ramp));

/** The graph with the yellow corner. */
const SPEED: Axes = { x: 0, y: 1.9, w: 11.4, h: 5.8, from: [0, 0], to: [2.4, 1.9], names: ['time, s', 'speed, m/s'], marksX: [1, 2], marksY: [0, 1] };

const DECK = 1.3, TALL = 1.9, WIDE = 0.46;
/** The waiter cart with its tray; x is its middle, y the ground. */
function cart(p: Pen, x: number, y: number, mood: 'happy' | 'calm' | 'worried' = 'calm'): void {
  for (const side of [-0.5, 0.5]) wheel(p, x + side, y + 0.26, 0.26, -x / 0.26);
  p.box(x, y + 0.66, 1.6, 0.76, { fill: 'shell', round: 0.16 });
  face(p, x + 0.1, y + 0.7, 0.8, mood, 0.5);
  p.box(x, y + DECK - 0.17, 0.3, 0.25, { fill: 'graphite', round: 0.04 });
  p.box(x, y + DECK - 0.07, 1.7, 0.14, { fill: 'steel', round: 0.06 });
}
/** The tall wooden tower, standing on x, y or fallen over to the left. `down` 1 is flat on the ground. */
function tower(p: Pen, x: number, y: number, down = 0): void {
  p.at(x - WIDE / 2, y, { turn: (Math.PI / 2) * down }, () => {
    p.box(WIDE / 2, TALL / 2, WIDE, TALL, { fill: 'wood', round: 0.05 });
    for (const h of [0.35, 0.68]) p.box(WIDE / 2, TALL * h, WIDE, 0.3, { fill: 'mint', round: 0, thick: 0 });
  });
}
/** Cart and tower on their way. A tower that is pushed too hard stays behind and falls. */
function ride(p: Pen, t: number, from: number, scale: number, y: number, top: number, ramp: number): void {
  const x = from + scale * driven(t, top, ramp), falls = top / ramp > TIPS, k = clamp(t / 0.55) ** 2;
  cart(p, x, y, falls && t > 0.1 ? 'worried' : 'happy');
  if (falls && t > 0) tower(p, from - 0.25 * k, y + DECK * (1 - k), k);
  else tower(p, x, y + DECK);
}

export default defineLesson({
  symbols: {
    v: { name: 'top speed', color: 'velocity', unit: 'm/s', digits: 2 },
    a: { name: 'acceleration', color: 'acceleration', unit: 'm/s²', digits: 1 },
    t_ramp: { name: 'ramp time', color: 'signal', unit: 's', digits: 2 },
    t_trip: { name: 'trip time', color: 'signal', unit: 's', digits: 1 },
    d: { name: 'distance', color: 'velocity', unit: 'm', digits: 1 },
  },
  steps: [
    {
      say: 'A robot waiter must not spill. Both carts need the same time, and the upper one never drives as {v:fast} as the lower. Yet it drops its tower.',
      alt: 'Two carts carry a wooden tower. The upper one starts with a jerk and its tower falls over. The lower one starts softly, drives faster in the middle, and arrives at the same moment with its tower.',
      seconds: 7,
      still: 2.8,
      draw(p, t) {
        // Both need 1.8 s, shown at half speed.
        const s = (t - 1) / 2, sharp = { ramp: 0.06, top: WAY / 1.74 }, soft = { ramp: 0.8, top: WAY };
        p.floor(-4.3);
        p.box(0, 0.32, 12, 0.24, { fill: 'steel', round: 0.08 });
        for (const [y, { top, ramp }] of [[0.44, sharp], [-4.3, soft]] as const) {
          ride(p, s, -3.8, 6, y, top, ramp);
          const x = -3.8 + 6 * driven(s, top, ramp), v = speedAt(s, top, ramp);
          p.arrow(x + 1, y + 0.75, 1.6 * v, 0, 'velocity', { width: 0.3 });
          if (s > 0 && s < 1.8) p.label(`${num(v, 1)} m/s`, x + 1 + 0.8 * v, y + 1.05, 'velocity', 'up');
        }
        if (s >= 1.8) for (const y of [2.6, -2]) p.label('after 1.8 s', 2.6, y, 'signal', 'left');
      },
    },
    {
      say: 'Speed itself does no harm. {a:Acceleration} does: that is how steeply the speed changes. Pull the yellow corner.',
      alt: 'A graph of speed over time with a yellow corner. Below, a cart with a tower drives that curve. With a steep ramp the tower falls, with a flat ramp it stays.',
      seconds: 5,
      still: 1.75,
      drag: { t_ramp: { label: 'Ramp time', min: 0.1, max: 0.9, value: 0.15, step: 0.05, at: ({ t_ramp }) => onAxes(SPEED)(t_ramp, 1.4) } },
      numbers: ({ t_ramp }) => ({ v: 1.4, a: 1.4 / t_ramp }),
      formula: 'a = v / t_ramp',
      twice: 'Twice the {t_ramp:ramp time}: half the {a:acceleration}, half the push on the load.',
      draw(p, t, { t_ramp: ramp, v, a }) {
        const trip = WAY / v + ramp, s = (t - 0.6) / 1.4;
        p.floor(-4.4);
        const graph = axes(p, SPEED);
        graph.line([[ramp, v], [trip - ramp, v]], 'velocity', { width: 0.17 });
        graph.line([[0, 0], [ramp, v]], 'acceleration', { width: 0.2 });
        graph.line([[trip - ramp, v], [trip, 0]], 'acceleration', { width: 0.2 });
        if (s > 0 && s < trip) graph.dot(s, speedAt(s, v, ramp), 'velocity', 0.22);
        p.label(`${num(trip, 1)} s`, ...graph.at(trip, 0), 'signal', 'up');
        ride(p, s, -3.4, 5, -4.4, v, ramp);
        const x = -3.4 + 5 * driven(s, v, ramp), way = s < 0 || s > trip ? 0 : s < ramp ? 1 : s > trip - ramp ? -1 : 0;
        p.arrow(way < 0 ? x - 1 : x + 1, -3.7, way * clamp(a * 0.28, 0, 2.6), 0, 'acceleration', { width: 0.34 });
        p.label(a > TIPS ? 'the tower falls' : 'the tower stays', 3.6, -1.6, a > TIPS ? 'danger' : 'goal', 'down');
      },
    },
    {
      say: 'The {d:area} under the line is the distance. For the same distance, flat ramps need a higher {v:top speed} or more {t_trip:time}.',
      alt: 'The blue area under a speed curve. The triangle under the last ramp is cut off, turned round, and fills the corner above the first ramp: a rectangle as big as the distance. A second curve with longer ramps is higher.',
      seconds: 10,
      still: 4,
      numbers(_, t) {
        const t_ramp = mix(0.3, 0.8, ease(t, 5.4, 7)), t_trip = 1.8;
        return { t_ramp, t_trip, v: WAY / (t_trip - t_ramp), d: WAY };
      },
      formula: 'd = v * (t_trip - t_ramp)',
      draw(p, t, { v, t_trip: trip, t_ramp: ramp }) {
        p.floor(-4.4);
        const graph = axes(p, { x: 0, y: 0.9, w: 11.4, h: 7.6, from: [0, 0], to: [2.1, 1.6], names: ['time, s', 'speed, m/s'], marksX: [0.5, 1, 1.5], marksY: [0, 0.5, 1] });
        const at = (a: number, b: number): P => graph.at(a, b);
        p.area([at(0, 0), at(ramp, v), at(trip - ramp, v), at(trip - ramp, 0)], 'velocity', 0.32);
        // The last triangle turns half round about its own middle and glides into the empty corner.
        const k = ease(t, 1.4, 3.2) - ease(t, 4.6, 5.4) + ease(t, 7.6, 9), [cx, cy] = at(mix(trip - ramp / 2, ramp / 2, k), v / 2);
        const [w, h] = [at(ramp, 0)[0] - at(0, 0)[0], at(0, v)[1] - at(0, 0)[1]];
        p.at(cx, cy + 0.4 * Math.sin(Math.PI * k), { turn: Math.PI * k }, () => p.area([[-w / 2, -h / 2], [-w / 2, h / 2], [w / 2, -h / 2]], 'velocity', 0.6));
        graph.line([[0, 0], [ramp, v]], 'acceleration', { width: 0.17 });
        graph.line([[ramp, v], [trip - ramp, v]], 'velocity', { width: 0.17 });
        graph.line([[trip - ramp, v], [trip, 0]], 'acceleration', { width: 0.17, alpha: 1 - 0.75 * k });
        p.label('area = 1.3 m', ...at((trip - ramp) / 2, v / 2), 'velocity', 'down');
        const [x0, x1, y0] = [at(0, 0)[0], at(trip - ramp, 0)[0], -3.55];
        p.fade(k, () => p.measure([x0, y0], [x1, y0], `${num(trip - ramp, 1)} s`, 'signal', { side: 'down' }));
      },
    },
    {
      say: 'Lifts and robot arms start and stop on {a:ramps} too. In the game, every load can take a different {a:push}. Keep an eye on the clock.',
      alt: 'A lift with a robot in it rises between two floors. Next to it, its speed is drawn: a soft ramp up, a steady ride, and a soft ramp down.',
      seconds: 8,
      still: 5.6,
      draw(p, t) {
        const s = clamp((t - 0.8) / 5.6), ramp = 0.3, v = Math.max(0, Math.min(1, s / ramp, (1 - s) / ramp));
        const way = s < ramp ? s * s / (2 * ramp) : s > 1 - ramp ? 1 - ramp - (1 - s) ** 2 / (2 * ramp) : s - ramp / 2, y = -4.2 + (4.6 * way) / (1 - ramp);
        p.floor(-4.4);
        p.box(-3.1, 0.2, 4.4, 9.2, { fill: 'graphite', round: 0.15 });
        p.box(-3.1, 0.2, 3.9, 8.8, { fill: '#e9edf5', round: 0.1, thick: 0 });
        p.line([[-3.1, 4.6], [-3.1, y + 4.1]], 'graphite', { width: 0.12 });
        p.box(-3.1, y + 2.05, 3.5, 4.1, { fill: 'steel', round: 0.2 });
        p.box(-3.1, y + 2.1, 3.1, 3.7, { fill: 'white', round: 0.12, thick: 0 });
        robot(p, -3.1, y + 0.3, { size: 3.2, mood: 'happy' });
        const graph = axes(p, { x: 2.6, y: 0.6, w: 6.2, h: 5.2, from: [0, 0], to: [1.08, 1.3], names: ['time', 'speed'] });
        const f = (x: number) => Math.max(0, Math.min(1, x / ramp, (1 - x) / ramp));
        graph.under(f, 'velocity', 0.2, 0, s);
        graph.line([[0, 0], [Math.min(s, ramp), f(Math.min(s, ramp))]], 'acceleration', { width: 0.2 });
        if (s > ramp) graph.line([[ramp, 1], [Math.min(s, 1 - ramp), 1]], 'velocity', { width: 0.2 });
        if (s > 1 - ramp) graph.line([[1 - ramp, 1], [s, f(s)]], 'acceleration', { width: 0.2 });
        graph.dot(s, v, 'velocity', 0.22);
        p.fade(during(t, 1.1, 2.3), () => p.label('soft start', 2.6, -2.6, 'acceleration', 'down'));
        p.fade(during(t, 5, 6.6), () => p.label('soft stop', 2.6, -2.6, 'acceleration', 'down'));
        const pull = track(s, [[0, 0], [0.02, 1], [ramp - 0.02, 1], [ramp, 0], [1 - ramp, 0], [1.02 - ramp, -1], [0.98, -1], [1, 0]]);
        p.arrow(-0.45, y + 2 - pull * 0.7, 0, 1.4 * pull, 'acceleration', { width: 0.3 });
      },
    },
  ],
  live: {
    formula: 'a = v / t_ramp',
    say: ({ load }) => ['A low jar: it stands rather firmly.', 'A tall, thin tower: a small {a:push} tips it.', 'Loose peas: the smallest {a:push} rolls them.', 'All served.'][load],
  },
  won: ({ jar, tower: tall, peas }) => `Your {a:pushes}: ${num(jar, 1)} m/s² for the jar, ${num(tall, 1)} for the tower, ${num(peas, 1)} for the peas. The looser the load, the flatter the ramp, and the longer the trip.`,
});
