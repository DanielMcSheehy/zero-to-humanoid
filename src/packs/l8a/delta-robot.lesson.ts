import { Vector3 } from 'three';
import { DEG, bench, clamp, cross, defineLesson, during, mix, motor as motorPart, num, track } from '@lesson';
import type { Numbers, P, Scene } from '@lesson';
import { lay, link, meet, stick } from './l8a-parallel-lesson.ts';

// The robot of the game, in metres.
const TOP = 0.86, UPPER = 0.26, LOWER = 0.56, BASE_R = 0.12, HAND_R = 0.05, HOME = 0.34;
/** Back, left and right motor. */
const SIDES = [90, 210, 330].map((deg) => ({ c: Math.cos(deg * DEG), s: Math.sin(deg * DEG) }));
const MOVING = 0.41; // kg: three arms, six rods and the hand
const HEAVY = 4; // kg, an arm that carries its motors
const PUSH = 4, WAY = 0.3; // N, and metres from the belt to a bin

/** Angle of one motor, down from level, for a hand at x, 0, z. */
function motorFor(i: number, x: number, z: number): number {
  const { c, s } = SIDES[i], out = x * c + HAND_R - BASE_R, side = -x * s, down = TOP - z;
  const k = (out * out + side * side + down * down + UPPER * UPPER - LOWER * LOWER) / (2 * UPPER);
  return Math.atan2(down, out) - Math.acos(k / Math.hypot(out, down));
}
const REST = motorFor(0, 0, HOME);

/** Where the hand is for three motor angles: as far from every knee as the rods are long. */
function handFor(angles: readonly number[]): Vector3 {
  const [a, b, c] = angles.map((angle, i) => {
    const r = BASE_R - HAND_R + UPPER * Math.cos(angle);
    return new Vector3(r * SIDES[i].c, r * SIDES[i].s, TOP - UPPER * Math.sin(angle));
  });
  const ex = b.clone().sub(a), d = ex.length();
  ex.divideScalar(d);
  const ac = c.clone().sub(a), i = ex.dot(ac), ey = ac.clone().addScaledVector(ex, -i).normalize(), j = ey.dot(ac), ez = ex.clone().cross(ey);
  const x = d / 2, y = (i * i + j * j - i * d) / (2 * j), z = Math.sqrt(LOWER * LOWER - x * x - y * y);
  return a.addScaledVector(ex, x).addScaledVector(ey, y).addScaledVector(ez, ez.z > 0 ? -z : z);
}

const deg = (a: number) => `${num(a / DEG)}°`;

/** The robot of the game. `pose` gives the three motor angles; the hand follows from them. */
function delta(hand: string, pose: (t: number, n: Numbers) => readonly number[], extra?: (ctx: Parameters<Scene['start']>[0]) => (t: number, hand: Vector3) => void): Scene {
  return {
    camera: { from: [0, -1.72, 0.84], look: [0, 0, 0.47] },
    mat: { size: [0.9, 0.7] },
    mjcf: bench(`<default><geom contype="0" conaffinity="0"/></default><worldbody>
      <body name="robot" pos="0 0 ${TOP}">
        <geom type="cylinder" size=".15 .012" pos="0 0 .05" material="iron"/><geom type="box" size=".09 .07 .05" pos="0 0 .1" material="shell"/>
        <geom type="box" size=".43 .02 .015" pos="0 .1 .075" material="iron"/>
        ${[-0.42, 0.42].map((x) => `<geom type="box" size=".015 .02 ${(TOP + 0.08) / 2}" pos="${x} .1 ${(TOP + 0.08) / 2 - TOP}" material="iron"/>`).join('')}
      </body>
      ${SIDES.map(({ c, s }, i) => `<geom type="cylinder" size=".04 .045" pos="${BASE_R * c} ${BASE_R * s} ${TOP}" zaxis="${-s} ${c} 0" material="graphite"/>
        <body pos="${BASE_R * c} ${BASE_R * s} ${TOP}"><joint name="motor${i}" axis="${-s} ${c} 0"/>
          <geom type="capsule" size=".015" fromto="0 0 0 ${UPPER * c} ${UPPER * s} 0" material="sky"/>
          <geom type="capsule" size=".008" fromto="${UPPER * c + 0.045 * s} ${UPPER * s - 0.045 * c} 0 ${UPPER * c - 0.045 * s} ${UPPER * s + 0.045 * c} 0" material="graphite"/>
          <site name="knee${i}" pos="${UPPER * c} ${UPPER * s} 0" group="4"/></body>
        ${stick(`rod${i}0`, LOWER, 0.0055, 'steel')}${stick(`rod${i}1`, LOWER, 0.0055, 'steel')}`).join('')}
      <body name="hand" mocap="true"><geom type="cylinder" size=".045 .007" material="${hand}"/><geom type="cylinder" size=".016 .012" pos="0 0 -.018" material="${hand}"/>
        ${SIDES.map(({ c, s }) => `<geom type="capsule" size=".006" fromto="${HAND_R * c + 0.045 * s} ${HAND_R * s - 0.045 * c} 0 ${HAND_R * c - 0.045 * s} ${HAND_R * s + 0.045 * c} 0" material="graphite"/>`).join('')}</body>
    </worldbody>`),
    start(ctx) {
      const { sim, viz } = ctx, joints = SIDES.map((_, i) => sim.joint(`motor${i}`)), hand = sim.body('hand');
      const rods = SIDES.map((_, i) => [sim.body(`rod${i}0`), sim.body(`rod${i}1`)]), from = new Vector3(), to = new Vector3();
      const labels = SIDES.map(() => viz.label('', 'signal')), places = SIDES.map(({ c, s }) => new Vector3(1.6 * BASE_R * c, 1.6 * BASE_R * s, TOP + (s > 0 ? 0.19 : -0.03)));
      viz.face(sim.body('robot'), new Vector3(0, -0.072, 0.1), 0.06);
      const more = extra?.(ctx);
      return (t, n) => {
        const angles = pose(t, n), at = handFor(angles);
        hand.place(at);
        SIDES.forEach(({ c, s }, i) => {
          joints[i].pos = angles[i];
          const r = BASE_R + UPPER * Math.cos(angles[i]);
          [-0.04, 0.04].forEach((side, k) => {
            from.set(r * c - side * s, r * s + side * c, TOP - UPPER * Math.sin(angles[i]));
            to.set(at.x + HAND_R * c - side * s, at.y + HAND_R * s + side * c, at.z);
            lay(rods[i][k], from, to);
          });
          labels[i].text = deg(angles[i]);
          labels[i].at(places[i]);
        });
        more?.(t, at);
      };
    },
  };
}
const all = (x: number, z: number) => [0, 1, 2].map((i) => motorFor(i, x, z));

/** A line through points that does not move. */
const path = (points: Vector3[]) => ({ viz }: Parameters<Scene['start']>[0]) => {
  for (let i = 1; i < points.length; i++) viz.line('goal', { width: 0.004, shadow: false }).set(points[i - 1], points[i]);
  return () => {};
};
const LEAST = -35 * DEG, MOST = 78 * DEG;

export default defineLesson({
  symbols: {
    a_1: { name: 'left motor', color: 'signal', unit: '°', times: 1 / DEG },
    a_2: { name: 'right motor', color: 'signal', unit: '°', times: 1 / DEG },
    F: { name: 'push', color: 'force', unit: 'N' },
    m: { name: 'moving weight', unit: 'kg', digits: 1 },
    a: { name: 'speed-up', color: 'acceleration', unit: 'm/s²' },
  },
  steps: [
    {
      say: 'Sweets race by. This arm carries its {danger:motors} along, and must speed up and stop all that weight. It comes too late.',
      alt: 'An arm with a big motor at its elbow and another at its wrist swings down to a belt. Every time, the pink sweet has already passed.',
      seconds: 8, still: 3.3,
      draw(p, t) {
        const beat = 4, s = t % beat, belt = -3.1, shoulder: P = [-3.6, -0.6];
        const hx = track(s, [[0.3, -0.9], [2.7, 1.6], [3.1, 1.3], [4, -0.9]]), hy = track(s, [[0.6, 1.1], [2.8, -1.5], [3.2, -1.3], [4, 1.1]]);
        const wrist: P = [hx, hy], elbow = meet(shoulder, wrist, 3.5, 3.5);
        p.floor(-4.2);
        p.box(shoulder[0], -2.4, 1.6, 3.4, { fill: 'shell', round: 0.3 });
        p.bleed(() => {
          p.box(1.6, belt - 0.3, 12, 0.5, { fill: 'graphite', round: 0.2 });
          for (let i = 0; i < 4; i++) p.disc(-6.6 + 4.1 * (i + ((t / 2) % 1)), belt + 0.18, 0.34, { fill: (i + Math.floor(t / 2)) % 2 ? 'mint' : 'rose' });
        });
        p.bar(shoulder, elbow, 0.62, { fill: 'sky' });
        p.bar(elbow, wrist, 0.52, { fill: 'sky' });
        motorPart(p, ...shoulder, 0.62, Math.atan2(elbow[1] - shoulder[1], elbow[0] - shoulder[0]));
        motorPart(p, ...elbow, 0.56, Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]));
        motorPart(p, ...wrist, 0.46, 0);
        p.box(wrist[0], wrist[1] - 0.85, 0.3, 0.8, { fill: 'steel' });
        if (s > 2.8) cross(p, wrist[0] + 1.3, wrist[1] - 0.9, s - 2.8, 0.55);
        p.label('motor', elbow[0], elbow[1] + 0.7, 'danger', 'up');
        p.label('motor', wrist[0] + 0.55, wrist[1], 'danger', 'right');
      },
    },
    {
      say: 'A delta robot leaves its motors on the {signal:ceiling}. Three of them hold one small hand. Only arms and thin rods move.',
      alt: 'A robot hangs under a frame. Three motors stay in place while three blue arms and six thin rods whisk a small hand from side to side.',
      seconds: 8, still: 3.4,
      scene: delta('mint', (t) => {
        const keys = [[0, 0], [0.7, -0.24], [1.5, -0.24], [2.1, 0], [2.8, 0], [3.5, 0.24], [4.2, 0.24], [4.8, 0]] as const;
        const x = track(t, [...keys, [5.4, 0], [6, 0.2], [6.6, -0.2], [7.2, 0.2], [7.9, 0]]);
        const z = track(t, [[0, 0.3], [0.7, 0.4], [1.5, 0.4], [2.1, 0.22], [2.8, 0.22], [3.5, 0.4], [4.2, 0.4], [4.8, 0.22], [5.4, 0.3], [8, 0.3]]);
        return all(x, z);
      }, ({ viz }) => {
        const trail = viz.label('light hand', 'goal'), at = new Vector3();
        return (_, hand) => { trail.at(at.copy(hand).setZ(hand.z - 0.1)); };
      }),
    },
    {
      say: 'Be the {a_1:left motor}: lift its arm and lower it. The other two hold still, and yet the hand moves sideways and up or down.',
      alt: 'A yellow knob on the left knee of the robot. When the left arm goes up, the hand is pulled left and up along a green curve. When it goes down, the hand is pushed away to the right.',
      drag: { a_1: { label: 'Left motor', min: LEAST, max: MOST, value: REST, step: DEG, on: 'knee1' } },
      rule: 'The hand comes closer to an arm that lifts, and is pushed away by an arm that goes down.',
      scene: delta('mint', (_, { a_1 }) => [REST, a_1, REST], path(Array.from({ length: 37 }, (_, i) => handFor([REST, mix(LEAST, MOST, i / 36), REST])))),
    },
    {
      say: 'Now move the {goal:hand}, and watch the motors. One straight way, and all three turn, each by its own amount.',
      alt: 'A yellow knob on the hand slides along a straight green line. Labels at the three motors show three different angles.',
      drag: { x: { label: 'Hand', min: -0.26, max: 0.26, value: 0.2, step: 0.01, unit: 'cm', times: 100, on: 'hand' } },
      scene: delta('player', (_, { x }) => all(x, 0.27), path([new Vector3(-0.27, 0, 0.27), new Vector3(0.27, 0, 0.27)])),
    },
    {
      say: 'The same {F:push} on a tenth of the {m:weight}: ten times the {a:speed-up}. In the game, see how fast the light hand turns around.',
      alt: 'A slow-motion race with the same push. An arm with motors, 4 kilograms, creeps along. The light delta hand is at the bin after a quarter of a second.',
      seconds: 10, still: 3.6,
      formula: 'a = F / m', twice: 'Half the {m:weight}: twice the {a:speed-up}, with the same motors.',
      numbers: (_, t) => {
        const m = t < 4.4 ? MOVING : HEAVY;
        return { F: PUSH, m, a: PUSH / m };
      },
      draw(p, t) {
        const clock = Math.max(0, t - 0.8) / 10, u = 24, x0 = -4.2;
        p.floor(-4.2);
        for (const [mass, y] of [[HEAVY, 1.3], [MOVING, -2.5]] as const) {
          const a = PUSH / mass, end = Math.sqrt((2 * WAY) / a), now = Math.min(clock, end), x = x0 + 0.5 * a * now * now * u, there = clock >= end, heavy = mass === HEAVY;
          p.box(0, y - 0.95, 11.2, 0.22, { fill: 'steel' });
          p.box(4.75, y - 0.4, 1.6, 0.9, { fill: 'rose', round: 0.12 });
          if (heavy) {
            link(p, [x - 0.6, y + 0.9], [x, y - 0.2], 'sky', 0.4);
            motorPart(p, x - 0.6, y + 0.95, 0.5, 0.6);
            motorPart(p, x, y - 0.15, 0.42, -0.4);
          } else {
            for (const side of [-1, 0, 1]) p.bar([x + side * 0.35, y - 0.1], [x + side * 0.75, y + 1.3], 0.1, { fill: 'steel' });
            p.box(x, y - 0.2, 1.1, 0.24, { fill: 'mint' });
          }
          if (!there) {
            p.arrow(x + 0.7, y - 0.15, 1.5, 0, 'force', { width: 0.26 });
            p.arrow(x - 0.4, y + 1.75, 0.35 * a, 0, 'acceleration', { width: 0.2 });
          }
          p.label(`${heavy ? 'with motors' : 'delta'}: ${num(mass, 1)} kg`, -3.2, y - 1.1, 'signal', 'down');
          p.label(`${num(now, 2)} s`, 4.75, y + 0.2, there ? 'goal' : 'signal', 'up');
        }
        p.fade(during(t, 0.1, 9.9), () => p.text('slowed down 10 times', 0, 4.2, { size: 0.42 }));
      },
    },
  ],
  live: {
    every: 0.2,
    say: ({ a_1, a_2, x }) => `Left {a_1:${deg(a_1)}}, right {a_2:${deg(a_2)}}: hand ${Math.abs(x) < 0.01 ? 'in the middle' : `${num(Math.abs(100 * x))} cm ${x < 0 ? 'left' : 'right'}`}.`,
  },
  won: ({ way, top, m }) => `Your hand flew ${num(way, 1)} m, at up to ${num(clamp(top, 0, 9), 1)} m/s. It could turn around so fast because only {m:${num(m, 1)} kg} moved. All three motors stayed on the ceiling.`,
});
