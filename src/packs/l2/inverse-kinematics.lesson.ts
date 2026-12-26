import { DEG, arm, clamp, cross, defineLesson, ease, mix, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { bend } from './l2-bend.ts';
import { bendTo } from './l2-two-link.ts';

const LONG = 0.32, SHORT = 0.17; // metres: the two links of the game
const FAR = LONG + SHORT, NEAR = LONG - SHORT;

/** Shoulder, elbow and hand of an arm with these joint angles. `u` units are one metre. */
function joints(base: P, u: number, shoulder: number, elbow: number): [P, P, P] {
  const e: P = [base[0] + u * LONG * Math.cos(shoulder), base[1] + u * LONG * Math.sin(shoulder)];
  return [base, e, [e[0] + u * SHORT * Math.cos(shoulder + elbow), e[1] + u * SHORT * Math.sin(shoulder + elbow)]];
}
/** The angles for a hand `dx`, `dy` metres from the shoulder. `side` -1 is the elbow up, 1 the elbow down. */
const solve = (dx: number, dy: number, side: 1 | -1) => bendTo(dx, dy, LONG, SHORT, side, { shoulder: 0, elbow: 0 });
/** The corner at the elbow for a hand `r` metres away. */
const corner = (r: number) => Math.acos(clamp((LONG * LONG + SHORT * SHORT - r * r) / (2 * LONG * SHORT), -1, 1));

function post(p: Pen, [x, y]: P, floor: number): void {
  p.box(x, (y + floor) / 2, 0.9, y - floor, { fill: 'mint', round: 0.2 });
}
/** A cup from the side. x, y is its middle. */
function cup(p: Pen, x: number, y: number, size = 1): void {
  p.at(x, y, { scale: size }, () => {
    p.arc(0.42, 0.02, 0.26, -90 * DEG, 90 * DEG, '#c98f94', { width: 0.14 });
    p.shape([[-0.46, 0.5], [0.46, 0.5], [0.34, -0.5], [-0.34, -0.5]], { fill: 'rose', round: 0.12 });
  });
}
const deg = (a: number) => `${num(a / DEG)}°`;

// An arm with four joints that searches its way to a cup, as real arms do: small steps by damped least squares.
const FOUR = [0.15, 0.13, 0.11, 0.1] as const, CUP: P = [0.27, -0.03], STEP = 0.045;
function chain(q: readonly number[], base: P = [0, 0], u = 1): [number, number][] {
  const points: [number, number][] = [[base[0], base[1]]];
  let sum = 0;
  q.forEach((a, i) => {
    sum += a;
    points.push([points[i][0] + u * FOUR[i] * Math.cos(sum), points[i][1] + u * FOUR[i] * Math.sin(sum)]);
  });
  return points;
}
const SEARCH: number[][] = [[140 * DEG, -60 * DEG, -50 * DEG, -40 * DEG]];
for (let n = 0; n < 40; n++) {
  const q = SEARCH[n], at = chain(q), hand = at[4], dx = CUP[0] - hand[0], dy = CUP[1] - hand[1], far = Math.hypot(dx, dy);
  if (far < 0.002) break;
  const k = Math.min(1, STEP / far), J = q.map((_, i) => [-(hand[1] - at[i][1]), hand[0] - at[i][0]]);
  const a = J.reduce((s, c) => s + c[0] * c[0], 1e-4), b = J.reduce((s, c) => s + c[0] * c[1], 0), d = J.reduce((s, c) => s + c[1] * c[1], 1e-4), det = a * d - b * b;
  const x = (k * (d * dx - b * dy)) / det, y = (k * (a * dy - b * dx)) / det;
  SEARCH.push(q.map((angle, i) => angle + J[i][0] * x + J[i][1] * y));
}

export default defineLesson({
  symbols: {
    r: { name: 'distance', color: 'goal', unit: 'cm', times: 100 }, c: { name: 'elbow corner', color: 'signal', unit: '°', times: 1 / DEG },
    L_1: { name: 'link 1', unit: 'cm', times: 100 }, L_2: { name: 'link 2', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'You tell a robot {goal:where the cup is}, but its motors only take {c:angles}. Inverse kinematics turns the place of the cup into those angles.',
      alt: 'A card says: forward, from angles to the place of the hand; inverse, from the place to the angles. Below, the place of a cup is known. Two question marks stand at the joints. Then a pale arm shows the bend of each joint, and the arm moves into it.',
      seconds: 9, still: 7.4,
      draw(p, t) {
        const base: P = [-3.4, -1.7], u = 11.5, dx = 0.4, dy = 0.02, { shoulder, elbow } = solve(dx, dy, -1), k = ease(t, 4.6, 6.4) * (1 - ease(t, 8.3, 9));
        const q = joints(base, u, mix(120 * DEG, shoulder, k), mix(-140 * DEG, elbow, k)), goal = joints(base, u, shoulder, elbow), at: P = [base[0] + u * dx + 0.45, base[1] + u * dy - 0.1], known = t > 3.2;
        p.box(0.6, 3.5, 9.4, 2.2, { fill: 'white', round: 0.3 });
        p.box(0.6, 3, 9, 1, { fill: '#d5f2e0', round: 0.2, thick: 0 });
        for (const [y, name, from, to] of [[4.05, 'forward', 'angles', 'place'], [3, 'inverse', 'place', 'angles']] as const) {
          p.text(name, -3.6, y, { align: 'left', size: 0.62 });
          p.text(from, 0.5, y, { size: 0.62, color: from === 'place' ? 'goal' : 'signal' });
          p.arrow(1.65, y, 1.05, 0, 'signal', { width: 0.16 });
          p.text(to, 3.9, y, { size: 0.62, color: to === 'place' ? 'goal' : 'signal' });
        }
        p.floor(-4);
        post(p, base, -4);
        p.box(at[0] + 0.3, (at[1] - 0.6 - 4) / 2, 2, at[1] - 0.6 + 4, { fill: 'wood' });
        cup(p, at[0] + 0.1, at[1] - 0.05, 1.05);
        if (known) p.fade(0.45, () => { for (let i = 0; i < 2; i++) p.bar(goal[i], goal[i + 1], 0.5, { fill: 'sky' }); });
        arm(p, q, { width: 0.5 });
        if (known) {
          bend(p, base, 0, shoulder);
          bend(p, goal[1], shoulder, elbow, 0.9);
        }
        if (t > 0.8) p.label(`${num(100 * dx)} cm out, ${num(100 * dy)} cm up`, at[0], at[1] - 0.6, 'goal', 'down');
        p.label(known ? deg(shoulder) : '?', q[0][0], q[0][1], 'signal', 'left');
        const [x, y] = known ? goal[1] : q[1];
        p.label(known ? deg(elbow) : '?', x, y + 0.3, 'signal', 'up');
        tick(p, at[0] + 1.5, at[1] + 0.5, t - 6.5, 0.45);
      },
    },
    {
      say: 'Both links and the {r:distance} make a triangle, so its three sides give {c:its corners}. The elbow\'s bend is its corner minus 180°. Drag the cup.',
      alt: 'An arm of two links and a green line from its shoulder to a cup make a triangle. A dashed line runs straight on from the upper arm, and an arc from there to the forearm shows the bend. As the cup moves away, the corner opens and the bend gets smaller.',
      drag: { r: { label: 'Distance to the cup', min: 0.2, max: 0.46, value: 0.24, step: 0.01, at: ({ r }) => [-4.3 + 19 * r, -1] } },
      numbers: ({ r }) => ({ r, L_1: LONG, L_2: SHORT, c: corner(r) }),
      formula: 'cos(c) = (L_1^2 + L_2^2 - r^2) / (2 * L_1 * L_2)',
      twice: 'With {r:twice} the distance and links twice as long, the corners stay the same.',
      seconds: 4,
      draw(p, t, { r, c }) {
        const base: P = [-4.3, -1], u = 19, { shoulder, elbow } = solve(r, 0, -1), q = joints(base, u, shoulder, elbow), back = shoulder + Math.PI;
        p.floor(-4.2);
        post(p, base, -4.2);
        p.box(1.7, -1.95, 7.4, 0.3, { fill: 'wood' });
        for (const x of [-1.4, 4.8]) p.box(x, -3.15, 0.3, 2.1, { fill: 'wood', thick: 0.05 });
        p.area(q, 'signal', 0.13 + 0.05 * Math.sin((t * Math.PI) / 2));
        cup(p, q[2][0], q[2][1] - 0.25);
        arm(p, q, { width: 0.42 });
        p.line([base, q[2]], 'goal', { width: 0.12 });
        p.arc(...q[1], 0.75, back, back + c, 'signal', { width: 0.12 });
        p.arc(...base, 1.3, 0, shoulder, 'signal', { width: 0.12 });
        bend(p, q[1], shoulder, elbow, 1.2);
        const middle = shoulder + elbow / 2;
        p.label(`corner ${deg(c)}`, q[1][0] - 0.5, q[1][1] + 0.2, 'signal', 'up');
        p.label(`bend ${deg(elbow)}`, q[1][0] + 1.4 * Math.cos(middle), q[1][1] + 1.4 * Math.sin(middle), 'signal', 'right');
        p.label(`${num(100 * r)} cm`, (base[0] + q[2][0]) / 2, base[1] - 0.05, 'goal', 'down');
        p.text('32', (q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2, { size: 0.42 });
        p.text('17', (q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2, { size: 0.42 });
      },
    },
    {
      say: 'Most places have two answers, with the elbow up or down. Here a shelf {danger:blocks one of them}, so the arm has to use {goal:the other}.',
      alt: 'An arm reaches a cup with its elbow up, then swings over and reaches it with its elbow down. A shelf comes down from above. It would cut through the arm with the elbow up, so that answer gets a red cross.',
      seconds: 9, still: 7.4,
      draw(p, t) {
        const base: P = [-3.6, -0.3], u = 15, up = solve(0.37, 0, -1), down = solve(0.37, 0, 1), k = ease(t, 1.6, 3.2) * (1 - ease(t, 8.3, 9)), drop = ease(t, 4.2, 5.4) * (1 - ease(t, 7.9, 8.5));
        const q = joints(base, u, mix(up.shoulder, down.shoulder, k), mix(up.elbow, down.elbow, k)), old = joints(base, u, up.shoulder, up.elbow), hit = t > 5.2 && t < 8.2;
        p.floor(-4.2);
        post(p, base, -4.2);
        if (t > 1.6) p.fade(0.45 * Math.min(1, k * 3), () => {
          for (let i = 0; i < 2; i++) p.bar(old[i], old[i + 1], 0.5, { fill: hit ? 'danger' : 'sky' });
        });
        const x = q[2][0], hand: P = joints(base, u, up.shoulder, up.elbow)[2], y = hand[1] + 0.078 * u + 4.2 * (1 - drop);
        if (drop > 0.02) p.bleed(() => {
          p.box(hand[0] - 0.1, y, 2.4, 0.26, { fill: 'wood' });
          p.box(hand[0] - 1.22, y - 0.48, 0.26, 0.95, { fill: 'wood' });
        });
        cup(p, hand[0] + 0.5, hand[1], 0.9);
        arm(p, q, { width: 0.5 });
        if (t < 1.6) p.label('elbow up', q[1][0], q[1][1] + 0.35, 'signal', 'up');
        if (t > 3.2 && t < 8.3) p.label('elbow down', q[1][0], q[1][1] - 0.35, 'signal', 'down');
        if (hit) cross(p, old[1][0] - 0.3, old[1][1] + 1, t - 5.4, 0.5);
        if (hit) tick(p, x + 1.9, hand[1] - 1.2, t - 6, 0.5);
      },
    },
    {
      say: 'Some places have {danger:no answer}: they are too far, or too near if one link is longer. The robot then has to stand somewhere else.',
      alt: 'Inside a ring, two poses of an arm reach a cup. At the outer edge both lie on one straight line. Beyond the edge, and in the hole in the middle, the arm cannot reach the cup. The robot then slides until the cup is inside the ring again.',
      seconds: 12, still: 5,
      draw(p, t) {
        const u = 9, slide = 0.2 * (ease(t, 5.4, 6.6) - ease(t, 10, 11)), base: P = [-1.2 + u * slide, 0]; // the cup moves, then the robot
        const out = track(t, [[0, 0.34], [0.8, 0.34], [2, FAR], [3.2, FAR], [4.2, 0.6], [7.2, 0.6], [8.8, 0.26], [11, 0.26], [12, 0.34]]), at: P = [-1.2 + u * out * Math.cos(12 * DEG), u * out * Math.sin(12 * DEG)];
        const r = Math.hypot(at[0] - base[0], at[1]) / u, tilt = Math.atan2(at[1], at[0] - base[0]), reach = clamp(r, NEAR, FAR), dx = reach * Math.cos(tilt), dy = reach * Math.sin(tilt);
        const none = r > FAR + 0.002 || r < NEAR - 0.002, one = !none && corner(r) > 172 * DEG, a = solve(dx, dy, -1), b = solve(dx, dy, 1), first = joints(base, u, a.shoulder, a.elbow), second = joints(base, u, b.shoulder, b.elbow);
        p.mat();
        p.disc(...base, u * FAR, { fill: 'white', thick: 0 });
        p.disc(...base, u * NEAR, { fill: '#c9c5e0', thick: 0 });
        for (const radius of [NEAR, FAR]) p.arc(...base, u * radius, 0, 2 * Math.PI, 'signal', { width: 0.05 });
        if (!none) p.fade(0.4, () => { for (let i = 0; i < 2; i++) p.bar(second[i], second[i + 1], 0.42, { fill: 'sky' }); });
        arm(p, first, { width: 0.42 });
        if (none) p.line([first[2], at], 'danger', { width: 0.1, dash: true });
        cup(p, ...at, 0.75);
        p.label(none ? (r > FAR ? 'too far: no answer' : 'too near: no answer') : one ? 'one answer' : 'two answers', base[0], -2.6, none ? 'danger' : 'goal', 'down');
      },
    },
    {
      say: 'Arms with more joints usually search for the angles in {velocity:small steps}. The Jacobian, the next lesson, shows how each joint moves the hand.',
      alt: 'An arm with four joints moves its hand to a cup in short steps. Pale copies show where it was, and small blue arrows join the places of the hand.',
      seconds: 9, still: 6.6,
      draw(p, t) {
        const base: P = [-3, -1.6], u = 16, last = SEARCH.length - 1, now = clamp((t - 0.8) / 0.75, 0, last), n = Math.floor(now), k = ease(now - n, 0.35, 1), end = t > 8.4 ? 1 - ease(t, 8.4, 9) : 1;
        const pose = SEARCH[n].map((a, i) => mix(a, SEARCH[Math.min(last, n + 1)][i], k)), at = chain(pose, base, u);
        const x = base[0] + u * CUP[0], y = base[1] + u * CUP[1], left = Math.hypot(at[4][0] - x, at[4][1] - y) / u;
        p.floor(-4.2);
        post(p, base, -4.2);
        p.box(x + 0.7, (y - 0.5 - 4.2) / 2, 2, y - 0.5 + 4.2, { fill: 'wood' });
        cup(p, x + 0.5, y);
        p.fade(end, () => {
          for (let i = 0; i <= n; i++) if (i < now) p.line(chain(SEARCH[i], base, u), 'sky', { width: 0.2, alpha: 0.5 });
          arm(p, at, { width: 0.46 });
          for (let i = 0; i < n; i++) {
            const from = chain(SEARCH[i], base, u)[4], to = chain(SEARCH[i + 1], base, u)[4];
            p.arrow(...from, to[0] - from[0], to[1] - from[1], 'velocity', { width: 0.2 });
          }
        });
        if (n >= last) tick(p, x + 2, y, t - 0.8 - 0.75 * last, 0.45);
        else p.label(`${num(100 * left)} cm to go`, x + 1.1, y, 'goal', 'right');
      },
    },
  ],
  live: {
    formula: 'cos(c) = (L_1^2 + L_2^2 - r^2) / (2 * L_1 * L_2)',
    say: ({ d }) => `The lantern is ${num(100 * d)} cm away. The arm reaches from ${num(100 * NEAR)} to ${num(100 * FAR)} cm.`,
  },
  won: ({ lastR, lastC }) => `You lit the last lantern {r:${num(100 * lastR)} cm} from the shoulder, so the elbow corner had to be {c:${num(lastC / DEG)}°}. The shelf blocked one side, and you brought the elbow in from the other.`,
});
