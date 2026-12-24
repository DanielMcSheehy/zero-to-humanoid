import { DEG, cross, defineLesson, ease, num, tick } from '@lesson';
import type { P } from '@lesson';
import { polarSide } from './l8a-serial-lesson.ts';

const PIVOT: P = [-3.3, -0.4];

export default defineLesson({
  symbols: {
    b: { name: 'tilt', color: 'player', unit: '°', times: 1 / DEG },
    r: { name: 'reach', color: 'signal', unit: 'cm', times: 100 },
    a: { name: 'turn', color: 'signal', unit: '°' },
    d: { name: 'depth', color: 'goal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'A casting sits deep in a hot oven. A bent arm would scrape the mouth. This arm sends a straight boom in.',
      alt: 'An oven with a small mouth. A bent arm hits the rim. A straight boom slides through and reaches the casting.',
      seconds: 10,
      still: 8,
      draw(p, t) {
        const boom = t > 4.3, reach = 2.2 + 3.4 * ease(t, boom ? 4.6 : 0.6, boom ? 7.2 : 3.2);
        p.floor(-4.2);
        p.box(3.3, -0.3, 2.4, 2.6, { fill: 'stone', round: 0.1 });
        p.box(2.15, -0.3, 0.22, 1.15, { fill: '#1b2036', thick: 0 });
        p.box(3.5, -0.3, 0.45, 0.45, { fill: 'steel', round: 0.06 });
        if (!boom) {
          p.bar([-3.2, -2.4], [-0.4, 0.6], 0.28, { fill: 'danger' });
          p.bar([-0.4, 0.6], [1.6, -0.8], 0.24, { fill: 'danger' });
          if (t > 2.4) cross(p, 2.1, 0.7, t - 2.4, 0.5);
        } else {
          polarSide(p, PIVOT, 2 * DEG, reach);
          if (t > 7.3) tick(p, 3.5, 1.3, t - 7.3, 0.5);
        }
        p.label(boom ? 'straight in' : 'bent: hits', 0.2, 3.4, boom ? 'goal' : 'danger');
      },
    },
    {
      say: 'Two angles aim a line: {a:turn} and {b:tilt}. Then only {r:reach} moves. The boom stays on that line.',
      alt: 'A polar arm turns and tilts until a line points into an oven. Then the boom slides out along the line.',
      seconds: 11,
      still: 8,
      draw(p, t) {
        const tilt = -8 * DEG + 16 * DEG * ease(t, 0.4, 3.2), reach = 2.4 + 2.8 * ease(t, 5, 8);
        p.floor(-4.2);
        p.box(3.4, 0.15, 2.2, 2.3, { fill: 'stone', round: 0.1 });
        const tip = polarSide(p, PIVOT, tilt, reach);
        p.line([tip, [tip[0] + 2.4 * Math.cos(tilt), tip[1] + 2.4 * Math.sin(tilt)]], t > 3.4 ? 'goal' : 'signal', { width: 0.08, dash: true });
        p.label(t > 4.6 ? 'only reach' : 'aim the line', 0.4, 3.3, t > 4.6 ? 'goal' : 'signal');
      },
    },
    {
      say: 'Slide the {b:tilt}. The boom stays the same length. The tip rides an arc, still on a straight boom.',
      alt: 'A polar arm from the side. A yellow knob tilts the boom. The tip moves up and down on an arc.',
      drag: { b: { label: 'Tilt', min: -24 * DEG, max: 28 * DEG, value: -16 * DEG, step: DEG, at: ({ b }) => [PIVOT[0] + 4.6 * Math.cos(b), PIVOT[1] + 4.6 * Math.sin(b)] } },
      numbers: ({ b }) => ({ b, r: 0.6, d: 0.6, a: 4 }),
      draw(p, _, { b }) {
        p.floor(-4.2);
        p.box(3.3, PIVOT[1] + 4.8 * Math.sin(8 * DEG), 2.1, 2.2, { fill: 'stone', round: 0.1 });
        const tip = polarSide(p, PIVOT, b, 4.6);
        p.arc(...PIVOT, 4.6, -24 * DEG, 28 * DEG, 'white', { width: 0.07 });
        p.label(`${num(b / DEG)}°`, tip[0], tip[1] + 0.55, 'player', 'up');
      },
    },
    {
      say: 'The usual mistake: turn while the boom is still inside. Pull straight out first, then aim the next oven.',
      alt: 'The boom turns while still in the oven and hits the wall. Then it pulls out, turns, and aims again.',
      seconds: 10,
      still: 3.2,
      rule: 'Pull the boom in, aim the line, then slide only along that line.',
      draw(p, t) {
        const bad = t < 4.4, reach = bad ? 5.4 : 5.4 - 2.6 * ease(t, 4.5, 6.2) + 2.6 * ease(t, 7.2, 8.6);
        const tilt = bad ? 10 * DEG * ease(t, 0.6, 3.2) : 10 * DEG - 18 * DEG * ease(t, 6.3, 7.2);
        p.floor(-4.2);
        p.box(3.2, 0.35, 2.3, 2.4, { fill: 'stone', round: 0.1 });
        polarSide(p, PIVOT, tilt, reach);
        if (bad && t > 2.6) cross(p, 2.3, 1.4, t - 2.6, 0.5);
        if (!bad && t > 8.5) tick(p, 3.3, 1.8, t - 8.5, 0.5);
        p.label(bad ? 'turned too soon' : 'out, then turn', 0.2, 3.4, bad ? 'danger' : 'goal');
      },
    },
    {
      say: 'Unimate, the first factory robot, was this arm. In the game, wait until the line turns green, then reach.',
      alt: 'Three ovens around the arm. The aim line turns green at one mouth. The boom slides in, pulls out, and the casting goes to a tank.',
      seconds: 8,
      still: 5.2,
      draw(p, t) {
        const aimed = t > 2.2, reach = 2.5 + 2.7 * ease(t, 2.6, 5);
        p.floor(-4.2);
        p.box(3.3, 0.2, 2.1, 2.2, { fill: 'stone', round: 0.1 });
        p.box(-0.2, -3.3, 1.3, 0.7, { fill: 'sky', round: 0.08 });
        const tip = polarSide(p, PIVOT, 6 * DEG, aimed ? reach : 2.5);
        p.line([tip, [3.1, 0.35]], aimed ? 'goal' : 'signal', { width: 0.08, dash: true });
        p.label(aimed ? 'line is green' : 'aim first', 0.3, 3.3, aimed ? 'goal' : 'signal');
      },
    },
  ],
  live: {
    say: ({ a, b, r, held }) => (held ? 'Got it. Pull straight out, then turn.' : `Turn {a:${num(a)}°}, tilt {b:${num(b / DEG)}°}, reach {r:${num(100 * r)} cm}.`),
  },
  won: ({ a, b, r }) => `The last casting came out along one line: turn ${num(a)}°, tilt ${num(b / DEG)}°, reach {r:${num(100 * r)} cm}. The boom went in and out on that line.`,
});
