import { clamp, DEG, defineLesson, ease, mix, num, TAU, track } from '@lesson';
import type { P, Pen } from '@lesson';

const LIGHT = 0.2998; // metres per nanosecond

type Block = readonly [x: number, y: number, halfWidth: number, halfHeight: number];
/** How far a laser from x, y gets before it meets a block. */
function shoot(x: number, y: number, angle: number, blocks: readonly Block[]): number {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let nearest = Infinity;
  for (const [bx, by, w, h] of blocks) {
    const x1 = (bx - w - x) / dx, x2 = (bx + w - x) / dx, y1 = (by - h - y) / dy, y2 = (by + h - y) / dy;
    const enter = Math.max(Math.min(x1, x2), Math.min(y1, y2)), leave = Math.min(Math.max(x1, x2), Math.max(y1, y2));
    if (enter > 0 && enter < leave) nearest = Math.min(nearest, enter);
  }
  return nearest;
}
/** The four walls of a room around the middle of the picture. */
const walls = (w: number, h: number): Block[] => [[0, h, w, 0.15], [0, -h, w, 0.15], [-w, 0, 0.15, h], [w, 0, 0.15, h]];
const dark = (p: Pen) => p.box(0, 0, 11.7, 9.4, { fill: 'graphite', round: 0.3 });
const dot = (p: Pen, x: number, y: number, r = 0.1) => p.disc(x, y, r, { fill: 'danger', thick: 0 });

/** The robot of the game from above, its laser head turned to `turn`. */
function scanner(p: Pen, x: number, y: number, turn: number, size = 1): void {
  p.at(x, y, { scale: size }, () => {
    p.disc(0, 0, 0.62, { fill: 'shell' });
    p.disc(0, 0, 0.44, { fill: 'sky', thick: 0 });
    p.at(0, 0, { turn }, () => {
      p.disc(0, 0, 0.28, { fill: 'graphite', thick: 0.04 });
      p.box(0.22, 0, 0.14, 0.2, { fill: 'rose', round: 0.03, thick: 0 });
    });
  });
}

const ROOM: Block[] = [...walls(5.4, 4.2), [2.2, 1.4, 0.7, 0.9], [-3.1, 2.1, 1.1, 0.4], [0.6, -2.9, 0.5, 0.5]];
// A room with a crate, and something behind it.
const HALL: Block[] = [...walls(5.4, 4.2), [0, 0.5, 1.5, 0.5], [0.3, 2.7, 0.45, 0.45]];

export default defineLesson({
  symbols: {
    d: { name: 'distance', color: 'signal', unit: 'm', digits: 2 },
    c: { name: 'speed of light', color: 'velocity', unit: 'm/ns', digits: 2, times: 1e-9 },
    t: { name: 'time', color: 'danger', unit: 'ns', digits: 1, times: 1e9 },
  },
  steps: [
    {
      say: 'Even in the dark, a robot can measure how far a wall is. One flash of its laser flies there and back, here slowed down a billion times.',
      alt: 'A small laser sends a short red flash to a wall. It bounces off and comes back, while a stopwatch counts nanoseconds.',
      seconds: 9, still: 5.5,
      draw(p, t) {
        // One second of the picture is one nanosecond, and one unit is 14 cm.
        const wall = 4.1, from = -3.4, unit = 7.2, trip = (2 * (wall - from)) / unit / LIGHT, now = clamp(t - 0.6, 0, trip), gone = now * LIGHT * unit, x = gone < wall - from ? from + gone : 2 * wall - from - gone;
        const back = gone > wall - from, y = -1.7;
        p.mat();
        p.box(wall + 0.35, y, 0.7, 5.2, { fill: 'wood' });
        if (t > 0.6) p.line([[from, y], [back ? wall : x, y]], 'danger', { width: 0.06, dash: true, alpha: 0.6 });
        if (back && now < trip) p.spot(wall, y, 0.7, clamp((gone - wall + from) / 2), 'danger');
        scanner(p, from - 0.6, y, 0, 1.6);
        if (t > 0.6 && now < trip) p.bar([x - 0.3, y], [x + 0.3, y], 0.3, { fill: 'danger', thick: 0.02 });
        // The stopwatch.
        p.disc(-3, 2.6, 1.6, { fill: 'steel' });
        p.disc(-3, 2.6, 1.35, { fill: 'white', thick: 0 });
        for (let i = 0; i < 12; i++) p.line([[-3 + 1.1 * Math.sin((i * TAU) / 12), 2.6 + 1.1 * Math.cos((i * TAU) / 12)], [-3 + 1.25 * Math.sin((i * TAU) / 12), 2.6 + 1.25 * Math.cos((i * TAU) / 12)]], 'ink', { width: 0.06 });
        p.line([[-3, 2.6], [-3 + Math.sin((now * TAU) / 12), 2.6 + Math.cos((now * TAU) / 12)]], 'danger', { width: 0.12 });
        p.text(`${num(now, 1)} ns`, 1.2, 2.6, { size: 1.5 });
        p.label(now === 0 ? 'ready' : now === trip ? 'back again' : back ? 'and back...' : 'out...', now === trip ? from : clamp(x, -3, 3), y - 0.9, 'danger', 'down');
      },
    },
    {
      say: 'Move the wall. In each {t:nanosecond}, light flies {c:30 cm}. Count the steps, out and back again.',
      alt: 'A wall that can be moved. The path of the light is drawn out and back, with a mark for every nanosecond.',
      drag: { d: { label: 'Distance', min: 0.15, max: 0.9, value: 0.3, step: 0.01, at: ({ d }) => [-4.4 + 10 * d, -3.6] } },
      numbers: ({ d }) => ({ c: LIGHT * 1e9, t: (2 * d) / LIGHT / 1e9 }),
      formula: 'd = c * t / 2',
      twice: 'Twice the {t:time}: twice the {d:distance}. Half of the trip is only the way back.',
      draw(p, s, { d, t }) {
        const from = -4.4, wall = from + 10 * d, ns = t * 1e9, on = (length: number): P => (length < d ? [from + 10 * length, 0.75] : [wall - 10 * (length - d), -0.75]);
        p.mat();
        p.box(wall + 0.3, 0, 0.6, 5.6, { fill: 'wood' });
        for (let i = 0; i < ns; i++) {
          // The light of one nanosecond, one after the other in two shades.
          const a = i * LIGHT, b = Math.min(2 * d, a + LIGHT) - 0.008, color = i % 2 ? '#6db4ff' : 'velocity';
          if (a < d) p.line([on(a), [on(Math.min(b, d - 0.001))[0], 0.75]], color, { width: 0.4 });
          if (b > d) p.line([[on(Math.max(a, d))[0], -0.75], on(b)], color, { width: 0.4 });
          const middle = a < d && b > d ? (d - a > b - d ? (a + d) / 2 : (d + b) / 2) : (a + b) / 2;
          if (b - a > 0.12) p.text(String(i + 1), on(middle)[0], on(middle)[1] + (middle < d ? 0.65 : -0.65), { size: 0.5, color: 'white' });
        }
        const flash = on(((s * 0.22) % 1) * 2 * d);
        p.disc(...flash, 0.27, { fill: 'danger', thick: 0.02 });
        scanner(p, from - 0.4, 0, 0, 1.5);
        p.measure([from, 3], [wall, 3], `${num(d, 2)} m`, 'signal');
        p.label(`${num(ns, 1)} ns there and back`, mix(from, wall, 0.5), -2.1, 'danger', 'down');
      },
    },
    {
      say: 'Now the laser turns and shoots again and again. Each shot leaves one {danger:dot}, which stands for a direction and a {d:distance}.',
      alt: 'A dark room. A robot in the middle turns its laser, and red dots appear where it hits. After one turn they draw the walls and three boxes.',
      seconds: 9, still: 7,
      draw(p, t) {
        const x = -0.9, y = -0.6, shots = 120, turned = clamp((t - 0.4) / 5.6) * shots, light = ease(t, 6.4, 7.2) - ease(t, 8.5, 8.95);
        dark(p);
        p.fade(light * 0.8, () => { for (const [bx, by, w, h] of ROOM) p.box(bx, by, 2 * w, 2 * h, { fill: 'wood', round: 0.05, thick: 0.05 }); });
        for (let i = 0; i < turned; i++) {
          const a = 90 * DEG - (i / shots) * TAU, far = shoot(x, y, a, ROOM);
          dot(p, x + far * Math.cos(a), y + far * Math.sin(a));
        }
        const a = 90 * DEG - (Math.floor(turned) / shots) * TAU, far = shoot(x, y, a, ROOM);
        if (turned < shots) {
          p.line([[x, y], [x + far * Math.cos(a), y + far * Math.sin(a)]], 'danger', { width: 0.06 });
          p.label(`${num(far / 10, 2)} m`, x + 0.55 * far * Math.cos(a), y + 0.55 * far * Math.sin(a), 'signal', 'up');
        }
        scanner(p, x, y, a);
      },
    },
    {
      say: 'A place without {danger:dots} need not be free. The laser cannot see behind the box. Drive on, and see who hides there.',
      alt: 'A robot in a dark room, with a box above it. The part of the floor that the laser sees is lit. Behind the box is a dark shadow. Driving sideways shows something hidden.',
      drag: { x: { label: 'Robot', min: -4.4, max: 4.4, value: 0, step: 0.1, unit: 'm', digits: 1, times: 0.1, at: ({ x }) => [x, -3.1] } },
      draw(p, t, { x }) {
        const y = -2.1, rays = 360, seen: P[] = [], turn = -t * 2;
        for (let i = 0; i < rays; i++) {
          const a = (i / rays) * TAU + 0.001, far = shoot(x, y, a, HALL);
          seen.push([x + far * Math.cos(a), y + far * Math.sin(a)]);
        }
        dark(p);
        p.area(seen, '#8fa3cc', 0.4);
        // Only hits on the thing in the corner count: it stays a riddle until some dots are on it.
        const found = seen.filter(([sx, sy]) => Math.abs(sx - 0.3) < 0.47 && Math.abs(sy - 2.7) < 0.47).length;
        p.fade(ease(found, 0, 4), () => {
          p.box(0.3, 2.7, 0.9, 0.9, { fill: 'rose', round: 0.2 });
          p.disc(0.3, 2.7, 0.2, { fill: 'white', thick: 0 });
        });
        seen.forEach(([sx, sy], i) => { if (i % 3 === 0) dot(p, sx, sy, 0.085); });
        const far = shoot(x, y, turn, HALL);
        p.line([[x, y], [x + far * Math.cos(turn), y + far * Math.sin(turn)]], 'danger', { width: 0.05 });
        scanner(p, x, y, turn);
        if (found < 2) p.text('?', 0.3, 2.5, { size: 1.3, color: 'white' });
        else p.label('found you', 0.3, 3.2, 'danger', 'up');
      },
    },
    {
      say: 'Self-driving cars and mapping robots steer by such dots, day and night. When you play, some dots {velocity:move}: something is driving there.',
      alt: 'A robot between dotted walls. The dots of a cart move up and down in front of it, and older dots fade.',
      seconds: 8, still: 3,
      draw(p, t) {
        const x = -3.2, y = -0.4, shots = 150, cartAt = (time: number) => track(((time % 8) + 8) % 8, [[0, 2.6], [4, -2.6], [8, 2.6]]);
        dark(p);
        for (let turn = 0; turn < 3; turn++) for (let i = 0; i < shots; i++) {
          // Turn after turn, every dot stays where the laser met something at that time.
          const age = t - (Math.floor(t * 2) - turn + i / shots) / 2, when = age < 0 ? age + 1.5 : age;
          const a = -(i / shots) * TAU, cart: Block = [1.3, cartAt(t - when), 0.9, 0.7], far = shoot(x, y, a, [...walls(5.4, 4.2), cart]);
          p.fade(1 - when / 1.9, () => dot(p, x + far * Math.cos(a), y + far * Math.sin(a), 0.11));
        }
        p.fade(0.22, () => p.box(1.3, cartAt(t), 1.8, 1.4, { fill: 'wood', round: 0.1, thick: 0 }));
        const a = -((t * 2) % 1) * TAU, way = Math.sign(cartAt(t + 0.1) - cartAt(t)), slow = Math.abs(cartAt(t + 0.1) - cartAt(t)) * 10;
        const far = shoot(x, y, a, [...walls(5.4, 4.2), [1.3, cartAt(t), 0.9, 0.7]]);
        p.line([[x, y], [x + far * Math.cos(a), y + far * Math.sin(a)]], 'danger', { width: 0.05 });
        scanner(p, x, y, a, 1.1);
        p.arrow(2.9, cartAt(t) - way * 0.5, 0, way * Math.min(1.6, slow * 0.9), 'velocity', { width: 0.26 });
        p.label('these move', 2.9, cartAt(t), 'velocity', 'right');
      },
    },
  ],
  live: {
    formula: 'd = c * t / 2',
    every: 0.5,
    say: () => 'The nearest echo. Counted from the laser.',
  },
  won: ({ shots, close, quick }) => `You steered by ${num(shots)} flashes of light. The closest echo was back after {t:${num(quick * 1e9, 1)} ns}: something stood {d:${num(close, 2)} m} from your laser.`,
});
