import { clamp, crate, cross, DEG, defineLesson, during, ease, mix, num, track, tick } from '@lesson';
import type { P, Pen } from '@lesson';
import { topRover } from './learn-l7b-localize.ts';

const COLS = 8, ROWS = 6, S = 1.3; // squares, and the size of one in the picture
const GREY = '#9aa1ae', DARK = '#3b4668';
const at = (c: number, r: number): P => [(c - (COLS - 1) / 2) * S, (r - (ROWS - 1) / 2) * S];

/** One square of the map: `seen` lifts the grey lid from 0 to 1. */
function square(p: Pen, x: number, y: number, full: boolean, seen: number, s = S): void {
  if (seen > 0) p.box(x, y, s * 0.94, s * 0.94, { fill: full ? DARK : 'white', round: 0.08, thick: 0 });
  if (seen > 0 && full) crate(p, x, y, s * 0.72);
  if (seen < 1) p.box(x, y, s * 0.94 * (1 - seen), s * 0.94 * (1 - seen), { fill: GREY, round: 0.08, thick: 0.08 });
}
/** Looks along one beam: calls `met` for each square it crosses, and returns where it ends. */
function shoot([x, y]: P, angle: number, crates: ReadonlySet<number>, met: (square: number, full: boolean) => void): P {
  const ux = Math.cos(angle) * 0.04, uy = Math.sin(angle) * 0.04;
  const from: P = [x, y];
  let inside = false, last = -1;
  for (let i = 0; i < 400; i++) {
    x += ux;
    y += uy;
    const c = Math.floor(x / S + COLS / 2), r = Math.floor(y / S + ROWS / 2);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) {
      if (inside) break;
      continue;
    }
    inside = true;
    const k = r * COLS + c;
    if (k === last) continue;
    met(last = k, crates.has(k));
    if (crates.has(k)) break;
  }
  return inside ? [x, y] : from;
}

// Step 1: a turning beam. For each square the share of the turn at which it is first met.
const ROOM = new Set([11, 13, 21, 26, 34, 38, 43]), EYE = at(1, 2), TURN = 240;
const FIRST = new Map<number, number>();
for (let i = 0; i < TURN; i++) shoot(EYE, 90 * DEG - (i / TURN) * 360 * DEG, ROOM, (k) => { if (!FIRST.has(k)) FIRST.set(k, i / TURN); });

// Step 2: one beam in slow motion. Crates stand in the middle of their squares, 13 mm behind the line.
const CELL = 0.15, U = 1.3 / CELL, LEFT = -4.9, FACE = 0.013; // metres, units for one metre, the edge of the squares

// Step 3: what the rover has seen so far, and the crate that it has not.
const KNOWN = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 16, 24, 32, 25, 15, 23, 31, 39, 9, 10]), SEEN = new Set([34, 18]), HIDDEN = 28;
const SAFE: P[] = [at(0, 3), at(0, 0), at(7, 0), at(7, 3)];

// Step 4: two looks from the lower edge.
const CRATES = new Set([9, 19, 13, 30, 33, 43, 22]), EDGE = -4.42, FROM = -4.4;
const looks = (x: number, found: Set<number>): P[] => Array.from({ length: 121 }, (_, i) => shoot([x, EDGE], (4 + (172 * i) / 120) * DEG, CRATES, (k) => found.add(k)));

// Step 5: votes for one square. Eight of these ten beams are right; the map trusts each one 70 %, as is usual.
const VOTES = [1, 1, 0, 1, 1, 1, 0, 1, 1, 1], VOTE = Math.log(0.7 / 0.3);

export default defineLesson({
  symbols: {
    r: { name: 'length of beam', color: 'danger', unit: 'm', digits: 2 },
    s: { name: 'one square', unit: 'm', digits: 2 },
    c: { name: 'free squares', color: 'goal' },
  },
  steps: [
    {
      say: 'In a new building, a robot draws its map on squared paper. Grey means nobody has looked. A beam goes round and uncovers what it reaches.',
      alt: 'Grey squares cover a room. The beam of a rover turns once around. Squares that it crosses turn white, crates appear, and squares behind the crates stay grey.',
      seconds: 9,
      still: 7.8,
      draw(p, t) {
        const turned = clamp((t - 0.6) / 6);
        p.mat();
        for (let k = 0; k < COLS * ROWS; k++) square(p, ...at(k % COLS, Math.floor(k / COLS)), ROOM.has(k), ease(turned * 6, 6 * (FIRST.get(k) ?? 9), 6 * (FIRST.get(k) ?? 9) + 0.3));
        if (turned > 0 && turned < 1) p.line([EYE, shoot(EYE, 90 * DEG - turned * 360 * DEG, ROOM, () => {})], 'danger', { width: 0.12 });
        topRover(p, EYE, 0, { size: 1.1, mood: t > 6.8 ? 'happy' : 'calm' });
        p.fade(ease(t, 6.8, 7.3), () => p.label('still grey: behind the crates', 2, 4, 'signal', 'up'));
      },
    },
    {
      say: 'Every square that the beam crosses is {goal:free}. The one that stops it is full. What lies behind, this beam cannot say.',
      alt: 'From the side, a beam runs from a lidar to a crate. Below, a row of squares turns white one by one as the beam passes. The square of the crate turns dark, those behind it stay grey.',
      seconds: 10,
      still: 9,
      formula: 'c = floor(r / s)',
      twice: 'Twice the {r:distance}: twice as many {c:free squares}. Only whole squares count.',
      numbers: (_, t) => {
        const stop = t < 5 ? 3 : 6, far = stop * CELL + FACE, r = Math.min(far, 0.3 * Math.max(0, (t % 5) - 0.6));
        return { r, s: CELL, c: Math.floor(r / CELL + 1e-6), stop, far };
      },
      draw(p, t, { r, c, stop, far }) {
        const top = 0.6, x = (m: number) => LEFT + m * U, hit = r >= far - 1e-6, seen = ease(t % 5, 0.6 + far / 0.3, 0.9 + far / 0.3);
        p.floor(top);
        p.bar([LEFT - 0.55, top], [LEFT - 0.55, top + 1.1], 0.3, { fill: 'graphite' });
        p.box(LEFT - 0.55, top + 1.4, 0.8, 0.62, { fill: 'player' });
        crate(p, x((stop + 0.5) * CELL), top + 0.54, 1.08);
        p.line([[LEFT - 0.15, top + 0.8], [x(Math.max(0.001, r)), top + 0.8]], 'danger', { width: 0.12 });
        for (let i = 0; i < COLS; i++) {
          const full = i === stop;
          p.line([[x(i * CELL), top], [x(i * CELL), -1.1]], 'white', { width: 0.04, alpha: 0.6 });
          square(p, x((i + 0.5) * CELL), -1.9, full, full ? seen : ease(r, (i + 1) * CELL - 0.002, (i + 1) * CELL + 0.012), 1.3);
          if (i < c) p.text(String(i + 1), x((i + 0.5) * CELL), -1.9, { size: 0.6, color: 'goal' });
          if (hit && i > stop) p.text('?', x((i + 0.5) * CELL), -1.9, { size: 0.7, color: 'white' });
        }
        p.measure([LEFT, top + 2.3], [x(Math.max(0.02, r)), top + 2.3], `${num(r, 2)} m`, 'danger');
        p.measure([x(0), -3.1], [x(CELL), -3.1], '0.15 m', 'signal', { side: 'down' });
        if (hit) p.label('full', x((stop + 0.5) * CELL), -2.7, 'signal', 'down');
      },
    },
    {
      say: 'Grey does not mean free. This robot takes the short path over grey and meets a crate. The long path over white is safe.',
      alt: 'A rover drives straight over grey squares and bumps into a hidden crate. Then it drives a detour over white squares and reaches the flagged place.',
      seconds: 10,
      still: 3.4,
      draw(p, t) {
        const goal = SAFE[3], start = SAFE[0], bump = ease(t, 2.6, 2.9), wrong = t < 4.6, x = track(t, [[0.5, start[0]], [2.6, at(4, 3)[0] - 1.05]]);
        p.mat();
        for (let k = 0; k < COLS * ROWS; k++) {
          const c = k % COLS, r = Math.floor(k / COLS);
          square(p, ...at(c, r), SEEN.has(k) || k === HIDDEN, k === HIDDEN ? bump : KNOWN.has(k) || SEEN.has(k) ? 1 : 0);
        }
        p.disc(...goal, 0.45, { fill: 'goal', thick: 0 });
        if (wrong) {
          p.line([[x, goal[1]], goal], 'danger', { width: 0.12, dash: true });
          topRover(p, [x - 0.2 * during(t, 2.6, 3, 0.15), start[1]], 0, { size: 1.15, mood: bump > 0 ? 'dizzy' : 'happy' });
          cross(p, at(4, 3)[0], at(4, 3)[1] + 1, t - 2.8, 0.45);
          p.label(bump > 0 ? 'nobody had looked here' : 'grey: it will be fine?', 0, 4, 'danger', 'up');
        } else {
          const k = track(t, [[4.9, 0], [6.1, 1], [8, 2], [9.2, 3]]), i = Math.min(2, Math.floor(k)), a = SAFE[i], b = SAFE[i + 1], here: P = [mix(a[0], b[0], k - i), mix(a[1], b[1], k - i)];
          p.line([here, ...SAFE.slice(i + 1)], 'goal', { width: 0.16 });
          topRover(p, here, Math.atan2(b[1] - a[1], b[0] - a[0]), { size: 1.15, mood: 'happy' });
          tick(p, goal[0], goal[1] + 1, t - 9.1, 0.45);
          p.label('white: somebody looked', 0, 4, 'goal', 'up');
        }
      },
    },
    {
      say: 'Each crate throws a grey shadow. The first look was from the left. Drag the second one: from where do you see into the shadows?',
      alt: 'A lidar at the lower edge looks into a room with crates. Dragging it along the edge uncovers squares that were hidden from the first place.',
      seconds: 3,
      drag: { x: { label: 'Second look from', min: -4.4, max: 4.4, value: -4.4, step: 0.1, text: (x) => `${num(((x + 5.2) / S) * 15)} cm`, at: ({ x }) => [x, EDGE] } },
      draw(p, t, { x }) {
        const found = new Set<number>();
        looks(FROM, found);
        const before = found.size, fan = looks(x, found);
        p.mat();
        for (let k = 0; k < COLS * ROWS; k++) square(p, ...at(k % COLS, Math.floor(k / COLS)), CRATES.has(k), found.has(k) ? 1 : 0);
        p.area([[x, EDGE], ...fan], 'danger', 0.12);
        const beam = fan[Math.floor((t / 3) * 120.9)];
        p.line([[x, EDGE], beam], 'danger', { width: 0.09 });
        p.disc(FROM, EDGE, 0.24, { fill: 'graphite' });
        p.label(`${COLS * ROWS - found.size} squares still grey`, 0, 4.1, found.size > before + 5 ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'Real beams err now and then, so every square counts votes from many beams. In the game each beam is true, so watch the white squares.',
      alt: 'Ten beams vote on one square. Eight say full, two say free. A bar shows how sure the map is: it climbs from 50 percent to almost 100, with two small steps back.',
      seconds: 9,
      still: 8.4,
      draw(p, t) {
        const count = Math.min(VOTES.length, Math.floor(Math.max(0, t - 0.4) / 0.75)), local = Math.max(0, t - 0.4) % 0.75, next = VOTES[count];
        const sure = (n: number) => 1 / (1 + Math.exp(-VOTES.slice(0, n).reduce((sum, v) => sum + (v ? VOTE : -VOTE), 0)));
        const now = mix(sure(Math.max(0, count - 1)), sure(count), ease(local, 0, 0.25)), shade = Math.round(255 - 190 * now).toString(16).padStart(2, '0');
        p.mat();
        p.box(-1, 0.9, 3.4, 3.4, { fill: `#${shade}${shade}${shade}`, round: 0.15, thick: 0.05 });
        p.fade(now, () => crate(p, -1, 0.9, 2.3));
        p.box(-5.2, 0.9, 0.9, 0.7, { fill: 'player' });
        if (next !== undefined && t > 0.4) p.line([[-4.7, 0.9], [mix(-4.7, next ? -2.2 : 1.8, ease(local, 0.3, 0.6)), 0.9]], 'danger', { width: 0.12 });
        VOTES.slice(0, count).forEach((v, i) => {
          p.box(-4.95 + i * 1.1, -3.2, 0.95, 0.95, { fill: v ? DARK : 'white', round: 0.1 });
          p.text(v ? 'full' : 'free', -4.95 + i * 1.1, -3.2, { size: 0.36, color: v ? 'white' : 'ink' });
        });
        p.box(4, 0.9, 1.1, 5.4, { fill: 'white', round: 0.15 });
        p.box(4, -1.7 + 2.6 * now, 0.8, 5.2 * now, { fill: DARK, round: 0.1, thick: 0 });
        p.label(`${num(100 * now)} % sure: full`, 3.3, -1.7 + 5.2 * now, 'signal', 'left');
      },
    },
  ],
  live: {
    formula: 'c = floor(r / s)',
    say: ({ shot, stopped, c }) => (!shot ? 'Shoot a beam to measure a distance.' : stopped && c === 0 ? 'The very first square is full.' : stopped ? 'The square after those is full.' : 'Nothing stopped it: all are free.'),
  },
  won: ({ first, second, unknown }) => `You joined the white squares with ${num(first)} and ${num(second)} beams, and ${num(unknown)} squares are still grey. A robot needs no full map, only a path that somebody has looked at.`,
});
