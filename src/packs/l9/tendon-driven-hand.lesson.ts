import { DEG, TAU, clamp, defineLesson, during, ease, mix, motor, num, robot, tick } from '@lesson';
import type { P, Pen } from '@lesson';

const RADIUS = 28, WOUND = 36; // mm, as in the game: from the middle of the wrist to the cable, and the cable that just holds the egg

const at = (x: number, y: number, r: number, a: number): [number, number] => [x + r * Math.cos(a), y + r * Math.sin(a)];
const egg = (p: Pen, x: number, y: number, size = 1, turn = 0) =>
  p.at(x, y, { turn, scale: size }, () => p.shape(Array.from({ length: 28 }, (_, i): P => [0.55 * Math.cos((i / 28) * TAU), 0.7 * Math.sin((i / 28) * TAU) + (i < 14 ? 0.12 * Math.sin((i / 28) * TAU) : 0)]), { fill: '#f7e0c2' }));
/** A drum that winds in the cable. */
function drum(p: Pen, x: number, y: number, r: number, turn: number): void {
  p.disc(x, y, r, { fill: 'brass' });
  p.line([at(x, y, r * 0.7, turn), at(x, y, r * 0.7, turn + Math.PI)], 'white', { width: r * 0.28 });
  p.disc(x, y, r * 0.22, { fill: 'graphite', thick: 0 });
}

/**
 * Forearm above, hand below, as in the game: the thumb on the left, one finger on the right.
 * `bend` in radians, below 0 to the left. `reach` in mm is the cable that the finger gets: 36 just touches the egg.
 */
function hand(p: Pen, x: number, y: number, bend: number, reach: number, wound: number, hold: boolean): void {
  const r = 1.12, open = clamp((WOUND - reach) / 40, -0.12, 0.8), second = -0.35 + 0.5 * open;
  /** From a finger part, whose joint sits at `from`, to the picture. */
  const place = (px: number, py: number, turn = 0, from: P = [0, 0]): P => [from[0] + px * Math.cos(turn) - py * Math.sin(turn), from[1] + px * Math.sin(turn) + py * Math.cos(turn)];
  const palm = (px: number, py: number) => place(px, py, bend, [x, y]), knuckle = palm(1.25, -2), a = bend + 0.02 + open, middle = place(0, -1.1, a, knuckle);
  p.box(x, y + 2.45, 2.5, 3.7, { fill: 'shell', round: 0.35 });
  p.at(x, y, { turn: bend }, () => {
    p.box(0.1, -1.35, 2.7, 1.3, { fill: 'shell', round: 0.3 });
    p.bar([-1.2, -1.7], [-1.35, -3.6], 0.42, { fill: 'shell' });
    p.box(-1.02, -3.35, 0.24, 1.1, { fill: 'mint', round: 0.1 });
    if (hold) egg(p, -0.28, -3.35, 0.95);
  });
  p.bar(knuckle, middle, 0.46, { fill: 'shell' });
  p.bar(middle, place(0, -1, a + second, middle), 0.44, { fill: 'mint' });
  p.disc(...knuckle, 0.32, { fill: 'graphite' });
  p.disc(...middle, 0.27, { fill: 'graphite' });
  p.disc(x, y, 0.62, { fill: 'graphite' });
  // From the drum down beside the wrist, through the palm, then along the inside of the finger. Slack hangs out at the wrist.
  const up: P = [x - r, y + 0.35], low = palm(-r, -0.35), out: P = [(up[0] + low[0]) / 2 - 1.9 * clamp((WOUND - reach) / 30), (up[1] + low[1]) / 2], cable: P[] = [[x - r, y + 3.3]];
  for (let i = 0; i <= 12; i++) {
    const s = i / 12, k = 1 - s;
    cable.push([k * k * up[0] + 2 * k * s * out[0] + s * s * low[0], k * k * up[1] + 2 * k * s * out[1] + s * s * low[1]]);
  }
  cable.push(palm(-r, -1.05), palm(0.75, -1.85), place(-0.24, -0.35, a, knuckle), place(-0.24, -0.85, a, knuckle), place(-0.22, -0.3, a + second, middle), place(-0.2, -0.8, a + second, middle));
  p.line(cable, 'force', { width: 0.13 });
  drum(p, x - r + 0.42, y + 3.3, 0.46, -wound / 18);
}

export default defineLesson({
  symbols: {
    g: { name: 'cable for the grip', color: 'force', unit: 'mm' },
    w: { name: 'wound in', color: 'force', unit: 'mm' },
    x: { name: 'given back', color: 'signal', unit: 'mm' },
    a: { name: 'bend', color: 'signal', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'Motors in the hand make it thick and {force:heavy}, at the far end of the arm. In the forearm, the same motors strain the {torque:shoulder} far less.',
      alt: 'Two arms stretch out from a wall. The upper one has two motors in a thick hand and sags. The lower one has them near the elbow, and its hand is slim. The violet arrow at its shoulder is much shorter.',
      seconds: 7,
      still: 4,
      draw(p, t) {
        const lift = ease(t, 0.4, 2) * (1 - ease(t, 5.8, 6.8));
        p.mat();
        p.box(-5.2, 0, 1, 8.6, { fill: 'graphite', round: 0.2 });
        for (const [y, far] of [[2.2, true], [-2.3, false]] as const) {
          const angle = mix(far ? -0.42 : -0.2, far ? -0.16 + 0.03 * Math.sin(t * 11) * lift : 0.06, lift);
          p.at(-4.4, y, { turn: angle }, () => {
            p.bar([0, 0], [3.4, 0], 0.75, { fill: 'sky' });
            p.bar([3.4, 0], [7.4, 0], far ? 0.6 : 1.05, { fill: 'shell' });
            p.disc(3.4, 0, 0.5, { fill: 'graphite' });
            if (far) p.box(8.3, 0, 1.75, 1.75, { fill: 'shell', round: 0.3 });
            else p.box(8, 0, 1, 0.8, { fill: 'shell', round: 0.2 });
            for (const side of [-1, 1]) p.bar([far ? 9.1 : 8.4, side * (far ? 0.6 : 0.28)], [far ? 9.7 : 9.6, side * (far ? 0.6 : 0.24)], far ? 0.42 : 0.2, { fill: 'mint' });
            if (!far) p.line([[5.2, 0.2], [9.3, 0.28]], 'force', { width: 0.09 });
            motor(p, far ? 7.95 : 4.4, 0, 0.34, t * 3);
            motor(p, far ? 8.75 : 5.3, 0, 0.34, t * 3);
          });
          const reach = far ? 8.35 : 4.85, [mx, my] = at(-4.4, y, reach, angle);
          p.arrow(mx, my - 0.5, 0, -1.25, 'force', { width: 0.34 });
          p.twist(-4.4, y, 1.25, angle, 0.25 * reach * lift, 'torque', { width: 0.34 });
          p.disc(-4.4, y, 0.6, { fill: 'graphite' });
        }
        p.label('motors in the hand', 1.4, 3.6, 'danger', 'up');
        p.label('motors in the forearm', -2.4, -3.9, 'goal', 'down');
      },
    },
    {
      say: 'So a {force:cable} runs through the wrist to each finger. When the motor winds it in, the finger closes. When it lets go, a spring opens it.',
      alt: 'A forearm with a drum on top of a hand. The drum turns, an orange cable tightens and a finger closes on an egg. The stand sinks away and the hand holds the egg. Then it comes back, and the finger opens.',
      seconds: 8,
      still: 3.4,
      draw(p, t) {
        const reach = WOUND * (ease(t, 0.5, 2.4) - ease(t, 5.8, 7.4)), holds = reach > WOUND - 0.5, sink = during(t, 2.7, 5.6, 0.7);
        p.floor(-4.6);
        const x = 0, y = 0.6;
        p.box(x - 0.28, y - 4.25 - 0.55 * sink, 0.9, 0.2, { fill: 'steel' });
        p.bar([x - 0.28, y - 4.4 - 0.55 * sink], [x - 0.28, -4.6], 0.24, { fill: 'steel' });
        hand(p, x, y, 0, reach, reach, true);
        const pull = holds ? 1 : 0;
        if (pull) p.arrow(x - 1.6, y + 0.9, 0, 1.3, 'force', { width: 0.32 });
        p.label(t < 0.5 || t > 7.4 ? 'motor' : t < 2.4 ? 'winds in' : t < 5.8 ? 'holds' : 'lets go', x - 1.6, y + 3.3, 'force', 'left');
        p.label(t < 2.4 ? 'finger closes' : t < 5.8 ? 'egg held' : 'spring opens it', x + 1.8, y - 2.6, t < 2.4 ? 'signal' : t < 5.8 ? 'goal' : 'signal', 'right');
      },
    },
    {
      say: 'But the cable passes beside the wrist. {a:Bend} the wrist one way, and it goes slack. The other way it pulls tight, although the motor rests.',
      alt: 'A hand under a forearm, with an orange cable along the left side of the wrist. Bent to the left the cable sags and the egg falls out. Straight, it holds. Bent to the right the cable is tight and the egg cracks.',
      seconds: 4,
      still: 2,
      drag: { a: { label: 'Wrist', min: -50 * DEG, max: 50 * DEG, value: -45 * DEG, step: 5 * DEG, at: ({ a }) => at(1.1, 0.6, 4.6, a - TAU / 4) } },
      numbers: ({ a }) => ({ w: WOUND, x: -RADIUS * a, g: WOUND + RADIUS * a }),
      formula: 'g = w - x',
      twice: 'Twice the {a:bend}: twice the cable {x:given back}. The motor must wind in just as much to keep the grip.',
      draw(p, t, { a, w, g }) {
        const x = 1.1, y = 0.6, drops = g < WOUND - 7, cracks = g > WOUND + 7;
        p.floor(-4.6);
        hand(p, x, y, a, g, w, !drops);
        if (drops) egg(p, x + 2.9 * Math.sin(a), mix(-2.2, -3.95, clamp((t % 2) * 2.2) ** 2), 0.95, 0.3);
        if (cracks) {
          const [ex, ey] = at(x, y, 3.35, a - TAU / 4 - 0.08);
          p.line([[ex - 0.4, ey + 0.35], [ex - 0.1, ey + 0.05], [ex + 0.05, ey + 0.3], [ex + 0.35, ey - 0.05]], 'danger', { width: 0.11 });
        }
        p.arc(x, y, 1.12, Math.PI, Math.PI + a, 'signal', { width: 0.2 });
        p.label(`wound in ${num(w)} mm`, x - 1.5, y + 3.3, 'force', 'left');
        p.label(Math.abs(a) < 0.03 ? 'nothing given back' : a < 0 ? `gives back ${num(-RADIUS * a)} mm` : `takes ${num(RADIUS * a)} mm more`, x - 1.7, y + 0.9, 'signal', 'left');
        p.label(drops ? 'slack: it drops' : cracks ? 'tight: it cracks' : 'just right', -2.6, -3.7, drops || cracks ? 'danger' : 'goal', 'left');
      },
    },
    {
      say: 'Inside a humanoid, a computer winds in or lets out {force:cable} while the wrist bends, so the grip stays the same. In the game, you do it.',
      alt: 'A hand bends slowly to the left and to the right with an egg in it. The drum in the forearm turns along, and the egg stays whole. A robot watches happily.',
      seconds: 8,
      still: 2,
      draw(p, t) {
        const a = -40 * DEG * Math.sin((t / 8) * TAU), x = 1.5, y = 0.6, give = -RADIUS * a;
        p.floor(-4.6);
        robot(p, -4, -4.6, { size: 5, mood: 'happy', look: 0.8 });
        hand(p, x, y, a, WOUND, WOUND + give, true);
        p.twist(x - 0.7, y + 3.3, 0.85, TAU / 4, -2.5 * Math.cos((t / 8) * TAU), 'force', { width: 0.24 });
        p.label(Math.cos((t / 8) * TAU) > 0 ? 'winds in' : 'lets out', x - 1.7, y + 3.3, 'force', 'left');
        p.label('same grip', x + 1.9, y - 2.2, 'goal', 'right');
        tick(p, -4, 2.6, t - 0.8, 0.5);
      },
    },
  ],
  live: { formula: 'g = w - x', say: ({ x }) => (x > 2 ? 'This bend makes the cable slack.' : x < -2 ? 'This bend pulls the cable tight.' : 'A straight wrist changes nothing.') },
  won: ({ left, right, more, less }) => `Bending left gave back {x:${num(left)} mm} of cable, so you wound in ${num(more)} mm. Bending right took {x:${num(right)} mm}, so you let out ${num(less)} mm. The fingers hardly felt the wrist.`,
});
