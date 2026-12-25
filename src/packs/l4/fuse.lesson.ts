import { axes, battery, clamp, crate, cross, defineLesson, ease, face, mix, num, robot, rope, tick, wire } from '@lesson';
import type { P, Pen } from '@lesson';
import { smoke } from './learn-l4-power.ts';

// A hoist that is not in the game, with the same physics: heat grows with the square of the current, and a fuse needs 1.5 s to warm up.
const WORK = 1, JAM = 4, SLOW = 1.5;
/** Heat in a fuse wire after `s` seconds of a current that is `k` times its size. It melts at 1. */
const warmed = (k: number, s: number) => k * k * (1 - Math.exp(-Math.max(0, s) / SLOW));

/** Colour of a wire from grey through orange to nearly white. */
function glow(k: number): string {
  const stops = [[150, 160, 178], [214, 120, 60], [255, 122, 26], [255, 226, 130]], x = clamp(k) * 3, i = Math.min(2, Math.floor(x)), f = x - i;
  return `#${stops[i].map((a, j) => Math.round(mix(a, stops[i + 1][j], f)).toString(16).padStart(2, '0')).join('')}`;
}

/** A glass fuse. `hot` from 0 to 1 lights up the wire, `blown` seconds after it melted. */
function fuse(p: Pen, x: number, y: number, size: number, hot: number, blown = -1, thick = 0.12, turn = 0): void {
  p.at(x, y, { scale: size, turn }, () => {
    p.box(0, 0, 2.3, 0.95, { fill: '#e4f0f8', round: 0.3 });
    if (blown < 0) {
      if (hot > 0.3) p.line([[-0.9, 0], [0.9, 0]], glow(hot), { width: thick + 0.3 * hot, alpha: 0.3 });
      p.line([[-0.9, 0], [0.9, 0]], glow(hot), { width: thick });
    } else {
      p.line([[-0.9, 0], [-0.38, 0], [-0.32, -0.08]], '#565d6b', { width: thick });
      p.line([[0.9, 0], [0.38, 0], [0.32, -0.08]], '#565d6b', { width: thick });
      p.fade(1 - blown * 1.6, () => { for (let i = 0; i < 9; i++) p.line([[(0.2 + blown) * Math.cos(i * 0.7), (0.2 + blown) * Math.sin(i * 0.7)], [(0.45 + 1.6 * blown) * Math.cos(i * 0.7), (0.45 + 1.6 * blown) * Math.sin(i * 0.7)]], '#ffb020', { width: 0.09 }); });
    }
    for (const s of [-1, 1]) p.box(s * 1.12, 0, 0.5, 1.1, { fill: 'steel', round: 0.1 });
  });
}

/** A motor on a frame that pulls a box up to a beam. `lift` from 0 to 1, `heat` of the motor from 0 to 1. */
function hoist(p: Pen, x: number, floor: number, tall: number, lift: number, heat: number, mood: 'calm' | 'worried' | 'dizzy' | 'happy', t = 0): void {
  const top = floor + tall, beam = floor + tall * 0.62, low = floor + 0.7, y = mix(low, beam - 0.85, lift), shake = mood === 'worried' ? 0.05 * Math.sin(t * 45) : 0;
  for (const s of [-1, 1]) p.box(x + s * 1.55, floor + tall / 2, 0.28, tall, { fill: 'shell', round: 0.1 });
  p.box(x, top, 3.4, 0.35, { fill: 'shell', round: 0.12 });
  rope(p, [[x, top - 0.8], [x, y + 0.6]], 0.1);
  p.box(x - 0.95, beam, 1.1, 0.3, { fill: 'iron', round: 0.05 });
  p.box(x + 0.95, beam, 1.1, 0.3, { fill: 'iron', round: 0.05 });
  crate(p, x + shake, y, 1.35);
  face(p, x + shake, y, 0.85, mood);
  p.disc(x, top - 0.75, 0.72, { fill: heat > 0.05 ? glow(0.1 + 0.6 * heat) : 'steel' });
  p.box(x, top - 0.75, 0.95, 0.16, { fill: 'graphite', turn: lift * 9, thick: 0.02 });
}

/** One try with a fuse of size `F`: it lifts for 1.6 s, then the box is stuck. */
const LIFT = 1.6, BURNS = 1.1;
function attempt(F: number, s: number): { amps: number; lift: number; heat: number; pop: number; motor: number } {
  let pop = Infinity;
  const work = WORK / F, jam = JAM / F;
  if (work > 1) pop = -SLOW * Math.log(1 - 1 / work ** 2);
  if (pop > LIFT) {
    const start = warmed(work, LIFT), need = jam * jam > 1 ? -SLOW * Math.log((jam * jam - 1) / (jam * jam - start)) : Infinity;
    pop = LIFT + need;
  }
  const end = Math.min(s, pop), stuck = Math.max(0, end - LIFT), motor = clamp(stuck / BURNS), dead = LIFT + BURNS < pop && s > LIFT + BURNS;
  const start = warmed(work, Math.min(end, LIFT)), heat = stuck > 0 ? jam * jam + (start - jam * jam) * Math.exp(-stuck / SLOW) : start;
  return { amps: s > pop || s < 0 || dead ? 0 : s < LIFT ? WORK : JAM, lift: clamp(end / LIFT), heat, pop, motor };
}

export default defineLesson({
  symbols: {
    I: { name: 'current', color: 'electric', unit: 'A', digits: 1 },
    F: { name: 'fuse size', color: 'player', unit: 'A', digits: 1 },
    h: { name: 'heat in the wire', color: 'energy', unit: '%', times: 100 },
  },

  steps: [
    {
      say: 'A stuck motor draws so much current that it burns. The right one gets stuck too, but a wire as thin as a hair breaks first and saves it.',
      alt: 'Two hoists pull a box up until it hits a beam. The left motor glows and goes up in smoke. In the wire of the right one a glass fuse flashes and breaks, and its motor stays cool.',
      seconds: 7,
      still: 4.6,
      draw(p, t) {
        const s = t - 0.5, lift = clamp(s / LIFT), stuck = Math.max(0, s - LIFT), pop = 0.45, burned = stuck > 1.3, floor = -4.2;
        p.floor(floor);
        hoist(p, -2.95, floor, 8.2, lift, clamp(stuck / 1.3), burned ? 'dizzy' : stuck > 0 ? 'worried' : 'calm', t);
        hoist(p, 2.1, floor, 8.2, lift, 0.15 * clamp(stuck / pop) * (1 - ease(stuck, 1, 3)), stuck > pop ? 'happy' : stuck > 0 ? 'worried' : 'calm', t);
        wire(p, [[-5.4, -3.9], [-5.4, 3.45], [-3.7, 3.45]], { ...(lift > 0 && !burned && { flow: t * (stuck > 0 ? 0.8 : 0.22) }), beads: 9, width: 0.14 });
        wire(p, [[5.1, -3.9], [5.1, 3.45], [2.8, 3.45]], { ...(lift > 0 && stuck < pop && { flow: t * (stuck > 0 ? 0.8 : 0.22) }), beads: 9, width: 0.14 });
        fuse(p, 5.1, -0.4, 1, clamp(stuck / pop), stuck > pop ? stuck - pop : -1, 0.1, Math.PI / 2);
        if (burned) smoke(p, -2.95, 3, t, ease(stuck, 1.3, 1.7));
        if (stuck > 0.1 && !burned) p.label('stuck!', -2.95, 0.6, 'danger');
        if (burned) p.label('motor burned', -2.95, 1.7, 'danger');
        if (stuck > pop) p.label('motor saved', 2.1, 1.7, 'goal');
      },
    },
    {
      say: 'All the {I:current} goes through this thin wire and {h:heats} it. At 100 % it melts, and everything stops. Turn the current up.',
      alt: 'A big glass fuse of 1 ampere, seen from close by. With more current the beads run faster and the wire glows. Above 1 ampere it melts and the current stops.',
      seconds: 5,
      still: 4.2,
      drag: { I: { label: 'Current', min: 0.2, max: 2, value: 0.3, step: 0.1, at: ({ I }) => [-4.6 + 4.6 * I, -4.1] } },
      numbers: ({ I }) => ({ F: 1, h: I * I }),
      formula: 'h = (I / F)^2',
      twice: 'Twice the {I:current}: four times the {h:heat}. So a big current melts it very fast.',
      draw(p, t, { I, h }) {
        // Slowed down: two loops of the clock are enough to see it warm up.
        const now = h >= 1 ? warmed(I, t * 3) : h * ease(t, 0, 1.2), pop = h > 1 ? (-SLOW * Math.log(1 - 1 / h)) / 3 : Infinity, blown = t > Math.min(pop, h === 1 ? 4 : Infinity) ? t - Math.min(pop, 4) : -1;
        p.mat();
        wire(p, [[-5.7, 1.2], [-3.4, 1.2]], { width: 0.3, ...(blown < 0 && { flow: t * 0.5 * I, beads: 3 }) });
        wire(p, [[3.4, 1.2], [5.7, 1.2]], { width: 0.3, ...(blown < 0 && { flow: t * 0.5 * I, beads: 3 }) });
        fuse(p, 0, 1.2, 3, clamp(blown < 0 ? now : 1), blown, 0.1);
        if (blown < 0) for (let i = 0; i < 7; i++) p.disc(mix(-2.7, 2.7, (((t * 0.33 * I + i / 7) % 1) + 1) % 1), 1.2, 0.1, { fill: 'electric', thick: 0 });
        p.label('1 A fuse', 0, 2.9, 'player');
        p.label(`${num(I, 1)} A`, -4.7, 1.5, 'electric');
        // The heat, as a bar that melts the wire when it is full.
        const bar = 8.4, k = Math.min(1.25, blown < 0 ? now : 1);
        p.box(0, -1.9, bar + 0.3, 0.95, { fill: 'white', round: 0.2 });
        if (k > 0.01) p.box(-bar / 2 + (bar * Math.min(1, k)) / 2, -1.9, bar * Math.min(1, k), 0.65, { fill: 'energy', round: 0.1, thick: 0 });
        p.label(blown < 0 ? `heat ${num(100 * Math.min(1, now))} %` : 'melted: no current', 0, -1.5, blown < 0 ? 'energy' : 'danger');
        p.text('100 %', bar / 2 - 0.1, -2.75, { size: 0.45, color: 'white', align: 'right' });
        p.line([[-3.7, -4.1], [4.6, -4.1]], 'white', { width: 0.16 });
      },
    },
    {
      say: 'A {F:small fuse} blows while the motor just does its work. One that is too big lets the motor {danger:burn}. So bigger is not safer.',
      alt: 'The same lift three times, with a graph of the current. A 0.5 ampere fuse blows on the way up. With an 8 ampere fuse the motor burns at the beam. With 2 amperes the fuse blows only when the box is stuck.',
      seconds: 11.4,
      still: 10.9,
      rule: 'Size the fuse with room above the current of normal work, and well below the current when something is stuck.',
      draw(p, t) {
        const turn = Math.min(2, Math.floor(t / 3.8)), F = [0.5, 8, 2][turn], s = t - turn * 3.8 - 0.3, now = attempt(F, s), blown = s > now.pop, floor = -4.3, burned = now.motor >= 1, saved = blown && now.lift >= 1;
        p.floor(floor);
        hoist(p, -3.7, floor, 7.6, now.lift, now.motor, burned ? 'dizzy' : saved ? 'happy' : now.lift >= 1 ? 'worried' : 'calm', t);
        if (burned) smoke(p, -3.7, 2.4, t, 0.9);
        fuse(p, 2, 3.4, 1.15, clamp(now.heat), blown ? s - now.pop : -1, 0.06 + 0.045 * F);
        const graph = axes(p, { x: 2, y: -1.35, w: 7.4, h: 5.7, from: [0, 0], to: [3.4, 9], names: ['time', 'amperes'], marksY: [1, 4, 8] });
        const line: P[] = [];
        for (let u = 0; u <= Math.min(s, 3.4); u += 0.03) line.push([u, attempt(F, u).amps]);
        graph.line(line, 'electric', { width: 0.16 });
        graph.line([[0, F], [3.4, F]], 'player', { width: 0.12 });
        if (s > 0) p.label(`fuse ${F} A`, ...graph.at(2.9, F), 'player', 'up');
        if (blown && !saved) p.label('too small', -3.7, 4.4, 'danger');
        if (burned) p.label('too big', -3.7, 4.4, 'danger');
        if (blown && !saved) cross(p, 4.6, 3.4, s - now.pop - 0.2, 0.55);
        if (burned) cross(p, 4.6, 3.4, s - LIFT - BURNS, 0.55);
        if (saved) tick(p, 4.6, 3.4, s - now.pop - 0.2, 0.55);
      },
    },
    {
      say: 'A robot has a fuse right behind its battery. In the game, feel two currents: when the motor lifts, and when it is stuck.',
      alt: 'A robot with a battery and a fuse in the wire to its arm. Something heavy falls on the arm, the current jumps and the fuse blows. A new fuse slides in, and the robot waves again.',
      seconds: 8,
      still: 3.6,
      draw(p, t) {
        const hit = 1.8, pop = 2.5, fresh = ease(t, 5, 5.8), works = t < pop || t > 6, stuck = t > hit && t < 5, floor = -4.2, wave = works && !stuck ? Math.sin(t * 5) : 0, drop = mix(4.6, 2.4, ease(t, 1.4, hit)) + 3 * ease(t, 4.2, 5);
        p.floor(floor);
        const hand: P = stuck ? [4.4, 1.1] : [4.3, 2 + 0.7 * wave];
        robot(p, 2.4, floor, { size: 6.4, mood: stuck ? (t > pop ? 'calm' : 'worried') : 'happy', right: hand });
        p.bleed(() => crate(p, 4.4, drop, 1.7, '9 kg'));
        battery(p, -4.6, -2, { size: 3.2 });
        const path: P[] = [[-4.6, -0.1], [-4.6, 1.6], [-0.6, 1.6], [-0.6, -0.7], [1.5, -0.7]];
        wire(p, path, { width: 0.18, ...(works && { flow: t * (stuck ? 0.9 : 0.25), beads: 9 }) });
        p.box(-2.6, 1.6, 2.2, 0.5, { fill: '#dcebea', thick: 0, round: 0 });
        if (t < 5.8) p.fade(1 - ease(t, 4.4, 5), () => fuse(p, -2.6, 1.6 + 1.6 * ease(t, 4.4, 5), 1.05, t > hit ? clamp((t - hit) / (pop - hit)) : 0.15, t > pop ? t - pop : -1));
        if (fresh > 0) p.fade(fresh, () => fuse(p, -2.6, 1.6 - 1.6 * (1 - fresh), 1.05, 0.15));
        if (stuck) p.label(t < pop ? 'stuck: current jumps' : 'fuse blown, arm saved', -2.6, 2.5, t < pop ? 'electric' : 'goal');
        if (t > 5.6) p.label('new fuse, all fine', -2.6, 2.5, 'goal');
      },
    },
  ],

  live: {
    formula: 'h = (I / F)^2',
    say: ({ left, work, jam }) => (!left ? 'All motors are saved.' : !work ? 'Lift a little: how warm does the wire get?' : `Lifting takes {I:${num(work, 1)} A}${jam ? `, stuck {I:${num(jam, 1)} A}` : ''}.`),
  },
  won: ({ work, jam, size }) => `Your last fuse, {F:${num(size, 1)} A}, carried {I:${num(work, 1)} A} on the way up. Stuck, {I:${num(jam, 1)} A} made {h:${num((jam / work) ** 2)} times} the heat, and it melted before the motor could burn.`,
});
