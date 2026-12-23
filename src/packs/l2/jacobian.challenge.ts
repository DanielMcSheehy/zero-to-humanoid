import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';

const FRONT = -0.085; // y of the track, in front of the arm
/** The middle of the track, corner by corner: [x, z] in metres. */
const PATH = [[0, 0.24], [0.36, 0.24], [0.36, 0.62], [0.06, 0.62]] as const;
const HALF = 0.041; // half the width of the track
const FULL = 0.55; // rad/s at full stick
const ARROW = 0.7; // metres drawn per m/s, the same for both joints and for their sum
const SHOULDER = [-0.22, 0.42] as const, LINKS = [0.36, 0.32] as const;

// In the frame of the mount y points at the viewer: a pen that reaches out to the track.
const pen = {
  body: `<geom type="capsule" fromto="0 0 0 0 0 .02" size=".012" mass=".02" material="steel"/>
    <geom type="capsule" fromto="0 0 .02 0 ${-FRONT} .02" size=".008" mass=".02" material="steel"/>
    <geom name="pen" type="sphere" pos="0 ${-FRONT} .02" size=".014" mass=".02" material="brass"/>`,
  tip: [0, -FRONT, 0.02] as const,
};

/** Joint angles (degrees) that put the pen at a point, elbow up. */
function pose([x, z]: readonly [number, number]): [number, number] {
  const [a, b] = [LINKS[0], LINKS[1] + pen.tip[2]], dx = x - SHOULDER[0], dz = z - SHOULDER[1];
  const elbow = -Math.acos((dx * dx + dz * dz - a * a - b * b) / (2 * a * b));
  const shoulder = Math.atan2(dz, dx) - Math.atan2(b * Math.sin(elbow), a + b * Math.cos(elbow));
  return [(shoulder * 180) / Math.PI, (elbow * 180) / Math.PI];
}
const model = planarArm({ links: LINKS, pos: [SHOULDER[0], 0, 0], height: SHOULDER[1], home: pose(PATH[0]), limits: [[-120, 170], [-160, 20]], tool: pen });

const rail = (points: readonly (readonly [number, number])[]) => points.slice(1).map(([x, z], i) =>
  `<geom type="capsule" size=".007" fromto="${points[i][0]} ${FRONT} ${points[i][1]} ${x} ${FRONT} ${z}" material="steel"/>`).join('');
const [A, B, C, D] = PATH, h = HALF;
const RAILS = rail([[D[0] - h, D[1] + h], [C[0] + h, C[1] + h], [B[0] + h, B[1] - h], [A[0] - h, A[1] - h], [A[0] - h, A[1] + h], [B[0] - h, B[1] + h], [C[0] - h, C[1] - h], [D[0] - h, D[1] - h], [D[0] - h, D[1] + h]]);
const post = (x: number, z: number) => `<geom type="capsule" size=".006" fromto="${x} ${FRONT} 0 ${x} ${FRONT} ${z}" material="graphite" contype="0" conaffinity="0"/>`;

export default defineChallenge({
  hook: 'You steer the joints, not the hand. Which way will it go?',
  goal: 'Guide the pen through the track to the green end. Do not touch the rails.',
  why: 'The same table turns hand speed into joint speeds, and a push at the hand into the torque each motor feels.',
  hints: ['Arrow 1 is where joint 1 alone moves the pen. Arrow 2 is the same for joint 2.', 'The stick mixes both into the yellow arrow: right-left is joint 1, up-down is joint 2.', 'The arrows turn as the arm moves. After each corner, find the new mix.'],
  camera: { from: [0.05, -1.55, 0.64], look: [0.06, 0, 0.42] },
  mat: { size: [1.15, 0.6] },
  controls: { joints: { type: 'pad', label: 'Joint 1 ↔  Joint 2 ↕', keys: 'arrows' } },
  mjcf: bench(`${model.xml}<worldbody><body name="track">${RAILS}</body>${post(A[0] - h, A[1] - h)}${post(B[0] + h, B[1] - h)}</worldbody>`),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    const arm = openArm({ sim, viz }, model);
    arm.speed = 4;
    arm.accel = 60;
    arm.show.axes(0.07);
    arm.show.jacobian(ARROW * FULL);
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    const sum = viz.arrow('player', { scale: ARROW, width: 0.011 }), trail = viz.trail('velocity', { beads: 90, every: 0.08, size: 0.005 });
    const speed = hud.gauge({ label: 'Pen speed', unit: 'cm/s', min: 0, max: 40, color: 'velocity' });
    const end = viz.zone('ball', v(0.032, 0, 0), v(D[0], FRONT, D[1])), there = hold(0.4);
    const pen = sim.geom('pen'), track = sim.body('track');
    const want = arm.goal.slice(), saved = arm.goal.slice(), move = new Vector3();
    let corner = 1, hurt = 0, touches = 0;

    return {
      corner: () => corner,
      /** Stick position that moves the pen by (x, z) m/s: the inverse of the table. For the solution. */
      stick(x: number, z: number) {
        const J = arm.jacobian(), [a, b, c, d] = [J[0], J[1], J[4], J[5]], det = a * d - b * c;
        return { x: (d * x - b * z) / det / FULL, y: (a * z - c * x) / det / FULL };
      },
      step(dt) {
        const { joints } = arm, { x, y } = controls.joints.value;
        hurt = Math.max(0, hurt - dt);
        if (hurt === 0) {
          want[0] = Math.min(joints[0].max, Math.max(joints[0].min, want[0] + x * FULL * dt));
          want[1] = Math.min(joints[1].max, Math.max(joints[1].min, want[1] + y * FULL * dt));
        }
        arm.toJoints(want);
        arm.step();
        const { pos } = arm.tip;
        trail.add(pos, dt);
        if (corner < PATH.length - 1 && Math.hypot(pos.x - PATH[corner][0], pos.z - PATH[corner][1]) < 0.024) {
          corner++;
          saved.set(want);
          sfx('ding');
          viz.pop('Checkpoint', pos, 'goal');
          tell('New direction: the same stick now gives a different motion. Look at the arrows.');
        }
        if (hurt === 0 && sim.touching(pen, track)) {
          touches++;
          hurt = 0.35;
          sfx('thud');
          viz.pop('Bzzt', pos, 'danger');
          want.set(saved);
          arm.place(saved);
          trail.clear();
          if (touches % 3 === 1) tell('Touched! Mix both joints so that the yellow arrow runs along the track.');
        }
      },
      progress: () => {
        const share = there(end.contains(arm.tip.pos));
        end.fill = share;
        return (corner - 1 + share) / (PATH.length - 1);
      },
      frame() {
        arm.frame();
        const { x, y } = controls.joints.value, J = arm.jacobian();
        // The yellow arrow is the table times the two joint speeds.
        move.set(J[0] * x + J[1] * y, 0, J[4] * x + J[5] * y).multiplyScalar(FULL);
        speed.set(move.length() * 100);
        sum.set(arm.tip.pos, move);
        face.mood = hurt > 0 ? 'dizzy' : corner === 3 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const tip = s.sim.site('arm_tip');
    const says = ['To the right: a mix of both joints.', 'Straight up needs another mix.', 'Back to the left: the mix changes again on the way.'];
    for (let i = 1; i < PATH.length; i++) {
      s.say(says[i - 1]);
      const [x, z] = PATH[i];
      for (let n = 0; n < 400; n++) {
        const dx = x - tip.pos.x, dz = z - tip.pos.z, far = Math.hypot(dx, dz);
        if (far < 0.006) break;
        const [px, pz] = PATH[i - 1], along = Math.hypot(x - px, z - pz), ux = (x - px) / along, uz = (z - pz) / along;
        const off = -dx * -uz + -dz * ux; // metres left of the middle line
        const pace = Math.min(0.13, 3 * far);
        yield s.set('joints', s.run.stick(ux * pace + 3 * off * uz, uz * pace - 3 * off * ux));
        yield s.wait(0.04);
      }
      yield s.set('joints', { x: 0, y: 0 });
      yield s.wait(0.5);
    }
    yield s.wait(1);
  },
});
