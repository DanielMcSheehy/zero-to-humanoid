import { DEG, arm, cross, defineLesson, ease, head, limb, mix, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const LINKS = [0.3, 0.26, 0.13] as const; // metres, as in the game: upper arm, forearm, hand with tray

/** The joints and the tip of an arm. Each angle counts from the link before it. `u` units are one metre. */
function joints(base: P, u: number, angles: readonly number[]): [number, number][] {
  const points: [number, number][] = [[base[0], base[1]]];
  let sum = 0;
  angles.forEach((angle, i) => {
    sum += angle;
    const [x, y] = points[i];
    points.push([x + u * LINKS[i] * Math.cos(sum), y + u * LINKS[i] * Math.sin(sum)]);
  });
  return points;
}

/** The bend of one joint: a dashed line straight on, and an arc from there to the next link. */
function bend(p: Pen, at: P, from: number, by: number, r = 1.05, color: 'signal' | 'danger' = 'signal'): void {
  p.line([at, [at[0] + (r + 0.6) * Math.cos(from), at[1] + (r + 0.6) * Math.sin(from)]], 'white', { width: 0.08, dash: true });
  p.twist(...at, r, from, by, color, { width: 0.14 });
}

function post(p: Pen, x: number, y: number, floor: number): void {
  p.box(x, (y + floor) / 2, 0.9, y - floor, { fill: 'mint', round: 0.2 });
}

const deg = (a: number) => `${num(a / DEG)}°`;

export default defineLesson({
  symbols: {
    x: { name: 'hand', color: 'goal', unit: 'cm', times: 100 },
    L_1: { name: 'upper arm', unit: 'cm', times: 100 }, L_2: { name: 'forearm', unit: 'cm', times: 100 },
    a: { name: 'shoulder', color: 'player', unit: '°', times: 1 / DEG }, b: { name: 'elbow', color: 'signal', unit: '°', times: 1 / DEG }, c: { name: 'wrist', color: 'signal', unit: '°', times: 1 / DEG },
    s: { name: 'tray', color: 'goal', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'Close your eyes and touch your nose. It works: you feel how far your joints are bent. A robot finds its hand in the same way.',
      alt: 'A robot closes its eyes and lifts its hand to its round nose. Arcs at its shoulder and elbow show the two angles that it feels.',
      seconds: 7, still: 4.2,
      draw(p, t) {
        const k = ease(t, 1.4, 3.4) - ease(t, 6, 6.9), shut = t > 0.8 && t < 6.4, shoulder: P = [2, -2.6], nose: P = [-1.7, 0.1], long = 2.9;
        const hand: P = [mix(3.7, nose[0] + 0.45, k), mix(0.8, nose[1] - 0.1, k) + 0.12 * Math.sin(t * 3) * (1 - k)];
        p.floor(-4.5);
        p.box(-1.7, -3.4, 6.2, 3, { fill: 'shell', round: 0.6 });
        p.bar([-1.7, -2.2], [-1.7, -1.2], 1.2, { fill: 'graphite' });
        head(p, -1.7, 0.7, 3.6);
        if (shut) p.box(-1.7, 0.7, 3.4, 2.1, { fill: '#1b2036', round: 0.55, thick: 0 });
        if (shut) for (const side of [-1, 1]) p.line([[-1.7 + side * 0.85 - 0.38, 1.1], [-1.7 + side * 0.85 + 0.38, 1.1]], '#8ff3ff', { width: 0.2 });
        p.disc(...nose, 0.3, { fill: 'rose' });
        limb(p, shoulder, hand, { link: long, width: 0.8, bend: -1 });
        const dx = hand[0] - shoulder[0], dy = hand[1] - shoulder[1], d = Math.hypot(dx, dy), up = Math.sqrt(long ** 2 - (d / 2) ** 2);
        const elbow: P = [(shoulder[0] + hand[0]) / 2 + (dy / d) * up, (shoulder[1] + hand[1]) / 2 - (dx / d) * up];
        const first = Math.atan2(elbow[1] - shoulder[1], elbow[0] - shoulder[0]), second = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]);
        p.fade(k, () => {
          p.twist(...shoulder, 1.15, -90 * DEG, first + 90 * DEG, 'signal', { width: 0.2 });
          p.twist(...elbow, 1, first, ((second - first + 3 * Math.PI) % (2 * Math.PI)) - Math.PI, 'signal', { width: 0.2 });
        });
        tick(p, -4.6, 3.4, t - 3.5, 0.6);
      },
    },
    {
      say: 'A joint only knows how far it is bent from the link before it. So where does a link point? Add up {b:all bends} up to there.',
      alt: 'An arm bends joint by joint. At every joint a dashed line runs straight on, and an arc shows the bend from it. A dial adds up the bends and shows where the link points.',
      seconds: 9, still: 7.6,
      draw(p, t) {
        const a = 75 * DEG * ease(t, 0.5, 2), b = -110 * DEG * ease(t, 2.8, 4.3), c = 35 * DEG * ease(t, 5.1, 6.4), base: P = [-4.2, -2.4], q = joints(base, 10.5, [a, b, c]);
        const dial: P = [3.6, 2.4], stage = t < 2.6 ? 0 : t < 4.9 ? 1 : 2, sum = [a, a + b, a + b + c][stage];
        p.floor(-4);
        post(p, base[0], base[1] - 0.2, -4);
        arm(p, q, { width: 0.5 });
        bend(p, q[0], 0, a);
        if (stage > 0) bend(p, q[1], a, b);
        if (stage > 1) bend(p, q[2], a + b, c, 0.9);
        p.label(deg([a, b, c][stage]), q[stage][0], q[stage][1] + (stage === 1 ? 0.5 : -0.35), 'signal', stage === 1 ? 'up' : 'down');
        p.disc(...dial, 1.75, { fill: 'white' });
        p.line([[dial[0] - 1.5, dial[1]], [dial[0] + 1.5, dial[1]]], '#c9d0de', { width: 0.05 });
        p.arrow(...dial, 1.45 * Math.cos(sum), 1.45 * Math.sin(sum), 'goal', { width: 0.24 });
        p.label([deg(a), `75° \u2212 ${num(-b / DEG)}° = ${deg(a + b)}`, `75° \u2212 110° + ${deg(c)} = ${deg(a + b + c)}`][stage], dial[0], dial[1] - 1.9, 'goal', 'down');
      },
    },
    {
      say: 'Light from above: each link throws a shadow. Laid end to end, they show how far out the hand is. Turn the {a:shoulder}!',
      alt: 'An arm of two links above a ruler. Each link throws a shadow on the ruler, and the shadows together reach to the point below the hand.',
      drag: { a: { label: 'Shoulder', min: 20 * DEG, max: 130 * DEG, value: 118 * DEG, step: DEG, at: ({ a }) => [-1.7 + 3.6 * Math.cos(a), -0.9 + 3.6 * Math.sin(a)] } },
      numbers: ({ a }) => ({ a, b: -70 * DEG, L_1: 0.3, L_2: 0.26, x: 0.3 * Math.cos(a) + 0.26 * Math.cos(a - 70 * DEG) }),
      formula: 'x = L_1 * cos(a) + L_2 * cos(a + b)', twice: 'An arm with links {L_1:twice} as long reaches twice as far with the same angles.',
      draw(p, t, { a, b, x }) {
        const base: P = [-1.7, -0.9], u = 12, q = joints(base, u, [a, b]), y = -2.95;
        p.floor(-2.6);
        for (const [i, color] of [[0, 'player'], [1, 'signal']] as const) {
          const from = q[i], to = q[i + 1];
          p.area([[from[0], y], from, to, [to[0], y]], 'white', 0.4 + 0.1 * Math.sin(t * 3 + i));
          p.box((from[0] + to[0]) / 2, y + (i ? -0.42 : 0), Math.max(0.05, Math.abs(to[0] - from[0])), 0.36, { fill: color, round: 0.06, thick: 0.03 });
        }
        post(p, base[0], base[1] - 0.2, -2.6);
        arm(p, q, { width: 0.5 });
        bend(p, q[0], 0, a, 0.95);
        bend(p, q[1], a, b, 0.95);
        p.label(deg(b), q[1][0], q[1][1] + 0.35, 'signal', 'up');
        p.disc(...q[2], 0.26, { fill: 'goal' });
        p.line([q[2], [q[2][0], -4]], 'goal', { width: 0.07, dash: true });
        p.arrow(base[0], -4, q[2][0] - base[0], 0, 'goal', { width: 0.2 });
        p.label(`${num(100 * x)} cm`, (base[0] + q[2][0]) / 2, -4.05, 'goal', 'down');
      },
    },
    {
      say: 'The usual mistake: count the elbow angle {danger:from the floor}. The hand is somewhere else: count from the {b:upper arm}.',
      alt: 'An arm with its shoulder at 80 degrees and its elbow bent by minus 50. A red forearm that starts at minus 50 degrees from the floor ends far away from the real hand.',
      seconds: 8, still: 6.6,
      draw(p, t) {
        const base: P = [-3.6, -2.6], u = 13.5, a = 80 * DEG, b = -50 * DEG, q = joints(base, u, [a, b]), fall = ease(t, 0.8, 2.4), good = ease(t, 4, 5.6);
        p.floor(-4.2);
        post(p, base[0], base[1] - 0.2, -4.2);
        arm(p, good > 0 ? joints(base, u, [a, b * good]) : [q[0], q[1]], { width: 0.5 });
        const angle = b * fall, long = u * 0.26, end: P = [q[1][0] + long * Math.cos(angle), q[1][1] + long * Math.sin(angle)];
        p.fade(1 - 0.45 * good, () => {
          p.line([q[1], [q[1][0] + 4.4, q[1][1]]], 'danger', { width: 0.07, dash: true });
          p.bar(q[1], end, 0.36, { fill: 'danger' });
          p.disc(...end, 0.3, { fill: 'danger' });
          p.twist(...q[1], 2.2, 0, angle, 'danger', { width: 0.16 });
        });
        if (good === 0) cross(p, end[0] + 0.1, end[1] - 1, t - 2.6, 0.5);
        if (good > 0) {
          bend(p, q[1], a, b * good, 1.2);
          tick(p, q[2][0] + 1, q[2][1] + 0.3, t - 5.7, 0.5);
          p.label('from the upper arm', q[1][0] - 0.2, q[1][1] + 1.3, 'signal', 'left');
        }
        if (t > 1.2) p.label('from the floor', q[1][0] + 3.4, q[1][1], 'danger', 'right');
      },
    },
    {
      say: 'It works for any arm. In the game, the hand is a tray, and the sum of all three angles is its tilt: 0 carries the ball, a slope pours it.',
      alt: 'An arm carries a ball on a tray through several poses. The wrist always makes the sum of the three angles zero, so the tray stays level. At the end it tips and the ball rolls off.',
      seconds: 9, still: 3.4,
      formula: 's = a + b + c',
      numbers(_, t) {
        const a = track(t, [[0, 95], [2, 60], [4, 120], [6, 80], [9, 95]]) * DEG, b = track(t, [[0, -120], [2, -60], [4, -90], [6, -100], [9, -120]]) * DEG, s = -55 * DEG * (ease(t, 6.6, 7.4) - ease(t, 8.3, 9));
        return { a, b, c: s - a - b, s };
      },
      draw(p, t, { a, b, c, s }) {
        const base: P = [-3, -2.2], q = joints(base, 13, [a, b, c]), tip = q[3], n: P = [-Math.sin(s), Math.cos(s)], drop = Math.max(0, t - 7);
        p.floor(-4.2);
        post(p, base[0], base[1] - 0.2, -4.2);
        arm(p, q, { width: 0.48 });
        p.bar([tip[0] - 0.9 * Math.cos(s), tip[1] - 0.9 * Math.sin(s)], [tip[0] + 0.55 * Math.cos(s), tip[1] + 0.55 * Math.sin(s)], 0.24, { fill: 'goal' });
        const slide = 0.55 * drop + 1.6 * drop ** 2;
        p.bleed(() => p.disc(tip[0] - 0.2 + 0.42 * n[0] + slide, tip[1] + 0.42 * n[1] - (drop > 0.2 ? 5 * (drop - 0.2) ** 2 * 1.6 + 0.6 * drop : 0.4 * drop), 0.3, { fill: 'brass' }));
        for (const [i, angle] of [a, b, c].entries()) p.label(deg(angle), q[i][0], q[i][1] + (i === 1 ? 0.35 : -0.3), i ? 'signal' : 'player', i === 1 ? 'up' : 'down');
        p.label(`tray ${deg(s)}`, tip[0], tip[1] + 0.7, 'goal', 'up');
      },
    },
  ],
  live: { formula: 's = a + b + c', say: ({ riding }) => (riding ? 'The ball rides: the tray wants a sum near 0.' : 'A new ball needs a level tray at rest.') },
  won: ({ a1, b1, c1, s1, poured }) => `For the high bowl, your ${num(a1)}°, ${num(b1)}° and ${num(c1)}° added up to {s:${num(s1)}°}: the tray stayed level. Then a sum of {s:${num(poured)}°} poured the ball.`,
});
