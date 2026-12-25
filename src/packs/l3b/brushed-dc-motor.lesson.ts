import { axes, battery, clamp, DEG, defineLesson, ease, num, rover, TAU, wire } from '@lesson';
import type { P, Pen } from '@lesson';

// The motor of the game: 4 N for every ampere on each long wire, 11.5 cm from the shaft, and 20 ohms.
const PUSH = 4, REACH = 0.115, OHM = 20;
const BACK: P = [1, 0.62]; // half the way from the front of the machine to its back, in the picture

/** The two magnets, with a gap of 2 * `gap` between them. */
function magnets(p: Pen, x: number, y: number, gap: number, h: number, w = 1.3): void {
  for (const [side, fill, name] of [[-1, 'rose', 'N'], [1, 'sky', 'S']] as const) {
    const mx = x + side * (gap + w / 2);
    p.box(mx, y, w, h, { fill, round: 0.14, thick: 0.16 });
    p.text(name, mx, y, { size: 0.8, color: 'white' });
  }
}

/**
 * The coil: two long wires that run from front to back, joined at the back. `turn` 0 is flat.
 * Current above 0 comes out of the wire at `turn`, towards you, and that wire is pushed up.
 */
function rotor(p: Pen, x: number, y: number, r: number, turn: number, current: number, flow: number, scale = 1): void {
  const [bx, by] = [BACK[0] * scale, BACK[1] * scale], w = 0.3 * scale;
  const at = (side: number, depth: number): [number, number] => [x + side * r * Math.cos(turn) + depth * bx, y + side * r * Math.sin(turn) + depth * by];
  const path = [at(-1, -1), at(-1, 1), at(1, 1), at(1, -1)];
  p.bar([x - bx, y - by], [x + bx, y + by], 0.42 * scale, { fill: 'steel' });
  for (let i = 1; i < 4; i++) p.bar(path[i - 1], path[i], w, { fill: 'brass' });
  if (Math.abs(current) > 0.01) wire(p, path, { color: 'electric', width: w * 0.5, flow: flow * Math.sign(current), beads: 9, bead: 'white' });
}

/** Two halves of a brass ring that turn with the coil, wired to its ends at `reach`. The half that touches the right brush is teal: its current comes towards you. */
function splitRing(p: Pen, x: number, y: number, r: number, turn: number, reach: number): void {
  for (const half of [0, 1]) {
    const middle = turn + half * Math.PI, live = Math.cos(middle) > 0;
    p.arc(x, y, r, middle - 80 * DEG, middle + 80 * DEG, live ? 'electric' : '#b0904f', { width: r * 0.42 });
  }
  for (const side of [-1, 1]) p.line([[x + side * r * Math.cos(turn), y + side * r * Math.sin(turn)], [x + side * reach * Math.cos(turn), y + side * reach * Math.sin(turn)]], 'electric', { width: 0.12 });
  for (const side of [-1, 1]) p.box(x + side * r * 1.52, y, r * 0.55, r * 0.5, { fill: 'graphite', round: 0.05 });
}

/** The coil swings up to `to` degrees and rests there, like on a real shaft. */
const settle = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-1.7 * t) * (Math.cos(3 * t) + 0.57 * Math.sin(3 * t)));

export default defineLesson({
  symbols: {
    F: { name: 'push', color: 'force', unit: 'N', digits: 1 },
    k: { name: 'magnet strength', unit: 'N/A' },
    I: { name: 'current', color: 'electric', unit: 'A', digits: 2 },
  },
  steps: [
    {
      say: 'The cheapest motor needs only magnets, wire and a battery. With {I:current}, the wire {F:jumps}. Turn the battery round, and it jumps the other way.',
      alt: 'A wire lies between a rose and a blue magnet. With current it jumps up. The battery turns round, the current runs backwards, and the wire jumps down.',
      seconds: 7,
      still: 2.2,
      draw(p, t) {
        const up = ease(t, 0.9, 1.25) * (1 - ease(t, 3, 3.3)), down = ease(t, 4.3, 4.65) * (1 - ease(t, 6.4, 6.7));
        const y = 1.1 + 1.2 * (up - down), on = up + down > 0.05, way = t < 3.6 ? 1 : -1, x = -0.2;
        const front: P = [x - 1.35, y - 0.85], back: P = [x + 1.35, y + 0.85];
        p.mat();
        magnets(p, 0, 1.1, 2.6, 4.6, 1.7);
        // The leads hang loose, so that the wire can jump.
        const cell: P = [-0.1, -3.3], turned = Math.PI * ease(t, 3.4, 4.1);
        const lead = (a: P, bend: P, b: P): P[] => Array.from({ length: 15 }, (_, i) => { const k = i / 14, q = 1 - k; return [q * q * a[0] + 2 * q * k * bend[0] + k * k * b[0], q * q * a[1] + 2 * q * k * bend[1] + k * k * b[1]]; });
        const loop = [...lead([cell[0] - 0.9, cell[1]], [-3.4, -2.6], front), ...lead(back, [4.2, -1.4], [cell[0] + 0.9, cell[1]])];
        p.line(loop, 'graphite', { width: 0.14 });
        p.bar(front, back, 0.42, { fill: 'brass' });
        if (on) wire(p, loop, { color: 'electric', width: 0.16, flow: -t * 0.35 * way, beads: 16, bead: 'white' });
        p.at(...cell, { turn: turned - Math.PI / 2 }, () => battery(p, 0, -0.05, { size: 1.75 }));
        if (up > 0.1) p.arrow(x, y + 0.3, 0, 1.7 * up, 'force', { width: 0.42 });
        if (down > 0.1) p.arrow(x, y - 0.3, 0, -1.7 * down, 'force', { width: 0.42 });
      },
    },
    {
      say: 'Bend the wire into a coil, and one side is {F:pushed up}, the other down. It turns until it stands upright, and there it is {danger:stuck}.',
      alt: 'A coil between two magnets turns a quarter turn and stops upright. The current flips, it turns half a turn, and stops upright again.',
      seconds: 8,
      still: 3.2,
      draw(p, t) {
        const flipped = t > 4.2, turn = (flipped ? 95 + 180 * settle(t - 4.25) : 95 * settle(t - 0.5)) * DEG, way = flipped ? -1 : 1;
        // Friction holds it a little past upright, so the flipped push takes it onwards.
        const x = 0, y = 0.6, r = 2.35, stuck = (t > 2.3 && !flipped) || t > 6.4;
        p.mat();
        magnets(p, x, y, 3.65, 5.4);
        rotor(p, x, y, r, turn, way, t * 0.3);
        for (const side of [-1, 1]) {
          const ax = x + side * r * Math.cos(turn) - BACK[0] * 0.75, ay = y + side * r * Math.sin(turn) - BACK[1] * 0.75;
          p.arrow(ax, ay, 0, side * way * 1.7, 'force', { width: 0.36 });
        }
        if (stuck) p.label('up and down only stretch it', 0.2, -4.2, 'danger', 'down');
        else if (flipped) p.label('current flipped', 0.2, -4.2, 'electric', 'down');
      },
    },
    {
      say: 'Turn it by hand. Two brushes touch a {I:split ring}, which reverses the {I:current} at every half turn, so the coil never turns back.',
      alt: 'A coil with a split ring and two brushes. Below, a graph of the twist: it sinks to zero whenever the coil is upright, and rises again.',
      seconds: 4,
      still: 2,
      drag: { a: { label: 'Coil angle', min: 0, max: 360, value: 75, step: 5, unit: '°', at: ({ a }) => [2.1 * Math.cos(a * DEG) - 0.75, 1.7 + 2.1 * Math.sin(a * DEG) - 0.47] } },
      draw(p, t, { a }) {
        const turn = a * DEG, x = 0, y = 1.7, r = 2.1, way = Math.cos(turn) >= 0 ? 1 : -1, reach = Math.cos(turn);
        // 0.3 A, as from the battery at 6 V.
        const twist = (angle: number) => 2 * PUSH * 0.3 * REACH * 100 * Math.cos(angle * DEG);
        p.mat();
        magnets(p, x, y, 3.3, 4.9);
        rotor(p, x, y, r, turn, way, t * 0.25, 0.75);
        splitRing(p, x - 0.75, y - 0.47, 0.72, turn, r);
        if (Math.abs(reach) > 0.04) for (const side of [-1, 1]) {
          p.arrow(x + side * r * reach + 0.25, y + side * r * Math.sin(turn) + 0.15, 0, side * way * 1.05, 'force', { width: 0.32 });
        }
        const graph = axes(p, { x: 0, y: -3.1, w: 11.2, h: 3.3, from: [0, -32], to: [360, 36], names: ['coil °', 'twist'], marksX: [90, 180, 270], marksY: [0] });
        graph.curve(twist, 'danger', { width: 0.07, dash: true });
        graph.curve((angle) => Math.abs(twist(angle)), 'torque');
        graph.dot(a, Math.abs(twist(a)), 'torque', 0.2);
        if (Math.abs(reach) > 0.3) p.label('without the ring', ...graph.at(180, -27), 'danger', 'up');
        else p.label('upright: ring flips', ...graph.at(a < 180 ? 90 : 270, 0), 'electric', 'up');
      },
    },
    {
      say: 'More volts drive more {I:current} through the wire, and the {F:push} grows with it. Every tenth of an ampere lifts one more weight.',
      alt: 'A wire floats in front of a magnet and carries weights. When the current rises from 0.3 to 0.6 ampere, it carries six weights instead of three.',
      seconds: 8,
      still: 7.2,
      formula: 'F = k * I',
      twice: 'Twice the {I:current}: twice the {F:push}. Stronger magnets help as well.',
      numbers: (_, t) => {
        const I = (3 + Math.round(clamp((t - 2) / 2.4) * 3)) / 10;
        return { k: PUSH, I, F: PUSH * I };
      },
      draw(p, t, { I, F }) {
        const weights = Math.round(I * 10), y = -0.7 + 0.07 * Math.sin(t * 5), high = 0.52;
        p.mat();
        p.box(0, 0.4, 7.4, 5.6, { fill: 'sky', round: 0.25, thick: 0.16 });
        p.text('S', -3, 2.5, { size: 0.9, color: 'white' });
        for (const side of [-1, 1]) p.line([[side * 3.1, y], [side * 4.5, y - 0.25], [side * 4.6, -3.6]], 'graphite', { width: 0.14 });
        p.bar([-3.1, y], [3.1, y], 0.36, { fill: 'brass' });
        wire(p, [[-3.1, y], [3.1, y]], { color: 'electric', width: 0.2, flow: t * 0.6 * I, beads: 1 + 2 * weights, bead: 'white' });
        p.arrow(0, y - 0.35 - 1 * F, 0, 1 * F, 'force', { width: 0.5 });
        for (let i = 0; i < weights; i++) p.box(0, y + 0.44 + i * high, 1.9, high - 0.06, { fill: i % 2 ? 'steel' : 'stone', round: 0.18 });
        p.box(0, -4.05, 9.8, 0.9, { fill: 'graphite', round: 0.2 });
        for (const side of [-1, 1]) p.disc(side * 4.6, -3.65, 0.22, { fill: 'brass' });
        p.label(`${num(I * OHM)} V`, 0, -4.05, 'electric', 'right');
        p.label(`${num(F, 1)} N`, 0.3, y - 0.6 - F / 2, 'force', 'right');
        p.label(`${num(I, 1)} A`, -2.2, y, 'electric', 'down');
      },
    },
    {
      say: 'Toys, pumps and small robots drive like this: just add a battery. In the game you do the job of the {I:ring} first, then it takes over.',
      alt: 'A small rover drives. A round window shows its motor: a coil turns between two magnets while a split ring flips the current.',
      seconds: 6,
      still: 1.2,
      draw(p, t) {
        const turn = t * TAU / 2, x = 2, y = 1.4;
        p.floor(-3.9);
        p.bleed(() => { for (let i = -5; i < 8; i++) p.box(i * 1.6 - ((t * 1.6) % 1.6), -4.05, 0.6, 0.14, { fill: 'white', thick: 0, round: 0.05 }); });
        rover(p, -2.9, -3.9, { size: 4.2, mood: 'happy', wheels: -t * 2.1 });
        p.line([[-1.6, -2.7], [0.2, -0.9]], 'graphite', { width: 0.1 });
        p.disc(x, y, 3.35, { fill: 'graphite' });
        p.disc(x, y, 3.15, { fill: 'white', thick: 0 });
        p.window(x, y, 3.15, () => {
          magnets(p, x, y, 2.1, 3.6, 1.2);
          rotor(p, x, y, 1.45, turn, Math.cos(turn) >= 0 ? 1 : -1, t * 0.4, 0.55);
          splitRing(p, x - 0.55, y - 0.34, 0.5, turn, 1.45);
        });
      },
    },
  ],
  live: {
    formula: 'F = k * I',
    say: ({ reach, ring }) => (ring ? 'The ring flips the {I:current} for you.' : `The {F:push} sits ${num(100 * reach)} cm beside the shaft.`),
  },
  won: ({ one, volts, I, F, flips }) => `One crate hung still at ${num(one, 1)} V, two at ${num(volts, 1)} V: {I:${num(I, 2)} A}, so {F:${num(F, 1)} N} on every wire. Before the ring, your ${num(flips)} flips did its work.`,
});
