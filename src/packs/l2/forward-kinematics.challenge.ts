import { CylinderGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';

const RAD = Math.PI / 180;
/** Where the floor of the bowl stands, first low, then high. It goes round the arm, or the tray would scoop the ball out. */
const LOW = v(0.42, 0, 0.1), WAY = [LOW, v(0.57, 0, 0.1), v(0.57, 0, 0.47), v(0.28, 0, 0.47)];
/** From the bowl to the place where the level tray must stop before it pours, or any wild throw could win. */
const ABOVE = v(-0.06, 0, 0.21);
const HOME = [100, -95, -5];
const BALL = 0.018;
const PACE = 1.3; // rad/s of the joint that has the longest way

// In the frame of the mount, z points out of the arm and x points up when the tray is level.
const tray = {
  body: `<geom type="box" size=".004 .042 .05" pos="-.012 0 .05" mass=".05" material="sky"/>
    <geom type="box" size=".02 .004 .05" pos=".008 .042 .05" mass=".01" material="glass"/>
    <geom type="box" size=".02 .004 .05" pos=".008 -.042 .05" mass=".01" material="glass"/>
    <geom type="box" size=".03 .042 .004" pos=".018 0 .004" mass=".02" material="sky"/>
    <geom type="box" size=".0025 .042 .004" pos="-.006 0 .096" mass=".01" material="sky"/>`,
  tip: [0, 0, 0.05] as const,
};
const model = planarArm({ links: [0.3, 0.26, 0.08], pos: [-0.25, 0, 0], home: HOME, limits: [[-20, 170], [-150, 60], [-120, 120]], tool: tray });

const wall = (x: number, y: number, sx: number, sy: number) => `<geom type="box" size="${sx} ${sy} .035" pos="${x} ${y} .035" material="mint"/>`;
const ball = (i: number) => `<body name="ball${i}" pos="${-0.52 + 0.06 * i} -.12 ${BALL}"><freejoint/>
  <geom type="sphere" size="${BALL}" mass=".03" condim="6" friction="1 .005 .0006" contype="1" conaffinity="7" material="brass"/></body>`;

export default defineChallenge({
  hook: 'You set three angles. Where does the hand end up?',
  goal: 'Plan and Move the level tray into the green ball, then tip it. Twice.',
  why: 'A robot has no eyes in its hand. It works out where the hand is from its joint angles, a thousand times a second.',
  hints: ['The green arm shows where your three angles put the hand.', 'The tray angle is the sum of the three. Keep it near 0 while the ball rides.',
    'Tray in the green ball, sum near 0: press Move. Then turn only the wrist down, and Move.'],
  simplified: 'While the bowl moves to its new place, the ball inside is simply carried along. All else is simulated.',
  camera: { from: [0.12, -1.75, 0.75], look: [0.08, 0, 0.42] },
  mat: { size: [1.2, 0.6] },
  controls: {
    shoulder: { type: 'slider', label: 'Shoulder', min: -20, max: 170, value: HOME[0], step: 1, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    elbow: { type: 'slider', label: 'Elbow', min: -150, max: 60, value: HOME[1], step: 1, unit: '°', keys: ['ArrowDown', 'ArrowUp'] },
    wrist: { type: 'slider', label: 'Wrist', min: -120, max: 120, value: HOME[2], step: 1, unit: '°', keys: ['KeyQ', 'KeyE'] },
    move: { type: 'tap', label: 'Move', key: 'Space' },
  },
  // The bowl touches only the balls (bit 4), so that it can slide past the arm.
  mjcf: bench(`${model.xml}<worldbody>
    <body name="bowl" mocap="true" pos="${LOW.x} 0 ${LOW.z}">
      <geom type="box" size=".07 .07 .004" material="mint"/>
      ${wall(-0.07, 0, 0.004, 0.07)}${wall(0.07, 0, 0.004, 0.07)}${wall(0, 0.07, 0.07, 0.004)}${wall(0, -0.07, 0.07, 0.004)}
    </body>
    ${ball(0)}${ball(1)}
  </worldbody>`).replaceAll('material="mint"/>', 'material="mint" contype="4" conaffinity="4"/>'),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    const arm = openArm({ sim, viz }, model);
    arm.speed = 8;
    arm.accel = 80;
    arm.show.axes(0.075);
    const ghost = arm.show.ghost(), planned = viz.label('', 'goal');
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.04), bowlFace = viz.face(sim.body('bowl'), v(0, -0.078, 0.035), 0.04);
    const angle = hud.gauge({ label: 'Planned tray angle = sum', unit: '°', min: -90, max: 90, color: 'signal', goal: [-15, 15] });
    const park = viz.zone('ball', v(0.05, 0, 0), v(0, 0, 0));
    const bowl = sim.body('bowl'), balls = [sim.body('ball0'), sim.body('ball1')], floor = sim.geom('floor');
    const post = viz.add(new Mesh(new CylinderGeometry(0.018, 0.018, 1, 24).rotateX(Math.PI / 2).translate(0, 0, 0.5), new MeshStandardMaterial({ color: 0x343b52, roughness: 0.45 })));
    post.castShadow = true;
    const plan = new Float64Array(3), from = arm.goal.slice(), to = arm.goal.slice(), q = arm.goal.slice();
    const at = new Vector3(), stand = new Vector3().copy(LOW as Vector3), lying = new Vector3(), inside = hold(0.4), settled = hold(0.3);
    const level = arm.goal.slice(); // the angles that brought the last ball to the green zone
    let poured = 0; // the tray angle that tipped it out
    let leg = 0, way = 1, seconds = 1, turn = 0, riding = false, parked = false, text = '';

    const tilt = () => arm.joints[0].pos + arm.joints[1].pos + arm.joints[2].pos;
    return {
      riding: () => riding && way >= 1,
      turn: () => turn,
      step(dt) {
        plan[0] = controls.shoulder.value * RAD;
        plan[1] = controls.elbow.value * RAD;
        plan[2] = controls.wrist.value * RAD;
        if (controls.move.value) {
          // All joints start and stop together, so the sum of the angles changes evenly on the way.
          let far = 0;
          for (let i = 0; i < 3; i++) {
            from[i] = q[i];
            to[i] = plan[i];
            far = Math.max(far, Math.abs(to[i] - from[i]));
          }
          way = 0;
          seconds = Math.max(0.3, (1.5 * far) / PACE);
        }
        way = Math.min(1, way + dt / seconds);
        const k = way * way * (3 - 2 * way);
        for (let i = 0; i < 3; i++) q[i] = from[i] + (to[i] - from[i]) * k;
        arm.toJoints(q);
        arm.step();

        const goal = WAY[leg];
        const dx = goal.x - stand.x, dz = goal.z - stand.z, left = Math.hypot(dx, dz);
        if (left > 1e-6) {
          const go = Math.min(1, (0.35 * dt) / left);
          stand.x += dx * go;
          stand.z += dz * go;
        }
        else if (turn > 0 && leg < WAY.length - 1) leg++;
        bowl.place(stand);
        park.pos.copy(stand).add(ABOVE as Vector3);
        if (turn > 0 && (left > 1e-6 || leg < WAY.length - 1)) balls[0].place(at.copy(stand).add(lying)); // a moving bowl would shake it out
        if (turn === balls.length) return;

        const body = balls[turn], { pos } = body;
        if (!riding) {
          // The next ball drops onto a level tray at rest.
          if (settled(way === 1 && Math.abs(tilt()) < 12 * RAD) === 1) {
            at.copy(arm.tip.pos);
            at.z += BALL + 0.012;
            body.place(at);
            viz.puff(at, undefined, { count: 5 });
            sfx('pop');
            riding = true;
            parked = false;
          }
          return;
        }
        if (!parked && way === 1 && Math.abs(tilt()) < 12 * RAD && park.contains(arm.tip.pos)) {
          parked = true;
          level.set(q);
          sfx('tap');
          viz.pop('Parked', park.pos, 'goal');
        }
        const caught = Math.abs(pos.x - stand.x) < 0.07 && Math.abs(pos.y) < 0.07 && pos.z > stand.z && pos.z < stand.z + 0.07;
        const landed = inside(caught) === 1;
        if (landed && !parked) {
          riding = false;
          sfx('thud');
          tell('A lucky throw does not count. First park the level tray in the green ball.');
        } else if (landed) {
          if (turn === 0) lying.copy(pos).sub(stand);
          turn++;
          poured = tilt();
          riding = false;
          sfx('ding');
          viz.pop('In!', stand, 'goal');
          if (turn < balls.length) tell('Now the bowl goes up. Level the tray to get the next ball.');
        } else if (sim.touching(body, floor)) {
          riding = false;
          sfx('thud');
          tell('Spilled! The three angles add up to the tray angle. Level it for a new ball.');
        }
      },
      progress: () => turn / balls.length,
      live(n) {
        n.a = plan[0];
        n.b = plan[1];
        n.c = plan[2];
        n.s = plan[0] + plan[1] + plan[2];
        n.riding = riding ? 1 : 0;
        n.a1 = Math.round(level[0] / RAD);
        n.b1 = Math.round(level[1] / RAD);
        n.c1 = Math.round(level[2] / RAD);
        n.s1 = n.a1 + n.b1 + n.c1;
        n.poured = poured / RAD;
      },
      frame() {
        arm.frame();
        const sum = Math.round((plan[0] + plan[1] + plan[2]) / RAD);
        angle.set(sum);
        arm.handAt(plan, at);
        const next = `x ${Math.round(at.x * 100)}  z ${Math.round(at.z * 100)} cm`;
        if (next !== text) planned.text = text = next;
        planned.at(at, 0.1);
        ghost.pose(plan);
        planned.visible = ghost.visible && Math.abs(plan[0] - q[0]) + Math.abs(plan[1] - q[1]) + Math.abs(plan[2] - q[2]) > 0.03;
        post.position.x = stand.x;
        post.scale.z = stand.z;
        face.mood = turn === 2 ? 'happy' : riding && Math.abs(tilt()) > 0.35 ? 'worried' : 'calm';
        bowlFace.mood = turn > 0 ? 'happy' : 'calm';
        park.visible = turn < balls.length;
        park.fill = riding && parked ? 1 : 0;
      },
    };
  },
  *solution(s) {
    const go = function* (shoulder: number, elbow: number, wrist: number) {
      yield s.all(s.set('shoulder', shoulder, 1.2), s.set('elbow', elbow, 1.2), s.set('wrist', wrist, 1.2));
      yield s.wait(0.4);
      yield s.tap('move');
      yield s.wait(0.2);
    };
    yield s.until(() => s.run.riding());
    for (const [i, x, z] of [[0, 0.23, 0.31], [1, 0.09, 0.68]] as const) {
      // The two angles that put the wrist there; the third makes the sum 0.
      const dx = x + 0.25, dz = z - 0.4, d2 = dx * dx + dz * dz;
      const elbow = -Math.acos((d2 - 0.3 ** 2 - 0.26 ** 2) / (2 * 0.3 * 0.26)), shoulder = Math.atan2(dz, dx) - Math.atan2(0.26 * Math.sin(elbow), 0.3 + 0.26 * Math.cos(elbow));
      const a = Math.round(shoulder / RAD), b = Math.round(elbow / RAD);
      s.say(i === 0 ? 'Three angles that add up to 0: the tray stays level.' : 'A higher bowl needs three new angles. Again they add up to 0.');
      yield* go(a, b, -a - b);
      yield s.wait(2);
      s.say('Now only the wrist: the hand tips, the rest stays.');
      yield* go(a, b, -a - b - 65);
      yield s.until(() => s.run.turn() > i);
      if (i === 1) return;
      s.say('Back to level for the next ball.');
      yield* go(HOME[0], HOME[1], HOME[2]);
      yield s.until(() => s.run.riding());
    }
  },
});
