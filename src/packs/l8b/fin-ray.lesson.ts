import { DEG, cross, defineLesson, ease, mix, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { drawFin, fin, hand, plates, turnOf } from './learn-l8b-soft.ts';
import type { Ball } from './learn-l8b-soft.ts';

/** A single strip, held at the top and pushed `give` sideways in its middle: bent down to there, straight below. It keeps its length. */
function strip([x, y]: P, long: number, give: number): P[] {
  const c = long / 2, points: P[] = [[x, y]];
  for (let i = 1; i <= 20; i++) {
    const s = Math.min(1, ((i - 0.5) * long) / 20 / c), a = Math.atan((give / c) * (3 * s - 1.5 * s * s));
    x += (long / 20) * Math.sin(a); y -= (long / 20) * Math.cos(a);
    points.push([x, y]);
  }
  return points;
}
/** The same strip with a second one beside it, held at the ribs but not tied at the tip: the inner way is shorter, so its end slides out. */
function loose(root: P, long: number, deep: number, give: number): { front: P[]; back: P[]; ribs: [P, P][] } {
  const front = strip(root, long, give), back: P[] = front.map(([x, y], i) => {
    const [ax, ay] = front[Math.max(0, i - 1)], [bx, by] = front[Math.min(20, i + 1)], d = Math.hypot(bx - ax, by - ay), gap = deep * (1 - i / 20);
    return i === 0 ? [root[0] + deep, root[1]] : [x - (gap * (by - ay)) / d, y + (gap * (bx - ax)) / d];
  });
  const way = back.reduce((sum, [x, y], i) => sum + (i > 0 ? Math.hypot(x - back[i - 1][0], y - back[i - 1][1]) : 0), 0), more = Math.max(0, Math.hypot(long, deep) - way);
  const [ax, ay] = back[18], [bx, by] = back[20], d = Math.hypot(bx - ax, by - ay);
  back.push([bx + (more * (bx - ax)) / d, by + (more * (by - ay)) / d]);
  return { front, back, ribs: [3, 6, 9, 12, 15].map((i) => [front[i], back[i]]) };
}
const clampAt = (p: Pen, x: number, y: number, w: number) => p.box(x, y + 0.35, w, 0.7, { fill: 'graphite', round: 0.12 });
const push = (p: Pen, x: number, y: number, r: number) => {
  p.disc(x, y, r, { fill: 'rose' });
  p.arrow(x - r - 1.15, y, 1.1, 0, 'force', { width: 0.3 });
};
/** Arrows from the fingers into the thing they hold. */
function press(p: Pen, spots: readonly { at: P; into: P }[], length: number): void {
  for (const { at, into } of spots) p.arrow(at[0] - into[0] * (length + 0.12), at[1] - into[1] * (length + 0.12), into[0] * length, into[1] * length, 'force', { width: 0.24 });
}
function mushroom(p: Pen, x: number, y: number, r: number, bruise = 0): void {
  p.box(x, y - 1.25 * r, 0.7 * r, 1.1 * r, { fill: 'card', round: 0.15 });
  p.disc(x, y, r, { fill: 'shell' });
  if (bruise > 0) for (const side of [-1, 1]) p.disc(x + side * r * 0.78, y, 0.32 * bruise, { fill: '#8a5a3a', thick: 0 });
}
/** Two fin rays around a ball. `half` is the way from the middle to a finger that is not bent. */
const pair = (x: number, y: number, half: number, long: number, balls: readonly Ball[]) => [-1, 1].map((side) => fin([x + side * half, y], side, long, 0.375 * long, balls));

// The finger of the drag: it bends in one place only, three fifths of the way down. 1 cm is 0.55 units.
const CM = 0.6, ROOT: P = [-1.7, 4], LONG = 12 * CM, WIDE = 4.5, NARROW = 1.8, UP = 0.6;
const bent = (a: number, k: number): P => [ROOT[0] + k * UP * LONG * Math.sin(a), ROOT[1] - k * UP * LONG * Math.cos(a)];

const spotsOf = (n: number) => `${num(n)} spot${n === 1 ? '' : 's'}`;

export default defineLesson({
  symbols: {
    a: { name: 'lean', color: 'player', unit: '°', times: 1 / DEG },
    b: { name: 'bend back', color: 'goal', unit: '°', times: 1 / DEG },
    D: { name: 'gap on top', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    d: { name: 'gap at the bend', color: 'signal', unit: 'cm', times: 100, digits: 1 },
  },
  steps: [
    {
      say: 'Soft food needs fingers that wrap around it. Push a strip, and its tip {danger:runs away}. Push a fin ray, and its tip {goal:stays} and wraps the ball.',
      alt: 'Two balls push a plain strip and a triangular finger in the middle. The strip swings away. The finger caves in around its ball while its tip stays in place.',
      seconds: 9, still: 5,
      draw(p, t) {
        const give = 1.25 * (ease(t, 0.8, 3.4) - ease(t, 7.6, 8.7)), y = 0.3, r = 1.05, top = 3.3;
        p.mat();
        clampAt(p, -2.4, top, 1.6);
        p.line([[-2.4, top], [-2.4, top - 6]], 'white', { width: 0.06, dash: true });
        p.line(strip([-2.4, top], 6, give), 'mint', { width: 0.24 });
        push(p, -2.4 - r - 0.1 + give, y, r);
        const x = 3.2, ball = { x: x - r - 0.08 + give, y, r }, f = fin([x, top], 1, 6, 2.25, [ball]);
        clampAt(p, x + 1.1, top, 3);
        p.line([[x, top], [x, top - 6]], 'white', { width: 0.06, dash: true });
        drawFin(p, f);
        push(p, ball.x, y, r);
        if (t > 2.4 && t < 8) {
          p.label('tip runs away', -2.4, -3.1, 'danger', 'down');
          p.label('tip stays', x, -3.1, 'goal', 'down');
        }
      },
    },
    {
      say: 'Two strips that bend together slide past each other, like pages of a book. With their tips tied they cannot, so the end must {goal:bend back}.',
      alt: 'The same finger twice. On the left its two strips are not tied at the tip and slide past each other. On the right they are tied, and the lower half bends back towards the ball.',
      seconds: 9, still: 5,
      draw(p, t) {
        const give = 1.25 * (ease(t, 0.8, 3.6) - ease(t, 7.6, 8.7)), r = 1.05, y = 0.3, top = 3.3;
        p.mat();
        const x0 = -3.6, two = loose([x0, top], 6, 2.25, give), x1 = 2.8, ball = { x: x1 - r - 0.08 + give, y, r }, one = fin([x1, top], 1, 6, 2.25, [ball]);
        for (const x of [x0, x1]) clampAt(p, x + 1.1, top, 3);
        for (const rib of two.ribs) p.line(rib, 'iron', { width: 0.09 });
        p.line(two.back, 'iron', { width: 0.16 });
        p.line(two.front, 'mint', { width: 0.22 });
        drawFin(p, one);
        p.disc(x0 - r - 0.1 + give, y, r, { fill: 'rose' });
        p.disc(ball.x, y, r, { fill: 'rose' });
        const end = two.front.at(-1)!, slid = two.back.at(-1)!, tip = one.front.at(-1)!;
        for (const at of [end, slid]) p.disc(...at, 0.17, { fill: 'danger', thick: 0.03 });
        p.disc(...tip, 0.17, { fill: 'goal', thick: 0.03 });
        p.spot((end[0] + slid[0]) / 2, (end[1] + slid[1]) / 2, 0.7, (t * 0.8) % 1, 'danger');
        p.spot(...tip, 0.7, (t * 0.8) % 1, 'goal');
        p.label('loose: ends slide', -2.9, -3.5, 'danger', 'down');
        p.label('tied: bends back', 3.2, -3.5, 'goal', 'down');
      },
    },
    {
      say: 'Push it. A {a:lean} on top takes an even bigger {b:bend back} further down, because the two strips are closer together there.',
      alt: 'A finger with a yellow knob in the middle. Pushing the knob makes the upper part lean away and the lower part bend back, so that the tip stays on a dashed line.',
      seconds: 4, still: 2,
      drag: { a: { label: 'Lean', min: 0, max: 16 * DEG, value: 3 * DEG, step: DEG, at: ({ a }) => bent(a, 1) } },
      numbers: ({ a }) => ({ D: WIDE / 100, d: NARROW / 100, b: (a * WIDE) / NARROW }),
      formula: 'b = a * D / d',
      twice: 'Twice the {a:lean}: twice the {b:bend back}. A deeper push wraps the finger tighter.',
      draw(p, t, { a, b }) {
        const knee = bent(a, 1), out = b - a, low = (1 - UP) * LONG, tip: P = [knee[0] - low * Math.sin(out), knee[1] - low * Math.cos(out)];
        const back0: P = [ROOT[0] + WIDE * CM, ROOT[1]], back: P = [knee[0] + NARROW * CM * Math.cos(out / 2), knee[1] - NARROW * CM * Math.sin(out / 2)];
        p.mat();
        clampAt(p, ROOT[0] + (WIDE * CM) / 2, ROOT[1], WIDE * CM + 0.7);
        p.line([ROOT, [ROOT[0], ROOT[1] - LONG]], 'white', { width: 0.07, dash: true });
        // Where the upper part points.
        if (a > 0) {
          p.line([knee, [knee[0] + 2.3 * Math.sin(a), knee[1] - 2.3 * Math.cos(a)]], 'player', { width: 0.07, dash: true });
          p.arc(...ROOT, 1.9, -Math.PI / 2, -Math.PI / 2 + a, 'player', { width: 0.2 });
          p.arc(...knee, 1.7, -Math.PI / 2 + a - b, -Math.PI / 2 + a, 'goal', { width: 0.2 });
        }
        for (const k of [1, 2]) {
          const from = bent(a, k / 3), far: P = [mix(back0[0], back[0], k / 3), mix(back0[1], back[1], k / 3)];
          p.line([from, far], 'iron', { width: 0.1 });
        }
        p.line([[(knee[0] + tip[0]) / 2, (knee[1] + tip[1]) / 2], [(back[0] + tip[0]) / 2, (back[1] + tip[1]) / 2]], 'iron', { width: 0.1 });
        p.line([knee, back], 'signal', { width: 0.12 });
        p.line([back0, back, tip], 'iron', { width: 0.18 });
        p.line([ROOT, knee, tip], 'mint', { width: 0.26 });
        const beat = 0.15 * Math.sin((t / 4) * Math.PI * 4);
        p.arrow(knee[0] - 2.1 + beat, knee[1], 1.5, 0, 'force', { width: 0.34 });
        p.disc(...tip, 0.16, { fill: 'goal', thick: 0.03 });
        p.measure(ROOT, back0, `${num(WIDE, 1)} cm`, 'signal', { off: -0.5, side: 'down' });
        p.label(`${num(NARROW, 1)} cm`, back[0] + 0.1, back[1], 'signal', 'right');
        p.label(`lean ${num(a / DEG)}°`, ROOT[0] - 0.3, ROOT[1] - 1.4, 'player', 'left');
        p.label(`bend back ${num(b / DEG)}°`, ROOT[0] + 1.3, ROOT[1] - LONG + 0.3, 'goal', 'right');
      },
    },
    {
      say: 'Flat plates press a round cap at two spots, which leaves a {danger:bruise}. Fin rays share the same squeeze over many spots, so each gets little.',
      alt: 'Two hands squeeze a mushroom equally hard. The flat plates touch it at two spots with long arrows and leave brown bruises. The fin rays bend around it with many short arrows.',
      seconds: 9, still: 5,
      draw(p, t) {
        const shut = ease(t, 0.6, 2.8) - ease(t, 7.9, 8.8), hard = ease(t, 2.4, 3.4) - ease(t, 7.6, 8), r = 1.05, y = -0.9, top = 1.8;
        p.floor(-3.3);
        for (const side of [-1, 1]) {
          const x = side * 2.95;
          p.box(x, -3, 2.2, 0.5, { fill: 'wood' });
        }
        const flat = mix(1.7, r + 0.14, shut);
        hand(p, -2.95, top, 4, hard > 0.5 ? 'worried' : 'calm');
        plates(p, -2.95, top, flat - 0.14, 3.5);
        mushroom(p, -2.95, y, r, ease(t, 3.2, 3.8));
        if (hard > 0.1) press(p, [-1, 1].map((s) => ({ at: [-2.95 + s * r, y], into: [-s, 0] })), 1.3 * hard);
        const fins = pair(2.95, top, mix(1.2, 0.35, shut), 4, [{ x: 2.95, y, r }]), spots = fins.flatMap((f) => f.spots);
        hand(p, 2.95, top, 5.7, hard > 0.5 ? 'happy' : 'calm');
        mushroom(p, 2.95, y, r);
        for (const f of fins) drawFin(p, f);
        if (hard > 0.1) press(p, spots, (2.6 / spots.length) * hard);
        if (hard > 0.6) {
          p.label('2 spots', -2.95, -3.9, 'danger', 'down');
          p.label(`${spots.length} spots`, 2.95, -3.9, 'goal', 'down');
        }
      },
    },
    {
      say: 'They suit {goal:soft food} of any size, but {danger:heavy iron} makes them give way. In the game, watch how many spots touch.',
      alt: 'The same fingers pick up a big tomato, then a small egg. Then they grab a heavy iron block. They cannot press hard enough and it slides out.',
      seconds: 10.5, still: 2.6,
      draw(p, t) {
        const [i, s] = turnOf(t, 3.5, 3), down = ease(s, 0.1, 0.8), shut = ease(s, 0.8, 1.5) - (i === 2 ? 0 : ease(s, 3.2, 3.5)), up = ease(s, 1.6, 2.5) - (i === 2 ? 0 : ease(s, 2.7, 3.2)), floor = -3.6;
        const r = [1.45, 0.85, 1.1][i], long = 5, lift = 1.3 * up, top = floor + 5.2 + mix(1.6, 0, down) + lift;
        // The block goes up a little, then slides out.
        const y = floor + 1.05 + r + (i === 2 ? track(s, [[1.6, 0], [2, 0.7], [2.4, 0]]) : lift), half = mix(r + 0.4, r * (i === 2 ? 1 : 0.4), shut);
        const balls: Ball[] = i === 2 ? [] : [{ x: 0, y, r }];
        p.floor(floor);
        p.box(0, floor + 0.5, 1.5, 1, { fill: 'wood' });
        hand(p, 0, top, 7.6, i === 2 && s > 2 ? 'worried' : up > 0.5 ? 'happy' : 'calm');
        if (i === 0) {
          p.disc(0, y, r, { fill: '#e0573f' });
          for (const a of [-0.5, 0, 0.5]) p.line([[0, y + r * 0.9], [a, y + r * 0.9 + 0.3]], '#3f8f52', { width: 0.16 });
        } else if (i === 1) p.disc(0, y, r, { fill: '#f3dcc0' });
        else {
          p.box(0, y, 2 * r, 2 * r, { fill: 'iron' });
          p.text('10 kg', 0, y, { size: 0.62, color: 'white' });
        }
        for (const f of pair(0, top, half + 0.08, long, balls)) drawFin(p, f);
        p.label(['tomato', 'egg', 'iron'][i], 0, floor - 0.3, i === 2 ? 'danger' : 'goal', 'down');
        if (i === 2) cross(p, 4.2, 0, s - 2.1, 0.6);
        else tick(p, 4.2, 0, s - 2.1, 0.6);
      },
    },
  ],
  live: {
    say: ({ fins, n, b }) => (n === 0 ? (fins ? 'Nothing touches: the fingers are straight.' : 'Stiff plates never bend.') : fins ? `{b:Bent back ${num(b / DEG)}°}: {signal:${spotsOf(n)}} for it.` : `Stiff plates: only {danger:${spotsOf(n)}} for it all.`),
    every: 0.25,
  },
  won: ({ most, bend }) => `The caps pushed the middle, so the tips {b:bent back up to ${num(bend / DEG)}°} around them. The squeeze was shared: no spot felt more than {force:${num(most, 1)} N}, and 6.5 N bruises.`,
});
