import { clamp, crate, cross, DEG, defineLesson, ease, face, limb, mix, num, robot, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

/** The chequered ball that marks the centre of mass, as in the game. */
function mark(p: Pen, x: number, y: number, r = 0.34): void {
  p.disc(x, y, r, { fill: 'white' });
  for (const from of [0, 180 * DEG]) {
    const quarter = Array.from({ length: 9 }, (_, i): P => [x + r * Math.cos(from + (i / 8) * 90 * DEG), y + r * Math.sin(from + (i / 8) * 90 * DEG)]);
    p.shape([[x, y], ...quarter], { fill: 'signal', thick: 0 });
  }
  p.arc(x, y, r, 0, 360 * DEG, 'signal', { width: 0.07 });
}
/** Straight down from the mark to the ground. */
const plumb = (p: Pen, x: number, y: number, ground: number) => p.line([[x, y], [x, ground]], 'signal', { width: 0.12, dash: true });

// The robot of the game, in metres and kilograms. Its feet stay, so its own centre follows the hips a little less than fully.
const ROBOT = 8.16, FOLLOW = 0.89, EDGE = 0.12, TRAY = 0.5, U = 8;
const FEET = -0.2; // x of the middle between its feet in the picture

/** Feet at x, y. `hips` in units to the side, `lift` raises the right foot. The body is drawn in units, 8 for a metre. */
function humanoid(p: Pen, x: number, y: number, hips: number, { lift = 0, trays = true, mood = 'calm' as 'calm' | 'worried' | 'happy' } = {}): void {
  const top = y + 2.3, hx = x + hips;
  for (const side of [-1, 1]) {
    const up = side > 0 ? lift : 0, foot: P = [x + side * 0.72, y + 0.12 + up];
    limb(p, [hx + side * 0.6, top], [foot[0], foot[1] + 0.2], { link: 1.12, width: 0.36, fill: 'shell', bend: side });
    p.box(foot[0], foot[1], 0.66, 0.26, { fill: 'graphite', round: 0.08 });
    if (trays) {
      p.bar([hx + side * 0.8, top + 1.6], [hx + side * 2.24, top + 1.04], 0.26, { fill: 'sky' });
      p.bar([hx + side * 2.24, top + 1.04], [hx + side * 4, top + 1.5], 0.26, { fill: 'sky' });
      p.box(hx + side * 4, top + 1.66, 2, 0.12, { fill: 'steel', round: 0.05 });
    } else limb(p, [hx + side * 0.8, top + 1.6], [hx + side * 1.3, top], { link: 0.9, width: 0.26, bend: side });
  }
  p.box(hx, top + 1.15, 1.4, 1.7, { fill: 'shell', round: 0.2 });
  p.box(hx, top + 1.3, 0.9, 0.8, { fill: 'mint', round: 0.12, thick: 0 });
  p.box(hx, top, 1.8, 0.56, { fill: 'player', round: 0.14 });
  p.box(hx, top + 2.75, 1.45, 1.15, { fill: 'shell', round: 0.2 });
  face(p, hx, top + 2.75, 1.15, mood);
}

export default defineLesson({
  symbols: {
    x: { name: 'balance point', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    M: { name: 'robot', color: 'force', unit: 'kg', digits: 1 },
    r: { name: 'its place', color: 'signal', unit: 'cm', times: 100 },
    m: { name: 'crates', color: 'force', unit: 'kg', digits: 1 },
    c: { name: 'their place', color: 'signal', unit: 'cm', times: 100 },
    // The same sum in two parts, short enough for the game.
    R: { name: 'by the robot', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    C: { name: 'by the crates', color: 'force', unit: 'cm', times: 100, digits: 1 },
  },
  steps: [
    {
      say: 'Tip a crate a little and it falls back. Tip it a bit more and it falls over. Watch the {x:line} down from its middle!',
      alt: 'A tall crate is tipped on its lower corner. While the line down from its middle is left of the corner it falls back. As soon as it is right of it, the crate falls over.',
      seconds: 9, still: 5.4,
      draw(p, t) {
        const tilt = t < 3.4 ? 21 * ease(t, 0.6, 1.8) * (1 - clamp((t - 2) / 0.55) ** 2) : t < 6 ? 35 * ease(t, 3.8, 5.2) : 35 + 55 * clamp((t - 6) / 0.8) ** 2;
        const floor = -3, corner = 0, w = 3, h = 5.2, turn = -tilt * DEG, back = 90 * DEG + Math.atan2(w / 2, h / 2) + turn, arm = Math.hypot(w, h) / 2;
        const x = corner + arm * Math.cos(back), y = floor + arm * Math.sin(back), over = x > corner, tipped = tilt > 1 && tilt < 89;
        p.floor(floor);
        p.at(corner, floor, { turn }, () => {
          p.box(-w / 2, h / 2, w, h, { fill: 'card', round: 0.2 });
          p.box(-w / 2, h / 2, w - 0.6, h - 0.6, { fill: 'wood', round: 0.1 });
        });
        plumb(p, x, y, floor - 0.9);
        mark(p, x, y, 0.42);
        p.disc(corner, floor, 0.2, { fill: 'graphite' });
        if (tipped) p.arrow(x, floor - 1.3, over ? 1.6 : -1.6, 0, over ? 'danger' : 'goal', { width: 0.34 });
        if (tipped) p.label(over ? 'past the corner: falls over' : 'before the corner: falls back', 0, 3.6, over ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'That middle is the {x:centre of mass}: the point where a thing balances. It is not halfway, it is closer to the heavy end.',
      alt: 'A hammer on one finger. With the finger halfway, the iron head sinks. With the finger close to the head it stays level.',
      seconds: 8, still: 6.4,
      draw(p, t) {
        // Head 0.6 kg at -3.2, handle 0.2 kg with its middle at 0.6.
        const centre = (0.6 * -3.2 + 0.2 * 0.6) / 0.8, second = t > 3.6, finger = second ? centre : 0.33, y = 0.6, sink = second ? 0 : 27 * DEG * ease(t, 0.9, 2) ** 2, settle = second ? 0.03 * Math.sin(t * 6) * Math.exp(-(t - 3.6) * 1.2) : 0;
        p.floor(-4);
        p.bar([finger, -3.6], [finger, y - 0.6], 0.8, { fill: 'sky' });
        p.disc(finger, y - 0.55, 0.4, { fill: 'graphite' });
        p.at(finger, y, { turn: sink + settle }, () => {
          p.box(0.6 - finger, 0, 8, 0.5, { fill: 'wood', round: 0.2 });
          p.box(-3.2 - finger, 0.05, 1.5, 3, { fill: 'iron', round: 0.2 });
          mark(p, centre - finger, 0, 0.42);
        });
        p.label(second ? 'here it balances' : 'halfway: it tips', finger + (second ? 0 : 0.4), 2.4, second ? 'goal' : 'danger', 'up');
        if (second) tick(p, 3.6, 3, t - 4.6, 0.6);
        else cross(p, 3.6, 3, t - 2, 0.6);
      },
    },
    {
      say: 'A robot stands as long as its {x:line} meets the {goal:green patch} from foot to foot. Move the hips to bring it back.',
      alt: 'A robot with a crate of 4 kilograms on its right tray. The line from the chequered ball lands right of its feet. With the hips further left it lands on the green patch.',
      seconds: 4, still: 1.7,
      drag: { hips: { label: 'Hips', min: -8, max: 8, value: 3, step: 0.5, unit: 'cm', digits: 1, at: ({ hips, tilt }) => {
        const dx = (hips / 100) * U - EDGE * U, dy = 2.3, k = Math.cos(tilt), s = Math.sin(tilt);
        return [FEET + EDGE * U + dx * k - dy * s, -3 + dx * s + dy * k];
      } } },
      numbers: ({ hips }, t) => {
        const h = hips / 100, x = (ROBOT * FOLLOW * h + 4 * (TRAY + h)) / (ROBOT + 4);
        return { x, tilt: x > EDGE ? -5 * DEG * Math.sin(clamp(t / 3.4) * Math.PI) ** 2 : 0 };
      },
      draw(p, _, { hips, x, tilt }) {
        const floor = -3, feet = FEET, edge = feet + EDGE * U, stands = x <= EDGE, cx = feet + x * U, cy = floor + 3.7;
        p.floor(floor);
        p.box(feet, floor - 0.1, 2 * EDGE * U, 0.24, { fill: 'goal', round: 0.05, thick: 0.05 });
        p.at(edge, floor, { turn: tilt }, () => {
          humanoid(p, feet - edge, 0, (hips / 100) * U, { mood: stands ? 'happy' : 'worried' });
          crate(p, feet - edge + (TRAY + hips / 100) * U, 4.02 + 0.65, 1.28, '4 kg');
        });
        const dx = cx - edge, dy = cy - floor, mx = edge + dx * Math.cos(tilt) - dy * Math.sin(tilt), my = floor + dx * Math.sin(tilt) + dy * Math.cos(tilt);
        plumb(p, mx, my, floor - 0.6);
        mark(p, mx, my);
        p.label(`${num(x * 100, 1)} cm`, mx, floor - 0.6, 'signal', 'down');
        p.label('feet: up to 12 cm', feet - 1.1, floor - 0.6, 'goal', 'left');
        p.label(stands ? 'It stands' : 'It tips!', -2.6, 3.9, stands ? 'goal' : 'danger', 'up');
      },
    },
    {
      say: 'Two things share one {x:balance point}. The heavier one has it closer. Equal weights meet in the middle.',
      alt: 'A robot of 8 kilograms and a crate, 50 centimetres apart on a plank. The point where the plank balances moves from 10 to 25 centimetres as the crate grows from 2 to 8 kilograms.',
      seconds: 10, still: 5.6,
      formula: 'x = (M * r + m * c) / (M + m)',
      twice: 'Twice the {m:crate}: the point moves closer to it, but never past it.',
      numbers: (_, t) => {
        const m = track(t, [[2, 2], [3.4, 4], [6, 4], [7.4, 8]]);
        return { M: 8, r: 0, m, c: 0.5, x: (m * 0.5) / (8 + m) };
      },
      draw(p, _, { m, x }) {
        const floor = -4, y = -1.7, at = (metres: number) => -3.4 + metres * 13.6, size = 1.25 * Math.cbrt(m / 2), px = at(x);
        p.floor(floor);
        p.shape([[px - 0.95, floor], [px + 0.95, floor], [px, y - 0.16]], { fill: 'steel', round: 0.12 });
        p.box(at(0.25), y, 9.4, 0.32, { fill: 'wood', round: 0.12 });
        robot(p, at(0), y + 0.16, { size: 3.9 });
        crate(p, at(0.5), y + 0.16 + size / 2, size);
        p.arrow(at(0), 4.1, 0, -8 * 0.17, 'force', { width: 0.36 });
        p.arrow(at(0.5), y + 0.5 + size + m * 0.17, 0, -m * 0.17, 'force', { width: 0.36 });
        p.label('8 kg', at(0) + 0.2, 3.6, 'force', 'right');
        p.label(`${num(m, 1)} kg`, at(0.5) - 0.2, y + 0.6 + size + m * 0.1, 'force', 'left');
        mark(p, px, y, 0.4);
        p.measure([at(0), y - 0.95], [px, y - 0.95], `${num(x * 100, 1)} cm`, 'signal', { side: 'down' });
        p.measure([px, y - 0.95], [at(0.5), y - 0.95], `${num(50 - x * 100, 1)} cm`, 'signal', { side: 'down' });
      },
    },
    {
      say: 'A careful step starts this way: first the hips move over one foot, then the other foot lifts. In the game, watch where the {x:line} lands.',
      alt: 'A walking robot. Its hips and the line from its centre of mass move over the left foot. Only then the right foot leaves the ground, and the green patch shrinks to one foot.',
      seconds: 7, still: 3.6,
      draw(p, t) {
        const shift = ease(t, 0.6, 1.9) - ease(t, 5.2, 6.4), up = ease(t, 2.3, 3.1) - ease(t, 4.2, 5), floor = -3.6, scale = 1.35, hips = -0.81 * shift, x = hips * FOLLOW, mid = -1.7;
        p.floor(floor);
        const from = -1.05, to = mix(1.05, -0.39, up > 0.02 ? 1 : 0);
        p.box(mid + ((from + to) / 2) * scale, floor - 0.12, (to - from) * scale, 0.28, { fill: 'goal', round: 0.05, thick: 0.05 });
        p.at(mid, floor, { scale }, () => humanoid(p, 0, 0, hips, { lift: 0.75 * up, trays: false, mood: up > 0.5 ? 'happy' : 'calm' }));
        plumb(p, mid + x * scale, floor + 2.65 * scale, floor - 0.6);
        mark(p, mid + x * scale, floor + 2.65 * scale, 0.44);
        p.label(t < 2.2 ? '1. hips over one foot' : t < 5 ? '2. lift the other' : 'and back', 3.1, 0, t < 2.2 || t > 5 ? 'signal' : 'goal', 'up');
      },
    },
  ],
  live: {
    formula: 'x = R + C',
    say: ({ next, side }) => (next > 0 ? `Feet: 12 cm to each side. Next: ${num(next, next % 1 ? 1 : 0)} kg on the ${side < 0 ? 'left' : 'right'}.` : 'Feet: 12 cm to each side. All crates are on.'),
  },
  won: ({ x, r, c, m }) => `The {m:${num(m)} kg} of crates sit {c:${num(Math.abs(c) * 100)} cm} to the right, outside your feet. You kept the robot {r:${num(Math.abs(r) * 100)} cm} to the left. Together they balance at {x:${num(Math.abs(x) * 100)} cm}, above the patch.`,
});
