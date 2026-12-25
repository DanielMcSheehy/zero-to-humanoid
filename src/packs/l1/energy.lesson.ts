import { clamp, defineLesson, ease, mix, num, robot, rover, TAU } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

// The rover, the hill and the motor of the game.
const FULL = 50, KG = 2, ROTOR = 8, G = 9.81, LOSS = 0.012, PUSH = 20, END = 0.97;
interface Hill { x: number; w: number; h: number } // middle, half of the width, height in metres
const GAME: readonly Hill[] = [{ x: 0, w: 0.85, h: 0.22 }];
const DIP: readonly Hill[] = [{ x: -0.45, w: 0.45, h: 0.15 }, { x: 0.45, w: 0.45, h: 0.22 }]; // to roll from one hill to the next
const M = 5; // units of the picture for one metre

function hills(x: number, all = GAME): { h: number; slope: number; bend: number } {
  let h = 0, slope = 0, bend = 0;
  for (const { x: c, w, h: top } of all) {
    const u = (Math.PI * (x - c)) / w;
    if (Math.abs(u) >= Math.PI) continue;
    h += (top / 2) * (1 + Math.cos(u));
    slope -= ((top / 2) * Math.PI * Math.sin(u)) / w;
    bend -= ((top / 2) * Math.PI ** 2 * Math.cos(u)) / w ** 2;
  }
  return { h, slope, bend };
}
interface Moment { x: number; B: number; M: number; H: number; Q: number }
const DT = 0.02;
/** Full power from the left station until the bumper on the right: the sums of the game, one moment every 0.02 s. */
const RIDE = ((): readonly Moment[] => {
  const all: Moment[] = [], fine = 20, dt = DT / fine;
  let x = -0.95, v = 0, B: number = FULL;
  for (let i = 0; x < END; i++) {
    const { h, slope, bend } = hills(x), run = Math.hypot(1, slope), speed = v * run, f = B > 0 ? PUSH : 0;
    const motion = 0.5 * (KG * speed ** 2 + ROTOR * v ** 2), height = KG * G * h;
    if (i % fine === 0) all.push({ x, B, M: motion, H: height, Q: FULL - B - motion - height });
    const drag = 0.5 * speed + 0.25 * Math.tanh(speed / 0.02);
    v += (((f - drag) * run - KG * G * slope - KG * slope * bend * v * v) / (KG * run * run + ROTOR)) * dt;
    x += v * dt;
    B = Math.max(0, B - (f * speed + LOSS * f * f) * dt);
  }
  all.push({ x: END, B, M: 0, H: 0, Q: FULL - B }); // the bumper turns all the motion into heat
  return all;
})();
const CRASH = (RIDE.length - 1) * DT; // seconds
const at = (time: number) => RIDE[Math.round(clamp(time / DT, 0, RIDE.length - 1))];

/** Marbles, one for each joule, in piles. `moves` are [time, from, to]; each flight takes a moment. */
interface Pile { x: number; y: number; cols: number; color: Paint; count: number }
type Move = readonly [time: number, from: number, to: number];
function marbles(p: Pen, piles: readonly Pile[], moves: readonly Move[], t: number, size: number, flight = 0.5): void {
  const slot = ({ x, y, cols }: Pile, i: number): P => [x + ((i % cols) - (cols - 1) / 2) * size, y + (Math.floor(i / cols) + 0.5) * size];
  const all = piles.map((pile) => Array.from({ length: pile.count }, () => ({ since: -9, from: [0, 0] as P })));
  for (const [time, from, to] of moves) {
    if (time > t) break;
    if (!all[from].pop()) continue;
    all[to].push({ since: time, from: slot(piles[from], all[from].length) });
  }
  const late: (() => void)[] = [];
  all.forEach((pile, k) => pile.forEach(({ since, from }, i) => {
    const goal = slot(piles[k], i), e = ease(t, since, since + flight), look = { fill: piles[k].color, thick: 0.05 };
    if (e < 1) late.push(() => p.disc(mix(from[0], goal[0], e), mix(from[1], goal[1], e) + 1.2 * Math.sin(Math.PI * e), size * 0.44, look));
    else p.disc(...goal, size * 0.44, look);
  }));
  for (const draw of late) draw();
}
function tray(p: Pen, x: number, y: number, w: number, h: number, color: Paint): void {
  p.box(x, y + h / 2, w + 0.3, h + 0.3, { fill: 'white', round: 0.18 });
  p.line([[x - w / 2 - 0.12, y + h], [x - w / 2 - 0.12, y - 0.1], [x + w / 2 + 0.12, y - 0.1], [x + w / 2 + 0.12, y + h]], color, { width: 0.13 });
}
/** The track of the game with the rover on it. `y` is the height of its stations. */
function ride(p: Pen, x: number, y: number, mood: 'happy' | 'calm' | 'worried' | 'dizzy', size = 1.7): void {
  const rail: P[] = Array.from({ length: 101 }, (_, i) => { const a = -1.9 + (3.8 * i) / 100; return [a * M, y + hills(a).h * M]; });
  p.bleed(() => {
    p.shape([...rail, [1.9 * M, y - 0.35], [-1.9 * M, y - 0.35]], { fill: 'wood', thick: 0.06 });
    p.line(rail, 'steel', { width: 0.12 });
  });
  const { h, slope } = hills(x);
  p.bleed(() => p.at(x * M, y + h * M, { turn: Math.atan(slope) }, () => rover(p, 0, 0, { size, mood, wheels: (-x * M) / 0.3 })));
}
const SLOW = 3.4, START = 0.6; // times slower than real, and seconds before it starts
/** The joules that change place during the ride. */
const CHANGES = ((): readonly Move[] => {
  const moves: Move[] = [], whole = ({ M: m, H, Q }: Moment) => { const a = [0, Math.round(m), Math.round(H), Math.round(Q)]; a[0] = FULL - a[1] - a[2] - a[3]; return a; };
  let now = whole(RIDE[0]);
  RIDE.forEach((moment, i) => {
    const next = whole(moment), less: number[] = [], more: number[] = [];
    next.forEach((n, k) => { for (let j = Math.abs(n - now[k]); j > 0; j--) (n < now[k] ? less : more).push(k); });
    const crash = i === RIDE.length - 1;
    less.forEach((from, j) => moves.push([i * DT * SLOW + (crash ? j * 0.03 : 0), from, more[j]]));
    now = next;
  });
  return moves;
})();
const JARS = [['battery', 'energy'], ['motion', 'velocity'], ['height', 'signal'], ['heat', 'danger']] as const;

export default defineLesson({
  symbols: {
    B: { name: 'battery', color: 'energy', unit: 'J', digits: 1 },
    M: { name: 'motion', color: 'velocity', unit: 'J', digits: 1 },
    H: { name: 'height', color: 'signal', unit: 'J', digits: 1 },
    Q: { name: 'heat', color: 'danger', unit: 'J', digits: 1 },
    m: { name: 'mass', unit: 'kg' },
    g: { name: 'gravity', unit: 'N/kg', digits: 2 },
    h: { name: 'metres up', color: 'signal', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'A robot stops when its battery is empty. This one holds 50 {energy:joules}, one marble each, and one hill at full power uses nearly all of them.',
      alt: 'A tray of fifty marbles is the battery. While a rover races over a hill, the marbles fly into it. Behind the hill only a few are left.',
      seconds: 8,
      still: 3,
      draw(p, t) {
        const time = (t - START) / SLOW, { x } = at(time), empty = time >= CRASH, y = -3.9;
        p.floor(y - 0.35);
        ride(p, x, y, empty ? 'dizzy' : 'happy', 1.9);
        tray(p, 0, 0.9, 5.8, 2.9, 'energy');
        const used = Math.round(FULL - RIDE[RIDE.length - 1].B), left = Math.round(at(time).B);
        for (let i = 0; i < FULL; i++) {
          const when = i < used ? START + RIDE.findIndex((m) => FULL - m.B >= i + 0.5) * DT * SLOW : 99;
          const from: P = [(((FULL - 1 - i) % 10) - 4.5) * 0.58, 0.9 + (Math.floor((FULL - 1 - i) / 10) + 0.5) * 0.58], k = ease(t, when, when + 0.5);
          if (k < 1) p.disc(mix(from[0], x * M, k), mix(from[1], y + hills(x).h * M + 1, k), 0.25 * (1 - 0.6 * k), { fill: 'energy', thick: 0.05 });
        }
        p.label(`battery: ${left} J`, 0, 4, 'energy', 'up');
        if (empty) p.text('?', x * M, y + 3.5, { size: 1.2 });
      },
    },
    {
      say: 'With the motor off, roll it down the hill. {H:Height} turns into {M:motion} and back into height, and the sum stays the same.',
      alt: 'A rover on a hill with a yellow knob, and two tubes. When it rolls down, the height tube empties into the motion tube. On the next hill part of it comes back.',
      seconds: 4,
      drag: { x: { label: 'Place on the track', min: -0.45, max: 0.45, value: 0.45, step: 0.01, unit: 'm', digits: 2, at: ({ x }) => [x * 10.4, -2.85 + hills(x, DIP).h * 10.4] } },
      numbers: ({ x }) => ({ m: KG, g: G, h: hills(x, DIP).h, H: KG * G * hills(x, DIP).h }),
      formula: 'm * g * h = H',
      twice: 'Twice as high: twice the {H:joules}. Twice as heavy: twice the joules too.',
      draw(p, t, { x, h, H }) {
        const S = 10.4, y = -3.5, top = KG * G * 0.22, motion = top - H, X = x * S, Y = y + h * S;
        const rail: P[] = Array.from({ length: 81 }, (_, i) => { const a = -0.56 + (1.12 * i) / 80; return [a * S, y + hills(a, DIP).h * S]; });
        p.floor(y - 0.35);
        p.shape([...rail, [5.82, y - 0.35], [-5.82, y - 0.35]], { fill: 'wood', thick: 0.06 });
        p.line(rail, 'steel', { width: 0.12 });
        p.at(X, Y, { turn: Math.atan(hills(x, DIP).slope) }, () => rover(p, 0, 0, { size: 2, wheels: -X / 0.36, mood: motion > 3 ? 'happy' : 'calm' }));
        if (H > 0.4) p.measure([X + (X > 3 ? -1.5 : 1.5), y], [X + (X > 3 ? -1.5 : 1.5), Y], `${num(h, 2)} m`, 'signal', { side: X > 3 ? 'left' : 'right' });
        const unit = 0.62, base = 1;
        for (const [at, amount, color, name] of [[-1.5, H, 'signal', 'height'], [1.5, motion, 'velocity', 'motion']] as const) {
          p.box(at, base + (top * unit) / 2, 1.5, top * unit + 0.24, { fill: 'white', round: 0.16 });
          const wave = 0.04 * Math.sin((t / 4) * TAU * 2);
          if (amount > 0.05) p.shape([[at - 0.62, base], [at + 0.62, base], [at + 0.62, base + Math.max(0.05, amount * unit - wave)], [at - 0.62, base + Math.max(0.05, amount * unit + wave)]], { fill: color, thick: 0.03 });
          p.label(`${name} ${num(amount, 1)} J`, at + Math.sign(at) * 0.75, base + 1.4, color, at < 0 ? 'left' : 'right');
        }
      },
    },
    {
      say: 'At a bumper, all the {M:motion} becomes {Q:heat} and is lost. If the motor does the braking, more than half goes back into the battery.',
      alt: 'Two rovers carry ten blue marbles of motion. One hits a bumper and all ten turn into red heat. The other brakes with its motor: six go back into the battery, four become heat.',
      seconds: 7,
      still: 6.3,
      draw(p, t) {
        // 10 J of motion, stopped by the motor as in the game: 5.8 J come back, 4.2 J become heat.
        const hit = 1.7, brake = 0.8, stop = 1.9, speed = 2.6;
        p.floor(-4);
        p.box(0, 0.58, 12, 0.24, { fill: 'steel', round: 0.08 });
        p.box(1.35, 1.35, 0.5, 1.3, { fill: 'rubber', round: 0.1 });
        for (const [y, color, name] of [[0.7, 'danger', 'heat'], [-4, 'energy', 'battery']] as const) {
          const x = color === 'danger' ? Math.min(-4.6 + speed * t, -4.6 + speed * hit) : -4.6 + speed * Math.min(t, brake) + speed * (clamp(t - brake, 0, stop) - clamp(t - brake, 0, stop) ** 2 / (2 * stop));
          rover(p, x, y, { size: 2.1, mood: color === 'danger' ? (t > hit ? 'dizzy' : 'calm') : t > brake ? 'happy' : 'calm' });
          tray(p, 4.2, y + 0.2, 2.3, 1.7, color);
          if (t < brake) p.label('motion', x, y + 2.75, 'velocity', 'up');
          const moves: Move[] = Array.from({ length: 10 }, (_, i) => (color === 'danger' ? [hit + 0.04 * i, 0, 1] : [brake + 0.35 + (i * stop) / 11, 0, i % 5 === 1 || i % 5 === 3 ? 2 : 1]));
          const piles: Pile[] = [{ x, y: y + 1.85, cols: 5, color: 'velocity', count: 10 }, { x: 4.2, y: y + 0.2, cols: 5, color, count: 0 }];
          if (color === 'energy') {
            piles.push({ x: 1.75, y: y + 0.2, cols: 2, color: 'danger', count: 0 });
            tray(p, 1.75, y + 0.2, 1, 1.7, 'danger');
            p.label('heat', 1.75, y + 2.05, 'danger', 'up');
            if (t > brake && t < brake + stop) p.arrow(x - 1, y + 0.7, -1.2, 0, 'force', { width: 0.24 });
          }
          marbles(p, piles, moves, t, 0.45, 0.8);
          p.label(name, 4.2, y + 2.05, color, 'up');
        }
      },
    },
    {
      say: 'This is the first ride again, with every {energy:joule} counted. Racing made {M:motion}, and the bumper at the end turned it into {Q:heat}.',
      alt: 'The rover races over the hill. Marbles move from the battery tray to motion, height and heat. At the bumper the motion drops into heat.',
      seconds: 9,
      still: 4.4,
      formula: 'B + M + H + Q = 50',
      twice: 'Twice as high: twice the {H:height} joules. Twice as fast: four times the {M:motion} joules.',
      numbers(_, t) {
        const { B, M: motion, H, Q } = at((t - START) / SLOW);
        return { B, M: motion, H, Q };
      },
      draw(p, t) {
        const time = (t - START) / SLOW, y = 1.7, { x } = at(time);
        p.floor(y - 0.35);
        ride(p, x, y, time >= CRASH ? 'dizzy' : at(time).B > 0 ? 'happy' : 'worried');
        p.box(5.82, y + 0.6, 0.32, 1.2, { fill: 'rubber', round: 0.08 });
        const piles = JARS.map(([, color], i): Pile => ({ x: -4.35 + 2.9 * i, y: -4.45, cols: 6, color, count: i === 0 ? FULL : 0 }));
        piles.forEach((pile, i) => {
          tray(p, pile.x, pile.y, 2.35, 3.9, pile.color);
          p.label(JARS[i][0], pile.x, -0.55, JARS[i][1], 'up');
        });
        marbles(p, piles, CHANGES, t - START, 0.39, 0.45);
      },
    },
    {
      say: 'A motor that only holds a load makes {Q:heat} too: twice the {force:force} gives four times the heat. In the game, the motor is your only brake.',
      alt: 'Two robots stand still and hold a crate. The robot with twice the load loses four marbles to heat while the other one loses one.',
      seconds: 7,
      still: 6.6,
      draw(p, t) {
        // Heat as in the game, 0.012 W per N²: 10 N make 1.2 J a second, 20 N make 4.8 J.
        const y = -4;
        p.floor(y);
        for (const [x, load, rate] of [[-3.2, 10, 1.2], [2.9, 20, 4.8]] as const) {
          const hold = y + 2.3;
          tray(p, x + 0.1, 1.5, 2.8, 2.6, 'danger');
          robot(p, x - 0.95, y, { size: 3.9, mood: load > 10 ? 'worried' : 'calm', look: 0.8, left: [x + 0.4, hold - 0.3], right: [x + 0.65, hold - 0.1] });
          for (let i = 0; i < load / 10; i++) p.box(x + 1.05, hold + 0.35 + 0.95 * i, 1.2, 0.9, { fill: 'wood', round: 0.08 });
          p.arrow(x + 2.05, hold - 0.4, 0, load * 0.11, 'force', { width: 0.26 });
          p.label(`${load} N`, x + 2.05, hold - 0.4, 'force', 'down');
          const n = Math.floor(rate * Math.min(t, 5));
          for (let i = 0; i < n; i++) {
            const born = (i + 1) / rate, k = ease(t, born, born + 0.4), cols = 6;
            p.disc(mix(x - 0.95, x + 0.1 + ((i % cols) - 2.5) * 0.45, k), mix(y + 1.8, 1.5 + (Math.floor(i / cols) + 0.5) * 0.45, k), 0.2, { fill: 'danger', thick: 0.05 });
          }
          p.label(`${n} J of heat`, x + 0.1, 4.2, 'danger', 'up');
        }
      },
    },
  ],
  live: { formula: 'B + M + H + Q = 50', say: () => 'Only {Q:heat} never comes back.' },
  won: ({ B, Q, back }) => `Home with {B:${num(B, 1)} J} to spare. {Q:${num(Q)} J} became heat and are gone. Braking with the motor put {B:${num(back, 1)} J} back into the battery.`,
});
