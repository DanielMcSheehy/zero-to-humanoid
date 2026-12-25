import { beam, clamp, cross, defineLesson, ease, mix, num, rings, robot, rover, tick, track } from '@lesson';
import type { Pen } from '@lesson';

const HIT = 0.9, FALSE = 0.2; // how often the tester beeps at a cracked part, and at a good one

/** The tester: a white box with a lamp that is red while it beeps. */
function tester(p: Pen, x: number, y: number, loud: boolean, t: number): void {
  p.box(x, y, 2, 1.3, { fill: 'shell', round: 0.2 });
  p.box(x, y - 0.85, 0.5, 0.5, { fill: 'graphite', round: 0.08 });
  p.disc(x, y + 0.1, 0.34, { fill: loud ? 'danger' : 'steel', thick: 0.05 });
  if (loud) rings(p, x, y + 0.1, t, { r: 1.7, color: 'danger' });
}
/** The iron part of the game, whole or opened. */
function block(p: Pen, x: number, y: number, open = 0): void {
  for (const side of [-1, 1]) {
    p.box(x + side * (0.36 + open), y, 0.7, 1.1, { fill: 'iron', round: 0.08 });
    p.box(x + side * (0.36 + open), y, 0.7, 0.2, { fill: 'steel', round: 0.02, thick: 0 });
  }
}

// Step 2: 100 parts in ten columns. The first column is cracked.
const CELL = 0.72;
const parts = Array.from({ length: 100 }, (_, i) => {
  const column = Math.floor(i / 10), row = i % 10, cracked = column === 0;
  // 9 of the 10 cracked ones beep, and 18 of the 90 good ones: two in every column.
  const beeps = cracked ? row !== 6 : (row + 3 * column) % 5 === 0;
  return { x: -5.1 + column * CELL, y: 3.1 - row * CELL, cracked, beeps };
});
const loud = parts.filter((o) => o.beeps);

/** Each clue multiplies one side: a beep the cracked one, a quiet test the good one. */
const FOR = HIT / FALSE, AGAINST = (1 - FALSE) / (1 - HIT);
const CLUES = [
  { name: 'the crate', color: 'signal', cracked: 1, good: 9 },
  { name: 'BEEP!', color: 'danger', cracked: FOR, good: 9 },
  { name: 'BEEP!', color: 'danger', cracked: FOR ** 2, good: 9 },
  { name: 'quiet', color: 'goal', cracked: FOR ** 2, good: 9 * AGAINST },
] as const;

// Step 5: the first echo is a false one, the others come from the wall. A square of the map starts at one in five.
const WALL = 4.55, ECHOES = [0.5, 1.9, 3.1, 4.3, 5.5];
function certainty(echoes: number, misses: number): number {
  const odds = (0.25 * FOR ** echoes) / AGAINST ** misses;
  return odds / (1 + odds);
}

export default defineLesson({
  symbols: {
    a: { name: 'cracked ones', color: 'danger', digits: 1 },
    b: { name: 'good ones', color: 'goal', digits: 1 },
    c: { name: 'chance of a crack', color: 'signal', unit: '%', times: 100 },
  },

  steps: [
    {
      say: 'A tester beeps because a part is cracked, but the robot opens it and nothing is wrong. Trusting every beep would waste many good parts.',
      alt: 'A part rolls under a tester. The lamp turns red and rings spread out. The robot opens the part. It is good, and the robot is puzzled.',
      seconds: 7,
      still: 5.8,
      draw(p, t) {
        const base = -2.6, x = track(t, [[0.2, -4.6], [1.4, -2.2], [2.9, -2.2], [4, 0.4]]), beeping = t > 1.6 && t < 2.9, open = 0.7 * ease(t, 4.4, 5);
        p.floor(base - 0.5);
        p.box(-0.9, base - 0.22, 9.8, 0.4, { fill: 'graphite', round: 0.2 });
        for (let i = 0; i < 9; i++) p.disc(-5.3 + i * 1.1, base - 0.22, 0.13, { fill: 'steel', thick: 0 });
        tester(p, -2.2, 0.9, beeping, t);
        block(p, x, base + 0.6, open);
        robot(p, 4, base - 0.5, { size: 5, look: -0.7, mood: t > 5 ? 'dizzy' : t > 1.6 ? 'worried' : 'calm', left: t > 4 ? [x + 0.4 + open, base + 1.4] : undefined });
        if (beeping) p.label('BEEP!', -2.2, 2, 'danger');
        if (t > 5) p.label('a good part', x, base + 1.7, 'goal');
        tick(p, x, base + 3.5, t - 5.1, 0.55);
      },
    },
    {
      say: 'Test 100 parts. The tester finds 9 of the 10 {danger:cracked} ones, but it also beeps at 18 {goal:good} ones, because there are so many of them.',
      alt: 'A hundred squares: one red column of cracked parts and nine green columns of good parts. Those that beep move out: 9 red ones and 18 green ones.',
      seconds: 9,
      still: 7.6,
      draw(p, t) {
        p.mat();
        const go = (i: number) => ease(t, 3.4 + 0.07 * i, 4.3 + 0.07 * i), scan = 3.4 - ease(t, 1, 3) * 7.2;
        for (const { x, y, cracked, beeps } of parts) {
          const quiet = !beeps && y > scan && t > 1;
          p.fade(quiet ? 0.28 : 1, () => { if (!beeps || t < 3.4) p.box(x, y, 0.6, 0.6, { fill: cracked ? 'danger' : 'goal', round: 0.1, thick: quiet ? 0 : 0.06 }); });
        }
        if (t >= 3.4) loud.forEach(({ x, y, cracked }, i) => {
          const k = go(i), column = Math.floor(i / 9), row = i % 9;
          p.box(mix(x, 3 + column * CELL, k), mix(y, 2.75 - row * CELL, k), 0.6, 0.6, { fill: cracked ? 'danger' : 'goal', round: 0.1 });
        });
        if (t > 1 && t < 3) p.line([[-5.8, scan], [1.5, scan]], 'signal', { width: 0.1 });
        if (t < 3.4) p.label('10 cracked, 90 good', -2.1, 3.7, 'signal');
        if (t > 3.4) p.label('beeps', 3 + CELL, 3.3, 'signal');
        if (t > 6.6) p.label('9 of 27 are cracked', 3 + CELL, -3.6, 'danger', 'down');
      },
    },
    {
      say: 'In another crate, the same beep tells you something else. Drag the border between {danger:cracked} and {goal:good} parts and watch the chance.',
      alt: 'A square stands for 100 parts. Its left part is cracked, its right part good. The filled areas beep. A column on the right shows the share of cracked parts among the beeps.',
      seconds: 4,
      drag: { share: { label: 'Cracked in the crate', min: 5, max: 95, value: 10, step: 1, unit: '%', at: ({ share }) => [-5.5 + 0.072 * share, -4] } },
      numbers: ({ share }) => {
        const a = share * HIT, b = (100 - share) * FALSE;
        return { a, b, c: a / (a + b) };
      },
      formula: 'c = a / (a + b)',
      twice: 'Twice as many {b:good ones} that beep: in a crate with few cracks, the {c:chance} almost halves.',
      draw(p, t, { share, a, b, c }) {
        const left = -5.5, low = -3.4, size = 7.2, edge = left + (size * share) / 100, glow = 0.85 + 0.15 * Math.sin(t * Math.PI);
        p.mat();
        p.box(left + size / 2, low + size / 2, size + 0.2, size + 0.2, { fill: 'white', round: 0.12 });
        const zone = (from: number, to: number, high: number, color: 'danger' | 'goal') => {
          p.area([[from, low], [to, low], [to, low + size], [from, low + size]], color, 0.14);
          p.fade(glow, () => p.area([[from, low], [to, low], [to, low + size * high], [from, low + size * high]], color, 1));
        };
        zone(left, edge, HIT, 'danger');
        zone(edge, left + size, FALSE, 'goal');
        p.line([[edge, -4], [edge, low + size]], 'player', { width: 0.12 });
        const x = 4.1, split = low + size * c;
        p.box(x, low + size / 2, 1.6, size + 0.2, { fill: 'white', round: 0.12 });
        p.area([[x - 0.7, low], [x + 0.7, low], [x + 0.7, split], [x - 0.7, split]], 'danger', 1);
        p.area([[x - 0.7, split], [x + 0.7, split], [x + 0.7, low + size], [x - 0.7, low + size]], 'goal', 1);
        if (share > 12) p.text(num(a), (left + edge) / 2, low + size * 0.45, { size: 0.7, color: 'white' });
        if (share < 82) p.text(num(b), (edge + left + size) / 2, low + size * 0.1, { size: 0.7, color: 'white' });
        p.label('100 parts', left + size / 2, low + size + 0.1, 'signal');
        p.label('one beep', x, low + size + 0.1, 'signal');
        p.label(`${num(100 * c)} %`, x - 0.7, split, 'signal', 'left');
      },
    },
    {
      say: 'Test again, starting from the last result. A beep makes the {danger:cracked} side 4.5 times as heavy, silence the {goal:good} side 8 times.',
      alt: 'Four columns show the chance of a crack. It starts at 10 percent. After a beep it is 33, after another beep 69. Then the tester stays quiet, and it falls to 22.',
      seconds: 9,
      still: 8,
      draw(p, t) {
        const low = -3.1, size = 5.4, at = (i: number) => -4.35 + 2.9 * i;
        p.floor(low);
        CLUES.forEach(({ name, color, cracked, good }, i) => {
          const from = CLUES[Math.max(0, i - 1)], k = ease(t, 0.3 + 1.9 * i, 1.1 + 1.9 * i), turned = ease(t, 0.9 + 1.9 * i, 1.7 + 1.9 * i);
          if (k <= 0) return;
          const share = mix(from.cracked / (from.cracked + from.good), cracked / (cracked + good), turned), red = size * share, x = mix(at(Math.max(0, i - 1)), at(i), k);
          p.box(x, low + size / 2, 1.7, size, { fill: 'goal', round: 0.1, thick: 0.06 });
          p.box(x, low + red / 2, 1.7, red, { fill: 'danger', round: 0.1, thick: 0 });
          p.text(num(turned > 0.5 ? cracked : from.cracked, (turned > 0.5 ? cracked : from.cracked) === FOR ? 1 : 0), x, low + red / 2, { size: 0.5, color: 'white' });
          p.text(num(turned > 0.5 ? good : from.good), x, low + (size + red) / 2, { size: 0.5, color: 'white' });
          p.label(`${num(100 * share)} %`, x, low + size + 0.1, 'signal');
          if (k > 0.98) p.text(name, x, low - 0.8, { size: 0.46, color: color === 'signal' ? 'ink' : color });
          if (i > 0 && k > 0.98) p.text(color === 'danger' ? '×4.5' : '×8', (at(i - 1) + at(i)) / 2, color === 'danger' ? low + 0.5 : low + size - 0.6, { size: 0.46, color });
        });
      },
    },
    {
      say: 'Robots draw maps this way. Every echo makes a wall more certain, and a single false echo fades again. In the game, read the crate first.',
      alt: 'A rover sends out beams. Each echo from the wall makes the wall on its map darker. Once an echo comes from an empty place. That square turns grey, and then fades again.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        const base = -3.2, cell = 1.25, now = ECHOES.findLastIndex((from) => t > from), since = now < 0 ? 0 : t - ECHOES[now], done = Math.max(0, now + (since > 0.35 ? 1 : 0)), real = Math.max(0, done - 1), wrong = now === 0;
        p.floor(base);
        rover(p, -4.3, base, { size: 2.6, wheels: 0 });
        for (let i = 0; i < 6; i++) for (let k = 0; k < 5; k++) {
          const x = WALL - (5 - i) * cell, y = base + 0.75 + k * cell, liar = i === 3 && k === 2;
          const c = i === 5 ? certainty(real, 0) : certainty(liar ? Math.min(1, done) : 0, i > 3 || liar ? real : done);
          p.box(x, y, cell - 0.1, cell - 0.1, { fill: 'white', round: 0.08, thick: 0 });
          p.fade(c, () => p.box(x, y, cell - 0.1, cell - 0.1, { fill: 'signal', round: 0.08, thick: 0.04 }));
          if (liar && t > 2.4) cross(p, x, y, t - 2.4, 0.3 * (1 - ease(t, 3.4, 3.8)));
        }
        if (now >= 0 && since < 0.8) beam(p, -3.2, -1.5, 0.12, ((wrong ? 2.05 : WALL - 0.6) + 3.2) * clamp(since / 0.35), 0.5, 'signal', 0.25);
        if (wrong && done > 0) p.label('false echo', 2.05, 3.4, 'signal');
        if (now > 0) p.label(`wall: ${num(100 * certainty(real, 0))} %`, WALL - 0.6, 3.4, 'signal');
      },
    },
  ],

  live: {
    formula: 'c = a / (a + b)',
    say: ({ decided }) => (decided ? 'Of 100 parts, so many would answer just like this one.' : 'The crate alone, before the tester says a word.'),
  },
  won: ({ beeps, chance, crate }) => `Two beeps from the crate with 1 crack in 50, and you kept the part: only {c:29 %}. ${beeps === 2 ? `Two beeps from one with 1 in ${crate}` : 'A third beep from such a crate'}: {c:${num(100 * chance)} %}, so you scrapped that one. ${beeps === 2 ? 'The crate counts as much as the beeps.' : 'Every clue counts, on top of the crate.'}`,
});
