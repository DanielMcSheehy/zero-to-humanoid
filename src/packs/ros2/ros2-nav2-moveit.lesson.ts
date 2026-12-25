import { arm, clamp, crate, cross, defineExtra, ease, elbow, face, flag, mix, tick, wheel } from '@lesson';
import type { P, Pen } from '@lesson';
import { fromAbove, node } from './graph.ts';

/** How far the way bends to get around a crate at height `c`: past its nearer side. */
const ROOM = 2;
const bend = (c: number) => (Math.abs(c) >= ROOM ? 0 : c >= 0 ? c - ROOM : c + ROOM);
const wayY = (x: number, c: number) => bend(c) * Math.exp(-((x / 2) ** 4));

const SHOULDER: P = [-2.6, 1.2], LINK = 4.2, FLOOR = -3.6;
/** Path of the hand over a box of height `h`, from left (0) to right (1). */
const hand = (k: number, h: number): P => {
  const x = mix(-0.9, 3.7, k), top = Math.max(-2.2, FLOOR + h + 1.15);
  return [x, mix(-2.4, top, ease(x, -0.9, 0.9) * (1 - ease(x, 2.4, 3.7)))];
};
const mug = (p: Pen, x: number, y: number) => {
  p.arc(x + 0.26, y, 0.2, -1.4, 1.4, 'rose', { width: 0.1 });
  p.box(x, y, 0.5, 0.6, { fill: 'rose', round: 0.08 });
};

/** A cart with an arm, from the side. */
function helper(p: Pen, x: number, reach: P): void {
  const base: P = [x + 0.2, -1.3];
  arm(p, [base, elbow(base, reach, 1.9), reach], { width: 0.34, grip: 0.7 });
  p.box(x, -2.2, 3, 1.5, { fill: 'shell', round: 0.3 });
  face(p, x + 0.5, -2.1, 1.1);
  for (const side of [-0.95, 0.95]) wheel(p, x + side, -3.15, 0.45, -x / 0.45);
}

export default defineExtra({
  symbols: {},

  steps: [
    {
      say: 'A hospital cart must find its way, let people pass and get out of dead ends. Nav2 is a ready-made ROS 2 package that does all of this.',
      alt: 'A cart seen from above drives along a hospital corridor. A person crosses, the cart waits until the way is free and drives on to a flag.',
      seconds: 7, still: 3.4,
      draw(p, t) {
        p.mat();
        for (const y of [3.4, -2.6]) p.box(0, y, 11.4, 0.6, { fill: 'stone', round: 0.05 });
        const x = -4.4 + 3 * ease(t, 0, 2.2) + 4.9 * ease(t, 4, 6.4), y = mix(-1.5, 2.4, ease(t, 1.2, 4.6));
        fromAbove(p, x, 0.4, 0, 1.05);
        p.disc(1, y, 0.5, { fill: 'sky' });
        p.disc(1, y, 0.28, { fill: 'wood' });
        flag(p, 4.7, 0.6, 'goal');
        if (t > 2.2 && t < 4) p.label('waits', x, 1.1, 'signal', 'up');
        else if (t > 6.4) p.label('arrived', x - 0.8, 1.1, 'goal', 'up');
      },
    },
    {
      say: 'Nav2 drives. Its planner looks for a route on the map, and its controller steers along it. Move the crate and the route changes.',
      alt: 'A rover seen from above with a route to a flag. The yellow knob moves a crate, and the route bends around its nearer side.',
      drag: { c: { label: 'Place of the crate', min: -2.6, max: 2.6, value: 2.6, step: 0.2, text: (v) => (Math.abs(v) < 0.05 ? 'middle' : v > 0 ? 'up' : 'down'), at: ({ c }) => [0, c + 0.2] } },
      draw(p, t, { c }) {
        p.mat();
        for (const y of [4.3, -3.9]) p.box(0, y, 11.4, 0.6, { fill: 'stone', round: 0.05 });
        const s = clamp((t - 0.4) / 5), x = mix(-4.6, 4.3, s), at = (u: number) => wayY(u, c) + 0.2, turn = Math.atan2(at(x + 0.1) - at(x), 0.1);
        p.line(Array.from({ length: 61 }, (_, i): P => [mix(-4.6, 4.6, i / 60), at(mix(-4.6, 4.6, i / 60))]), 'goal', { width: 0.14, dash: true });
        flag(p, 4.8, 0.2, 'goal');
        crate(p, 0, c + 0.2, 1.7);
        fromAbove(p, x, at(x), turn, 0.85);
      },
    },
    {
      say: 'MoveIt 2 moves arms. It looks for a path of the joints that brings the hand to its goal and keeps the whole arm clear of what is around it.',
      alt: 'An arm carries a mug from left to right over a box. The straight way through the box is crossed out. The higher you make the box, the higher the arm goes.',
      seconds: 7, still: 3,
      drag: { h: { label: 'Height of the box', min: 0.4, max: 2.8, value: 0.8, step: 0.2, text: (v) => `${Math.round(v * 20)} cm`, at: ({ h }) => [1.7, FLOOR + h] } },
      draw(p, t, { h }) {
        p.floor(FLOOR);
        const k = ease(t, 0.6, 3.2) - ease(t, 4, 6.6), at = hand(k, h), blocked = FLOOR + h > -2.9;
        p.box(SHOULDER[0], -1.4, 1.3, 4.4, { fill: 'graphite', round: 0.2 });
        p.line(Array.from({ length: 41 }, (_, i) => hand(i / 40, h)), 'goal', { width: 0.12, dash: true });
        p.box(1.7, FLOOR + h / 2, 0.9, h, { fill: 'card', round: 0.08 });
        if (blocked) { p.line([[-0.9, -2.95], [1.25, -2.95]], 'danger', { width: 0.09, dash: true }); cross(p, 0.9, -2.95, 1, 0.26); }
        mug(p, at[0], at[1] - 0.75);
        arm(p, [SHOULDER, elbow(SHOULDER, at, LINK), at], { width: 0.5 });
        p.box(at[0], at[1] - 0.2, 0.8, 0.32, { fill: 'graphite', round: 0.08 });
      },
    },
    {
      say: 'A cart with an arm uses both. Nav2 takes it to the shelf, then MoveIt 2 brings the hand to the mug without touching the boards.',
      alt: 'A cart with an arm drives to a shelf while the Nav2 lamp is on. It stops, the MoveIt 2 lamp goes on, and the arm reaches between two boards for a mug.',
      seconds: 7, still: 5.6,
      draw(p, t) {
        p.floor(-3.6);
        const x = mix(-3.6, 0.6, ease(t, 0.4, 2.8)), k = ease(t, 3.4, 5.2), arms = t > 3.1;
        node(p, [-3.2, 4], 'Nav2', { w: 3, on: t > 0.3 && !arms ? 1 : 0 });
        node(p, [1, 4], 'MoveIt 2', { w: 3.4, on: arms ? 1 : 0 });
        p.box(5.3, -0.6, 0.3, 6, { fill: 'wood', round: 0.05 });
        for (const y of [-0.9, 1.5]) p.box(4.4, y, 1.9, 0.25, { fill: 'wood', round: 0.05 });
        mug(p, 4.3, -0.45);
        helper(p, x, [mix(x + 1.5, 3.4, k), mix(0.7, -0.35, k)]);
        tick(p, 3.3, 0.9, t - 5.3, 0.4);
      },
    },
    {
      say: 'Now try it. The rover in the example has no planner: it drives straight at each goal and gives up at a wall. You choose the points.',
      alt: 'A rover seen from above, a wall with a gap at the top, and a green bay behind it. The straight way ends at the wall. A first goal at the gap and a second one in the bay lead there.',
      seconds: 7, still: 6,
      rule: 'The example is a small copy of ROS 2 in your browser. It is not a real install.',
      draw(p, t) {
        p.mat();
        const A: P = [-4.2, -2], GAP: P = [0.7, 3], BAY: P = [4.2, -2], a = ease(t, 2, 3.8), b = ease(t, 4.2, 6);
        const at: P = b > 0 ? [mix(GAP[0], BAY[0], b), mix(GAP[1], BAY[1], b)] : [mix(A[0], GAP[0], a), mix(A[1], GAP[1], a)];
        const turn = b > 0 ? Math.atan2(BAY[1] - GAP[1], BAY[0] - GAP[0]) : Math.atan2(GAP[1] - A[1], GAP[0] - A[0]) * ease(t, 1.5, 2);
        p.box(...BAY, 1.9, 1.7, { fill: 'goal', round: 0.2, thick: 0.03 });
        p.box(0.7, -1.7, 0.5, 5.8, { fill: 'wood', round: 0.05 });
        p.line([A, [0.3, -2]], 'danger', { width: 0.09, dash: true });
        if (t > 0.6) cross(p, 0, -2, t - 0.6, 0.35);
        if (t > 1.5) p.line([A, GAP], 'goal', { width: 0.09, dash: true });
        if (t > 4) p.line([GAP, BAY], 'goal', { width: 0.09, dash: true });
        if (t > 1.5) p.label('goal 1', GAP[0], GAP[1] + 0.7, 'goal', 'up');
        if (t > 4) p.label('goal 2', BAY[0], BAY[1] - 0.8, 'goal', 'down');
        fromAbove(p, ...at, turn, 0.9);
      },
    },
  ],
});
