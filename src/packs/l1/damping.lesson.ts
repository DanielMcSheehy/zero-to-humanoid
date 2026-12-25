import { axes, clamp, DEG, defineLesson, during, ease, face, mix, noise, num, spring, TAU, track, wheel } from '@lesson';
import type { P, Pen } from '@lesson';

const SPRING = 7.3; // N·m/rad, the spring of the game
const LOAD = 0.266; // kg·m², its arm with a camera of 2 kg, which is not in the game

/** How far a spring with a damper is from its target, `s` seconds after it was let go at 1. `c` is the damping. */
function ring(s: number, c: number, load: number): number {
  if (s <= 0) return 1;
  const a = c / (2 * load), d = SPRING / load - a * a, w = Math.sqrt(Math.max(Math.abs(d), 1e-6));
  // With much damping, cosh and sinh written out: they would grow too big one by one.
  return d > 0 ? Math.exp(-a * s) * (Math.cos(w * s) + (a / w) * Math.sin(w * s)) : (Math.exp((w - a) * s) * (1 + a / w) + Math.exp(-(w + a) * s) * (1 - a / w)) / 2;
}
/** When it stays within 3 of 100 degrees. */
function calm(c: number): number {
  for (let s = 3; s > 0; s -= 0.02) if (Math.abs(ring(s, c, LOAD)) > 0.03) return s + 0.02;
  return 0;
}

const BUMP = -3.2;
const road = (x: number) => 0.55 * Math.exp(-(((x - BUMP) / 0.4) ** 2));
/** How high the body is above its place on level ground, for every hundredth of a second. `calms` 0 is no damping, 1 is just no swing. */
function ride(calms: number): number[] {
  const all: number[] = [], w = 5.2, ground = (t: number) => (road(START + PACE * t - 0.72) + road(START + PACE * t + 0.72)) / 2;
  let z = 0, v = 0;
  for (let t = 0; t <= 8; t += 0.01) {
    all.push(z);
    v += (w * w * (ground(t) - z) + 2 * calms * w * ((ground(t + 0.01) - ground(t)) / 0.01 - v)) * 0.01;
    z += v * 0.01;
  }
  return all;
}
const START = -4.7, PACE = 1.2;
const LANES = [{ y: 0.75, damped: false, ride: ride(0.02) }, { y: -4.2, damped: true, ride: ride(0.4) }];
/** A rover from the side, its body on springs. */
function bouncer(p: Pen, x: number, y: number, bounce: number, damped: boolean, mood: 'calm' | 'dizzy' | 'happy'): void {
  const body = y + 1.55 + bounce;
  for (const side of [-1, 1]) {
    const wx = x + side * 0.72, wy = y + road(wx) + 0.42;
    spring(p, [wx - (damped ? 0.17 : 0), wy], [wx - (damped ? 0.17 : 0), body], { turns: 4, width: 0.34 });
    if (damped) {
      p.bar([wx + 0.2, wy], [wx + 0.2, body], 0.12, { fill: 'steel', thick: 0.02 });
      p.bar([wx + 0.2, wy + 0.1], [wx + 0.2, wy + 0.5], 0.26, { fill: 'force', thick: 0.03 });
    }
    wheel(p, wx, wy, 0.42, -x / 0.42);
  }
  p.box(x, body, 2.1, 0.55, { fill: 'shell', round: 0.18 });
  p.box(x + 0.05, body + 0.6, 1.2, 0.85, { fill: 'shell', round: 0.2 });
  face(p, x + 0.1, body + 0.6, 0.95, mood, 0.5);
}

/** The arm of the game: a camera on a stick. */
function camera(p: Pen, pivot: P, angle: number, length: number, size = 1): P {
  const at: P = [pivot[0] + length * Math.sin(angle), pivot[1] + length * Math.cos(angle)];
  p.bar(pivot, at, 0.26, { fill: 'steel' });
  p.at(...at, { turn: -angle, scale: size }, () => {
    p.box(0, 0.42, 0.5, 0.5, { fill: 'steel', round: 0.08 });
    p.box(0, 0, 1.05, 0.72, { fill: 'graphite', round: 0.12 });
  });
  p.disc(...pivot, 0.34, { fill: 'graphite' });
  p.disc(...pivot, 0.14, { fill: 'steel', thick: 0 });
  return at;
}

// The damper cut open: its tube, and where the piston is.
const TUBE = { left: -5.3, right: 0.9, half: 1.55 }, ROD = 5.7, HOLES = [0.72, -0.72];
const piston = (t: number) => track(t, [[0.4, -4.5], [4, -0.7], [5, -0.7], [5.9, -4.5]]);

export default defineLesson({
  symbols: {
    T: { name: 'brake', color: 'torque', unit: 'N·m', digits: 1 },
    c: { name: 'damping', unit: 'N·m·s', digits: 1 },
    w: { name: 'turning speed', color: 'velocity', unit: 'rad/s', digits: 1, sign: 'ω' },
  },

  steps: [
    {
      say: 'On springs alone, a rover keeps bobbing long after a bump, and its camera sees a blur. With {force:dampers} it is soon calm again.',
      alt: 'Two rovers drive over the same bump. The path of the one with springs only stays wavy. The path of the one with dampers is soon flat.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const x = START + PACE * t;
        for (const { y, damped, ride: bob } of LANES) {
          const now = Math.min(bob.length - 1, Math.round(t * 100));
          if (damped) p.floor(y);
          else p.bleed(() => p.box(0, y - 0.12, 40, 0.24, { fill: 'stone', round: 0 }));
          const bump: P[] = [], path: P[] = [];
          for (let k = -12; k <= 12; k++) bump.push([BUMP + k * 0.1, y + road(BUMP + k * 0.1)]);
          p.shape(bump, { fill: 'stone', thick: 0 });
          for (let k = 0; k <= now; k += 4) path.push([START + PACE * k * 0.01, y + 1.55 + bob[k]]);
          p.line(path, damped ? 'goal' : 'danger', { width: 0.14 });
          bouncer(p, x, y, bob[now], damped, t < 1.6 ? 'calm' : damped ? 'happy' : 'dizzy');
          p.label(damped ? 'springs + dampers' : 'only springs', -3.4, y + 3.45, damped ? 'goal' : 'danger', 'up');
        }
      },
    },
    {
      say: 'This is a damper, cut open. Oil must squeeze through small holes. A {w:slow} piston moves easily, a {w:fast} one meets a strong {force:brake}.',
      alt: 'A piston with two holes moves in a tube of oil. When it moves slowly the orange arrow against it is short. When it moves fast the arrow is long. At rest there is none.',
      seconds: 7,
      still: 5.45,
      draw(p, t) {
        const x = piston(t), v = (piston(t + 0.02) - piston(t - 0.02)) / 0.04, end = x + ROD, middle = (TUBE.left + TUBE.right) / 2, long = TUBE.right - TUBE.left;
        p.mat();
        p.box(middle, 0, long + 0.6, 2 * TUBE.half + 0.7, { fill: 'graphite', round: 0.35 });
        p.box(middle, 0, long, 2 * TUBE.half, { fill: 'sky', round: 0.1, thick: 0 });
        // Drops of oil stay where they are. Near the piston they squeeze together to get through a hole.
        for (let i = 0; i < 70; i++) {
          const ox = TUBE.left + 0.25 + ((i * 0.618034) % 1) * (long - 0.5), oy = clamp(noise(i, 3) * 0.75, -1.35, 1.35), hole = HOLES[oy > 0 ? 0 : 1];
          const near = Math.exp(-(((ox - x) / 0.6) ** 2)), k = clamp(near * 1.5);
          p.disc(ox, mix(oy, hole + 0.05 * Math.sign(oy - hole), k), 0.1, { fill: '#5b87b5', thick: 0 });
        }
        p.bar([x, 0], [end, 0], 0.3, { fill: 'steel' });
        for (const [y, h] of [[1.2, 0.66], [0, 1.14], [-1.2, 0.66]]) p.box(x, y, 0.55, h, { fill: 'iron', round: 0.06, thick: 0.04 });
        p.box(TUBE.right + 0.15, 0, 0.3, 0.7, { fill: 'graphite', round: 0.05 });
        p.disc(end, 0, 0.45, { fill: 'graphite' });
        // One scale for both strokes: the fast one is about four times as fast.
        p.arrow(end, 1.25, v * 0.36, 0, 'velocity', { width: 0.34 });
        p.arrow(end, -1.25, -v * 0.36, 0, 'force', { width: 0.34 });
        if (Math.abs(v) > 0.4) {
          p.label('speed', end, 1.7, 'velocity', 'up');
          p.label('brake', end, -1.7, 'force', 'down');
        }
        p.label(t < 0.4 || t > 5.95 || (t > 4 && t < 5) ? 'still: no brake' : t <= 4 ? 'slow' : 'fast', middle, 2.5, 'signal', 'up');
      },
    },
    {
      say: 'With too little damping, the arm swings past its target again and again. With too much, it creeps there. Find the place in between.',
      alt: 'A camera arm turns to its target, and a graph shows how far off it is. With little damping the line waves, with much damping it creeps, in between it is calm soonest.',
      seconds: 4,
      still: 3.6,
      drag: { c: { label: 'Damping', min: 0.2, max: 6, value: 0.3, step: 0.1, unit: 'N·m·s', digits: 1, at: ({ c }) => [mix(-3.3, 3.3, (c - 0.2) / 5.8), -4.4] } },
      draw(p, t, { c }) {
        const s = Math.min(3, t), pivot: P = [0, 0.75], end = 50 * DEG, off = -100 * ring(s, c, LOAD), done = calm(c);
        p.floor(0.42);
        p.disc(pivot[0] + 3.7 * Math.sin(end), pivot[1] + 3.7 * Math.cos(end), 0.42, { fill: 'goal' });
        camera(p, pivot, end + off * DEG, 2.65);
        const graph = axes(p, { x: 0, y: -1.8, w: 11.4, h: 4, from: [0, -110], to: [3, 110], names: ['seconds', '° off target'], marksX: [0, 1, 2], marksY: [-100, 0, 100] }), f = (a: number) => -100 * ring(a, c, LOAD);
        graph.band(-10, 10);
        const whole: P[] = [];
        for (let i = 0; i <= 120; i++) whole.push([i / 40, f(i / 40)]);
        graph.line(whole, 'signal', { width: 0.08, alpha: 0.3 });
        graph.curve(f, 'signal', { until: s, points: 120, width: 0.14 });
        graph.dot(s, off, 'signal', 0.18);
        p.label(done >= 2.98 ? 'not calm after 3 s' : `calm after ${num(done, 1)} s`, -5.8, 4.4, done < 1.2 ? 'goal' : 'danger', 'right');
        p.line([[-3.3, -4.4], [3.3, -4.4]], '#aab4c8', { width: 0.2 });
        p.label('little', -3.8, -4.4, 'signal', 'left');
        p.label('much', 3.8, -4.4, 'signal', 'right');
      },
    },
    {
      say: 'In a joint the {T:brake} is a torque against the {w:motion}. It grows with the speed, and at rest there is none.',
      alt: 'An arm swings to and fro. A blue bent arrow shows its turning speed, a violet one the brake the other way. With twice the damping the violet arrow is twice as long.',
      seconds: 8,
      still: 5,
      formula: 'T = c * w',
      twice: 'Twice the {w:speed}: twice the {T:brake}. Twice the {c:damping}: twice the {T:brake} too.',
      numbers: (_, t) => {
        const c = t < 4 ? 1 : 2, w = Math.abs(sway(t).w);
        return { c, w, T: c * w };
      },
      draw(p, t, { c, T, w }) {
        const { a, w: turning } = sway(t), pivot: P = [0, -3.1], up = 90 * DEG + a, way = Math.sign(turning);
        p.mat();
        p.box(pivot[0], pivot[1], 2.4, 2.4, { fill: 'mint', round: 0.4 });
        p.disc(...pivot, 1, { fill: 'torque' });
        camera(p, pivot, -a, 6.1, 1.35);
        p.twist(...pivot, 4.4, up + way * 0.09, turning * 0.42, 'velocity', { width: 0.36 });
        p.twist(...pivot, 2.6, up - way * 0.14, -way * T * 0.42, 'torque', { width: 0.36 });
        const end = (r: number, sweep: number): P => [pivot[0] + r * Math.cos(up + sweep), pivot[1] + r * Math.sin(up + sweep)];
        if (w > 0.35) {
          p.label('speed', ...end(4.75, turning * 0.42), 'velocity', way > 0 ? 'left' : 'right');
          p.label('brake', ...end(2.6, -way * (T * 0.42 + 0.2)), 'torque', way > 0 ? 'right' : 'left');
        }
        p.label(c > 1 ? 'damping 2' : 'damping 1', pivot[0] + 1.3, pivot[1] - 0.6, 'signal', 'right');
      },
    },
    {
      say: 'With the same damping, an arm swings on longer when it carries more. When you play, check the weight of each new camera.',
      alt: 'Two arms with the same spring and the same damping turn to a target. The light one stops there. The one with a heavy camera swings past and back.',
      seconds: 5,
      still: 1.25,
      draw(p, t) {
        p.floor(-3.6);
        for (const [x, kg, load] of [[-3, 1, 0.136], [2, 6, 0.784]] as const) {
          const back = ease(t, 4.3, 4.9), off = (s: number) => -56 * DEG * ring(s, 1.9, load), a = 24 * DEG + mix(off(t - 0.3), -56 * DEG, back), pivot: P = [x, -2], heavy = kg > 1;
          p.box(x, -2.8, 1.4, 1.5, { fill: 'shell', round: 0.2 });
          face(p, x, -3, 1, t > 0.9 && t < 4.3 ? (heavy ? 'dizzy' : 'happy') : 'calm');
          p.disc(x + 5.1 * Math.sin(24 * DEG), -2 + 5.1 * Math.cos(24 * DEG), 0.4, { fill: 'goal' });
          // The way so far: how far it swung past.
          const past = Math.max(0, ...Array.from({ length: 80 }, (_, i) => (i / 20 < t - 0.3 ? off(i / 20) : -1)));
          p.arc(...pivot, 5.7, 66 * DEG, 66 * DEG - past, 'danger', { width: 0.3, alpha: past > 0.03 ? 1 - back : 0 });
          camera(p, pivot, a, 3.9, heavy ? 1.5 : 1);
          p.label(`${kg} kg`, x - 1, -2.6, 'signal', 'left');
          p.fade(during(t, 1, 4.3), () => p.label(heavy ? 'swings past' : 'stops', x, 4.1, heavy ? 'danger' : 'goal', 'up'));
        }
      },
    },
  ],

  live: {
    formula: 'T = c * w',
    say: ({ kg, shutter, own, flashed, missed, turning, left }) => (left === 0 ? 'Three sharp photos.' : own ? 'The robot turns back with its own brakes.' : flashed ? `At the flash: ${num(missed)}° off, turning {w:${num(turning, 1)} rad/s}.` : `Camera: ${kg} kg. Flash after ${shutter} s.`),
  },
  won: ({ heavy, light }) => `Heavy camera: damping ${num(heavy, 1)}. Light one: ${num(light, 1)}. More mass needs a stronger {T:brake}. With ${num(heavy, 1)}, the light arm would still have been creeping at the flash.`,
});

/** The arm of the fourth step: moved by hand, to and fro in four seconds. */
function sway(t: number): { a: number; w: number } {
  const rate = TAU / 4;
  return { a: -0.62 * Math.cos(rate * t), w: 0.62 * rate * Math.sin(rate * t) };
}
