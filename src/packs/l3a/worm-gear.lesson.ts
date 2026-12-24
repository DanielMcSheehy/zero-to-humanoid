import { arm, clamp, crate, cross, DEG, defineLesson, during, ease, gear, head, mix, num, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';

// The worm gear of the game, in metres: a wheel with 24 teeth and a screw with one thread.
const WHEEL = 0.12, SCREW = 0.028, TEETH = 24, RATIO = 24, PITCH = (TAU * WHEEL) / TEETH;
const THREAD = Math.atan(PITCH / (TAU * SCREW)); // about 10 degrees
const SLIP = 14 * DEG; // from here on, things slide on the thread of the game

/** A screw that lies level. One thread crest is at `crest` on the edge that touches the wheel: `side` 1 is the top, -1 the bottom. */
function screw(p: Pen, x: number, y: number, length: number, r: number, pitch: number, crest: number, side: 1 | -1): void {
  p.box(x, y, length + 1.4, r * 0.7, { fill: 'steel', round: 0.05 });
  p.box(x, y, length, r * 1.6, { fill: 'brass', round: 0.05 });
  const half = length / 2 - pitch * 0.45, first = Math.ceil((x - half - crest) / pitch);
  for (let c = crest + first * pitch; c <= x + half; c += pitch) p.bar([c, y + side * r * 0.92], [c - (side * pitch) / 2, y - side * r * 0.92], pitch * 0.4, { fill: 'player', thick: 0.04 });
  for (const end of [-1, 1]) p.box(x + (end * length) / 2, y, pitch * 0.9, r * 2.5, { fill: 'graphite', round: 0.08 });
}
/** A screw that stands upright, with threads that climb by `angle`. `lift` moves them up. */
function post(p: Pen, x: number, low: number, high: number, r: number, angle: number, lift: number): void {
  const pitch = Math.max(0.25, TAU * r * Math.tan(angle)), rise = pitch / 2;
  p.box(x, (low + high) / 2, 2 * r * 0.86, high - low, { fill: 'brass', round: 0.08 });
  for (let y = low + 0.12 + (((lift % pitch) + pitch) % pitch); y + rise < high - 0.1; y += pitch) p.bar([x - r, y], [x + r, y + rise], Math.min(0.24, pitch * 0.45), { fill: 'player', thick: 0.04 });
  for (const y of [low, high]) p.box(x, y, 2 * r + 0.5, 0.36, { fill: 'graphite', round: 0.1 });
}

/** A crate on a rope around a drum. `up` is how high it hangs. */
function hoist(p: Pen, x: number, up: number, isWorm: boolean): void {
  const R = 1.35, drum = 0.62, y = 1, turn = -up / drum;
  p.box(x, 4.1, 5, 0.7, { fill: 'graphite', round: 0.15 });
  p.box(x + 0.1, (y + 4) / 2, 0.5, 4 - y, { fill: 'graphite', round: 0.1 });
  p.line([[x - drum, y], [x - drum, -2.6 + up]], 'graphite', { width: 0.1 });
  crate(p, x - drum, -3.2 + up, 1.4);
  if (isWorm) {
    gear(p, x, y, TEETH, (2 * R) / TEETH, 90 * DEG + turn);
    const pitch = (TAU * R) / TEETH;
    screw(p, x, y + R + 0.33, 2.6, 0.33, pitch, x - turn * R + pitch / 2, -1);
  } else {
    gear(p, x, y, 40, (2 * R) / 40, 90 * DEG + turn);
    gear(p, x, y + R * 1.2, 8, (2 * R) / 40, -90 * DEG - turn * 5 + 180 * DEG / 8, { fill: 'player' });
  }
  p.disc(x, y, drum, { fill: 'wood' });
  p.disc(x, y, 0.16, { fill: 'graphite' });
}

export default defineLesson({
  symbols: {
    n_wheel: { name: 'wheel turns', color: 'velocity', digits: 2 },
    n_motor: { name: 'motor turns', color: 'velocity', digits: 1 },
    N: { name: 'ratio' },
    a: { name: 'thread angle', color: 'signal', unit: '°', times: 1 / DEG },
  },

  steps: [
    {
      say: 'Two lifts, and the {danger:power goes out}. Plain gears spin backwards. The worm gear on the right {goal:just stays}.',
      alt: 'Two hoists pull up a crate. Then the picture gets dark: the power is off. On the left, the crate falls and spins the gears. On the right, a screw drives the wheel, and the crate hangs still.',
      seconds: 9,
      still: 6.4,
      draw(p, t) {
        const off = t > 3.4, up = 2 * ease(t, 0.4, 3.2), drop = clamp(up - 0.5 * 9 * Math.max(0, t - 3.7) ** 2, 0, 3), hit = 3.7 + Math.sqrt((2 * 2) / 9);
        const again = ease(t, 8.2, 9);
        p.floor(-3.9);
        hoist(p, -2.9, drop, false);
        hoist(p, 3.1, up * (1 - again), true);
        const dark = ease(t, 3.4, 3.6) * (1 - ease(t, 8.2, 8.8));
        p.bleed(() => p.fade(0.22 * dark, () => p.box(0, 0, 40, 40, { fill: 'signal', thick: 0 })));
        p.label(off && t < 8.4 ? 'power off' : 'power on', 0.1, 4.2, off && t < 8.4 ? 'danger' : 'electric', 'down');
        if (t > hit && t < 8.4) cross(p, -0.9, -2.5, t - hit, 0.6);
        if (t > 4.6 && t < 8.4) tick(p, 4.4, -0.9, t - 4.6, 0.6);
        if (t < 8.4 && t > hit) p.spot(-3.5, -3.2, 1.6, clamp((t - hit) * 1.5), 'danger');
      },
    },
    {
      say: 'The screw is called a worm. One {n_motor:turn} pushes the wheel on by one tooth. So 24 turns bring the {n_wheel:wheel} round once.',
      alt: 'A screw turns under a toothed wheel. A marked tooth moves on by one place for every turn of the screw, and a row of dots counts the turns.',
      seconds: 9,
      still: 8,
      formula: 'n_wheel = n_motor / N',
      twice: 'Twice the {N:ratio}: half the {n_wheel:wheel turns}, and an even stronger wheel.',
      numbers(_, t) {
        const n_motor = 4 * clamp((t - 0.6) / 7.2);
        return { n_motor, n_wheel: n_motor / RATIO, N: RATIO };
      },
      draw(p, _, { n_motor }) {
        const R = 2.85, pitch = (TAU * R) / TEETH, r = (R * SCREW) / WHEEL, y = 1.75, d = n_motor * pitch, low = y - R - r;
        p.mat();
        gear(p, 0, y, TEETH, (2 * R) / TEETH, -90 * DEG + d / R, { mark: false });
        // The tooth that the screw takes along, from the place where it began.
        const at = (k: number, out: number): P => [(R + out) * Math.sin((k * pitch) / R), y - (R + out) * Math.cos((k * pitch) / R)];
        p.line([[0, y], at(0, -0.4)], 'signal', { width: 0.06, dash: true });
        p.bar([0, y], at(n_motor, -0.42), 0.2, { fill: 'velocity', thick: 0.04 });
        p.disc(0, y, 0.34, { fill: 'graphite' });
        screw(p, 0, low, 6.4, r, pitch, d + pitch / 2, 1);
        p.box(-4.75, low, 1.9, 1.9, { fill: 'graphite', round: 0.3 });
        p.at(-4.75, low, { turn: -n_motor * TAU }, () => {
          p.disc(0, 0, 0.7, { fill: 'steel', thick: 0.03 });
          p.box(0, 0.36, 0.18, 0.5, { fill: 'velocity', thick: 0 });
        });
        for (let i = 0; i < 4; i++) p.disc(-1.05 + i * 0.7, -3.65, 0.26, { fill: n_motor >= i + 0.999 ? 'velocity' : 'white', thick: 0.05 });
        p.label(`${Math.floor(n_motor + 0.001)} of 24 turns`, 0, -3.95, 'velocity', 'down');
        p.label(`${Math.floor(n_motor + 0.001)} teeth`, ...at(n_motor / 2, -1.3), 'velocity', 'up');
        p.label('motor', -4.75, low - 1, 'signal', 'down');
      },
    },
    {
      say: 'Why can the wheel not turn the screw? Unroll one round of the thread. It is a very flat {a:ramp}.',
      alt: 'A screw stands upright. One round of its thread unrolls to the right like paper and becomes a long flat ramp with an angle of ten degrees. A tooth of the wheel sits on it and does not slide.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const r = 1.15, x = -4.2, round = TAU * r, up = round * Math.tan(THREAD), k = ease(t, 0.8, 4), low = -1.6, x0 = x + r, long = Math.max(0.02, k * round);
        p.mat();
        post(p, x, -3.2, 3.2, r, THREAD, 0.5);
        const near = up * (1 - k), pitch = TAU * r * Math.tan(THREAD);
        p.line([[x - r, -3.08 + 0.5 + pitch], [x + r, -3.08 + 0.5 + 1.5 * pitch]], 'signal', { width: 0.12, alpha: 1 - 0.75 * k });
        p.shape([[x0, low - 0.35], [x0 + long, low - 0.35], [x0 + long, low + up], [x0, low + near]], { fill: 'player' });
        p.line([[x0, low + near], [x0 + long, low + up]], 'signal', { width: 0.1 });
        // A tooth of the wheel presses down on the ramp.
        p.fade(ease(t, 4.2, 4.8), () => {
          const s = 0.55 * round;
          p.at(x0 + s, low + s * Math.tan(THREAD), { turn: THREAD }, () => p.shape([[-0.62, 1.5], [-0.42, 0.05], [0.42, 0.05], [0.62, 1.5]], { fill: 'brass', round: 0.12 }));
          p.arrow(x0 + s - 0.2, low + 3.7, 0, -1.35, 'force', { width: 0.36 });
          p.label('load on a tooth', x0 + s - 0.2, low + 3.7, 'force', 'up');
          p.arc(x0, low, 3, 0, THREAD, 'signal', { width: 0.1 });
          p.label(`${num(THREAD / DEG)}°`, x0 + 1.9, low - 0.2, 'signal', 'down');
        });
        if (k > 0.05) p.measure([x0, low - 1.35], [x0 + long, low - 1.35], t > 3.6 ? 'once around the screw' : '', 'signal', { side: 'down' });
      },
    },
    {
      say: 'Tilt the {a:ramp}. As long as it is flat, rubbing holds the tooth. Make it steep, and the load {danger:spins the screw}.',
      alt: 'A ramp with a tooth on it, next to a screw with the same thread angle. Below 14 degrees the tooth stays. Above, it slides down again and again, and the threads of the screw run.',
      drag: { a: { label: 'Thread angle', min: 4 * DEG, max: 30 * DEG, value: 25 * DEG, step: DEG, at: ({ a }) => [-1.9 + 6.6 * Math.cos(a), -2.4 + 6.6 * Math.sin(a)] } },
      rule: 'A thread flatter than the slip angle carries its load with the motor off.',
      seconds: 6,
      still: 2,
      draw(p, t, { a }) {
        const x0 = -1.9, y0 = -2.4, slips = a > SLIP + 0.001, pull = slips ? 4 + 26 * (Math.sin(a) - Math.tan(SLIP) * Math.cos(a)) : 0;
        // From the top to the foot of the ramp, then again from the top.
        const way = 4.1, time = slips ? Math.sqrt((2 * way) / pull) : 1, s = slips ? 0.5 * pull * (t % (6 / Math.max(1, Math.round(6 / (time + 0.35))))) ** 2 : 0, along = 5.2 - Math.min(way, s);
        p.mat();
        post(p, -4.2, -3.2, 3.2, 0.95, a, slips ? -Math.min(way, s) : 0);
        const end: P = [x0 + 6.6 * Math.cos(a), y0 + 6.6 * Math.sin(a)], limit: P = [x0 + 7 * Math.cos(SLIP), y0 + 7 * Math.sin(SLIP)];
        p.shape([[x0, y0 - 0.5], [end[0], y0 - 0.5], end, [x0, y0]], { fill: 'player' });
        p.line([[x0, y0], limit], 'danger', { width: 0.1, dash: true });
        p.at(x0, y0, { turn: a }, () => p.shape([[along - 0.55, 1.35], [along - 0.4, 0.05], [along + 0.4, 0.05], [along + 0.55, 1.35]], { fill: 'brass', round: 0.12 }));
        p.arc(x0, y0, 2.2, 0, a, 'signal', { width: 0.12 });
        p.label(`${num(a / DEG)}°`, x0 + 1.5, y0 - 0.5, 'signal', 'down');
        p.label('slips from 14°', 3.4, y0 - 0.5, 'danger', 'down');
        p.label(slips ? 'the load drives the screw' : 'it holds', 0.9, 4.2, slips ? 'danger' : 'goal', 'down');
      },
    },
    {
      say: 'Lifts and strong robot arms {goal:hold} a load like this, with no power at all. In the game, look at the ramp before you choose a thread.',
      alt: 'A robot arm lifts a crate with a worm gear at its shoulder. Then the robot falls asleep, its motor is off, and the arm stays up.',
      seconds: 9,
      still: 6.5,
      draw(p, t) {
        const up = ease(t, 0.5, 3) - ease(t, 8, 9), angle = mix(-24, 24, up) * DEG, asleep = t > 3.8 && t < 7.8, hub: P = [-0.9, -0.1], R = 1.35, pitch = (TAU * R) / TEETH;
        const end: P = [hub[0] + 4.7 * Math.cos(angle), hub[1] + 4.7 * Math.sin(angle)];
        p.floor(-4);
        p.box(-2.3, -2.9, 4.6, 2.2, { fill: 'shell', round: 0.4 });
        p.box(-3.6, -0.9, 0.7, 3, { fill: 'graphite', round: 0.1 });
        head(p, -3.6, 1.7, 2.1, 'calm', 0.6);
        if (asleep) {
          // Eyes shut: two level lines on the dark visor.
          p.box(-3.6, 1.7, 1.75, 0.95, { fill: '#1b2036', round: 0.3, thick: 0 });
          for (const side of [-1, 1]) p.line([[-3.6 + side * 0.48 - 0.2, 1.65], [-3.6 + side * 0.48 + 0.2, 1.65]], '#8ff3ff', { width: 0.12 });
          for (let i = 0; i < 3; i++) {
            const k = (t * 0.45 + i / 3) % 1;
            p.fade(during(k, 0, 1, 0.25), () => p.text('z', -2.1 + k * 1.1, 2.6 + k * 1.5, { size: 0.4 + 0.5 * k }));
          }
        }
        p.line([end, [end[0], end[1] - 1]], 'graphite', { width: 0.1 });
        crate(p, end[0], end[1] - 1.7, 1.5);
        arm(p, [hub, end], { width: 0.5 });
        gear(p, ...hub, TEETH, (2 * R) / TEETH, -90 * DEG + angle, { mark: false });
        p.disc(...hub, 0.3, { fill: 'graphite' });
        screw(p, hub[0], hub[1] - R - 0.33, 2.6, 0.33, pitch, hub[0] + angle * R + pitch / 2, 1);
        p.label(asleep ? 'motor off: 0 watts' : 'motor on', hub[0], -2.6, asleep ? 'goal' : 'electric', 'down');
      },
    },
  ],

  live: {
    formula: 'n_wheel = n_motor / N',
    say: ({ power, off, angle, slip }) => (power ? 'Power on: the screw turns the wheel.' : off ? `Power off: can {force:he} turn a ${num(angle)}° thread?` : `This thread slips from {danger:${num(slip)}°}.`),
  },
  won: ({ angle, slip, n_motor, N }) => `Your last thread was ${num(angle)}°, flatter than its slip angle of ${num(slip)}°, so it held the giant without power. It took ${num(n_motor)} {n_motor:motor turns}, ${num(N)} for each one of the wheel.`,
});
