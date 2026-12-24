import { MathUtils } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const HALF = 0.42, BALL = 0.022; // half length of the beam, radius of the ball, metres
const HIP = 0.4; // height of the beam's shaft
const MAX = 12; // degrees, the most the beam tilts
const SLACK = 0.012, NEED = 1.5; // metres beside the mark, seconds in a row
const MARKS = { right: 0.2, left: -0.2 } as const;
/** Where the ball must be, how crooked the robot stands in degrees, and what makes it hard. */
const ROUNDS = [{ mark: 'right', lean: 0 }, { mark: 'right', lean: 4 }, { mark: 'left', lean: 4, gusts: true }, { mark: 'left', lean: 4, fog: true }] as const;
const YARD = 0.055, STAY = 8; // in gusts: metres beside the mark, and seconds in a row
const EVERY = 1.6, BLOW = 0.15, GUST = 0.28; // seconds from gust to gust, how long one lasts, and its newtons
const HAZE = 0.3; // cm, how far the camera guesses beside the ball in fog
const QUIET = 0.21, LONG = 3; // in fog: rad/s, more is a shaking beam, and seconds in a row
const FULL_SUM = 9; // degrees, the most that I may add (i_clamp)
const PLATE = 0.17; // half width of the plate under the robot

export default defineChallenge({
  hook: 'A ball on a beam never stops by itself.',
  goal: 'Rest the ball on the mark: flat floor, crooked floor, in gusts, then in fog.',
  why: 'PID runs in nearly every robot: motors, drones, ovens. P pulls, D brakes, I removes what is left.',
  hints: [
    'D is the brake. I adds up the error that a crooked floor leaves, until it is gone.',
    'Gusts need a strong brake. In fog, D takes the trembling of the camera for speed.',
    'P 0.5 and I 0.3 all the time. D 0.4 first, 0.6 in gusts, 0.15 in fog.',
  ],
  camera: { from: [0, -1.4, 0.66], look: [0, 0, 0.29] },
  mat: { size: [1.1, 0.7] },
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
            <geom name="yard" class="ghost" type="box" size="${YARD} .0325 .002" pos="${MARKS.left} 0 .0045" mass="0" material="steel"/>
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
  start({ sim, controls, viz, hud, ros, rng, hold, tell, sfx }) {
    const ball = sim.body('ball'), beam = sim.body('beam'), tilt = sim.joint('tilt');
    const servo = sim.actuator('beam'), floor = sim.actuator('floor'), lean = sim.joint('lean');
    const arm = v(0, 0, 0), axis = v(0, 0, 0);
    /** Where the ball is along the beam, in metres from the middle. */
    const measure = () => {
      axis.set(1, 0, 0).applyQuaternion(beam.quat);
      return arm.copy(ball.pos).sub(beam.pos).dot(axis);
    };

    let fog = 0, sight = -0.3; // how thick it is, 0 to 1, and where the camera sees the ball

    // --- /robot: sees the ball, turns the beam ---
    const robot = ros.node('/robot');
    const seen = robot.publisher('/ball/position', 'std_msgs/msg/Float64');
    const states = robot.publisher('/joint_states', 'sensor_msgs/msg/JointState');
    states.msg.name = ['beam_joint'];
    robot.timer(0.01, () => {
      seen.msg.data = sight = measure() + rng.gauss(0, (fog * HAZE) / 100);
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
    const at: () => { mark: keyof typeof MARKS; lean: number; gusts?: boolean; fog?: boolean } = () => ROUNDS[Math.min(round, ROUNDS.length - 1)];
    player.timer(0.05, () => {
      reference.msg.data = MARKS[at().mark];
      reference.publish();
    });

    const face = viz.face(sim.body('robot'), v(0, -0.056, 0.18), 0.062);
    const way = viz.arrow('velocity', { scale: 0.35 }), blow = viz.arrow('force', { scale: 0.25 }), gap = viz.line('signal', { width: 0.004 }), gapLabel = viz.label('');
    const parts = hud.plot({
      label: 'Tilt from', unit: '°', min: -MAX, max: MAX, seconds: 8,
      lines: [{ label: 'P', color: 'signal' }, { label: 'I', color: 'energy' }, { label: 'D', color: 'velocity' }],
    });
    const still = hold(NEED), quiet = hold(LONG), a = v(0, 0, 0), b = v(0, 0, 0), wind = v(0, 0, 0), cloud = v(0, 0, 0);
    let held = 0, x = -0.3, rolling = 0, beside = 0, shaking = 0;
    let shake = 0, gust = 0, side = 1, stayed = 0, puff = 0, first = 0, blown = 0; // smoothed speed of the beam, seconds to the end of a gust, its way, seconds in the yard
    const brakes = { gusts: 0, fog: 0 };
    const known = { p: controls.p.value, i: controls.i.value, d: controls.d.value };
    return {
      round: () => round,
      step(dt) {
        if (controls.p.value !== known.p) gains.p.set(known.p = controls.p.value);
        if (controls.i.value !== known.i) gains.i.set(known.i = controls.i.value);
        if (controls.d.value !== known.d) gains.d.set(known.d = controls.d.value);
        const { mark, lean: crooked, gusts, fog: foggy } = at(), leaning = MathUtils.degToRad(crooked);
        floor.ctrl += MathUtils.clamp(leaning - floor.ctrl, -0.1 * dt, 0.1 * dt);
        x = measure();
        parts.push(pull, sum, brake);
        shake += (Math.abs(tilt.vel) - shake) * (dt / 0.8);
        fog += MathUtils.clamp((foggy ? 1 : 0) - fog, -dt, dt);
        puff -= dt;
        if (fog > 0 && puff < 0) {
          puff = 0.12;
          viz.puff(cloud.set(rng.range(-HALF, HALF), rng.range(-0.1, 0.05), HIP + rng.range(0, 0.14)), undefined, { size: 0.05, spread: 0.12 });
        }
        if (round === ROUNDS.length) return;
        const calm = ball.vel.length() < 0.02, error = Math.abs(MARKS[mark] - x), ready = Math.abs(lean.pos - leaning) < 0.01;
        if (gusts) {
          // A gust takes hold only once the ball is there for the first time.
          first = first || (ready && error < SLACK * 2 && calm) ? first + dt : 0;
          stayed = first > 0 && error < YARD ? stayed + dt : 0;
          if (first > 0 && (gust -= dt) < BLOW - EVERY) {
            gust = BLOW;
            side = rng.next() < 0.5 ? -1 : 1;
            sfx('whoosh', 0.6);
          }
          if (gust > 0) {
            ball.push(wind.copy(axis).multiplyScalar(side * GUST));
            if (puff < 0) {
              puff = 0.03;
              viz.puff(cloud.copy(ball.pos).addScaledVector(axis, -side * 0.16), a.copy(axis).multiplyScalar(side * 1.6), { size: 0.018, spread: 0.1 });
            }
          }
          held = Math.min(1, stayed / STAY);
        } else held = foggy ? quiet(fog === 1 && error < SLACK && shake < QUIET) : still(held < 1 && ready && calm && error < SLACK);
        if (gusts && stayed === 0 && first > 0.5 && blown <= 0) {
          tell('The gust took it too far. A stronger brake stops it sooner.');
          blown = 6;
        }
        blown -= dt;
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
        shaking += shaking < 0 || (foggy ? shake > QUIET : controls.d.value > 0.4 && Math.abs(tilt.vel) > 1.5) ? dt : -Math.min(shaking, 0.2 * dt);
        if (shaking > 1) {
          tell(foggy ? 'In fog the seen place trembles. D takes that for speed, and shakes the beam.' : 'Too much D: the brake answers every small tremble, and the beam shakes.');
          shaking = -7;
        }
        if (held < 1) return;
        if (gusts) brakes.gusts = controls.d.value;
        if (foggy) brakes.fog = controls.d.value;
        round++;
        sfx('ding');
        viz.pop('Exactly!', ball.pos, 'goal');
        if (round === 1) tell('A crooked floor! The robot does not know.');
        if (round === 2) tell('To the left. Keep it on the green yard: here come gusts!');
        if (round === 3) tell('Fog! The camera only guesses where the ball is. Rest it on the mark, with a quiet beam.');
      },
      live(n) {
        n.P = pull;
        n.I = sum;
        n.D = brake;
        n.u = pull + sum + brake;
        n.inGusts = brakes.gusts;
        n.inFog = brakes.fog;
      },
      progress: () => (round === ROUNDS.length ? 1 : (round + (held < 1 ? held : 0)) / ROUNDS.length),
      frame() {
        const { mark, gusts } = at(), error = MARKS[mark] - sight;
        viz.tint('beam', shake > QUIET ? QUANTITY.danger : 0xb9c1cf);
        viz.tint('yard', gusts ? 0x8fdcb0 : 0xb9c1cf);
        blow.visible = gust > 0;
        if (gust > 0) blow.set(a.copy(ball.pos).setY(-0.05), wind);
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
        face.mood = round === ROUNDS.length || held > 0 ? 'happy' : shake > QUIET ? 'dizzy' : Math.abs(error) > 0.1 ? 'worried' : 'calm';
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
    s.say('Gusts: a stronger brake stops the ball sooner.');
    yield s.set('d', 0.6, 0.8);
    yield s.until(() => s.run.round() === 3, 30);
    s.say('In fog the seen place trembles, and D trembles with it. So less brake.');
    yield s.wait(2.5);
    yield s.set('d', 0.15, 0.8);
    yield s.until(() => s.run.round() === 4, 20);
  },
});
