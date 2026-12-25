import { along, battery, clamp, defineLesson, during, ease, mix, motor, num, robot, rover, wire } from '@lesson';
import type { P, Pen } from '@lesson';
import { burst, flash, lever, ran } from './learn-l4-drive.ts';

const CELL = 12;
// The H: a battery on the left, plus on top, two legs with a switch above and one below the motor.
const MID = 1, LEG = 2.6, TOP = 4, LOW = -4, CELL_X = -4.9, UP = 2.05, SWITCH = 1.5;
interface Switches { tl: number; tr: number; bl: number; br: number }

/** The way of the current from plus to minus: in at one side of the motor (-1 left, 1 right), out at the other. */
const through = (side: number): P[] => [[CELL_X, 0], [CELL_X, TOP], [side * LEG, TOP], [side * LEG, 0], [-side * LEG, 0], [-side * LEG, LOW], [CELL_X, LOW], [CELL_X, 0]];

function bridge(p: Pen, on: Switches): void {
  const { tl, tr, bl, br } = on;
  p.line([[CELL_X, 0], [CELL_X, TOP], [LEG, TOP], [LEG, UP + SWITCH / 2]], 'graphite', { width: 0.24 });
  p.line([[CELL_X, 0], [CELL_X, LOW], [LEG, LOW], [LEG, -UP - SWITCH / 2]], 'graphite', { width: 0.24 });
  p.line([[-LEG, TOP], [-LEG, UP + SWITCH / 2]], 'graphite', { width: 0.24 });
  p.line([[-LEG, LOW], [-LEG, -UP - SWITCH / 2]], 'graphite', { width: 0.24 });
  for (const s of [-1, 1]) p.line([[s * LEG, UP - SWITCH / 2], [s * LEG, -UP + SWITCH / 2]], 'graphite', { width: 0.24 });
  p.line([[-LEG, 0], [LEG, 0]], 'graphite', { width: 0.24 });
  lever(p, -LEG, UP, SWITCH, tl, { out: -1 });
  lever(p, LEG, UP, SWITCH, tr);
  lever(p, -LEG, -UP, SWITCH, bl, { out: -1 });
  lever(p, LEG, -UP, SWITCH, br);
}
/** Beads of current along a way, over the switches that let them through. */
function beads(p: Pen, way: P[], flow: number): void {
  for (let i = 0; i < 18; i++) p.disc(...along(way, (flow + i / 18) % 1), 0.23, { fill: 'electric', thick: 0 });
}

export default defineLesson({
  symbols: {
    U: { name: 'motor voltage', sign: 'V', color: 'electric', unit: 'V' },
    V_l: { name: 'left end', color: 'signal', unit: 'V', sign: 'V_left' },
    V_r: { name: 'right end', color: 'signal', unit: 'V', sign: 'V_right' },
  },
  steps: [
    {
      say: 'To drive backwards, a robot must reverse its motor. Turning the battery round does that, but nobody sits inside a robot to turn it.',
      alt: 'A robot holds a battery against the two wires of a motor. It turns the battery upside down, and the motor and the cart above it go the other way.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const flip = ease(t, 3, 4), touch = 1 - during(t, 2.6, 4.4, 0.4), speed = (s: number) => during(s, 0.2, 2.9, 0.3) - during(s, 4.2, 8, 0.3), way = Math.sign(speed(t)), turn = ran((s) => 4 * speed(s), t);
        const at: P = [mix(-0.9, -0.1, touch), -1.1];
        p.floor(-4.2);
        for (const s of [-1, 1]) p.line([[4, -1 + s * 0.5], [1.9, -1 + s * 0.5], [1.9, -1.1 + s * 1.15], [at[0] + 0.1, -1.1 + s * 1.15]], touch > 0.9 ? 'electric' : 'graphite', { width: 0.2 });
        motor(p, 4.1, -1, 1.35, -turn);
        if (Math.abs(way) > 0) p.twist(4.1, -1, 1.95, way > 0 ? 2.4 : 0.75, -way * 1.7, 'velocity', { width: 0.32, alpha: Math.abs(speed(t)) });
        robot(p, -3.1, -4.2, { size: 7.4, look: 0.9, mood: flip > 0 && flip < 1 ? 'worried' : 'calm', right: [at[0] - 0.4, at[1]], left: [-4.9, -2.6] });
        p.at(...at, { turn: Math.PI * flip }, () => battery(p, 0, 0, { size: 1.9 }));
        p.label(way > 0 ? 'this way' : way < 0 ? 'and back' : 'turn it round', 4, 1.3, way === 0 ? 'signal' : 'velocity', 'up');
      },
    },
    {
      say: 'Four switches can do it. Close two on a {U:diagonal}, and current enters the motor on the left. Close the other two, and it enters on the right.',
      alt: 'Four switches around a motor form the letter H. With top left and low right closed, current runs through the motor from left to right. With the other two closed it runs from right to left and the motor turns back.',
      seconds: 9,
      still: 2.4,
      draw(p, t) {
        const a = during(t, 0.4, 4, 0.25), b = during(t, 4.9, 8.6, 0.25), turn = ran((s) => 4 * during(s, 0.6, 4, 0.3) - 4 * during(s, 5.1, 8.6, 0.3), t);
        p.mat();
        p.at(MID, 0, {}, () => {
          bridge(p, { tl: a, br: a, tr: b, bl: b });
          if (a > 0.95) beads(p, through(-1), t * 0.22);
          if (b > 0.95) beads(p, through(1), t * 0.22);
          for (const [k, s] of [[a, -1], [b, 1]] as const) if (k > 0.95) for (const [x, y] of [[s * LEG, UP], [-s * LEG, -UP]]) p.spot(x, y, 1.05, (t * 0.9) % 1, 'electric');
          battery(p, CELL_X, 0, { size: 2.2 });
          motor(p, 0, 0, 1.15, -turn);
          if (a > 0.95) p.arrow(-1.1, 1.9, 2.2, 0, 'electric', { width: 0.3 });
          if (b > 0.95) p.arrow(1.1, 1.9, -2.2, 0, 'electric', { width: 0.3 });
          p.twist(0, 0, 1.75, a > b ? -2.4 : -0.75, a > b ? -1.7 : 1.7, 'velocity', { width: 0.3, alpha: Math.max(a, b) });
        });
      },
    },
    {
      say: 'Each end of the motor is connected to 12 V or to 0 V. Move both ends. The motor only feels the {U:difference}.',
      alt: 'The same four switches with a yellow knob at each side. A knob at the top connects that end of the motor to 12 volts, at the bottom to 0 volts. Two equal ends: the motor stands.',
      seconds: 4,
      still: 2,
      drag: {
        V_l: { label: 'Left end', min: 0, max: CELL, value: 0, step: CELL, at: ({ V_l }) => [MID - LEG - 1.15, mix(-UP, UP, V_l / CELL)] },
        V_r: { label: 'Right end', min: 0, max: CELL, value: 0, step: CELL, at: ({ V_r }) => [MID + LEG + 1.15, mix(-UP, UP, V_r / CELL)] },
      },
      numbers: ({ V_l, V_r }) => ({ U: V_l - V_r }),
      formula: 'U = V_l - V_r',
      twice: 'Swap the two ends: the same 12 V with a minus. The motor turns back.',
      draw(p, t, { V_l, V_r, U }) {
        const l = V_l / CELL, r = V_r / CELL, way = Math.sign(U);
        p.mat();
        p.at(MID, 0, {}, () => {
          bridge(p, { tl: l, bl: 1 - l, tr: r, br: 1 - r });
          if (way !== 0) beads(p, through(-way), t * 0.25);
          battery(p, CELL_X, 0, { size: 2.2 });
          motor(p, 0, 0, 1.15, -way * t * 3 * (Math.PI / 2));
          if (way !== 0) {
            p.arrow(-way * 1.1, 1.9, way * 2.2, 0, 'electric', { width: 0.3 });
            p.twist(0, 0, 1.75, way > 0 ? -2.4 : -0.75, -way * 1.7, 'velocity', { width: 0.3 });
          }
          p.label(`${num(V_l)} V`, -LEG + 0.15, 0.62, 'signal', 'right');
          p.label(`${num(V_r)} V`, LEG - 0.15, 0.62, 'signal', 'left');
          p.label(way === 0 ? 'no difference: it stands' : `${way > 0 ? '+' : '\u2212'}12 V`, 0, -2, 'electric', 'down');
          p.text('12 V', 3.6, TOP - 0.45, { size: 0.5, color: 'white' });
          p.text('0 V', 3.6, LOW + 0.5, { size: 0.5, color: 'white' });
        });
      },
    },
    {
      say: 'Two closed on one side let the {danger:current} skip the motor. Hundreds of amps burn the switches. So first open one, then close the other.',
      alt: 'Top left closes while low left is still closed. Current rushes straight down the left side and past the motor. Sparks fly, and both switches turn black.',
      seconds: 6,
      still: 2.9,
      draw(p, t) {
        const bad = ease(t, 1, 1.6), boom = t > 1.6 && t < 4.2, dead = t > 3;
        p.mat();
        p.at(MID, 0, {}, () => {
          bridge(p, { tl: bad, bl: 1, tr: 0, br: 0 });
          if (boom) wire(p, [[CELL_X, 0], [CELL_X, TOP], [-LEG, TOP], [-LEG, LOW], [CELL_X, LOW], [CELL_X, 0]], { flow: t * 1.7, beads: 22, width: 0.3, bead: 'danger', color: 'graphite' });
          battery(p, CELL_X, 0, { size: 2.2, charge: boom || dead ? 1 - 0.85 * ease(t, 1.6, 4) : 1 });
          motor(p, 0, 0, 1.15, 0.4);
          if (boom) for (const y of [UP, -UP]) {
            flash(p, [-LEG - 0.7, y + 0.5], [-LEG + 0.8, y - 0.4], t + y);
            burst(p, -LEG, y, 1.7, ((t + y) * 1.6) % 1);
          }
          if (t > 4.2) for (const y of [UP, -UP]) p.box(-LEG, y, 0.8, 1.5, { fill: 'rubber', round: 0.2 });
          p.label(t < 1.6 ? 'low left is still closed' : t < 4.2 ? '12 V / 0.02 Ω = 600 A' : 'burnt', 1.6, -1.9, t < 1.6 ? 'signal' : 'danger', 'down');
          p.label('motor gets nothing', 1.2, 1.3, 'signal', 'up');
        });
      },
    },
    {
      say: 'With all four open, the cart rolls on. With both {goal:low ones} closed, the turning motor brakes itself. In the game, choose when.',
      alt: 'Two equal carts arrive at the same speed. The upper one, with all switches open, rolls on and on. The lower one, with both low switches closed, stops at once.',
      seconds: 6,
      still: 3.4,
      draw(p, t) {
        // 0.6 m/s; without current friction needs about 1 s to slow it, with both low switches closed the motor needs 0.13 s.
        const M = 7, t0 = 1.3, way = (tau: number) => 0.6 * (t < t0 ? t - t0 : tau * (1 - Math.exp(-(t - t0) / tau))) * M, free = way(1), held = way(0.13), x0 = -1;
        for (const [y, x, name, braked] of [[0.6, free, 'all open', false], [-4, held, 'both low closed', true]] as const) {
          p.box(0, y - 0.2, 11.6, 0.4, { fill: 'graphite', round: 0.15 });
          p.line([[x0, y + 0.1], [x0, y + 3.1]], 'signal', { width: 0.07, dash: true });
          if (t > t0) p.arrow(x0, y + 0.45, Math.max(0.01, x), 0, 'velocity', { width: 0.2, alpha: 0.7 });
          p.bleed(() => rover(p, x0 + x, y, { size: 2.7, mood: braked && t > t0 ? 'happy' : 'calm' }));
          p.label(t < t0 ? 'driving' : name, -5.6, y + 3.3, t < t0 ? 'signal' : braked ? 'goal' : 'signal', 'right');
        }
        const stop = clamp((t - t0) / 0.4);
        if (stop > 0) p.at(4.1, -2.1, {}, () => {
          p.fade(stop, () => {
            wire(p, [[-1.2, 0.9], [1.2, 0.9], [1.2, -0.9], [-1.2, -0.9], [-1.2, 0.9]], { flow: 0.6 * (1 - Math.exp(-(t - t0) / 0.5)), beads: 9, width: 0.18 });
            motor(p, 0, 0.9, 0.55, -held * 2);
          });
        });
      },
    },
  ],
  live: {
    formula: 'U = V_l - V_r',
    say: ({ short, route, v }) => (short ? '{danger:Both on one side: a short circuit.}' : route === 2 ? 'Both ends joined: a turning motor brakes itself.' : route === 1 ? 'The battery drives the motor.' : Math.abs(v) > 0.02 ? 'Open: this is only what the rolling motor makes itself.' : 'Open: nothing drives, nothing brakes.'),
  },
  won: ({ right, left, brakes }) => `One battery gave your motor {U:+12 V} for ${num(right, 1)} s and {U:\u221212 V} for ${num(left, 1)} s: you only changed which end hangs on plus. ${brakes > 0 ? 'With both ends joined, it braked itself.' : 'With both ends joined, it would even have braked itself.'}`,
});
