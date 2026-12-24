import { bench, defineChallenge, v } from '@kit';
import { SHOW, towards } from './l7a-wheels-parts.ts';

const R = 0.075, SIDE = 0.1; // metres: wheel radius, middle to wheel
const EDGE = 1.05, SHIFT = 0.13; // where the floor ends, how far the parcel slides on its shelf
const KP = 25, KD = 2, TORQUE = 6, TOP = 18; // balance gains, N·m of both motors, rad/s where they give none
const SHAKE = 0.008, TICK = 0.005; // noise of the tilt sensor in rad, seconds between two corrections
const STILL = 0.06; // m/s: slower than this counts as standing
const DRAG = 3; // N per m/s
const DEG = 180 / Math.PI;

/** Where to park, and where the parcel sits on the shelf (-1 back, 1 front) on the way there. */
const ROUNDS = [
  { bay: 0.55, shelf: 0, text: '' },
  { bay: -0.55, shelf: 1, text: 'The parcel slides to the front. Upright is not balanced any more!' },
  { bay: 0.1, shelf: -1, text: 'Now it slides to the back. Find the new balance.' },
] as const;

export default defineChallenge({
  hook: 'It always falls. The wheels just roll under it in time.',
  goal: 'Stand still in the green bay for 2 s, three times. The parcel shifts.',
  why: 'Balancing robots need little floor and can be tall. They brake by leaning back, and never stand quite still.',
  simplified: 'The robot is guided so that it only rolls forward and back. Rolling drag is a simple force.',
  hints: ['Lean forward and the wheels chase the fall. Upright, it just rolls on.', 'To brake, lean back early. It stands still when the dot is right above the axle.', 'Parcel in front: about -4° stands still. Parcel at the back: about 4°.'],
  camera: { from: [0, -2.15, 0.85], look: [0, 0, 0.27] },
  mat: { size: [2.2, 0.9] },
  controls: {
    lean: { type: 'slider', label: 'Lean', min: -8, max: 8, step: 0.25, value: 0, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`${SHOW}<worldbody>
    <body name="robot" pos="-.55 0 ${R}">
      <joint name="x" type="slide" axis="1 0 0"/><joint name="z" type="slide" axis="0 0 1"/><joint name="pitch" axis="0 1 0"/>
      <geom type="box" size=".05 .075 .1" pos="0 0 .12" mass="1.6" contype="0" conaffinity="0" material="shell"/>
      <geom class="show" type="box" size=".035 .05 .055" pos="0 0 .27" material="graphite"/>
      <geom type="box" size=".18 .07 .008" pos="0 0 .33" mass=".3" contype="0" conaffinity="0" material="mint"/>
      <body name="head" pos="0 0 .5"><geom type="box" size=".05 .05 .04" mass=".3" contype="0" conaffinity="0" material="shell"/>
        <geom class="show" type="capsule" size=".008" fromto="0 .055 -.16 0 .055 0" material="steel"/></body>
      <body name="parcel" pos="0 0 .378"><joint name="parcel" type="slide" axis="1 0 0"/>
        <geom type="box" size=".045 .045 .04" mass=".35" contype="0" conaffinity="0" material="wood"/>
        <geom class="show" type="box" size=".046 .012 .041" material="rose"/></body>
      ${[1, -1].map((s) => `<body name="wheel${s}" pos="0 ${s * SIDE} 0"><joint name="wheel${s}" axis="0 1 0" armature=".001" damping=".001"/>
        <geom type="cylinder" size="${R} .004" euler="90 0 0" mass=".2" friction="1.2 .005 .0001" priority="1" solref=".01 1" material="rubber"/>
        <geom class="show" type="cylinder" size="${R * 0.99} .016" euler="90 0 0" material="rubber"/>
        <geom class="show" type="cylinder" size="${R * 0.68} .018" euler="90 0 0" material="steel"/>
        ${[0, 60, 120].map((a) => `<geom class="show" type="box" size="${R * 0.66} .0195 .006" euler="0 ${a} 0" material="graphite"/>`).join('')}</body>`).join('')}
    </body>
    <geom type="box" size=".02 .3 .012" pos="${EDGE + 0.02} 0 .012" material="rose" contype="0" conaffinity="0"/>
    <geom type="box" size=".02 .3 .012" pos="${-EDGE - 0.02} 0 .012" material="rose" contype="0" conaffinity="0"/>
  </worldbody>
  <actuator>
    <motor name="motor1" joint="wheel1"/><motor name="motor-1" joint="wheel-1"/>
    <position name="shelf" joint="parcel" kp="400" dampratio="1"/>
  </actuator>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx, hold }) {
    const robot = sim.body('robot'), pitch = sim.joint('pitch'), wheel = sim.joint('wheel1');
    const motors = [sim.actuator('motor1'), sim.actuator('motor-1')], shelf = sim.actuator('shelf');
    const face = viz.face(sim.body('head'), v(0, -0.052, 0), 0.05);
    const zone = viz.zone('box', v(0.15, 0.16, 0.012), v(ROUNDS[0].bay, 0, 0.012)), parked = hold(2);
    const dot = viz.com(), plumb = viz.line('signal', { width: 0.004 });
    const push = viz.arrow('force', { scale: 0.03 }), speed = viz.arrow('velocity', { scale: 0.35 });
    const plot = hud.plot({ label: 'Dot ahead of the axle', unit: 'cm', min: -3, max: 3, seconds: 6, lines: [{ label: 'Dot', color: 'signal' }] });
    const at = v(0, 0, 0), com = v(0, 0, 0), arrow = v(0, 0, 0), drag = v(0, 0, 0), foot = v(0, -0.13, 0);
    let ref = 0, tick = 0, torque = 0, turn = 0, held = 0, over = false, warned = 0, pace = 0;
    const stood = [0, 0, 0]; // degrees at which it stood still in each bay
    return {
      turn: () => turn,
      /** Metres from the axle to a point right below the centre of mass. */
      ahead: () => sim.com([robot], com).x - robot.pos.x,
      step(dt) {
        ref = towards(ref, controls.lean.value / DEG, 0.25 * dt);
        const { shelf: side } = ROUNDS[Math.min(turn, ROUNDS.length - 1)];
        shelf.ctrl = towards(shelf.ctrl, side * SHIFT, 0.05 * dt);
        if ((tick -= dt) <= 0) {
          tick += TICK;
          const felt = pitch.pos + SHAKE * (rng.next() + rng.next() - 1);
          torque = KP * (felt - ref) + KD * pitch.vel;
        }
        // The faster the motors turn, the less torque is left.
        const left = TORQUE * Math.max(0, 1 - Math.max(0, wheel.vel * Math.sign(torque)) / TOP);
        const given = over ? 0 : Math.max(-left, Math.min(left, torque));
        for (const motor of motors) motor.ctrl = given / 2;
        robot.push(drag.set(-DRAG * robot.vel.x, 0, 0), robot.pos);
        const { x } = robot.pos;
        plot.push((sim.com([robot], com).x - x) * 100);
        if ((warned -= dt) <= 0 && Math.abs(wheel.vel) > 0.65 * TOP) {
          warned = 4;
          tell('Very fast! Near top speed the wheels cannot catch the fall. Lean the other way.');
        }
        if (turn === ROUNDS.length || over) return;
        const why = Math.abs(pitch.pos) > 0.6 ? 'It fell over: the wheels could not roll fast enough to get under it.'
          : Math.abs(x) > EDGE ? 'It rolled off. Lean against the motion earlier to brake.' : '';
        if (why) {
          over = true;
          fail(why);
          return;
        }
        pace += (robot.vel.x - pace) * Math.min(1, dt / 0.3);
        held = parked(Math.abs(x - zone.pos.x) < 0.15 && Math.abs(pace) < STILL);
        if (held < 1) return;
        viz.pop('Parked!', at.copy(robot.pos).setZ(0.65), 'goal');
        sfx('ding');
        stood[turn] = pitch.pos * DEG;
        turn++;
        held = 0;
        parked(false);
        if (turn === ROUNDS.length) return;
        zone.pos.x = ROUNDS[turn].bay;
        tell(ROUNDS[turn].text);
      },
      live(n) {
        sim.com([robot], com);
        n.g = 9.81;
        n.d = com.x - robot.pos.x;
        n.H = com.z;
        n.a = (n.g * n.d) / n.H;
        n.front = stood[1];
        n.back = stood[2];
      },
      progress: () => Math.min(1, (turn + held) / ROUNDS.length),
      frame() {
        const { x, y, z } = robot.pos;
        sim.com([robot], com);
        com.y = -0.13;
        const off = com.x - x;
        dot.set(com, 0, Math.abs(off) < 0.006);
        plumb.set(foot.set(x, -0.13, 0.005), at.set(x, -0.13, com.z + 0.06));
        push.set(at.set(x, y - 0.13, 0.02), arrow.set((motors[0].ctrl * 2) / R, 0, 0));
        speed.set(at.set(x, y - 0.06, z + 0.6), arrow.set(robot.vel.x, 0, 0));
        zone.visible = turn < ROUNDS.length;
        zone.fill = held;
        face.mood = over || Math.abs(pitch.pos) > 0.3 ? 'dizzy' : held > 0 || turn === ROUNDS.length ? 'happy' : Math.abs(robot.vel.x) > 0.8 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const robot = s.sim.body('robot'), { run } = s;
    const lines = ['Lean forward: it falls, and the wheels chase it. Lean back to brake.', 'Load in front: lean back until the dot is above the axle.', 'Load at the back: lean forward to stand still.'];
    for (let round = 0; round < ROUNDS.length; round++) {
      s.say(lines[round]);
      while (run.turn() === round) {
        // The lean that keeps the dot above the axle, plus a little towards the bay, less to brake.
        const { bay } = ROUNDS[round], shelf = s.sim.joint('parcel').pos / SHIFT;
        const want = Math.max(-2.5, Math.min(2.5, 5 * (bay - robot.pos.x) - 6 * robot.vel.x));
        yield s.set('lean', want - 4 * shelf, 0.08);
      }
    }
  },
});
