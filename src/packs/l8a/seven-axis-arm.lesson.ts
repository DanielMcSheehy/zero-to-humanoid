import { Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from 'three';
import { bench, clamp, defineLesson, DEG, ease, mix, num, track } from '@lesson';
import type { P, Pen, Scene } from '@lesson';
import { aim, openArm, sevenAxisArm, sixAxisArm } from '../../kits/arm/index.ts';
import { QUANTITY } from '../../viz/palette.ts';

// The arm, the button and the gates of the game.
const BASE = -0.28, BUTTON = { x: 0.14, z: 0.2 }, PRESS = new Vector3(BUTTON.x, 0, BUTTON.z + 0.008);
const MID = new Vector3(-0.057, 0, 0.293), SWING = 0.165; // the circle of the elbow
const BLOCKS = {
  front: '<geom type="box" size=".05 .085 .11" pos="0 -.205 .31" material="card"/>',
  back: '<geom type="box" size=".05 .085 .11" pos="0 .205 .31" material="card"/>',
  top: '<geom type="box" size=".05 .07 .06" pos="0 0 .5" material="card"/><geom type="box" size=".008 .008 .03" pos="0 0 .59" material="steel"/>',
};
const FROM = 0.44, STEP = 5 * DEG;

interface Moment { swing: number; gate?: number; note?: string; bad?: boolean }

/** The arm of the game with its hand on the button. `at` says where elbow and gate are; an elbow swing is 0 up, 90° back, -90° front. */
function press(joints: 6 | 7, shut: readonly (keyof typeof BLOCKS)[], view: Pick<Scene['camera'], 'look' | 'fov'>, at: (t: number, e: number) => Moment): Scene {
  const seven = joints === 7, model = (seven ? sevenAxisArm : sixAxisArm)({ pos: [BASE, 0, 0] });
  return {
    camera: { from: [0.62, -1.42, 0.98], ...view },
    mat: { size: [1.3, 0.8] },
    mjcf: bench(`${model.xml}<worldbody>
      <geom type="cylinder" size=".035 .09" pos="${BUTTON.x} 0 .09" material="shell"/><geom type="cylinder" size=".055 .008" pos="${BUTTON.x} 0 .008" material="graphite"/>
      <geom type="cylinder" size=".026 .01" pos="${BUTTON.x} 0 .19" material="goal"/>
      ${shut.length > 0 ? `<body name="gate" mocap="true" pos="${FROM} 0 0">
        ${[-0.3, 0.3].map((y) => `<geom type="box" size=".008 .008 .31" pos="0 ${y} .31" material="steel"/><geom type="box" size=".05 .02 .008" pos="0 ${y} .008" material="graphite"/>`).join('')}
        <geom type="box" size=".008 .308 .008" pos="0 0 .625" material="steel"/>${shut.map((name) => BLOCKS[name]).join('')}</body>` : ''}
    </worldbody>`),
    start({ sim, viz }) {
      const arm = openArm({ sim, viz }, model), down = aim({ x: 0, y: 0, z: -1 }), gate = shut.length > 0 ? sim.body('gate') : undefined;
      // Joint angles for the elbow all along its circle, found once by the arm's own inverse kinematics.
      const q = arm.solve(PRESS, down).q.slice(), pull = new Vector3(), poses: Float64Array[] = [], now = q.slice();
      for (let i = -18; seven && i <= 18; i++) {
        pull.set(MID.x, Math.sin(i * STEP) * SWING, MID.z + Math.cos(i * STEP) * SWING);
        for (let k = 0; k < (i === -18 ? 400 : 60); k++) arm.ik.step(q, { pos: PRESS, quat: down, elbow: pull }, 0.1);
        poses.push(q.slice());
      }
      if (seven) {
        const ring = viz.add(new Mesh(new TorusGeometry(SWING, 0.004, 8, 60), new MeshBasicMaterial({ color: QUANTITY.player, transparent: true, opacity: 0.7 })));
        ring.position.copy(MID);
        ring.lookAt(BUTTON.x, 0, BUTTON.z + 0.14);
      }
      const hand = viz.label('hand stays', 'goal'), elbow = viz.label('', 'danger'), under = new Vector3(BUTTON.x + 0.03, -0.05, 0.05), place = new Vector3();
      return (t, { e = 0 }) => {
        const { swing, gate: x, note = '', bad = false } = at(t, e);
        if (seven) {
          const k = clamp(swing / STEP + 18, 0, 36), i = Math.min(35, Math.floor(k));
          for (let j = 0; j < now.length; j++) now[j] = mix(poses[i][j], poses[i + 1][j], k - i);
        }
        for (let j = 0; j < now.length; j++) arm.joints[j].pos = now[j];
        if (gate && x !== undefined) gate.place(place.set(x, 0, 0));
        hand.at(under);
        elbow.text = note;
        elbow.visible = note !== '';
        elbow.at(arm.elbow!.pos, bad ? 0.1 : 0.08);
      };
    },
  };
}

const COMING = { look: [0.05, 0, 0.29], fov: 30 } as const, PASSING = { look: [-0.05, 0, 0.29], fov: 34 } as const, CLOSE = { look: [-0.08, 0, 0.26], fov: 21 } as const;
const BUMP = -0.035; // the gate touches the elbow here
/** One slot for each thing that a hand asks for: three directions to move, three to turn. */
const slot = (i: number): P => [-3.6 + (i % 3) * 3.6, i < 3 ? 0.55 : -2.35];
function wish(p: Pen, i: number): void {
  const [x, y] = slot(i);
  p.box(x, y, 3, 2.3, { fill: 'shell', round: 0.35 });
  if (i < 3) for (const side of [-1, 1]) p.arrow(x, y, side * [1.2, 0.72, 0][i], side * [0, 0.55, 0.95][i], 'goal', { width: 0.2 });
  else p.at(x, y, { turn: [0, Math.PI / 2, 0][i - 3] }, () => (i === 5 ? p.twist(0, 0, 0.75, 0.4, 5, 'goal', { width: 0.2 }) : p.spin(0, 0, 0.95, 4.6, 'goal', { width: 0.2 })));
}

export default defineLesson({
  symbols: {
    j: { name: 'joints' }, k: { name: 'spare joints', color: 'player' },
    e: { name: 'elbow', color: 'player', unit: '°', times: 1 / DEG }, h: { name: 'hand', color: 'goal' },
  },
  steps: [
    {
      say: 'This robot\'s {h:hand} must stay on the button while a gate comes past. With six joints, the elbow has only one place, so it cannot dodge.',
      alt: 'A robot arm presses a green button. A gate rolls along the table, hits the raised elbow and bounces back.',
      seconds: 9, still: 5.2,
      scene: press(6, ['back', 'top'], COMING, (t) => ({ swing: 0, gate: track(t, [[0, FROM], [0.8, FROM], [4.6, BUMP], [5.6, BUMP + 0.02], [8.6, FROM]]), note: t > 4.5 && t < 7.5 ? 'Bump!' : '', bad: true })),
    },
    {
      say: 'With one more joint, the {e:elbow} can swing around a circle. Shoulder and {h:hand} stay where they are.',
      alt: 'The same arm with a seventh joint. The elbow swings along a yellow circle towards the viewer, and the gate rolls past.',
      seconds: 10, still: 5,
      scene: press(7, ['back', 'top'], PASSING, (t) => ({ swing: -90 * DEG * ease(t, 0.8, 2.8) * (1 - ease(t, 8.6, 9.8)), gate: track(t, [[0, FROM], [2.4, FROM], [8.2, -0.56]]) })),
    },
    {
      say: 'Take the {e:elbow} around its circle. All seven joints turn, and together they keep the {h:hand} still.',
      alt: 'A yellow knob on the elbow of the arm. The elbow follows it around the circle while the hand stays on the button.',
      drag: { e: { label: 'Elbow: front - up - back', min: -90 * DEG, max: 90 * DEG, value: 0, step: STEP, on: 'arm_elbow' } },
      seconds: 9, still: 0,
      scene: press(7, [], CLOSE, (_, e) => ({ swing: e })),
    },
    {
      say: 'A hand asks for six things: three ways to move and three ways to turn. Each takes one joint. The seventh is {k:spare}.',
      alt: 'Six cards show three directions to move and three to turn. Numbered joints fill them one by one. The seventh has no card and goes to the elbow.',
      seconds: 11, still: 9.5,
      numbers: (_, t) => ({ j: t < 7 ? 6 : 7, k: t < 7 ? 0 : 1 }),
      formula: 'k = j - 6', twice: 'Two spare joints: the elbow gets a second way to move that the hand does not feel.',
      draw(p, t) {
        p.mat();
        for (let i = 0; i < 6; i++) wish(p, i);
        const spare = ease(t, 7, 7.8);
        for (let i = 0; i < 7; i++) {
          const k = i < 6 ? ease(t, 0.6 + i, 1.4 + i) : 0, from: P = [-4.5 + i * 1.5, 3.4], [x, y] = i < 6 ? slot(i) : from;
          p.fade(i < 6 ? 1 : spare, () => {
            p.disc(mix(from[0], x + 1.2, k), mix(from[1], y + 0.85, k), i < 6 ? 0.52 : 0.52 + 0.14 * spare, { fill: i < 6 ? 'sky' : 'player' });
            p.text(String(i + 1), mix(from[0], x + 1.2, k), mix(from[1], y + 0.85, k), { size: 0.6 });
          });
        }
        p.fade(spare, () => p.label('free for the elbow', 3.7, 3.4, 'player', 'left'));
      },
    },
    {
      say: 'Your own arm has this spare joint too. When you play, each gate has another gap, so look for it before the gate arrives.',
      alt: 'A gate with another gap waits next to the arm, while the elbow swings slowly from side to side.',
      seconds: 9, still: 3,
      scene: press(7, ['front', 'top'], COMING, (t) => ({ swing: 60 * DEG * Math.sin((t / 9) * 2 * Math.PI), gate: track(t, [[0, FROM], [3, 0.3], [6, 0.3], [9, FROM]]) })),
    },
  ],
  live: { formula: 'k = j - 6', say: ({ j, e }) => (j < 7 ? 'No joint to spare: the elbow is stuck.' : `Elbow at {e:${num(Math.abs(e) / DEG)}° ${e < 0 ? 'front' : e > 0 ? 'back' : 'up'}}, {h:hand} still.`) },
  won: ({ swung, off }) => `Your {e:elbow} swung through ${num(swung / DEG)}° while the {h:hand} stayed within ${num(Math.max(1, off))} mm. Six joints held the hand on the button, the seventh was free to dodge.`,
});
