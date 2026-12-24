import { arm } from '@lesson';
import type { P, Pen } from '@lesson';

/** A factory socket seen from the side. `tilt` is 0 when it opens straight up. */
export function socket(p: Pen, x: number, y: number, tilt: number, open = true): void {
  p.at(x, y, { turn: tilt }, () => {
    p.box(0, 0.15, 1.7, 1.5, { fill: open ? 'mint' : 'graphite', round: 0.12 });
    p.box(0, 0.55, 0.7, 1.15, { fill: '#1b2036', round: 0.08, thick: 0 });
  });
}

/** Probe: a stick with a brass ball, pointing along `tilt` from straight up. */
export function probe(p: Pen, x: number, y: number, tilt: number, length = 1.7): void {
  const tip: P = [x + length * Math.sin(tilt), y + length * Math.cos(tilt)];
  p.bar([x, y], tip, 0.16, { fill: 'steel' });
  p.disc(...tip, 0.22, { fill: 'brass' });
}

/** Six-axis arm from the side: base, shoulder, elbow, wrist, probe. Returns the probe tip. */
export function sixArm(p: Pen, base: P, a: number, b: number, c: number, wrist: number): P {
  return sixPose(p, base, a, b, c, wrist).tip;
}

export function sixPose(p: Pen, base: P, a: number, b: number, c: number, wrist: number): { joints: P[]; tip: P } {
  const u = 7.2, L = [0.3, 0.26, 0.12];
  const q: P[] = [base];
  let sum = a;
  q.push([base[0] + u * L[0] * Math.cos(sum), base[1] + u * L[0] * Math.sin(sum)]);
  sum += b;
  q.push([q[1][0] + u * L[1] * Math.cos(sum), q[1][1] + u * L[1] * Math.sin(sum)]);
  sum += c;
  const mount: P = [q[2][0] + u * L[2] * Math.cos(sum), q[2][1] + u * L[2] * Math.sin(sum)];
  q.push(mount);
  p.box(base[0], base[1] - 1.15, 1.15, 2.1, { fill: 'mint', round: 0.18 });
  arm(p, q, { width: 0.42 });
  probe(p, mount[0], mount[1], wrist, 1.35);
  return { joints: q, tip: [mount[0] + 1.35 * Math.sin(wrist), mount[1] + 1.35 * Math.cos(wrist)] };
}

/** SCARA from above: two flat links. Returns the hand. */
export function scaraTop(p: Pen, base: P, a: number, b: number, L1 = 2.7, L2 = 2.4): P {
  const elbow: P = [base[0] + L1 * Math.cos(a), base[1] + L1 * Math.sin(a)];
  const hand: P = [elbow[0] + L2 * Math.cos(a + b), elbow[1] + L2 * Math.sin(a + b)];
  p.disc(...base, 0.72, { fill: 'mint' });
  p.disc(...base, 0.38, { fill: 'graphite' });
  arm(p, [base, elbow, hand], { width: 0.4, fill: 'sky' });
  p.disc(...hand, 0.28, { fill: 'brass' });
  return hand;
}

/** Cylindrical arm from above: post, boom, fork. */
export function cylTop(p: Pen, turn: number, reach: number): P {
  const post: P = [0, -0.2], fork: P = [post[0] + reach * Math.cos(turn), post[1] + reach * Math.sin(turn)];
  p.disc(...post, 0.7, { fill: 'mint' });
  p.disc(...post, 0.32, { fill: 'graphite' });
  p.bar(post, fork, 0.28, { fill: 'sky' });
  p.box(fork[0], fork[1], 0.85, 0.28, { fill: 'steel', turn, round: 0.06 });
  return fork;
}

/** Polar arm from the side: turret, tilt, boom. */
export function polarSide(p: Pen, pivot: P, tilt: number, reach: number): P {
  const tip: P = [pivot[0] + reach * Math.cos(tilt), pivot[1] + reach * Math.sin(tilt)];
  p.box(pivot[0], pivot[1] - 1.7, 1.5, 2.4, { fill: 'shell', round: 0.2 });
  p.disc(...pivot, 0.42, { fill: 'graphite' });
  p.bar(pivot, tip, 0.28, { fill: 'steel' });
  p.disc(...tip, 0.26, { fill: 'brass' });
  return tip;
}

/** Cartesian gantry from the front: two posts, a bridge, a bit. */
export function gantry(p: Pen, x: number, z: number): void {
  p.box(-4.4, -0.4, 0.28, 6.4, { fill: 'graphite', round: 0.08 });
  p.box(4.4, -0.4, 0.28, 6.4, { fill: 'graphite', round: 0.08 });
  p.box(0, 2.7, 9.1, 0.32, { fill: 'mint', round: 0.08 });
  p.box(x, 2.7, 0.7, 0.7, { fill: 'shell', round: 0.1 });
  p.bar([x, 2.4], [x, z], 0.16, { fill: 'steel' });
  p.disc(x, z, 0.16, { fill: 'brass' });
}
