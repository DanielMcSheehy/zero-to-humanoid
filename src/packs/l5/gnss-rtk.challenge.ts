import { InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, defineMessage, QOS, QUANTITY, v } from '@kit';
import { Dots } from './l5-range-dots.ts';

type Header = { stamp: { sec: number; nanosec: number }; frame_id: string };
declare module '../../ros/messages.ts' {
  interface Messages {
    'sensor_msgs/msg/NavSatFix': {
      header: Header; status: { status: number; service: number };
      latitude: number; longitude: number; altitude: number; position_covariance: number[]; position_covariance_type: number;
    };
    'rtcm_msgs/msg/Message': { header: Header; message: Uint8Array };
  }
}
const header = (): Header => ({ stamp: { sec: 0, nanosec: 0 }, frame_id: '' });
defineMessage('sensor_msgs/msg/NavSatFix', () => ({
  header: header(), status: { status: -2, service: 0 }, latitude: 0, longitude: 0, altitude: 0, position_covariance: new Array<number>(9).fill(0), position_covariance_type: 0,
}));
defineMessage('rtcm_msgs/msg/Message', () => ({ header: header(), message: new Uint8Array(0) }));

const MODEL = 10, EDGE = { x: -0.8, y: -0.67 }; // the field is a 1:10 model: one square of the mat is a metre. Its left and near edge
const ROWS = [-0.55, -0.23, 0.09], GAP = 0.13, FIRST = -0.14, PLANTS = 7; // y of the plant rows, metres between plants, x of the first one
const HOLE = [2, 3]; // the middle row leaves these out, and the tractor turns there
const LANES = [-0.39, -0.07], TURN = FIRST + 2.5 * GAP; // y of the two lanes, x of the way across
/** The way of the tractor after its start: into the first lane, through the hole, along the second lane. */
const WAY = [[-0.26, LANES[0]], [TURN, LANES[0]], [TURN, LANES[1]], [0.7, LANES[1]]] as const;
const NEAR = { x: -0.04, y: 0.36 }, FAR = { x: 0.48, y: 0.36 }, POST = 0.12; // the base stations
const FORGIVE = 0.095; // metres that the pin may be off
const ROUNDS = 3, WHEEL = 0.028, TRACK = 0.07, PACE = 0.34, PUFFS = 60;

const plants = ROWS.flatMap((y, row) => Array.from({ length: PLANTS }, (_, i) => ({ name: `plant${row}_${i}`, x: FIRST + i * GAP, y, i, row }))).filter(({ row, i }) => row !== 1 || !HOLE.includes(i));

export default defineChallenge({
  hook: 'The tractor is lost in the dust, and its GPS is two metres off.',
  goal: 'Put the pin where the tractor really is, then let it sow. Three fields.',
  why: 'GNSS is GPS and its sisters. A base station sees the same errors as the robot: subtracting them turns metres into centimetres.',
  hints: ['The base stands on a measured spot. The red arrow shows how far off its GPS is.', 'Both look up through the same air: the GPS dot of the tractor is off by the same arrow.', 'So go back from the dot: as far as the arrow, the other way round. Count the squares.'],
  simplified: 'A 1:10 model: one square is a metre outside. The errors are set by the game and stay still for a round. The dust is only drawn.',
  camera: { from: [0, -1.15, 1.65], look: [0, -0.04, 0] },
  mat: { size: [1.6, 1.35] },
  controls: {
    pin: { type: 'handle', label: 'Real place', at: [-0.7, 0.18, 0.03], x: [-0.76, 0.1], y: [-0.64, 0.3] },
    drive: { type: 'tap', label: 'Sow', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${['near', 'far'].map((name) => `<body name="${name}" mocap="true" pos="0 0 0">
        ${[0, 120, 240].map((a) => `<geom class="show" type="capsule" size=".005" fromto="0 0 ${POST * 0.6} ${0.045 * Math.cos((a * Math.PI) / 180)} ${0.045 * Math.sin((a * Math.PI) / 180)} .005" material="steel"/>`).join('')}
        <geom class="show" type="capsule" size=".007" fromto="0 0 ${POST * 0.5} 0 0 ${POST}" material="iron"/>
        <geom name="${name}" class="show" type="cylinder" size=".03 .009" pos="0 0 ${POST}" material="brass"/></body>`).join('')}
      <body name="tractor" pos="-.6 0 ${WHEEL}"><freejoint/>
        <geom name="hull" type="box" size=".05 .03 .015" pos=".01 0 .018" mass=".6" conaffinity="3" material="shell"/>
        <geom name="cabin" class="show" type="box" size=".022 .026 .018" pos="-.015 0 .05" mass=".03" material="sky"/>
        <geom name="antenna" class="show" type="cylinder" size=".012 .004" pos="0 0 .074" mass=".01" material="graphite"/>
        <geom name="nose" type="sphere" size=".01" pos=".045 0 -.018" mass=".02" friction=".01 .005 .0001" priority="1" material="steel"/>
        <geom name="tail" type="sphere" size=".01" pos="-.04 0 -.018" mass=".02" friction=".01 .005 .0001" priority="1" material="steel"/>
        ${[['left', 1], ['right', -1]].map(([name, s]) => `<body name="${name}" pos="0 ${(Number(s) * TRACK) / 2} 0"><joint name="${name}" axis="0 1 0" damping=".0005"/>
          <geom name="${name}" type="cylinder" size="${WHEEL} .003" euler="90 0 0" mass=".04" friction="1.2 .005 .0001" material="rubber"/></body>`).join('')}
      </body>
      ${plants.map(({ name, x, y }) => `<body name="${name}" pos="${x} ${y} .004"><joint type="ball" stiffness=".012" damping=".0004" armature=".00001"/>
        <geom class="show" type="capsule" size=".004" fromto="0 0 0 0 0 .025" mass=".002" material="mint"/>
        <geom name="${name}" type="sphere" size=".017" pos="0 0 .034" mass=".004" contype="2" conaffinity="0" material="mint"/></body>`).join('')}
    </worldbody>
    <actuator><velocity name="left" joint="left" kv=".02" forcerange="-.1 .1"/><velocity name="right" joint="right" kv=".02" forcerange="-.1 .1"/></actuator>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail }) {
    const tractor = sim.body('tractor'), wheels = [sim.actuator('left'), sim.actuator('right')], near = sim.body('near'), far = sim.body('far');
    const skin = ['hull', 'cabin', 'antenna', 'nose', 'tail', 'left', 'right'].map((name) => sim.geom(name).id);
    const crops = plants.map(({ name }) => ({ name, body: sim.body(name), down: false }));

    // Every round the air pushes GPS into another quarter, so the last answer never fits again.
    const quarters = [0, 1, 2, 3];
    const push = () => {
      const a = (90 * quarters.splice(Math.floor(rng.range(0, quarters.length)), 1)[0] + rng.range(28, 62)) * (Math.PI / 180), much = rng.range(0.17, 0.23);
      return { x: much * Math.cos(a), y: much * Math.sin(a) };
    };
    // The places are further apart than a pin forgives: no pin fits two rounds.
    const rows = [-0.41, -0.21, -0.01], rounds = Array.from({ length: ROUNDS }, () => {
      const y = rows.splice(Math.floor(rng.range(0, rows.length)), 1)[0];
      return { x: rng.range(-0.55, -0.33), y: y + rng.range(-0.025, 0.025), error: push() };
    }), other = push();

    const receiver = ros.node('/gnss_receiver'), station = ros.node('/base_station'), pilot = ros.node('/pilot');
    const fix = receiver.publisher('/fix', 'sensor_msgs/msg/NavSatFix', QOS.sensor);
    fix.msg.header.frame_id = 'gnss_link';
    fix.msg.status.service = 1;
    fix.msg.position_covariance_type = 2;
    const rtcm = station.publisher('/rtcm', 'rtcm_msgs/msg/Message');
    rtcm.msg.message = new Uint8Array([0xd3, 0, 4, 0x43, 0x50, 0, 0]);
    const command = pilot.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');

    const face = viz.face(tractor, v(-0.015, -0.028, 0.052), 0.022);
    const missed = hud.gauge({ label: 'Pin was off by', unit: 'm', min: 0, max: 3, digits: 1, color: 'danger' });
    const arrows = [viz.arrow('danger', { scale: 1, width: 0.007 }), viz.arrow('danger', { scale: 1, width: 0.007 })], mine = viz.arrow('player', { scale: 1, width: 0.006 });
    const says = viz.label('Its GPS', 'signal'), names = [viz.label('Base, 1 km away', 'signal'), viz.label('Base, 90 km away', 'signal')];
    const dots = new Dots(3, 0.014), trail = new Dots(70, 0.006);
    viz.add(dots.mesh);
    viz.add(trail.mesh);
    const dust = viz.add(new InstancedMesh(new SphereGeometry(0.1, 14, 10), new MeshStandardMaterial({ color: 0xe2cfae, emissive: 0xe2cfae, emissiveIntensity: 0.3, transparent: true, opacity: 0.1, depthWrite: false }), PUFFS));
    dust.frustumCulled = false;
    dust.renderOrder = 3;
    const puffs = Array.from({ length: PUFFS }, (_, i) => ({ x: -0.65 + (0.38 * (i % 6)) / 5 + rng.range(-0.03, 0.03), y: -0.5 + (0.52 * Math.floor(i / 6)) / 9 + rng.range(-0.03, 0.03), z: rng.range(0.03, 0.09), phase: rng.range(0, 6.28) }));

    const place = new Matrix4(), at = v(0, 0, 0), to = v(0, 0, 0), gps = v(0, 0, 0), from = v(0, 0, 0), measured = v(0, 0, 0);
    let round = -1, state: 'hidden' | 'drive' | 'done' | 'over' = 'done', wait = 0, leg = 0, clear = 0, dot = 0, sown = 0, offX = 0, offY = 0, takenX = 0, takenY = 0, away = 0;

    const enter = () => {
      const { x, y, error } = rounds[++round];
      tractor.place(at.set(x, y, WHEEL + 0.001));
      sim.data.qvel.fill(0, sim.model.jnt_dofadr[sim.model.body_jntadr[tractor.id]], sim.model.jnt_dofadr[sim.model.body_jntadr[tractor.id]] + 6);
      gps.set(x + error.x, y + error.y, 0.03);
      near.place(at.set(NEAR.x, NEAR.y, 0));
      far.place(at.set(FAR.x, round === 2 ? FAR.y : 9, 0)); // only the last round has a second base
      state = 'hidden';
      leg = 0;
      if (round === 1) tell('Two hours later: other satellites, other air, another error.');
      if (round === 2) tell('Now two bases send their error. Whose air does the tractor share?');
    };
    enter();
    /** Says which way of thinking led there, not where the tractor was. */
    const lose = (what: string) => {
      state = 'over';
      const { error } = rounds[round], took = (x: number, y: number) => Math.hypot(takenX - x, takenY - y) < 0.07;
      fail(`${what} ${took(-error.x, -error.y) ? 'You added the error. It has to come off: the other way round.'
        : took(0, 0) ? 'That was the raw GPS dot, and it is two metres off.'
        : round === 2 && took(other.x, other.y) ? '90 km away the air is different: that base sees another error.'
        : `The pin was ${(away * MODEL).toFixed(1)} m away from the tractor.`}`);
    };

    receiver.timer(0.05, () => {
      const p = tractor.pos;
      measured.set(p.x + offX + rng.gauss(0, 0.001), p.y + offY + rng.gauss(0, 0.001), 0.012);
      const known = state === 'drive', { msg } = fix, x = known ? measured.x : gps.x, y = known ? measured.y : gps.y;
      msg.status.status = known ? 2 : 0; // GBAS_FIX: corrected from the ground
      msg.latitude = 47.4 + ((y - EDGE.y) * MODEL) / 111_320;
      msg.longitude = 8.5 + ((x - EDGE.x) * MODEL) / 75_350;
      msg.altitude = 440;
      msg.position_covariance[0] = msg.position_covariance[4] = msg.position_covariance[8] = known ? 0.0004 : 4;
      fix.publish();
      if (known) trail.set(dot++ % 70, p.x, p.y, 0.006, 1, QUANTITY.goal, 1);
    });
    station.timer(1, () => { if (state === 'drive') rtcm.publish(); });
    /** Follows the line to the next waypoint, by the place that the tractor believes. */
    pilot.timer(0.02, () => {
      const { linear, angular } = command.msg;
      linear.x = angular.z = 0;
      if (state === 'drive' && wait <= 0) {
        const ax = leg ? WAY[leg - 1][0] : from.x, ay = leg ? WAY[leg - 1][1] : from.y, bx = WAY[leg][0], by = WAY[leg][1], long = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / long, uy = (by - ay) / long;
        const dx = measured.x - ax, dy = measured.y - ay, side = ux * dy - uy * dx, along = dx * ux + dy * uy, q = tractor.quat, yaw = Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z));
        const want = Math.atan2(uy, ux) - Math.max(-0.7, Math.min(0.7, 9 * side)), turn = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
        angular.z = Math.max(-3.5, Math.min(3.5, 7 * turn));
        linear.x = Math.abs(turn) > 0.5 ? 0 : PACE * Math.cos(turn);
        if (along >= long - 0.006 && ++leg === WAY.length) {
          leg = WAY.length - 1;
          if (away > FORGIVE) return lose('Sown beside the field!');
          state = 'done';
          sown++;
          wait = 1.2;
          viz.pop('Sown!', tractor.pos, 'goal');
          sfx('ding');
        }
      }
      command.publish();
    });

    return {
      hidden: () => state === 'hidden' && clear < 0.05,
      round: () => round,
      place: () => rounds[Math.min(round, ROUNDS - 1)],
      step(dt) {
        const hidden = state === 'hidden';
        controls.pin.enabled = controls.drive.enabled = hidden;
        clear = Math.max(0, Math.min(1, clear + (hidden ? -2 : 1.6) * dt));
        wait -= dt;
        if (hidden && controls.drive.value) {
          const p = tractor.pos, pin = controls.pin.value;
          offX = pin.x - p.x;
          offY = pin.y - p.y;
          takenX = gps.x - pin.x;
          takenY = gps.y - pin.y;
          away = Math.hypot(offX, offY);
          from.set(pin.x, pin.y, 0);
          measured.copy(from);
          state = 'drive';
          wait = 0.8;
          sfx('whoosh', 0.4);
        }
        if (state === 'done' && wait < 0 && round < ROUNDS - 1) enter();
        const { linear, angular } = command.msg;
        wheels[0].ctrl = (linear.x - (angular.z * TRACK) / 2) / WHEEL;
        wheels[1].ctrl = (linear.x + (angular.z * TRACK) / 2) / WHEEL;
        for (let i = 0; i < crops.length; i++) {
          const crop = crops[i];
          if (crop.down) continue;
          const { x, y } = crop.body.quat;
          if (x * x + y * y < 0.03) continue; // leans less than 20 degrees
          crop.down = true;
          viz.puff(crop.body.pos, undefined, { count: 6 });
          sfx('thud');
          if (state !== 'drive') continue;
          lose('Plant run over!');
        }
      },
      progress: () => sown / ROUNDS,
      /** Metres from the left edge of the field. The error is the one that the player takes off. */
      live(n) {
        const pin = controls.pin.value, now = state === 'hidden';
        n.g = (gps.x - EDGE.x) * MODEL;
        n.e = (now ? gps.x - pin.x : takenX) * MODEL;
        n.x = n.g - n.e;
        n.up = (now ? gps.y - pin.y : takenY) * MODEL;
        n.taken = Math.hypot(takenX, takenY) * MODEL;
        n.true = Math.hypot(rounds[round].error.x, rounds[round].error.y) * MODEL;
        n.away = away * MODEL;
      },
      frame() {
        const hidden = state === 'hidden', { error } = rounds[round], shake = 0.0015 * Math.sin(sim.time * 9);
        for (const id of skin) viz.scene.meshes[id]!.visible = clear > 0.35;
        face.visible = clear > 0.35;
        face.mood = state === 'over' ? 'dizzy' : state === 'done' ? 'happy' : 'calm';
        const two = round === 2;
        for (let i = 0; i < 2; i++) {
          const base = i ? FAR : NEAR, e = i ? other : error;
          names[i].visible = arrows[i].visible = i === 0 || two;
          names[i].at(at.set(base.x, base.y + 0.09, POST));
          if (i === 0 || two) arrows[i].set(at.set(base.x, base.y, 0.03), to.set(e.x, e.y, 0));
          dots.set(i, base.x + e.x + shake, base.y + e.y, 0.03, i === 0 || two ? 1 : 0, QUANTITY.signal);
        }
        dots.set(2, gps.x + shake, gps.y, 0.03, 1, QUANTITY.signal);
        says.at(at.set(gps.x, gps.y - 0.075, 0.01));
        mine.visible = hidden;
        if (hidden) mine.set(gps, to.copy(controls.pin.value).sub(gps));
        missed.set(state === 'hidden' ? Infinity : away * MODEL);
        for (let i = 0; i < PUFFS; i++) {
          const { x, y, z, phase } = puffs[i], t = 0.5 * sim.time + phase, k = 1 - clear;
          place.makeScale(k, k, k).setPosition(x + 0.015 * Math.sin(t), y, z + 0.01 * Math.cos(1.3 * t));
          dust.setMatrixAt(i, place);
        }
        dust.instanceMatrix.needsUpdate = true;
      },
    };
  },

  *solution(s) {
    const { run } = s;
    const texts = ['The base is off by the red arrow. The tractor is off by the same one: go back that far from its dot.', 'Another air, another arrow. Again: the same length, the other way round.', 'Two bases. The one next door shares the air of the tractor.'];
    for (let round = 0; round < ROUNDS; round++) {
      yield s.until(() => run.round() === round && run.hidden());
      s.say(texts[round]);
      yield s.wait(1.5);
      const { x, y } = run.place();
      yield s.set('pin', [x, y, 0.03], 1.4);
      yield s.wait(0.6);
      yield s.tap('drive');
      yield s.wait(3);
    }
    yield s.wait(8);
  },
});
