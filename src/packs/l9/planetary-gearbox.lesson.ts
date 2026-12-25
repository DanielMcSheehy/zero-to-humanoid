import { crate, DEG, defineLesson, during, ease, mix, num, TAU, track } from '@lesson';
import type { P } from '@lesson';
import { cog, planetary, polar, walker } from './learn-l9-gears.ts';

/** As in the game: teeth, the torque of the motor in N·m, and about what the sandbag needs. */
const SUN = 18, RING = 54, MOTOR = 5, BAG = 16;

export default defineLesson({
  symbols: {
    T_leg: { name: 'leg torque', color: 'torque', unit: 'N·m', digits: 1 },
    T_motor: { name: 'motor torque', color: 'torque', unit: 'N·m', digits: 1 },
    N_ring: { name: 'ring teeth' },
    N_sun: { name: 'sun teeth', color: 'player' },
  },
  steps: [
    {
      say: 'These gearboxes are equally strong. On the left {danger:one tooth} carries everything. On the right three planets {goal:share} it, so it fits a knee.',
      alt: 'Left a small gear turns a huge one. Right a small gear turns inside three others and a ring. Both outputs turn equally slowly, and the right gearbox is much smaller.',
      seconds: 8,
      still: 4,
      draw(p, t) {
        const m = 0.084, turn = (t / 8) * TAU, big: P = [-2.75, -1], small: P = [-2.75, -1 + 45 * m], right: P = [3.15, -0.2];
        p.mat();
        cog(p, ...big, 72, m, -turn / 4);
        cog(p, ...small, 18, m, turn, { fill: 'player' });
        planetary(p, ...right, { sun: SUN, ring: RING, module: m, at: turn, carrier: turn / 4 });
        p.spot(small[0], small[1] - 9 * m, 0.5, (t * 0.8) % 1, 'danger');
        for (let i = 0; i < 3; i++) p.spot(...polar(9 * m, turn / 4 + (i * TAU) / 3, ...right), 0.5, (t * 0.8) % 1, 'goal');
        p.label('one tooth', small[0] + 0.8, small[1] - 9 * m + 0.05, 'danger', 'right');
        p.label('three share', right[0], right[1] + 2.7, 'goal', 'up');
        p.label('both: 4 rounds in, 1 out', right[0], -3.4, 'signal', 'down');
      },
    },
    {
      say: 'The ring is held. The motor turns the {player:sun} in the middle, so the planets must roll along the ring, and they take the leg with them.',
      alt: 'The yellow sun gear turns once. Three planet gears roll between it and the fixed ring. The blue arm on their axles, the leg, moves a quarter turn.',
      seconds: 10,
      still: 7.8,
      draw(p, t) {
        const m = 0.112, sun = TAU * track(t, [[0.8, 0], [2.4, 0.2], [6, 0.8], [7.6, 1]]), carrier = sun / 4 - 90 * DEG, hub: P = [-0.9, 0.9], done = t > 7.6;
        p.mat();
        const foot = polar(5, carrier, ...hub);
        p.line([hub, polar(5.2, -90 * DEG, ...hub)], 'white', { width: 0.07, dash: true });
        p.bar(hub, foot, 0.85, { fill: 'sky' });
        p.disc(...foot, 0.55, { fill: 'graphite' });
        for (const side of [-1, 1]) p.box(hub[0] + side * 3.45, hub[1], 0.6, 1.5, { fill: 'graphite' });
        planetary(p, ...hub, { sun: SUN, ring: RING, module: m, at: sun, carrier });
        p.twist(...hub, 0.72, 90 * DEG, 0.01 + Math.min(sun, 310 * DEG), 'velocity', { width: 0.18 });
        p.label('ring: held', hub[0], hub[1] + 3.4, 'signal', 'up');
        p.label(done ? 'sun: 1 round' : 'sun', 4, 3.4, 'velocity', 'up');
        p.label(done ? 'leg: ¼ round' : 'leg', foot[0], foot[1] - 0.45, 'goal', 'down');
      },
    },
    {
      say: 'Shrink the {N_sun:sun}. It must turn more often for one round of the leg, and the leg gets {T_leg:stronger}. Can it lift the sandbag?',
      alt: 'A leg with a sandbag hangs on the planets. The player drags the size of the sun gear. With a small sun the planets grow, and the leg lifts the bag until it is level.',
      seconds: 4,
      still: 2,
      drag: { N_sun: { label: 'Sun teeth', min: 12, max: 36, value: 36, step: 6, at: ({ N_sun }) => polar((N_sun / 2) * 0.1, 125 * DEG, -2.6, 0.6) } },
      numbers: ({ N_sun }) => ({ N_ring: RING, T_motor: MOTOR, T_leg: (1 + RING / N_sun) * MOTOR }),
      formula: 'T_leg = (1 + N_ring / N_sun) * T_motor',
      twice: 'A {N_sun:sun} twice as big: 2.5 times the motor instead of 4 times. The 1 is the walk around.',
      draw(p, t, { N_sun, T_leg }) {
        // It rests where the weight of the bag pulls just as hard as the leg can turn.
        const hub: P = [-2.6, 0.6], up = -Math.acos(Math.min(1, T_leg / BAG)) + 0.02 * Math.sin((t / 4) * TAU), level = T_leg >= BAG;
        p.mat();
        const foot = polar(5.6, up, ...hub);
        p.box(4.6, hub[1] - 1.25, 2, 0.16, { fill: 'goal', thick: 0 });
        p.bar(hub, foot, 0.8, { fill: 'sky' });
        p.disc(...foot, 0.5, { fill: 'graphite' });
        crate(p, foot[0] + 0.5, foot[1] - 0.15, 1.7, 'bag', up);
        planetary(p, ...hub, { sun: N_sun, ring: RING, module: 0.1, at: up * (1 + RING / N_sun), carrier: up });
        p.twist(...hub, 3.35, -100 * DEG, (T_leg / 32.5) * 200 * DEG, 'torque', { width: 0.3 });
        p.label(`leg ${num(T_leg, 1)} N·m`, hub[0] + 1.2, 4, 'torque', 'up');
        p.label(level ? 'lifted' : `needs ${BAG} N·m`, 4.2, -3.6, level ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'A {danger:free} ring spins while the leg rests. A {T_leg:held} ring makes the leg slow but strong. Locked {velocity:to the sun}, the ring makes it fast but weak.',
      alt: 'Three times the same motor. With a free ring only the ring spins. With the ring held the leg swings slowly. With the ring locked to the sun everything turns together quickly.',
      seconds: 12,
      still: 6,
      draw(p, t) {
        const part = Math.min(2, Math.floor(t / 4)), k = t - 4 * part, go = TAU * 0.75 * ease(k, 0.5, 3.3), hub: P = [0, 0.1], m = 0.088;
        // The sun always turns by the same three quarters of a round.
        const carrier = -90 * DEG + (part === 0 ? 0 : part === 1 ? go / 4 : go);
        p.mat();
        const foot = polar(4.1, carrier, ...hub);
        p.bar(hub, foot, 0.8, { fill: 'sky' });
        p.disc(...foot, 0.5, { fill: 'graphite' });
        if (part === 1) for (const side of [-1, 1]) p.box(side * 2.85, hub[1], 0.7, 1.4, { fill: 'graphite' });
        planetary(p, ...hub, { sun: SUN, ring: RING, module: m, at: go, carrier, fill: part === 0 ? 'stone' : 'steel' });
        if (part === 2) {
          // A clamp from the sun to the ring.
          p.bar(polar(0.3, go + 30 * DEG, ...hub), polar(2.55, go + 30 * DEG, ...hub), 0.34, { fill: 'player' });
        }
        p.label(['ring free', 'ring held', 'ring locked to sun'][part], -3.6, 4.1, (['danger', 'torque', 'velocity'] as const)[part], 'up');
        if (k > 0.9) p.label(['leg rests', 'slow, 4 times as strong', 'fast, but weak'][part], 3.6, -3.7, (['danger', 'torque', 'velocity'] as const)[part], 'up');
      },
    },
    {
      say: 'Many humanoids have one in each hip and knee, although a little {danger:gap} stays between the teeth. In the game, you say what the ring does.',
      alt: 'A robot stands up from a squat with a heavy pack on its back. A window at its knee shows the sun turning fast, and the planets walking slowly around it.',
      seconds: 7,
      still: 2.4,
      draw(p, t) {
        const up = ease(t, 0.8, 3) - ease(t, 4.2, 6.4), ankle: P = [-3.5, -3.75], hip: P = [-3.7, mix(-2.1, -0.75, up)], eye: P = [2.6, 0.1], leg = 95 * DEG * up;
        p.floor(-4.2);
        const knee = walker(p, hip, ankle, { mood: up > 0.95 ? 'happy' : 'calm', pack: true });
        for (const side of [-1, 1]) p.line([knee, polar(2.9, 180 * DEG + side * -62 * DEG, ...eye)], 'white', { width: 0.07 });
        p.disc(...knee, 0.42, { fill: 'white' });
        p.disc(...knee, 0.3, { fill: 'brass', thick: 0 });
        planetary(p, ...eye, { sun: SUN, ring: RING, module: 0.094, at: 4 * leg, carrier: leg });
        const meet = polar(9 * 0.094, leg, ...eye), rest = during(t, 3.1, 4.3);
        p.fade(rest, () => {
          p.spot(...meet, 0.55, (t * 0.8) % 1, 'danger');
          p.label('small gap', eye[0], 3.2, 'danger', 'up');
        });
        p.fade(during(t, 0.8, 3.2) + during(t, 4.2, 6.4), () => p.label('sun: fast', eye[0], 3.2, 'velocity', 'up'));
        p.label('leg: slow and strong', eye[0], -3, 'torque', 'down');
      },
    },
  ],
  live: {
    formula: { free: 'T_leg = 0 * T_motor', held: 'T_leg = (1 + N_ring / N_sun) * T_motor', locked: 'T_leg = 1 * T_motor' },
    say: ({ mode }) => (mode === 0 ? 'The ring gives way, so the leg gets nothing.' : mode === 1 ? 'Ring held: strong, but slow.' : 'All turn as one: fast, but weak.'),
  },
  won: ({ kick, lift }) => `The held ring turned {T_leg:5 N·m} into {T_leg:${num(lift)}} for the bags. For the ball all turned as one, and the foot flew at {velocity:${num(kick, 1)} m/s}.`,
});
