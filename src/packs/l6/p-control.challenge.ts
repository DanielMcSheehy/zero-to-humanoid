import { MathUtils, Quaternion } from 'three';
import { bench, defineChallenge, v } from '@kit';

const FOOT = -0.56, DECK = 0.33; // the hinge of the ramp: x and height
const BAY = 0.8, SLACK = 0.025; // middle and half length of the bay, metres up the ramp
const SLOPES = [0, 20, -15] as const; // degrees, one after the other. Uphill the flag must lead, downhill it must trail
const MASS = 3, STRONGEST = 45; // kg, N
const NEED = 1.5; // seconds still in the bay
const NEAR = 0.6, FAR = 0.98; // where the flag can go, metres up the road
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
  goal: 'Move the flag so that the robot rests in the green bay: flat, uphill, downhill.',
  why: 'Most robot motors use this rule first. Under load it always stops short: the next challenge fixes that.',
  hints: [
    'A hill needs a push all the time, so a gap must stay. Leave room for it with the flag.',
    'Too much gain and it shakes: the motor answers a moment late.',
    'Gain about 200. Uphill the flag goes 5 cm past the bay, downhill 4 cm before it.',
  ],
  camera: { from: [0, -2.05, 0.95], look: [0, 0, 0.32] },
  mat: { size: [1.5, 0.8] },
  controls: {
    gain: { type: 'slider', label: 'Gain', min: 20, max: 500, step: 5, value: 20, unit: 'N/m', keys: ['ArrowDown', 'ArrowUp'] },
    flag: { type: 'handle', label: 'Flag', at: [FOOT + BAY, 0.08, DECK + 0.24], x: [FOOT + NEAR, FOOT + FAR], geoms: ['pole', 'cloth'], knob: false },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".05 .12 ${DECK / 2 - 0.01}" pos="${FOOT} 0 ${DECK / 2 - 0.01}" material="graphite"/>
      ${[-1, 1].map((s) => `<geom class="ghost" type="box" size=".014 .008 .37" pos="${FOOT + 1.04} ${s * 0.125} .37" material="graphite"/>`).join('')}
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
      <body name="flag" mocap="true"><geom name="pole" class="ghost" type="box" size=".005 .004 .15" pos="0 .08 .15" material="player"/>
        <geom name="cloth" class="ghost" type="box" size=".045 .004 .03" pos=".045 .08 .27" material="player"/>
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
    /** Metres from the hinge to the flag, along the road. */
    const aimed = () => controls.flag.value.x - FOOT;
    const player = ros.node('/player'), reference = player.publisher('/drive_controller/reference', 'std_msgs/msg/Float64');
    player.timer(0.05, () => {
      reference.msg.data = aimed();
      reference.publish();
    });

    const face = viz.face(robot, v(0, -0.036, 0.058), 0.05);
    const gapLine = viz.line('signal', { width: 0.005 }), gapLabel = viz.label('');
    const effort = viz.arrow('force', { scale: SCALE, unit: 'N' }), pull = viz.arrow('force', { scale: SCALE, unit: 'N' });
    const plot = hud.plot({
      label: 'Robot and flag', unit: 'cm', min: 60, max: 100, seconds: 8,
      lines: [{ label: 'Robot', color: 'signal' }, { label: 'Flag', color: 'player' }],
      goal: [100 * (BAY - SLACK), 100 * (BAY + SLACK)],
    });
    const up = v(0, 0, 0), along = v(0, 0, 0), a = v(0, 0, 0), b = v(0, 0, 0), arrow = v(0, 0, 0), hinge = v(FOOT, 0, DECK);
    const turn = new Quaternion(), still = hold(NEED);
    let round = 0, held = 0, known = controls.gain.value, shake = 0, way = 0, beside = 0;
    const gaps = [0, 0, 0], pushes = [0, 0, 0]; // that carried the weight on each slope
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
        flag.place(a.copy(hinge).addScaledVector(along, aimed()), turn);
        plot.push(100 * drive.pos, 100 * aimed());
        if (round === SLOPES.length) return;

        const off = drive.pos - BAY, ready = Math.abs(tilt.pos - slope) < 0.01, calm = Math.abs(drive.vel) < 0.03;
        held = still(held < 1 && ready && calm && Math.abs(off) < SLACK);
        // Shaking: it goes to and fro at speed, again and again.
        shake *= 1 - dt / 2.5;
        if (Math.abs(drive.vel) > 0.06 && Math.sign(drive.vel) !== way) {
          way = Math.sign(drive.vel);
          shake++;
        }
        if (shake > 5.5) {
          tell('Too much gain: every push comes late and goes too far.');
          shake = -6;
        }
        beside = ready && calm && Math.abs(off) > SLACK && round > 0 ? beside + dt : 0;
        if (beside > 2) {
          tell('Balanced: this gap pushes just as hard as the weight pulls. It stays there.');
          beside = -6;
        }
        if (held < 1) return;
        gaps[round] = aimed() - drive.pos;
        pushes[round] = controls.gain.value * gaps[round];
        round++;
        sfx('ding');
        viz.pop('Parked!', robot.pos, 'goal');
        if (round === 1) tell('The road goes up. The weight pulls the robot away from the flag.');
        if (round === 2) tell('Now it goes down. The weight pushes the other way!');
      },
      live(n) {
        n.K = controls.gain.value;
        n.d = aimed() - drive.pos;
        n.F = n.K * n.d;
        n.W = MASS * 9.81 * Math.sin(tilt.pos);
        n.up = gaps[1];
        n.down = -gaps[2];
        n.pushUp = pushes[1];
        n.pushDown = -pushes[2];
      },
      progress: () => (round === SLOPES.length ? 1 : (round + (held < 1 ? held : 0)) / SLOPES.length),
      frame() {
        const gap = aimed() - drive.pos;
        a.copy(robot.pos).addScaledVector(up, -0.1).setY(-0.115);
        b.copy(a).addScaledVector(along, gap);
        gapLine.visible = Math.abs(gap) > 0.004;
        if (gapLine.visible) gapLine.set(a, b);
        gapLabel.number(100 * gap, 'cm gap', 1).at(a.lerp(b, 0.5), -0.06);
        const weight = MASS * 9.81 * Math.sin(tilt.pos);
        a.copy(robot.pos).addScaledVector(up, -0.005).setY(-0.075);
        effort.set(b.copy(a).addScaledVector(along, 0.09 * Math.sign(motor.force)), arrow.copy(along).multiplyScalar(motor.force));
        pull.visible = Math.abs(weight) > 0.5;
        if (pull.visible) pull.set(b.copy(a).addScaledVector(along, -0.09 * Math.sign(weight)), arrow.copy(along).multiplyScalar(-weight));
        viz.tint('bay', 0x1fae63, held < 1 ? held : 0);
        face.mood = round === SLOPES.length || held > 0 ? 'happy' : shake > 4 ? 'dizzy' : Math.abs(gap) > 0.05 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const flag = (cm: number): [number, number, number] => [FOOT + BAY + cm / 100, 0.08, DECK + 0.24];
    s.say('A big gap gives a big push. On the flat, even a small gain gets there.');
    yield s.set('gain', 60, 0.8);
    yield s.until(() => s.run.round() === 1);
    yield s.wait(2.5);
    s.say('Uphill, a gap must stay to carry the weight. More gain, smaller gap.');
    yield s.set('gain', 200, 1.2);
    yield s.wait(1.5);
    s.say('More would only shake. So the flag goes past the bay, by the gap.');
    yield s.set('flag', flag(5), 1);
    yield s.until(() => s.run.round() === 2);
    yield s.wait(2.5);
    s.say('Downhill the weight pushes ahead. So the flag must stand before the bay.');
    yield s.set('flag', flag(-4), 1);
    yield s.until(() => s.run.round() === 3);
  },
});
