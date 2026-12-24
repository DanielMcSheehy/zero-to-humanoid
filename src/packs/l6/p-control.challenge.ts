import { MathUtils, Quaternion } from 'three';
import { bench, defineChallenge, v } from '@kit';

const FOOT = -0.56, DECK = 0.1; // the hinge of the ramp: x and height
const BAY = 0.8, SLACK = 0.025; // middle and half length of the bay, metres up the ramp
const SLOPES = [0, 8, 20] as const; // degrees, one after the other
const MASS = 3, STRONGEST = 45; // kg, N
const NEED = 1.5; // seconds still in the bay
const SCALE = 0.009; // m per N, the same for both arrows

const wheel = (name: string, x: number, y: number) => `<body name="${name}" pos="${x} ${y} -.028">
  <joint name="${name}" axis="0 1 0" armature=".0005"/>
  <geom class="ghost" type="cylinder" size=".03 .012" euler="90 0 0" mass=".03" material="rubber"/>
  <geom class="ghost" type="cylinder" size=".013 .0135" euler="90 0 0" mass=".01" material="brass"/>
  <geom class="ghost" type="box" size=".022 .0137 .004" mass=".002" material="steel"/></body>`;
const WHEELS = { frontLeft: [0.05, 0.055], frontRight: [0.05, -0.055], backLeft: [-0.05, 0.055], backRight: [-0.05, -0.055] } as const;
const wheels = Object.entries(WHEELS);

export default defineChallenge({
  hook: 'Push = gain x gap. No gap, no push.',
  goal: 'Hold the robot still in the green bay on all three slopes.',
  why: 'Most robot motors use this rule first. Under load it always stops short: the next challenge fixes that.',
  hints: [
    'On a slope it needs a push all the time, so a gap must stay. More gain makes it smaller.',
    'Too much gain and it shakes: the motor answers a moment late.',
    'Steepest slope: gain about 180, and aim about 5 cm past the bay.',
  ],
  camera: { from: [0, -1.95, 0.85], look: [0, 0, 0.26] },
  mat: { size: [1.5, 0.8] },
  controls: {
    gain: { type: 'slider', label: 'Gain', min: 20, max: 500, step: 5, value: 20, unit: 'N/m', keys: ['ArrowDown', 'ArrowUp'] },
    aim: { type: 'slider', label: 'Aim at', min: 60, max: 95, step: 0.5, value: 100 * BAY, unit: 'cm', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".05 .12 ${DECK / 2 - 0.01}" pos="${FOOT} 0 ${DECK / 2 - 0.01}" material="graphite"/>
      ${[-1, 1].map((s) => `<geom class="ghost" type="box" size=".014 .008 .27" pos="${FOOT + 1.04} ${s * 0.125} .27" material="graphite"/>`).join('')}
      <body name="ramp" pos="${FOOT} 0 ${DECK}">
        <joint name="tilt" axis="0 -1 0" armature="5"/>
        <geom class="ghost" type="box" size=".54 .1 .01" pos=".52 0 -.01" mass="1" material="wood"/>
        <geom class="ghost" type="cylinder" size=".018 .115" euler="90 0 0" pos="0 0 -.01" mass=".1" material="steel"/>
        <geom class="ghost" type="cylinder" size=".012 .135" euler="90 0 0" pos="1.04 0 -.01" mass=".1" material="steel"/>
        <geom name="bay" class="ghost" type="box" size="${SLACK} .1 .002" pos="${BAY} 0 .001" mass="0" material="goal"/>
        ${[-1, 1].map((s) => `<geom class="ghost" type="box" size=".003 .003 .09" pos="${BAY + s * SLACK} .097 .09" mass="0" material="goal"/>`).join('')}
        <body name="robot" pos="0 0 .058">
          <joint name="drive" type="slide" axis="1 0 0" range=".05 1" damping="15"/>
          <geom class="ghost" type="box" size=".085 .042 .024" mass="${MASS - 0.17}" material="shell"/>
          <geom class="ghost" type="box" size=".035 .035 .032" pos="0 0 .056" mass="0" material="shell"/>
          <geom class="ghost" type="box" size=".0015 .0425 .006" mass="0" material="goal"/>
          ${wheels.map(([name, [x, y]]) => wheel(name, x, y)).join('')}
        </body>
      </body>
      <body name="flag" mocap="true"><geom class="ghost" type="box" size=".003 .002 .13" pos="0 .08 .13" material="player"/>
        <geom class="ghost" type="box" size=".026 .002 .017" pos=".026 .08 .243" material="player"/>
        <geom class="ghost" type="box" size=".003 .1 .002" pos="0 0 .003" material="player"/></body>
    </worldbody>
    <equality>${wheels.map(([name]) => `<joint joint1="${name}" joint2="drive" polycoef="0 ${1 / 0.03} 0 0 0" solref=".004 1"/>`).join('')}</equality>
    <actuator>
      <general name="motor" joint="drive" gainprm="1" dyntype="filter" dynprm=".04" ctrlrange="-${STRONGEST} ${STRONGEST}"/>
      <position name="jack" joint="tilt" kp="60000" dampratio="1"/>
    </actuator>`),
  start({ sim, controls, viz, hud, ros, hold, tell, sfx }) {
    const robot = sim.body('robot'), drive = sim.joint('drive'), motor = sim.actuator('motor');
    const jack = sim.actuator('jack'), tilt = sim.joint('tilt'), flag = sim.body('flag');
    drive.pos = 0.12;

    // --- /robot: says where it is, and does what the controller asks ---
    const base = ros.node('/robot');
    const states = base.publisher('/joint_states', 'sensor_msgs/msg/JointState');
    states.msg.name = ['drive'];
    base.subscribe('/drive_controller/commands', 'std_msgs/msg/Float64MultiArray', ({ data }) => { motor.ctrl = data[0]; });
    base.timer(0.01, () => {
      states.msg.position[0] = drive.pos;
      states.msg.velocity[0] = drive.vel;
      states.msg.effort[0] = motor.force;
      states.publish();
    });
    // --- /drive_controller: the whole lesson is the one line with p.value ---
    const controller = ros.node('/drive_controller');
    const p = controller.parameter('p', controls.gain.value, { min: 20, max: 500, description: 'Push for every metre of gap, N/m' });
    const target = controller.subscribe('~/reference', 'std_msgs/msg/Float64');
    const push = controller.publisher('~/commands', 'std_msgs/msg/Float64MultiArray');
    controller.subscribe('/joint_states', 'sensor_msgs/msg/JointState', ({ position }) => {
      if (!target.latest) return;
      push.msg.data[0] = MathUtils.clamp(p.value * (target.latest.data - position[0]), -STRONGEST, STRONGEST);
      push.publish();
    });
    const player = ros.node('/player'), reference = player.publisher('/drive_controller/reference', 'std_msgs/msg/Float64');
    player.timer(0.05, () => {
      reference.msg.data = controls.aim.value / 100;
      reference.publish();
    });

    const face = viz.face(robot, v(0, -0.036, 0.058), 0.05);
    const gapLine = viz.line('signal', { width: 0.005 }), gapLabel = viz.label('');
    const effort = viz.arrow('force', { scale: SCALE, unit: 'N' }), pull = viz.arrow('force', { scale: SCALE, unit: 'N' });
    const plot = hud.plot({
      label: 'Robot and aim', unit: 'cm', min: 60, max: 100, seconds: 8,
      lines: [{ label: 'Robot', color: 'signal' }, { label: 'Aim', color: 'player' }],
      goal: [100 * (BAY - SLACK), 100 * (BAY + SLACK)],
    });
    const up = v(0, 0, 0), along = v(0, 0, 0), a = v(0, 0, 0), b = v(0, 0, 0), arrow = v(0, 0, 0), hinge = v(FOOT, 0, DECK);
    const turn = new Quaternion(), still = hold(NEED);
    let round = 0, held = 0, known = controls.gain.value, shake = 0, way = 0, short = 0;
    const place = () => {
      const angle = tilt.pos;
      along.set(Math.cos(angle), 0, Math.sin(angle));
      up.set(-Math.sin(angle), 0, Math.cos(angle));
      turn.set(0, -Math.sin(angle / 2), 0, Math.cos(angle / 2));
    };
    return {
      round: () => round,
      step(dt) {
        if (controls.gain.value !== known) p.set(known = controls.gain.value);
        const level = Math.min(round, SLOPES.length - 1), slope = MathUtils.degToRad(SLOPES[level]);
        jack.ctrl += MathUtils.clamp(slope - jack.ctrl, -0.25 * dt, 0.25 * dt);
        place();
        flag.place(a.copy(hinge).addScaledVector(along, controls.aim.value / 100), turn);
        plot.push(100 * drive.pos, controls.aim.value);
        if (round === SLOPES.length) return;

        const off = drive.pos - BAY, ready = Math.abs(tilt.pos - slope) < 0.01, calm = Math.abs(drive.vel) < 0.03;
        held = still(held < 1 && ready && calm && Math.abs(off) < SLACK);
        // Shaking: it goes to and fro at speed, again and again.
        shake *= 1 - dt / 0.8;
        if (Math.abs(drive.vel) > 0.06 && Math.sign(drive.vel) !== way) {
          way = Math.sign(drive.vel);
          shake++;
        }
        if (shake > 4) {
          tell('Too much gain: every push comes late and goes too far.');
          shake = -6;
        }
        short = ready && calm && off < -SLACK && round > 0 ? short + dt : 0;
        if (short > 2.5) {
          tell('Balanced: the push of the gap just carries the weight. It stays there.');
          short = -8;
        }
        if (held < 1) return;
        round++;
        sfx('ding');
        viz.pop('Parked!', robot.pos, 'goal');
        if (round < SLOPES.length) tell(`Now ${SLOPES[round]}° uphill. Watch the gap.`);
      },
      live(n) {
        n.K = controls.gain.value;
        n.d = controls.aim.value / 100 - drive.pos;
        n.F = n.K * n.d;
        n.W = MASS * 9.81 * Math.sin(tilt.pos);
        n.past = controls.aim.value / 100 - BAY;
      },
      progress: () => (round === SLOPES.length ? 1 : (round + (held < 1 ? held : 0)) / SLOPES.length),
      frame() {
        const gap = controls.aim.value / 100 - drive.pos;
        a.copy(robot.pos).addScaledVector(up, -0.1).setY(-0.115);
        b.copy(a).addScaledVector(along, gap);
        gapLine.visible = Math.abs(gap) > 0.004;
        if (gapLine.visible) gapLine.set(a, b);
        gapLabel.number(100 * gap, 'cm gap', 1).at(a.lerp(b, 0.5), -0.06);
        const weight = MASS * 9.81 * Math.sin(tilt.pos);
        a.copy(robot.pos).addScaledVector(up, -0.005).setY(-0.075);
        effort.set(b.copy(a).addScaledVector(along, 0.09 * Math.sign(motor.force)), arrow.copy(along).multiplyScalar(motor.force));
        pull.visible = weight > 0.5;
        if (pull.visible) pull.set(b.copy(a).addScaledVector(along, -0.09), arrow.copy(along).multiplyScalar(-weight));
        viz.tint('bay', 0x1fae63, held < 1 ? held : 0);
        face.mood = round === SLOPES.length || held > 0 ? 'happy' : shake > 2 ? 'dizzy' : Math.abs(gap) > 0.05 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('A big gap gives a big push. On the flat, even a small gain gets there.');
    yield s.set('gain', 60, 0.8);
    yield s.until(() => s.run.round() === 1);
    yield s.wait(3);
    s.say('Uphill, a gap must stay to carry the weight. More gain, smaller gap.');
    yield s.set('gain', 200, 1.5);
    yield s.until(() => s.run.round() === 2);
    yield s.wait(3.5);
    s.say('More gain would only shake now. So aim past the bay by the gap.');
    yield s.set('gain', 180, 0.5);
    yield s.set('aim', 85.5, 1);
    yield s.until(() => s.run.round() === 3);
  },
});
