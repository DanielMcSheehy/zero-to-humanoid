import { DEG, TAU, axes, clamp, defineLesson, ease, head, mix, num, spring, track } from '@lesson';
import type { P, Pen } from '@lesson';

const ROUND = 11, ROLLER = 2; // radius of the round part of the cam and of the roller in cm, as in the game
type Bumps = readonly [top: number, right: number, bottom: number, left: number];
const DANCE: Bumps = [0, 8, 2, 5]; // cm that each side sticks out

/** Distance in cm from the axle to the edge, at an angle in degrees. The same cut as in the game. */
function edge(deg: number, bumps: Bumps): number {
  const quarter = (((90 - deg) % 360) + 360) % 360 / 90, i = Math.floor(quarter), k = clamp((quarter - i - 0.26) / 0.48);
  return ROUND + mix(bumps[i], bumps[(i + 1) % 4], k * k * (3 - 2 * k));
}
/** How far the roller rides above the round part, for a cam turned by `turn` degrees. */
function lift(bumps: Bumps, turn: number): number {
  let top = 0;
  for (let a = 78; a <= 102; a++) {
    const r = edge(a - turn, bumps), x = r * Math.cos(a * DEG);
    if (Math.abs(x) < ROLLER) top = Math.max(top, r * Math.sin(a * DEG) + Math.sqrt(ROLLER * ROLLER - x * x));
  }
  return Math.max(0, top - ROUND - ROLLER);
}

interface Place { x: number; y: number; scale: number; bumps: Bumps; turn: number; rod?: number; floor?: number }
/** A cam that turns counter-clockwise, with a robot riding on it. Returns the lift in cm and the place of the robot. */
function machine(p: Pen, { x, y, scale, bumps, turn, rod = 1.3, floor }: Place): { h: number; robot: P; foot: number } {
  const h = lift(bumps, turn), foot = y + (ROUND + h) * scale, roller = foot + ROLLER * scale, robot: P = [x, roller + rod];
  if (floor !== undefined) p.bar([x, y], [x, floor + 0.2], 0.5, { fill: 'graphite' });
  p.at(x, y, { turn: turn * DEG, scale }, () => {
    p.shape(Array.from({ length: 120 }, (_, i): P => {
      const r = edge(3 * i, bumps);
      return [r * Math.cos(3 * i * DEG), r * Math.sin(3 * i * DEG)];
    }), { fill: 'brass', thick: 0.9 });
  });
  p.disc(x, y, 0.24, { fill: 'graphite', thick: 0.04 });
  p.bar([x, roller], robot, 0.18, { fill: 'steel' });
  p.disc(x, roller, ROLLER * scale, { fill: 'graphite', thick: 0.04 });
  return { h, robot, foot };
}

/** A valve of an engine under its own small cam. `open` goes from 0 to 1. */
function valve(p: Pen, x: number, turn: number, name: string): number {
  const axle = 3.05, r = 0.72, nose = 0.75, open = Math.max(0, Math.cos(clamp(turn * 1.5, -Math.PI / 2, Math.PI / 2))) ** 2, y = axle - r - nose * open;
  const points: P[] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU - Math.PI, bump = Math.max(0, Math.cos(clamp(a * 1.5, -Math.PI / 2, Math.PI / 2))) ** 2, far = r + nose * bump;
    points.push([far * Math.sin(a), -far * Math.cos(a)]);
  }
  p.line([[x, y], [x, y - 2.8]], '#7c869b', { width: 0.16 });
  spring(p, [x, y - 0.1], [x, 0.75], { turns: 5, width: 0.62 });
  p.shape([[x - 0.95, y - 3.05], [x + 0.95, y - 3.05], [x + 0.2, y - 2.7], [x - 0.2, y - 2.7]], { fill: 'steel' });
  p.box(x, y - 0.06, 0.9, 0.16, { fill: 'graphite' });
  p.at(x, axle, { turn }, () => p.shape(points, { fill: 'brass' }));
  p.disc(x, axle, 0.2, { fill: 'graphite', thick: 0.03 });
  p.label(name, x, axle + 1.2, 'signal', 'up');
  return open;
}

export default defineLesson({
  symbols: {
    h: { name: 'lift', color: 'signal', unit: 'cm', times: 100 },
    r: { name: 'edge', unit: 'cm', times: 100 },
    r_0: { name: 'round part', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'One motor, always at the same {velocity:speed}. Yet this robot dances. The dance is cut into the wheel: a {signal:cam}.',
      alt: 'A bumpy wheel turns evenly. A small robot on a rod rides up and down on its edge and draws a wavy line on a strip of paper.',
      seconds: 9,
      still: 4,
      draw(p, t) {
        const turn = t * 40, x = -3, scale = 0.145;
        p.floor(-4.5);
        p.box(1.9, 2.5, 7.4, 3, { fill: 'white', round: 0.2 });
        const { robot } = machine(p, { x, y: -1.35, scale, bumps: DANCE, turn, floor: -4.5, rod: 1.5 });
        const pen: P = [-1.7, robot[1] - 0.35], line: P[] = [];
        for (let i = 0; i <= 90; i++) line.push([pen[0] + 0.08 * i, pen[1] + (lift(DANCE, turn - 1.7 * i) - lift(DANCE, turn)) * scale]);
        p.line(line, 'signal', { width: 0.1 });
        p.bar([x, pen[1]], pen, 0.14, { fill: 'graphite' });
        p.disc(...pen, 0.16, { fill: 'signal', thick: 0.03 });
        head(p, ...robot, 1.35, 'happy', 0.4);
        p.twist(x, -1.35, 0.85, 200 * DEG, 130 * DEG, 'velocity', { width: 0.2 });
      },
    },
    {
      say: 'Only the {r:edge} under the roller counts. The {r_0:round part} lifts nothing. What sticks out is the {h:lift}.',
      alt: 'The cam turns slowly. A white line runs from the axle to the edge under the roller. A dark arrow shows how far it reaches past the round part.',
      seconds: 9,
      still: 2.4,
      draw(p, t) {
        const turn = track(t, [[0, 0], [1.8, 90], [3.2, 90], [4.4, 180], [5.2, 180], [6.4, 270], [7.6, 270], [9, 360]]), x = -1.4, y = -1.55, scale = 0.158;
        p.mat();
        const { h, robot, foot } = machine(p, { x, y, scale, bumps: DANCE, turn }), rest = y + ROUND * scale;
        p.disc(x, y, ROUND * scale, { fill: 'stone', thick: 0 });
        p.line([[x, y], [x, foot]], 'white', { width: 0.18 });
        p.disc(x, y, 0.24, { fill: 'graphite', thick: 0 });
        head(p, ...robot, 1.25, h > 4 ? 'happy' : 'calm');
        p.line([[x + 0.2, rest], [3.6, rest]], 'white', { width: 0.07, dash: true });
        p.line([[x + 0.2, foot], [3.6, foot]], 'signal', { width: 0.07, dash: true });
        p.arrow(3.2, rest, 0, h * scale, 'signal', { width: 0.26 });
        p.label(h < 0.2 ? 'no lift' : `lift ${num(h)} cm`, 3.5, rest + (h * scale) / 2, 'signal', 'right');
        p.label(`edge ${num(ROUND + h)} cm`, x, y + 0.7, 'signal', 'left');
      },
    },
    {
      say: 'Peel the {r:edge} off and lay it flat. It is a graph! The cam is that graph, wound around an axle.',
      alt: 'The edge of the cam unrolls into a flat strip with hills. Then the cam turns, and a dot runs along the hills in step with the roller.',
      seconds: 11,
      still: 8,
      draw(p, t) {
        const k = ease(t, 0.6, 3.6), turn = 360 * clamp((t - 4.4) / 6.2), scale = 0.155, base = -3.7;
        p.mat();
        const { h, robot } = machine(p, { x: 0, y: 1.2, scale: 0.105, bumps: DANCE, turn, rod: 0.95 });
        head(p, ...robot, 0.9, 'happy');
        // The round part opens like a ring that is cut at the bottom: less and less bent, always as long.
        const half = Math.PI * ROUND, bend = (1 - k) / ROUND, size = mix(0.105, scale, k), y = mix(1.2 + ROUND * 0.105, base, k), top: P[] = [], foot: P[] = [];
        for (let i = 0; i <= 120; i++) {
          const s = mix(-half, half, i / 120), a = s * bend, out = edge(90 - s / ROUND / DEG, DANCE) - ROUND;
          const bx = bend < 1e-4 ? s : Math.sin(a) / bend, by = bend < 1e-4 ? 0 : (Math.cos(a) - 1) / bend;
          foot.push([bx * size, y + by * size]);
          top.push([(bx + out * Math.sin(a)) * size, y + (by + out * Math.cos(a)) * size]);
        }
        p.fade(ease(t, 0.3, 0.7), () => {
          p.area([...top, ...foot.slice().reverse()], 'signal', 0.35);
          p.line(foot, 'white', { width: 0.09 });
          p.line(top, 'signal', { width: 0.13 });
        });
        if (t > 4.2) {
          // Turned by half, the bottom of the cam is on top, and that is where the strip was cut.
          const s = turn <= 180 ? turn : turn - 360, dot = s * DEG * ROUND * scale;
          p.line([[dot, base], [dot, base + h * scale + 0.9]], 'signal', { width: 0.07, dash: true });
          p.disc(dot, base + h * scale, 0.22, { fill: 'graphite' });
          p.label('now on top', dot, base + h * scale + 0.8, 'signal', 'up');
        }
      },
    },
    {
      say: 'Draw one hill of the {h:lift}, and the wheel gets its bump. Watch the robot: it follows your graph, turn after turn.',
      alt: 'A graph with one hill and a yellow knob on its top. The cam above grows a bump as high as the hill, and lifts the robot once in each turn.',
      seconds: 5,
      still: 1.25,
      drag: { r: { label: 'Edge at the bump', min: 0.11, max: 0.2, value: 0.11, step: 0.01, at: ({ r }) => [-2.7 + 0.47, -3.45 + (100 * r - ROUND) * 0.2] } },
      numbers: ({ r }) => ({ r_0: ROUND / 100, h: r - ROUND / 100 }),
      formula: 'h = r - r_0',
      twice: 'Twice the {h:lift} needs twice the bump. A bigger {r_0:round part} alone lifts nothing.',
      draw(p, t, { r }) {
        const bumps: Bumps = [0, 100 * r - ROUND, 0, 0], turn = t * 72, scale = 0.1;
        p.mat();
        const graph = axes(p, { x: 0, y: -2.9, w: 11.2, h: 3.4, from: [0, 0], to: [360, 11], names: ['cam turns °', 'lift cm'], marksX: [0, 90, 180], marksY: [0, 9] });
        const { h, robot } = machine(p, { x: 0, y: 1.1, scale, bumps, turn, rod: 0.65 });
        p.disc(0, 1.1, ROUND * scale, { fill: 'stone', thick: 0 });
        p.disc(0, 1.1, 0.2, { fill: 'graphite', thick: 0 });
        head(p, ...robot, 0.8, h > 1 ? 'happy' : 'calm');
        p.area([...Array.from({ length: 61 }, (_, i): P => graph.at(6 * i, lift(bumps, 6 * i))), graph.at(360, 0), graph.at(0, 0)], 'signal', 0.2);
        graph.curve((a) => lift(bumps, a), 'signal');
        graph.dot(turn % 360, h, 'signal', 0.2);
        p.label(`round part ${ROUND} cm`, -1.6, 1.1, 'signal', 'left');
        p.label(`bump edge ${num(100 * r)} cm`, 1.6, 1.1, 'signal', 'right');
      },
    },
    {
      say: 'Engines open their valves with cams: no computer, never late. In the game, watch which side comes to the top next.',
      alt: 'Two cams push the two valves of an engine open, one after the other. Blue air flows in through one valve, red gas leaves through the other.',
      seconds: 8,
      still: 1,
      draw(p, t) {
        // The camshaft turns once while the piston goes down and up twice. Air comes in first, burnt gas goes out last.
        const shaft = (t / 8) * TAU, piston = -2.9 + 0.95 * Math.cos(2 * shaft), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
        p.mat();
        p.box(-3.95, -2.1, 0.5, 4.8, { fill: 'iron' });
        p.box(3.95, -2.1, 0.5, 4.8, { fill: 'iron' });
        p.box(0, piston - 0.55, 7.3, 1.1, { fill: 'steel' });
        for (const x of [-3.6, 0, 3.6]) p.box(x, 0.35, x === 0 ? 2 : 1.2, 0.6, { fill: 'iron' });
        for (const [x, peak, color] of [[-2, 45, 'sky'], [2, 315, 'rose']] as const) {
          const open = valve(p, x, wrap(shaft - peak * DEG), x < 0 ? 'air in' : 'gas out');
          if (open < 0.05) continue;
          for (let i = 0; i < 6; i++) {
            const k = (t * 0.9 + i / 6) % 1, way = x < 0 ? k : 1 - k, side = i % 2 ? 1 : -1;
            p.fade(open * Math.sin(Math.PI * k), () => p.disc(x + side * (0.75 + 0.45 * way), 1 - 2.4 * way, 0.17, { fill: color, thick: 0.02 }));
          }
        }
      },
    },
  ],
  live: { formula: 'h = r - r_0', say: ({ spin }) => `This cam turns {velocity:${spin > 0 ? 'counter-clockwise' : 'clockwise'}}.` },
  won: ({ r_0, first, second }) => {
    const round = Math.round(100 * r_0);
    return `The last {r_0:round part} was ${round} cm. The side that came first reached ${first} cm, the other one ${second} cm: ${first - round} and ${second - round} cm of {h:lift}, as the gates asked.`;
  },
});
