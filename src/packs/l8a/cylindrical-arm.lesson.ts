import { DEG, cross, defineLesson, ease, num, tick } from '@lesson';
import type { P } from '@lesson';
import { cylTop } from './l8a-serial-lesson.ts';

const NEAR = 1.7, FAR = 3.5, SLOT = 3.3; // picture units for 19 cm, 38 cm, 36 cm

export default defineLesson({
  symbols: {
    a: { name: 'turn', color: 'player', unit: '°', times: 1 / DEG },
    r: { name: 'reach', color: 'signal', unit: 'cm', times: 100 },
    x: { name: 'across', color: 'goal', unit: 'cm', times: 100 },
    h: { name: 'height', color: 'signal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'Machines stand in a ring around one post. Swing with the boom out, and you hit a rack.',
      alt: 'Racks in a ring. The boom swings while stretched out and hits a rack. Then it pulls in, turns, and reaches again.',
      seconds: 11,
      still: 8.8,
      draw(p, t) {
        const hit = t < 4.6, turn = hit ? 40 * DEG * ease(t, 0.5, 3.4) : 40 * DEG + 80 * DEG * ease(t, 6.2, 8.4);
        const reach = hit ? FAR : FAR - (FAR - NEAR) * ease(t, 4.6, 6);
        p.mat();
        p.disc(0, -0.2, FAR + 0.15, { fill: 'white', thick: 0 });
        p.disc(0, -0.2, NEAR, { fill: '#d9e2ef', thick: 0 });
        for (const ang of [180, 60, 0]) {
          const x = SLOT * Math.cos(ang * DEG), y = -0.2 + SLOT * Math.sin(ang * DEG);
          p.box(x, y, 0.7, 0.9, { fill: 'mint', turn: ang * DEG, round: 0.08 });
        }
        cylTop(p, turn, reach);
        if (hit && t > 3.2) cross(p, 2.4, 1.6, t - 3.2, 0.5);
        if (!hit && t > 8.5) tick(p, 2.8, -0.2, t - 8.5, 0.5);
        p.label(hit ? 'boom still out' : 'pull in, then turn', 0, 4.1, hit ? 'danger' : 'goal');
      },
    },
    {
      say: 'Three moves only: {a:turn} on the post, slide up, reach straight in. The hand lives on a round shelf.',
      alt: 'A post with a boom. The boom turns, rises, and slides out toward a rack, always on a circle around the post.',
      seconds: 11,
      still: 7.6,
      draw(p, t) {
        const turn = 180 * DEG - 120 * DEG * ease(t, 0.5, 3.5), reach = NEAR + (FAR - NEAR) * ease(t, 6.2, 8.4);
        const up = 0.4 * ease(t, 3.8, 5.6);
        p.mat();
        p.arc(0, -0.2, FAR, 0, 360 * DEG, 'player', { width: 0.08 });
        p.arc(0, -0.2, NEAR, 0, 360 * DEG, 'player', { width: 0.08 });
        cylTop(p, turn, reach);
        p.label(`height ${num(14 + 13 * (up / 0.4))} cm`, 3.8, 3.3, 'signal');
        p.label('round shelf', 0, 4.1, 'player');
      },
    },
    {
      say: 'Turn the post. The {r:reach} stays, the fork rides the ring. The hole in the middle is too close: the boom cannot fold in.',
      alt: 'A ring on the floor with a hole around the post. A yellow knob turns the boom and the fork slides around the ring.',
      drag: { a: { label: 'Turn', min: 20 * DEG, max: 200 * DEG, value: 50 * DEG, step: DEG, at: ({ a }) => [FAR * Math.cos(a), -0.2 + FAR * Math.sin(a)] } },
      numbers: ({ a }) => ({ a, r: 0.36, x: 0.36 * Math.cos(a), h: 0.21 }),
      formula: 'x = r * cos(a)',
      twice: 'Twice the {r:reach}: twice as far {x:across}, at the same turn.',
      draw(p, _, { a, x }) {
        p.mat();
        p.area(
          Array.from({ length: 37 }, (_, i): P => {
            const t = (i / 36) * 2 * Math.PI;
            return [FAR * Math.cos(t), -0.2 + FAR * Math.sin(t)];
          }),
          'player',
          0.12,
        );
        p.disc(0, -0.2, NEAR, { fill: '#d9e2ef', thick: 0 });
        const fork = cylTop(p, a, FAR);
        p.measure([0, -0.2], fork, `${num(36)} cm`, 'signal', { off: 0.55 });
        p.label(`${num(100 * x)} cm`, 0, -4.2, 'goal', 'down');
      },
    },
    {
      say: 'The usual mistake: turn with the boom still out. Pull in first, then turn, then reach straight in.',
      alt: 'Two tries. The first turns while long and clips a rack. The second pulls in, turns, and slides into the rack.',
      seconds: 9,
      still: 7.2,
      draw(p, t) {
        const good = t > 4.5, u = good ? t - 4.5 : t;
        const reach = good ? NEAR + (FAR - NEAR) * ease(u, 2.4, 3.8) : FAR;
        const turn = good ? 180 * DEG - 120 * DEG * ease(u, 1.1, 2.3) : 180 * DEG - 50 * DEG * ease(u, 0.4, 2.2);
        p.mat();
        p.box(SLOT, -0.2, 0.7, 0.9, { fill: 'mint', round: 0.08 });
        p.box(-SLOT, -0.2, 0.7, 0.9, { fill: 'mint', round: 0.08 });
        cylTop(p, turn, reach);
        if (!good && u > 2) cross(p, 2.2, 1.4, u - 2, 0.5);
        if (good && u > 3.8) tick(p, SLOT, 0.8, u - 3.8, 0.5);
        p.label(good ? 'in, turn, out' : 'long swing', 0, 4.1, good ? 'goal' : 'danger');
      },
    },
    {
      say: 'Wafer machines stand in a ring like this. In the game, go in below a tray, lift, pull straight back, then turn.',
      alt: 'A fork slides under a tray, lifts it, and pulls back toward the post before the arm turns to the next rack.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const inn = ease(t, 0.4, 2), lift = ease(t, 2.2, 3.2), back = ease(t, 3.4, 5.2);
        const reach = NEAR + (FAR - NEAR) * inn * (1 - back);
        p.floor(-4.1);
        p.box(3.3, -1.6, 1.3, 0.18, { fill: 'mint', round: 0.04 });
        p.box(3.3, -1.35 + 0.25 * lift, 1.05, 0.12, { fill: 'wood', round: 0.03 });
        p.box(-3.6, -2.4, 0.7, 2.4, { fill: 'mint', round: 0.12 });
        p.bar([-3.6, -1.5], [-3.6 + 6.6 * (reach / FAR), -1.5 + 0.2 * lift], 0.22, { fill: 'sky' });
        p.label(back > 0.5 ? 'pull straight back' : lift > 0.5 ? 'lift the tray' : 'in below the tray', 0.4, 2.8, 'signal');
      },
    },
  ],
  live: {
    formula: 'x = r * cos(a)',
    say: ({ r, h }) => `Reach {r:${num(100 * r)} cm}, height {h:${num(100 * h)} cm}. Stay on the ring.`,
  },
  won: ({ a, r }) => `The last tray sat at turn ${num(a / DEG)}° and reach {r:${num(100 * r)} cm}. That is a place on the round shelf, not a swing through the racks.`,
});
