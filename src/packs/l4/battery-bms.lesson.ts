import { chip, clamp, cross, defineLesson, during, ease, mix, num, robot, rover, tick, wire } from '@lesson';
import type { P, Pen } from '@lesson';
import { warmth } from './learn-l4-power.ts';

const CELLS = [0.3, 0.75, 0.45, 0.6]; // how full they are at the start of the game
const percent = (level: number) => `${num(level * 100)} %`;

interface Cell { x: number; y: number; w: number; h: number }
/** A cell as a glass, `level` from 0 to 1. Charge above `usable` is pale: it is there, but nobody can use it. */
function cell(p: Pen, { x, y, w, h }: Cell, level: number, { usable = 1, bad = false } = {}): void {
  const pad = 0.12, inside = h - 2 * pad, below = Math.min(level, usable);
  p.box(x, y + h + 0.1, w * 0.4, 0.26, { fill: 'steel', round: 0.06 });
  p.box(x, y + h / 2, w, h, { fill: bad ? '#f3c3cc' : '#e4eef6', round: 0.18 });
  if (level > below + 0.005) p.fade(0.3, () => p.box(x, y + pad + (inside * (below + level)) / 2, w - 2 * pad, inside * (level - below), { fill: 'electric', round: 0.05, thick: 0 }));
  if (below > 0.005) p.box(x, y + pad + (inside * below) / 2, w - 2 * pad, inside * below, { fill: bad ? 'danger' : 'electric', round: 0.05, thick: 0 });
}
const top = ({ y, h }: Cell, level: number) => y + 0.12 + (h - 0.24) * level;
/** One wire through all cells: out at the top of one, in at the bottom of the next. */
function row(p: Pen, cells: readonly Cell[], flow: number): void {
  const { y, h, w } = cells[0], points: P[] = [[cells[0].x - w * 0.5 - 0.5, y - 0.25], [cells[0].x, y - 0.25], [cells[0].x, y + h + 0.38]];
  for (const next of cells.slice(1)) {
    const gap = next.x - w / 2 - 0.32;
    points.push([gap, y + h + 0.38], [gap, y - 0.25], [next.x, y - 0.25], [next.x, y + h + 0.38]);
  }
  points.push([cells[cells.length - 1].x + w * 0.5 + 0.5, y + h + 0.38]);
  wire(p, points, { flow, beads: 9 * cells.length, width: 0.1 });
}
const four = (y: number, h: number, w: number, pitch: number): Cell[] => CELLS.map((_, i) => ({ x: (i - 1.5) * pitch, y, w, h }));

export default defineLesson({
  symbols: {
    U: { name: 'usable', color: 'electric', unit: '%', times: 100 },
    c_1: { name: 'cell 1', unit: '%', times: 100 },
    c_2: { name: 'cell 2', unit: '%', times: 100 },
    c_3: { name: 'cell 3', unit: '%', times: 100 },
    c_4: { name: 'cell 4', unit: '%', times: 100 },
  },

  steps: [
    {
      say: 'A robot can stop halfway up a hill with plenty of charge left. Its battery has four cells, and it must quit when one of them is empty.',
      alt: 'A rover drives up a hill. Above it, the levels of four cells sink together. The first cell is empty half way up, and the rover stops, although the other three still hold charge.',
      seconds: 7,
      still: 6,
      draw(p, t) {
        const used = 0.3 * clamp((t - 0.8) / 3.4), k = used / 0.8, cells = four(0.35, 3.4, 1.5, 2.6), out = used >= 0.3;
        const foot: P = [-3.4, -4.3], peak: P = [3.4, -1.9], along = -0.1 + 1.05 * k, x = mix(foot[0], peak[0], along), y = mix(foot[1], peak[1], Math.max(0, along)), slope = Math.atan2(peak[1] - foot[1], peak[0] - foot[0]);
        p.floor(-4.3);
        p.bleed(() => p.shape([foot, peak, [7, peak[1]], [7, foot[1]]], { fill: 'wood' }));
        p.line([[5, -1.9], [5, -0.7]], 'graphite', { width: 0.08 });
        p.shape([[5, -0.7], [5.7, -0.95], [5, -1.2]], { fill: 'goal', thick: 0.04 });
        p.at(x, y, { turn: along > 0 ? slope : 0 }, () => rover(p, 0, 0, { size: 1.9, mood: out ? 'dizzy' : k > 0.3 ? 'worried' : 'happy', wheels: -9 * k }));
        row(p, cells, used * 2.2);
        cells.forEach((c, i) => {
          const left = CELLS[i] - used, empty = left < 0.005;
          cell(p, c, left, { bad: empty });
          if (!empty) p.text(percent(left), c.x, c.y + c.h - 0.5, { size: 0.5 });
        });
        if (out) {
          p.label('empty', cells[0].x, cells[0].y + 1.7, 'danger');
          p.spot(cells[0].x, cells[0].y + 0.5, 1, (t * 0.8) % 1, 'danger');
        }
      },
    },
    {
      say: 'The same current runs through all four cells, so they sink together. Only the charge below the line is {U:usable}. Fill cell 1.',
      alt: 'Four cells with 75, 45 and 60 percent, and a first one that can be filled. A line at the level of the weakest cell runs across all of them. What lies above it is pale.',
      drag: { c_1: { label: 'Charge in cell 1', min: 0.05, max: 1, value: 0.15, step: 0.01, at: ({ c_1 }) => [-4.05, top(four(-3.55, 6.8, 1.7, 2.7)[0], c_1)] } },
      numbers: ({ c_1 }) => ({ c_2: CELLS[1], c_3: CELLS[2], c_4: CELLS[3], U: Math.min(c_1, CELLS[1], CELLS[2], CELLS[3]) }),
      formula: 'U = min(c_1, c_2, c_3, c_4)',
      twice: 'More in the weakest cell: more to {U:use}. More in any other cell: nothing gained.',
      draw(p, t, { c_1, U }) {
        const cells = four(-3.55, 6.8, 1.7, 2.7), levels = [c_1, ...CELLS.slice(1)], weakest = levels.indexOf(U), y = top(cells[0], U);
        p.mat();
        row(p, cells, t * 0.06);
        cells.forEach((c, i) => {
          cell(p, c, levels[i], { usable: U });
          p.text(`${i + 1}`, c.x, c.y + c.h + 0.85, { size: 0.55, color: 'white' });
          p.text(percent(levels[i]), c.x, -4.35, { size: 0.55, color: 'white' });
        });
        p.line([[-5.3, y], [5.3, y]], 'signal', { width: 0.1, dash: true });
        p.spot(cells[weakest].x, y, 0.9, (t * 0.7) % 1, 'electric');
        p.label(`usable ${percent(U)}`, 2.7, y, 'electric', y < -2 ? 'up' : 'down');
      },
    },
    {
      say: 'Charging lifts all of them too. One is full first, and more would {danger:burn} it. A resistor can drain that one: it turns charge into {energy:heat}.',
      alt: 'A charger fills two cells at the same speed. The right one is full while the left one is not, so the charger stops. A resistor drains the right cell and gets warm. Then both fill up together.',
      seconds: 11,
      still: 5.6,
      draw(p, t) {
        const first = 0.2 * clamp((t - 0.6) / 2), drain = 0.4 * clamp((t - 4) / 2.6), last = 0.4 * clamp((t - 7.2) / 2.4);
        const cells: Cell[] = [{ x: -1.7, y: -3.4, w: 2.1, h: 6.4 }, { x: 1.7, y: -3.4, w: 2.1, h: 6.4 }], levels = [0.4 + first + last, 0.8 + first - drain + last];
        const charging = (first > 0 && first < 0.2) || (last > 0 && last < 0.4), draining = drain > 0 && drain < 0.4, full = t > 2.6 && t < 4.2;
        p.mat();
        p.box(-4.8, -1.6, 1.5, 3, { fill: 'graphite', round: 0.25 });
        p.shape([[-4.7, -0.5], [-5.15, -1.7], [-4.8, -1.7], [-4.9, -2.7], [-4.45, -1.4], [-4.8, -1.4]], { fill: charging ? 'goal' : 'stone', thick: 0 });
        row(p, cells, (first + last) * 2.4);
        cells.forEach((c, i) => cell(p, c, levels[i], { bad: i === 1 && full }));
        const line = top(cells[0], 1);
        p.line([[-3.1, line], [3.1, line]], 'goal', { width: 0.12 });
        p.label('full', -3.1, line, 'goal', 'left');
        const clip = 3.7 + 0.9 * (1 - ease(t, 3.3, 4) + ease(t, 6.7, 7.2));
        wire(p, [[clip - 0.8, 1.6], [clip + 0.6, 1.6], [clip + 0.6, -1.8], [clip - 0.8, -1.8]], { width: 0.12, ...(draining && { flow: t * 0.4, beads: 7 }) });
        p.box(clip + 0.6, -0.1, 0.8, 1.7, { fill: draining ? 'energy' : 'stone', round: 0.25 });
        warmth(p, clip + 0.6, 1.85, t, draining ? 0.8 : 0);
        if (full) {
          cross(p, 1.7, 3.95, t - 2.6, 0.55);
          p.label('stop charging', 1.3, 3.95, 'danger', 'left');
        }
        if (draining) p.label('charge becomes heat', 3.2, -3.2, 'energy', 'down');
        if (last > 0) p.label(last < 0.4 ? 'up together' : 'both full', 0, line - 1.2, 'goal', 'down');
        tick(p, 0, 4, t - 9.7, 0.6);
      },
    },
    {
      say: 'A BMS board watches every cell. It cuts the power before one gets too full or too empty. In the game, you are that board.',
      alt: 'A board called BMS has a wire to each of four cells. When one cell reaches the upper line while charging, a switch opens. When another reaches the lower line while driving, it opens again.',
      seconds: 9,
      still: 7.4,
      draw(p, t) {
        // Charge until the fullest is full, then drive until the weakest is empty.
        const up = 0.17 * clamp((t - 0.5) / 2.2), down = 0.63 * clamp((t - 4) / 2.8), levels = [0.46, 0.83, 0.68, 0.74].map((level) => level + up - down);
        const full = t > 2.7 && t < 3.9, empty = t > 6.8, open = full || empty, cells = four(-3.3, 3.9, 1, 1.55).map((c) => ({ ...c, x: c.x - 2.6 })), worst = full ? 1 : 0;
        p.floor(-3.9);
        row(p, cells, (up - down) * 1.6);
        cells.forEach((c, i) => cell(p, c, levels[i], { bad: open && i === worst }));
        cells.forEach((c, i) => p.line([[c.x + 0.15, 0.95], [c.x + 0.15, 1.9 + 0.22 * i], [-1.9, 1.9 + 0.22 * i], [-1.9, 2.6]], open && i === worst ? 'danger' : 'signal', { width: open && i === worst ? 0.14 : 0.07 }));
        chip(p, -1.9, 3.4, 'BMS', { w: 3, h: 1.4, legs: 6 });
        // The switch in the thick wire to the robot.
        wire(p, [[-0.4, 3.4], [2, 3.4]], { width: 0.16 });
        const lift = open ? 0.75 : 0;
        p.bar([2, 3.4], [2 + 1.4 * Math.cos(lift), 3.4 + 1.4 * Math.sin(lift)], 0.24, { fill: open ? 'danger' : 'goal' });
        p.disc(2, 3.4, 0.2, { fill: 'graphite' });
        wire(p, [[3.4, 3.4], [4.35, 3.4], [4.35, 0.75]], { width: 0.16 });
        robot(p, 4.35, -3.9, { size: 4.6, mood: empty ? 'worried' : 'calm', look: -0.7 });
        for (const [level, color, text] of [[1, 'goal', 'full 4.2 V'], [0, 'danger', 'empty 3 V']] as const) {
          p.line([[-5.6, top(cells[0], level)], [0.5, top(cells[0], level)]], color, { width: 0.08 });
          p.label(text, 0.45, top(cells[0], level), color, 'right');
        }
        const now = during(t, 2.7, 3.9) + ease(t, 6.8, 7.1);
        if (open) p.fade(now, () => p.label('power off', 2.6, 4.2, 'danger', 'right'));
      },
    },
  ],

  live: {
    formula: 'U = min(c_1, c_2, c_3, c_4)',
    say: () => 'The robot can use only what the weakest cell has.',
  },
  won: ({ went, used, first }) => `You drove off with ${percent(went)} in the weakest cell. The climb took {U:${percent(used)}} from every cell at once: at the start, cell 1 had only ${percent(first)}.`,
});
