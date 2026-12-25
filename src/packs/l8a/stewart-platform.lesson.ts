import { Quaternion, Euler, Vector3 } from 'three';
import { DEG, bench, defineLesson, ease, face, motor, num, sweat, swing } from '@lesson';
import type { Numbers, Scene } from '@lesson';
import { lay, stick } from './l8a-parallel-lesson.ts';

// The platform of the game, in metres: six feet and six joints in pairs.
const HOME = 0.36, SHORT = 0.24, LONG = 0.455;
const ring = (r: number, half: number, turn: number, z: number) => [0, 120, 240].flatMap((a) => [-half, half].map((d) => new Vector3(r * Math.cos((a + turn + d) * DEG), r * Math.sin((a + turn + d) * DEG), z)));
const FEET = ring(0.2, 14, 30, 0.05), TIPS = ring(0.13, 46, 30, 0);
const FRONT = 5; // the leg at the front right

/** x, y, z in metres, then nod, tilt and twist in radians. Tilt lowers the right side, as in the game. */
type Pose = readonly [x: number, y: number, z: number, nod: number, tilt: number, twist: number];
const LEVEL: Pose = [0, 0, HOME, 0, 0, 0];
const euler = new Euler(0, 0, 0, 'ZYX');
const turnOf = (pose: Pose) => new Quaternion().setFromEuler(euler.set(pose[3], pose[4], pose[5]));
const tipsOf = (pose: Pose) => {
  const turn = turnOf(pose);
  return TIPS.map((tip) => tip.clone().applyQuaternion(turn).add(new Vector3(pose[0], pose[1], pose[2])));
};
const legsOf = (pose: Pose) => tipsOf(pose).map((tip, i) => tip.distanceTo(FEET[i]));
const REST = legsOf(LEVEL);

/** The one pose for six leg lengths, by Newton's method from the level pose. */
function poseFor(legs: readonly number[]): Pose {
  const pose = [...LEVEL] as [number, number, number, number, number, number], step = 1e-5;
  for (let round = 0; round < 8; round++) {
    const now = legsOf(pose), rows = now.map((length, i) => [...pose.map(() => 0), legs[i] - length]);
    pose.forEach((value, k) => {
      pose[k] = value + step;
      legsOf(pose).forEach((length, i) => { rows[i][k] = (length - now[i]) / step; });
      pose[k] = value;
    });
    for (let c = 0; c < 6; c++) { // Gauss-Jordan
      const best = rows.reduce((b, row, i) => (i >= c && Math.abs(row[c]) > Math.abs(rows[b][c]) ? i : b), c);
      [rows[c], rows[best]] = [rows[best], rows[c]];
      rows.forEach((row, i) => {
        if (i === c) return;
        const k = row[c] / rows[c][c];
        for (let j = c; j < 7; j++) row[j] -= k * rows[c][j];
      });
    }
    for (let k = 0; k < 6; k++) pose[k] += rows[k][6] / rows[k][k];
  }
  return pose;
}

interface Look { deck: string; bars?: boolean; more?(ctx: Parameters<Scene['start']>[0]): (t: number, n: Numbers, tips: Vector3[], legs: number[]) => void }
/** The machine of the game, with six bars behind it for the lengths of its legs. */
function platform({ deck, bars = false, more }: Look, pose: (t: number, n: Numbers) => Pose): Scene {
  return {
    camera: { from: [bars ? -0.02 : 0.04, bars ? -1.12 : -1.15, 0.72], look: [bars ? -0.08 : 0, 0, bars ? 0.26 : 0.23] },
    mat: { size: [1, 0.7] },
    mjcf: bench(`<default><geom contype="0" conaffinity="0"/></default><worldbody>
      <body name="robot"><geom type="cylinder" size=".235 .016" pos="0 0 .016" material="iron"/><geom type="box" size=".08 .05 .04" pos="0 -.03 .07" material="shell"/></body>
      ${FEET.map((p, i) => `<geom type="sphere" size=".02" pos="${p.x} ${p.y} ${p.z}" material="graphite"/>${stick(`tube${i}`, 0.225, 0.0135, 'sky')}${stick(`rod${i}`, 0.225, 0.008, 'steel')}`).join('')}
      <body name="deck" mocap="true"><geom type="cylinder" size=".135 .009" pos="0 0 .012" material="${deck}"/>
        <geom type="box" size=".05 .045 .035" pos="0 0 .056" material="shell"/><site name="edge" pos=".13 0 .012" group="4"/>
        ${TIPS.map((p, i) => `<geom type="sphere" size=".014" pos="${p.x} ${p.y} ${p.z}" material="graphite"/><site name="tip${i}" pos="${p.x} ${p.y} ${p.z}" group="4"/>`).join('')}</body>
    </worldbody>`),
    start(ctx) {
      const { sim, viz } = ctx, deckBody = sim.body('deck'), tubes = FEET.map((_, i) => sim.body(`tube${i}`)), rods = FEET.map((_, i) => sim.body(`rod${i}`));
      viz.face(sim.body('robot'), new Vector3(0, -0.082, 0.07), 0.05);
      viz.face(deckBody, new Vector3(0, -0.047, 0.058), 0.038);
      const rows = bars ? FEET.map((_, i) => ({ frame: viz.line('signal', { width: 0.0025, shadow: false }), now: viz.line('signal', { width: 0.011, shadow: false }), end: viz.line('danger', { width: 0.014, shadow: false }), x: -0.49 + 0.04 * i })) : [];
      if (bars) viz.label('leg lengths', 'signal').at(new Vector3(-0.39, 0.3, 0.42));
      const low = new Vector3(), high = new Vector3(), extra = more?.(ctx);
      return (t, n) => {
        const now = pose(t, n), tips = tipsOf(now), legs = tips.map((tip, i) => tip.distanceTo(FEET[i]));
        deckBody.place(low.set(now[0], now[1], now[2]), turnOf(now));
        tips.forEach((tip, i) => {
          lay(tubes[i], FEET[i], tip);
          lay(rods[i], tip, FEET[i]);
        });
        rows.forEach(({ frame, now: bar, end, x }, i) => {
          const share = (legs[i] - SHORT) / (LONG - SHORT), full = share > 0.97;
          frame.set(low.set(x, 0.3, 0.1), high.set(x, 0.3, 0.36));
          bar.set(low, high.set(x, 0.3, 0.1 + 0.26 * Math.min(1, Math.max(0.03, share))));
          end.set(low, high);
          bar.visible = !full;
          end.visible = full;
        });
        extra?.(t, n, tips, legs);
      };
    },
  };
}
const cm = (m: number) => `${num(100 * m)} cm`;
const WAYS = ['left and right', 'to you and away', 'up and down', 'nod', 'tilt', 'twist'];
const SIZE = [0.08, 0.08, 0.06, 13 * DEG, 13 * DEG, 25 * DEG];
const WANT = 22 * DEG; // the tilt of the last step: too much for a high platform

export default defineLesson({
  symbols: {
    L: { name: 'leg', color: 'signal', unit: 'cm', times: 100 },
    d: { name: 'distance across', color: 'velocity', unit: 'cm', times: 100 },
    h: { name: 'height', color: 'goal', unit: 'cm', times: 100 },
    tilt: { name: 'tilt', color: 'player', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'A flight simulator must rise, tilt and turn. If you stack one motor on another, the lowest carries them all, and {danger:the tower wobbles}.',
      alt: 'A cabin sits on a thin tower of three motors, one on top of the other. The tower bends and shakes, and the pilot looks dizzy.',
      seconds: 7, still: 2.6,
      draw(p, t) {
        const shake = Math.sin((t / 7) * 2 * Math.PI) * 0.16 + 0.05 * Math.sin((t / 7) * 22 * Math.PI), names = ['lift', 'tilt', 'turn'];
        p.floor(-4.2);
        p.box(0, -3.95, 4, 0.5, { fill: 'iron' });
        const at: [number, number][] = [[0, -3.6]];
        for (let i = 0; i < 4; i++) {
          const lean = shake * (i + 0.6), [x, y] = at[i];
          at.push([x - 1.55 * Math.sin(lean), y + 1.55 * Math.cos(lean)]);
        }
        for (let i = 0; i < 4; i++) p.bar(at[i], at[i + 1], 0.5 - 0.05 * i, { fill: 'steel' });
        names.forEach((name, i) => {
          motor(p, ...at[i + 1], 0.62 - 0.05 * i, shake * (3 + i));
          p.label(name, at[i + 1][0] + 0.9, at[i + 1][1], 'signal', 'right');
        });
        p.at(...at[4], { turn: shake * 4.2 }, () => {
          p.box(0, 0.9, 3.8, 2.3, { fill: 'mint', round: 0.4 });
          face(p, 0, 0.95, 2.1, 'dizzy');
        });
        sweat(p, at[1][0], at[1][1] + 0.4, t);
        p.arrow(-2.2, at[1][1] + 2.2, 0, -2.2, 'force', { width: 0.3 });
        p.label('all the weight', -2.4, at[1][1] + 1.6, 'force', 'left');
      },
    },
    {
      say: 'Here six legs from the floor hold one platform together. They only grow and shrink, and yet it can move in {goal:all six ways}.',
      alt: 'A cabin on six legs moves sideways, back and forth, up and down, nods, tilts and twists. Six bars behind it show that all legs change every time.',
      seconds: 12, still: 8.5,
      scene: platform({
        deck: 'mint', bars: true,
        more({ viz }) {
          const label = viz.label('', 'goal'), at = new Vector3(0.1, 0, 0.53);
          label.at(at);
          return (t) => { label.text = WAYS[Math.min(5, Math.floor(t / 2))]; };
        },
      }, (t) => {
        const k = Math.min(5, Math.floor(t / 2)), way = SIZE[k] * Math.sin((t - 2 * k) * Math.PI);
        return LEVEL.map((value, i) => value + (i === k ? way : 0)) as unknown as Pose;
      }),
    },
    {
      say: 'Make {L:one leg} longer or shorter. The platform tips, slides and twists all at once: compare the green one. No leg has a job of its own.',
      alt: 'A yellow knob at the top of one leg. When this leg alone grows, the platform lifts on that side, slides away and twists. The other five legs keep their lengths.',
      drag: { L: { label: 'One leg', min: 0.27, max: 0.39, value: REST[FRONT], step: 0.005, on: `tip${FRONT}` } },
      rule: 'Six leg lengths make one pose. For a clean move, all six must change together.',
      scene: platform({
        deck: 'shell',
        more({ sim, viz }) {
          viz.ghost(sim.body('deck')).position.set(0, 0, HOME);
          const labels = [0, 3, 4, 5].map((i) => ({ i, label: viz.label('', 'signal') })), at = new Vector3();
          return (_, _n, tips, legs) => {
            for (const { i, label } of labels) {
              label.text = cm(legs[i]);
              label.at(at.copy(FEET[i]).lerp(tips[i], 0.3).setX(at.x + (i === FRONT ? 0.05 : i === 4 ? -0.05 : 0)));
            }
          };
        },
      }, (_, { L }) => poseFor(REST.map((length, i) => (i === FRONT ? L : length)))),
    },
    {
      say: 'It works the other way round too: you {tilt:tilt}, and the computer finds the legs. Each {L:leg} is the slanted side of a triangle.',
      alt: 'A yellow knob tilts the platform. A blue line on the floor and a green upright line make a triangle with one leg, and the leg gets longer or shorter with them.',
      drag: { tilt: { label: 'Tilt', min: -12 * DEG, max: 18 * DEG, value: -8 * DEG, step: DEG, on: 'edge' } },
      numbers({ tilt }) {
        const tip = tipsOf([0, 0, HOME, 0, tilt, 0])[FRONT], foot = FEET[FRONT], d = Math.hypot(tip.x - foot.x, tip.y - foot.y), h = tip.z - foot.z;
        return { d, h, L: Math.hypot(d, h) };
      },
      formula: 'L = sqrt(d^2 + h^2)', twice: 'Twice as far {d:across} and twice as {h:high}: the {L:leg} must be twice as long.',
      scene: platform({
        deck: 'player',
        more({ viz }) {
          const across = viz.line('velocity', { width: 0.008 }), up = viz.line('goal', { width: 0.008 }), leg = viz.line('signal', { width: 0.017 }), corner = new Vector3();
          const names = [viz.label('', 'velocity'), viz.label('', 'goal'), viz.label('', 'signal')], foot = FEET[FRONT], at = new Vector3();
          return (_, { d, h, L }, tips) => {
            corner.set(tips[FRONT].x, tips[FRONT].y, foot.z);
            across.set(foot, corner);
            up.set(corner, tips[FRONT]);
            leg.set(foot, tips[FRONT]);
            [d, h, L].forEach((value, i) => { names[i].text = cm(value); });
            names[0].at(at.copy(foot).lerp(corner, 0.5), -0.035);
            names[1].at(at.copy(corner).lerp(tips[FRONT], 0.6).setX(corner.x + 0.075));
            names[2].at(at.copy(foot).lerp(tips[FRONT], 0.55).setX(foot.x - 0.03));
          };
        },
      }, (_, { tilt }) => [0, 0, HOME, 0, tilt, 0]),
    },
    {
      say: 'Lifted high, the legs are nearly {danger:used up}, and a tilt gets stuck. A little lower, it works. In the game, watch the six bars.',
      alt: 'The platform rises and moves to the right. Its tilt stops early, and one of the six bars turns red. Then it comes down, and tilts much further.',
      seconds: 10, still: 4.4,
      scene: platform({
        deck: 'mint', bars: true,
        more({ viz }) {
          const label = viz.label('', 'danger'), at = new Vector3(0.1, 0, 0.6);
          label.at(at);
          return (t) => {
            const low = t > 6.2;
            label.visible = t > 3.2 && t < 9.4;
            label.text = low ? 'lower: it tilts' : 'a leg is at its end';
            label.color = low ? 'goal' : 'danger';
          };
        },
      }, (t) => {
        const up = 0.07 * ease(t, 0.3, 1.8) * (1 - ease(t, 5.2, 6.2)), want = WANT * ease(t, 2, 4) * (1 - ease(t, 9.2, 10));
        const shift = 0.11 * ease(t, 0.3, 1.8) * (1 - ease(t, 9.2, 10)), pose = (tilt: number): Pose => [shift, 0, HOME + up, 0, tilt, 0];
        let tilt = want;
        while (tilt > 0 && Math.max(...legsOf(pose(tilt))) > LONG) tilt -= 0.1 * DEG;
        return pose(Math.max(0, tilt) + 0.15 * DEG * swing(t, 0.2) * (t > 4 && t < 5.2 ? 1 : 0));
      }),
    },
  ],
  live: {
    every: 0.2,
    formula: 'L = sqrt(d^2 + h^2)',
    say: ({ L, end }) => `This leg is nearest to its end, ${cm(end)}${Math.abs(L - end) < 0.006 ? '. {danger:No more!}' : '.'}`,
  },
  won: ({ l1, l2, l3, l4, l5, l6 }) => `For your last cup the legs were ${[l1, l2, l3, l4, l5].map((l) => num(100 * l)).join(', ')} and ${cm(l6)} long. Six lengths make one pose, so every shift, tilt or twist moved all six.`,
});
