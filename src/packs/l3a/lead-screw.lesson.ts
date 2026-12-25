import { TAU, axes, clamp, cross, defineLesson, during, ease, face, head, mix, motor, rover, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

/** A right-hand screw from the side, from x0 to x1. Turned by `turns`, its ridges travel to the right, one lead for each turn. */
function screw(p: Pen, x0: number, x1: number, y: number, r: number, lead: number, turns: number): void {
  p.box((x0 + x1) / 2, y, x1 - x0, 1.7 * r, { fill: 'steel', round: 0.05 });
  for (let k = Math.floor((x0 - turns * lead) / lead); k <= Math.ceil((x1 - turns * lead) / lead); k++) {
    const ridge: P[] = [];
    for (let i = -8; i <= 8; i++) {
      const x = (k + turns - i / 32) * lead;
      if (x > x0 + 0.05 && x < x1 - 0.05) ridge.push([x, y + r * Math.sin((i / 16) * Math.PI)]);
    }
    p.line(ridge, '#7c869b', { width: 0.36 * r });
  }
}

/** A crank at the end of the screw, seen from the side: its handle goes up and down. */
function crank(p: Pen, x: number, y: number, r: number, turns: number): void {
  const up = r * Math.sin(TAU * turns);
  p.bar([x, y], [x, y + up], 0.26, { fill: 'graphite' });
  p.bar([x, y + up], [x - 0.5, y + up], 0.3, { fill: 'brass' });
}

const LEAD = 32, COARSE = 12, FINE = 1; // mm: one turn in step 3, one click of a long and of a short lead in step 4

export default defineLesson({
  symbols: {
    x: { name: 'travel', color: 'signal', unit: 'mm', times: 1000 },
    L: { name: 'lead', unit: 'mm', times: 1000 },
    n: { name: 'turns', digits: 2 },
  },
  steps: [
    {
      say: 'A 3D printer must raise its nozzle by a hair, and a screw can do that. Keep the nut from spinning, and each turn makes it {velocity:travel} a little.',
      alt: 'Two screws turn. The nut on the upper one spins with it and stays in place. The nut on the lower one sits on a rail and slides along with a robot on top.',
      seconds: 8,
      still: 5,
      draw(p, t) {
        const n = 3.6 * (ease(t, 0.3, 5.6) - ease(t, 6.6, 8)), lead = 1.6, free = -1.2, held = -3 + lead * n;
        p.mat();
        screw(p, -4.4, 5.6, 2.7, 0.62, lead, n);
        crank(p, -4.5, 2.7, 1.1, n);
        // The loose nut turns with the screw: its six edges run over its face.
        p.box(free, 2.7, 1.5, 2.1, { fill: 'brass' });
        for (let i = 0; i < 6; i++) {
          const a = TAU * (n + i / 6);
          if (Math.cos(a) > 0) p.line([[free - 0.68, 2.7 + 0.98 * Math.sin(a)], [free + 0.68, 2.7 + 0.98 * Math.sin(a)]], '#8a6d38', { width: 0.09 });
        }
        p.label('loose: spins along', free, 1.5, 'danger', 'down');
        p.bar([-4.3, -3.5], [5.6, -3.5], 0.34, { fill: 'graphite' });
        screw(p, -4.4, 5.6, -2, 0.62, lead, n);
        crank(p, -4.5, -2, 1.1, n);
        p.box(held, -2.85, 0.8, 1.7, { fill: 'brass' });
        p.box(held, -2, 1.5, 1.7, { fill: 'brass' });
        p.box(held, -3.5, 1.1, 0.75, { fill: 'brass' });
        head(p, held, -0.55, 1.1, n > 0.1 ? 'happy' : 'calm', 0.6);
        p.label('held: travels', 3.4, -4, 'goal', 'down');
      },
    },
    {
      say: 'Unwind the thread, and you see a ramp. Go up once around the rod, and you are one {L:lead} higher.',
      alt: 'The thread of an upright rod unrolls like a paper ramp. A small rover drives up the ramp and ends exactly one ridge higher on the rod.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        const r = 1.05, around = TAU * r, lead = 2.4, k = ease(t, 0.5, 2.8), go = ease(t, 3.4, 7.6), x = -3.75, edge = x + r, foot = -2.6, tilt = Math.atan2(lead, around);
        p.mat();
        // The thread leaves the rod at its right edge, at the height of a ridge.
        p.at(x, 0, { turn: Math.PI / 2 }, () => screw(p, -4.4, 4.4, 0, r, lead, (foot + lead / 4) / lead));
        if (k > 0.01) p.shape([[edge, foot], [edge + around * k, foot], [edge + around * k, foot + lead * k]], { fill: 'sky' });
        p.line([[edge, foot], [edge + around * k, foot + lead * k]], 'signal', { width: 0.14 });
        const cx = edge + around * mix(0.1, 0.9, go), cy = foot + (cx - edge) * Math.tan(tilt);
        if (k > 0.95) {
          p.at(cx, cy + 0.06, { turn: tilt }, () => rover(p, 0, 0, { size: 1.5, mood: 'happy', wheels: -14 * go }));
          p.measure([edge, foot - 0.35], [edge + around, foot - 0.35], 'once around the rod', 'signal', { side: 'down' });
          p.measure([edge + around + 0.35, foot], [edge + around + 0.35, foot + lead], '');
          p.label('one lead', edge + around + 0.3, foot + lead / 2, 'signal', 'right');
          p.line([[x - r, foot], [edge, foot]], 'white', { width: 0.08, dash: true });
          p.line([[x - r, foot + lead], [edge + around, foot + lead]], 'white', { width: 0.08, dash: true });
        }
        const at = foot + (cy - foot) * ease(t, 3, 3.4);
        p.disc(edge, at, 0.2, { fill: 'goal' });
        if (go > 0.02 && go < 0.98) p.line([[edge, at], [cx, at]], 'goal', { width: 0.07, dash: true });
      },
    },
    {
      say: 'Turn it. The {x:travel} of the nut is exact, and always the same for one turn.',
      alt: 'A graph with a yellow knob on a straight line: turns to the right, travel up. Above it a nut with a pin slides along a screw towards a hole.',
      seconds: 4,
      still: 3,
      drag: { n: { label: 'Turns', min: 0, max: 4, value: 0.5, step: 0.125, digits: 2, at: ({ n }) => [-4.85 + 2.537 * n, -4.05 + 0.623 * n] } },
      numbers: ({ n }) => ({ L: LEAD / 1000, x: (LEAD / 1000) * n }),
      formula: 'x = L * n',
      twice: 'Twice the {L:lead}: twice as far for each turn. But the motor must twist about twice as hard.',
      draw(p, t, { n, x }) {
        const scale = 0.075, x0 = -4.6, nut = x0 + 1000 * x * scale, hole = x0 + 80 * scale, near = Math.abs(1000 * x - 80) < 3, down = near ? 0.75 * ease(t, 0.2, 0.7) : 0;
        p.mat();
        const graph = axes(p, { x: 0, y: -2.75, w: 11.4, h: 4.1, from: [0, 0], to: [4.02, 135], names: ['turns', 'travel mm'], marksX: [1, 2, 3], marksY: [0, 32, 64, 96, 128] });
        p.line([graph.at(0, 1000 * x), graph.at(n, 1000 * x), graph.at(n, 0)], 'signal', { width: 0.06, dash: true });
        graph.curve((a) => LEAD * a, 'signal');
        for (const [a, b] of [[x0 - 1.1, hole - 0.24], [hole + 0.24, 5.7]] as const) p.box((a + b) / 2, 0.05, b - a, 0.8, { fill: 'wood', round: 0.05 });
        p.box(hole, 0.28, 0.48, 0.34, { fill: 'goal', thick: 0, round: 0.02 });
        p.bar([nut, 2.2], [nut, 0.85 - down], 0.24, { fill: 'steel' });
        screw(p, -5.8, 5.8, 2.4, 0.45, LEAD * scale, n - 0.3);
        p.box(nut, 2.4, 1.1, 1.25, { fill: 'brass' });
        head(p, nut, 3.45, 0.85, near ? 'happy' : 'calm', near ? 0 : 0.6);
        p.label(near ? 'in!' : 'hole at 80 mm', hole + 0.4, 1.1, 'goal', 'right');
      },
    },
    {
      say: 'Many motors turn in clicks. With a long {L:lead}, one click jumps right over the hole. With a short one the pin stops in it, but it crawls.',
      alt: 'Two motors click a pin towards a hole. The coarse thread jumps 12 millimetres at a time and misses. The fine one moves 1 at a time, takes much longer and gets in.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        p.mat();
        const scale = 0.12, x0 = -3.9, hole = x0 + 42 * scale;
        for (const [y, size, last, every] of [[2, COARSE, 4, 0.55], [-2.7, FINE, 42, 0.12]] as const) {
          const coarse = size === COARSE, start = 0.4;
          let clicks = Math.min(last, Math.max(0, Math.floor((t - start) / every + 1)));
          if (coarse && t > 4.1) clicks = t > 6.1 ? 4 : 3;
          const jump = coarse ? track(t, [[4.1, 0], [4.2, 1]]) : 1, came = start + (clicks - 1) * every, soft = coarse && t > 4.1 ? 1 : ease(t, came, came + 0.08);
          const at = clicks === 0 ? 0 : clicks - 1 + soft, mm = size * (coarse && t > 4.1 && t < 6.1 ? mix(4, 3, jump) : at), nut = x0 + mm * scale, lead = size * 8;
          const hit = coarse ? 0.38 * (during(t, 2.7, 3.7, 0.15) + during(t, 4.6, 5.6, 0.15) + during(t, 6.6, 8.6, 0.15)) : 0.95 * ease(t, 5.8, 6.1);
          for (const [a, b] of [[x0 - 0.6, hole - 0.5], [hole + 0.5, 5.7]] as const) p.box((a + b) / 2, y - 1.35, b - a, 1, { fill: 'wood', round: 0.05 });
          p.box(hole, y - 1.08, 1, 0.44, { fill: 'goal', thick: 0, round: 0.02 });
          p.bar([nut, y + 0.6], [nut, y - 0.35 - hit], 0.44, { fill: 'steel' });
          screw(p, -4.6, 5.8, y + 1, 0.45, lead * scale, at / 8);
          motor(p, -5.1, y + 1, 0.6, (at / 8) * TAU);
          p.box(nut, y + 1, 1.1, 1.25, { fill: 'brass' });
          for (let i = 0; i <= Math.floor(66 / size); i++) p.line([[x0 + i * size * scale, y - 2.05], [x0 + i * size * scale, y - 1.93]], 'signal', { width: coarse ? 0.07 : 0.03 });
          p.label(`one click ${size} mm`, 3.6, y + 1.9, 'signal', 'up');
          if (coarse) cross(p, hole + 1.6, y - 0.3, clamp(t - 2.9), 0.45);
          else tick(p, hole + 1.6, y - 0.3, t - 6.1, 0.45);
        }
      },
    },
    {
      say: 'A 3D printer climbs on lead screws, one thin layer after the other. In the game, feel what one turn does with each thread.',
      alt: 'A 3D printer with two upright screws. Its nozzle runs left and right and builds a small robot head layer by layer, a little higher each time.',
      seconds: 10,
      still: 9.2,
      draw(p, t) {
        const layers = 13, thick = 0.34, k = Math.min(layers - 0.001, (t / 9.3) * layers), layer = Math.floor(k), part = k - layer, base = -3.55;
        const wide = (i: number) => (i < 1 ? 1.4 : i < 9 ? 2.5 : i < 10 ? 2.2 : 0.35), high = layer + ease(part, 0.85, 1), beam = base + 1.35 + high * thick;
        const sweep = mix(-1, 1, layer % 2 ? 1 - ease(part, 0, 0.85) : ease(part, 0, 0.85)) * wide(layer);
        p.mat();
        p.box(0, base - 0.45, 11.2, 0.7, { fill: 'graphite' });
        for (let i = 0; i <= layer; i++) {
          const w = wide(i), from = i < layer ? -w : layer % 2 ? sweep : -w, to = i < layer ? w : layer % 2 ? w : sweep;
          if (to - from > 0.05) p.box((from + to) / 2, base + (i + 0.5) * thick, to - from, thick - 0.03, { fill: i > 2 && i < 8 ? 'sky' : 'mint', round: 0.12, thick: 0.03 });
        }
        p.fade(ease(t, 8.4, 8.9), () => face(p, 0, base + 5.5 * thick, 3));
        for (const side of [-1, 1]) {
          p.at(side * 4.5, 0, { turn: Math.PI / 2 }, () => screw(p, base, 4.5, 0, 0.36, 1.1, (high * thick) / 1.1));
          p.box(side * 4.5, base - 0.1, 1.3, 1, { fill: 'iron' });
          p.box(side * 4.5, beam, 1.2, 0.9, { fill: 'brass' });
        }
        p.bar([-4, beam], [4, beam], 0.3, { fill: 'steel' });
        p.shape([[sweep - 0.4, beam - 0.3], [sweep + 0.4, beam - 0.3], [sweep + 0.1, beam - 0.98], [sweep - 0.1, beam - 0.98]], { fill: 'brass' });
        p.box(sweep, beam, 1.1, 0.8, { fill: 'graphite' });
        p.arrow(5.55, beam - 0.7, 0, 1.4, 'velocity', { width: 0.22 });
      },
    },
  ],
  live: { formula: 'x = L * n', say: ({ coarse }) => (coarse ? 'Coarse: far with every turn, in big jumps.' : 'Fine: slow, and exact to a millimetre.') },
  won: () => 'With a {L:lead} of 96 mm you were close after a few turns, but each click jumped 12 mm. With 8 mm it jumped only 1 mm, so the pin could stop over the hole.',
});
