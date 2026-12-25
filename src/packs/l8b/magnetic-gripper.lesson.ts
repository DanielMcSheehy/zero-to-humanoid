import { cross, defineLesson, ease, mix, num, tick, track } from '@lesson';
import type { Mood, P, Pen } from '@lesson';
import { housing, tryAll } from './learn-l8b-stick.ts';

// The rule of the game: the field fades to a third every centimetre, and a sheet catches what fades inside it.
const FULL = 3; // N for every ampere squared, on very thick steel that touches the magnet
const FADE = 100; // 1/m
/** N/A² on a sheet between the depths `gap` and `gap + thick`, in metres. */
const grip = (gap: number, thick: number) => FULL * (Math.exp(-FADE * gap) - Math.exp(-FADE * (gap + thick)));
const THICK = { t: 0.012, weight: 17.7 }, THIN = { t: 0.007, weight: 5.6 };

/** The magnet of the game: iron pole below, coil above it. `on` from 0 to 1 is its glow. */
function magnet(p: Pen, x: number, y: number, on: number, { w = 3.2, mood = 'calm' as Mood } = {}): void {
  housing(p, x, y + 1.3, { w: w * 0.62, h: 1.1, mood });
  p.box(x, y + 0.9, w * 0.72, 0.8, { fill: 'brass', round: 0.12 });
  for (let i = 0; i < 6; i++) {
    const cx = x + (i - 2.5) * w * 0.115;
    p.line([[cx - 0.04, y + 0.56], [cx + 0.04, y + 1.24]], '#8d6f35', { width: 0.07 });
    if (on > 0.03) p.line([[cx - 0.04, y + 0.56], [cx + 0.04, y + 1.24]], 'electric', { width: 0.16, alpha: on });
  }
  p.box(x, y + 0.25, w, 0.5, { fill: 'iron', round: 0.06 });
}

const FIELD = 'electric';
/** Lines of the field, from one half of the pole through the steel to the other. `cm` is the size of a centimetre. */
function field(p: Pen, x: number, y: number, lines: number, cm: number, t: number, w = 3.2): void {
  const n = Math.round(lines);
  for (let i = 0; i < n; i++) {
    // As many lines reach a depth as the fading leaves there.
    const deep = -Math.log(1 - (i + 0.5) / n) * cm * (0.01 * FADE), a = w * (0.06 + 0.4 * ((i + 0.5) / n));
    const points: P[] = Array.from({ length: 25 }, (_, k): P => {
      const u = (k / 24) * Math.PI;
      return [x - a * Math.cos(u), y - deep * Math.min(1, 1.25 * Math.sin(u))];
    });
    p.line(points, FIELD, { width: 0.07, alpha: 0.85 });
    const at = points[Math.floor(((t * 0.5 + i * 0.37) % 1) * 24.99)];
    p.disc(...at, 0.09, { fill: 'white', thick: 0 });
  }
}

const FLOOR = -3.4;

export default defineLesson({
  symbols: {
    F_1: { name: 'pull on sheet 1', color: 'force', unit: 'N' },
    F_2: { name: 'pull on sheet 2', color: 'danger', unit: 'N' },
    k: { name: 'grip', color: 'signal', unit: 'N/A²', digits: 1 },
    I: { name: 'current', color: 'electric', unit: 'A', digits: 1 },
  },
  steps: [
    {
      say: 'A robot can lift steel without fingers, because current in a coil makes a magnet. Holes do not matter. But aluminium stays where it is.',
      alt: 'A magnet tries four things. It lifts a steel can and a steel plate full of holes. An aluminium can and a block of wood stay on the table.',
      seconds: 10.4, still: 4.2,
      draw(p, t) {
        const high = 1.6, can = (fill: 'steel' | '#dfe6ee', band: string) => (q: Pen, x: number, y: number) => { q.box(x, y + high / 2, 1.5, high, { fill, round: 0.12 }); q.box(x, y + high / 2, 1.5, 0.8, { fill: band, round: 0, thick: 0 }); };
        tryAll(p, t, [
          { name: 'steel', holds: true, draw: can('steel', '#7f8a9e') },
          { name: 'aluminium', holds: false, draw: can('#dfe6ee', '#a8c8e8') },
          { name: 'steel', holds: true, draw: (q, x, y) => { q.box(x, y + high / 2, 2, high, { fill: 'steel', round: 0.05 }); for (let i = 0; i < 6; i++) q.disc(x - 0.6 + (i % 3) * 0.6, y + 0.45 + Math.floor(i / 3) * 0.7, 0.18, { fill: '#5a6377', thick: 0 }); } },
          { name: 'wood', holds: false, draw: (q, x, y) => { q.box(x, y + high / 2, 1.8, high, { fill: 'wood', round: 0.08 }); for (const k of [0.4, 0.8, 1.2]) q.line([[x - 0.8, y + k], [x + 0.8, y + k + 0.06]], '#b08d5c', { width: 0.05 }); } },
        ], -3, high, (x, y, on, mood) => magnet(p, x, y, on, { w: 2, mood }));
      },
    },
    {
      say: 'A robot must also let go, and the red magnet never does. A coil is a magnet only while {I:current} flows. Switch it off, and the steel drops.',
      alt: 'Two tools over two bins. A horseshoe magnet shakes, but the steel part stays on it. The current in the coil next to it is switched off, and its part falls into the bin.',
      seconds: 7, still: 5.2,
      draw(p, t) {
        const off = 3, on = 1 - ease(t, off, off + 0.15), y = 0.2, shake = t > 2.4 && t < 5.4 ? 0.16 * Math.sin(t * 22) : 0, fall = Math.min(3, 7 * Math.max(0, t - off) ** 2);
        p.floor(FLOOR);
        for (const x of [-3, 3]) for (const side of [-1, 1]) p.box(x + side * 1.5, FLOOR + 0.65, 0.25, 1.3, { fill: 'mint', round: 0.05 });
        housing(p, -3 + shake, y + 1.9, { mood: t > 2.6 ? 'worried' : 'calm' });
        p.arc(-3 + shake, y + 1.05, 0.8, 0, Math.PI, '#d0545c', { width: 0.55 });
        for (const side of [-1, 1]) {
          p.box(-3 + shake + side * 0.8, y + 0.8, 0.55, 0.6, { fill: '#d0545c', round: 0, thick: 0 });
          p.box(-3 + shake + side * 0.8, y + 0.25, 0.55, 0.5, { fill: 'steel', round: 0.03 });
        }
        p.box(-3 + shake, y - 0.2, 2.2, 0.4, { fill: 'steel', round: 0.06 });
        p.box(3, y - 0.2 - Math.min(fall, y - 0.4 - FLOOR), 2.2, 0.4, { fill: 'steel', round: 0.06 });
        magnet(p, 3, y, on, { w: 2.6, mood: t > off + 0.6 ? 'happy' : 'calm' });
        p.label(on > 0.5 ? 'current on' : 'current off', 3, y + 2.8, on > 0.5 ? 'electric' : 'signal', 'up');
        p.label('always a magnet', -3, y + 3.1, 'signal', 'up');
        cross(p, -5.2, -0.6, t - 4.2, 0.5);
        tick(p, 5.2, -0.6, t - 4.2, 0.5);
      },
    },
    {
      say: 'What the first sheet cannot catch goes on into the next. Turn down the {I:current} until only one sheet comes up.',
      alt: 'A magnet over a stack of steel sheets, cut open. Lines run from the magnet through the first sheet, and some reach the second. With much current all sheets come up, with less only the first, with little none.',
      seconds: 4, still: 2,
      drag: { I: { label: 'Current', min: 1, max: 10, value: 10, step: 0.1, at: ({ I }) => [-4.5 + I * 0.9, 4.4] } },
      numbers: ({ I }) => ({ k: grip(0, THICK.t), F_1: grip(0, THICK.t) * I ** 2, F_2: grip(THICK.t, THICK.t) * I ** 2 }),
      formula: 'F_1 = k * I^2',
      twice: 'Twice the {I:current}: four times the {F_1:pull}, on every sheet.',
      draw(p, t, { I, F_1, F_2 }) {
        const cm = 0.85, high = THICK.t * 100 * cm, w = 6.4, up = [0, 1, 2].filter((i) => grip(i * THICK.t, THICK.t) * I ** 2 > THICK.weight).length, floor = -4, x = -1, u = 0.0115;
        const y = up ? 0.6 + 0.08 * Math.sin((t / 4) * Math.PI * 2) : floor + 3 * high; // too weak: all of them stay
        p.floor(floor);
        for (let i = 2; i >= 0; i--) p.box(x, i < up ? y - (i + 0.5) * high : floor + (2.5 - i) * high, w, high - 0.06, { fill: i % 2 ? 'stone' : 'steel', round: 0.05, thick: 0.05 });
        p.line([[-4.5, 4.4], [4.5, 4.4]], 'white', { width: 0.22 });
        p.line([[-4.5, 4.4], [-4.5 + I * 0.9, 4.4]], 'electric', { width: 0.22 });
        magnet(p, x, y, I / 10, { w: 4, mood: up === 1 ? 'happy' : 'worried' });
        field(p, x, y, 1 + (I / 10) ** 2 * 15, cm, t, 4);
        p.arrow(x - 2.8, y - 0.8 * high, 0, F_1 * u, 'force', { width: 0.34 });
        p.arrow(x - 2.3, y - 1.8 * high, 0, F_2 * u, 'danger', { width: 0.34 });
        p.label(`sheet 1: ${num(F_1)} N`, x + w / 2, y - 0.5 * high, 'force', 'right');
        p.label(`sheet 2: ${num(F_2)} N`, x + w / 2, y - 1.5 * high, 'danger', 'right');
        p.label(['too weak', 'just one!', 'two at once', 'three at once'][up], 3.9, 2.4, up === 1 ? 'goal' : 'danger', 'up');
        p.label('each weighs 18 N', x, floor + 0.1, 'signal', 'down');
      },
    },
    {
      say: 'Here are {I:4 A} on three stacks. Thin sheets catch little, so the pull reaches all three. Through cardboard, every pull is weak.',
      alt: 'Three magnets with the same current. From thick steel one sheet comes up. From thin steel all three come up. With cardboard on top of the thin steel, only one.',
      seconds: 7, still: 5,
      draw(p, t) {
        const cm = 0.95, up = 1.7 * (ease(t, 1.6, 3) - ease(t, 6.3, 7)), floor = FLOOR;
        p.floor(floor);
        [{ ...THICK, gap: 0, takes: 1, name: 'thick' }, { ...THIN, gap: 0, takes: 3, name: 'thin' }, { ...THIN, gap: 0.012, takes: 1, name: 'cardboard' }].forEach(({ t: thick, gap, takes, name }, k) => {
          const x = (k - 1) * 3.8, high = thick * 100 * cm, card = gap * 100 * cm, top = floor + 3 * high, y = top + card + up;
          for (let i = 2; i >= 0; i--) p.box(x, floor + (2.5 - i) * high + (i < takes ? up : 0), 3.3, high - 0.05, { fill: i % 2 ? 'stone' : 'steel', round: 0.04, thick: 0.05 });
          if (card) p.box(x, top + card / 2 + up, 3.3, card - 0.04, { fill: 'card', round: 0.03, thick: 0.04 });
          magnet(p, x, y, 0.4, { w: 2.4, mood: t < 2.4 ? 'calm' : takes === 1 ? 'happy' : 'worried' });
          field(p, x, y, 6, cm, t, 2.4);
          p.text(name, x, floor - 1.1, { size: 0.45 });
          if (takes === 1) tick(p, x + 1.35, 3.4, t - 3.2, 0.42);
          else cross(p, x + 1.35, 3.4, t - 3.2, 0.42);
        });
      },
    },
    {
      say: 'Car plants feed their presses like this. One sheet becomes a door, but two at once can break the press. In the game, watch {F_2:sheet 2}.',
      alt: 'A magnet carries one steel sheet to a press, and the press makes a car door of it. Then it brings two sheets at once, and the press gets stuck.',
      seconds: 11, still: 4.6,
      draw(p, t) {
        const second = t >= 5.5, s = second ? t - 5.5 : t, sheets = second ? 2 : 1, high = 0.3, home = -3.6, press = 2.7, bed = FLOOR + 0.9, stack = (second ? 3 : 4) * high;
        const x = track(s, [[0, home], [1.3, home], [2.2, press], [3, press], [3.7, home], [5.5, home]]), y = track(s, [[0, 2.4], [0.7, 0], [0.9, 0], [1.4, 2.4], [2.2, 2.4], [2.7, second ? 0.55 : 0.25], [3, 0.4], [3.4, 2.4], [5.5, 2.4]]) + FLOOR + (s < 1.3 ? stack : mix(stack, 0.9 + high * sheets, ease(s, 1.4, 2.2)));
        const on = ease(s, 0.6, 0.8) - ease(s, 2.7, 2.8), carried = s > 0.8 && s < 2.75, hit = ease(s, 3.7, 4) - ease(s, 4.7, 5.2), made = !second && s > 3.95;
        p.floor(FLOOR);
        for (let i = 0; i < (s > 0.8 ? (second ? 1 : 3) : second ? 3 : 4); i++) p.box(home, FLOOR + (i + 0.5) * high, 2.9, high - 0.05, { fill: i % 2 ? 'stone' : 'steel', round: 0.03, thick: 0.04 });
        // The press: a bed below, a stamp above.
        p.box(press, FLOOR + 0.45, 3.9, 0.9, { fill: 'graphite', round: 0.1 });
        for (const side of [-1, 1]) p.box(press + side * 2.35, 0.4, 0.45, 7.6, { fill: 'graphite', round: 0.1 });
        const sheet = (cx: number, cy: number, i: number) => p.box(cx, cy, 2.9, high - 0.05, { fill: i % 2 ? 'stone' : 'steel', round: 0.03, thick: 0.04 });
        if (made) {
          p.shape([[press - 1.4, bed], [press - 1.4, bed + 0.75], [press - 0.5, bed + 1.35], [press + 1.2, bed + 1.35], [press + 1.4, bed + 0.7], [press + 1.4, bed]], { fill: 'sky', round: 0.12 });
          p.shape([[press - 1, bed + 0.75], [press - 0.4, bed + 1.15], [press + 1, bed + 1.15], [press + 1.1, bed + 0.75]], { fill: 'white', round: 0.08, thick: 0 });
        } else if (s > 0.8) for (let i = 0; i < sheets; i++) sheet(carried ? x : press, carried ? y - (i + 0.5) * high : bed + (sheets - i - 0.5) * high, i);
        const stamp = mix(3.3, bed + (second ? 0.66 : 1.4), hit);
        p.box(press, stamp + 0.45, 3.6, 0.9, { fill: 'stone', round: 0.1 });
        p.bleed(() => p.box(press, stamp + 4.9, 0.8, 8, { fill: 'steel', round: 0.05 }));
        magnet(p, x, y, on, { w: 2, mood: second && s > 1 ? 'worried' : 'calm' });
        if (second && s > 3.95) for (const side of [-1, 1]) for (const k of [0.1, 0.45, 0.8]) p.line([[press + side * 1.6, bed + 0.5], [press + side * (2 + k * 0.4), bed + 0.3 + k * 1.4]], 'danger', { width: 0.1 });
        if (second) cross(p, -0.4, 0.6, s - 4.1, 0.55);
        else tick(p, -0.4, 0.6, s - 4.1, 0.55);
        p.label(second ? 'two sheets' : 'one sheet', -3.6, 3.6, second ? 'danger' : 'goal', 'up');
      },
    },
  ],
  live: { formula: 'F_1 = k * I^2', say: ({ F_2, weight }) => (weight > 0 ? `{F_2:Sheet 2: ${num(F_2)} N}. Each sheet weighs ${num(weight)} N.` : '') },
  won: ({ thick, thin, covered }) => `You took one sheet at a time: {I:${num(thick, 1)} A} for thick steel, {I:${num(thin, 1)} A} for thin, {I:${num(covered, 1)} A} through cardboard. More would have reached {F_2:the next sheet}.`,
});
