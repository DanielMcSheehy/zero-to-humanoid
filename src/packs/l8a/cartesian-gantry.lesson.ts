import { arm, bench, cross, defineLesson, ease, mix, num, tick } from '@lesson';
import type { P, Pen, Scene } from '@lesson';
import { elbowOf, reachBody } from './l8a-serial-lesson.ts';

const FAR = { x: 0.24, y: 0.13 }; // metres that each motor of the game goes to either side
/** The right part of the game, corner by corner, in metres. */
const PART: P[] = [[0, -0.08], [0.2, -0.08], [0.2, 0], [0.08, 0], [0.08, 0.08], [0, 0.08]];

/** The machine from above: two rails, a bridge that rides on them, a carriage on the bridge. All in picture units. */
function fromAbove(p: Pen, x: number, y: number, { half = 3.4, wide = 5.4, middle = 0 } = {}): void {
  for (const side of [-1, 1]) p.bar([-wide, middle + side * half], [wide, middle + side * half], 0.3, { fill: 'graphite' });
  p.box(x, middle, 0.62, 2 * half + 0.7, { fill: 'mint' });
  p.box(x, y, 1.05, 1.05, { fill: 'shell' });
  p.disc(x, y, 0.24, { fill: 'graphite' });
}

const LOW = 0.17;
const box: Scene = {
  camera: { from: [0.44, -0.84, 0.74], look: [0, -0.01, 0.2] }, mat: { size: [0.8, 0.6] },
  mjcf: bench(`<worldbody><geom type="box" size=".26 .15 .005" pos="0 0 ${LOW - 0.02}" material="steel"/>
    ${[-0.25, 0.25].flatMap((x) => [-0.14, 0.14].map((y) => `<geom type="box" size=".008 .008 ${(LOW - 0.025) / 2}" pos="${x} ${y} ${(LOW - 0.025) / 2}" material="graphite"/>`)).join('')}
    ${[-0.2, 0.2].map((y) => `<geom type="box" size=".32 .014 .02" pos="0 ${y} .02" material="graphite"/><geom type="cylinder" size=".008 .32" pos="0 ${y} .045" euler="0 90 0" material="steel"/>`).join('')}
    <body name="bridge"><joint name="x" type="slide" axis="1 0 0"/><geom type="box" size=".017 .02 .16" pos="0 -.2 .21" material="mint"/><geom type="box" size=".017 .02 .16" pos="0 .2 .21" material="mint"/>
      <geom type="box" size=".018 .2 .022" pos="0 0 .36" material="mint"/><geom type="cylinder" size=".006 .19" pos=".02 0 .37" euler="90 0 0" material="steel"/>
      <body name="carriage"><joint name="y" type="slide" axis="0 1 0"/><geom type="box" size=".034 .032 .034" pos="0 0 .36" material="shell"/>
        <body name="spindle" pos="0 0 ${LOW}"><joint name="z" type="slide" axis="0 0 1"/><geom type="cylinder" size=".018 .05" pos="0 0 .1" material="graphite"/><geom type="cylinder" size=".007 .012" pos="0 0 .04" material="brass"/>
          <geom type="cylinder" size=".0028 .015" pos="0 0 .015" material="steel"/><site name="bit"/></body></body></body></worldbody>`),
  start({ sim, viz }) {
    const [x, y, z] = ['x', 'y', 'z'].map((name) => sim.joint(name)), body = reachBody(viz, 0.17), at = sim.site('bit').pos.clone();
    const names = [viz.label('x moves the bridge: a line', 'player'), viz.label('and y the carriage: a sheet', 'player'), viz.label('and z the bit: a box', 'player')];
    return (t) => {
      const x1 = mix(-FAR.x, FAR.x, ease(t, 0.4, 2.6)), y1 = mix(-FAR.y + 0.012, FAR.y, ease(t, 3.2, 4.8)), z1 = mix(0.008, 0.06, ease(t, 5.4, 6.8));
      x.pos = x1 - 0.3 * ease(t, 7.4, 8.8); y.pos = y1 - 0.15 * ease(t, 7.4, 8.8); z.pos = z1 - 0.04 * ease(t, 8, 8.8);
      body.set((i, j, k, out) => { out[0] = mix(-FAR.x, x1, i); out[1] = mix(-FAR.y, y1, j); out[2] = LOW + mix(0, z1, k); });
      const stage = t < 3.2 ? 0 : t < 5.4 ? 1 : 2;
      names.forEach((name, i) => { name.visible = i === stage; });
      names[stage].at(at.set(0, 0, 0.5), 0);
    };
  },
};

const U = 17, MID: P = [0.7, 0.6]; // the drag: zero of both motors in the picture
const on = ([x, y]: P): [number, number] => [MID[0] + U * x, MID[1] + U * y];

// The corner of step 4.
const A: P = [-2.8, -1.7], B: P = [2.8, -1.7], C: P = [2.8, 1.9];

/** One printed row of the little robot of the last step, from x0 to x1. */
const ROWS: [number, number][] = [[-1.5, 1.5], [-1.5, 1.5], [-1.5, 1.5], [-0.5, 0.5], [-2, 2], [-2, 2], [-2, 2], [-2, 2], [-2, 2], [-0.15, 0.15], [-0.35, 0.35]];

export default defineLesson({
  symbols: {
    x: { name: 'hand x', color: 'goal', unit: 'mm', times: 1000 }, y: { name: 'hand y', color: 'goal', unit: 'mm', times: 1000 },
    a: { name: 'motor x', color: 'player', unit: 'mm', times: 1000 }, b: { name: 'motor y', color: 'player', unit: 'mm', times: 1000 },
  },
  steps: [
    {
      say: 'A cutter has to follow the {goal:green line}. A joint swings the tool on an {danger:arc} and leaves the line. A rail slides it straight.',
      alt: 'From above, a jointed arm turns its shoulder and its cut bulges away from a green line. Then a bridge slides along rails and the cut stays on the line.',
      seconds: 10, still: 3.2,
      draw(p, t) {
        const from: P = [-2.6, -1.3], to: P = [2.6, -1.3], swing = t < 5;
        p.mat();
        p.box(0, -0.9, 7.4, 3.6, { fill: 'steel' });
        p.line([from, to], 'goal', { width: 0.16 });
        if (swing) {
          const base: P = [0, 3.3], r = Math.hypot(from[0], from[1] - base[1]), a0 = Math.atan2(from[1] - base[1], from[0]), a1 = Math.atan2(to[1] - base[1], to[0]);
          const now = mix(a0, a1, ease(t, 0.6, 3.2)), hand: P = [r * Math.cos(now), base[1] + r * Math.sin(now)];
          if (now > a0 + 0.01) p.arc(...base, r, a0, now, 'danger', { width: 0.16 });
          p.disc(...base, 0.75, { fill: 'mint' });
          arm(p, [base, elbowOf(base, hand, 2.9, 2.7), hand], { width: 0.55 });
          p.disc(...hand, 0.24, { fill: 'graphite' });
          cross(p, 0, 0, t - 3.2, 0.6);
        } else {
          const x = mix(from[0], to[0], ease(t, 5.6, 8.2));
          p.line([from, [x, from[1]]], 'signal', { width: 0.16 });
          fromAbove(p, x, from[1]);
          tick(p, 0, 0, t - 8.2, 0.6);
        }
      },
    },
    {
      say: 'One rail covers {player:a line}, two rails a sheet, three rails a box. The bridge carries the carriage, and the carriage carries the bit.',
      alt: 'A gantry in 3D. The bridge slides and draws a line, the carriage slides across it and makes a sheet, the bit goes up and makes a box.',
      seconds: 10, still: 8.9, scene: box,
    },
    {
      say: 'Slide both motors to a corner of the part. The {x:hand} has the same numbers as the {a:motors}, so there are no angles to work out.',
      alt: 'From above, two rails with yellow knobs and rulers. Dashed lines run from both knobs to the hand. A green outline with six corners lies below.',
      drag: {
        a: { label: 'Motor x', min: -0.2, max: 0.24, value: -0.15, step: 0.01, at: ({ a }) => [on([a, 0])[0], -3.1] },
        b: { label: 'Motor y', min: -0.13, max: 0.13, value: 0.1, step: 0.01, at: ({ b }) => [-4.7, on([0, b])[1]] },
      },
      numbers: ({ a, b }) => ({ x: a, y: b }),
      formula: 'x = a', twice: 'Twice as far on {a:motor x}: twice as far for the {x:hand}. Motor y does the same for y, on its own.',
      draw(p, _, { a, b, x, y }) {
        const hand = on([x, y]), corner = PART.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < 0.004);
        p.mat();
        p.shape(PART.map(on), { fill: 'sky', thick: 0.06 });
        p.line([...PART, PART[0]].map(on), 'goal', { width: 0.12 });
        p.bar([-4, -3.1], [5, -3.1], 0.24, { fill: 'graphite' });
        p.bar([-4.7, on([0, -0.15])[1]], [-4.7, on([0, 0.15])[1]], 0.24, { fill: 'graphite' });
        for (let k = -2; k <= 2; k++) {
          p.line([[on([k / 10, 0])[0], -3.35], [on([k / 10, 0])[0], -3.6]], 'white', { width: 0.07 });
          p.text(num(100 * k), on([k / 10, 0])[0], -3.95, { size: 0.42, color: 'white' });
          if (Math.abs(k) > 1) continue;
          p.line([[-4.45, on([0, k / 10])[1]], [-4.2, on([0, k / 10])[1]]], 'white', { width: 0.07 });
          p.text(num(100 * k), -4.05, on([0, k / 10])[1], { size: 0.42, color: 'white', align: 'left' });
        }
        p.line([[hand[0], -3.1], hand], 'player', { width: 0.12, dash: true });
        p.line([[-4.7, hand[1]], hand], 'player', { width: 0.12, dash: true });
        p.disc(...hand, 0.42, { fill: 'shell' });
        p.disc(...hand, 0.18, { fill: corner ? 'goal' : 'graphite', thick: 0 });
        p.label(corner ? 'on a corner' : `x ${num(1000 * a)}, y ${num(1000 * b)} mm`, hand[0], hand[1] + 0.5, 'goal', 'up');
      },
    },
    {
      say: 'To get around a corner, run one motor, then the other. {danger:Both at once} cut a slanted line right through the part.',
      alt: 'From above: with both motors running, the cut goes slanted across a part and spoils it. Then x runs, then y, and the cut follows two sides.',
      seconds: 11, still: 3.4,
      draw(p, t) {
        const bad = t < 4.8, both = ease(t, 0.8, 3), x = bad ? mix(A[0], C[0], both) : mix(A[0], B[0], ease(t, 5.6, 7.4)), y = bad ? mix(A[1], C[1], both) : mix(B[1], C[1], ease(t, 7.9, 9.4));
        p.mat();
        p.box(0, 0.1, 8, 5.4, { fill: 'steel' });
        p.box(0, 0.1, 5.6, 3.6, { fill: 'sky', thick: 0, round: 0 });
        p.line([A, B, C, [A[0], C[1]], A], 'goal', { width: 0.14 });
        p.line(bad ? [A, [x, y]] : y > B[1] ? [A, B, [B[0], y]] : [A, [x, y]], bad ? 'danger' : 'signal', { width: 0.2 });
        fromAbove(p, x, y, { half: 3.5 });
        const runs = bad ? (both > 0 && both < 1 ? 'x and y run' : '') : t > 5.6 && t < 7.4 ? 'only x runs' : t > 7.9 && t < 9.4 ? 'only y runs' : '';
        p.label(runs, 0, -4.95, bad ? 'danger' : 'goal', 'up');
        if (bad) cross(p, -0.9, 0.9, t - 3, 0.6);
        tick(p, -0.9, 0.9, t - 9.4, 0.6);
      },
    },
    {
      say: '3D printers and big cutters run on rails, although the frame is bigger than the work. When you play, lower z only when you are over a line.',
      alt: 'A 3D printer prints a little robot row by row. Its nozzle slides along a rail, and the rail climbs by one row at a time.',
      seconds: 11, still: 8,
      draw(p, t) {
        const row = 0.92, high = 0.42, i = Math.min(ROWS.length - 1, Math.floor(t / row)), s = ease(t - i * row, 0.05, row * 0.8), base = -3.1;
        const [x0, x1] = ROWS[i], fore = i % 2 === 0, x = fore ? mix(x0, x1, s) : mix(x1, x0, s), y = base + (i + 1) * high, rail = y + 1.35;
        p.floor(-4.2);
        for (const side of [-1, 1]) p.box(side * 4.3, 0.1, 0.5, 8.4, { fill: 'graphite' });
        p.box(0, 4.3, 9.1, 0.45, { fill: 'graphite' });
        p.box(0, -3.75, 9.1, 0.8, { fill: 'graphite' });
        p.box(0, base - 0.12, 6, 0.24, { fill: 'steel', round: 0.05 });
        ROWS.forEach(([l, r], k) => {
          const a = k < i ? l : fore ? l : x, b = k < i ? r : fore ? x : r;
          if (k <= i && b - a > 0.05) p.box((a + b) / 2, base + (k + 0.5) * high, b - a, high - 0.03, { fill: k < 4 ? 'shell' : k === 9 ? 'graphite' : k === 10 ? 'mint' : 'sky', round: 0.12, thick: 0.04 });
        });
        if (i >= 9) for (const side of [-1, 1]) p.box(side * 0.8, base + 6.6 * high, 0.4, 0.75, { fill: '#1b2036', round: 0.15, thick: 0 });
        p.bar([-4.3, rail], [4.3, rail], 0.32, { fill: 'steel' });
        p.box(x, rail - 0.1, 1.15, 0.95, { fill: 'mint' });
        p.shape([[x - 0.32, rail - 0.55], [x + 0.32, rail - 0.55], [x + 0.08, y + 0.04], [x - 0.08, y + 0.04]], { fill: 'brass' });
      },
    },
  ],
  live: {
    every: 0.3,
    say: ({ x, y, down, runs }) => (!down ? 'The bit is up: it moves without cutting.' : runs === 3 ? 'x and y together: a {danger:slanted} cut!'
      : runs ? `Only ${runs === 1 ? 'x' : 'y'} runs: a straight cut.` : `Hand = motors: x ${num(1000 * x)}, y ${num(1000 * y)} mm.`),
  },
  won: ({ bad }) => `You cut ten straight sides, and each needed only one motor. ${bad < 0.0005 ? 'Not a millimetre went wrong' : `Only {danger:${num(1000 * bad)} mm} went wrong`}: the hand was always exactly where the motors were.`,
});
