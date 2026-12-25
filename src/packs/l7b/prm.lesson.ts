import { along, chance, cross, defineLesson, during, ease, num, TAU, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { RoadMap } from './l7b-follow-roadmap.ts';
import { clear, distance } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';
import { topRover } from './learn-l7b-localize.ts';

// A small floor of its own, in units of the picture. The road map on it is made by the code of the game.
const HALF: P = [5.6, 4.5], WALL = 1.2, ROOM = 0.42;
const SHELVES: Box[] = [{ x: -2.7, y: 1.5, hx: 1.2, hy: 0.42 }, { x: -2.9, y: -1.9, hx: 0.45, hy: 1.1 }, { x: 3.6, y: 0.1, hx: 0.9, hy: 0.42 }];
const WALLS: Box[] = [{ x: WALL, y: 3.8, hx: 0.16, hy: 0.7 }, { x: WALL, y: -0.1, hx: 0.16, hy: 1.6 }, { x: WALL, y: -3.95, hx: 0.16, hy: 0.55 }];
const TOP: Box = { x: WALL, y: 2.3, hx: 0.13, hy: 0.8 }, LOW: Box = { x: WALL, y: -2.55, hx: 0.13, hy: 0.85 };
const BEFORE = [...SHELVES, ...WALLS, LOW], AFTER = [...SHELVES, ...WALLS, TOP];
const STOPS: P[] = [[-4.8, -3.7], [-4.8, 3.6], [4.7, 3.5], [4.7, -3.6]]; // A, B, C, D

const roads = new RoadMap({ radius: ROOM, reach: 2.3, most: 4 });
for (const [x, y] of STOPS) roads.add({ x, y }, BEFORE);
/** Every dot that was thrown, and the number of its place in the road map, or -1 when it fell on a shelf. */
const THROWN = Array.from({ length: 64 }, (_, i) => {
  const spot = { x: (2 * chance(i, 149) - 1) * (HALF[0] - 0.3), y: (2 * chance(i, 649) - 1) * (HALF[1] - 0.3) };
  const inside = Math.abs(spot.x) < HALF[0] - ROOM && Math.abs(spot.y) < HALF[1] - ROOM;
  return { spot, node: inside && roads.add(spot, BEFORE) ? roads.nodes.length - 1 : -1 };
});
const LINKS = [...roads.links], COUNT = roads.nodes.length;
const TRIPS = [[0, 2], [2, 1], [1, 3]].map(([from, to]) => roads.path(from, to).map(({ x, y }): P => [x, y]));
// One dot looks around: which of the near ones could it drive to?
const ONE = roads.nodes.reduce((best, spot, i) => (i > 3 && worth(spot) > worth(roads.nodes[best]) ? i : best), 4);
function worth(spot: Spot): number {
  const free = look(spot).filter((n) => n.free).length, blocked = look(spot).length - free;
  return Math.min(5, free) + 2 * Math.min(3, blocked) - 0.3 * Math.abs(spot.x + 1.5);
}
function look(spot: Spot): { to: Spot; free: boolean }[] {
  return roads.nodes.filter((to) => to !== spot && distance(to, spot) < 2.3).map((to) => ({ to, free: clear(BEFORE, spot, to, ROOM) }));
}
// Then the doors change: some links break, and a few new dots mend the map.
roads.recheck(AFTER);
const KEPT = new Set(roads.links);
for (let i = 0; roads.group[0] !== roads.group[2] && i < 14; i++) roads.add({ x: WALL + 2 * (chance(i, 60) - 0.5), y: LOW.y + 1.2 * (chance(i, 960) - 0.5) }, AFTER);
const FRESH = roads.nodes.slice(COUNT), MENDED = roads.links.filter(({ b }) => b >= COUNT);

/** The floor from above. `top` and `low` say how far the doors are shut. */
function plan(p: Pen, top = 0, low = 1): void {
  p.mat();
  for (const s of [-1, 1]) {
    p.box(0, s * HALF[1], 2 * HALF[0] + 0.24, 0.24, { fill: 'wood', round: 0.08 });
    p.box(s * HALF[0], 0, 0.24, 2 * HALF[1], { fill: 'wood', round: 0.08 });
  }
  for (const { x, y, hx, hy } of SHELVES) p.box(x, y, 2 * hx, 2 * hy, { fill: 'wood' });
  for (const { x, y, hx, hy } of WALLS) p.box(x, y, 2 * hx, 2 * hy, { fill: 'sky', round: 0.06 });
  for (const [{ x, y, hx, hy }, shut] of [[TOP, top], [LOW, low]] as const) if (shut > 0.02) p.box(x, y + hy * (1 - shut), 2 * hx, 2 * hy * shut, { fill: 'rose', round: 0.06, thick: 0.06 });
}
const stops = (p: Pen) => STOPS.forEach(([x, y], i) => {
  p.disc(x, y, 0.42, { fill: 'goal', thick: 0.05 });
  p.text('ABCD'[i], x, y, { size: 0.55, color: 'white' });
});
const dot = (p: Pen, { x, y }: Spot, r = 0.13) => p.disc(x, y, r, { fill: 'signal', thick: 0 });
const link = (p: Pen, { a, b }: { a: number; b: number }, alpha = 0.55) => p.line([[roads.nodes[a].x, roads.nodes[a].y], [roads.nodes[b].x, roads.nodes[b].y]], 'signal', { width: 0.06, alpha });

// Step 4 is the door of the game, 0.27 m wide, seen from close by.
const M = 9; // units for one metre
const DOTS = 80, PASS: P = [0.122, 0.043], BAND = 4 * PASS[0] * PASS[1]; // the middle of the rover fits through here: half sizes in m, and m²
const RING = Array.from({ length: DOTS }, (_, i): P => [Math.sqrt((i + chance(i, 7)) / DOTS), i * 2.39996 + 0.5 * chance(i, 8)]);

export default defineLesson({
  symbols: {
    n: { name: 'points' },
    d: { name: 'way through', color: 'goal', unit: 'cm²', times: 1e4 },
    A: { name: 'ring', color: 'player', unit: 'cm²', times: 1e4 },
    k: { name: 'points in the door', color: 'signal', digits: 1 },
  },
  steps: [
    {
      say: 'Many trips across the same floor make a road map worthwhile. First the robot throws points, and asks at each whether it could stand there.',
      alt: 'A floor from above with shelves, a wall with two doors and four stations. Dots rain down. Dots on a shelf or in a wall turn red and vanish.',
      seconds: 7,
      still: 4.4,
      draw(p, t) {
        const from: P = [-4.75, 0];
        plan(p);
        stops(p);
        topRover(p, from, 0, { size: 1.3, mood: t < 5.2 ? 'calm' : 'happy' });
        THROWN.forEach(({ spot, node }, i) => {
          const born = 0.3 + (i / THROWN.length) * 4.2, k = ease(t, born, born + 0.45);
          if (k === 0) return;
          if (k < 1 || node >= 0) return dot(p, { x: from[0] + (spot.x - from[0]) * k, y: from[1] + (spot.y - from[1]) * k + 2 * k * (1 - k) }, 0.13 + 0.4 * k * (1 - k));
          p.fade(1 - ease(t, born + 1.4, born + 1.9), () => cross(p, spot.x, spot.y, t - born - 0.45, 0.24));
        });
        if (t > 1.2 && t < 5.6) p.label('no room to stand', -2.7, 2.1, 'danger', 'up');
      },
    },
    {
      say: 'Each point looks at its neighbours. If the robot could drive there in a straight line, the two get a link.',
      alt: 'One point sends lines to its neighbours. Lines that cross a shelf turn red and vanish, the others stay. Then every point does the same and a net covers the floor.',
      seconds: 9,
      still: 2.6,
      draw(p, t) {
        plan(p);
        const me = roads.nodes[ONE], first = 1 - ease(t, 3.6, 4.2);
        if (t > 4) LINKS.forEach((l) => { if (l.b < 4 + (COUNT - 4) * ease(t, 4, 7.6)) link(p, l); });
        look(me).forEach(({ to, free }, i) => {
          const k = ease(t, 0.5 + 0.2 * i, 0.9 + 0.2 * i) * first;
          if (k > 0) p.line([[me.x, me.y], [me.x + (to.x - me.x) * k, me.y + (to.y - me.y) * k]], free ? 'goal' : 'danger', { width: free ? 0.13 : 0.08, dash: !free });
        });
        for (let i = 4; i < COUNT; i++) dot(p, roads.nodes[i]);
        stops(p);
        if (first > 0) {
          p.spot(me.x, me.y, 0.55, (t * 0.8) % 1, 'goal');
          p.fade(first, () => {
            p.label('free: a link', 3.4, 1.7, 'goal', 'up');
            p.label('blocked: no link', 3.4, -1.6, 'danger', 'down');
          });
        }
      },
    },
    {
      say: 'Now a trip is only a search along the links. The second and the third trip use the same map and need no new points.',
      alt: 'A rover drives from station A to C along green links, then from C to B, then from B to D. The net of points stays as it is.',
      seconds: 10,
      still: 4.8,
      draw(p, t) {
        const trip = Math.min(2, Math.floor(t / 3.3)), local = t - trip * 3.3, path = TRIPS[trip], k = ease(local, 0.8, 3), here = along(path, k), next = along(path, Math.min(1, k + 0.03)), back = along(path, k - 0.03);
        plan(p);
        LINKS.forEach((l) => link(p, l, 0.3));
        for (let i = 4; i < COUNT; i++) dot(p, roads.nodes[i], 0.1);
        const drawn = ease(local, 0.1, 0.8), line = path.filter((_, i) => i / (path.length - 1) <= drawn);
        p.line([...line, along(path, 0)].slice(0, line.length), 'goal', { width: 0.2 });
        stops(p);
        topRover(p, here, Math.atan2(next[1] - back[1], next[0] - back[0]), { size: 0.95, mood: 'happy' });
        p.label(`trip ${trip + 1}: 0 new points`, -1.2, 4.1, 'goal', 'down');
      },
    },
    {
      say: 'A door is hard, because few points land in it by luck. There are always 80 points. Drag the {A:ring}: how many hit the {d:way through}?',
      alt: 'A door in a wall, from above, inside a yellow ring full of points. In a wide ring two or three points hit the green way through the door. In a small ring over twenty do.',
      seconds: 3,
      drag: { r: { label: 'Ring, middle to edge', min: 0.15, max: 0.48, value: 0.48, step: 0.01, unit: 'cm', times: 100, at: ({ r }) => [r * M, 0] } },
      numbers: ({ r }) => ({ n: DOTS, d: BAND, A: Math.PI * r * r, k: (DOTS * BAND) / (Math.PI * r * r) }),
      formula: 'n * d / A = k',
      twice: 'Twice the {A:ring}, same points: half as many {k:in the door}. This is the average, luck adds or takes a few.',
      draw(p, t, { r }) {
        p.mat();
        for (const s of [-1, 1]) p.box(0, s * (1.21 + 1.8), 0.54, 3.6, { fill: 'sky', round: 0.06 });
        p.area([[-PASS[0] * M, -PASS[1] * M], [PASS[0] * M, -PASS[1] * M], [PASS[0] * M, PASS[1] * M], [-PASS[0] * M, PASS[1] * M]], 'goal', 0.55);
        p.arc(0, 0, r * M, 0, TAU, 'player', { width: 0.14 });
        let hits = 0;
        for (const [far, angle] of RING) {
          const x = r * far * Math.cos(angle), y = r * far * Math.sin(angle), across = Math.abs(x) < PASS[0], hit = across && Math.abs(y) < PASS[1];
          if (hit) hits++;
          p.disc(x * M, y * M, hit ? 0.15 + 0.02 * Math.sin((t / 3) * TAU) : 0.09, { fill: across && !hit ? 'danger' : 'signal', thick: 0 });
        }
        p.label(`${hits} of ${DOTS} in the door`, -3.4, 4.3, 'signal', 'down');
      },
    },
    {
      say: 'When a door shuts, only its links break, and a few points mend the map. Robot arms plan like this too. Watch the doors when you play.',
      alt: 'The upper door shuts and its links turn red and vanish, while the lower door opens. A few new points appear in the lower door and join both halves again.',
      seconds: 9,
      still: 3.2,
      draw(p, t) {
        const shut = ease(t, 0.8, 1.6), gone = ease(t, 3.4, 4.2);
        plan(p, shut, 1 - shut);
        for (const l of LINKS) {
          if (KEPT.has(l)) link(p, l, 0.45);
          else if (t < 1.5) link(p, l, 0.45);
          else if (gone < 1) p.line([[roads.nodes[l.a].x, roads.nodes[l.a].y], [roads.nodes[l.b].x, roads.nodes[l.b].y]], 'danger', { width: 0.12, dash: true, alpha: 1 - gone });
        }
        const born = (i: number) => 4.6 + (1.8 * i) / FRESH.length;
        for (const l of MENDED) if (t > born(l.b - COUNT)) p.line([[roads.nodes[l.a].x, roads.nodes[l.a].y], [roads.nodes[l.b].x, roads.nodes[l.b].y]], 'goal', { width: 0.11 });
        for (let i = 4; i < COUNT; i++) p.fade(clear(AFTER, roads.nodes[i], roads.nodes[i], ROOM) ? 1 : 1 - gone, () => dot(p, roads.nodes[i], 0.12));
        FRESH.forEach((spot, i) => { if (t > born(i)) p.disc(spot.x, spot.y, 0.17 + 0.3 * (1 - ease(t, born(i), born(i) + 0.25)), { fill: 'goal', thick: 0.03 }); });
        stops(p);
        if (t > 1.6 && t < 4.4) p.label('these links break', WALL, 3.7, 'danger', 'up');
        if (t > 6.4) {
          p.label(`${FRESH.length} new points, joined again`, WALL, -3.7, 'goal', 'down');
          tick(p, WALL, 0, t - 6.6, 0.6);
        }
        p.fade(during(t, 1.6, 4.4), () => p.label('the rest stays', -3.6, -0.1, 'signal', 'up'));
      },
    },
  ],
  live: {
    formula: 'n * d / A = k',
    every: 0.3,
    say: ({ d, n, trip }) => (trip ? 'A trip only searches along the links.' : n === 0 ? 'No points left.' : d > 0 ? 'There is an open door in this ring.' : 'No open door in this ring.'),
  },
  won: ({ first, second, links }) => `${num(first)} points made the map, and it served two trips. When the doors changed, ${num(second)} more mended it: only the links through the doors were lost, ${num(links)} links stayed.`,
});
