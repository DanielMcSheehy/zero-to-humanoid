import { cross, defineLesson, ease, mix, num, swing, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { air, hand, turnOf } from './learn-l8b-soft.ts';

// The felt of the game: 17 mm thick, 0.2 kg, and 0.24 N of hold for every mm that the needles go in.
const FELT = 0.017, GRIP = 240, WEIGHT = 0.2 * 9.81, SLANT = 0.6;

/** The plate of the hand, seen from the side. Its underside is at `y`. */
function plate(p: Pen, x: number, y: number, w: number, mood: 'calm' | 'happy' | 'worried' = 'calm'): void {
  hand(p, x, y + 0.42, Math.min(w, 3.4), mood);
  p.box(x, y + 0.2, w, 0.4, { fill: 'steel', round: 0.06 });
}
/** Two needles that lean towards each other by `lean`, sticking out `deep` below `y`. */
function needles(p: Pen, x: number, y: number, half: number, deep: number, lean: number): void {
  if (deep < 0.03) return;
  for (const side of [-1, 1]) {
    const tip: P = [x + side * (half - deep * Math.tan(lean)), y - deep], root: P = [x + side * half, y];
    p.shape([[root[0] - 0.09, root[1]], [root[0] + 0.09, root[1]], tip], { fill: 'graphite', thick: 0.02 });
  }
}
/** A piece of cloth that hangs down at its ends by `sag`. `y` is the top of its middle. */
function cloth(p: Pen, x: number, y: number, w: number, thick: number, sag: number, fill: string): void {
  const at = (u: number, low: number): P => [x + u * (w / 2) * (1 - 0.06 * sag), y - low - sag * Math.max(0, Math.abs(u) - 0.35) ** 2 * 2];
  const top = Array.from({ length: 21 }, (_, i) => at(-1 + i / 10, 0)), low = Array.from({ length: 21 }, (_, i) => at(1 - i / 10, thick));
  p.shape([...top, ...low], { fill, thick: 0.08 });
  for (let i = 1; i < 14; i++) { const u = -1 + i / 7; p.line([at(u, thick * 0.2), at(u + 0.03, thick * 0.8)], 'white', { width: 0.05, alpha: 0.45 }); }
}

// --- The drag: 1 mm is 0.17 units.
const MM = 0.17, TOP = 0.9, MID = -2.3;

export default defineLesson({
  symbols: {
    F: { name: 'hold', color: 'goal', unit: 'N', digits: 1 },
    g: { name: 'grip of the cloth', unit: 'N/mm', digits: 2, times: 1e-3 },
    x: { name: 'depth', color: 'player', unit: 'mm', times: 1e3 },
  },
  steps: [
    {
      say: 'A robot cannot lift cloth by suction, because it is full of holes, and {danger:air rushes through}. Two rows of short needles pick it up at once.',
      alt: 'A suction cup sits on a piece of cloth. Air streams up through the cloth, and the cup goes up alone. Then a plate pushes needles into the cloth and lifts it.',
      seconds: 10, still: 8.4,
      draw(p, t) {
        const [i, s] = turnOf(t, 5, 2), table = -3.5, thick = 0.6, lie = table + thick + 0.05, down = 3 * (1 - ease(s, 0.1, 1.1));
        p.floor(table);
        if (i === 0) {
          const y = lie + down + 2 * ease(s, 3.2, 4.2);
          cloth(p, 0, lie, 8, thick, 0, 'sky');
          hand(p, 0, y + 1.5, 2.6, s > 2 ? 'worried' : 'calm');
          p.box(0, y + 1.3, 0.8, 0.5, { fill: 'steel', round: 0.05 });
          p.shape([[-1.5, y], [-1, y + 0.8], [-0.45, y + 1.15], [0.45, y + 1.15], [1, y + 0.8], [1.5, y]], { fill: 'rubber', round: 0.08 });
          if (s > 1.2 && s < 3.4) for (let k = 0; k < 12; k++) {
            const u = (t * 0.9 + k / 12) % 1, x = -1.1 + (k % 6) * 0.44;
            air(p, mix(x, 0, ease(u, 0.6, 1)), mix(table + 0.08, y + 1.3, u), 0.12);
          }
          if (s > 1.2 && s < 3.4) p.label('air comes through', 1.8, lie + 0.2, 'danger', 'right');
          cross(p, 4.6, 2.4, s - 3.4, 0.6);
        } else {
          const up = 2 * ease(s, 2.4, 3.6), y = lie + down + up, deep = 0.45 * ease(s, 1.3, 1.8);
          cloth(p, 0, lie + up, 8, thick, 0.9 * ease(s, 2.4, 3.4), 'sky');
          plate(p, 0, y, 4.4, up > 1 ? 'happy' : 'calm');
          needles(p, 0, y, 1.5, deep, SLANT);
          tick(p, 4.6, 2.4, s - 3.6, 0.6);
        }
      },
    },
    {
      say: 'Look close: cloth is threads with gaps. A thin {signal:needle} slips in between and pushes them aside. When it comes out, the gap closes.',
      alt: 'A close view of woven threads. A slanted needle slides in between them, the threads next to it move aside, and when it goes out they come back.',
      seconds: 7, still: 3.5,
      draw(p, t) {
        const k = ease(t, 0.6, 2.8) - ease(t, 4.4, 6.4), dir: P = [-Math.sin(SLANT), -Math.cos(SLANT)], from: P = [2.6, 4.4], long = mix(1.2, 8.2, k), tip: P = [from[0] + dir[0] * long, from[1] + dir[1] * long];
        p.mat();
        // Threads seen from their ends, with one thread that weaves around each row.
        for (let j = 0; j < 4; j++) {
          const y = 1.7 - j * 1.5, row: P[] = [];
          for (let i = -4; i <= 4; i++) {
            const x0 = i * 1.35 + (j % 2) * 0.67;
            // How far the needle's line is, and whether the needle is already that deep.
            const line = from[0] + (dir[0] / dir[1]) * (y - from[1]), off = x0 - line, there = ease(long, (from[1] - y) / -dir[1] - 0.3, (from[1] - y) / -dir[1] + 0.8);
            row.push([x0 + there * Math.sign(off || 1) * 0.42 * Math.exp(-((off / 0.75) ** 2)), y]);
          }
          p.bleed(() => {
            const weave: P[] = row.flatMap(([x, yy], i): P[] => [[x, yy + (i % 2 ? 0.44 : -0.44)], ...(i < row.length - 1 ? [[(x + row[i + 1][0]) / 2, yy] as P] : [])]);
            p.line(weave, '#7fa9d6', { width: 0.2 });
            for (const [x, yy] of row) p.disc(x, yy, 0.34, { fill: 'sky' });
          });
        }
        p.shape([[from[0] - 0.17, from[1] + 0.12], [from[0] + 0.17, from[1] - 0.12], [tip[0] - 0.02, tip[1] - 0.02], [tip[0] - 0.05, tip[1]]], { fill: 'signal' });
        p.box(3.1, 4.55, 3.6, 0.5, { fill: 'steel' });
        p.label(t > 5.6 ? 'gone, and closed again' : k > 0.9 ? 'threads step aside' : 'needle', t > 5.6 ? -2.8 : k > 0.9 ? -2.8 : 3.4, t > 5.6 || k > 0.9 ? -4.1 : 3.2, k > 0.9 || t > 5.6 ? 'goal' : 'signal', t > 5.6 || k > 0.9 ? 'down' : 'right');
      },
    },
    {
      say: '{danger:Straight} needles slide out as they went in. {goal:Crossed} ones cannot, because the cloth would have to squeeze itself together.',
      alt: 'Two plates lift the same piece of cloth. The cloth slides off the straight needles. On the needles that lean towards each other it stays, with two arrows that squeeze it towards the middle.',
      seconds: 9, still: 5.5,
      draw(p, t) {
        const table = -3.5, thick = 1.3, up = 2.4 * ease(t, 1.6, 3.8), deep = 1.05 * ease(t, 0.3, 1), lie = table + thick + 0.05;
        p.floor(table);
        // The straight ones lose it on the way up.
        const slip = ease(t, 2.4, 3.6), y = lie + up, fall = Math.max(0, t - 3.6), low = Math.max(lie, y - slip * deep - 5 * fall * fall);
        cloth(p, -3, low, 4.8, thick, 0.35 * ease(t, 1.8, 2.8) * (low > lie + 0.02 ? 1 : 0), 'rose');
        plate(p, -3, y, 4.2, t > 3.4 ? 'worried' : 'calm');
        needles(p, -3, y, 1.2, deep, 0);
        cloth(p, 3, y, 4.8, thick, 0.35 * ease(t, 1.8, 2.8), 'rose');
        plate(p, 3, y, 4.2, t > 3.4 ? 'happy' : 'calm');
        needles(p, 3, y, 1.2, deep, SLANT);
        const k = ease(t, 2, 3);
        if (k > 0) for (const side of [-1, 1]) p.arrow(3 + side * 2, y - 0.62, -side * 1.05 * k, 0, 'force', { width: 0.3 });
        p.label('straight', -3, -3.9, 'danger', 'down');
        p.label('crossed', 3, -3.9, 'goal', 'down');
        cross(p, -0.7, 0.9, t - 4, 0.5);
        tick(p, 0.7, 0.9, t - 4, 0.5);
      },
    },
    {
      say: 'Push them deeper, and every millimetre {F:holds} more. But look where this layer ends. Go too deep, and you lift {danger:two layers}.',
      alt: 'Needles go into the top layer of a pile, as deep as the yellow knob says. A bar grows past the line of the weight. When the tips reach the next layer, that one turns red.',
      seconds: 4, still: 2,
      drag: { x: { label: 'Needle depth', min: 0, max: 0.024, value: 0.003, step: 0.001, at: ({ x }) => [-5, TOP - x * 1e3 * MM] } },
      numbers: ({ x }) => ({ g: GRIP, F: GRIP * x }),
      formula: 'F = g * x',
      twice: 'Twice the {x:depth}: twice the {F:hold}. Every cloth has its own grip per millimetre.',
      draw(p, t, { x, F }) {
        const mm = x * 1e3, two = x > FELT, holds = F >= WEIGHT, bob = 0.06 * swing(t, 4) * (holds ? 1 : 0), thick = FELT * 1e3 * MM;
        p.floor(-4.4);
        cloth(p, MID, TOP - thick - 0.06, 5, 2.2, 0, two ? 'danger' : 'mint');
        cloth(p, MID, TOP, 5, thick, 0, 'rose');
        plate(p, MID, TOP + 0.05 + bob, 4.4, two ? 'worried' : holds ? 'happy' : 'calm');
        needles(p, MID, TOP + 0.05, 1.95, mm * MM, 0.42);
        p.line([[-5, TOP], [-5, TOP - 24 * MM]], 'white', { width: 0.1 });
        p.line([[-5.3, TOP - mm * MM], [0.6, TOP - mm * MM]], 'player', { width: 0.05, dash: true });
        p.measure([0.75, TOP], [0.75, TOP - thick], '17 mm', 'signal', { side: 'right' });
        // Hold and weight on one scale.
        const u = 0.95, y0 = -3.6;
        p.box(4.2, y0 + 2.9, 1.5, 6, { fill: 'white', round: 0.2 });
        if (F > 0) p.box(4.2, y0 + (F * u) / 2, 0.9, F * u, { fill: 'goal', round: 0.05, thick: 0 });
        p.line([[3.4, y0 + WEIGHT * u], [5, y0 + WEIGHT * u]], 'force', { width: 0.12 });
        p.label(`weight ${num(WEIGHT, 1)} N`, 3.5, y0 + WEIGHT * u, 'force', 'left');
        p.label(`${num(F, 1)} N`, 4.2, y0 + 6, 'goal', 'up');
        p.label(two ? 'two layers!' : holds ? 'it holds' : 'it slips off', MID, 3.2, two || !holds ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'Needles suit {goal:cloth, foam and felt}, but not glass or a balloon. In the game, look how {signal:thick} each layer is before you push.',
      alt: 'Needles lift a carpet and a block of foam. On glass they cannot get in. On a balloon they do, and it pops.',
      seconds: 11, still: 2.3,
      draw(p, t) {
        const [i, s] = turnOf(t, 2.75, 4), table = -3.5, thick = [0.7, 1.7, 0.3, 2.4][i], lie = table + thick + 0.05, down = 2.4 * (1 - ease(s, 0.05, 0.7)), good = i < 2, stab = ease(s, 0.8, 1.1), popped = i === 3 && s > 1.05;
        const up = 1.8 * ease(s, 1.3, 2), y = lie + (i === 2 ? 0.55 : 0) + down + up, deep = [0.5, 1.15, 0.5, 0.6][i];
        p.floor(table);
        if (good) cloth(p, 0, lie + up, 7, thick, (i === 0 ? 0.8 : 0.2) * ease(s, 1.3, 1.9), i === 0 ? '#b0524d' : 'mint');
        else if (i === 2) p.box(0, table + 0.18, 7, 0.3, { fill: '#bfe3ee', round: 0.04 });
        else if (!popped) {
          p.disc(0, table + 1.25, 1.2, { fill: '#e0573f' });
          p.disc(-0.4, table + 1.7, 0.2, { fill: 'white', thick: 0 });
        } else for (let k = 0; k < 9; k++) { const a = k * 0.7, w = 1 + 3 * ease(s, 1.05, 1.4); p.fade(1 - ease(s, 1.3, 2), () => p.box(w * Math.cos(a), table + 1.25 + 0.55 * w * Math.sin(a), 0.4, 0.22, { fill: '#e0573f', turn: a, thick: 0.03 })); }
        plate(p, 0, y, 4.4, good ? (up > 0.9 ? 'happy' : 'calm') : s > 1.1 ? 'worried' : 'calm');
        needles(p, 0, y, i === 3 ? 0.9 : 1.4, i === 2 ? 0.5 * stab : deep * stab, SLANT);
        p.label(['carpet', 'foam', 'glass: no way in', 'balloon'][i], 0, table - 0.3, good ? 'goal' : 'danger', 'down');
        if (good) tick(p, 4.6, 2.2, s - 1.9, 0.6);
        else cross(p, 4.6, 2.2, s - 1.4, 0.6);
      },
    },
  ],
  live: {
    formula: 'F = g * x',
    say: ({ W, x }) => (x > 0 ? `This layer weighs {force:${num(W, 1)} N}.` : 'The needles are not in the cloth.'),
    every: 0.2,
  },
  // Metres inside, millimetres for the player.
  won: ({ d0, d1, d2 }) => `Deep enough to carry, too short for the next layer: {x:${num(1e3 * d0)} mm} into 26 mm of foam, {x:${num(1e3 * d1)} mm} into 10 mm of fleece, {x:${num(1e3 * d2)} mm} into 17 mm of felt.`,
});
