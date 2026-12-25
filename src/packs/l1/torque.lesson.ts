import { arm, bolt, crate, cross, DEG, defineLesson, during, ease, mix, num, robot, rope, sweat, swing, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

const M = 15; // units of the picture for one metre
const PULL = 60; // N, as strong as the hand in the game
const BOLT: P = [-3.9, 1.9];

/** A point on the wrench, `r` metres from the bolt. `tilt` is how far the wrench has turned. */
const on = (r: number, tilt: number): [number, number] => [BOLT[0] + r * M * Math.cos(tilt), BOLT[1] - r * M * Math.sin(tilt)];

function wrench(p: Pen, tilt: number, length = 0.55): void {
  p.box(BOLT[0], BOLT[1], 3, 3, { fill: 'mint', round: 0.4 });
  p.bar(BOLT, on(length, tilt), 0.42, { fill: 'steel' });
  p.disc(...BOLT, 0.92, { fill: 'steel' });
  bolt(p, ...BOLT, 0.56, -tilt);
}
/** The arc grows with the torque: 30 N·m is half a turn. */
const twist = (p: Pen, torque: number) => p.twist(...BOLT, 1.6, 100 * DEG, -torque * 6 * DEG, 'torque', { width: 0.32 });

export default defineLesson({
  symbols: {
    F: { name: 'pull', color: 'force', unit: 'N' },
    r: { name: 'distance', color: 'signal', unit: 'm', digits: 2 },
    T: { name: 'torque', color: 'torque', unit: 'N·m' },
  },

  steps: [
    {
      say: 'A motor moves a robot\'s arm by twisting a joint. Here a pull of 60 newtons (N) twists a bolt: too weak up close, strong enough further out.',
      alt: 'A robot pulls down on a wrench with a rope. Next to the bolt it stays stuck. At the end of the wrench the bolt turns.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const r = track(t, [[2.6, 0.13], [3.8, 0.48]]), tilt = 16 * DEG * ease(t, 4.6, 6), pull = during(t, 0.5, 2.8) + ease(t, 4.2, 4.6), [x, y] = on(r, tilt);
        const stuck = t > 0.8 && t < 2.8, tug = stuck ? 0.05 * Math.sin(t * 40) : 0, hands = -1.1 - 0.35 * ease(t, 4.6, 6) + tug, body = x + 1.35;
        p.floor(-4.2);
        wrench(p, tilt);
        rope(p, [[x, y], [x, hands - 0.6]], 0.14);
        p.disc(x, y, 0.26, { fill: 'graphite' });
        robot(p, body, -4.2, { size: 3.9, mood: stuck ? 'worried' : tilt > 0.1 ? 'happy' : 'calm', look: -0.8, left: [x, hands - 0.5], right: [x + 0.05, hands] });
        if (stuck) sweat(p, body, -0.6, t);
        p.arrow(x, y - 0.35, 0, -2 * pull, 'force', { width: 0.26 });
        if (pull > 0.5) p.label('60 N', x, y - 1.1, 'force', 'left');
        if (t > 1.2 && t < 2.8) cross(p, BOLT[0], BOLT[1] + 2.1, t - 1.2, 0.6);
        tick(p, BOLT[0], BOLT[1] + 2.1, t - 5.6, 0.6);
      },
    },
    {
      say: '{T:Torque} is how hard something is twisted. Move the {r:distance}: the pull stays the same, but the twist changes.',
      alt: 'A wrench on a bolt that needs 24 newton metres. A violet arrow around the bolt grows as the pull moves away from it.',
      drag: { r: { label: 'Distance from the bolt', min: 0.05, max: 0.5, value: 0.15, step: 0.01, unit: 'm', digits: 2, at: ({ r, T }) => on(r, tilted(T)) } },
      numbers: ({ r }) => ({ F: PULL, T: PULL * r }),
      draw(p, t, { r, T }) {
        const tilt = tilted(T), [x, y] = on(r, tilt), loose = T >= 24;
        p.mat();
        wrench(p, tilt);
        twist(p, T);
        p.arrow(x, y - 0.4, 0, -2.6 - 0.1 * Math.sin(t * 5), 'force', { width: 0.3 });
        p.label(`${PULL} N`, x, y - 1.7, 'force', 'right');
        p.measure(BOLT, on(r, tilt), `${num(r, 2)} m`, 'signal', { off: 0.8 });
        p.label(`${num(T)} N·m`, BOLT[0], BOLT[1] - 1.7, 'torque', 'down');
        p.label(loose ? 'It turns!' : 'Bolt needs 24 N·m', BOLT[0] + 0.4, BOLT[1] + 1.7, loose ? 'goal' : 'torque', 'up');
      },
    },
    {
      say: 'Only a pull {F:across} the wrench twists it. A pull along the wrench just tugs at the bolt.',
      alt: 'The pull swings from across the wrench to along it. The violet twist shrinks to nothing, then comes back.',
      seconds: 7,
      still: 2.6,
      draw(p, t) {
        const along = 90 * DEG * (ease(t, 1, 3.2) - ease(t, 4.6, 6.4)), r = 0.4, T = PULL * r * Math.cos(along), [x, y] = on(r, 0), dx = Math.sin(along) * 3, dy = -Math.cos(along) * 3;
        p.mat();
        wrench(p, 0);
        twist(p, T);
        if (along > 0.05) p.line([[x + dx, y + dy], [x, y + dy]], 'force', { width: 0.07, dash: true });
        p.arrow(x, y, 0, dy, 'force', { width: 0.3, alpha: along > 0.05 ? 0.4 : 0 });
        p.arrow(x, y, dx, dy, 'force', { width: 0.3 });
        p.disc(x, y, 0.3, { fill: 'graphite' });
        p.label(`${num(T)} N·m`, BOLT[0], BOLT[1] - 1.7, 'torque', 'down');
        p.label(along > 80 * DEG ? 'along: no twist' : along < 10 * DEG ? 'across: full twist' : 'only this part twists', x, y - 3.1, 'force', 'down');
      },
    },
    {
      say: 'Each square is 1 newton metre (N·m) of {T:torque}. The {F:pull} sets the height of the block, the {r:distance} sets its width.',
      alt: 'A block of violet squares under the wrench. Three rows for 60 newtons, one column for every 5 centimetres. Twice the distance gives twice the squares.',
      seconds: 8,
      still: 6.5,
      formula: 'F * r = T',
      twice: 'Twice the {r:distance}: twice the {T:torque}, from the same hand.',
      numbers: (_, t) => {
        const r = 0.2 + 0.05 * Math.round(4 * (ease(t, 2.4, 4.4) - ease(t, 7.2, 7.8)));
        return { F: PULL, r, T: PULL * r };
      },
      draw(p, _, { r, T }) {
        const w = 0.05 * M, h = 1, columns = Math.round(r / 0.05), [x] = on(r, 0), top = BOLT[1] - 1.15;
        p.mat();
        wrench(p, 0);
        for (let i = 0; i < columns; i++) for (let k = 0; k < 3; k++) p.box(BOLT[0] + (i + 0.5) * w, top - (k + 0.5) * h, w - 0.08, h - 0.08, { fill: 'torque', round: 0.08, thick: 0.04 });
        p.arrow(x + 0.4, top + 0.05, 0, -3 * h - 0.1, 'force', { width: 0.3 });
        p.label(`${PULL} N`, x + 0.4, top - 1.5 * h, 'force', 'right');
        p.measure(BOLT, on(r, 0), `${num(r, 2)} m`, 'signal', { off: 0.9 });
        p.label(`${num(T)} squares = ${num(T)} N·m`, BOLT[0] + (columns * w) / 2, top - 3 * h, 'torque', 'down');
      },
    },
    {
      say: 'A robot\'s shoulder feels this too: the further out it holds a box, the more {T:torque} its motor needs. In the game, too much snaps a bolt.',
      alt: 'A robot arm holds a box. As the arm stretches out, the twist that its shoulder motor must give grows.',
      seconds: 6,
      still: 3,
      draw(p, t) {
        const far = swing(t, 6), shoulder: P = [-3.2, 0.9], reach = mix(3, 7.2, far), hand: P = [shoulder[0] + reach, 0.9], r = reach / M, up = Math.sqrt(Math.max(0, 3.8 ** 2 - (reach / 2) ** 2));
        p.floor(-4);
        p.box(shoulder[0], -1.8, 1.7, 4.4, { fill: 'shell', round: 0.35 });
        rope(p, [hand, [hand[0], -0.3]], 0.14);
        crate(p, hand[0], -0.9, 1.5, '20 N');
        arm(p, [shoulder, [shoulder[0] + reach / 2, shoulder[1] + up], hand], { width: 0.56 });
        p.twist(...shoulder, 1.5, -70 * DEG, 20 * r * 24 * DEG, 'torque', { width: 0.3 });
        p.label(`${num(20 * r, 1)} N·m`, shoulder[0] - 0.8, shoulder[1] - 0.6, 'torque', 'down');
        p.arrow(hand[0], -1.7, 0, -1.3, 'force', { width: 0.26 });
        p.measure([shoulder[0], -3.4], [hand[0], -3.4], `${num(r, 2)} m`, 'signal');
      },
    },
  ],

  live: {
    formula: 'F * r = T',
    say: ({ need, left }) => (left ? `This bolt needs {T:${num(need)} N·m}.` : 'All bolts are tight.'),
  },
  won: ({ near, far }) => `The big bolt clicked ${num(far, 2)} m out. For the tiny one you held on at ${num(near, 2)} m, where a full pull gives {T:${num(PULL * near)} N·m}${near < 0.2 ? ', no more' : ', so you pulled gently'}.`,
});

/** The bolt gives way at 24 N·m. */
function tilted(torque: number): number {
  return 24 * DEG * ease(torque, 23.4, 25.5);
}
