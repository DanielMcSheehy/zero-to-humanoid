import { defineLesson, num, robot, sweat, TAU } from '@lesson';
import type { Pen } from '@lesson';
import { hover, paper } from './l6-loops.ts';

// The hovering robot of the game: 0.8 kg more than its counterweight, or 1.2 kg with the crate on board.
const FULL = 15, DRAG = 15, LAG = 0.07, HALF = 0.09, CLICK = 0.205, COOL = 2.5, DT = 0.01;
interface Flight { z: number[]; on: boolean[]; top: number; bottom: number; heat: number }
/** Twelve seconds of flight between two lines, in metres from the middle of the window. */
function flight(low: number, high: number, crate = false): Flight {
  const pull = (crate ? 1.2 : 0.8) * 9.81, moved = crate ? 3.6 : 3.2;
  let z = low, vel = 0, push = 0, on = true, relay = 0;
  const f: Flight = { z: [], on: [], top: -1, bottom: 1, heat: 0 };
  for (let i = 0; i < 1200; i++) {
    const next: boolean = z < low ? true : z > high ? false : on, settled = i >= 400;
    relay *= 1 - DT / COOL;
    if (next !== on) relay += CLICK;
    on = next;
    push += ((on ? FULL : 0) - push) * (DT / LAG);
    vel += ((push - pull - DRAG * vel) / moved) * DT;
    z += vel * DT;
    f.z.push(z);
    f.on.push(on);
    if (!settled) continue; // it starts on the line, and needs a moment to find its swing
    f.top = Math.max(f.top, z);
    f.bottom = Math.min(f.bottom, z);
    f.heat = Math.max(f.heat, relay);
  }
  return f;
}

/** Rounded, so that the numbers on the screen add up. */
const millimetres = (x: number) => Math.round(1000 * x) / 1000;

const S = 17, X = -3.7; // units for one metre, and the place of the robot
/** The green window and the two lines of the player, right across the picture. */
function lines(p: Pen, y: number, low: number, high: number, s = S, left = -5.9): void {
  p.bleed(() => {
    p.area([[left, y - HALF * s], [7, y - HALF * s], [7, y + HALF * s], [left, y + HALF * s]], 'goal', 0.2);
    for (const at of [low, high]) p.line([[left, y + at * s], [7, y + at * s]], 'player', { width: 0.12 });
  });
}

const WARM = 4; // seconds between two times that the heater comes on
export default defineLesson({
  symbols: {
    W: { name: 'wobble', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    g: { name: 'between the lines', color: 'player', unit: 'cm', times: 100, digits: 1 },
    u: { name: 'flies on', color: 'velocity', unit: 'cm', times: 100, digits: 1 },
    d: { name: 'sinks on', color: 'velocity', unit: 'cm', times: 100, digits: 1 },
  },

  steps: [
    {
      say: 'The simplest controller knows only {electric:full power} and off, like this heater. It is cheap, but the room is never just right for long.',
      alt: 'A robot stands next to a heater and a big thermometer. The heater clicks on when it is cold and off when it is warm, and the temperature swings up and down for ever.',
      seconds: 2 * WARM,
      still: 6.4,
      draw(p, t) {
        // On below 19 degrees, off above 21. The heater stays hot for a while, so the room swings 1.5 degrees each way.
        const warm = Math.sin((t / WARM) * TAU), phase = t % WARM, on = phase < 0.465 || phase > 2.465, x = 4, low = -2.4, high = 3.6;
        const at = (degrees: number) => -1.5 + (degrees - 18) * 1.15, y = at(20 + 1.5 * warm);
        p.floor(-4);
        p.box(x, (low + high) / 2, 1, high - low + 0.8, { fill: 'white', round: 0.5 });
        p.bar([x, low - 0.3], [x, y], 0.4, { fill: '#e2574c', thick: 0 });
        p.disc(x, low - 0.4, 0.75, { fill: '#e2574c' });
        for (const degrees of [18, 19, 20, 21, 22]) {
          p.line([[x - 0.75, at(degrees)], [x - 0.45, at(degrees)]], 'ink', { width: 0.06 });
          p.text(`${degrees}°`, x - 1.25, at(degrees), { size: 0.5 });
        }
        robot(p, 0.1, -4, { size: 5.6, mood: Math.abs(warm) < 0.55 ? 'happy' : 'worried', look: warm < 0 ? -0.8 : 0 });
        if (warm > 0.5) sweat(p, 0.1, 1.5, t);
        p.box(-3.9, -2.5, 2.9, 2.4, { fill: 'shell', round: 0.3 });
        for (let i = 0; i < 4; i++) p.bar([-4.8 + i * 0.6, -3.2], [-4.8 + i * 0.6, -1.8], 0.3, { fill: on ? 'electric' : 'stone', thick: 0.03 });
        if (on) for (let i = 0; i < 3; i++) {
          const k = (t * 0.7 + i / 3) % 1;
          p.fade(0.8 * (1 - k), () => p.line(Array.from({ length: 9 }, (_, j) => [-4.7 + i * 0.8 + 0.12 * Math.sin(j * 0.9 + t * 4), -0.9 + 1.6 * k + j * 0.09] as const), 'electric', { width: 0.1 }));
        }
        p.label(on ? 'full power' : 'off', -3.9, 1.6, on ? 'electric' : 'signal');
      },
    },
    {
      say: 'Two lines decide. Below the low one the fans go on, above the high one they go off. But each time, the robot {u:flies on} for a moment.',
      alt: 'A hovering robot between two yellow lines. The fans stop at the upper line, but the robot rises a little further before it sinks. Below the lower line the fans start, and it sinks on for a moment.',
      seconds: 9,
      still: 5.2,
      draw(p, t) {
        const low = -0.04, high = 0.04, f = flight(low, high), now = 4 + t * 0.4, i = Math.floor(now / DT), z = f.z[i], on = f.on[i], y = 0.1, vel = (f.z[i + 1] - z) / DT;
        p.floor(-4.4);
        lines(p, y, low, high, 32);
        paper(p, f.z, DT, now, (value) => y + value * 32, { x: X, speed: 4 });
        hover(p, X, y + z * 32, { on, t, mood: 'calm' });
        if (Math.abs(vel) > 0.04) p.arrow(X, y + z * 32 + Math.sign(vel) * 0.75, 0.001, vel * 7, 'velocity', { width: 0.3 });
        const past = z > high ? 'off, but still rising' : z < low ? 'on, but still sinking' : on ? 'fans on' : 'fans off';
        p.label(z > high && vel < 0 ? 'fans off' : z < low && vel > 0 ? 'fans on' : past, 1.8, z > high || (z >= low && vel > 0) ? 4.4 : -3.2, on ? 'force' : 'signal', z > high || (z >= low && vel > 0) ? 'down' : 'up');
      },
    },
    {
      say: 'Bring the lines closer. The {W:wobble} gets smaller, but the switch clicks more often and gets {danger:hot}. The {u:gliding} never goes away.',
      alt: 'The path of the robot as a wavy line in a green window. With the lines far apart it leaves the window. With the lines close together it wobbles less but clicks so often that the switch overheats.',
      seconds: 6,
      still: 4,
      drag: { g: { label: 'Between the lines', min: 0, max: 0.2, value: 0.2, step: 0.01, at: ({ g }) => [-5, 0.6 + (g / 2) * S] } },
      numbers({ g }) {
        const { top, bottom, heat } = flight(-g / 2, g / 2), u = millimetres(top - g / 2), d = millimetres(-g / 2 - bottom);
        return { u, d, W: g + u + d, heat };
      },
      formula: 'W = g + u + d',
      twice: 'Lines twice as far apart: more {W:wobble}, but fewer clicks.',
      draw(p, t, { g, W, heat }) {
        const f = flight(-g / 2, g / 2), now = 5 + t, z = f.z[Math.floor(now / DT)], y = 0.6, fits = W < 2 * HALF, hot = heat > 1;
        p.floor(-3.6);
        lines(p, y, -g / 2, g / 2);
        paper(p, f.z, DT, now, (value) => y + value * S, { x: -2.6, speed: 1.9 });
        hover(p, -2.6, y + z * S, { on: f.on[Math.floor(now / DT)], t, size: 0.8, mood: fits && !hot ? 'happy' : 'worried' });
        const peak = y + f.top * S, dip = y + f.bottom * S;
        p.arrow(5.3, y + (g / 2) * S, 0, peak - y - (g / 2) * S, 'velocity', { width: 0.26 });
        p.arrow(5.3, y - (g / 2) * S, 0, dip - y + (g / 2) * S, 'velocity', { width: 0.26 });
        p.measure([4.3, peak], [4.3, dip], `${num(W * 100, 1)} cm`, 'signal', { side: 'left' });
        p.label(`switch ${num(Math.min(heat, 1.5) * 100)} % hot`, -3.4, -3.9, hot ? 'danger' : 'goal', 'down');
        p.label(fits ? 'stays in the window' : 'leaves the window', 2.6, -3.9, fits ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'Fridges and air tanks click like this too. In the game, a crate lands on the robot. Watch where it turns round then.',
      alt: 'Two hovering robots between the same lines. The empty one rises and sinks at the same speed. The one with a crate climbs slowly, sinks fast and dips much deeper below the lower line.',
      seconds: 7,
      still: 4.2,
      draw(p, t) {
        p.floor(-4.5);
        for (const [y, crate] of [[2.1, false], [-2.2, true]] as const) {
          const f = flight(-0.03, 0.03, crate), now = 5 + t * 0.8, i = Math.floor(now / DT), s = 13, z = f.z[i];
          lines(p, y, -0.03, 0.03, s);
          paper(p, f.z, DT, now, (value) => y + value * s, { x: X, speed: 2.1 });
          hover(p, X, y + z * s, { on: f.on[i], t, size: 0.72, crate, mood: Math.abs(z) < HALF ? 'calm' : 'worried' });
          p.label(crate ? 'with a crate' : 'empty', 4.6, y + HALF * s - 0.1, 'signal', 'up');
        }
      },
    },
  ],

  live: {
    formula: 'W = g + u + d',
    every: 0.4,
    say: () => 'The window is 18 cm high.',
  },
  won: ({ W, u, d }) => `With the crate it flew on only {u:${num(100 * u)} cm}, but sank on {d:${num(100 * d)} cm}. So the lines had to sit higher, and the {W:wobble of ${num(100 * W)} cm} just fitted into the window.`,
});
