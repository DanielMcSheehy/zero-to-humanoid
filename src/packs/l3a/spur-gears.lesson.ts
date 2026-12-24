import { cross, crate, DEG, defineLesson, during, ease, gear, meshed, mix, num, robot, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';

// As in the game: two gears with 48 teeth together, 30 cm apart, and a small motor.
const TEETH = 48, STALL = 7, FREE = 6; // N·m when it stands still, rad/s without a load
const RPM = 60 / TAU;
/** Half the torque at half the speed: here the motor gives the most power. */
const T_BEST = STALL / 2, W_BEST = FREE / 2;

/** Both gears, the arm gear straight above the motor gear. `module` is the size of a tooth; `turn` is the angle of the motor gear. */
function pair(p: Pen, x: number, y: number, module: number, teeth: number, turn: number): { arm: number; hub: P } {
  const other = TEETH - teeth, hub: P = [x, y + (TEETH / 2) * module], arm = meshed(turn, teeth, other, 90 * DEG);
  gear(p, ...hub, other, module, arm);
  gear(p, x, y, teeth, module, turn, { fill: 'player' });
  return { arm, hub };
}

/** A weight disc on the end of an arm that turns with the big gear. */
function lift(p: Pen, x: number, teeth: number, angle: number, load: { r: number; text: string }): P {
  const y = -2.5, module = 0.1, start = -50 * DEG;
  const { hub } = pair(p, x, y, module, teeth, -((angle - start) * (TEETH - teeth)) / teeth), end: P = [hub[0] + 2.75 * Math.cos(angle), hub[1] + 2.75 * Math.sin(angle)];
  p.bar(hub, end, 0.4, { fill: 'sky' });
  p.disc(...hub, 0.32, { fill: 'graphite' });
  p.disc(...end, load.r, { fill: 'iron' });
  p.text(load.text, end[0], end[1], { size: load.r * 0.62, color: 'white' });
  return end;
}

export default defineLesson({
  symbols: {
    T_arm: { name: 'arm torque', color: 'torque', unit: 'N·m', digits: 1 },
    T_motor: { name: 'motor torque', color: 'torque', unit: 'N·m', digits: 1 },
    N_arm: { name: 'arm teeth' },
    N_motor: { name: 'motor teeth' },
  },

  steps: [
    {
      say: 'Two arms, the same small motor. The left one is {T_arm:strong} but slow. The right one is {velocity:fast} but weak.',
      alt: 'Two arms with gears. The left motor has a tiny yellow gear and lifts a heavy disc slowly. The right motor has a big yellow gear: it whips up a light disc, but cannot move the heavy one.',
      seconds: 10,
      still: 8.4,
      draw(p, t) {
        const low = -50 * DEG, high = 55 * DEG, stuck = t > 5.4 && t < 9.4, quick = track(t, [[0.6, 0], [1.2, 1], [1.7, 1], [2.3, 0], [2.9, 0], [3.5, 1], [4, 1], [4.6, 0]]);
        p.floor(-4.2);
        for (const x of [-3.85, 1.9]) p.box(x, -3.55, 1.5, 1.1, { fill: 'graphite', round: 0.2 });
        lift(p, -3.85, 8, mix(low, high, ease(t, 0.6, 5) - ease(t, 8.2, 9.8)), { r: 0.85, text: '6 kg' });
        const heavy = t > 5, shake = stuck ? 0.012 * Math.sin(t * 45) : 0;
        const end = lift(p, 1.9, 24, mix(low, high, quick) + shake, heavy ? { r: 0.85, text: '6 kg' } : { r: 0.68, text: '½ kg' });
        if (stuck) cross(p, end[0] + 0.9, end[1] + 1.3, t - 6);
        p.label('strong, slow', -3.6, 3.6, 'torque');
        p.label(heavy ? 'too weak' : 'fast', 2.6, 3.6, heavy ? 'danger' : 'velocity');
      },
    },
    {
      say: 'Look at the teeth. One tooth pushes one tooth. After 8 teeth the small gear is round once, the big one only a fifth.',
      alt: 'A small yellow gear with 8 teeth turns a big one with 40 teeth. Every tooth that has passed the middle gets a dark dot, on both gears. After 8 dots the small gear is round once, the big one only a fifth.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const m = 0.2, small = 8, big = 40, x = -4.5, hub = x + 24 * m, y = -0.2, turn = -TAU * mix(0, 1, ease(t, 0.8, 5.8)), passed = Math.min(small, Math.floor((-turn / TAU) * small + 0.02));
        p.mat();
        gear(p, hub, y, big, m, meshed(turn, small, big));
        gear(p, x, y, small, m, turn, { fill: 'player' });
        // The teeth that have been through the middle, on both rims.
        for (let i = 0; i < passed; i++) {
          const a = turn + ((i + 1) / small) * TAU, b = Math.PI + ((-turn / TAU) * small - i - 0.5) * (TAU / big);
          p.disc(x + 0.8 * Math.cos(a), y + 0.8 * Math.sin(a), 0.17, { fill: 'signal', thick: 0 });
          p.disc(hub + 4 * Math.cos(b), y + 4 * Math.sin(b), 0.17, { fill: 'signal', thick: 0 });
        }
        p.spot(x + 0.8, y, 0.7, (t * 0.8) % 1, 'white');
        p.label(`${passed} teeth`, x + 0.1, y + 1.1, 'signal', 'up');
        p.label(`${passed} teeth`, hub - 1.4, y + 1.1, 'signal', 'up');
        if (t > 5.8) {
          p.label('1 turn', x + 0.1, y - 1.1, 'velocity', 'down');
          p.label('1/5 turn', hub + 1.1, y - 0.4, 'velocity', 'down');
        }
      },
    },
    {
      say: 'Where the teeth meet, both feel the same {force:push}. On the big gear it sits further out, so it {T_arm:twists} harder.',
      alt: 'The push at the teeth is one orange arrow. A short bar joins it to the middle of the small gear and a long bar to the middle of the big gear. The violet twist on the big gear is five times larger.',
      seconds: 6,
      still: 3.5,
      draw(p, t) {
        const m = 0.2, x = -4.5, y = -0.2, hub = x + 24 * m, meet = x + 0.8, k = 0.25 + 0.75 * ease(t, 0.4, 1.8) * (1 - ease(t, 5.2, 6)), turn = -0.1 * ease(t, 0.4, 1.8) * (1 - ease(t, 5.2, 6));
        p.mat();
        gear(p, hub, y, 40, m, meshed(turn, 8, 40), { mark: false });
        gear(p, x, y, 8, m, turn, { fill: 'player', mark: false });
        p.bar([x, y], [meet, y], 0.2, { fill: 'steel' });
        p.bar([hub, y], [meet, y], 0.34, { fill: 'steel' });
        p.disc(x, y, 0.26, { fill: 'graphite' });
        p.disc(hub, y, 0.4, { fill: 'graphite' });
        p.arrow(meet, y, 0, -2.6 * k, 'force', { width: 0.32 });
        p.twist(x, y, 1.3, 120 * DEG, -50 * DEG * k, 'torque', { width: 0.3 });
        p.twist(hub, y, 1.3, 60 * DEG, 250 * DEG * k, 'torque', { width: 0.3 });
        p.label('short lever', x, y - 1, 'signal', 'down');
        p.label('long lever', hub - 2.4, y - 0.1, 'signal', 'down');
        p.label('same push', meet - 0.1, y - 2.7, 'force', 'down');
      },
    },
    {
      say: 'Change the motor gear. The block keeps its size: what the arm wins in {T_arm:torque}, it loses in {velocity:speed}.',
      alt: 'Two gears and two blocks. The block of the motor stays. The block of the arm grows high and thin with a small motor gear, and low and wide with a big one.',
      seconds: 8,
      drag: { N_motor: { label: 'Motor gear teeth', min: 8, max: 24, value: 24, step: 4, at: ({ N_motor }) => [-3.3 - 0.0625 * N_motor * 0.6, -1.7] } },
      numbers: ({ N_motor }) => ({ N_arm: TEETH - N_motor, T_motor: T_BEST, T_arm: (T_BEST * (TEETH - N_motor)) / N_motor }),
      formula: 'T_arm = T_motor * N_arm / N_motor',
      twice: 'Twice as many teeth on the arm gear: twice the {T_arm:torque}, half the {velocity:speed}.',
      draw(p, t, { N_motor, N_arm, T_arm }) {
        const x0 = 0.75, y0 = -3.3, high = 0.4, wide = 1.3, w = (W_BEST * N_motor) / N_arm, m = 0.125;
        p.mat();
        pair(p, -3.3, -1.7, m, N_motor, (-t * TAU) / 8 * 1);
        p.box(x0 + 2.15, 0.2, 5.4, 9, { fill: 'white', round: 0.25 });
        const block = (bw: number, bh: number, alpha: number) => p.area([[x0, y0], [x0 + bw, y0], [x0 + bw, y0 + bh], [x0, y0 + bh]], 'torque', alpha);
        block(W_BEST * wide, T_BEST * high, 0.22);
        block(w * wide, T_arm * high, 0.75);
        p.line([[x0, 4.2], [x0, y0], [x0 + 4.4, y0]], '#8d97ad', { width: 0.06 });
        p.line([[x0, y0 + T_arm * high], [x0 + w * wide, y0 + T_arm * high]], 'torque', { width: 0.12 });
        p.line([[x0 + w * wide, y0], [x0 + w * wide, y0 + T_arm * high]], 'velocity', { width: 0.12 });
        p.label(`${num(T_arm, 1)} N·m`, x0 + 0.9, y0 + T_arm * high, 'torque', 'up');
        p.label(`${num(w * RPM)} turns a minute`, x0 + 2, y0, 'velocity', 'down');
      },
    },
    {
      say: 'Most robot joints hide gears like these. In the game, look at each load first: does it need {T_arm:torque} or {velocity:speed}?',
      alt: 'A robot lifts a crate. A round window at its shoulder shows a small gear that turns a big one.',
      seconds: 7,
      still: 3.2,
      draw(p, t) {
        const up = ease(t, 0.6, 2.8) - ease(t, 4.4, 6.4), hand: P = [mix(2.4, 2.1, up), mix(-2.3, 0.4, up)], eye: P = [-3.2, 1.2], shoulder: P = [2.1, -0.7];
        p.floor(-4);
        p.line([shoulder, [eye[0] + 1.6, eye[1] + 1.6]], 'white', { width: 0.06 });
        p.line([shoulder, [eye[0] + 1.6, eye[1] - 1.6]], 'white', { width: 0.06 });
        robot(p, 3.4, -4, { size: 6, mood: 'calm', look: -0.6, left: [hand[0] - 0.9, hand[1]] });
        crate(p, hand[0] - 1.1, hand[1] - 0.9, 1.5);
        p.disc(...eye, 2.4, { fill: 'white' });
        p.window(...eye, 2.25, () => {
          p.box(...eye, 5, 5, { fill: 'mint', thick: 0 });
          pair(p, eye[0], eye[1] - 1.5, 0.1, 12, up * 100 * DEG * 3);
        });
        p.twist(eye[0], eye[1] + 0.9, 0.95, 200 * DEG, -110 * DEG * during(t, 0.6, 6.4), 'torque', { width: 0.26 });
      },
    },
  ],

  live: {
    formula: 'T_arm = T_motor * N_arm / N_motor',
    say: ({ kg, need, time, won }) => (won ? 'Three bells in a row.' : `${num(kg, 1)} kg: more than {T_arm:${num(need)} N·m}, within ${num(time, 1)} s.`),
  },
  won: ({ lastKg, lastTeeth }) => {
    const strong = (TEETH - lastTeeth) / lastTeeth;
    return `The last one weighed ${num(lastKg, 1)} kg. ${lastTeeth} : ${TEETH - lastTeeth} teeth gave the arm ${num(strong, 1)} times the {T_arm:torque} of the motor${strong > 1.05 ? ` and divided its {velocity:speed} by the same number: enough of both` : ' and all of its {velocity:speed}: a light load needs no more'}.`;
  },
});
