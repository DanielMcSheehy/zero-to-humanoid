import { DEG, arm, cross, defineLesson, ease, head, limb, mix, num, tick } from '@lesson';
import type { P, Pen } from '@lesson';

const ARM = [0.3, 0.34] as const; // metres: the two links of the game, the second one as far as the tip of the hand
const THREE = [0.3, 0.26, 0.13] as const; // an arm with one joint more

/** A cactus as it is painted on the curtain of the game. */
const spiky = ([x, y]: P): P[] => Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 0.24 : 0.42, a = (i * Math.PI) / 8; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });

/** The joints and the tip of an arm. Each angle counts from the link before it. `u` units are one metre. */
function joints(base: P, u: number, angles: readonly number[], links: readonly number[] = ARM): [number, number][] {
  const points: [number, number][] = [[base[0], base[1]]];
  let sum = 0;
  angles.forEach((angle, i) => {
    sum += angle;
    const [x, y] = points[i];
    points.push([x + u * links[i] * Math.cos(sum), y + u * links[i] * Math.sin(sum)]);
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
    L_1: { name: 'link 1', unit: 'cm', times: 100 }, L_2: { name: 'link 2', unit: 'cm', times: 100 },
    a: { name: 'shoulder', color: 'player', unit: '°', times: 1 / DEG }, b: { name: 'elbow', color: 'signal', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'A robot arm often cannot see its own hand. It finds it as you find your nose with closed eyes: from how far each joint is bent.',
      alt: 'A robot closes its eyes and lifts its hand to its round nose. Arcs at its shoulder and elbow show the two angles that it feels.',
      seconds: 7, still: 4.2,
      draw(p, t) {
        const k = ease(t, 1.4, 3.4) - ease(t, 6, 6.9), shut = t > 0.8 && t < 6.4, shoulder: P = [1.65, -2.6], nose: P = [-1.7, 0.1], long = 2.9;
        const hand: P = [mix(3.7, nose[0] + 0.45, k), mix(0.8, nose[1] - 0.1, k) + 0.12 * Math.sin(t * 3) * (1 - k)];
        p.floor(-4.5);
        p.box(-1.7, -3.4, 6.2, 3, { fill: 'shell', round: 0.6 });
        p.bar([-1.7, -2.2], [-1.7, -1.2], 1.2, { fill: 'graphite' });
        head(p, -1.7, 0.7, 3.6);
        if (shut) p.box(-1.7, 0.7, 3.4, 2.1, { fill: '#1b2036', round: 0.55, thick: 0 });
        if (shut) for (const side of [-1, 1]) p.line([[-1.7 + side * 0.85 - 0.38, 1.1], [-1.7 + side * 0.85 + 0.38, 1.1]], '#8ff3ff', { width: 0.2 });
        p.disc(...nose, 0.3, { fill: 'rose' });
        p.disc(...shoulder, 0.55, { fill: 'graphite' });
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
      say: 'A joint only knows how far it is bent from the link before it. To find where a link points, add up {b:all the bends} on the way there.',
      alt: 'An arm bends joint by joint. At every joint a dashed line runs straight on, and an arc shows the bend from it. A dial adds up the bends and shows where the link points.',
      seconds: 9, still: 7.6,
      draw(p, t) {
        const a = 75 * DEG * ease(t, 0.5, 2), b = -110 * DEG * ease(t, 2.8, 4.3), c = 35 * DEG * ease(t, 5.1, 6.4), base: P = [-4.2, -2.4], q = joints(base, 10.5, [a, b, c], THREE);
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
      say: 'With light from above, each link throws a shadow. Laid end to end, the shadows show how far out the hand is. Turn the {a:shoulder}.',
      alt: 'An arm of two links above a ruler. Each link throws a shadow on the ruler, and the shadows together reach to the point below the hand.',
      drag: { a: { label: 'Shoulder', min: 20 * DEG, max: 130 * DEG, value: 118 * DEG, step: DEG, at: ({ a }) => [-1.7 + 3.15 * Math.cos(a), -0.9 + 3.15 * Math.sin(a)] } },
      numbers: ({ a }) => ({ a, b: -70 * DEG, L_1: 0.3, L_2: 0.34, x: 0.3 * Math.cos(a) + 0.34 * Math.cos(a - 70 * DEG) }),
      formula: 'x = L_1 * cos(a) + L_2 * cos(a + b)', twice: 'An arm with links {L_1:twice} as long reaches twice as far with the same angles.',
      draw(p, t, { a, b, x }) {
        const base: P = [-1.7, -0.9], u = 10.5, q = joints(base, u, [a, b]), y = -2.95;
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
      say: 'A common mistake is to count the elbow angle {danger:from the floor}. The hand is somewhere else, because the angle starts at the {b:upper arm}.',
      alt: 'An arm with its shoulder at 80 degrees and its elbow bent by minus 50. A red forearm that starts at minus 50 degrees from the floor ends far away from the real hand.',
      seconds: 8, still: 6.6,
      draw(p, t) {
        const base: P = [-3.6, -2.6], u = 11.5, a = 80 * DEG, b = -50 * DEG, q = joints(base, u, [a, b]), fall = ease(t, 0.8, 2.4), good = ease(t, 4, 5.6);
        p.floor(-4.2);
        post(p, base[0], base[1] - 0.2, -4.2);
        arm(p, good > 0 ? joints(base, u, [a, b * good]) : [q[0], q[1]], { width: 0.5 });
        const angle = b * fall, long = u * ARM[1], end: P = [q[1][0] + long * Math.cos(angle), q[1][1] + long * Math.sin(angle)];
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
      say: 'Robots do this sum many times a second, so they need not see the hand. In the game, it picks apples behind a curtain.',
      alt: 'An arm bends, then a curtain comes down in front of its hand. An apple and two cacti are painted on it. The elbow unfolds until the hidden hand is at the apple.',
      seconds: 10, still: 6.2,
      draw(p, t) {
        const back = 1 - ease(t, 9.2, 10), a1 = 90 - 25 * ease(t, 0.5, 1.7) * back, b1 = -130 + (35 * ease(t, 1.8, 2.9) + 40 * ease(t, 6.4, 8)) * back, a = a1 * DEG, b = b1 * DEG;
        const base: P = [-3, -1.4], u = 9.4, q = joints(base, u, [a, b]), down = ease(t, 3.4, 4.6) * back, top = 3.6, low = top - 7 * down;
        p.floor(-3.6);
        post(p, base[0], base[1] - 0.2, -3.6);
        arm(p, q, { width: 0.5 });
        p.disc(...q[2], 0.2, { fill: 'rose', thick: 0.05 });
        bend(p, q[0], 0, a, 0.95);
        bend(p, q[1], a, b, 0.95);
        if (down > 0.02) p.box(1.6, (top + low) / 2, 5, top - low, { fill: 'sky' });
        p.bar([-1.1, top], [4.3, top], 0.22, { fill: 'wood' });
        const apple = joints(base, u, [65 * DEG, -55 * DEG])[2];
        p.fade(ease(t, 4.6, 5) * back, () => {
          p.disc(...apple, 0.34, { fill: 'goal', thick: 0 });
          for (const at of [[3.1, 2.7], [2.6, -1.3]] as const) p.shape(spiky(at), { fill: 'danger', thick: 0 });
        });
        if (t > 5.4 && t < 9.2) {
          p.line([q[1], q[2]], 'white', { width: 0.1, dash: true });
          p.disc(...q[2], 0.2, { fill: 'rose', thick: 0.05 });
          p.label('the hand is here', q[2][0], q[2][1] - 0.4, 'signal', 'down');
          tick(p, apple[0] - 0.2, apple[1] + 1, t - 8, 0.45);
        }
        p.label(`shoulder ${num(a1)}°`, base[0], base[1] - 0.4, 'player', 'left');
        p.label(`elbow ${num(b1)}°`, q[1][0], q[1][1] + 0.35, 'signal', 'up');
      },
    },
  ],
  live: { formula: 'x = L_1 * cos(a) + L_2 * cos(a + b)', say: ({ hidden }) => (hidden ? 'You cannot see the hand, but this sum finds it.' : 'Shadow of link 1 plus shadow of link 2.') },
  won: ({ a1, b1, x1, x2 }) => `Shoulder ${num(a1)}°, elbow ${num(b1)}°: the forearm pointed to ${num(a1 + b1)}°. Shadows of ${num(100 * x1)} and ${num(100 * x2)} cm put the hand at {x:${num(100 * (x1 + x2))} cm}. You reached the apple without seeing the hand.`,
});
