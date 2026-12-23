import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';

const FRONT = -0.085; // y of the track, in front of the arm
/** The middle of the track, corner by corner: [x, z] in metres. */
const PATH = [[0, 0.24], [0.36, 0.24], [0.36, 0.62], [0.06, 0.62]] as const;
const HALF = 0.041; // half the width of the track
const FULL = 0.55; // rad/s at full stick
const ARROW = 0.7; // metres drawn per m/s, the same for both joints and for their sum
const WEIGHT = 1.5, PULL = WEIGHT * 9.81; // kg, and N at the pen
const LIMIT = 0.46 * PULL; // N·m: a motor holds the weight up to 46 cm away, sideways, from its joint
const AWAY = 6; // metres towards the viewer: behind the camera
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
  goal: 'Guide the pen through the track, then lift the weight to the green ball.',
  why: 'The same table turns hand speed into joint speeds, and a push at the hand into the torque each motor feels.',
  hints: ['Arrow 1 is where joint 1 alone moves the pen, arrow 2 joint 2. The stick mixes them.', 'The arrows turn as the arm moves. After each corner, find the new mix.', 'A long arrow is fast but weak: fold joint 2 first, then lift the weight with joint 1.'],
  simplified: 'A loaded motor slows down and stops at its limit by a simple rule. The arm and the hanging weight are simulated.',
  camera: { from: [0.05, -1.55, 0.64], look: [0.06, 0, 0.42] },
  mat: { size: [1.15, 0.6] },
  controls: { joints: { type: 'pad', label: 'Joint 1 ↔  Joint 2 ↕', keys: 'arrows' } },
  mjcf: bench(`${model.xml}<worldbody><body name="track" mocap="true">${RAILS}${post(A[0] - h, A[1] - h)}${post(B[0] + h, B[1] - h)}</body>
    <body name="stand" mocap="true" pos="0 ${-AWAY} 0">
      <geom type="box" size=".05 .05 .008" pos="${B[0] + 0.11} ${FRONT} .008" material="graphite" contype="0" conaffinity="0"/>
      <geom type="capsule" size=".007" fromto="${B[0] + 0.11} ${FRONT} .01 ${B[0] + 0.11} ${FRONT} ${B[1]}" material="graphite" contype="0" conaffinity="0"/>
      <geom type="capsule" size=".005" fromto="${B[0] + 0.11} ${FRONT} ${B[1]} ${B[0] + 0.02} ${FRONT} ${B[1]}" material="graphite" contype="0" conaffinity="0"/>
    </body>
    <body name="hook" pos="${B[0]} ${FRONT - AWAY} ${B[1]}"><freejoint/>
      <geom type="sphere" size=".016" mass=".05" material="player" contype="0" conaffinity="0"/>
      <body name="weight"><joint axis="0 1 0" damping=".004"/>
        <geom type="capsule" size=".004" fromto="0 0 0 0 0 -.04" mass=".01" material="steel" contype="0" conaffinity="0"/>
        <geom type="cylinder" size=".034 .026" pos="0 0 -.06" mass="${WEIGHT - 0.06}" material="iron" contype="0" conaffinity="0"/>
      </body></body></worldbody>
    <equality><weld name="hang" body1="stand" body2="hook"/><weld name="carry" body1="arm_link2" body2="hook" active="false" solref=".005 1"/></equality>`),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    const arm = openArm({ sim, viz }, model);
    arm.speed = 4;
    arm.accel = 60;
    arm.show.axes(0.07);
    arm.show.jacobian(ARROW * FULL);
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    const sum = viz.arrow('player', { scale: ARROW, width: 0.011 }), trail = viz.trail('velocity', { beads: 90, every: 0.08, size: 0.005 });
    const loads = [1, 2].map((i) => hud.gauge({ label: `Motor ${i} load`, unit: '%', min: 0, max: 100, color: 'torque', digits: 0 }));
    const twists = [0, 1].map(() => viz.twist('torque', { full: LIMIT, radius: 0.075 })), pull = viz.arrow('force', { scale: 0.008 }), down = v(0, 0, -PULL), twist = new Vector3();
    const stand = sim.body('stand'), hook = sim.body('hook'), hang = sim.equality('hang'), carry = sim.equality('carry'), far = v(0, -AWAY, 0), home = v(0, 0, 0);
    const pivots = [sim.body('arm_shoulder'), sim.body('arm_link2')], load = [0, 0];
    const end = viz.zone('ball', v(0.032, 0, 0), v(D[0], FRONT, D[1])), there = hold(0.4);
    // Wide enough that folding a little too far or too short still brings the weight there.
    const shelf = viz.zone('ball', v(0.05, 0, 0), v(D[0], FRONT, D[1]));
    shelf.visible = false;
    const pen = sim.geom('pen'), track = sim.body('track');
    const want = arm.goal.slice(), saved = arm.goal.slice(), move = new Vector3(), at = new Vector3();
    let hooked = 0; // the up part of arrow 1 when the pen took the weight
    let share = 0;
    let corner = 1, hurt = 0, touches = 0, stuck = 0, warned = false;

    return {
      /** 1 to 3: on this side of the track. 4: on the way to the weight. 5: carrying it. 6: done. */
      corner: () => corner,
      /** Stick position that moves the pen by (x, z) m/s: the inverse of the table. For the solution. */
      stick(x: number, z: number) {
        const J = arm.jacobian(), [a, b, c, d] = [J[0], J[1], J[4], J[5]], det = a * d - b * c;
        return { x: (d * x - b * z) / det / FULL, y: (a * z - c * x) / det / FULL };
      },
      step(dt) {
        const { joints } = arm, { x, y } = controls.joints.value;
        hurt = Math.max(0, hurt - dt);
        const J = arm.jacobian();
        let stalled = -1;
        for (let i = 0; i < 2; i++) {
          // The same table, read the other way: the torque of a joint is the pull times the up-down part of its arrow.
          load[i] = corner === 5 ? (J[4 + i] * PULL) / LIMIT : 0;
          const ask = i === 0 ? x : y, share = Math.abs(load[i]), lifts = ask * load[i] > 0;
          const pace = lifts ? Math.max(0, Math.min(1, 2.5 * (1 - share))) : 1;
          if (lifts && share >= 1 && Math.abs(ask) > 0.3) stalled = i;
          if (hurt === 0) want[i] = Math.min(joints[i].max, Math.max(joints[i].min, want[i] + ask * pace * FULL * dt));
        }
        stuck = stalled < 0 ? 0 : stuck + dt;
        if (stuck > 0.4 && !warned) {
          warned = true;
          sfx('thud');
          viz.pop('Too heavy here', pivots[stalled].pos, 'danger');
          tell(`Motor ${stalled + 1} is stuck: a long arrow is fast, but the weight pulls on it just as hard.`);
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
        share = there(corner === 4 ? Math.hypot(pos.x - B[0], pos.z - B[1]) < 0.03 : corner === 3 ? end.contains(pos) : corner === 5 && shelf.contains(pos));
        if (share === 1) {
          corner++;
          sfx('ding');
          if (corner === 4) {
            stand.place(home);
            hook.place(at.set(B[0], FRONT, B[1]));
            end.pos.copy(at);
            track.place(far);
            trail.clear();
            tell('No more rails. Fetch the weight with the pen.');
          } else if (corner === 5) {
            hang.active = false;
            carry.active = true;
            hooked = J[4];
            arm.payload = WEIGHT;
            end.visible = false;
            shelf.visible = true;
            tell('Now lift it to the green ball. Watch the motors.');
          }
        }
        if (corner < 4 && hurt === 0 && sim.touching(pen, track)) {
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
      progress: () => (corner === 6 ? 1 : (corner - 1 + 0.9 * share) / 5),
      live(n) {
        const { x, y } = controls.joints.value, J = arm.jacobian();
        n.c = J[4];
        n.d = J[5];
        n.w_1 = FULL * x;
        n.w_2 = FULL * y;
        n.v_x = J[0] * n.w_1 + J[1] * n.w_2;
        n.v_z = n.c * n.w_1 + n.d * n.w_2;
        n.carries = corner === 5 ? 1 : 0;
        n.T = J[4] * PULL;
        n.most = LIMIT;
        n.c0 = hooked;
        n.T0 = hooked * PULL;
      },
      frame() {
        arm.frame();
        const { x, y } = controls.joints.value, J = arm.jacobian();
        // The yellow arrow is the table times the two joint speeds.
        move.set(J[0] * x + J[1] * y, 0, J[4] * x + J[5] * y).multiplyScalar(FULL);
        sum.set(arm.tip.pos, move);
        end.fill = shelf.fill = share;
        pull.visible = corner === 5;
        if (corner === 5) pull.set(arm.tip.pos, down);
        for (let i = 0; i < 2; i++) {
          loads[i].set(100 * Math.min(1, Math.abs(load[i])));
          twists[i].set(at.copy(pivots[i].pos).setY(FRONT), twist.set(0, load[i] * LIMIT, 0));
        }
        face.mood = hurt > 0 || stuck > 0 ? 'dizzy' : corner === 6 ? 'happy' : 'calm';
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
    s.say('Now fetch the weight.');
    const go = function* (x: number, z: number, near: number) {
      for (let n = 0; n < 400; n++) {
        const dx = x - tip.pos.x, dz = z - tip.pos.z, far = Math.hypot(dx, dz), pace = Math.min(0.2, 3 * far) / far;
        if (far < near) break;
        yield s.set('joints', s.run.stick(dx * pace, dz * pace));
        yield s.wait(0.04);
      }
      yield s.set('joints', { x: 0, y: 0 });
    };
    yield* go(0.2, 0.42, 0.03);
    yield* go(B[0], B[1], 0.008);
    yield s.until(() => s.run.corner() === 5);
    s.say('Arrow 1 is long here, so motor 1 has no strength left.');
    yield s.set('joints', { x: 1, y: 0 });
    yield s.wait(1.5);
    s.say('Fold the arm: a shorter arrow is slower, but stronger.');
    const reach = Math.hypot(D[0] - SHOULDER[0], D[1] - SHOULDER[1]);
    yield s.set('joints', { x: 0, y: -1 });
    yield s.until(() => Math.hypot(tip.pos.x - SHOULDER[0], tip.pos.z - SHOULDER[1]) < reach);
    s.say('Now motor 1 can lift it.');
    yield s.set('joints', { x: 1, y: 0 });
    yield s.until(() => tip.pos.z > D[1] - 0.1);
    yield* go(D[0], D[1], 0.01);
    yield s.until(() => s.run.corner() === 6);
  },
});
