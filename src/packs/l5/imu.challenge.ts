import { InstancedMesh, MathUtils, Matrix4, MeshBasicMaterial, Color, Quaternion, SphereGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const WHEEL = 0.05, BASE = 0.12; // m: wheel radius, half the distance between the axles
const LEFT = -0.95, RIGHT = 0.3; // the ends of the road
const WALL = 0.98, PLATE = 0.31; // where the laser must land, and how high
const HALF = 0.1; // half the height of the plate
const SPEED = 0.34; // m/s
const LAMPS = 14;
/** What the gyroscope reports while standing still, in rad/s, on each lap. */
const BIAS = [MathUtils.degToRad(0.8), MathUtils.degToRad(9)] as const;
/** A loose motor shakes the accelerometer on lap one, in m/s². So lap one needs 66 to 80 % and lap two 50 to 60 %. */
const SHAKE = [6, 0] as const, SHAKES = 2.2 * 2 * Math.PI; // rad/s
const LEAST = [66, 50] as const; // %: below this the shaking wins, above it the drift
const bumps = [-0.36, -0.29, -0.22, -0.15, -0.08, -0.01] as const;

/** A low hill: flat pieces along a big circle. */
const hump = Array.from({ length: 12 }, (_, i) => {
  const a = ((i - 5.5) / 12) * 0.54; // rad from the top
  return `<geom type="box" size=".0235 .16 .008" pos="${-0.66 + 0.992 * Math.sin(a)} 0 ${0.992 * Math.cos(a) - 0.965}" euler="0 ${MathUtils.radToDeg(a)} 0" material="stone"/>`;
}).join('');

/** 0: only the accelerometer. 1: only the gyroscope. Between them: seconds the filter believes the gyroscope. */
const memory = (trust: number) => (trust >= 1 ? Infinity : 0.004 * 10 ** (3.6 * trust));

export default defineChallenge({
  hook: 'One sense shakes. The other one slowly forgets. Use both.',
  goal: 'Keep the laser on the green plate while driving, and light every lamp twice.',
  why: 'Drones and walking robots blend these two sensors hundreds of times a second to know which way is up.',
  hints: [
    'Bumps shake the accelerometer. The gyroscope stays calm, but it slowly drifts.',
    'Trust the gyroscope more than half, then drive over the whole road.',
    'Lap one: about 73 %. On lap two the gyroscope drifts faster: about 55 %.',
  ],
  simplified: 'The gyroscope drifts much faster than a real one. Drift, noise and the shaking of a loose motor are computed, not simulated.',
  camera: { from: [0.02, -2.2, 0.95], look: [0.02, 0, 0.17] },
  mat: { size: [2.2, 0.9] },
  controls: {
    trust: { type: 'slider', label: 'Trust the gyroscope', min: 0, max: 100, value: 0, step: 1, unit: '%', keys: ['ArrowDown', 'ArrowUp'] },
    left: { type: 'hold', label: 'Drive left', key: 'ArrowLeft' },
    right: { type: 'hold', label: 'Drive right', key: 'ArrowRight' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${hump}
      ${bumps.map((x) => `<geom type="capsule" size=".02 .15" pos="${x} 0 -.008" euler="90 0 0" material="stone"/>`).join('')}
      <geom class="ghost" type="box" size=".012 .17 .27" pos="${WALL + 0.014} 0 .27" material="shell"/>
      <geom class="ghost" type="box" size=".003 .1 ${HALF}" pos="${WALL} 0 ${PLATE}" material="goal"/>
      <body name="cart" pos="${LEFT} 0 ${WHEEL}">
        <joint name="x" type="slide" axis="1 0 0"/>
        <joint name="z" type="slide" axis="0 0 1"/>
        <joint name="pitch" axis="0 1 0"/>
        <geom class="ghost" type="box" size=".16 .075 .03" pos="0 0 .035" mass="1.6" material="shell"/>
        <geom class="ghost" type="box" size=".035 .035 .008" pos="-.09 0 .073" mass=".05" material="iron"/>
        <geom class="ghost" type="cylinder" size=".02 .06" pos="0 0 .12" mass=".1" material="graphite"/>
        <site name="imu" pos="-.09 0 .073"/>
        ${[-1, 1].map((s) => `
          <body name="wheel${s}" pos="${s * BASE} 0 0">
            <joint name="wheel${s}" axis="0 1 0" damping=".001" armature=".0004"/>
            <geom type="cylinder" size="${WHEEL} .1" euler="90 0 0" mass=".3" friction="1.2" priority="1" solref=".025 1" material="rubber"/>
            <geom class="ghost" type="cylinder" size=".025 .102" euler="90 0 0" mass=".02" material="brass"/>
          </body>`).join('')}
        <body name="head" pos="0 0 .2">
          <joint name="gimbal" axis="0 1 0" range="-70 70" armature=".002"/>
          <geom class="ghost" type="box" size=".06 .055 .045" mass=".2" material="sky"/>
          <geom class="ghost" type="cylinder" size=".014 .02" pos=".075 0 .02" euler="0 90 0" mass=".02" material="graphite"/>
          <site name="laser" pos=".095 0 .02"/>
        </body>
      </body>
    </worldbody>
    <actuator>
      <velocity name="drive-1" joint="wheel-1" kv=".3" forcerange="-1.2 1.2"/>
      <velocity name="drive1" joint="wheel1" kv=".3" forcerange="-1.2 1.2"/>
      <position name="gimbal" joint="gimbal" kp="12" dampratio="1"/>
    </actuator>
    <sensor><accelerometer name="acc" site="imu"/><gyro name="gyro" site="imu"/></sensor>`),

  start({ sim, controls, viz, hud, ros, rng, tell, sfx }) {
    const x = sim.joint('x'), pitch = sim.joint('pitch'), cart = sim.body('cart'), head = sim.body('head'), laser = sim.site('laser');
    const drives = [sim.actuator('drive-1'), sim.actuator('drive1')], gimbal = sim.actuator('gimbal');
    const acc = sim.sensor('acc'), gyro = sim.sensor('gyro');

    // --- the driver sends raw readings, the filter sends the tilt it believes. These are the usual topic names. ---
    const driver = ros.node('/imu_driver'), filter = ros.node('/imu_filter');
    const raw = driver.publisher('/imu/data_raw', 'sensor_msgs/msg/Imu', { reliability: 'best_effort', depth: 5 });
    const data = filter.publisher('/imu/data', 'sensor_msgs/msg/Imu', { reliability: 'best_effort', depth: 5 });
    raw.msg.header.frame_id = data.msg.header.frame_id = 'imu_link';
    raw.msg.orientation_covariance[0] = -1; // the ROS way to say: this sensor does not know its orientation
    const Y = new Vector3(0, 1, 0), believed = new Quaternion();
    let feltTilt = 0, turned = 0, tilt = 0, rate = 0, lap = 0;
    filter.subscribe('/imu/data_raw', 'sensor_msgs/msg/Imu', ({ angular_velocity, linear_acceleration }) => {
      Object.assign(data.msg.angular_velocity, angular_velocity);
      Object.assign(data.msg.linear_acceleration, linear_acceleration);
      data.msg.orientation = believed.setFromAxisAngle(Y, tilt);
      data.publish();
    }, { reliability: 'best_effort' });
    driver.timer(0.02, () => {
      const { linear_acceleration: a, angular_velocity: w } = raw.msg;
      a.x = felt.x; a.y = acc.at(1); a.z = felt.z;
      w.x = gyro.at(0); w.y = rate; w.z = gyro.at(2);
      raw.publish();
    });

    const plot = hud.plot({
      label: 'Tilt', unit: '°', min: -30, max: 30, seconds: 6,
      lines: [{ label: 'accelerometer', color: 'acceleration' }, { label: 'gyroscope', color: 'velocity' }, { label: 'blend', color: 'signal' }, { label: 'real', color: 'goal' }],
    });
    const good = viz.line('goal', { width: 0.008, shadow: false }), bad = viz.line('danger', { width: 0.008, shadow: false });
    const dot = viz.label('', 'danger'), lapLabel = viz.label('Lap 1 of 2', 'goal');
    const face = viz.face(head, v(0, -0.056, 0), 0.05);
    const down = viz.arrow('acceleration', { scale: 0.016, width: 0.007 });
    const lamps = viz.add(new InstancedMesh(new SphereGeometry(0.018, 16, 12), new MeshBasicMaterial(), LAMPS));
    const place = new Matrix4(), on = new Color(QUANTITY.goal), off = new Color(0x9aa0ac);
    const lampX = Array.from({ length: LAMPS }, (_, i) => LEFT + 0.06 + ((RIGHT - LEFT - 0.12) * i) / (LAMPS - 1));
    const lit = new Uint8Array(LAMPS);
    for (let i = 0; i < LAMPS; i++) {
      lamps.setMatrixAt(i, place.makeTranslation(lampX[i], -0.24, 0.018));
      lamps.setColorAt(i, off);
    }
    const lapAt = v(0.52, -0.24, 0.02), dir = new Vector3(), hit = new Vector3(), felt = new Vector3(), imu = sim.site('imu');
    let onPlate = false, before = LEFT, count = 0, told = '', lost = 0, trusted = controls.trust.value;

    return {
      lap: () => lap,
      lit: () => count,
      step(dt) {
        // Both sensors, with noise. The accelerometer cannot tell a shake from gravity.
        const round = Math.min(lap, 1);
        felt.set(acc.at(0) + SHAKE[round] * Math.sin(SHAKES * sim.time) + rng.gauss(0, 0.4), 0, acc.at(2) + rng.gauss(0, 0.4));
        feltTilt = Math.atan2(-felt.x, felt.z);
        rate = gyro.at(1) + BIAS[round] + rng.gauss(0, 0.02);
        turned += rate * dt;
        const keep = Math.exp(-dt / memory(controls.trust.value / 100));
        tilt = keep * (tilt + rate * dt) + (1 - keep) * feltTilt;
        gimbal.ctrl = MathUtils.clamp(-tilt, -1.2, 1.2);
        plot.push(MathUtils.radToDeg(feltTilt), MathUtils.radToDeg(turned), MathUtils.radToDeg(tilt), MathUtils.radToDeg(pitch.pos));

        const at = LEFT + x.pos;
        const want = +controls.right.value - +controls.left.value;
        const room = want > 0 ? RIGHT - at : at - LEFT;
        const goal = (want * Math.min(SPEED, Math.max(0, 3 * room))) / WHEEL;
        for (const drive of drives) drive.ctrl += MathUtils.clamp(goal - drive.ctrl, -25 * dt, 25 * dt);

        dir.set(1, 0, 0).applyQuaternion(head.quat);
        hit.copy(laser.pos);
        const reach = dir.x > 0.05 ? (WALL - hit.x) / dir.x : 3;
        hit.addScaledVector(dir, Math.min(3, reach));
        onPlate = Math.abs(hit.z - PLATE) < HALF && dir.x > 0.05;
        if (lap === 2) return;
        if (controls.trust.value !== trusted) {
          trusted = controls.trust.value;
          lost = -2; // the old tilt fades first
        }
        if (want !== 0) lost = onPlate ? Math.min(lost, Math.max(0, lost - dt / 3)) : lost + dt;
        if (lost > 0.8) {
          const why = controls.trust.value < LEAST[round]
            ? 'Too much accelerometer: every shake and bump looks like a tilt.'
            : 'Too much gyroscope: it adds up a small error, so the laser wanders off.';
          if (why !== told) tell(told = why);
          lost = 0;
        }
        for (let i = 0; i < LAMPS; i++) {
          if ((lampX[i] - before) * (lampX[i] - at) > 0 || before === at) continue;
          if (lit[i] === +onPlate) continue;
          lit[i] = +onPlate;
          count += onPlate ? 1 : -1;
          lamps.setColorAt(i, onPlate ? on : off);
          lamps.instanceColor!.needsUpdate = true;
          sfx(onPlate ? 'tap' : 'thud', 0.4);
        }
        before = at;
        if (count < LAMPS) return;
        lap++;
        viz.pop(`Lap ${lap} done`, cart.pos, 'goal');
        sfx('ding');
        if (lap === 2) return;
        tell('The loose motor is fixed. But the gyroscope got warm: it drifts much faster.');
        count = turned = lost = 0;
        told = '';
        lit.fill(0);
        for (let i = 0; i < LAMPS; i++) lamps.setColorAt(i, off);
      },
      progress: () => Math.min(1, (lap + (lap < 2 ? count / LAMPS : 0)) / 2),
      frame() {
        (onPlate ? good : bad).set(laser.pos, hit);
        (onPlate ? bad : good).hide();
        dot.visible = !onPlate;
        if (!onPlate) { dot.text = 'Off the plate'; dot.pos.set(WALL - 0.12, 0, 0.6); }
        // What the accelerometer takes for "up".
        down.set(imu.pos, dir.copy(felt).applyQuaternion(cart.quat));
        lapLabel.text = lap < 2 ? `Lap ${lap + 1}: ${count} of ${LAMPS}` : 'Done';
        lapLabel.at(lapAt);
        face.mood = lap === 2 ? 'happy' : onPlate ? 'calm' : 'dizzy';
      },
    };
  },

  *solution(s) {
    s.say('Only the accelerometer: every bump throws the laser off.');
    yield s.hold('right', 2.2);
    s.say('Only the gyroscope: smooth, but it wanders away.');
    yield s.set('trust', 100, 0.5);
    yield s.hold('left', 4.5);
    s.say('Blend: gyroscope for quick turns, accelerometer to stop the drift.');
    yield s.set('trust', 73, 0.5);
    yield s.wait(2);
    for (let i = 0; i < 4 && s.run.lap() === 0; i++) yield s.hold(i % 2 ? 'left' : 'right', 4.4);
    s.say('More drift: trust the gyroscope less.');
    yield s.set('trust', 55, 0.5);
    yield s.wait(1);
    for (let i = 0; i < 6 && s.run.lap() < 2; i++) yield s.hold(s.sim.joint('x').pos > 0.6 ? 'left' : 'right', 4.4);
  },
});
