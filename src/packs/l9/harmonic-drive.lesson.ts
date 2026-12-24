import { DEG, defineLesson, during, ease, mix, num, robot, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { cog, CUP, cupAfter, onCup, polar, RING, waveDrive } from './learn-l9-gears.ts';

/** A forearm with a lamp in its hand, from the elbow. The light ends at the balloon, or flies past it. */
function forearm(p: Pen, elbow: P, length: number, angle: number, balloon: P): boolean {
  const hand = polar(length, angle, ...elbow), lamp = polar(length + 0.75, angle, ...elbow);
  const far = Math.hypot(balloon[0] - elbow[0], balloon[1] - elbow[1]), aim = Math.atan2(balloon[1] - elbow[1], balloon[0] - elbow[0]);
  const lit = Math.abs(angle - aim) * far < 0.45;
  p.line([balloon, [balloon[0], -4.2]], 'steel', { width: 0.08 });
  p.line([lamp, polar(lit ? far - 0.3 : far + 0.7, angle, ...elbow)], 'energy', { width: 0.13 });
  p.disc(...balloon, 0.48, { fill: lit ? 'goal' : 'rose' });
  p.bar(elbow, hand, 0.5, { fill: 'sky' });
  p.bar(hand, lamp, 0.36, { fill: 'steel' });
  p.disc(...hand, 0.44, { fill: 'graphite' });
  return lit;
}
/** A fan on the floor. `k` from 0 to 1 is how hard it blows. */
function fan(p: Pen, x: number, top: number, t: number, k: number): void {
  p.box(x, -3.95, 1.5, 0.5, { fill: 'graphite', round: 0.2 });
  p.box(x, -3.66, 1.2, 0.16, { fill: 'mint', round: 0.08, thick: 0 });
  for (let i = 0; i < 5; i++) {
    const up = (t * 1.6 + i / 5) % 1;
    p.fade(k * (1 - up) * 0.9, () => p.disc(x + 0.25 * Math.sin(i * 2.4 + 5 * up), mix(-3.4, top - 0.6, up), 0.13 + 0.12 * up, { fill: 'white', thick: 0 }));
  }
}

export default defineLesson({
  symbols: {
    a: { name: 'arm angle', color: 'signal', unit: '°', digits: 1 },
    m: { name: 'motor angle', color: 'velocity', unit: '°' },
    N_ring: { name: 'ring teeth' },
    N_cup: { name: 'cup teeth' },
    gap: { name: 'gap', color: 'danger', unit: '°', digits: 1 },
  },
  steps: [
    {
      say: 'The motor stands still, but the wind shakes the hand. Between the teeth of plain gears there is always a {gap:gap}.',
      alt: 'A robot points a lamp at a balloon. Its elbow has two plain gears. Each gust lifts the arm until the teeth touch on the other side, and the light misses.',
      seconds: 6,
      still: 1.6,
      draw(p, t) {
        // Thin teeth: 7 degrees of play, as in the game.
        const blow = during(t, 0.8, 2.4, 0.35) + during(t, 3.6, 5.2, 0.35), elbow: P = [-0.9, 0.5], angle = mix(-3.5, 3.5, blow) * DEG, m = 0.19;
        p.floor(-4.2);
        robot(p, -4.5, -4.2, { size: 5, mood: blow > 0.5 ? 'dizzy' : 'worried', look: 1, left: [-5.5, -3.25], right: elbow });
        fan(p, 2.1, elbow[1], t, blow);
        const lit = forearm(p, elbow, 3.1, angle + 3.5 * DEG, [4.9, 0.5]);
        cog(p, ...elbow, 20, m, angle - 90 * DEG + 9 * DEG, { slim: 0.72, mark: false });
        cog(p, elbow[0], elbow[1] - 15 * m, 10, m, 90 * DEG, { slim: 0.72, fill: 'player' });
        if (blow > 0.05) p.arrow(2.1, 1, 0, 1.6 * blow, 'force', { width: 0.3 });
        p.spot(elbow[0], elbow[1] - 10 * m, 0.7, (t * 0.8) % 1, 'danger');
        p.label('gap', elbow[0] + 0.6, elbow[1] - 10 * m, 'danger', 'right');
        p.label('motor: still', elbow[0] + 1, elbow[1] - 16.5 * m, 'velocity', 'right');
        if (!lit) p.label('missed', 4.6, 2, 'danger', 'up');
      },
    },
    {
      say: 'A harmonic drive has a thin steel {signal:cup}. An oval plug presses it into a ring on two sides at once. {goal:No gap} is left.',
      alt: 'A round cup with teeth sits loose inside a ring with teeth. An oval plug goes in, the cup bends, and its teeth sit tight in the ring on the left and on the right.',
      seconds: 8,
      still: 6,
      draw(p, t) {
        const bend = ease(t, 2.2, 4) - ease(t, 7.4, 8), m = 0.19, tight = ease(t, 4, 4.4) - ease(t, 7.2, 7.4);
        p.mat();
        waveDrive(p, 0, 0.1, m, { motor: 0, cup: 0, bend, plug: ease(t, 1.7, 2.6) - ease(t, 7.6, 8) });
        for (const side of [0, 1]) p.arc(0, 0.1, 21 * m, side * Math.PI - 24 * DEG, side * Math.PI + 24 * DEG, 'goal', { width: 0.2, alpha: 0.75 * tight });
        p.label('ring', -3.4, 3.7, 'signal', 'left');
        p.label('cup', 2.2, -2.7, 'signal', 'left');
        if (t < 2 || t > 7.8) p.label('still round, still loose', 0, 1.2, 'signal', 'down');
        else p.label('oval plug', 0, 0.9, 'signal', 'up');
        if (tight > 0.5) for (const side of [-1, 1]) p.label('tight', side * 4.1, 0.1, 'goal', side < 0 ? 'left' : 'right');
      },
    },
    {
      say: 'The ring has 42 teeth, the cup only 40. So after a whole {velocity:round} of the plug, the cup has slipped back by {signal:two teeth}.',
      alt: 'The oval plug turns once around. The places where the teeth meet walk around with it. A green tooth of the cup ends two teeth behind its start.',
      seconds: 10,
      still: 8.6,
      draw(p, t) {
        const motor = TAU * track(t, [[0.8, 0], [2.4, 0.18], [6, 0.82], [7.6, 1]]), cup = cupAfter(motor), m = 0.19, done = t > 7.6;
        p.mat();
        waveDrive(p, 0, 0.1, m, { motor, cup });
        const [gx, gy] = onCup(m, { motor, cup }, 0, -1.1);
        p.disc(gx, gy + 0.1, 0.19, { fill: 'goal', thick: 0 });
        p.shape([polar(22.1 * m, 0, 0, 0.1), polar(23.6 * m, 2.6 * DEG, 0, 0.1), polar(23.6 * m, -2.6 * DEG, 0, 0.1)], { fill: 'signal', thick: 0 });
        p.label('start', 4.5, 0.4, 'signal', 'up');
        p.twist(0, 0.1, 1.6, 100 * DEG, 0.01 + Math.min(motor, 300 * DEG), 'velocity', { width: 0.26 });
        p.label(done ? '1 round' : 'plug', 0, 0.9, 'velocity', 'up');
        if (done) {
          p.arc(0, 0.1, 22.8 * m, 0, -17.2 * DEG, 'signal', { width: 0.18 });
          p.label('2 teeth back', 4.4, -1.1, 'signal', 'down');
        }
      },
    },
    {
      say: 'Turn the plug once around. The arm hangs on the cup: it creeps {a:18°} the other way, 20 times slower and much stronger.',
      alt: 'The cup carries a forearm with a lamp. The player turns the plug by its yellow knob. After a whole round the arm has risen by 18 degrees and lights up a balloon.',
      seconds: 3,
      drag: { m: { label: 'Motor angle', min: 30, max: 360, value: 60, step: 5, at: ({ m }) => polar(15 * 0.138, -m * DEG, -2.6, -0.4) } },
      numbers: ({ m }) => ({ a: ((RING - CUP) / CUP) * m, N_ring: RING, N_cup: CUP }),
      formula: 'a = (N_ring - N_cup) / N_cup * m',
      twice: 'Twice as many teeth, still two apart: half the {a:way} for each round, but twice as strong.',
      draw(p, t, { m, a }) {
        const hub: P = [-2.6, -0.4], module = 0.138, motor = -m * DEG, cup = a * DEG;
        p.mat();
        p.line([hub, [5.6, hub[1]]], 'white', { width: 0.07, dash: true });
        const lit = forearm(p, hub, 6.1, cup, polar(7.7, 18 * DEG, ...hub));
        waveDrive(p, ...hub, module, { motor, cup });
        const [gx, gy] = onCup(module, { motor, cup }, 0, -1.1);
        p.disc(hub[0] + gx, hub[1] + gy, 0.15, { fill: 'goal', thick: 0 });
        p.arc(...hub, 5.2, 0, cup, 'signal', { width: 0.12 });
        p.label(`arm ${num(a, 1)}°`, 2.4, hub[1] - 0.1, 'signal', 'down');
        p.twist(...hub, 1.35, 90 * DEG, -100 * DEG - 0.15 * Math.sin(t * TAU / 1.5), 'velocity', { width: 0.2, alpha: 0.9 });
        p.label(`motor ${num(m)}°`, -2.6, -4, 'velocity', 'down');
        if (lit) p.label('there!', 4.7, 2.7, 'goal', 'up');
      },
    },
    {
      say: 'Flat and exact: made for the elbow of a humanoid. A hard {danger:blow} makes the thin cup skip. In the game, watch the hand in the wind.',
      alt: 'A robot holds a lamp on a balloon while the wind blows, and nothing shakes. Then a heavy ball drops on the hand, the teeth in the elbow skip, and the arm hangs lower.',
      seconds: 9,
      still: 3,
      draw(p, t) {
        const blow = during(t, 0.6, 2, 0.3) + during(t, 2.8, 4.2, 0.3), elbow: P = [-0.9, 0.4], hit = 6.2, skip = ease(t, hit, hit + 0.12), after = Math.max(0, t - hit);
        const cup = -18 * DEG * skip, m = 0.085, handX = 2.1, top = 0.95;
        p.floor(-4.2);
        robot(p, -4.5, -4.2, { size: 5, mood: skip > 0.5 ? 'dizzy' : 'happy', look: 1, left: [-5.5, -3.25], right: elbow });
        if (t < 5) fan(p, handX, elbow[1], t, blow);
        else p.fade(1 - ease(t, 5, 5.4), () => fan(p, handX, elbow[1], t, 0));
        forearm(p, elbow, 3.1, cup, [4.9, 0.4]);
        if (blow > 0.05) p.arrow(handX, 0.95, 0, 1.5 * blow, 'force', { width: 0.3 });
        if (t > 5.2) p.disc(handX - 0.1 - 0.9 * after, after === 0 ? mix(4.2, top + 0.45, ((t - 5.2) / 1) ** 2) : Math.max(-3.65, top + 0.3 + 3 * after - 5.5 * after * after), 0.55, { fill: 'iron' });
        p.disc(...elbow, 2.15, { fill: 'white', thick: 0.05 });
        waveDrive(p, ...elbow, m, { motor: 0, cup });
        if (t > 5) p.label(skip > 0.5 ? 'teeth skipped' : 'hard blow', elbow[0], elbow[1] - 2.3, 'danger', 'down');
        else p.label(blow > 0.4 ? 'wind: no wobble' : 'no gap', elbow[0], elbow[1] - 2.3, 'goal', 'down');
      },
    },
  ],
  live: {
    formula: { plain: 'a = m / 20 + gap', harmonic: 'a = (N_ring - N_cup) / N_cup * m' },
    say: ({ harmonic, gap }) => (harmonic ? 'The cup sits tight: no {gap:gap}.' : gap > 1 ? 'The {gap:gap} opens: the hand jumps.' : 'The teeth touch, on one side only.'),
  },
  won: ({ harmonic, way }) => (harmonic ? `The cup sat tight in the ring on both sides, so no gust moved the hand. ${num(way, 1)} motor rounds aimed it: two teeth for each round.` : 'You beat the {gap:gap} of the plain gears. A cup pressed into the ring has none.'),
});
