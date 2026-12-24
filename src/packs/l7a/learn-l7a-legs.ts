import { elbow, face, TAU } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

/** Parts of the walking robots of this level, for their lessons. */
export type Mood = Parameters<typeof face>[4];

/** The chequered ball of the game: here is the middle of all the weight. */
export function weight(p: Pen, x: number, y: number, r: number): void {
  p.disc(x, y, r, { fill: 'white', thick: r * 0.15 });
  for (const from of [0, Math.PI]) {
    const rim = Array.from({ length: 9 }, (_, i): P => [x + r * 0.92 * Math.cos(from + (i * TAU) / 32), y + r * 0.92 * Math.sin(from + (i * TAU) / 32)]);
    p.shape([[x, y], ...rim], { fill: 'graphite', thick: 0 });
  }
}

/** Two equal bones from the hip to the foot, in metres. `bend` 1: the knee points to the right. */
export function leg(p: Pen, hip: P, foot: P, bone: number, { width = 0.05, bend = 1, fill = 'shell' as Paint } = {}): void {
  const knee = elbow(hip, foot, bone, bend), thick = width * 0.2;
  p.bar(hip, knee, width, { fill, thick });
  p.bar(knee, foot, width * 0.8, { fill, thick });
  p.disc(...hip, width * 0.62, { fill: 'graphite', thick });
  p.disc(...knee, width * 0.52, { fill: 'graphite', thick });
}

/** Height of the weight of the flat walker, metres, and how fast its fall grows: sqrt(g / h) in 1/s. */
export const BIPED = { h: 0.553, omega: Math.sqrt(9.81 / 0.553) } as const;

/** The flat walker of the game from the side, in metres. `x` is its weight, `feet` are its soles: near, far. */
export function walker(p: Pen, x: number, feet: readonly [P, P], mood: Mood = 'calm', look = 0.4): void {
  const hip: P = [x, 0.535], thick = 0.012, bone = 0.26;
  const shoe = ([fx, fy]: P, fill: Paint) => p.box(fx + 0.012, fy + 0.02, 0.16, 0.04, { fill, round: 0.018, thick });
  shoe(feet[1], 'iron');
  leg(p, hip, [feet[1][0] - 0.01, feet[1][1] + 0.05], bone, { width: 0.062, fill: 'sky' });
  p.box(x, 0.86, 0.045, 0.1, { fill: 'graphite', thick: 0 });
  p.box(x, 0.7, 0.17, 0.21, { fill: 'shell', round: 0.04, thick });
  p.box(x, 0.725, 0.11, 0.09, { fill: 'mint', round: 0.02, thick: 0 });
  shoe(feet[0], 'graphite');
  leg(p, hip, [feet[0][0] - 0.01, feet[0][1] + 0.05], bone, { width: 0.062 });
  p.box(x, 0.93, 0.19, 0.15, { fill: 'shell', round: 0.035, thick });
  face(p, x + 0.008, 0.93, 0.15, mood, look);
  weight(p, x, 0.553, 0.042);
}

/** The robot dog, metres: hip and foot places seen from the middle, and the legs in the order front left, front right, rear left, rear right. */
export const DOG = { x: 0.19, y: 0.13, hip: 0.32, h: 0.283 } as const;

/** The robot dog from its right side, in metres, looking to the right. `feet` are seen from the middle of the body, in the order of DOG. */
export function dog(p: Pen, x: number, feet: readonly P[], fills: readonly Paint[], mood: Mood = 'calm'): void {
  const thick = 0.008, limb = (i: number) => {
    const hip: P = [x + (i < 2 ? DOG.x : -DOG.x) + (i % 2 ? 0 : 0.035), DOG.hip], foot: P = [x + feet[i][0] + (i % 2 ? 0 : 0.035), feet[i][1] + 0.022];
    leg(p, hip, foot, 0.2, { width: 0.042, bend: -1, fill: fills[i] });
    p.disc(...foot, 0.022, { fill: 'rubber', thick });
  };
  limb(0);
  limb(2);
  p.box(x, DOG.hip + 0.02, 0.44, 0.1, { fill: 'shell', round: 0.04, thick });
  p.box(x - 0.02, DOG.hip + 0.02, 0.2, 0.05, { fill: 'mint', round: 0.02, thick: 0 });
  limb(1);
  limb(3);
  p.bar([x + 0.2, DOG.hip + 0.04], [x + 0.25, DOG.hip + 0.09], 0.05, { fill: 'graphite', thick });
  p.box(x + 0.28, DOG.hip + 0.12, 0.17, 0.12, { fill: 'shell', round: 0.03, thick });
  face(p, x + 0.29, DOG.hip + 0.12, 0.12, mood, 0.4);
}

/** The goose of the game from its right side, in metres. `flap` from -1 to 1 moves its wing. */
export function goose(p: Pen, x: number, y: number, flap: number): void {
  const thick = 0.006, body = Array.from({ length: 20 }, (_, i): P => [x + 0.09 * Math.cos((i * TAU) / 20), y + 0.048 * Math.sin((i * TAU) / 20)]);
  p.bar([x + 0.06, y + 0.015], [x + 0.088, y + 0.12], 0.032, { fill: 'shell', thick });
  p.shape(body, { fill: 'shell', thick });
  p.shape([[x + 0.1, y + 0.14], [x + 0.145, y + 0.126], [x + 0.1, y + 0.118]], { fill: 'brass', thick: 0.003 });
  p.disc(x + 0.09, y + 0.13, 0.027, { fill: 'shell', thick });
  p.disc(x + 0.097, y + 0.137, 0.006, { fill: 'ink', thick: 0 });
  p.shape([[x + 0.04, y + 0.01], [x - 0.05, y + 0.01], [x - 0.075, y + 0.01 + 0.1 * flap]], { fill: 'steel', thick, round: 0.01 });
}

/** Feet of a trot, seen from the middle of the body. `phase` counts steps: in even ones front left and rear right swing. */
export function trotting(phase: number, step: number, lift = 0.05): P[] {
  const n = Math.floor(phase), k = phase - n, soft = k * k * (3 - 2 * k);
  return [0, 1, 2, 3].map((i): P => {
    const home = i < 2 ? DOG.x : -DOG.x, swings = (i === 0 || i === 3) === (n % 2 === 0);
    return swings ? [home + step * (soft - 0.5), lift * Math.sin(Math.PI * k)] : [home + step * (0.5 - k), 0];
  });
}

/** The six-legged robot, metres: places of hips and feet seen from the middle, front to back. The left side comes first. */
export const BUG = { hip: 0.15, home: 0.24, hipY: 0.075, y: 0.25, stride: 0.14 } as const;

/** Home of a foot, seen from the middle of the body. */
export const bugHome = (i: number): P => [(1 - (i % 3)) * BUG.home, i < 3 ? BUG.y : -BUG.y];

/** The six-legged robot from above, looking to the right, in metres. `u` is how far each foot is ahead of its home. */
export function bug(p: Pen, x: number, y: number, u: readonly number[], lifted: readonly boolean[], fills: readonly Paint[], mood: Mood = 'calm'): void {
  const thick = 0.012;
  for (let i = 0; i < 6; i++) {
    const [hx, hy] = bugHome(i), side = Math.sign(hy), a: P = [x + (1 - (i % 3)) * BUG.hip, y + side * BUG.hipY], b: P = [x + hx + u[i], y + hy];
    const knee: P = [a[0] + (b[0] - a[0]) * 0.55, a[1] + (b[1] - a[1]) * 0.55], up = lifted[i] ? 1.35 : 1;
    if (!lifted[i]) p.disc(...b, 0.03, { fill: 'graphite', thick });
    p.bar(a, knee, 0.034 * up, { fill: 'shell', thick });
    p.bar(knee, b, 0.03 * up, { fill: fills[i], thick: thick * (lifted[i] ? 2.4 : 1) });
    p.disc(...a, 0.026, { fill: 'graphite', thick });
    p.disc(...knee, 0.022 * up, { fill: 'graphite', thick });
  }
  p.box(x, y, 0.38, 0.12, { fill: 'shell', round: 0.04, thick });
  p.box(x - 0.05, y, 0.17, 0.07, { fill: 'mint', round: 0.02, thick: 0 });
  p.box(x + 0.235, y, 0.09, 0.11, { fill: 'shell', round: 0.025, thick });
  p.at(x + 0.24, y, { turn: -Math.PI / 2 }, () => face(p, 0, 0, 0.09, mood));
}

/** The one-legged robot, metres and joules: what one push gives, and the share of a hop that the spring hands back after the landing. */
export const HOP = { leg: 0.36, foot: 0.022, push: 0.08, k: 1300, weight: 4.1 * 9.81, work: 10.4, kept: 0.64 } as const;

/** The one-legged robot from the front, in metres. `z` is its foot, `x` the squeeze of its spring, `out` how far its motor has pushed the spring down. */
export function hopper(p: Pen, z: number, x: number, out: number, mood: Mood = 'calm', springy = true): void {
  const thick = 0.012, foot = z + HOP.foot, hip = foot + HOP.leg - x + out, seat = hip - 0.13 - out;
  p.bar([0, hip], [0, hip - 0.13], 0.06, { fill: 'shell', thick });
  if (springy) {
    const n = 72, low = foot + 0.03, points = Array.from({ length: n + 1 }, (_, i): P => [0.036 * Math.sin((i / n) * 6 * TAU), seat + ((low - seat) * i) / n]);
    p.bar([0, seat], [0, foot], 0.014, { fill: 'steel', thick: 0 });
    p.line(points, 'energy', { width: 0.016 });
  } else p.bar([0, seat], [0, foot], 0.036, { fill: 'steel', thick });
  p.bar([0, hip - 0.1], [0, seat], 0.036, { fill: 'graphite', thick });
  p.box(0, seat, 0.1, 0.02, { fill: 'graphite', round: 0.008, thick });
  p.disc(0, foot, HOP.foot + 0.006, { fill: 'rubber', thick });
  p.disc(0, hip, 0.045, { fill: 'graphite', thick });
  p.box(0, hip + 0.075, 0.18, 0.1, { fill: 'shell', round: 0.025, thick });
  p.box(0, hip + 0.075, 0.11, 0.045, { fill: 'mint', round: 0.012, thick: 0 });
  p.box(0, hip + 0.205, 0.17, 0.13, { fill: 'shell', round: 0.03, thick });
  face(p, 0, hip + 0.205, 0.14, mood);
}

/** The robot with wheels on its legs, metres. */
export const ROLLER = { pairs: [0.26, 0, -0.26], bone: 0.14, r: 0.05, stand: 0.24 } as const;

/** The robot with wheeled legs from its side, in metres. `wheels` are the middles of the wheels, front to back; `turn` rolls them. */
export function roller(p: Pen, x: number, z: number, wheels: readonly P[], turn: number, mood: Mood = 'calm'): void {
  const thick = 0.008;
  for (let i = 0; i < 3; i++) {
    leg(p, [x + ROLLER.pairs[i], z], wheels[i], ROLLER.bone, { width: 0.036, bend: i < 2 ? -1 : 1, fill: i % 2 ? 'sky' : 'shell' });
    const [wx, wz] = wheels[i];
    p.disc(wx, wz, ROLLER.r, { fill: 'rubber', thick });
    p.disc(wx, wz, 0.03, { fill: 'steel', thick: 0 });
    p.at(wx, wz, { turn }, () => p.box(0, 0, 0.05, 0.01, { fill: 'graphite', thick: 0, round: 0.004 }));
  }
  p.box(x, z + 0.02, 0.6, 0.09, { fill: 'shell', round: 0.035, thick });
  p.box(x - 0.08, z + 0.02, 0.24, 0.045, { fill: 'mint', round: 0.015, thick: 0 });
  p.box(x + 0.3, z + 0.1, 0.15, 0.11, { fill: 'shell', round: 0.03, thick });
  face(p, x + 0.31, z + 0.1, 0.115, mood, 0.4);
}
