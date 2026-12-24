import { MathUtils } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const HALF = 0.42, BALL = 0.022; // half length of the beam, radius of the ball, metres
const HIP = 0.4; // height of the beam's shaft
const MAX = 12; // degrees, the most the beam tilts
const SLACK = 0.012, NEED = 1.5; // metres beside the mark, seconds in a row
const MARKS = { right: 0.2, left: -0.2 } as const;
/** Where the ball must rest, and how crooked the robot stands, in degrees. */
const ROUNDS = [{ mark: 'right', lean: 0 }, { mark: 'right', lean: 4 }, { mark: 'left', lean: 4 }] as const;
const FULL_SUM = 9; // degrees, the most that I may add (i_clamp)
const PLATE = 0.17; // half width of the plate under the robot

export default defineChallenge({
  hook: 'A ball on a beam never stops by itself.',
  goal: 'Bring the ball to rest on the green mark. Then on a crooked floor. Then left.',
  why: 'PID runs in nearly every robot: motors, drones, ovens. P pulls, D brakes, I removes what is left.',
  hints: [
    'P alone rolls it back and forth for ever. D pushes against speed: it is the brake.',
    'Crooked floor: P and D let it rest beside the mark. I adds up that error until it is gone.',
    'Try P 0.5, D 0.4 and I 0.3.',
  ],
  camera: { from: [0, -1.75, 0.8], look: [0, 0, 0.3] },
  mat: { size: [1.2, 0.8] },
  controls: {
    p: { type: 'slider', label: 'P: pull now', min: 0, max: 1.5, step: 0.05, value: 0.3, unit: '°/cm', keys: ['KeyQ', 'KeyW'] },
    i: { type: 'slider', label: 'I: past error', min: 0, max: 1, step: 0.05, value: 0, unit: '°/cm·s', keys: ['KeyA', 'KeyD'] },
    d: { type: 'slider', label: 'D: brake', min: 0, max: 1, step: 0.05, value: 0, unit: '°s/cm', keys: ['KeyZ', 'KeyX'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default>
      <default class="wall"><geom condim="1" friction="0" priority="1"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size="${PLATE + 0.02} .13 .012" pos="0 0 .012" material="graphite"/>
      <body name="plate" pos="${PLATE} 0 .034">
        <joint name="lean" axis="0 1 0" armature="2"/>
        <geom class="ghost" type="box" size="${PLATE} .12 .01" pos="${-PLATE} 0 0" mass="1" material="wood"/>
        <body name="robot" pos="${-PLATE} 0 .01">
          <geom class="ghost" type="box" size=".09 .07 .03" pos="0 0 .03" mass="1" material="graphite"/>
          <geom class="ghost" type="box" size=".075 .055 .085" pos="0 0 .16" mass="1" material="shell"/>
          <geom class="ghost" type="box" size=".018 .03 .06" pos="0 .02 .3" mass=".1" material="graphite"/>
          <body name="beam" pos="0 0 ${HIP - 0.044}">
            <joint name="tilt" axis="0 -1 0" range="-20 20" armature=".01"/>
            <geom name="beam" type="box" size="${HALF} .03 .006" mass=".3" friction="1 .005 .0001" solref=".006 1" material="steel"/>
            <geom class="ghost" type="cylinder" size=".02 .036" euler="90 0 0" mass=".05" material="brass"/>
            <geom class="wall" type="box" size="${HALF} .003 .016" pos="0 .029 .02" mass=".02" material="steel"/>
            <geom class="wall" type="box" size="${HALF} .003 .012" pos="0 -.029 .016" mass=".02" material="glass"/>
            ${[-1, 1].map((s) => `<geom type="box" size=".006 .032 .03" pos="${s * HALF} 0 .024" mass=".03" solref=".02 .5" material="rubber"/>`).join('')}
            ${Object.entries(MARKS).map(([name, x]) => `<geom name="${name}" class="ghost" type="box" size="${SLACK} .034 .0035" pos="${x} 0 .004" mass="0" material="goal"/>
              <geom name="${name}Post" class="ghost" type="box" size=".003 .003 .05" pos="${x} .036 .05" mass="0" material="goal"/>`).join('')}
          </body>
        </body>
      </body>
      <body name="ball" pos="-.3 0 ${HIP + 0.006 + BALL}"><freejoint/>
        <geom type="sphere" size="${BALL}" mass=".15" friction="1 .005 .0001" solref=".006 1" material="rose"/>
        <geom class="ghost" type="cylinder" size="${BALL + 0.0004} .003" euler="90 0 0" mass="0" material="graphite"/></body>
    </worldbody>
    <actuator>
      <position name="beam" joint="tilt" kp="40" dampratio="1" ctrlrange="-${MAX} ${MAX}"/>
      <position name="floor" joint="lean" kp="20000" dampratio="1"/>
    </actuator>`),
  start({ sim, controls, viz, hud, ros, hold, tell, sfx }) {
    const ball = sim.body('ball'), beam = sim.body('beam'), tilt = sim.joint('tilt');
    const servo = sim.actuator('beam'), floor = sim.actuator('floor'), lean = sim.joint('lean');
    const arm = v(0, 0, 0), axis = v(0, 0, 0);
    /** Where the ball is along the beam, in metres from the middle. */
    const measure = () => {
      axis.set(1, 0, 0).applyQuaternion(beam.quat);
      return arm.copy(ball.pos).sub(beam.pos).dot(axis);
    };

    // --- /robot: sees the ball, turns the beam ---
    const robot = ros.node('/robot');
    const seen = robot.publisher('/ball/position', 'std_msgs/msg/Float64');
    const states = robot.publisher('/joint_states', 'sensor_msgs/msg/JointState');
    states.msg.name = ['beam_joint'];
    robot.timer(0.01, () => {
      seen.msg.data = measure();
      seen.publish();
      states.msg.position[0] = tilt.pos;
      states.msg.velocity[0] = tilt.vel;
      states.msg.effort[0] = servo.force;
      states.publish();
    });
    robot.subscribe('/beam_controller/commands', 'std_msgs/msg/Float64MultiArray', ({ data }) => { servo.ctrl = data[0]; });

    // --- /beam_controller: PID, with the parameter names of ros2_control ---
    const node = ros.node('/beam_controller'), DT = 0.01;
    const gains = {
      p: node.parameter('p', controls.p.value, { min: 0, max: 1.5, description: 'Degrees for every cm of error' }),
      i: node.parameter('i', controls.i.value, { min: 0, max: 1, description: 'Degrees for every cm of error, each second' }),
      d: node.parameter('d', controls.d.value, { min: 0, max: 1, description: 'Degrees against every cm/s of speed' }),
    };
    const clamp = node.parameter('i_clamp', FULL_SUM, { min: 0, max: FULL_SUM, description: 'The most that I may add, degrees' });
    const out = node.publisher('~/commands', 'std_msgs/msg/Float64MultiArray');
    const goal = node.subscribe('~/reference', 'std_msgs/msg/Float64');
    let pull = 0, sum = 0, brake = 0, last = NaN, speed = 0;
    node.subscribe('/ball/position', 'std_msgs/msg/Float64', ({ data }) => {
      if (!goal.latest) return;
      const error = 100 * (goal.latest.data - data); // cm, positive: the ball must go right
      speed += 0.4 * ((Number.isNaN(last) ? 0 : (100 * (data - last)) / DT) - speed);
      last = data;
      pull = gains.p.value * error;
      brake = -gains.d.value * speed;
      sum = gains.i.value === 0 ? 0 : MathUtils.clamp(sum + gains.i.value * error * DT, -clamp.value, clamp.value);
      // Tilting left (positive joint angle) rolls the ball left, so the sign turns around.
      out.msg.data[0] = -MathUtils.degToRad(MathUtils.clamp(pull + sum + brake, -MAX, MAX));
      out.publish();
    });
    const player = ros.node('/player'), reference = player.publisher('/beam_controller/reference', 'std_msgs/msg/Float64');
    let round = 0;
    const at = () => ROUNDS[Math.min(round, ROUNDS.length - 1)];
    player.timer(0.05, () => {
      reference.msg.data = MARKS[at().mark];
      reference.publish();
    });

    const face = viz.face(sim.body('robot'), v(0, -0.056, 0.18), 0.062);
    const way = viz.arrow('velocity', { scale: 0.35 }), gap = viz.line('signal', { width: 0.004 }), gapLabel = viz.label('');
    const parts = hud.plot({
      label: 'Tilt from', unit: '°', min: -MAX, max: MAX, seconds: 8,
      lines: [{ label: 'P', color: 'signal' }, { label: 'I', color: 'energy' }, { label: 'D', color: 'velocity' }],
    });
    const still = hold(NEED), a = v(0, 0, 0), b = v(0, 0, 0);
    let held = 0, x = -0.3, rolling = 0, beside = 0, shaking = 0;
    const known = { p: controls.p.value, i: controls.i.value, d: controls.d.value };
    return {
      round: () => round,
      step(dt) {
        if (controls.p.value !== known.p) gains.p.set(known.p = controls.p.value);
        if (controls.i.value !== known.i) gains.i.set(known.i = controls.i.value);
        if (controls.d.value !== known.d) gains.d.set(known.d = controls.d.value);
        const { mark, lean: crooked } = at(), leaning = MathUtils.degToRad(crooked);
        floor.ctrl += MathUtils.clamp(leaning - floor.ctrl, -0.1 * dt, 0.1 * dt);
        x = measure();
        parts.push(pull, sum, brake);
        if (round === ROUNDS.length) return;
        const calm = ball.vel.length() < 0.02, error = Math.abs(MARKS[mark] - x), ready = Math.abs(lean.pos - leaning) < 0.01;
        held = still(held < 1 && ready && calm && error < SLACK);
        rolling = calm || controls.d.value > 0.1 ? 0 : rolling + dt;
        beside = ready && calm && error > SLACK && error < 0.15 ? beside + dt : 0;
        if (rolling > 6) {
          tell('P pulls it to the mark, but nothing brakes it there.');
          rolling = -8;
        }
        if (beside > 1.5 && controls.i.value === 0) {
          tell('It rests beside the mark: P only just balances the crooked floor.');
          beside = -8;
        }
        // Much D: the beam flips to and fro at every tremble of the ball.
        shaking += shaking < 0 || (controls.d.value > 0.4 && Math.abs(tilt.vel) > 1.5) ? dt : -Math.min(shaking, 0.2 * dt);
        if (shaking > 1) {
          tell('Too much D: the brake answers every small tremble, and the beam shakes.');
          shaking = -7;
        }
        if (held < 1) return;
        round++;
        sfx('ding');
        viz.pop('Exactly!', ball.pos, 'goal');
        if (round === 1) tell('A crooked floor! The robot does not know.');
        if (round === 2) tell('Same floor, new mark.');
      },
      live(n) {
        n.P = pull;
        n.I = sum;
        n.D = brake;
        n.u = pull + sum + brake;
        n.k_P = controls.p.value;
        n.k_D = controls.d.value;
      },
      progress: () => (round === ROUNDS.length ? 1 : (round + (held < 1 ? held : 0)) / ROUNDS.length),
      frame() {
        const { mark } = at(), error = MARKS[mark] - x;
        for (const name of ['left', 'right'] as const) {
          const color = name === mark ? QUANTITY.goal : 0xb9c1cf;
          viz.tint(name, color, name === mark && held < 1 ? held : 0);
          viz.tint(`${name}Post`, color);
        }
        way.set(a.copy(ball.pos).setY(-0.04), ball.vel);
        axis.set(1, 0, 0).applyQuaternion(beam.quat);
        a.copy(ball.pos);
        a.z += 0.06;
        b.copy(a).addScaledVector(axis, error);
        gap.visible = Math.abs(error) > 0.004;
        if (gap.visible) gap.set(a, b);
        gapLabel.number(Math.abs(100 * error), 'cm off', 1).at(a.lerp(b, 0.5), 0.05);
        face.mood = round === ROUNDS.length || held > 0 ? 'happy' : Math.abs(error) > 0.1 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('P pulls to the mark, and overshoots every time.');
    yield s.wait(4);
    s.say('D pushes against speed: a brake.');
    yield s.all(s.set('d', 0.4, 0.8), s.set('p', 0.5, 0.8));
    yield s.until(() => s.run.round() === 1);
    yield s.wait(3.5);
    s.say('An error stays. I adds it up until it is gone.');
    yield s.set('i', 0.3, 0.8);
    yield s.until(() => s.run.round() === 2, 20);
    s.say('I already knows this floor: same gains.');
    yield s.until(() => s.run.round() === 3, 20);
  },
});
