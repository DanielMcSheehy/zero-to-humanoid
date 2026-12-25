import { axes, clamp, defineLesson, ease, face, flag, mix, num, robot, tick } from '@lesson';
import type { P, Pen } from '@lesson';

type Mood = 'happy' | 'calm' | 'worried' | 'dizzy';
/** A valley seen from the side, in metres: `c` is how fast the slope changes, `size` the units for one metre. */
interface Valley { c: number; size: number; x: number; y: number }
const spot = ({ c, size, x, y }: Valley, at: number): [number, number] => [x + at * size, y + ((c * at * at) / 2) * size];
/** Where each hop lands: a step size times the slope c * at, downhill. */
const landings = (from: number, share: number, hops: number) => Array.from({ length: hops + 1 }, (_, i) => from * (1 - share) ** i);

function ground(p: Pen, valley: Valley, half: number, fill: 'sky' | 'mint', foot = -4.7): void {
  const top: P[] = Array.from({ length: 41 }, (_, i): P => spot(valley, mix(-half, half, i / 40)));
  p.shape([...top, [top[40][0], foot], [top[0][0], foot]], { fill });
}

/** The robot of the game on its one rubber foot. x, y is the ground. */
function hopper(p: Pen, x: number, y: number, mood: Mood = 'calm', size = 1): void {
  p.at(x, y, { scale: size }, () => {
    p.bar([0, 0.3], [0, 1.1], 0.14);
    p.disc(0, 0.26, 0.26, { fill: 'rubber' });
    p.box(0, 1.5, 1.15, 0.95, { fill: 'shell', round: 0.2 });
    face(p, 0, 1.5, 0.92, mood);
  });
}

/** Place on the way through all landings: `k` hops so far. */
function hopping(valley: Valley, stops: number[], k: number, high = 1): [number, number] {
  const i = Math.min(stops.length - 2, Math.floor(k)), part = clamp(k - i);
  const a = spot(valley, stops[i]), b = spot(valley, stops[i + 1]);
  return [mix(a[0], b[0], part), mix(a[1], b[1], part) + 4 * high * part * (1 - part)];
}

/** Hops so far, with a rest after each one. */
const count = (t: number, from: number, every: number, most: number) => {
  const k = clamp((t - from) / every, 0, most), whole = Math.floor(k);
  return Math.min(most, whole + clamp((k - whole) / 0.6));
};

const SIDE: Valley = { c: 3, size: 11, x: 0, y: -3.6 }, START = -0.34, HOPS = 6;
const FEEL: Valley = { c: 2.5, size: 12, x: 0, y: -3.6 }, RATE = 0.2;
const WIDE: Valley = { c: 1, size: 5.2, x: -3, y: -2.6 }, NARROW: Valley = { c: 5, size: 5.2, x: 3, y: -2.6 };
const FLAG = 2.6, THROWS = [-0.6, 5.2, 0.9, 3.9, 2.6];

export default defineLesson({
  symbols: {
    r: { name: 'step size', color: 'player', unit: 'm', digits: 2 },
    g: { name: 'slope', color: 'signal', digits: 2 },
    hop: { name: 'hop', color: 'velocity', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'To throw better, a robot has to make its {signal:error} smaller. Drawn as heights, the errors form a valley, and the best throw is its lowest point.',
      alt: 'A robot throws balls at a flag. Under each landing place, a dot shows the error as a height. The dots form a valley with its lowest point under the flag.',
      seconds: 9,
      still: 8.2,
      draw(p, t) {
        const road = 0.6, each = 1.35, now = Math.min(THROWS.length - 1, Math.floor(t / each)), k = clamp((t - now * each) / 0.8);
        const hand: P = [-3.5, 2.7 + 0.5 * Math.sin(Math.PI * clamp(k * 3))], done = t > 5 * each - 0.5;
        p.floor(road);
        robot(p, -4.7, road, { size: 3.1, mood: done ? 'happy' : 'calm', look: 0.8, right: hand });
        flag(p, FLAG, road);
        const x = mix(hand[0], THROWS[now], k), y = mix(hand[1], road + 0.25, k) + 6.4 * k * (1 - k);
        const graph = axes(p, { x: 0, y: -2.35, w: 11.6, h: 4.5, from: [-5.4, 0], to: [5.45, 13], names: ['where it lands', 'error = miss²'] });
        const error = (at: number) => (at - FLAG) ** 2;
        // The graph is as wide as the road, so every dot is right below its ball.
        const at = (place: number): [number, number] => [place, graph.at(0, error(place))[1]];
        p.fade(ease(t, 6.3, 7.4), () => p.line(Array.from({ length: 50 }, (_, i) => at(mix(-0.9, 5.4, i / 49))), 'signal', { width: 0.13 }));
        for (let i = 0; i <= now; i++) {
          if (i === now && k < 1) continue;
          const [dx, dy] = at(THROWS[i]);
          p.line([[dx, road - 0.3], [dx, dy]], 'signal', { width: 0.05, dash: true, alpha: 0.6 });
          p.disc(dx, dy, 0.2, { fill: i === 4 ? 'goal' : 'signal', thick: 0.03 });
          if (i < now) p.disc(THROWS[i], road + 0.25, 0.25, { fill: 'rose' });
        }
        p.disc(x, y, 0.25, { fill: 'rose' });
        tick(p, FLAG + 1.5, road + 1.6, t - 4 * each - 0.9);
      },
    },
    {
      say: 'The robot cannot see the valley. Its foot feels only the {g:slope}, so it hops downhill: far where it is steep, a little where it is flat.',
      alt: 'A robot hops down into a valley hidden in fog. Only a small circle around it is visible. The hops get shorter as the ground gets flatter.',
      seconds: 9,
      still: 2.6,
      draw(p, t) {
        const stops = landings(-0.38, 0.42, 5), k = count(t, 1.2, 1.1, 5), [x, y] = hopping(SIDE, stops, k), here = (x - SIDE.x) / SIDE.size;
        const clear = ease(t, 7, 8), foot = spot(SIDE, here), tilt = SIDE.c * here;
        p.bleed(() => p.box(0, 0, 40, 40, { fill: '#8b90a8', thick: 0, round: 0 }));
        p.window(x, y + 0.7, mix(2.1, 17, clear), () => {
          p.box(0, 0, 40, 40, { fill: '#e4e3f0', thick: 0, round: 0 });
          ground(p, SIDE, 0.52, 'sky', -6);
          if (k > 0) for (let i = 0; i < Math.floor(k); i++) p.line([spot(SIDE, stops[i]), spot(SIDE, stops[i + 1])], 'velocity', { width: 0.1 });
          hopper(p, x, y, clear > 0.5 ? 'happy' : 'calm');
          if (k === Math.floor(k) && clear < 0.5) {
            const long = 1.35 / Math.hypot(1, tilt);
            p.line([[foot[0] - long, foot[1] - long * tilt], [foot[0] + long, foot[1] + long * tilt]], 'signal', { width: 0.17 });
          }
        });
        if (clear < 0.5) p.label(k < 1 ? 'steep: a long hop' : k < 3 ? 'less steep: a shorter hop' : 'nearly flat: tiny hops', 0, 4.2, 'signal', 'down');
        else p.label('the lowest point', 0, 1, 'goal');
      },
    },
    {
      say: 'You choose the {r:step size}. If it is tiny, the robot never gets there. If it is huge, it leaps across the valley and lands higher up.',
      alt: 'A side view of a valley. A yellow knob sets where the first hop lands. The robot makes six hops: it creeps, arrives, swings from side to side, or climbs out.',
      seconds: 7,
      still: 6.6,
      drag: { r: { label: 'Step size', min: 0.05, max: 0.74, value: 0.05, step: 0.01, at: ({ r }) => spot(SIDE, START * (1 - SIDE.c * r)) } },
      draw(p, t, { r }) {
        const share = SIDE.c * r, all = landings(START, share, HOPS), out = all.findIndex((x) => Math.abs(x) > 0.48), stops = out < 0 ? all : all.slice(0, out + 1);
        const k = count(t, 0.6, 0.9, stops.length - 1), [x, y] = hopping(SIDE, stops, k, 0.9), left = Math.abs(all[HOPS]);
        p.bleed(() => {
          ground(p, SIDE, 0.52, 'sky', -6);
          flag(p, 0, SIDE.y);
          for (let i = 0; i < Math.floor(k); i++) p.line([spot(SIDE, stops[i]), spot(SIDE, stops[i + 1])], 'velocity', { width: 0.11 });
          hopper(p, x, y, share > 2 ? 'dizzy' : left < 0.04 ? 'happy' : 'worried');
        });
        const [text, color] = share > 2 ? ['higher with every hop!', 'danger'] as const
          : left < 0.04 ? ['at the bottom', 'goal'] as const
          : share > 1 ? ['from side to side', 'signal'] as const : ['still on its way', 'signal'] as const;
        p.label(`${HOPS} hops: ${text}`, 0, 4.4, color, 'down');
      },
    },
    {
      say: 'Hold the {r:step size} out level like a ruler. The {g:slope} drops away below it, and how far it drops is how far you {hop:hop}.',
      alt: 'A yellow ruler sticks out level from the foot of the robot. A dark line follows the slope down. The blue gap at the end is as long as the next hop. Where the slope is half, the gap is half.',
      seconds: 10,
      still: 3.4,
      formula: 'r * g = hop',
      twice: 'Twice the {g:slope}: twice the {hop:hop}, with the same {r:step size}.',
      numbers(_, t) {
        const g = FEEL.c * (t < 4.8 ? 0.36 : 0.18);
        return { r: RATE, g, hop: RATE * g };
      },
      draw(p, t, { r, g, hop }) {
        const u = t < 4.8 ? t : t - 4.8, from = -g / FEEL.c, [x, y] = spot(FEEL, from), M = FEEL.size;
        const go = clamp((u - 3.8) / 0.7), way = hopping(FEEL, [from, from + hop], go, 0.8);
        ground(p, FEEL, 0.475, 'sky');
        hopper(p, way[0], way[1]);
        const ruler = r * M * ease(u, 0.2, 0.8), end: P = [x + r * M, y], low: P = [x + r * M, y - hop * M];
        p.line([[x, y], [x + ruler, y - ruler * g]], 'signal', { width: 0.12 });
        p.bar([x, y], [x + Math.max(0.01, ruler), y], 0.2, { fill: 'player' });
        const drop = ease(u, 1, 1.6), turn = ease(u, 2.2, 3.1);
        if (drop > 0) p.arrow(...end, 0, -hop * M * drop, 'velocity', { width: 0.24, alpha: turn > 0 ? 0.35 : 1 });
        // The same length, laid down as the hop.
        if (turn > 0) {
          const a = -Math.PI / 2 * (1 - turn);
          p.arrow(mix(end[0], x, turn), mix(end[1], y + 2.7, turn), hop * M * Math.cos(a), hop * M * Math.sin(a), 'velocity', { width: 0.24 });
        }
        if (u > 0.6) p.label(`step size ${num(r, 2)} m`, end[0], end[1], 'player', 'right');
        if (turn > 0.9) p.label(`hop ${num(hop, 2)} m`, x + (hop * M) / 2, y + 2.8, 'velocity', 'up');
        else if (drop > 0.9) p.label(`${num(hop, 2)} m`, ...low, 'velocity', 'down');
        p.label(`slope ${num(g, 2)}`, x + 0.2, y - 0.4 - 1.2 * g, 'signal', 'down');
      },
    },
    {
      say: 'Robots learn to walk this way, with thousands of numbers at once. In the game the robot keeps hopping: change its step size on the way.',
      alt: 'Two robots use the same step size. In the wide valley the robot arrives. In the narrow valley it is thrown out over the edge.',
      seconds: 7,
      still: 2.9,
      draw(p, t) {
        const r = 0.46;
        p.label('the same step size', 0, 4.5, 'player', 'down');
        for (const [valley, fill] of [[WIDE, 'mint'], [NARROW, 'sky']] as const) {
          const stops = landings(valley === WIDE ? -0.36 : 0.36, valley.c * r, valley === WIDE ? 5 : 2), k = count(t, 0.8, 0.9, stops.length - 1), [x, y] = hopping(valley, stops, k, 0.7), wide = valley === WIDE;
          ground(p, valley, 0.51, fill);
          flag(p, valley.x, valley.y);
          p.bleed(() => {
            for (let i = 0; i < Math.min(wide ? 5 : 1, Math.floor(k)); i++) p.line([spot(valley, stops[i]), spot(valley, stops[i + 1])], 'velocity', { width: 0.1 });
            if (wide || k < 2) hopper(p, x, y, wide ? (k > 4 ? 'happy' : 'calm') : k > 0.8 ? 'dizzy' : 'calm', 0.85);
          });
          if (k >= 1) p.label(wide ? 'gets closer' : 'lands higher', valley.x, valley.y - 0.6, wide ? 'goal' : 'danger', 'down');
        }
      },
    },
  ],
  live: { formula: 'r * g = hop' },
  won: ({ r1, g1, r2, g2 }) => `On gentle ground, slope {g:${num(g1, 2)}}, you hopped with step size {r:${num(r1, 2)}}. Where it was steep, slope {g:${num(g2, 2)}}, with {r:${num(r2, 2)}}. A steep {g:slope} already makes long hops.`,
});
