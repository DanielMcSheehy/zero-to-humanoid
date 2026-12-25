import { clamp, cross, defineLesson, ease, gripper, head, limb, num, swing, tick, track } from '@lesson';
import type { Mood, P, Pen } from '@lesson';

const TABLE = -3.9, NEEDED = 16, WEIGHT = 3.7; // N: what the cork needs, and what the bottle of the game weighs
const CORK = 0.15; // height of the cork's middle when the bottle stands on the table

/** Head, body and two shoulders behind the table. */
function body(p: Pen, mood: Mood, look = 0): void {
  p.box(0, -0.4, 3.7, 5.2, { fill: 'shell', round: 0.6 });
  p.box(0, 1.45, 5.2, 0.7, { fill: 'graphite', round: 0.35 });
  head(p, 0, 3.55, 1.45, mood, look);
}
function bottle(p: Pen, lift: number, pop = 0): void {
  p.box(0, TABLE + 1.35 + lift, 1.7, 2.7, { fill: 'mint', round: 0.35 });
  p.box(0, TABLE + 2.95 + lift, 0.72, 0.9, { fill: 'mint', round: 0.12 });
  p.box(0, TABLE + 1.3 + lift, 1.7, 0.9, { fill: 'shell', round: 0.05, thick: 0 });
  p.box(0, CORK + lift + pop, 0.62, 0.95, { fill: 'wood', round: 0.12 });
}
function lamp(p: Pen, plug: number, y = TABLE): void {
  p.box(-0.1, y + 0.85, 2.7, 1.7, { fill: 'rose', round: 0.3 });
  p.line([[-0.7, y + 1.7], [-0.7, y + 2.6]], 'graphite', { width: 0.2 });
  p.disc(-0.7, y + 3, 0.62, { fill: plug > 0.2 ? 'iron' : 'brass' });
  for (const side of [-1, 1]) p.box(1.4 + plug, y + 0.85 + side * 0.24, 0.5, 0.13, { fill: 'brass', round: 0.03, thick: 0.03 });
  p.box(1.95 + plug, y + 0.85, 0.75, 0.95, { fill: 'graphite', round: 0.14 });
}
/** The working hand comes from above, or from the side for `turn` 180°. */
function worker(p: Pen, tip: P, closed = true): void {
  limb(p, [2.5, 1.45], [tip[0], tip[1] + 1.35], { link: 2.05, width: 0.6 });
  gripper(p, tip[0], tip[1] + 1.5, -Math.PI / 2, closed ? 0.55 : 0, 1.7);
}
/** The holding hand comes from the left and closes around the thing: one finger is in front of it. */
function holder(p: Pen, x: number, y: number, on: boolean): void {
  limb(p, [-2.5, 1.45], [x - 0.6, y], { link: 2.05, width: 0.6, bend: -1 });
  p.box(x - 0.25, y, 0.36, 1.15, { fill: 'graphite', round: 0.1 });
  if (on) p.box(x + 0.6, y, 1.5, 0.34, { fill: 'steel', round: 0.12 });
}
/** How hard the cork is pulled, against what it needs. */
function meter(p: Pen, force: number): void {
  const x = 5.1, low = TABLE + 0.4, unit = 0.29;
  p.box(x, low + 10 * unit, 0.8, 20 * unit + 0.3, { fill: 'shell', round: 0.25 });
  if (force > 0.2) p.box(x, low + (clamp(force, 0, 20) * unit) / 2, 0.5, clamp(force, 0, 20) * unit, { fill: 'force', round: 0.12, thick: 0 });
  p.line([[x - 0.65, low + NEEDED * unit], [x + 0.65, low + NEEDED * unit]], 'goal', { width: 0.14 });
  p.label('cork pops', x, low + NEEDED * unit + 0.1, 'goal', 'up');
}

export default defineLesson({
  symbols: {
    F: { name: 'pull', color: 'force', unit: 'N', digits: 1 },
    W: { name: 'weight', color: 'signal', unit: 'N', digits: 1 }, H: { name: 'hold', color: 'player', unit: 'N', digits: 1 },
  },
  steps: [
    {
      say: 'A robot with one hand pulls at a cork. The whole bottle comes along, and the cork stays in.',
      alt: 'A robot grips the cork of a bottle with one hand and lifts. The bottle rises from the table with its cork still in. The other hand does nothing.',
      seconds: 9, still: 5,
      draw(p, t) {
        const lift = track(t, [[0, 0], [1, 0], [3.2, 0.8], [4, 0.5], [4.6, 0.8], [5.2, 0.5], [5.8, 0.8], [7, 0.8], [8.6, 0]]);
        p.floor(TABLE);
        body(p, lift > 0.4 ? 'worried' : 'calm');
        bottle(p, lift);
        holder(p, -2.5, -1.2, false);
        worker(p, [0, CORK + lift]);
        cross(p, 3.6, 3.6, t - 3.4, 0.7);
      },
    },
    {
      say: 'A loose bottle pulls back only with its {W:weight}, 4 N, and this cork needs 16 N. A longer pull does not help.',
      alt: 'An orange arrow pulls up at the cork, a short blue one shows the weight. A meter stays far below the green mark where the cork pops.',
      seconds: 9, still: 5,
      draw(p, t) {
        const F = WEIGHT * ease(t, 0.8, 2.4) * (1 - ease(t, 7.6, 8.4)), lift = 0.8 * ease(t, 2.4, 5) * (1 - ease(t, 6.2, 7.6));
        p.floor(TABLE);
        body(p, 'worried');
        bottle(p, lift);
        holder(p, -2.5, -1.2, false);
        worker(p, [0, CORK + lift]);
        p.arrow(1.35, CORK + lift, 0, 0.42 * F, 'force', { width: 0.3 });
        p.arrow(1.35, TABLE + 2 + lift, 0, -0.42 * WEIGHT, 'signal', { width: 0.3 });
        p.label('weight 4 N', 1.6, TABLE + 1.3 + lift, 'signal', 'right');
        meter(p, F);
      },
    },
    {
      say: 'Now the other hand {H:holds}. Drag it: the harder it holds, the harder you can {F:pull} before the bottle slips up.',
      alt: 'The left hand holds the bottle with a yellow arrow down. As it gets longer, the pull on the meter grows. Past the green mark the cork pops.',
      drag: { H: { label: 'Hold', min: 0, max: 16, value: 2, step: 1, at: ({ H }) => [-2.7, -1.6 - 0.12 * H] } },
      numbers: ({ H }) => ({ H, W: WEIGHT, F: WEIGHT + H }),
      formula: 'F = W + H', twice: 'The {W:weight} stays small. Twice the {H:hold} is nearly twice the {F:pull}.',
      seconds: 8, still: 1.4,
      draw(p, t, { F, H }) {
        const out = F > NEEDED, slip = out ? 0 : 0.6 * swing(t, 4), pop = out ? 1 + 0.15 * swing(t, 2) : 0;
        p.floor(TABLE);
        body(p, out ? 'happy' : 'worried');
        bottle(p, slip, pop);
        holder(p, -0.85, -2, true);
        worker(p, [0, CORK + slip + pop]);
        p.arrow(1.35, CORK + slip + pop, 0, 0.12 * F, 'force', { width: 0.3 });
        p.arrow(1.35, TABLE + 1.6 + slip, 0, -0.12 * WEIGHT, 'signal', { width: 0.3 });
        p.arrow(-2.7, -1.6, 0, -0.12 * H, 'player', { width: 0.3 });
        meter(p, F);
        if (out) p.label('Pop!', 1.1, CORK + 1.1, 'goal', 'right');
        else if (slip > 0.25) p.label('slips up', 1.1, TABLE + 0.4, 'danger', 'right');
      },
    },
    {
      say: 'A robot with a single arm needs a clamp made for every part. A second hand is a clamp that fits them all.',
      alt: 'A single arm pulls the cork from a bottle in a steel clamp. Then a wide lamp comes, which does not fit into the clamp. A robot with two arms holds the lamp instead.',
      seconds: 11, still: 9,
      draw(p, t) {
        const jaw = 1.15, away = ease(t, 3.6, 4.6), come = ease(t, 4.2, 5.4), gone = ease(t, 6.8, 7.6), hold = ease(t, 7.6, 8.8);
        const pull = ease(t, 0.8, 1.6), pop = 1.1 * pull * (1 - ease(t, 4.8, 5.8));
        p.floor(TABLE);
        p.fade(gone, () => body(p, 'happy'));
        p.fade(1 - gone, () => {
          p.box(2.9, (1.45 + TABLE) / 2, 0.9, 1.45 - TABLE, { fill: 'mint', round: 0.2 });
          for (const side of [-1, 1]) p.box(side * jaw, TABLE + 0.75, 0.55, 1.5, { fill: 'iron', round: 0.1 });
          p.box(0, TABLE + 0.12, 2.8, 0.24, { fill: 'iron', round: 0.08 });
        });
        p.fade(1 - away, () => bottle(p, 0.24, 1.1 * pull));
        if (t > 4.2) p.fade(come, () => lamp(p, 0, TABLE + 1.5 * (1 - gone) + 1.6 * (1 - come)));
        p.fade(gone, () => holder(p, -3 + 1.7 * hold, TABLE + 0.9, hold > 0.9));
        worker(p, [0.8 * ease(t, 4, 5), CORK + 0.24 + pop + 0.9 * ease(t, 4, 5)], t < 4);
        if (t < 3.8) tick(p, 4.6, 2.9, t - 1.6, 0.7);
        if (gone < 0.5) cross(p, 4.6, 2.9, t - 5.6, 0.7);
        if (t > 8.8) tick(p, 4.6, 2.9, t - 8.8, 0.7);
      },
    },
    {
      say: 'In the game you move both hands. After the bottle comes a lamp, and its plug sits on the side. Think which way to pull.',
      alt: 'The robot looks at a lamp whose plug sticks out to the right. Both hands wait, open, in the air.',
      seconds: 9, still: 2,
      draw(p, t) {
        const sway = 0.25 * Math.sin((t / 4.5) * 2 * Math.PI);
        p.floor(TABLE);
        body(p, 'calm', Math.sin((t / 9) * 2 * Math.PI));
        lamp(p, 0);
        holder(p, -2.6, -0.9 + sway, false);
        worker(p, [3.4, -0.9 - sway], false);
        p.spot(2, TABLE + 0.85, 0.95, (t * 0.8) % 1, 'goal');
      },
    },
  ],
  live: { formula: 'F = W + H', every: 0.15, say: ({ hands, lamp }) => (hands === 2 ? `One hand holds. The ${lamp ? 'plug' : 'cork'} needs 16 N.` : hands === 1 ? `Nothing holds the ${lamp ? 'lamp' : 'bottle'}: it comes along.` : 'One hand holds, the other pulls.') },
  won: ({ most }) => `At the lamp one hand {F:pulled} with ${num(most)} N while the other held. Loose, lamp and bottle resist with about 4 N, and each plug needs 16. The second hand made the difference.`,
});
