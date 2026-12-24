import { cross, defineLesson, ease, num, tick } from '@lesson';
import { gantry } from './l8a-serial-lesson.ts';

export default defineLesson({
  symbols: {
    x: { name: 'hand', color: 'goal', unit: 'mm', times: 1000 },
    s: { name: 'x motor', color: 'player', unit: 'mm', times: 1000 },
    y: { name: 'y motor', color: 'signal', unit: 'mm', times: 1000 },
    z: { name: 'height', color: 'signal', unit: 'mm', times: 1000 },
  },
  steps: [
    {
      say: 'A square cut needs straight sides. A jointed arm draws arcs. This machine has no joints that swing.',
      alt: 'A jointed arm tries to cut a square and leaves a curved bite. A gantry cuts a straight side.',
      seconds: 10,
      still: 7.6,
      draw(p, t) {
        const bad = t < 4.4, u = bad ? t : t - 4.4;
        p.mat();
        p.box(0, -0.2, 5.2, 3.4, { fill: 'steel', round: 0.08 });
        p.line([[-1.8, -1.2], [1.8, -1.2], [1.8, 1.2], [-1.8, 1.2], [-1.8, -1.2]], 'goal', { width: 0.1 });
        if (bad) {
          const a = -0.4 + 1.1 * ease(u, 0.4, 3.4);
          p.arc(0, -2.4, 2.6, 70 * Math.PI / 180, 70 * Math.PI / 180 + a, 'danger', { width: 0.12 });
          if (u > 3) cross(p, 2.3, 1.8, u - 3, 0.5);
        } else {
          const x = -1.8 + 3.6 * ease(u, 0.3, 3.2);
          p.line([[-1.8, -1.2], [x, -1.2]], 'player', { width: 0.12 });
          if (u > 3.2) tick(p, 2.3, 1.8, u - 3.2, 0.5);
        }
        p.label(bad ? 'arc: miss' : 'straight cut', 0, 3.5, bad ? 'danger' : 'goal');
      },
    },
    {
      say: 'Three rails: left-right, near-far, up-down. Move one motor, and the bit moves that far in a straight line.',
      alt: 'A gantry with three rails. The bridge slides sideways, the carriage slides along the bridge, and the bit drops.',
      seconds: 11,
      still: 7,
      draw(p, t) {
        const x = -2.4 + 4.8 * ease(t, 0.4, 3.6), z = 1.4 - 2.2 * ease(t, 6.2, 8.4);
        p.floor(-4.2);
        gantry(p, t < 5.4 ? x : 2.4, t < 5.4 ? 1.4 : z);
        p.label(t < 3.8 ? 'x rail' : t < 6 ? 'y is the other rail' : 'z drops', 0, 4.1, 'signal');
      },
    },
    {
      say: 'Drag the {s:x motor}. The {x:hand} moves the same millimetres. y and z stay where they are.',
      alt: 'A gantry from the front. A yellow knob slides the bridge. A ruler shows the same travel on the rail and at the bit.',
      drag: { s: { label: 'x motor', min: -0.18, max: 0.18, value: -0.12, step: 0.01, at: ({ s }) => [s * 18, 2.7] } },
      numbers: ({ s }) => ({ s, x: s, y: -0.08, z: 0.04 }),
      formula: 'x = s',
      twice: 'Twice the {s:motor} travel: twice the {x:hand} travel, in a straight line.',
      draw(p, _, { s, x }) {
        p.floor(-4.2);
        gantry(p, s * 18, 1.2);
        p.measure([-3.6, -3.3], [s * 18, -3.3], `${num(1000 * x)} mm`, 'goal');
        p.label('same number', s * 18, 3.6, 'player', 'up');
      },
    },
    {
      say: 'The usual mistake: move x and y at once while cutting. That draws a slanted line and spoils the plate.',
      alt: 'The bit is down. Both sliders move and the cut goes diagonally off the green square. Then one slider moves and the cut stays on the line.',
      seconds: 10,
      still: 3.4,
      rule: 'Cut with one rail at a time. Lift z before you change direction.',
      draw(p, t) {
        const bad = t < 4.5, u = bad ? ease(t, 0.4, 3.6) : ease(t - 4.5, 0.3, 3.4);
        p.mat();
        p.box(0, -0.3, 5.4, 3.6, { fill: 'steel', round: 0.08 });
        p.line([[-1.8, -1.3], [1.8, -1.3], [1.8, 1.3], [-1.8, 1.3], [-1.8, -1.3]], 'goal', { width: 0.1 });
        if (bad) {
          p.line([[-1.8, -1.3], [-1.8 + 3.2 * u, -1.3 + 2.2 * u]], 'danger', { width: 0.12 });
          if (u > 0.85) cross(p, 1.8, 1.8, t - 3.4, 0.5);
        } else {
          p.line([[-1.8, -1.3], [-1.8 + 3.6 * u, -1.3]], 'player', { width: 0.12 });
          if (u > 0.9) tick(p, 2.2, 1.8, t - 8, 0.5);
        }
        p.label(bad ? 'both at once' : 'one rail', 0, 3.5, bad ? 'danger' : 'goal');
      },
    },
    {
      say: 'Printers and big cutters use rails for this. In the game, follow the green outline: down, then only x or only y.',
      alt: 'A green square on a plate. The bit drops on a corner, cuts one side, lifts, and starts the next side.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const cut = ease(t, 1.2, 4.4), lift = t > 5;
        p.floor(-4.2);
        gantry(p, -2.2 + 4.4 * cut, lift ? 1.5 : -0.4);
        p.box(0, -2.5, 5.2, 0.2, { fill: 'steel', round: 0.04 });
        p.line([[-2.2, -2.35], [2.2, -2.35]], 'goal', { width: 0.1 });
        p.label(lift ? 'lift, then turn' : 'one side', 0, 3.6, 'signal');
      },
    },
  ],
  live: {
    formula: 'x = s',
    say: ({ x, y, z }) => `Hand {x:${num(1000 * x)} mm}, y {y:${num(1000 * y)} mm}, z {z:${num(1000 * z)} mm}.`,
  },
  won: ({ bad }) => `Both parts dropped out. You left ${num(100 * bad, 1)} cm of wrong cut. Straight sides came from moving one rail at a time.`,
});
