import { DEG, arm, bench, clamp, cross, defineLesson, during, ease, mix, num, tick, track } from '@lesson';
import type { P, Pen, Scene } from '@lesson';
import { elbowOf, reachBody } from './l8a-serial-lesson.ts';

const L1 = 0.25, L2 = 0.22; // metres, as in the game
const PRESS = 45, MOTOR = 9; // N that click a chip in, N·m of the shoulder motor in the game
const POST = 0.22; // the post stands this far behind the middle of the board
const SOCKETS: P[] = [[0, -0.07], [0.14, -0.08], [-0.14, -0.08]];

/** The arm on its upright axles. Angles as in the game: 0 points to the viewer, the elbow counts from the first link. */
const joints = (a: number, b: number): [elbow: P, hand: P] => {
  const elbow: P = [L1 * Math.sin(a), POST - L1 * Math.cos(a)];
  return [elbow, [elbow[0] + L2 * Math.sin(a + b), elbow[1] - L2 * Math.cos(a + b)]];
};
/** Angles for a spot. `side` 1 has the elbow on the left of the picture. */
function anglesFor([x, y]: P, side: number): [number, number] {
  const far = Math.hypot(x, y - POST), b = side * Math.acos(clamp((far * far - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1));
  return [Math.atan2(x, POST - y) - Math.atan2(L2 * Math.sin(b), L1 + L2 * Math.cos(b)), b];
}

// From above: metres to the picture.
const U = 12, TOP = 0.25;
const on = ([x, y]: P): [number, number] => [U * x, U * y + TOP];
function board(p: Pen, done: number): void {
  p.box(0, U * -0.075 + TOP, U * 0.5, U * 0.17, { fill: 'shell' });
  SOCKETS.forEach((s, i) => {
    p.box(...on(s), 0.86, 0.86, { fill: i < done ? 'goal' : 'mint', round: 0.1, thick: 0.05 });
    p.box(...on(s), 0.55, 0.55, { fill: '#1b2036', round: 0.05, thick: 0 });
  });
}
function above(p: Pen, a: number, b: number): void {
  const [elbow, hand] = joints(a, b).map(on), base = on([0, POST]);
  p.disc(...base, 0.75, { fill: 'mint' });
  arm(p, [base, elbow, hand], { width: 0.62 });
  p.disc(...hand, 0.33, { fill: 'graphite' });
  p.disc(...hand, 0.15, { fill: 'steel', thick: 0 });
}

const ARM_Z = 0.3;
const upright: Scene = {
  camera: { from: [0.28, -0.85, 0.66], look: [0, 0.04, 0.2] }, mat: { size: [0.74, 0.62] },
  mjcf: bench(`<worldbody>
    <geom type="box" size=".2 .085 .013" pos="0 -.075 .013" material="sky"/><geom type="box" size=".036 .036 .006" pos="0 -.07 .032" material="mint"/>
    <geom type="cylinder" size=".07 .012" pos="0 ${POST} .012" material="graphite"/><geom type="cylinder" size=".045 .12" pos="0 ${POST} .14" material="mint"/>
    <body name="arm1" pos="0 ${POST} .28" euler="0 0 -90"><joint name="s1" axis="0 0 1"/>
      <geom type="cylinder" size=".045 .02" material="graphite"/><geom type="box" size="${L1 / 2} .028 .014" pos="${L1 / 2} 0 0" material="shell"/>
      <geom type="cylinder" size=".036 .018" pos="${L1} 0 0" material="graphite"/>
      <body name="arm2" pos="${L1} 0 .036"><joint name="s2" axis="0 0 1"/>
        <geom type="cylinder" size=".033 .018" material="sky"/><geom type="box" size="${L2 / 2} .024 .016" pos="${L2 / 2} 0 0" material="sky"/>
        <geom type="cylinder" size=".028 .022" pos="${L2} 0 0" material="graphite"/>
        <body name="rod" pos="${L2} 0 -.166"><joint name="lift" type="slide" axis="0 0 1"/>
          <geom type="cylinder" size=".008 .11" pos="0 0 .135" material="steel"/><geom type="cylinder" size=".012 .01" pos="0 0 .011" material="rubber"/>
          <geom type="box" size=".018 .018 .008" pos="0 0 -.006" material="graphite"/>
        </body></body></body></worldbody>`),
  start({ sim, viz }) {
    const s1 = sim.joint('s1'), s2 = sim.joint('s2'), lift = sim.joint('lift'), elbow = sim.body('arm2'), rod = sim.body('rod');
    const flat = reachBody(viz, 0.16), axles = [viz.line('signal', { width: 0.007, shadow: false }), viz.line('signal', { width: 0.007, shadow: false })];
    // Where the hand can go: a ring that is as flat as a table.
    flat.set((i, j, k, out) => {
      const turn = (-200 + 220 * i) * DEG, r = 0.125 + (L1 + L2 - 0.125) * j;
      out[0] = r * Math.cos(turn); out[1] = POST + r * Math.sin(turn); out[2] = ARM_Z + 0.002 * k;
    });
    const swings = viz.label('both swing flat', 'signal'), drops = viz.label('only this goes down', 'goal'), low = rod.pos.clone(), high = low.clone();
    const [a0, b0] = anglesFor(SOCKETS[0], -1);
    return (t) => {
      const off = 1 - ease(t, 4.2, 5.4), down = track(t, [[5.8, 0], [7.2, 1], [8.4, 1], [9.2, 0]]);
      s1.pos = a0 + off * 55 * DEG * Math.sin(t * 1.5 + 0.6); s2.pos = b0 + off * 45 * DEG * Math.sin(t * 2.3 + 0.4);
      lift.pos = -0.094 * down;
      for (const [k, { x, y }] of [{ x: 0, y: POST }, elbow.pos].entries()) axles[k].set(low.set(x, y, 0.2), high.set(x, y, 0.46));
      swings.visible = t < 5.4; drops.visible = !swings.visible;
      swings.at(low.set(0, POST, 0.5)); drops.at(low.set(rod.pos.x + 0.16, rod.pos.y, 0.15));
    };
  },
};

/** An arm on level axles, seen from the side, with its hand at `hand`. */
function levelArm(p: Pen, shoulder: P, hand: P, floor: number): void {
  p.box(shoulder[0], (shoulder[1] + floor) / 2, 1, shoulder[1] - floor, { fill: 'mint', round: 0.2 });
  arm(p, [shoulder, elbowOf(shoulder, hand, L1 * U, L2 * U), hand], { width: 0.55 });
  p.disc(...hand, 0.28, { fill: 'graphite' });
}
/** A board with a socket for a chip, from the side. */
function slot(p: Pen, x: number, y: number, floor: number, w = 2.6): void {
  p.box(x, (y - 0.45 + floor) / 2, w * 0.7, y - 0.45 - floor, { fill: 'shell' });
  p.box(x, y - 0.33, w, 0.3, { fill: 'sky', round: 0.06 });
  for (const side of [-1, 1]) p.box(x + side * 0.85, y, 0.26, 0.5, { fill: 'mint', round: 0.06 });
}

const FLOOR = -4;
// The tall part of the game, next to the right socket, and where the right elbow runs into it.
const TALL: P = [0.21, 0.125], HOME: P = [0.02, -0.15], GOAL = SOCKETS[1];
const right0 = anglesFor(HOME, -1), right1 = anglesFor(GOAL, -1), left1 = anglesFor(GOAL, 1);
const way = (k: number): [number, number] => [mix(right0[0], right1[0], k), mix(right0[1], right1[1], k)];
/** How far the arm gets until its first link touches the tall part. */
const TOUCH = (() => {
  for (let k = 0; k < 1; k += 0.005) {
    const [x, y] = joints(...way(k))[0], share = clamp((TALL[0] * x + (TALL[1] - POST) * (y - POST)) / L1 ** 2);
    if (Math.hypot(TALL[0] - share * x, TALL[1] - POST - share * (y - POST)) < 0.022 + 0.026) return k;
  }
  return 1;
})();

export default defineLesson({
  symbols: {
    a: { name: 'shoulder', color: 'player', unit: '°', times: 1 / DEG }, b: { name: 'elbow', color: 'player', unit: '°', times: 1 / DEG },
    F: { name: 'press', color: 'force', unit: 'N' }, T: { name: 'motor load', color: 'torque', unit: 'N\u00b7m', digits: 1 },
    r: { name: 'reach', color: 'signal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'A robot that puts chips on boards must press with {F:45 N} until they click in. This arm presses with its joints, and they give way.',
      alt: 'An upright arm lowers its hand onto a chip above a socket. It pushes and shakes, but the arm is bent back up and the chip stays out.',
      seconds: 7, still: 4.4,
      draw(p, t) {
        const push = during(t, 1.8, 6, 0.6), y = track(t, [[0.2, 1.2], [1.6, -0.77], [6, -0.77], [6.9, 1.2]]), shake = push * 0.05 * (1 + Math.sin(t * 34));
        const at = 1, shoulder: P = [-4, -0.9];
        p.floor(FLOOR);
        slot(p, at, -2.2, FLOOR, 3.4);
        for (const leg of [-0.45, -0.15, 0.15, 0.45]) p.line([[at + leg, -1.5], [at + leg, -2]], 'steel', { width: 0.12 });
        p.box(at, -1.35, 1.35, 0.6, { fill: 'rubber', round: 0.08 });
        // Where the hand was sent, and where it really is.
        p.fade(0.28 * push, () => levelArm(p, shoulder, [at, y - 0.95 * push], FLOOR));
        levelArm(p, shoulder, [at, y + shake], FLOOR);
        p.twist(...shoulder, 1.05, 200 * DEG, -140 * DEG * push, 'torque', { width: 0.26 });
        p.arrow(at + 1.4, -2.9, 0, 1.9 * push, 'force', { width: 0.3 });
        if (push > 0.5) {
          p.label(`${PRESS} N back`, at + 1.75, -1.5, 'force', 'right');
          p.label('it gives way', shoulder[0], shoulder[1] + 1.5, 'danger', 'up');
        }
        if (t < 6.4) cross(p, at + 1.6, 0.8, t - 2.6, 0.6);
      },
    },
    {
      say: 'Now the {signal:axles stand upright}, like the hinges of a door. Both joints swing flat, so a press from above cannot turn them.',
      alt: 'A SCARA in 3D. Dark lines show its two upright axles. The arm swings in a flat ring, then only a rod goes down and presses a chip into its socket.',
      seconds: 10, still: 7.6, scene: upright,
    },
    {
      say: 'The {F:press} is the same on both. On level axles the motor holds it, and more the further out it is. On upright axles the bearings hold it.',
      alt: 'Left, an upright arm presses while it reaches out, and the violet load on its motor grows. Right, a SCARA does the same and its motor load stays at zero.',
      seconds: 8, still: 5,
      formula: 'T = F * r', twice: 'Twice the {r:reach}: twice the {T:load}. With upright axles this is 0 at any reach.',
      numbers: (_, t) => {
        const r = Math.round(100 * track(t, [[0.6, 0.16], [4.2, 0.36], [6, 0.36], [7.8, 0.16]])) / 100;
        return { F: PRESS, r, T: PRESS * r };
      },
      draw(p, _, { F, r, T }) {
        const left: P = [-4.7, 0.1], post = 1.2, low = -1.5, weak = T > MOTOR;
        p.floor(FLOOR);
        for (const x of [left[0], post]) p.box(x + 3.1, (low - 0.3 + FLOOR) / 2, 2.95, low - 0.3 - FLOOR, { fill: 'shell' });
        const hand = left[0] + U * r, out = post + U * r;
        levelArm(p, left, [hand, low + 0.35], FLOOR);
        p.twist(...left, 1.05, 180 * DEG, -T * 11 * DEG, 'torque', { width: 0.26 });
        // The SCARA from the side: its links lie one above the other, and look short while they point at the viewer.
        const elbow = post + U * elbowOf([0, 0], [r, 0], L1, L2)[0];
        p.box(post, (1.2 + FLOOR) / 2, 1, 1.2 - FLOOR, { fill: 'mint', round: 0.2 });
        p.bar([out, 3], [out, low + 0.2], 0.22, { fill: 'steel' });
        p.disc(out, low + 0.3, 0.28, { fill: 'graphite' });
        p.bar([post, 1.35], [elbow, 1.35], 0.5, { fill: 'shell' });
        p.bar([elbow, 1.9], [out, 1.9], 0.5, { fill: 'sky' });
        for (const [x, y] of [[post, 0.6], [elbow, 0.8]]) p.line([[x, y], [x, y + 2.2]], 'signal', { width: 0.1, dash: true });
        for (const x of [hand, out]) p.arrow(x, low + 1.55, 0, -1.5, 'force', { width: 0.34 });
        p.label(`${F} N`, hand + 0.25, low + 1.2, 'force', 'right');
        p.measure([left[0], -3.4], [hand, -3.4], `${num(100 * r)} cm`, 'signal', { side: 'down' });
        p.label(`${num(T, 1)} N\u00b7m`, left[0] + 0.3, 1.5, 'torque', 'up');
        p.label('0 N\u00b7m', post, 3.1, 'torque', 'up');
        if (weak) p.label(`its motor has ${MOTOR}`, left[0] + 0.3, 2.4, 'danger', 'up');
      },
    },
    {
      say: 'Turn both joints. Each swings the hand on an arc, and together they reach any place in the light ring. Try to hit a {goal:socket}.',
      alt: 'A SCARA from above with a yellow knob on its elbow and one on its hand. A ring shows where the hand can go, over a board with three sockets.',
      drag: {
        a: { label: 'Shoulder', min: -75 * DEG, max: 75 * DEG, value: 60 * DEG, step: DEG, at: ({ a }) => on(joints(a, 0)[0]) },
        b: { label: 'Elbow', min: -120 * DEG, max: 120 * DEG, value: -20 * DEG, step: DEG, at: ({ a, b }) => on(joints(a, b)[1]) },
      },
      draw(p, _, { a, b }) {
        const [elbow, hand] = joints(a, b), base = on([0, POST]), far = Math.hypot(hand[0], hand[1] - POST), ring: P[] = [];
        for (let i = 0; i <= 40; i++) ring.push([base[0] + U * (L1 + L2) * Math.cos((-200 + 5.5 * i) * DEG), base[1] + U * (L1 + L2) * Math.sin((-200 + 5.5 * i) * DEG)]);
        for (let i = 40; i >= 0; i--) ring.push([base[0] + U * 0.125 * Math.cos((-200 + 5.5 * i) * DEG), base[1] + U * 0.125 * Math.sin((-200 + 5.5 * i) * DEG)]);
        p.mat();
        p.area(ring, 'white', 0.35);
        const hit = SOCKETS.findIndex((s) => Math.hypot(s[0] - hand[0], s[1] - hand[1]) < 0.014);
        board(p, 0);
        // The two arcs through the hand: around the post, and around the elbow.
        const turn = Math.atan2(hand[1] - POST, hand[0]), bend = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]);
        p.bleed(() => {
          p.arc(...base, U * far, turn - 0.5, turn + 0.5, 'player', { width: 0.1, dash: true });
          p.arc(...on(elbow), U * L2, bend - 0.8, bend + 0.8, 'white', { width: 0.1, dash: true });
        });
        above(p, a, b);
        p.label(`shoulder ${num(a / DEG)}°, elbow ${num(b / DEG)}°`, 0, -4.2, 'player', 'up');
        if (hit >= 0) p.label('right over it', on(hand)[0], on(hand)[1] - 0.5, 'goal', 'down');
      },
    },
    {
      say: 'Such arms fill boards fast, but they cannot tilt a tool. In the game, one elbow hits the tall part. Try the other.',
      alt: 'The first link of a SCARA runs into a tall part next to the socket. The elbow swings over to the other side and the hand reaches the same socket.',
      seconds: 9, still: 7.4,
      draw(p, t) {
        const k = TOUCH * (ease(t, 0.4, 2.2) - ease(t, 3.6, 4.6)), over = ease(t, 4.6, 6.6);
        const [a, b] = way(k), bump = during(t, 2.2, 3.4) * 0.8 * DEG * Math.sin(t * 36);
        p.mat();
        board(p, 0);
        if (t > 6.7) p.box(...on(GOAL), 0.86, 0.86, { fill: 'goal', round: 0.1, thick: 0.05 });
        above(p, mix(a, left1[0], over) + bump, mix(b, left1[1], over));
        p.disc(...on(TALL), 0.42, { fill: 'rose' });
        p.disc(...on(TALL), 0.27, { fill: 'rose', thick: 0.25 });
        p.label('tall part', on(TALL)[0] + 0.45, on(TALL)[1] + 0.1, t > 2.2 && t < 3.8 ? 'danger' : 'signal', 'right');
        if (t < 4) cross(p, on(TALL)[0] + 0.1, on(TALL)[1] + 1.2, t - 2.2, 0.55);
        p.label(over > 0.5 ? 'elbow on the left' : 'elbow on the right', 0, -4.2, over > 0.5 ? 'goal' : 'signal', 'up');
        tick(p, on(GOAL)[0], on(GOAL)[1] - 1.2, t - 6.7, 0.55);
      },
    },
  ],
  live: {
    say: ({ F, T, r, a, b }) => (F > 2 ? `Press {F:${num(F)} N}. Shoulder motor {T:${num(T, 1)} N\u00b7m}.`
      : `Shoulder ${num(a / DEG)}°, elbow ${num(b / DEG)}°. Hand {r:${num(100 * r)} cm} out.`),
  },
  won: ({ F, T, r }) => `The last chip clicked at {F:${num(F)} N}, {r:${num(100 * r)} cm} from the post. On level axles that is {T:${num(F * r)} N\u00b7m} for a motor that has ${MOTOR}. Yours felt {T:${num(T, 1)}}: the bearings held the rest.`,
});
