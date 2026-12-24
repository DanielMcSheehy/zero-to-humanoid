import { cross, DEG, defineLesson, during, ease, heat, mix, num, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { cog, cycloid, discAfter, LOBES, OFF, PINS, pinShare, polar, walker } from './learn-l9-gears.ts';

const RADIUS = 0.08; // metres: how far from the middle the teeth and the pins of the game carry
const BREAKS = 96 / RADIUS; // N on one tooth
const SHARING = PINS / 2;

/** The knee of plain gears in the game, 10 teeth on 30. The tooth in the middle carries `load`, 1 breaks it. */
function plainKnee(p: Pen, x: number, y: number, r: number, load: number, t: number, turn = 0): void {
  const m = r / 11, meet = y + 0.35 * r, broken = load >= 1;
  p.disc(x, y, r + 0.18, { fill: 'white' });
  p.window(x, y, r, () => {
    p.box(x, y, 2 * r, 2 * r, { fill: 'graphite', thick: 0, round: 0 });
    cog(p, x, meet + 5 * m, 10, m, -90 * DEG - turn * 3, { fill: 'player', mark: false });
    cog(p, x, meet - 15 * m, 30, m, 90 * DEG + 6 * DEG + turn, { mark: false, broken: broken ? 0 : undefined });
    // The tooth that carries: it glows, then it falls out.
    const fall = broken ? Math.min(1.2 * r, 2.2 * t * t) : 0;
    p.at(x - 1.55 * m + (broken ? 0.9 * Math.min(t, 1) : 0), meet - fall, { turn: 6 * DEG + 3 * fall }, () => {
      p.fade(Math.min(1, 3 * load), () => p.shape([[-0.97 * m, -1.1 * m], [-0.4 * m, 0.9 * m], [0.4 * m, 0.9 * m], [0.97 * m, -1.1 * m]], { fill: heat(load), thick: 0.04 }));
    });
  });
}

export default defineLesson({
  symbols: {
    i: { name: 'ratio', color: 'velocity' },
    N_lobes: { name: 'lobes', color: 'goal' },
    N_pins: { name: 'pins' },
    F: { name: 'push on a tooth', color: 'force', unit: 'N' },
    T: { name: 'shock', color: 'torque', unit: 'N·m' },
    z: { name: 'teeth that share' },
    r: { name: 'radius', color: 'signal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'Each landing sends a hard {force:blow} up the leg, into the gears of the knee. Here one single tooth takes it all, and {danger:breaks}.',
      alt: 'A robot jumps and lands on one leg. A round window shows the plain gears in its knee: one tooth glows red and breaks off, and the knee folds.',
      seconds: 7,
      still: 2.2,
      draw(p, t) {
        const fall = track(t, [[0.3, 0], [0.9, 0.35], [1.35, 1]]), broken = t > 1.75, slump = ease(t, 1.8, 2.6), back = ease(t, 6.3, 7);
        const load = t < 1.35 ? 0 : broken ? 1 : (t - 1.35) / 0.4;
        const ankle: P = [-3.5, mix(-2.2, -3.75, fall) + 1.55 * back], hip: P = [-3.7, ankle[1] + mix(2.9, 1.5, slump * (1 - back)) - 0.15 * load * (1 - slump)];
        p.floor(-4.2);
        const knee = walker(p, hip, ankle, { mood: broken && t < 6.3 ? 'dizzy' : t < 1.35 ? 'worried' : 'calm' }), eye: P = [2.6, 0.2];
        for (const side of [-1, 1]) p.line([knee, polar(2.9, 180 * DEG + side * -62 * DEG, ...eye)], 'white', { width: 0.07 });
        p.disc(...knee, 0.42, { fill: 'white' });
        p.disc(...knee, 0.3, { fill: 'graphite', thick: 0 });
        plainKnee(p, ...eye, 2.75, back > 0.5 ? 0 : Math.max(load, 0), Math.max(0, t - 1.75));
        if (load > 0 && t < 3) p.arrow(ankle[0] - 1.1, -4, 0, 2.4 * during(t, 1.36, 2.6, 0.25), 'force', { width: 0.36 });
        if (broken && t < 6.3) cross(p, 4.5, 2.5, t - 1.8, 0.6);
        p.label(broken && t < 6.3 ? 'broken' : load > 0 ? 'one tooth takes it all' : 'plain gears', 2.6, 3.3, broken || load > 0 ? 'danger' : 'signal', 'up');
      },
    },
    {
      say: 'Now a disc with 11 {goal:lobes} inside 12 pins. A cam pushes it around. It wobbles, and each {i:round} turns it back by just one lobe.',
      alt: 'A yellow cam in the middle pushes a wavy disc around inside a ring of pins. The disc rolls along the pins. After one round a green mark has moved back by one lobe.',
      seconds: 10,
      still: 8.4,
      formula: 'i = N_lobes / (N_pins - N_lobes)',
      twice: 'Twice the {N_lobes:lobes}, still one pin more: twice the {i:ratio}. One round of the knee takes twice as many rounds.',
      numbers: () => ({ i: LOBES, N_lobes: LOBES, N_pins: PINS }),
      draw(p, t) {
        const cam = TAU * track(t, [[0.8, 0], [2.4, 0.2], [6, 0.8], [7.6, 1]]), y = 0.15, r = 3.55, done = t > 7.6;
        p.mat();
        cycloid(p, 0, y, r, { cam, out: false });
        p.shape([polar(1.13 * r, 0, 0, y), polar(1.2 * r, 3 * DEG, 0, y), polar(1.2 * r, -3 * DEG, 0, y)], { fill: 'white', thick: 0 });
        p.label('start', 1.28 * r, y + 0.2, 'signal', 'up');
        p.twist(0, y, 1.55, 90 * DEG, 0.01 + Math.min(cam, 310 * DEG), 'velocity', { width: 0.26 });
        p.label(done ? 'cam: 1 round' : 'cam', 0, y + 1.7, 'velocity', 'up');
        if (done) {
          p.arc(0, y, 1.13 * r, 0, discAfter(TAU), 'goal', { width: 0.2 });
          p.label('1 lobe back', 1.2 * r, y - 1.6, 'goal', 'down');
        }
      },
    },
    {
      say: 'Posts stand in the wide holes of the disc. They let it wobble and take out only its slow {goal:turning}. That turns the knee.',
      alt: 'Six blue posts stand in the holes of the wobbling disc. The holes are wider than the posts. The posts move in a calm circle and turn a blue shin.',
      seconds: 10,
      still: 5,
      draw(p, t) {
        const cam = -2 * TAU * (ease(t, 0.5, 4.8) - ease(t, 5.2, 9.5)), turn = discAfter(cam), y = 1.15, r = 2.75;
        p.mat();
        const foot = polar(5.1, turn - 122 * DEG, 0, y);
        p.bar([0, y], foot, 1.05, { fill: 'sky' });
        p.disc(...foot, 0.62, { fill: 'graphite' });
        cycloid(p, 0, y, r, { cam, mark: false });
        for (let i = 0; i < 6; i++) p.line([polar(0.55 * r, (i / 6) * TAU + turn, 0, y), polar(0.55 * r, ((i + 1) / 6) * TAU + turn, 0, y)], 'sky', { width: 0.12 });
        p.label(`cam: ${num(Math.abs(cam) / TAU, 1)} rounds`, -3.6, 4.2, 'velocity', 'left');
        p.label(`knee: ${num(Math.abs(turn) / DEG)}°`, 3.7, 4.2, 'goal', 'right');
        p.label('shin', foot[0], foot[1] - 0.5, 'signal', 'down');
      },
    },
    {
      say: 'Raise the {T:shock}. The single tooth breaks at 96 N·m. On the disc a whole {T:half} of the pins holds against it, so each one takes little.',
      alt: 'Left plain gears, right the disc with its pins. The player raises the shock. The one tooth turns red and breaks, while six pins share the load and stay cool.',
      seconds: 4,
      still: 2,
      drag: { T: { label: 'Shock', min: 20, max: 200, value: 40, step: 4, at: ({ T }) => [0, -3.7 + 0.036 * T] } },
      numbers: ({ T }) => ({ z: SHARING, r: RADIUS, F: T / (SHARING * RADIUS) }),
      formula: 'F ~ T / (z * r)',
      twice: 'Twice as many {z:teeth that share}: half the {F:push} on each of them.',
      draw(p, t, { T, F }) {
        const one = T / RADIUS / BREAKS, cam = 40 * DEG + 0.8 * Math.sin((t / 4) * TAU), throb = 1 + 0.06 * Math.sin((t / 4) * 2 * TAU);
        p.mat();
        plainKnee(p, -3.3, 0.9, 2.2, one, 0.35 + 0.65 * ease(t, 0, 1.2));
        cycloid(p, 3.3, 0.9, 1.95, { cam, pin: (i) => (pinShare(i, cam) > 0.01 ? heat(pinShare(i, cam) * one) : 'steel'), mark: false });
        p.arc(3.3, 0.9, 1.95 * 1.13, cam + 0.12, cam + Math.PI - 0.12, 'torque', { width: 0.14 });
        // The same scale for both: 2.3 units break a tooth. Every push points at the place around which the disc turns.
        const push = 2.3 * throb, [px, py] = polar(1.95 * OFF * PINS, cam, 3.3, 0.9);
        if (one < 1) p.arrow(-3.45 - push * one, 1.67, push * one, 0, 'force', { width: 0.26 });
        for (let i = 0; i < PINS; i++) {
          const [x, y] = polar(1.95, (i / PINS) * TAU, 3.3, 0.9), k = (push * one * pinShare(i, cam)) / Math.hypot(px - x, py - y);
          p.arrow(x, y, (px - x) * k, (py - y) * k, 'force', { width: 0.2 });
        }
        p.measure([3.3, 0.9], polar(1.95, -60 * DEG, 3.3, 0.9), '8 cm', 'signal', { side: 'left' });
        p.arrow(0, -4, 0, 0.036 * T, 'torque', { width: 0.4 });
        p.label(`${num(T)} N·m`, 0, -3.7 + 0.036 * T + 0.35, 'torque', 'up');
        p.label(one >= 1 ? 'broken' : `1 tooth: ${num(T / RADIUS)} N`, -3.3, -1.9, one >= 1 ? 'danger' : 'force', 'down');
        p.label(`${SHARING} lobes: about ${num(F)} N`, 3.3, -1.9, 'force', 'down');
        if (one >= 1) cross(p, -4.9, 3, t + 0.2, 0.55);
      },
    },
    {
      say: 'Good for hips and knees of humanoids. A second disc cancels the shaking. In the game a pin is cracked: watch which {T:half} takes the {force:blow}.',
      alt: 'A robot hops on one leg. A window at its knee shows two discs on opposite sides of the cam. At each landing six pins glow a little, and nothing breaks.',
      seconds: 6,
      still: 1.9,
      draw(p, t) {
        const k = (t % 3) / 3, air = k < 0.55 ? 4 * (k / 0.55) * (1 - k / 0.55) : 0, squat = k < 0.55 ? 0 : Math.sin(((k - 0.55) / 0.45) * Math.PI), blow = k < 0.55 ? 0 : Math.exp(-(k - 0.55) * 9) * Math.min(1, (k - 0.55) * 40);
        const ankle: P = [-3.5, -3.75 + 1.5 * air], hip: P = [-3.7, ankle[1] + 2.9 - 0.9 * squat], eye: P = [2.6, 0.2], cam = 4 * squat + 30 * DEG;
        // The blow bends the knee, clockwise here, so the pins on the other side than in the step before hold against it.
        const share = (i: number) => blow * pinShare(i, cam + Math.PI);
        p.floor(-4.2);
        const knee = walker(p, hip, ankle, { mood: 'happy' });
        for (const side of [-1, 1]) p.line([knee, polar(2.9, 180 * DEG + side * -62 * DEG, ...eye)], 'white', { width: 0.07 });
        p.disc(...knee, 0.42, { fill: 'white' });
        p.disc(...knee, 0.3, { fill: 'brass', thick: 0 });
        cycloid(p, ...eye, 2.4, { cam, mark: false, twin: true, pin: (i) => (share(i) > 0.01 ? heat(1.4 * share(i)) : 'steel') });
        p.arc(...eye, 2.4 * 1.13, cam + Math.PI + 0.12, cam + TAU - 0.12, 'torque', { width: 0.16 });
        p.arrow(ankle[0] - 1.1, -4, 0, 2.4 * blow, 'force', { width: 0.36 });
        p.label(blow > 0.15 ? 'one half takes it' : 'two discs, opposite', eye[0], 3.3, blow > 0.15 ? 'goal' : 'signal', 'up');
      },
    },
  ],
  live: {
    formula: 'F ~ T / (z * r)',
    say: ({ z }) => (z > 1 ? 'The {T:violet half} of the pins takes the blow.' : 'One tooth takes each blow alone.'),
  },
  won: ({ hardest }) => `Your hardest landing was {T:${num(hardest)} N·m}. ${hardest > 96 ? 'Six lobes shared it. A single plain tooth breaks at 96 N·m.' : 'A single plain tooth breaks at 96 N·m, six lobes together at 400.'}`,
});
