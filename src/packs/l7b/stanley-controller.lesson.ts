import { beam, clamp, cross, defineLesson, DEG, ease, num, rover, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { limit } from './l7b-follow-base.ts';
import { carAbove, wedge } from './learn-l7b-follow.ts';

const AXLES = 0.12, SERVO = 0.12, RODS = 0.1, LOCK = 0.6, GAIN = 1.2, ASIDE = 0.13; // the car of the game: metres, seconds, radians, m/s²
const DT = 0.01;

interface Pose { x: number; y: number; yaw: number; steer: number; h: number; gap: number }
/** Drives along the line y = way(x) with both corrections, up to a speed. x, y is the middle of the front axle. The wheels follow late, as in the game. */
function drive(k: number, top: number, seconds: number, y0: number, way: (x: number) => number = () => 0): Pose[] {
  const poses: Pose[] = [];
  let x = 0, y = y0, yaw = 0, servo = 0, steer = 0, v = 0;
  for (let i = 0; i < seconds / DT; i++) {
    const road = Math.atan2(way(x + 0.01) - way(x - 0.01), 0.02), e = (way(x) - y) * Math.cos(road), h = road - yaw, gap = Math.atan((k * e) / Math.max(0.1, v));
    poses.push({ x, y, yaw, steer, h, gap });
    servo += (limit(h + gap, LOCK) - servo) * (DT / SERVO);
    steer += (servo - steer) * (DT / RODS);
    v = Math.min(top, v + GAIN * DT);
    // The rear axle rolls along the car, and the front axle swings around it.
    const turn = (v * Math.tan(steer)) / AXLES;
    x += (v * Math.cos(yaw) - AXLES * turn * Math.sin(yaw)) * DT;
    y += (v * Math.sin(yaw) + AXLES * turn * Math.cos(yaw)) * DT;
    yaw += turn * DT;
  }
  return poses;
}
/** Every correction is driven once; the picture then only plays it back. */
const drives = new Map<number, Pose[]>();
const FAST = 0.8, LONG = 1.75; // m/s in the second run of the game, and seconds of driving
function run(k: number): Pose[] {
  let found = drives.get(k);
  if (!found) drives.set(k, (found = drive(k, FAST, LONG, ASIDE)));
  return found;
}
const lane = (x: number) => 0.055 + clamp(2.5 - x / 0.28) * 0.15; // half its width in metres: a funnel, then narrow
/** The moment when the car leaves the lane, or the end. */
const out = (poses: readonly Pose[]) => { const i = poses.findIndex(({ x, y }) => Math.abs(y) > lane(x)); return i < 0 ? poses.length - 1 : i; };

const street = (x: number) => (x < 0.62 ? 0 : 0.13 * (1 - Math.cos((x - 0.62) * 5)));
const HANDOVER = drive(2, 0.4, 3, 0.15, street);

/** A road from above, with a dark line in its middle. */
function road(p: Pen, points: readonly P[], wide: number): void {
  p.bleed(() => {
    p.line(points, '#8d93a3', { width: wide + 0.14 });
    p.line(points, '#e9ebf2', { width: wide });
    p.line(points, 'signal', { width: 0.1 });
  });
}

export default defineLesson({
  symbols: {
    d: { name: 'steering', unit: '°', times: 1 / DEG },
    h: { name: 'heading error', color: 'signal', unit: '°', times: 1 / DEG },
    k: { name: 'correction', color: 'player', unit: '/s', digits: 1 },
    e: { name: 'gap', color: 'danger', unit: 'm', digits: 2 },
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 2 },
  },
  steps: [
    {
      say: 'In 2005 a car named Stanley crossed 212 km of desert with nobody inside. A short steering rule kept it on the road.',
      alt: 'A blue car with a scanner on its roof drives through a desert with hills and cacti. A counter shows the kilometres.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const way = t * 2.6, y = -2.4;
        p.floor(y);
        // Far hills move slowly, the cacti fast.
        const dunes = (high: number, long: number, shift: number, fill: string) => p.shape([[-20, y], ...Array.from({ length: 81 }, (_, i): P => { const x = i / 2 - 20, a = (x + shift) / long; return [x, y + high * (1 + 0.55 * Math.sin(a) + 0.3 * Math.sin(2.3 * a + 1))]; }), [20, y]], { fill, thick: 0 });
        p.bleed(() => {
          dunes(2.3, 1.7, way * 0.1, '#ecd9b8');
          dunes(1.1, 1.1, way * 0.3 + 3, '#e0c194');
          p.box(0, y - 0.16, 40, 0.24, { fill: '#dcb98a', thick: 0, round: 0 });
          for (let i = 0; i < 6; i++) {
            const x = 7 + i * 5.3 - way;
            if (x < -8 || x > 8) continue;
            p.bar([x, y], [x, y + 1.9], 0.42, { fill: '#5f9d6a' });
            p.line([[x, y + 0.8], [x - 0.65, y + 0.85], [x - 0.65, y + 1.4]], '#5f9d6a', { width: 0.27 });
            p.line([[x, y + 1.1], [x + 0.6, y + 1.15], [x + 0.6, y + 1.6]], '#5f9d6a', { width: 0.27 });
          }
          for (let i = 0; i < 9; i++) p.box(((i * 2.1 - way * 1.0 + 200) % 17) - 8.5, y - 0.9 - (i % 3) * 0.55, 0.7, 0.14, { fill: '#c79a63', thick: 0, round: 0.07 });
        });
        const jolt = 0.06 * Math.sin(t * 13) * Math.sin(t * 5), x = -1.6;
        beam(p, x + 0.3, y + 3.35 + jolt, -0.42, 5.6, 0.34, 'signal', 0.16);
        p.at(0, jolt, {}, () => {
          rover(p, x, y, { size: 4.3, fill: 'sky', mood: 'happy', wheels: -way / 0.77 });
          p.box(x + 0.1, y + 3.42, 1.9, 0.2, { fill: 'graphite', round: 0.06 });
          for (const dx of [-0.6, 0, 0.6]) p.box(x + 0.1 + dx, y + 3.62, 0.42, 0.3, { fill: 'iron', round: 0.06 });
        });
        p.label(`${num(212 * ease(t, 0.3, 7))} km, no driver`, 2.6, 3.6, 'signal', 'up');
      },
    },
    {
      say: 'It asks which way the road {h:points}, and how {e:far} away it is. Pointing the right way is not enough, because you can drive beside it.',
      alt: 'A car from above beside a line. A dark wedge shows the angle between car and line, a red line the distance. When the car points exactly along the line, the wedge is gone but the red gap stays.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        const h = track(t, [[0.8, 24], [2.6, 24], [4.4, 0]]) * DEG, y = -1.7, x = track(t, [[0, -2.2], [4.4, -1.4], [8.4, 1.6]]), top = 1.9;
        p.mat();
        road(p, [[-9, top], [9, top]], 1.5);
        const lit = 1 - ease(t, 3.8, 4.4);
        p.fade(lit, () => {
          p.line([[x, y], [x + 3.6, y]], 'signal', { width: 0.1, dash: true });
          p.line([[x, y], [x + 3.6 * Math.cos(-h), y + 3.6 * Math.sin(-h)]], 'signal', { width: 0.1 });
          wedge(p, x, y, 3, -h, 0, 'signal');
          p.label(`points ${num(h / DEG)}° wrong`, x + 3, y - 0.7, 'signal', 'right');
        });
        p.line([[x, y], [x, top]], 'danger', { width: 0.2 });
        for (const end of [y, top]) p.line([[x - 0.25, end], [x + 0.25, end]], 'danger', { width: 0.12 });
        carAbove(p, x, y, -h, 2.1, 0, { mood: t > 5 ? 'worried' : 'calm' });
        p.label('gap 0.13 m', x + 0.2, 0.3, 'danger', 'right');
        if (t > 4.7) p.label('the right way, still beside it', 0, -3.6, 'signal', 'down');
      },
    },
    {
      say: 'So the wheels aim along two arrows: {v:forward} with the road, and {e:sideways} towards it. A big gap makes the sideways arrow long.',
      alt: 'Two arrows start at the front wheels: a blue one along the road and a red one towards it. The wheels point along the diagonal. When the blue arrow doubles, the diagonal gets flatter.',
      seconds: 9,
      still: 2,
      formula: 'd = h + atan(k * e / v)',
      twice: 'Twice the {v:speed}, same {e:gap}: the wheels turn only about half as far towards the road.',
      numbers(_, t) {
        const v = track(t, [[3.6, 0.35], [5, 0.7], [7.8, 0.7], [9, 0.35]]), e = track(t, [[0, 0.05], [1.4, 0.13]]) - 0.08 * ease(t, 8.2, 9), h = 8 * DEG, k = 1.4;
        return { v, e, h, k, d: h + Math.atan((k * e) / v) };
      },
      draw(p, _, { v, e, h, k, d }) {
        const x = -1.7, m = 9, y = -1.2, top = y + e * 32, along = v * m, side = k * e * m, a = d - h;
        p.mat();
        road(p, [[-9, top], [9, top]], 0.7);
        p.line([[x, y], [x, top]], 'danger', { width: 0.1, dash: true });
        p.label(`gap ${num(e, 2)} m`, x - 0.1, (y + top) / 2 + 0.3, 'danger', 'left');
        p.at(x, y, {}, () => { wedge(p, 0, 0, 2.6, -h, 0, 'signal'); wedge(p, 0, 0, 2.6, 0, a, 'danger', 0.3); });
        carAbove(p, x, y, -h, 2.7, d);
        p.line([[x, y], [x + along * 1.08, y + side * 1.08]], 'signal', { width: 0.12, dash: true });
        p.arrow(x, y, along, 0, 'velocity', { width: 0.3 });
        p.arrow(x + along, y, 0, side, 'danger', { width: 0.3 });
        
        p.label(`${num(k, 1)} × gap`, x + along + (along > 5 ? -0.3 : 0.2), y + side * (along > 5 ? 1 : 0.5), 'player', along > 5 ? 'up' : 'right');
        p.label('the wheels aim here', x + along * 0.5, y - 1.1, 'signal', 'down');
      },
    },
    {
      say: 'You set the {k:correction}: how hard the car goes for the road. If it is weak, it comes too late. If it is strong, it shoots across and swings.',
      alt: 'A fast car starts beside a road that gets narrow. A slider sets the correction. With none it drives beside the road, with a lot it swings from side to side and leaves the road.',
      seconds: 6,
      still: 5.2,
      drag: { k: { label: 'Correction', min: 0, max: 8, value: 0.4, step: 0.2, at: ({ k }) => [-3.6 + 0.9 * k, -3.7] } },
      draw(p, t, { k }) {
        // Three times slower than in the game.
        const poses = run(k), last = out(poses), i = Math.min(last, Math.floor((clamp(t - 0.4, 0, 9) / 3) * (1 / DT))), m = 8.6, at = (x: number, y: number): [number, number] => [-4.4 + x * m, 1 + y * m * 1.5];
        const { x, y, yaw, steer } = poses[i], ended = i === last, off = ended && last < poses.length - 1, spots = Array.from({ length: 45 }, (_, n) => (n / 44) * 1.18);
        p.mat();
        p.area([...spots.map((s) => at(s, lane(s))), ...spots.map((s) => at(s, -lane(s))).reverse()], '#e9ebf2', 0.95);
        for (const side of [-1, 1]) p.line(spots.map((s) => at(s, side * lane(s))), '#8d93a3', { width: 0.09 });
        p.line([at(0, 0), at(1.18, 0)], 'signal', { width: 0.1 });
        p.line(poses.slice(0, last + 1).filter((_, n) => n % 3 === 0).map((q) => at(q.x, q.y)), 'velocity', { width: 0.09, dash: true, alpha: 0.6 });
        p.line(poses.slice(0, i + 1).filter((_, n) => n % 3 === 0 || n === i).map((q) => at(q.x, q.y)), 'velocity', { width: 0.17 });
        carAbove(p, ...at(x, y), Math.atan2(1.5 * Math.sin(yaw), Math.cos(yaw)), 1.15, steer, { mood: off ? 'dizzy' : ended ? 'happy' : 'calm' });
        if (off) cross(p, at(x, y)[0], at(x, y)[1] + 1.2, t - 0.4 - i * DT * 3, 0.45);
        else if (ended) tick(p, 4.6, 2.9, t - 0.4 - i * DT * 3, 0.45);
        p.line([[-3.6, -3.7], [3.6, -3.7]], 'white', { width: 0.22 });
        p.label('weak', -4, -3.7, 'player', 'left');
        p.label('strong', 4, -3.7, 'player', 'right');
      },
    },
    {
      say: 'Here a robot car keeps its lane. In the game, the {e:gap} turns the car in and the {h:heading} turns it straight again. Watch the hand-over.',
      alt: 'A car drives on a winding street. Two columns show both corrections. First the red one for the gap is long, then the dark one works against it, and the car ends on the line.',
      seconds: 10,
      still: 1.6,
      draw(p, t) {
        const i = Math.min(HANDOVER.length - 1, Math.floor((clamp(t - 0.4, 0, 9) / 9) * (HANDOVER.length - 1))), { x, y, yaw, h, gap, steer } = HANDOVER[i], at = (a: number, b: number): [number, number] => [a * 8.6 - 4.2, b * 8.6 + 1.4];
        p.mat();
        road(p, Array.from({ length: 70 }, (_, n) => { const a = -0.3 + (n / 69) * 1.7; return at(a, street(a)); }), 1.2);
        p.line(HANDOVER.slice(0, i + 1).filter((_, n) => n % 4 === 0).map((q) => at(q.x, q.y)), 'velocity', { width: 0.16 });
        carAbove(p, ...at(x, y), yaw, 1.3, steer, { mood: 'happy' });
        // Both corrections, up is to the left.
        const y0 = -2.6;
        p.box(0, y0, 8.6, 3.9, { fill: 'white', round: 0.25 });
        p.line([[-4, y0], [4, y0]], '#8d97ad', { width: 0.05 });
        for (const [bx, a, color, name] of [[-2, gap, 'danger', 'gap'], [2, h, 'signal', 'heading']] as const) {
          const tall = clamp((a / DEG) * 0.05, -1.7, 1.7);
          if (Math.abs(tall) > 0.02) p.box(bx, y0 + tall / 2, 1.7, Math.abs(tall), { fill: color, round: 0.08, thick: 0.03 });
          p.label(name, bx + (bx < 0 ? -0.9 : 0.9), y0, color, bx < 0 ? 'left' : 'right');
        }
        p.text('left', 0, y0 + 1.5, { size: 0.36, color: '#566080' });
        p.text('right', 0, y0 - 1.5, { size: 0.36, color: '#566080' });
      },
    },
  ],
  live: {
    formula: 'd = h + atan(k * e / v)',
    every: 0.3,
    say: ({ d, fixed }) => (fixed === 0 ? 'Fix heading is off, so it counts as {h:0°}.' : Math.abs(d) > LOCK ? 'The wheels turn 34° at most.' : 'Minus is to the right.'),
  },
  won: ({ slow, fast }) => (slow > fast
    ? `Slow, with little room, you went for the line with a correction of {k:${num(slow, 1)}}. Fast, with only {k:${num(fast, 1)}}: the wheels need time to turn, and at speed a strong pull swings.`
    : `You stayed in the lane with {k:${num(slow, 1)}} slow and {k:${num(fast, 1)}} fast. There was little to spare: slow the car can take a strong pull, at speed it swings.`),
});
