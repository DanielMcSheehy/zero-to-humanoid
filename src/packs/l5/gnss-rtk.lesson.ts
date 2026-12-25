import { clamp, cross, DEG, defineLesson, ease, mix, num, rover, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';

/** A satellite with two blue wings. */
function satellite(p: Pen, x: number, y: number, size = 1, turn = 0): void {
  p.at(x, y, { scale: size, turn }, () => {
    for (const s of [-1, 1]) {
      p.box(s * 0.95, 0, 1, 0.56, { fill: 'sky', round: 0.05, thick: 0.06 });
      p.line([[s * 0.95, -0.24], [s * 0.95, 0.24]], 'white', { width: 0.05 });
    }
    p.box(0, 0, 0.66, 0.8, { fill: 'shell', round: 0.1, thick: 0.08 });
    p.disc(0, -0.1, 0.17, { fill: 'graphite', thick: 0 });
  });
}
/** The base station: an antenna on three legs, on a mark in the ground. */
function base(p: Pen, x: number, y: number, h = 2): void {
  for (const s of [-0.55, 0, 0.55]) p.line([[x, y + h * 0.72], [x + s, y + 0.05]], 'iron', { width: 0.12 });
  p.box(x, y + h * 0.78, 0.2, h * 0.4, { fill: 'steel', round: 0.05 });
  p.box(x, y + h, 1.1, 0.34, { fill: 'brass', round: 0.14 });
}
/** The tractor from above, driving to the right. x, y is its antenna. */
function tractor(p: Pen, x: number, y: number, size = 1): void {
  p.at(x + 0.35 * size, y, { scale: size }, () => {
    for (const s of [-1, 1]) {
      p.box(-0.55, s * 0.72, 0.95, 0.38, { fill: 'rubber', round: 0.1 });
      p.box(0.65, s * 0.6, 0.6, 0.28, { fill: 'rubber', round: 0.08 });
    }
    p.box(0.1, 0, 1.9, 0.9, { fill: 'shell', round: 0.2 });
    p.box(-0.35, 0, 0.85, 0.98, { fill: 'sky', round: 0.14, thick: 0.05 });
    p.disc(-0.35, 0, 0.22, { fill: 'graphite', thick: 0.02 });
  });
}
/** The error of the air at one moment: it wanders slowly, a metre or two. */
const wander = (t: number): P => [1.25 + 0.5 * Math.sin(0.9 * t) + 0.2 * Math.sin(2.3 * t), 0.95 + 0.6 * Math.sin(1.3 * t + 1)];

export default defineLesson({
  symbols: {
    x: { name: 'place', color: 'goal', unit: 'm', digits: 1 },
    g: { name: 'GPS says', color: 'signal', unit: 'm', digits: 1 },
    e: { name: 'error', color: 'danger', unit: 'm', digits: 1 },
  },
  steps: [
    {
      say: 'A robot tractor must not drive on its plants. Satellites tell how {g:far} away they are, but the air delays their signals. So GPS is metres {e:off}.',
      alt: 'Three satellites each draw a circle, and the circles cross at a tractor. Then the circles grow a little too large and cross two metres away.',
      seconds: 9, still: 8.2,
      draw(p, t) {
        const sats: P[] = [[-4.3, 3.6], [0.2, 4], [4.3, 3.3]], me: P = [-0.4, -0.9], bad: P = [0.7, -2.9], k = ease(t, 4.6, 6.4), at: P = [mix(me[0], bad[0], k), mix(me[1], bad[1], k)];
        p.mat();
        tractor(p, ...me, 1.15);
        sats.forEach(([x, y], i) => {
          const r = Math.hypot(at[0] - x, at[1] - y), a = Math.atan2(at[1] - y, at[0] - x), grow = ease(t, 0.4 + i * 0.9, 1.6 + i * 0.9);
          p.bleed(() => {
            if (grow > 0) p.arc(x, y, r * grow, a - 0.55, a + 0.55, 'signal', { width: 0.11 });
            if (grow > 0) p.line([[x, y], [x + Math.cos(a) * r * grow, y + Math.sin(a) * r * grow]], 'signal', { width: 0.05, dash: true, alpha: 0.5 });
          });
          satellite(p, x, y, 0.95, [0.25, 0, -0.25][i]);
        });
        if (t > 3.6) p.disc(...at, 0.26, { fill: k > 0.2 ? 'danger' : 'goal', thick: 0.04 });
        if (k > 0.05) p.line([me, at], 'danger', { width: 0.12 });
        if (t > 3.6) p.label(k < 0.2 ? 'here!' : `GPS: ${num(2 * k, 1)} m off`, at[0] + 0.3, at[1], k < 0.2 ? 'goal' : 'danger', 'right');
      },
    },
    {
      say: 'Two receivers close together look up through the same air. So at every moment, both are {e:off by the same arrow}.',
      alt: 'A base station and a tractor from above. The GPS dot of each one wanders about, and both dots always move in step.',
      seconds: 9, still: 5,
      draw(p, t) {
        const spots: P[] = [[-4, -1.8], [0.9, 0]], big = 1.5, [ex, ey] = wander(t).map((x) => x * big);
        p.mat();
        // The base from above: three legs on a mark that somebody measured
        for (let i = 0; i < 3; i++) p.line([spots[0], [spots[0][0] + 0.95 * Math.cos((90 + 120 * i) * DEG), spots[0][1] + 0.95 * Math.sin((90 + 120 * i) * DEG)]], 'iron', { width: 0.16 });
        p.disc(...spots[0], 0.5, { fill: 'brass' });
        tractor(p, ...spots[1], 1.7);
        for (const [x, y] of spots) {
          for (let i = 24; i > 0; i--) {
            const [a, b] = wander(t - i * 0.14);
            p.fade(0.75 - i * 0.028, () => p.disc(x + a * big, y + b * big, 0.09, { fill: 'signal', thick: 0 }));
          }
          p.arrow(x, y, ex, ey, 'danger', { width: 0.32 });
          p.disc(x + ex, y + ey, 0.24, { fill: 'signal', thick: 0.03 });
          p.label('GPS says', x + ex + 0.1, y + ey, 'signal', 'right');
        }
        p.label('base station', spots[0][0], spots[0][1] - 0.9, 'signal', 'down');
        p.label('tractor', spots[1][0] + 0.4, spots[1][1] - 1.7, 'signal', 'down');
      },
    },
    {
      say: 'The base stands on a measured spot, so it can see the {e:error}, and the tractor takes it off. Make the air worse and compare.',
      alt: 'A metre scale with a base station at 2 metres and a tractor at 7. Both GPS dots move off by the same red arrow, and the corrected green pin stays on the tractor.',
      seconds: 6, still: 5,
      drag: { e: { label: 'Error of the air', min: 0.2, max: 3, value: 0.6, step: 0.1, at: ({ e }) => [-5.4 + 2 + e, 2.9] } },
      numbers: ({ e }) => ({ e, g: 7 + e, x: 7 }),
      formula: 'x = g - e',
      twice: 'Twice the {e:error}: both GPS dots jump twice as far. The {x:true place} stays put.',
      draw(p, t, { e, g }) {
        const road = -2.1, at = (m: number) => -5.4 + m, b = at(2), c = at(7), shake = 0.03 * Math.sin(t * 9);
        p.floor(road);
        for (let m = 0; m <= 10; m++) {
          p.line([[at(m), road - 0.02], [at(m), road - 0.26]], 'white', { width: 0.07 });
          if (m % 2 === 0) p.text(`${m} m`, at(m) + (m ? 0 : 0.1), road - 0.75, { size: 0.42 });
        }
        base(p, b, road, 2.4);
        rover(p, c, road, { size: 2.7, mood: 'happy' });
        p.line([[b, road + 2.6], [b, 2.9]], 'white', { width: 0.06, dash: true });
        p.line([[c, road + 2.3], [c, 2.9]], 'white', { width: 0.06, dash: true });
        p.arrow(b, 2.9, e, 0, 'danger', { width: 0.3 });
        p.arrow(c, 2.9, e, 0, 'danger', { width: 0.3 });
        p.disc(at(g), 2.9 + shake, 0.26, { fill: 'signal', thick: 0.03 });
        p.label(`base sees: ${num(e, 1)} m off`, b + 0.4, 3.35, 'danger', 'up');
        p.label(`GPS ${num(g, 1)} m`, at(g), 2.5, 'signal', 'down');
        // The correction, laid on backwards
        const k = ease(t % 6, 0.8, 2.2), tip = mix(at(g), c, k);
        p.line([[at(g), 0.95], [at(g), 2.6]], 'signal', { width: 0.05, dash: true, alpha: 0.6 });
        if (k > 0.02) p.arrow(at(g), 0.95, tip - at(g), 0, 'danger', { width: 0.24 });
        p.line([[c, road - 0.1], [c, 0.95]], 'goal', { width: 0.12 });
        p.disc(c, 0.95, 0.24, { fill: 'goal', thick: 0.03 });
        p.label('7.0 m', c - 0.2, 0.95, 'goal', 'left');
      },
    },
    {
      say: 'Plain GPS reads a scale with a mark every 300 m. RTK reads the {g:radio wave} itself, with a mark every 19 cm. That is how it gets so exact.',
      alt: 'A coarse scale with one mark every 300 metres. A magnifying glass over it shows the radio wave, with a mark every 19 centimetres.',
      seconds: 8, still: 5.2,
      draw(p, t) {
        p.mat();
        const y = 2.9, code = [1, 0, 1, 1, 0, 1, 0], wide = 1.55;
        p.box(0, y, 11.5, 2, { fill: 'white', round: 0.25 });
        const line: P[] = [];
        code.forEach((bit, i) => line.push([-5.4 + i * wide, y - 0.45 + bit * 0.75], [-5.4 + (i + 1) * wide, y - 0.45 + bit * 0.75]));
        p.line(line, 'graphite', { width: 0.12 });
        for (let i = 0; i <= 7; i++) p.line([[-5.4 + i * wide, y - 0.85], [-5.4 + i * wide, y - 0.6]], 'signal', { width: 0.06 });
        const x = 0.4 + 0.5 * Math.sin(t * 0.8), open = ease(t, 0.2, 1.6), R = 0.3 + 2.55 * open, cy = -1.75;
        p.measure([-5.4 + wide, y + 1.2], [-5.4 + 2 * wide, y + 1.2], '300 m', 'signal', { side: 'down', off: -0.9 });
        // The magnifying glass
        p.line([[x - 0.16, y - 0.2], [-R * 0.85, cy + R * 0.5]], 'graphite', { width: 0.05, alpha: open });
        p.line([[x + 0.16, y - 0.2], [R * 0.85, cy + R * 0.5]], 'graphite', { width: 0.05, alpha: open });
        p.disc(x, y, 0.2, { fill: 'signal', thick: 0 });
        p.disc(0, cy, R + 0.22, { fill: 'graphite' });
        p.disc(0, cy, R, { fill: 'white', thick: 0 });
        p.window(0, cy, R, () => {
          const long = 1.5, slide = t * 0.5;
          p.line(Array.from({ length: 121 }, (_, i): P => { const a = -3 + i * 0.05; return [a, cy + 0.75 * Math.sin(((a - slide) / long) * TAU)]; }), 'signal', { width: 0.15 });
          for (let i = -6; i < 5; i++) {
            const a = i * long + slide + long / 4;
            p.line([[a, cy - 1.5], [a, cy - 1.05]], 'graphite', { width: 0.08 });
          }
        });
        if (open > 0.9) {
          const a = (t * 0.5 + 0.375) % 1.5 - 1.5;
          p.measure([a, cy + 1.15], [a + 1.5, cy + 1.15], '19 cm', 'signal');
          p.label('the radio wave', 0, cy - R + 0.3, 'signal', 'down');
        }
      },
    },
    {
      say: 'Both must hear the {x:same satellites}, so the base needs an open sky. In the game, you take the {e:error} off by hand.',
      alt: 'A base station next to a barn. Red lines to some satellites are blocked by the roof. It moves into the open and all lines turn green.',
      seconds: 8, still: 6.4,
      draw(p, t) {
        const road = -3.5, x = mix(-1.15, 2.6, ease(t, 2.8, 4.4)), top: P = [x, road + 1.9], roof: P[] = [[-5.6, road + 3.7], [-3.5, road + 5.9], [-1.4, road + 3.7]];
        const sats: P[] = [[-4.6, 4.1], [-2.1, 4.3], [0.6, 4.2], [3.1, 4.3], [5, 3]];
        p.floor(road);
        let seen = 0;
        for (const [sx, sy] of sats) {
          // Blocked when the line of sight passes under the edge of the roof or through its slope
          let hit = 1;
          for (let k = 0.02; k < 1; k += 0.01) {
            const a = mix(top[0], sx, k), b = mix(top[1], sy, k), h = b - road;
            if (hit === 1 && a > -5.6 && a < -1.4 && h < 5.9 - Math.abs(a + 3.5) * (2.2 / 2.1) && h > 0) hit = k;
          }
          const free = hit === 1;
          if (free) seen++;
          p.line([top, [mix(top[0], sx, hit), mix(top[1], sy, hit)]], free ? 'goal' : 'danger', { width: 0.11 });
          if (!free) p.line([[mix(top[0], sx, hit), mix(top[1], sy, hit)], [sx, sy]], 'danger', { width: 0.07, dash: true, alpha: 0.45 });
        }
        p.box(-3.5, road + 1.85, 3.5, 3.7, { fill: 'rose', round: 0.08 });
        p.box(-3.5, road + 0.9, 1.3, 1.8, { fill: 'wood', round: 0.06 });
        p.shape(roof, { fill: 'graphite', round: 0.12 });
        sats.forEach(([sx, sy], i) => satellite(p, sx, sy, 0.62, 0.2 - 0.1 * i));
        base(p, x, road, 1.9);
        const all = seen === sats.length;
        p.label(`${seen} of ${sats.length}`, x + 0.7, road + 1.7, all ? 'goal' : 'danger', 'right');
        if (all) tick(p, clamp(x + 2, 0, 5), road + 3.1, t - 4.2, 0.5);
        else cross(p, x + 1.6, road + 3.1, t - 0.4, 0.45);
      },
    },
  ],
  live: {
    formula: 'x = g - e',
    every: 0.4,
    say: ({ up }) => `From left to right. Near to far, take off {e:${num(up, 1)} m}.`,
  },
  won: ({ most, bumps }) => `The dot was up to {e:${num(most, 1)} m} beside the tractor, and the arrow kept turning. You took it off all the way, so both lanes are sown${bumps > 0 ? `. Bumps: ${num(bumps)}.` : ' and no plant was touched.'}`,
});
