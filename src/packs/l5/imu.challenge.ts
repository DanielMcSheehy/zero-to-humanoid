import { MathUtils, Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

const { degToRad, radToDeg, clamp } = MathUtils;
const WHEEL = 0.05, BASE = 0.12, SPEED = 0.42; // m: wheel radius, half the distance between the axles; m/s
const START = -2.7, END = 2.2, WARM = -0.2; // metres along the road, and where the gyroscope gets warm
const AWAY = 0.78, PLATE = 0.05, BALLOON = 0.055; // how far ahead the drone flies, half the height of its plate, balloon radius
const DRIFT = [[0.6, 1], [0.9, 1.7]] as const; // degrees per second that the gyroscope is off, cool and warm, new after every check
const SHAKE = 11, RHYTHM = 1.5 * 2 * Math.PI; // m/s² and rad/s of a loose motor
const RUN_ON = [0, 2.8] as const; // seconds that the loose motor goes on shaking after a stop, other every time: only the arrow tells when it is over
const LISTEN = 0.15; // seconds in which the accelerometer pulls the tilt right
const LIVES = 3, BURN = 0.14, REFILL = 0.6; // balloons, the seconds a beam needs to pop one, and the seconds of driving until the next can pop

/** A low hill: flat pieces along a big circle. */
const hill = (at: number) => Array.from({ length: 12 }, (_, i) => {
  const a = ((i - 5.5) / 12) * 0.54; // rad from the top
  return `<geom type="box" size=".0235 .16 .008" pos="${at + 0.992 * Math.sin(a)} 0 ${0.992 * Math.cos(a) - 0.965}" euler="0 ${radToDeg(a)} 0" material="stone"/>`;
}).join('');
const bumps = (at: number) => Array.from({ length: 5 }, (_, i) => `<geom type="capsule" size=".02 .15" pos="${at + 0.08 * i} 0 -.008" euler="90 0 0" material="stone"/>`).join('');

export default defineChallenge({
  hook: 'Two senses for tilt. One slowly forgets, the other hates being shaken.',
  goal: 'Drive to the flag with the laser on the green plate. Save the balloons!',
  why: 'Drones and walking robots do both hundreds of times a second: turn with the gyroscope, correct with the accelerometer.',
  hints: ['The beam creeps off while you drive: the gyroscope drifts a little every second.', 'Only the accelerometer can correct it. But motors and bumps look like a tilt to it.', 'Stop, wait until the cyan arrow is calm, hold Correct tilt. Warm: stop more often.'],
  simplified: 'The gyroscope drifts much faster than a real one. Drift, noise and the shaking of a loose motor are computed, not simulated.',
  camera: { from: [START + 0.4, -2.1, 0.8], look: [START + 0.4, 0, 0.22], follow: 'cart' },
  mat: { size: [6.6, 0.9] },
  controls: {
    drive: { type: 'hold', label: 'Drive', key: 'ArrowRight' },
    correct: { type: 'hold', label: 'Correct tilt', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${hill(-1.6)}${bumps(-0.75)}${hill(0.5)}${bumps(1.35)}
      <geom class="ghost" type="cylinder" size=".008 .22" pos="${END + 0.1} .22 .22" material="steel"/>
      <geom class="ghost" type="box" size=".07 .004 .045" pos="${END + 0.17} .22 .39" material="goal"/>
      <body name="cart" pos="${START} 0 ${WHEEL}">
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
      <body name="drone" mocap="true" pos="${START + AWAY} 0 .27">
        <geom class="ghost" type="box" size=".005 .06 ${PLATE}" material="goal"/>
        <geom class="ghost" type="box" size=".035 .045 .03" pos=".05 0 0" material="shell"/>
        ${[-1, 1].map((s) => `<geom class="ghost" type="capsule" size=".005" fromto=".05 0 .02 .05 ${s * 0.11} .04" material="graphite"/>
          <geom class="ghost" type="cylinder" size=".05 .003" pos=".05 ${s * 0.11} .046" material="glass"/>
          <geom class="ghost" type="capsule" size=".002" fromto=".01 0 0 .01 0 ${s * 0.1}" material="graphite"/>
          <geom name="balloon${s}" class="ghost" type="sphere" size="${BALLOON}" pos=".01 0 ${s * (PLATE + BALLOON + 0.004)}" material="rose"/>`).join('')}
      </body>
    </worldbody>
    <actuator>
      <velocity name="drive-1" joint="wheel-1" kv=".3" forcerange="-1.2 1.2"/>
      <velocity name="drive1" joint="wheel1" kv=".3" forcerange="-1.2 1.2"/>
      <position name="gimbal" joint="gimbal" kp="12" dampratio="1"/>
    </actuator>
    <sensor><accelerometer name="acc" site="imu"/><gyro name="gyro" site="imu"/></sensor>`),

  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const pitch = sim.joint('pitch'), cart = sim.body('cart'), head = sim.body('head'), drone = sim.body('drone'), laser = sim.site('laser'), imu = sim.site('imu');
    const drives = [sim.actuator('drive-1'), sim.actuator('drive1')], gimbal = sim.actuator('gimbal');
    const acc = sim.sensor('acc'), gyro = sim.sensor('gyro');

    // --- the driver sends raw readings, the filter sends the tilt it believes. These are the usual topic names. ---
    const driver = ros.node('/imu_driver'), filter = ros.node('/imu_filter');
    const raw = driver.publisher('/imu/data_raw', 'sensor_msgs/msg/Imu', { reliability: 'best_effort', depth: 5 });
    const data = filter.publisher('/imu/data', 'sensor_msgs/msg/Imu', { reliability: 'best_effort', depth: 5 });
    raw.msg.header.frame_id = data.msg.header.frame_id = 'imu_link';
    raw.msg.orientation_covariance[0] = -1; // the ROS way to say: this sensor does not know its orientation
    const Y = new Vector3(0, 1, 0), believed = new Quaternion(), felt = new Vector3();
    let feltTilt = 0, tilt = 0, rate = 0;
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
      lines: [{ label: 'accelerometer', color: 'acceleration' }, { label: 'robot thinks', color: 'velocity' }, { label: 'real', color: 'goal' }],
    });
    const saved = hud.gauge({ label: 'Balloons left', min: 0, max: LIVES, color: 'signal', digits: 0 });
    const good = viz.line('goal', { width: 0.008, shadow: false }), bad = viz.line('danger', { width: 0.008, shadow: false });
    const faces = [viz.face(head, v(0, -0.056, 0), 0.05), viz.face(drone, v(0.05, -0.046, 0), 0.03)];
    const down = viz.arrow('acceleration', { scale: 0.028, width: 0.008 }), thought = viz.arrow('velocity', { scale: 0.028, width: 0.008 });
    const downTag = viz.label('accelerometer', 'acceleration'), thoughtTag = viz.label('gyroscope', 'velocity');
    const balloons = [-1, 1].map((side) => ({ side, mesh: viz.scene.meshes[sim.geom(`balloon${side}`).id]!, geom: sim.geom(`balloon${side}`) }));
    const dir = new Vector3(), hit = new Vector3(), at = new Vector3(), side = rng.pick([-1, 1]);
    let started = false, warm = false, shaking = 0, off = 0, left = LIVES, popped = 0, refill = 0, stops = 0, correcting = false, lit = true, done = 0;
    let runOn = 0, driven = false, pace: number = rng.range(...DRIFT[0]);
    let unchecked = 0, crept = 0, worst = 0; // seconds and degrees since the last good check, for the lesson

    return {
      /** What the player sees: how far the beam is from the middle of the plate, and how much the sensor shakes. */
      look: () => ({ off: Math.abs(hit.z - drone.pos.z), calm: shaking < 0.05 && Math.abs(cart.vel.x) < 0.02 }),
      step(dt) {
        const want = controls.drive.value && done < 1, correct = controls.correct.value;
        started ||= want;
        if (!warm && cart.pos.x > WARM) {
          warm = true;
          pace = rng.range(...DRIFT[1]);
          tell('The gyroscope gets warm: now it drifts faster.');
        }
        // Both sensors, with noise. The accelerometer cannot tell a shake from gravity.
        if (driven && !want) runOn = rng.range(...RUN_ON);
        driven = want;
        shaking += (+(want || (runOn -= dt) > 0) - shaking) * (dt / 0.12);
        felt.set(acc.at(0) + SHAKE * shaking * Math.sin(RHYTHM * sim.time) + rng.gauss(0, 0.4), 0, acc.at(2) + rng.gauss(0, 0.4));
        feltTilt = Math.atan2(-felt.x, felt.z);
        const drift = started ? degToRad(side * pace) : 0;
        rate = gyro.at(1) + drift + rng.gauss(0, 0.02);
        tilt += rate * dt;
        if (correct) tilt += (feltTilt - tilt) * (dt / LISTEN);
        if (correct && !correcting && !want) stops++;
        const kept = correct && shaking < 0.05 ? 1 - dt / LISTEN : 1;
        unchecked = (unchecked + (started ? dt : 0)) * kept;
        crept = (crept + Math.abs(radToDeg(drift)) * dt) * kept;
        worst = Math.max(worst, crept);
        if (correcting && !correct) pace = warm ? rng.range(...DRIFT[1]) : rng.range(...DRIFT[0]);
        correcting = correct;
        gimbal.ctrl = clamp(-tilt, -1.2, 1.2);
        plot.push(radToDeg(feltTilt), radToDeg(tilt), radToDeg(pitch.pos));

        for (const drive of drives) drive.ctrl += clamp((want ? SPEED : 0) / WHEEL - drive.ctrl, -40 * dt, 40 * dt);
        // The drone flies ahead at the height of the laser: a level beam always finds its plate.
        at.set(cart.pos.x + AWAY, 0, drone.pos.z + (laser.pos.z - drone.pos.z) * Math.min(1, dt / 0.05));
        drone.place(at);
        dir.set(1, 0, 0).applyQuaternion(head.quat);
        hit.copy(laser.pos).addScaledVector(dir, Math.min(2, (drone.pos.x - laser.pos.x) / Math.max(0.05, dir.x)));
        done = clamp((cart.pos.x - START) / (END - START), 0, 1);

        const miss = hit.z - drone.pos.z, out = Math.abs(miss) > PLATE;
        lit = want || correct || !started; // the laser rests while the robot stands and waits, so patience costs no balloon
        if (popped !== 0) { // the next balloon waits while the player stands and corrects: one mistake costs one
          if (left > 0 && want && (refill -= dt) < 0) popped = 0;
          return;
        }
        off = out && lit ? off + dt : 0;
        if (off < BURN || done === 1) return;
        popped = Math.sign(miss);
        off = 0;
        refill = REFILL;
        left--;
        at.set(drone.pos.x, 0, drone.pos.z + popped * (PLATE + BALLOON));
        viz.puff(at, undefined, { count: 10, size: 0.03, spread: 0.5 });
        sfx('pop');
        const error = Math.abs(radToDeg(tilt - pitch.pos)); // more than the gyroscope can have added up: the shaking got in
        const why = error > crept + 1
          ? 'Pop! You corrected while it shook. The accelerometer took the shaking for a tilt.'
          : `Pop! The gyroscope added up its small error to ${error.toFixed(0)}°. Nobody corrected it.`;
        if (left === 0) fail(why);
        else tell(why);
      },
      live(n) {
        n.t = unchecked;
        n.e = crept;
        n.d = unchecked > 0.01 ? crept / unchecked : pace; // on average since the last check
        n.shaking = shaking;
        n.worst = worst;
        n.stops = stops;
      },
      progress: () => done,
      frame() {
        const beam = off > 0 || popped !== 0;
        if (lit) (beam ? bad : good).set(laser.pos, hit);
        else good.hide();
        (beam && lit ? good : bad).hide();
        for (const { side, mesh } of balloons) mesh.visible = side !== popped;
        // Down, as each sensor has it: both start at the chip, so that they can be compared.
        at.copy(imu.pos).setY(-0.12).setZ(imu.pos.z + 0.02);
        down.set(at, dir.copy(felt).negate().applyQuaternion(cart.quat));
        downTag.at(dir.multiplyScalar(0.028).add(at), -0.07).pos.x -= 0.06;
        thought.set(at.setY(-0.14), dir.set(9.81 * Math.sin(pitch.pos - tilt), 0, -9.81 * Math.cos(pitch.pos - tilt)));
        thoughtTag.at(at, 0.07).pos.x -= 0.12;
        saved.set(left);
        faces[0].mood = done === 1 ? 'happy' : beam ? 'dizzy' : correcting ? 'happy' : 'calm';
        faces[1].mood = popped !== 0 ? 'dizzy' : off > 0 || Math.abs(hit.z - drone.pos.z) > 0.6 * PLATE ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const { look } = s.run;
    s.say('Driving: the gyroscope keeps the beam level, also over the hill.');
    for (let i = 0; i < 20 && s.sim.body('cart').pos.x < END; i++) {
      yield s.hold('drive', () => look().off > 0.7 * PLATE || s.sim.body('cart').pos.x >= END);
      if (s.sim.body('cart').pos.x >= END) break;
      s.say(i === 0 ? 'The beam creeps off. Stop, and wait until the shaking is over.' : 'Drifted again: stop and wait for the cyan arrow.');
      yield s.until(() => look().calm);
      yield s.wait(0.2);
      s.say('Still now: the accelerometer feels only gravity. It corrects the tilt.');
      yield s.hold('correct', 0.9);
      s.say(s.sim.body('cart').pos.x > WARM ? 'A warm gyroscope drifts faster: shorter hops.' : 'On with the gyroscope alone.');
    }
    yield s.wait(0.5);
  },
});
