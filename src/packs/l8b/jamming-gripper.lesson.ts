import { TAU, chance, clamp, cross, defineLesson, during, ease, head, mix, num, tick } from '@lesson';
import type { P, Paint, Pen } from '@lesson';
import { air, bean, grains, hand, turnOf } from './learn-l8b-soft.ts';

const RUBBER: Paint = '#e8b4b8';
/** The bag under its cup. `top(x)` is the height of what lies below it: soft, it flows around that; `hard` from 0 to 1. `low` is its lowest point. */
function bag(p: Pen, x: number, low: number, wide: number, tall: number, under: (x: number) => number, hard: number, mood: 'calm' | 'happy' | 'worried' = 'calm'): void {
  const half = wide / 2, bottom = (u: number) => Math.max(low + 0.55 * tall * (1 - Math.sqrt(Math.max(0, 1 - Math.abs(u / half) ** 3))), under(x + u)), high = low + tall;
  const skin: P[] = [[x - half, high]];
  for (let i = 0; i <= 48; i++) {
    const u = -half + (i / 48) * wide;
    skin.push([x + u, bottom(u) - 0.08]);
  }
  skin.push([x + half, high]);
  p.shape(skin, { fill: RUBBER, thick: 0.05 });
  grains(p, x - half + 0.1, x + half - 0.1, (at) => bottom(at - x) + 0.02, high, 0.42);
  p.fade(0.3 + 0.7 * hard, () => p.line(skin, hard > 0.5 ? 'pressure' : RUBBER, { width: 0.1 + 0.08 * hard }));
  hand(p, x, high - 0.35, wide + 0.35, mood);
}

/** Things of the game from the side: how high they are at `u` from their middle, and how they look. */
const THINGS = {
  tap: { half: 1, top: (u: number) => (Math.abs(u) < 0.38 ? 1.5 : Math.abs(u) < 1 ? 1.15 : 0) },
  bolt: { half: 0.5, top: (u: number) => (Math.abs(u) < 0.22 ? 1.15 : Math.abs(u) < 0.5 ? 0.45 : 0) },
  die: { half: 0.42, top: (u: number) => (Math.abs(u) < 0.42 ? 0.84 : 0) },
  marble: { half: 0.48, top: (u: number) => (Math.abs(u) < 0.48 ? 0.48 + Math.sqrt(0.48 ** 2 - u * u) : 0) },
} as const;
type Thing = keyof typeof THINGS;
function draw(p: Pen, thing: Thing, x: number, y: number): void {
  if (thing === 'tap') {
    p.box(x, y + 0.5, 0.75, 1, { fill: 'brass', round: 0.08 });
    p.bar([x - 0.85, y + 0.95], [x + 0.85, y + 0.95], 0.36, { fill: 'brass' });
    p.disc(x, y + 1.25, 0.26, { fill: 'brass', thick: 0.04 });
  } else if (thing === 'bolt') {
    p.box(x, y + 0.75, 0.42, 0.85, { fill: 'steel', round: 0.05 });
    p.box(x, y + 0.23, 1, 0.46, { fill: 'steel', round: 0.08 });
  } else if (thing === 'die') {
    p.box(x, y + 0.42, 0.84, 0.84, { fill: 'shell', round: 0.12 });
    for (const [dx, dy] of [[-0.2, 0.2], [0, 0], [0.2, -0.2]]) p.disc(x + dx, y + 0.42 + dy, 0.08, { fill: 'ink', thick: 0 });
  } else p.disc(x, y + 0.48, 0.48, { fill: 'sky' });
}
/** Height under the bag: the table, or a thing on it. */
const over = (table: number, things: readonly (readonly [Thing, number])[]) => (x: number) => things.reduce((most, [thing, at]) => Math.max(most, table + (Math.abs(x - at) < THINGS[thing].half ? THINGS[thing].top(x - at) : -9)), table);

// The drag: a bag of grains cut in two halves that a push wants to slide apart.
const MU = 0.6, PUSH = 2; // N for every square centimetre

export default defineLesson({
  symbols: {
    s: { name: 'strength', color: 'goal', unit: 'N/cm²', digits: 1 },
    m: { name: 'grain friction', digits: 1 },
    p: { name: 'squeeze of the air', color: 'pressure', unit: 'N/cm²', digits: 1 },
  },
  steps: [
    {
      say: 'One robot hand works like a pack of coffee. New, it is {goal:hard} as a brick. Cut it open, air gets in, and the same coffee goes {danger:soft}.',
      alt: 'A small robot stands on a hard brick of coffee. Scissors snip the corner, air streams in, and the pack slumps under the robot.',
      seconds: 9, still: 7,
      draw(p, t) {
        const cut = 3, k = ease(t, cut + 0.2, cut + 1.6), floor = -3.6, w = mix(4.2, 5.7, k), h = mix(4, 2.75, k), top = floor + h;
        p.floor(floor);
        const side = (s: number, y: number): P => [s * (w / 2 + 0.5 * k * Math.sin(Math.PI * clamp(y))), floor + y * h];
        const outline: P[] = [];
        for (let i = 0; i <= 10; i++) outline.push(side(-1, i / 10));
        for (let i = 1; i < 10; i++) outline.push([mix(-w / 2, w / 2, i / 10), top - 0.55 * k * Math.sin((Math.PI * i) / 10)]);
        for (let i = 10; i >= 0; i--) outline.push(side(1, i / 10));
        p.shape(outline, { fill: '#b8623c', round: 0.12 });
        p.box(0, floor + h * 0.42, 2.7, h * 0.42, { fill: 'card', round: 0.15, thick: 0.03 });
        for (const x of [-0.7, 0, 0.7]) bean(p, x, floor + h * 0.42, 0.3, 0.6 + x);
        const y = top - 0.5 * k + 0.68;
        head(p, 0, y, 1.35, t < cut ? 'happy' : k < 0.9 ? 'dizzy' : 'worried', 0);
        // Scissors at the corner.
        const near = during(t, 1.6, 4, 0.8), open = t < cut ? 0.45 : 0.1;
        if (near > 0.01) p.fade(near, () => p.at(3.6 - 0.8 * near, top + 0.35, { turn: 0.5 }, () => {
          for (const s of [-1, 1]) { p.bar([1.2, 0], [1.2 - 1.6 * Math.cos(open), -s * 1.6 * Math.sin(open)], 0.16, { fill: 'steel' }); p.disc(1.75, s * 0.3, 0.24, { fill: 'danger' }); }
        }));
        if (t > cut) for (let i = 0; i < 6; i++) { const u = (t * 0.9 + i / 6) % 1; if (t - cut > u) air(p, 4.6 - 2.6 * u, top + 1.5 - 1.6 * u, 0.13, during(t, cut, 7.5) * (1 - u * 0.6)); }
        p.label(t < cut ? 'no air inside: hard' : 'air inside: soft', 0, -4, t < cut ? 'goal' : 'danger', 'down');
      },
    },
    {
      say: 'With air in between, the grains {danger:slip} past each other. Pump it out, and the air outside {pressure:presses} them together, so they lock.',
      alt: 'Two layers of coffee grains between two plates, with an orange push from the left. While air balls sit between the grains the upper layer slides. Once the air is pumped out and arrows press from outside, it stands still.',
      seconds: 10, still: 7.5,
      draw(p, t) {
        const gone = ease(t, 4, 5.6), size = 1, slide = 2.2 * Math.min(t, 4) / 4 + 0.35 * ease(t, 4, 5), loose = 1 - gone;
        p.mat();
        // The upper layers ride over the bumps of the lower ones.
        const ride = 0.16 * loose * Math.abs(Math.sin(Math.PI * slide)), lift = 0.22 * loose + ride;
        p.bleed(() => {
          p.box(0, -2.95, 14, 0.4, { fill: RUBBER, round: 0.1 });
          p.box(0, 2.1 + lift * 1.6, 14, 0.4, { fill: RUBBER, round: 0.1 });
          for (let i = -7; i <= 7; i++) {
            for (const [row, y] of [[0, -2.2], [1, -1.35]]) bean(p, i * size + (row % 2) * 0.5, y, 0.45, chance(i + 40 * row, 5) * TAU);
            for (const [row, y] of [[2, -0.5], [3, 0.35], [4, 1.2]]) bean(p, ((i * size + (row % 2) * 0.5 + slide + 21) % 15) - 7.5, y + lift * (1 + 0.15 * (row - 2)), 0.45, chance(i + 40 * row, 5) * TAU);
          }
          for (let i = 0; i < 16; i++) {
            const x = -5.6 + i * 0.75, y = [-1.8, -0.9, 0, 0.85][i % 4], wobble = 0.08 * Math.sin(t * 5 + i * 2);
            // Out through the hose in the middle.
            air(p, mix(x, 0, gone), mix(y, 4.6, ease(gone, 0.1 + 0.03 * i, 0.5 + 0.03 * i)) + wobble, 0.14, gone < 1 ? 1 : 0);
          }
        });
        p.arrow(-5.6, 0.4, 1.9, 0, 'force', { width: 0.42 });
        p.label('push', -4.7, 0.7, 'force', 'up');
        for (const x of [-3.2, -1.1, 1.1, 3.2]) {
          p.arrow(x, 4.2, 0, -1.7 * gone, 'pressure', { width: 0.4 });
          p.arrow(x, -4.9, 0, 1.6 * gone, 'pressure', { width: 0.4 });
        }
        p.label(gone < 0.5 ? 'they slip' : 'locked', 4.3, 0.4, gone < 0.5 ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'Now pump. The harder the {p:air outside squeezes}, the more push the grains can {s:take} before they slide apart.',
      alt: 'A bag of coffee grains with a plate that is pushed to the right. A yellow knob sets the pump. With little suction the upper half of the bag slides away. With more, a green arrow is longer than the orange push and the bag stands.',
      seconds: 4, still: 3.6,
      drag: { p: { label: 'Squeeze', min: 0, max: 8, value: 1, step: 0.5, at: ({ p }) => [-5 + p * 0.55, -4] } },
      numbers: ({ p }) => ({ m: MU, s: MU * p }),
      formula: 's = m * p',
      twice: 'Twice the {p:squeeze}: twice the {s:strength}. No squeeze: the bag flows like sand.',
      draw(p, t, { p: squeeze, s }) {
        const holds = s >= PUSH, gives = clamp((PUSH - s) / PUSH), shift = holds ? 0 : (0.5 + 1.5 * gives) * ease(t, 0.3, 2.4), y0 = -2, y1 = 2.5, half = 2, x0 = -0.8;
        p.mat();
        // Slanted by the push: the bottom stays, the top slides.
        const at = (x: number, y: number): P => [x0 + x + shift * ease(y, y0 + 0.8, y1), y];
        const skin: P[] = [];
        for (let i = 0; i <= 10; i++) skin.push(at(-half, mix(y0, y1, i / 10)));
        for (let i = 10; i >= 0; i--) skin.push(at(half, mix(y0, y1, i / 10)));
        p.shape(skin, { fill: RUBBER, round: 0.1 });
        for (let i = 0; i < 8; i++) for (let j = 0; j < 10; j++) bean(p, ...at(-1.75 + i * 0.48 + (j % 2) * 0.16, y0 + 0.28 + j * 0.44), 0.22, chance(i * 20 + j, 7) * TAU);
        p.box(x0, y0 - 0.25, 5.2, 0.4, { fill: 'graphite' });
        p.box(x0 + shift, y1 + 0.25, 4.6, 0.4, { fill: 'steel' });
        for (const y of [-1, 0.4, 1.8]) for (const side of [-1, 1]) if (squeeze > 0) { const [x] = at(side * half, y); p.arrow(x + side * (0.2 + squeeze * 0.17), y, -side * squeeze * 0.17, 0, 'pressure', { width: 0.3 }); }
        const u = 0.75;
        p.arrow(x0 - 2.4 + shift - PUSH * u, y1 + 0.25, PUSH * u, 0, 'force', { width: 0.34 });
        p.label('push 2', x0 - 2.6 + shift - PUSH * u / 2, y1 + 0.5, 'force', 'up');
        // The strength, on the same scale.
        if (s > 0) p.arrow(5.6, -3, -s * u, 0, 'goal', { width: 0.34 });
        p.label(`takes ${num(s, 1)}`, 4.2, -2.8, 'goal', 'up');
        p.label(holds ? 'locked' : 'flows', x0 + shift, y1 + 0.6, holds ? 'goal' : 'danger', 'up');
        p.line([[-5, -4], [-5 + 8 * 0.55, -4]], 'white', { width: 0.14 });
        p.text('pump', 0.7, -4, { size: 0.42 });
      },
    },
    {
      say: 'So the order matters. A bag that is {danger:hard first} only sits on top. A {goal:soft} one flows around the thing. Then you pump, and it grips.',
      alt: 'A hard bag comes down on a tap handle, stays round and lifts nothing. Then a soft bag sinks over the handle, the air is pumped out, and the hard bag lifts the handle.',
      seconds: 11, still: 9.4,
      draw(p, t) {
        const [i, s] = turnOf(t, 5.5, 2), table = -3.4, right = i === 1, down = ease(s, 0.3, 1.5), hard = right ? ease(s, 2.1, 2.8) : 1, up = ease(s, 3.1, 4.3), lift = right ? 1.7 * up : 0;
        const rest = right ? table + 0.12 : table + THINGS.tap.top(0) + 0.05, low = mix(table + 3, rest, down) + (right ? 1.7 : 1.4) * up, at = -0.4;
        p.floor(table);
        // Once it is hard, it keeps the shape that it had on the table.
        const soft = over(right ? table + lift : -9, right ? [['tap', at]] : []);
        bag(p, at, low, 4.6, 2.7, soft, hard, right && up > 0.5 ? 'happy' : !right && up > 0.3 ? 'worried' : 'calm');
        draw(p, 'tap', at, table + lift);
        if (right) grip(p, at, table + lift, hard);
        p.label(hard > 0.5 ? 'hard' : 'soft', 3.2, low + 1.4, hard > 0.5 ? 'pressure' : 'signal', 'right');
        if (right) tick(p, -4.6, 1.8, s - 4.1, 0.6);
        else cross(p, -4.6, 1.8, s - 3.8, 0.6);
      },
    },
    {
      say: 'One bag takes any small shape, even {goal:several at once}. A {danger:flat sheet} has no sides to grip. In the game, watch how many grains touch.',
      alt: 'The bag sinks over a bolt, a die and a marble together, hardens and lifts all three. Then it presses on a flat sheet, hardens, and goes up without it.',
      seconds: 10, still: 4.2,
      draw(p, t) {
        const [i, s] = turnOf(t, 5, 2), table = -3.4, sheet = i === 1, down = ease(s, 0.2, 1.3), hard = ease(s, 1.7, 2.3), up = ease(s, 2.6, 3.7), rest = table + (sheet ? 0.27 : 0.12), low = mix(table + 3, rest, down) + 1.7 * up, lift = sheet ? 0 : 1.7 * up;
        const set = [['bolt', -1.35], ['die', 0], ['marble', 1.3]] as const;
        p.floor(table);
        if (sheet) p.box(0, table + 0.12, 9.5, 0.22, { fill: 'sky', round: 0.04 });
        bag(p, 0, low, 5.4, 2.6, over(sheet ? -9 : table + lift, sheet ? [] : set), hard, up > 0.5 ? (sheet ? 'worried' : 'happy') : 'calm');
        if (!sheet) for (const [thing, x] of set) draw(p, thing, x, table + lift);
        p.label(sheet ? 'nothing to hold on to' : 'three in one grab', 0, table - 0.3, sheet ? 'danger' : 'goal', 'down');
        if (sheet) cross(p, 4.6, 1.8, s - 3.4, 0.6);
        else tick(p, 4.6, 1.8, s - 3.4, 0.6);
      },
    },
  ],
  live: {
    formula: 's = m * p',
    say: ({ s, n }) => (s < 0.6 ? (n > 0 ? `Soft: it flows, {force:${num(n)} touch${n === 1 ? 'es' : ''}}.` : 'Soft: it takes any shape.') : n > 0 ? `Locked with {force:${num(n)} grain${n === 1 ? '' : 's'}} on it.` : '{danger:Hard already}: it cannot take a shape.'),
    every: 0.25,
  },
  won: ({ first, second }) => `The soft bag flowed around everything first. Then the pump locked it, with {force:${num(first)} grains} on the tap handle and {force:${num(second)}} on the set of three. One bag, no finger.`,
});

/** The hard grains press from both sides: that is the grip. */
function grip(p: Pen, x: number, y: number, k: number): void {
  if (k > 0.3) for (const side of [-1, 1]) p.arrow(x + side * 2.05, y + 0.75, -side * 0.95 * k, 0, 'force', { width: 0.32 });
}
