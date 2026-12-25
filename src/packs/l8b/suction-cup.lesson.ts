import { cross, defineLesson, ease, mix, num, tick, track } from '@lesson';
import type { Pen } from '@lesson';
import { air, bounce, cup, gas, housing, stream, tryAll } from './learn-l8b-stick.ts';

const PUMP = 30e3; // Pa, the pump of the game
const TILE = 98; // N
const area = (r: number) => Math.PI * r * r;

const FLOOR = -3.4;
/** The ribbed crate of the game from the side, its top at `y`. Only `flat` to each side of the middle is smooth. */
function crate(p: Pen, x: number, y: number, flat = 1.35): void {
  p.box(x, y - 1.5, 8.4, 3, { fill: 'card', round: 0.1 });
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) p.box(x + side * (flat + 0.36 + i * 0.96), y + 0.1, 0.5, 0.3, { fill: 'wood', round: 0.04, thick: 0.04 });
  p.box(x, y - 0.04, flat * 2, 0.1, { fill: 'shell', round: 0, thick: 0 });
}

export default defineLesson({
  symbols: {
    F: { name: 'pull', color: 'force', unit: 'N' },
    p: { name: 'vacuum', color: 'pressure', unit: 'kPa', times: 1e-3 },
    A: { name: 'cup area', color: 'signal', unit: 'cm²', times: 1e4 },
  },
  steps: [
    {
      say: 'Fingers cannot get around a wide, flat tile. A rubber cup just lands on top and lifts it, and many warehouse robots pick boxes this way.',
      alt: 'Two fingers come down on a wide tile and cannot reach around it. Then a rubber cup lands on the tile and lifts it.',
      seconds: 8, still: 7,
      draw(p, t) {
        const top = FLOOR + 0.7, fingers = track(t, [[0, 1.2], [1.1, 0], [2.1, 0], [3, 7]]), y = track(t, [[2.6, 7], [4, 0], [4.8, 0], [6.2, 2.6]]), up = t > 4.8 ? y : 0;
        p.floor(FLOOR);
        p.box(0, FLOOR + 0.35 + up, 7, 0.7, { fill: 'sky', round: 0.06 });
        if (fingers < 6.9) p.bleed(() => {
          const squeeze = 1.7 - 0.35 * ease(t, 1.2, 1.5) + 0.35 * ease(t, 1.7, 2);
          housing(p, 0, top + 2.3 + fingers, { w: 4.2, mood: t > 1.2 ? 'worried' : 'calm' });
          for (const side of [-1, 1]) p.box(side * squeeze, top + 1.2 + fingers, 0.45, 2.4, { fill: 'graphite', round: 0.12 });
        });
        if (y < 6.9) p.bleed(() => cup(p, 0, top + y, 1.5, t > 5 ? 'happy' : 'calm'));
        if (t < 3) cross(p, 4.4, 1.2, t - 1.4, 0.6);
        else tick(p, 4.4, 1.2, t - 6, 0.6);
      },
    },
    {
      say: 'Air bumps against everything, all the time. Pump it out of the cup, and only the air below still {F:pushes}, so the tile stays up.',
      alt: 'A cup cut open, on a tile. Balls of air bump inside the cup and below the tile. A pump takes most balls out of the cup. Now the arrows from below win, and the tile stays up without its blocks.',
      seconds: 9, still: 6.6,
      draw(p, t) {
        const N = 15, tile = -1.1, inside = [-1.75, tile + 0.75, 1.75, 1.5] as const, gone = ease(t, 6, 7.2) * 3.2;
        p.mat();
        // The cup, cut open.
        p.shape([[-3.1, tile + 0.4], [-2.2, 2.1], [-0.55, 2.3], [-0.55, 4.6], [0.55, 4.6], [0.55, 2.3], [2.2, 2.1], [3.1, tile + 0.4]], { fill: 'rubber' });
        p.shape([[-2.55, tile + 0.4], [-1.95, 1.75], [-0.3, 1.95], [-0.3, 4.6], [0.3, 4.6], [0.3, 1.95], [1.95, 1.75], [2.55, tile + 0.4]], { fill: 'white', thick: 0 });
        let left = 0;
        for (let i = 0; i < N; i++) {
          const leaves = i < 11 ? 2 + i * 0.27 : Infinity, from = bounce(i, Math.min(t, leaves), inside), s = t - leaves;
          if (s <= 0) {
            left++;
            air(p, ...from, 0.14);
          } else if (s < 0.9) air(p, mix(from[0], 0, ease(s, 0, 0.4)), mix(from[1], 4.6, ease(s, 0.1, 0.9)), 0.14);
        }
        p.box(0, tile, 7.4, 0.8, { fill: 'sky', round: 0.06 });
        for (const side of [-1, 1]) if (gone < 3.1) p.bleed(() => p.box(side * (3.3 + gone), -3.1, 0.8, 3.2, { fill: 'wood', round: 0.06 }));
        gas(p, 16, t, [-2.6, -4.5, 2.6, tile - 0.6], 2, 0.14);
        const push = left / N;
        for (const x of [-1.5, 0, 1.5]) {
          p.arrow(x, tile + 0.45 + 1.7 * push, 0, -1.7 * push, 'force', { width: 0.34 });
          p.arrow(x, tile - 2.15, 0, 1.7, 'force', { width: 0.34 });
        }
        p.label(t < 2 ? 'air inside' : 'nearly empty', 2.4, 1.6, 'pressure', 'right');
        p.label(t < 2 ? 'both sides: a tie' : 'air pushes up', 0, -3.6, t < 2 ? 'signal' : 'force', 'down');
      },
    },
    {
      say: 'Every square centimetre of the cup carries 3 N. Make the cup wider until it holds the tile.',
      alt: 'A cup above a tile of 98 newtons, and the same cup from below, with a square for every square centimetre. A narrow cup goes up alone. A wide one lifts the tile.',
      seconds: 4, still: 2,
      drag: { r: { label: 'Radius of the cup', min: 0.01, max: 0.05, value: 0.02, step: 0.001, unit: 'cm', times: 100, digits: 1, at: ({ r }) => [3.5 + r * 40, 1.6] } },
      numbers: ({ r }) => ({ p: PUMP, A: area(r), F: PUMP * area(r) }),
      formula: 'F = p * A',
      twice: 'Twice the {A:area}: twice the {F:pull}. A cup twice as wide has four times the area.',
      draw(p, t, { r, F }) {
        const cm = 0.4, R = r * 100 * cm, x = -2.6, holds = F > TILE, floor = -2.4, bob = 0.12 * Math.sin((t / 4) * Math.PI * 2), y = floor + (holds ? 1.5 : 0) + (holds ? bob : 0), u = 0.0125;
        p.floor(floor);
        p.box(x, y + 0.3, 6.2, 0.6, { fill: 'sky', round: 0.06 });
        cup(p, x, y + 0.6 + (holds ? 0 : 0.9 + bob), R, holds ? 'happy' : 'worried');
        p.arrow(x - 2.55, y + 0.6, 0, F * u, 'force', { width: 0.36 });
        p.label(`${num(F)} N`, x - 2.45, y + 0.6 + F * u, 'force', 'up');
        p.arrow(x + 2.5, y, 0, -TILE * u, 'force', { width: 0.36 });
        p.label('tile 98 N', x + 2.5, y - TILE * u, 'force', 'down');
        p.label('30 kPa', x + 0.95, y + 2 + (holds ? 0 : 0.9 + bob), 'pressure', 'right');
        // The same cup from below, one square for each square centimetre.
        p.disc(3.5, 1.6, R + 0.1, { fill: 'rubber' });
        p.disc(3.5, 1.6, R, { fill: 'white', thick: 0 });
        p.window(3.5, 1.6, R, () => {
          for (let i = -5; i <= 5; i++) {
            p.line([[3.5 + i * cm, -1], [3.5 + i * cm, 4]], 'force', { width: 0.045 });
            p.line([[0, 1.6 + i * cm], [6, 1.6 + i * cm]], 'force', { width: 0.045 });
          }
        });
        p.label(`${num(area(r) * 1e4)} squares`, 3.5, -0.75, 'signal', 'down');
      },
    },
    {
      say: 'Here the lip sits on a rib, so air rushes in and the {p:vacuum} is gone. A smaller cup finds a spot that is flat all around.',
      alt: 'A wide cup stands on the ribs of a crate. Air streams in under its lip, the gauge stays low, and the cup goes up alone. A small cup fits on the flat spot, the gauge fills, and the crate comes up.',
      seconds: 10, still: 3,
      draw(p, t) {
        const small = t >= 5, s = small ? t - 5 : t, top = FLOOR + 3, y = small ? track(s, [[0, 5], [1, 0], [2.4, 0], [3.8, 1.1]]) : track(s, [[0, 1.2], [0.8, 0], [3, 0], [4.2, 5.2], [5, 5.2]]);
        const lift = small && s > 2.4 ? y : 0, on = small ? ease(s, 1.2, 1.7) : ease(s, 1, 1.4) - ease(s, 3, 3.2), vacuum = on * (small ? 30 : 1.1);
        p.floor(FLOOR);
        crate(p, -0.6, top + lift);
        const r = small ? 0.72 : 1.75, lip = top + y + (small ? 0 : 0.27);
        p.bleed(() => cup(p, -0.6, lip, r, small ? 'happy' : s > 1.4 ? 'worried' : 'calm'));
        if (!small && s > 1 && s < 3.4) for (const side of [-1, 1]) {
          stream(p, [[-0.6 + side * 3.2, top + 0.95], [-0.6 + side * 2.15, top + 0.2], [-0.6 + side * 1.3, lip + 0.12], [-0.6 + side * 0.4, lip + 0.35]], s, 6, 0.12);
          p.line([[-0.6 + side * 1.8, lip + 0.02], [-0.6 + side * 1.15, lip + 0.02]], 'danger', { width: 0.16 });
        }
        if (small && s > 1) p.line([[-0.6 - r, lip + 0.02], [-0.6 + r, lip + 0.02]], 'goal', { width: 0.16 });
        // The gauge of the pump.
        p.box(5.1, 1.3, 0.9, 5, { fill: 'white', round: 0.2 });
        if (vacuum > 0.3) p.box(5.1, -1 + (vacuum / 30) * 2.3, 0.6, (vacuum / 30) * 4.6, { fill: 'pressure', round: 0.1, thick: 0 });
        p.label(`${num(vacuum)} kPa`, 5, -1.3, 'pressure', 'down');
        if (small) tick(p, 5.1, 4.4, s - 2, 0.42);
        else cross(p, 5.1, 4.4, s - 1.8, 0.42);
      },
    },
    {
      say: 'Glass and smooth boxes suit a cup. A sponge or a net lets air through everywhere. Watch for {danger:red} on the lip when you play.',
      alt: 'A cup tries four things. It lifts a sheet of glass and a box. It cannot lift a sponge or a net: air streams through them.',
      seconds: 10.4, still: 6.6,
      draw(p, t) {
        const high = 1.5;
        tryAll(p, t, [
          { name: 'glass', holds: true, draw: (q, x, y) => { q.box(x, y + high / 2, 2.2, high, { fill: '#cfe4f5', round: 0.05 }); q.line([[x - 0.7, y + 0.4], [x - 0.1, y + 1.1]], 'white', { width: 0.12 }); } },
          { name: 'sponge', holds: false, draw: (q, x, y) => { q.box(x, y + high / 2, 2.1, high, { fill: '#f0d58c', round: 0.2 }); for (let i = 0; i < 9; i++) q.disc(x - 0.8 + (i % 5) * 0.4, y + 0.35 + ((i * 7) % 4) * 0.28, 0.11, { fill: '#c9a95c', thick: 0 }); } },
          { name: 'box', holds: true, draw: (q, x, y) => { q.box(x, y + high / 2, 2, high, { fill: 'card', round: 0.06 }); q.box(x, y + high / 2, 0.4, high, { fill: 'wood', round: 0, thick: 0 }); } },
          { name: 'net', holds: false, draw: (q, x, y) => { for (let i = 0; i < 5; i++) { q.line([[x - 1 + i * 0.5, y + 0.05], [x - 1 + i * 0.5, y + high]], '#5d7a52', { width: 0.12 }); if (i < 4) q.line([[x - 1, y + 0.05 + i * 0.48], [x + 1, y + 0.05 + i * 0.48]], '#5d7a52', { width: 0.12 }); } } },
        ], -3, high, (x, y, on, mood) => {
          const leaks = mood === 'worried' || (t % 5.2 > 2.6);
          if (on > 0.3 && leaks) for (const side of [-0.7, 0, 0.7]) stream(p, [[x + side * 1.2, y - 1.3], [x + side, y - 0.4], [x + side * 0.4, y + 0.3]], t, 4, 0.1);
          cup(p, x, y, 0.75, mood);
          if (on > 0.5) p.line([[x - 0.75, y + 0.02], [x + 0.75, y + 0.02]], leaks ? 'danger' : 'goal', { width: 0.16 });
        });
      },
    },
  ],
  live: { formula: 'F = p * A', say: ({ weight }) => (weight > 0 ? `This load weighs {force:${num(weight)} N}.` : '') },
  won: ({ big, small, lost }) => `The same {p:30 kPa} gave {F:${num(big)} N} under the big cup and {F:${num(small)} N} under the small one: only the {A:area} differs. ${lost === 0 ? 'You never lost the seal.' : `Air broke in ${lost === 1 ? 'once' : `${num(lost)} times`}.`}`,
});
