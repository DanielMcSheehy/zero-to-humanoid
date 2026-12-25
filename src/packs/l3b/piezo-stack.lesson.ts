import { clamp, defineLesson, ease, face, mix, num, track } from '@lesson';
import type { P, Pen } from '@lesson';

// The stack of the game, 15 µm at 150 V: 200 plates that grow by half a nanometre for every volt.
const PLATES = 200, EACH = 0.5e-9, MOST = 150, HAIR = 75; // HAIR in µm
const DRAWN = 14; // plates in the picture, as in the game
const CALM = '#dfe6ee', DARK = '#a8c8e8';

/** Plates between a and b along x. `k` from 0 to 1 is how much voltage they get. */
function plates(p: Pen, a: number, b: number, y: number, h: number, k: number): void {
  const w = (b - a) / DRAWN;
  for (let i = 0; i < DRAWN; i++) {
    p.box(a + w * (i + 0.5), y, 0.9 * w, h, { fill: i % 2 ? DARK : CALM, round: 0.05, thick: 0.06 });
    if (k > 0.02) p.fade(0.75 * k, () => p.box(a + w * (i + 0.5), y, 0.9 * w, h, { fill: 'electric', round: 0.05, thick: 0 }));
  }
}

const REST = 3.2, STEP = 1.05; // length of the stack in the walker, and its growth, much enlarged
interface Walk { rear: number; front: number; volts: number; grip: 'rear' | 'front' }
/** Four beats of a second each: grow, change the grip, shrink, change back. */
function walk(t: number, change: boolean): Walk {
  const n = Math.floor(t / 4), s = t - 4 * n, volts = ease(s, 0, 0.9) - ease(s, 2, 2.9), grown = STEP * volts;
  if (!change) return { rear: 0, front: REST + grown, volts, grip: 'rear' };
  const grip = s >= 1.2 && s < 3.2 ? 'front' : 'rear', rear = STEP * (s < 1.5 ? n : n + 1 - volts);
  return { rear, front: rear + REST + grown, volts, grip };
}
function walker(p: Pen, x: number, y: number, { rear, front, volts, grip }: Walk, rail = 11.4): number {
  p.box(0, y - 0.95, rail, 0.4, { fill: 'steel', round: 0.1 });
  plates(p, x + rear + 0.45, x + front - 0.45, y + 0.25, 1, volts);
  for (const [name, at] of [['rear', x + rear], ['front', x + front]] as const) {
    const held = grip === name, gap = held ? 0 : 0.17;
    p.box(at, y + 0.25, 0.9, 1.4, { fill: 'graphite', round: 0.12 });
    for (const s of [1, -1]) p.box(at, y - 0.95 + s * (0.36 + gap), 1.05, 0.3, { fill: held ? 'electric' : 'stone', round: 0.08, thick: 0.05 });
  }
  const tip = x + front + 1.7;
  p.bar([x + front + 0.45, y + 0.25], [tip, y + 0.25], 0.14, { fill: 'brass' });
  face(p, x + rear, y + 1.35, 1, 'calm', 0.6);
  return tip;
}

export default defineLesson({
  symbols: {
    n: { name: 'plates' },
    d: { name: 'growth per volt', unit: 'nm', digits: 1, times: 1e9 },
    V: { name: 'voltage', color: 'electric', unit: 'V' },
    x: { name: 'growth', color: 'signal', unit: 'µm', digits: 1, times: 1e6 },
  },
  steps: [
    {
      say: 'Some robots must move by a thousandth of a millimetre. A crystal can do it. In this lighter it works in reverse: squeezed, it makes a {V:spark}.',
      alt: 'A lighter cut open. A thumb presses, a hammer hits a crystal, and a spark jumps from a wire to the gas nozzle, which lights.',
      seconds: 5,
      still: 2.35,
      draw(p, t) {
        const press = track(t, [[0, 0], [1.8, 1], [3.6, 1], [4.6, 0]]), hit = t > 2 ? 1 - ease(t, 3.8, 4.8) : 0, spark = t > 2.05 && t < 2.6;
        p.floor(-4.4);
        p.box(-1.2, -0.7, 5.2, 7.2, { fill: 'rose', round: 0.6 });
        p.box(-1.2, -0.9, 3.4, 5.8, { fill: 'white', round: 0.3, thick: 0 });
        const button = mix(3.6, 2.6, press), hammer = mix(mix(1.1, 1.5, press), -0.6, hit);
        const zig: P[] = Array.from({ length: 9 }, (_, i) => [-1.2 + (i % 2 ? 0.45 : -0.45), mix(button - 0.3, hammer + 0.6, i / 8)]);
        p.line(zig, '#7c869b', { width: 0.12 });
        p.box(-1.2, button, 2.4, 0.8, { fill: 'graphite', round: 0.2 });
        p.box(-1.2, hammer, 1.7, 1.1, { fill: 'steel' });
        const squash = spark ? 0.12 : 0;
        p.box(-1.2, -2 - squash / 2, 1.4, 1.6 - squash, { fill: DARK, round: 0.1 });
        if (spark) p.fade(0.6, () => p.box(-1.2, -2.06, 1.4, 1.5, { fill: 'electric', round: 0.1, thick: 0 }));
        p.box(-1.2, -3.2, 2.6, 0.7, { fill: 'graphite', round: 0.1 });
        p.line([[-0.5, -2], [2.9, -2], [2.9, 0.9]], 'graphite', { width: 0.14 });
        p.disc(2.9, 1, 0.2, { fill: 'steel', thick: 0.03 });
        p.box(4.3, -1.7, 0.5, 5.2, { fill: 'steel' });
        if (spark) {
          const zap: P[] = Array.from({ length: 6 }, (_, i) => [mix(3, 4.15, i / 5), 1 + (i % 2 ? 0.3 : -0.2) * (i > 0 && i < 5 ? 1 : 0)]);
          p.line(zap, 'electric', { width: 0.16 });
          p.spot(3.6, 1, 1, clamp((t - 2.05) * 2), 'electric');
        }
        const flame = ease(t, 2.4, 2.8) * (1 - ease(t, 4.2, 4.8));
        if (flame > 0.05) p.at(4.3, 1, { scale: flame }, () => {
          const w = 0.06 * Math.sin(t * 20);
          p.shape([[-0.5, 0.4], [-0.62, 1.1], [w, 2.6], [0.62, 1.1], [0.5, 0.4], [0, 0]], { fill: '#ffb13d', round: 0.2, thick: 0 });
          p.shape([[-0.25, 0.35], [-0.3, 0.8], [w, 1.6], [0.3, 0.8], [0.25, 0.35], [0, 0.15]], { fill: '#fff1b8', round: 0.12, thick: 0 });
        });
        if (t > 1.95 && t < 3.6) p.arrow(-3.2, 0.7, 0, -1.6, 'force', { width: 0.36 });
        p.label('crystal', -2.2, -2, 'signal', 'left');
      },
    },
    {
      say: 'Give the crystal {V:voltage}, and it grows. One plate grows by almost nothing, so {n:200} of them are stacked.',
      alt: 'A tower of crystal plates next to a hair, both hugely enlarged. With more voltage the tower gets a little higher, at most a fifth of the hair.',
      drag: { V: { label: 'Voltage', min: 0, max: MOST, value: 20, step: 5, at: ({ V }) => [-5, -3.5 + (V / MOST) * 6.6] } },
      numbers: ({ V }) => ({ n: PLATES, d: EACH, x: PLATES * EACH * V }),
      formula: 'x = n * d * V',
      twice: 'Twice the {V:voltage}, or twice the plates: twice the {x:growth}.',
      seconds: 3,
      draw(p, t, { V, x }) {
        const unit = 0.075, base = -4, low = 2, top = low + x * 1e6 * unit, k = V / MOST;
        p.floor(-4.3);
        p.box(-5, -0.2, 0.55, 7.2, { fill: 'white', round: 0.27 });
        if (V > 0) p.box(-5, -3.5 + 3.3 * k, 0.32, 6.6 * k + 0.2, { fill: 'electric', round: 0.16, thick: 0 });
        const h = (top - base) / DRAWN;
        for (let i = 0; i < DRAWN; i++) {
          p.box(-2.1, base + h * (i + 0.5), 2.4, 0.9 * h, { fill: i % 2 ? DARK : CALM, round: 0.05, thick: 0.05 });
          if (k > 0) p.fade(k * (0.6 + 0.12 * Math.sin((t * 2 * Math.PI) / 3 + i)), () => p.box(-2.1, base + h * (i + 0.5), 2.4, 0.9 * h, { fill: 'electric', round: 0.05, thick: 0 }));
        }
        p.line([[-3.6, low], [5.4, low]], 'signal', { width: 0.06, dash: true });
        const r = (HAIR * unit) / 2;
        p.disc(2.7, low - r, r, { fill: '#8a5a3c' });
        p.disc(2.7, low - r, 0.72 * r, { fill: '#a87652', thick: 0 });
        p.disc(2.7, low - r, 0.2 * r, { fill: '#6b4229', thick: 0 });
        p.label(`a hair, ${HAIR} µm`, 2.7, low - r, 'signal', 'down');
        if (V > 0) p.measure([-0.6, low], [-0.6, top], `${num(x * 1e6, 1)} µm`, 'signal', { side: 'right' });
        p.label(`${num(V)} V`, -5, 3.3, 'electric', 'up');
      },
    },
    {
      say: 'This is as far as it can grow. To get further, it walks: the back holds while it grows, then the front holds while it {x:shrinks}.',
      alt: 'A crystal stack between two clamps on a rail. The back clamp holds while it grows, the front clamp holds while it shrinks. So it moves on.',
      seconds: 8,
      still: 5.6,
      draw(p, t) {
        const now = walk(t, true), beat = Math.floor(t % 4), says = ['grow', 'change the grip', 'shrink', 'change the grip'][beat];
        p.mat();
        const x = -4.15, start = x + REST + 1.7;
        p.at(0, -0.2, { scale: 1.2 }, () => {
          const tip = walker(p, x, 0, now, 9.6), way = tip - start;
          p.label('holds', x + (now.grip === 'rear' ? now.rear : now.front), -1.7, 'electric', 'down');
          p.line([[start, 2.2], [start, -0.2]], 'signal', { width: 0.07, dash: true });
          if (way > 0.3) p.measure([start, 1.9], [tip, 1.9], `${num((15 * way) / STEP)} µm`, 'signal');
        });
        p.label(says, -3.4, 3.6, beat % 2 ? 'electric' : 'signal', 'up');
      },
    },
    {
      say: 'The changing grip makes the step. With the same {V:voltage} but always the same grip, it only rocks on the spot.',
      alt: 'Two walkers with the same beat. The upper one never changes its grip and rocks to and fro. The lower one changes it and walks on.',
      seconds: 8,
      still: 7.2,
      draw(p, t) {
        p.mat();
        const start = -4.4 + REST + 1.7;
        for (const [y, change] of [[2.5, false], [-2.2, true]] as const) {
          const tip = walker(p, -4.4, y, walk(t, change));
          p.line([[start, y + 1.6], [start, y - 0.4]], 'signal', { width: 0.07, dash: true });
          p.disc(tip, y + 0.25, 0.13, { fill: 'signal', thick: 0 });
        }
        p.label('grip never changes', 0, 0.75, 'danger', 'down');
        p.label('grip changes', 0, -3.95, 'goal', 'down');
      },
    },
    {
      say: 'Microscopes focus with such stacks. In the game, count your {x:micrometres} before you give the last volts.',
      alt: 'A microscope lens moves by a few micrometres above a glass slide. The picture of a cell next to it goes from blurred to sharp.',
      seconds: 7,
      still: 3.6,
      draw(p, t) {
        const off = track(t, [[0, 1], [0.8, 1], [3, 0], [5, 0], [6.6, 1]]), y = 0.35 * off, clear = 1 - off;
        p.floor(-4.2);
        p.box(-5.2, -0.2, 0.7, 8, { fill: 'graphite' });
        p.box(-4, 3.6, 2.6, 0.6, { fill: 'graphite' });
        const top = 3.3, low = 1 + y, h = (top - low) / 8;
        for (let i = 0; i < 8; i++) {
          p.box(-2.9, low + h * (i + 0.5), 1.5, 0.88 * h, { fill: i % 2 ? DARK : CALM, round: 0.04, thick: 0.04 });
          p.fade(0.75 * clear, () => p.box(-2.9, low + h * (i + 0.5), 1.5, 0.88 * h, { fill: 'electric', round: 0.04, thick: 0 }));
        }
        p.shape([[-3.9, low], [-1.9, low], [-1.9, low - 1.5], [-2.4, low - 2.4], [-3.4, low - 2.4], [-3.9, low - 1.5]], { fill: 'steel', round: 0.1 });
        p.area([[-3.3, low - 2.4], [-2.5, low - 2.4], [-2.9, -2.7 + y]], '#ffe9a8', 0.8);
        p.box(-2.9, -2.95, 4, 0.3, { fill: '#cfe4f5', round: 0.05 });
        p.box(-3.2, -3.7, 4.6, 0.9, { fill: 'graphite' });
        p.disc(2.6, 0.2, 2.9, { fill: 'graphite' });
        p.window(2.6, 0.2, 2.6, () => {
          p.disc(2.6, 0.2, 2.6, { fill: 'white', thick: 0 });
          // Out of focus, the cell is a pile of pale copies side by side.
          const copies = 9;
          for (let i = 0; i < copies; i++) {
            const a = (i / copies) * 2 * Math.PI, dx = 0.62 * off * Math.cos(a), dy = 0.62 * off * Math.sin(a);
            p.fade(off < 0.02 ? 1 : mix(0.5, 0.14, clamp(off * 3)), () => {
              p.disc(2.6 + dx, 0.2 + dy, 1.7, { fill: 'rose', thick: 0 });
              p.disc(2.9 + dx, 0.4 + dy, 0.62, { fill: '#c0506a', thick: 0 });
              for (const [cx, cy] of [[1.7, 0.9], [1.9, -0.7], [3.2, -0.8], [2.4, 1.4]]) p.disc(cx + dx, cy + dy, 0.17, { fill: '#c98a94', thick: 0 });
            });
            if (off < 0.02) break;
          }
        });
        p.label(clear > 0.95 ? 'sharp' : `${num(8 * off, 1)} µm off`, 2.6, -3, clear > 0.95 ? 'goal' : 'signal', 'down');
      },
    },
  ],
  live: { formula: 'x = n * d * V', say: ({ grips }) => (grips ? '{V:Front holds}: when it shrinks, the back follows.' : '{V:Back holds}: when it grows, the front moves.') },
  won: ({ steps, x, needle }) => `${num(steps)} steps made ${num(needle - x * 1e6, 1)} µm, the last volts another ${num(x * 1e6, 1)}: {x:${num(needle, 1)} µm} in all. The grip made the distance, the voltage the exact place.`,
});
