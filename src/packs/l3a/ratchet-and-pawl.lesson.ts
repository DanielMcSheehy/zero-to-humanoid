import { DEG, TAU, clamp, cross, defineLesson, during, ease, gripper, head, num, rope, spring, tick, track } from '@lesson';
import type { P, Paint, Pen } from '@lesson';

// The wheel of the game, in metres: radius between the teeth, at their tips, and of the drum with the rope.
const LOW = 0.125, HIGH = 0.15, DRUM = 0.48 / TAU, TEETH = 12;
const PAWL = 0.11, NOSE = 0.008, SEAT = 3.6; // length and half the thickness of the pawl; degrees from its tip to the tooth it holds
const polar = (r: number, deg: number): [number, number] => [r * Math.cos(deg * DEG), r * Math.sin(deg * DEG)];

/** Radius of the wheel, `deg` degrees behind the steep side of a tooth: straight down from the tip to the foot of the next one. */
function radius(deg: number, teeth: number): number {
  const pitch = 360 / teeth, a = ((deg % pitch) + pitch) % pitch, [x, y] = polar(LOW, pitch);
  return (HIGH * y) / (y * Math.cos(a * DEG) + (HIGH - x) * Math.sin(a * DEG));
}

interface Look { teeth?: number; at?: number; lifted?: number; fill?: Paint }
/**
 * Wheel, drum and pawl. The load turns the wheel clockwise. At `turn` 0 a tooth leans on the pawl, which sits at the
 * angle `at`. One metre is `size` units. Returns the places of the pawl's tip and of its hinge.
 */
function ratchet(p: Pen, x: number, y: number, size: number, turn: number, { teeth = TEETH, at = 60, lifted = 0, fill = 'steel' }: Look = {}): { tip: P; hinge: P } {
  const pitch = 360 / teeth, first = at + SEAT + turn, saw: P[] = [];
  for (let i = 0; i < teeth; i++) saw.push(polar(LOW, first + i * pitch - 0.01), polar(HIGH, first + i * pitch));
  const [nx, ny] = polar(1, at), rest = LOW + NOSE, hx = (rest + NOSE) * nx + PAWL * ny, hy = (rest + NOSE) * ny - PAWL * nx;
  // The spring presses the pawl down until it lies on the wheel.
  let q = lifted, tx = 0, ty = 0;
  for (; q < 0.4; q += 0.004) {
    const dx = rest * nx - hx, dy = rest * ny - hy, c = Math.cos(-q), s = Math.sin(-q);
    tx = hx + dx * c - dy * s;
    ty = hy + dx * s + dy * c;
    if (Math.hypot(tx, ty) - NOSE >= radius(Math.atan2(ty, tx) / DEG - first, teeth) - 0.0005) break;
  }
  const tip: P = [x + tx * size, y + ty * size], hinge: P = [x + hx * size, y + hy * size];
  p.at(x, y, { scale: size }, () => {
    p.shape(saw, { fill, thick: 0.008 });
    p.disc(0, 0, DRUM, { fill: 'wood', thick: 0.004 });
    p.disc(...polar(0.095, first + 15), 0.01, { fill: 'white', thick: 0 });
    p.disc(0, 0, 0.018, { fill: 'graphite', thick: 0.003 });
  });
  p.bar(hinge, tip, 0.016 * size, { fill: 'brass' });
  p.disc(...hinge, 0.014 * size, { fill: 'graphite', thick: 0.04 });
  return { tip, hinge };
}

/** A robot in a basket on a rope. x, y is the floor of the basket. */
function basket(p: Pen, x: number, y: number, top: number, mood: 'happy' | 'calm' | 'worried' | 'dizzy', size = 1): void {
  rope(p, [[x, top], [x, y + 1.75 * size]], 0.09);
  p.line([[x - 0.8 * size, y + 0.4 * size], [x, y + 1.78 * size], [x + 0.8 * size, y + 0.4 * size]], 'graphite', { width: 0.07 });
  head(p, x, y + 0.72 * size, 0.95 * size, mood);
  p.box(x, y + 0.2 * size, 1.9 * size, 0.42 * size, { fill: 'wood', round: 0.06 });
}

const LOST = 25; // where the hand lets go at first: nearly one click

export default defineLesson({
  symbols: {
    s: { name: 'one click', color: 'signal', unit: 'cm', times: 100, digits: 1 },
    r: { name: 'drum radius', unit: 'cm', times: 100, digits: 1 },
    N: { name: 'teeth' },
    kept: { name: 'clicks kept', color: 'goal', sign: 'n' },
    a: { name: 'turn', color: 'signal', unit: '°' },
    c: { name: 'click', unit: '°' },
  },
  steps: [
    {
      say: 'When the {electric:power} fails, a hoist with a smooth wheel drops its robot. The other wheel has teeth, and a small bar catches them.',
      alt: 'Two robots are lifted in baskets. When the power fails, the one on the smooth wheel crashes to the floor. The one on the toothed wheel stays up.',
      seconds: 7.5,
      still: 4.8,
      draw(p, t) {
        const out = 3, size = 9.5, on = t < out, up = 3.05 * ease(t, -0.6, 3.4), top = 3.05 * ease(out, -0.6, 3.4), drum = DRUM * size;
        const down = Math.max(0, t - out), fallen = Math.max(0, top - 7 * down * down), click = 30 * DEG * drum;
        const held = on ? up : Math.max(Math.floor(top / click) * click, top - 2 * down * down), free = on ? up : fallen;
        p.floor(-4.3);
        p.bar([-5.6, 3], [5.6, 3], 0.3, { fill: 'graphite' });
        p.disc(-3.1, 3, HIGH * size, { fill: 'steel' });
        p.disc(-3.1, 3, drum, { fill: 'wood', thick: 0.04 });
        const [mx, my] = polar(0.095 * size, 100 + free / drum / DEG);
        p.disc(-3.1 + mx, 3 + my, 0.1, { fill: 'white', thick: 0 });
        p.disc(-3.1, 3, 0.17, { fill: 'graphite', thick: 0.03 });
        basket(p, -3.1 + drum, -4.3 + free, 3, on ? 'calm' : fallen > 0 ? 'worried' : 'dizzy', 1.15);
        ratchet(p, 2.6, 3, size, held / drum / DEG);
        basket(p, 2.6 + drum, -4.3 + held, 3, on ? 'calm' : 'happy', 1.15);
        p.disc(-0.25, 3.05, 0.4, { fill: on ? 'electric' : 'rubber' });
        p.label(on ? 'power on' : 'power off', -0.25, 3.5, on ? 'electric' : 'danger', 'up');
        cross(p, -0.95, -3.2, t - out - 0.9, 0.55);
        tick(p, 1.35, 0.6, t - out - 0.9, 0.55);
      },
    },
    {
      say: 'One way, the long slope of a tooth lifts the {signal:pawl}, and it clicks. The other way, a steep wall {force:pushes} it into its hinge, and it jams.',
      alt: 'A close look at three teeth. Turning left, the pawl climbs a slope and drops behind the tooth. Turning back, the steep side of the tooth jams against it.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        const push = during(t, 5.8, 8.8, 0.4), turn = track(t, [[0.2, 0], [2.4, 30.6], [4.8, 66], [5.8, 60]]) + 0.12 * push * Math.sin(t * 45), x = -2.1, y = -7.6, size = 50;
        p.mat();
        spring(p, [2.4, 3.3], [2.4, -0.3], { turns: 6, width: 0.6 });
        p.box(2.4, 3.5, 2, 0.4, { fill: 'graphite' });
        let at: { tip: P; hinge: P } | undefined;
        p.bleed(() => { at = ratchet(p, x, y, size, turn, { at: 90 }); });
        const { tip, hinge } = at!, clicked = Math.max(during(t, 2.35, 3, 0.1), during(t, 4.4, 5, 0.1));
        if (t < 2) p.label('pawl', 1, -0.6, 'signal', 'up');
        if (t < 5) {
          p.twist(x, y, 5.6, 84 * DEG, 18 * DEG, 'velocity', { width: 0.34 });
          if (clicked > 0.05) p.label('click!', tip[0], tip[1] + 1.1, 'goal', 'up');
        }
        if (push > 0.05) {
          p.twist(x, y, 5.6, 97 * DEG, -16 * DEG, 'force', { width: 0.34, alpha: push });
          p.arrow(tip[0] + 0.5, tip[1] + 1, 2.6 * push, 0.18, 'force', { width: 0.36 });
          p.label('locked', hinge[0], hinge[1] - 0.6, 'goal', 'down');
        }
      },
    },
    {
      say: 'Turn the wheel, then let go. It falls back to the last {goal:click}. Anything less than a whole click is lost.',
      alt: 'A yellow knob turns the wheel and lifts a basket next to a ruler of clicks. Let go, and the basket sinks to the click below.',
      seconds: 5,
      still: 3,
      drag: { a: { label: 'You turn it by', min: 0, max: 120, value: LOST, step: 1, at: ({ a }) => { const [x, y] = polar(3.35, 125 + a); return [-1.9 + x, 0.35 + y]; } } },
      formula: 'kept = floor(a / c)',
      numbers: ({ a }, t) => {
        const clicks = Math.floor(a / 30 + 1e-6), back = ease(t, 1.3, 1.8) - ease(t, 4.4, 4.9);
        return { clicks, kept: clicks, c: 30, now: a - (a - 30 * clicks) * back };
      },
      draw(p, t, { a, clicks, now }) {
        const x = -1.9, y = 0.35, size = 18, drum = DRUM * size, floor = -4.2, click = 30 * DEG * drum, bx = 4.1, up = now * DEG * drum, free = t > 1.2 && t < 4.5;
        p.floor(floor);
        p.bar([x, y], [x, floor + 0.2], 0.5, { fill: 'graphite' });
        rope(p, [[x + 0.2, y + drum], [bx - 0.42, 4.05]], 0.09);
        p.bar([bx + 1.45, 4], [bx + 1.45, floor + 0.2], 0.24, { fill: 'graphite' });
        p.bar([bx, 4], [bx + 1.45, 4], 0.24, { fill: 'graphite' });
        for (let i = 0; i <= 4; i++) {
          p.line([[bx - 1.6, floor + 0.06 + i * click], [bx + 1.3, floor + 0.06 + i * click]], i === clicks ? 'goal' : 'white', { width: i === clicks ? 0.13 : 0.06 });
          p.text(String(i), bx - 1.85, floor + 0.1 + i * click, { size: 0.42 });
        }
        basket(p, bx, floor + 0.06 + up, 4, free ? (clicks ? 'happy' : 'dizzy') : 'calm', 1.05);
        p.disc(bx, 4, 0.42, { fill: 'steel' });
        ratchet(p, x, y, size, now);
        const [hx, hy] = polar(3.35, 125 + a), [zx, zy] = polar(3.35, 125);
        p.arc(x, y, 3.35, 125 * DEG, (125 + a) * DEG, 'signal', { width: 0.08, dash: true });
        p.line([[x, y], [x + zx, y + zy]], 'white', { width: 0.06, dash: true });
        p.bar([x, y], [x + hx, y + hy], 0.2, { fill: 'graphite' });
        p.label(free ? (clicks ? `${clicks} ${clicks > 1 ? 'clicks stay' : 'click stays'}` : 'nothing stays') : `turned ${num(a)}°`, x + 1.2, 3.6, free ? (clicks ? 'goal' : 'danger') : 'signal', 'up');
      },
    },
    {
      say: 'One turn of the drum winds up 2π times its {r:radius} of rope. The {N:teeth} divide that rope into equal {s:clicks}.',
      alt: 'A wheel turns once and lays out one drum length of rope as a strip. Six teeth cut it into six long pieces, twelve teeth into twelve short ones.',
      seconds: 10,
      still: 9,
      formula: 's = 2 pi * r / N',
      twice: 'Twice the {N:teeth}: each {s:click} is half as long, so less can slip back.',
      numbers: (_, t) => {
        const N = t < 5 ? 6 : 12;
        return { N, r: DRUM, s: (TAU * DRUM) / N };
      },
      draw(p, t, { N, s }) {
        const k = clamp(((t % 5) - 0.4) / 3.6), done = Math.floor(k * N + 1e-6), wide = 11.2 / (100 * TAU * DRUM), piece = 100 * s * wide, x0 = -5.6, y = -3, size = 18.5;
        p.mat();
        ratchet(p, 0, 1.5, size, k * 360, { teeth: N, at: 60 });
        p.line([[0, 1.5], [-DRUM * size, 1.5]], 'white', { width: 0.1 });
        p.label(`${num(100 * DRUM, 1)} cm`, -0.7, 1.45, 'signal', 'down');
        p.label(`${N} teeth`, -3, 3.7, 'signal', 'left');
        p.box(0, y, 11.4, 1.15, { fill: 'white', round: 0.12 });
        for (let i = 0; i < N; i++) {
          const w = (clamp(k * N - i) * piece) - 0.08;
          if (w > 0.02) p.box(x0 + i * piece + 0.04 + w / 2, y, w, 0.8, { fill: i < done ? 'signal' : 'stone', round: 0.08, thick: 0.04 });
        }
        if (done > 0) {
          p.measure([x0, y - 0.95], [x0 + piece, y - 0.95], '');
          p.label(`one click ${num(100 * s, 1)} cm`, x0 + piece, y - 0.95, 'signal', 'right');
        }
        p.label('one turn of rope 48 cm', 2.4, y + 0.65, 'signal', 'up');
      },
    },
    {
      say: 'Cable ties, winches and some robot brakes lock like this. When you play, look at the teeth: where can the wheel stop?',
      alt: 'A cable tie, cut open. Pulled through its head, the toothed strap tightens around a bundle of wires. Pulled back, a small pawl holds it.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        // The strap has a tooth every 0.8 units. Pulled to the right, its slopes lift the pawl.
        const step = 0.8, pull = track(t, [[0.4, 0], [1.2, 1], [1.5, 1], [2.3, 2], [2.6, 2], [3.4, 3], [3.7, 3], [4.5, 4]]) * step, back = during(t, 5.2, 7.6, 0.3);
        const y = -2.7, x = 2.3, R = 3 - pull / TAU, cx = -2.7, cy = y + R, tail = 4.4 + 0.02 * back * Math.sin(t * 45);
        p.mat();
        for (let i = 0; i < 7; i++) {
          const a = (i * TAU) / 6, far = i < 6 ? R * 0.64 : 0;
          p.disc(cx + far * Math.cos(a), cy + far * Math.sin(a), 0.72, { fill: (['sky', 'rose', 'mint'] as const)[i % 3] });
        }
        p.arc(cx, cy, R, 15 * DEG, 270 * DEG, 'graphite', { width: 0.34 });
        p.line([[cx + R * Math.cos(15 * DEG), cy + R * Math.sin(15 * DEG)], [x - 0.9, y + 1.5]], 'graphite', { width: 0.34 });
        p.line([[cx, y], [tail, y]], 'graphite', { width: 0.34 });
        const from = -1.92, teeth: P[] = [[from, y]];
        for (let i = 0; i < 9; i++) {
          const a = from + i * step + (pull % step);
          if (a + step > tail) break;
          teeth.push([a, y + 0.16], [a, y + 0.6], [a + step, y + 0.16]);
        }
        teeth.push([teeth[teeth.length - 1][0], y]);
        p.shape(teeth, { fill: 'graphite', thick: 0 });
        p.box(x, y - 0.75, 2.6, 0.7, { fill: 'shell' });
        p.box(x, y + 2, 2.6, 0.7, { fill: 'shell' });
        p.box(x - 1.15, y + 1.35, 0.4, 1.3, { fill: 'shell' });
        // The pawl leans on the slope that passes below it.
        const under = (((x + 0.45 - from - pull) % step) + step) % step, tipY = y + 0.3 + 0.44 * (1 - under / step);
        p.bar([x - 0.75, y + 1.35], [x + 0.4, tipY], 0.26, { fill: 'brass' });
        p.disc(x - 0.75, y + 1.35, 0.2, { fill: 'graphite', thick: 0.03 });
        gripper(p, tail + 0.9, y, Math.PI, 1, 0.8);
        if (t > 0.4 && t < 4.6) p.arrow(3.9, y + 1.2, 1.7, 0, 'velocity', { width: 0.3 });
        if (back > 0.05) {
          p.arrow(5.6, y + 1.2, -1.7 * back, 0, 'force', { width: 0.3 });
          p.label('locked', x, y + 2.4, 'goal', 'up');
        }
      },
    },
  ],
  live: { formula: 's = 2 pi * r / N', say: () => 'Look at the teeth, and at the pawl.' },
  won: ({ s, top, off, hangs }) => {
    const clicks = Math.round(hangs / (100 * s));
    return off ? `The motor let go at ${top} cm. The pawl did not touch the teeth, so nothing held the wheel. You saw that, and waited at the floor.`
      : `The motor let go at ${top} cm. With {s:clicks} of ${num(100 * s)} cm, the pawl caught the basket at ${hangs} cm: ${clicks} whole ${clicks === 1 ? 'click' : 'clicks'}, as you said.`;
  },
});
