import { InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, defineMessage, QOS, QUANTITY, Quaternion, v } from '@kit';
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

const MODEL = 10, EDGE = { x: -0.85, y: -0.67 }; // the field is a 1:10 model: one square of the mat is a metre. Its left and near edge
const ROWS = [-0.55, -0.23, 0.09], GAP = 0.13, FIRST = -0.36, PLANTS = 7; // y of the plant rows, metres between plants, x of the first one
const LANES = [-0.39, -0.07], SEEDS = 7; // y of the two lanes, and what each of them takes
const STARTS = [[-0.62, LANES[0]], [0.62, LANES[1]]] as const; // where the tractor comes back to after a bump
const NEAR = { x: -0.1, y: 0.38 }, FAR = { x: 0.45, y: 0.38 }, POST = 0.12; // the base stations
const WHEEL = 0.028, TRACK = 0.07, PACE = 0.2, PUFFS = 90;

const plants = ROWS.flatMap((y, row) => Array.from({ length: PLANTS }, (_, i) => ({ name: `plant${row}_${i}`, x: FIRST + i * GAP, y })));
const seeds = LANES.flatMap((y) => Array.from({ length: SEEDS }, (_, i) => ({ x: FIRST + i * GAP, y })));

export default defineChallenge({
  hook: 'Dust hides the tractor. You see only its GPS dot, and the dot lies.',
  goal: 'Lead the dot so that the real tractor sows both lanes and spares the plants.',
  why: 'GNSS is GPS and its sisters. A base station sees the same errors as the robot: subtracting them turns metres into centimetres.',
  hints: ['The base stands on a measured spot. The red arrow shows how far off its GPS is now.', 'Same air, same error: the tractor is one arrow away from its dot, the other way round.', 'Keep the dot off the lane by the red arrow. The arrow turns, so go along with it.'],
  simplified: 'A 1:10 model: one square is a metre outside. The error is set by the game and drifts faster than real air. The dust is only drawn.',
  camera: { from: [0, -1.15, 1.7], look: [0, -0.03, 0] },
  mat: { size: [1.7, 1.35] },
  controls: { lead: { type: 'handle', label: 'Lead the dot', at: [-0.62, LANES[0], 0.03], x: [-0.84, 0.84], y: [-0.66, 0.3] } },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${['near', 'far'].map((name) => `<body name="${name}" mocap="true" pos="0 9 0">
        ${[0, 120, 240].map((a) => `<geom class="show" type="capsule" size=".005" fromto="0 0 ${POST * 0.6} ${0.045 * Math.cos((a * Math.PI) / 180)} ${0.045 * Math.sin((a * Math.PI) / 180)} .005" material="steel"/>`).join('')}
        <geom class="show" type="capsule" size=".007" fromto="0 0 ${POST * 0.5} 0 0 ${POST}" material="iron"/>
        <geom class="show" type="cylinder" size=".03 .009" pos="0 0 ${POST}" material="brass"/></body>`).join('')}
      <body name="tractor" pos="${STARTS[0][0]} ${STARTS[0][1]} ${WHEEL}"><freejoint/>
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

  start({ sim, controls, viz, hud, ros, rng, sfx, tell }) {
    const tractor = sim.body('tractor'), wheels = [sim.actuator('left'), sim.actuator('right')], near = sim.body('near'), far = sim.body('far');
    const skin = ['hull', 'cabin', 'antenna', 'nose', 'tail', 'left', 'right'].map((name) => sim.geom(name).id);
    const crops = plants.map(({ name }) => sim.body(name));

    // The air bends the signals: a wandering error, the same for everybody close by. 90 km away it is another one.
    const begin = rng.range(0, 2 * Math.PI), way = rng.next() < 0.5 ? -1 : 1, phase = rng.range(0, 6);
    const error = v(0, 0, 0), other = v(0, 0, 0);
    const drift = () => {
      const t = sim.time, a = begin + way * (0.17 * t + 0.15 * Math.sin(0.4 * t)), much = 0.165 + 0.03 * Math.sin(0.4 * t + phase);
      error.set(much * Math.cos(a), much * Math.sin(a), 0);
      other.set(0.17 * Math.cos(a + 2.2), 0.17 * Math.sin(a + 2.2), 0);
    };

    const receiver = ros.node('/gnss_receiver'), station = ros.node('/base_station'), pilot = ros.node('/pilot');
    const fix = receiver.publisher('/fix', 'sensor_msgs/msg/NavSatFix', QOS.sensor);
    fix.msg.header.frame_id = 'gnss_link';
    fix.msg.status.service = 1;
    fix.msg.position_covariance_type = 2;
    fix.msg.position_covariance[0] = fix.msg.position_covariance[4] = fix.msg.position_covariance[8] = 4;
    const rtcm = station.publisher('/rtcm', 'rtcm_msgs/msg/Message');
    rtcm.msg.message = new Uint8Array([0xd3, 0, 4, 0x43, 0x50, 0, 0]);
    const command = pilot.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');

    const face = viz.face(tractor, v(-0.015, -0.028, 0.052), 0.022);
    const sown = hud.gauge({ label: 'Sown', unit: `of ${seeds.length}`, min: 0, max: seeds.length, digits: 0, color: 'goal' });
    const arrows = [viz.arrow('danger', { scale: 1, width: 0.008 }), viz.arrow('danger', { scale: 1, width: 0.008 })];
    const says = viz.label('GPS', 'signal'), names = [viz.label('Base, 1 km away', 'signal'), viz.label('Base, 90 km away', 'signal')];
    const spots = new Dots(seeds.length, 0.011), dots = new Dots(3, 0.015);
    viz.add(spots.mesh);
    viz.add(dots.mesh);
    const dust = viz.add(new InstancedMesh(new SphereGeometry(0.12, 14, 10), new MeshStandardMaterial({ color: 0xe2cfae, emissive: 0xe2cfae, emissiveIntensity: 0.3, transparent: true, opacity: 0.09, depthWrite: false }), PUFFS));
    dust.frustumCulled = false;
    dust.renderOrder = 3;
    const puffs = Array.from({ length: PUFFS }, (_, i) => ({ x: -0.72 + (1.44 * (i % 15)) / 14 + rng.range(-0.03, 0.03), y: -0.58 + (0.7 * Math.floor(i / 15)) / 5 + rng.range(-0.03, 0.03), z: rng.range(0.03, 0.09), phase: rng.range(0, 6.28) }));

    const place = new Matrix4(), ahead = new Quaternion(), at = v(0, 0, 0), gps = v(0, 0, 0), done = seeds.map(() => false);
    let count = 0, lane = 0, shown = 1.6, bumps = 0, clear = 1, most = 0;

    receiver.timer(0.05, () => {
      gps.set(tractor.pos.x + error.x + rng.gauss(0, 0.0015), tractor.pos.y + error.y + rng.gauss(0, 0.0015), 0.03);
      const { msg } = fix;
      msg.latitude = 47.4 + ((gps.y - EDGE.y) * MODEL) / 111_320;
      msg.longitude = 8.5 + ((gps.x - EDGE.x) * MODEL) / 75_350;
      msg.altitude = 440;
      fix.publish();
    });
    station.timer(1, () => rtcm.publish());
    /** Drives so that the GPS dot comes to the hand. It knows nothing of the error. */
    pilot.timer(0.02, () => {
      const { linear, angular } = command.msg;
      linear.x = angular.z = 0;
      const dx = controls.lead.value.x - gps.x, dy = controls.lead.value.y - gps.y, off = Math.hypot(dx, dy);
      if (shown <= 0 && off > 0.012 && count < seeds.length) {
        const q = tractor.quat, yaw = Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z)), ahead = Math.atan2(dy, dx) - yaw;
        const turn = Math.atan2(Math.sin(ahead), Math.cos(ahead)), back = Math.abs(turn) > Math.PI / 2, steer = back ? turn - Math.sign(turn) * Math.PI : turn; // whichever end is closer leads
        angular.z = Math.max(-4, Math.min(4, 8 * steer));
        linear.x = Math.abs(steer) > 0.6 ? 0 : (back ? -1 : 1) * Math.min(PACE, 3 * off) * Math.cos(steer);
      }
      command.publish();
    });

    return {
      error: () => error,
      sown: () => count,
      bumps: () => bumps,
      next: () => (lane === 0 ? done.findIndex((yes) => !yes) : done.lastIndexOf(false)),
      driving: () => shown <= 0,
      step(dt) {
        drift();
        const over = count === seeds.length, { x, y } = tractor.pos;
        if (shown > 0 && (shown -= dt) <= 0 && bumps > 0 && !over) {
          const [sx, sy] = STARTS[lane];
          tractor.place(at.set(sx, sy, WHEEL + 0.001), ahead);
        }
        clear = Math.max(0, Math.min(1, clear + (shown > 0 || over ? 3 : -2) * dt));
        near.place(at.set(NEAR.x, NEAR.y, 0));
        far.place(at.set(FAR.x, lane === 1 ? FAR.y : 9, 0)); // the second base joins for the second lane
        const { linear, angular } = command.msg;
        wheels[0].ctrl = (linear.x - (angular.z * TRACK) / 2) / WHEEL;
        wheels[1].ctrl = (linear.x + (angular.z * TRACK) / 2) / WHEEL;
        if (over || shown > 0) return;
        most = Math.max(most, error.length());
        for (let i = lane * SEEDS; i < (lane + 1) * SEEDS; i++) {
          if (done[i] || Math.hypot(x - seeds[i].x, y - seeds[i].y) > 0.06) continue;
          done[i] = true;
          count++;
          sfx('pop', 0.6);
          if (count === seeds.length) {
            viz.pop('All sown!', tractor.pos, 'goal');
            sfx('ding');
          } else if (count === SEEDS) {
            lane = 1;
            sfx('ding');
            tell('Now back through the upper lane. Two bases call: whose air does the tractor share?');
          }
        }
        for (const crop of crops) {
          const q = crop.quat;
          if (q.x * q.x + q.y * q.y < 0.03) continue; // leans less than 20 degrees
          bumps++;
          shown = 1.8;
          // The lane has to be sown again, a few seconds: a lucky piece here and there is not a straight lane.
          for (let i = lane * SEEDS; i < (lane + 1) * SEEDS; i++) {
            if (done[i]) count--;
            done[i] = false;
          }
          viz.puff(crop.pos, undefined, { count: 6 });
          sfx('thud');
          tell('A plant! This lane again. Look where the tractor really is, and where its dot is.');
          return;
        }
      },
      progress: () => count / seeds.length,
      /** Metres from the left edge of the field. */
      live(n) {
        n.g = (tractor.pos.x + error.x - EDGE.x) * MODEL;
        n.e = error.x * MODEL;
        n.x = n.g - n.e;
        n.up = error.y * MODEL;
        n.most = most * MODEL;
        n.bumps = bumps;
      },
      frame() {
        const over = count === seeds.length;
        for (const id of skin) viz.scene.meshes[id]!.visible = clear > 0.3;
        face.visible = clear > 0.3;
        face.mood = over ? 'happy' : shown > 0 && bumps > 0 ? 'dizzy' : 'calm';
        for (let i = 0; i < 2; i++) {
          const base = i ? FAR : NEAR, e = i ? other : error, on = i === 0 || lane === 1;
          names[i].visible = arrows[i].visible = on;
          names[i].at(at.set(base.x, base.y + 0.09, POST));
          if (on) arrows[i].set(at.set(base.x, base.y, 0.03), e);
          dots.set(i, base.x + e.x, base.y + e.y, 0.03, on ? 1 : 0, QUANTITY.signal);
        }
        dots.set(2, gps.x, gps.y, 0.03, 1.2, QUANTITY.signal);
        says.at(at.set(gps.x, gps.y + 0.1, 0.03));
        sown.set(count);
        for (let i = 0; i < seeds.length; i++) spots.set(i, seeds[i].x, seeds[i].y, 0.006, done[i] ? 1.5 : Math.floor(i / SEEDS) === lane ? 1 : 0.6, done[i] ? QUANTITY.goal : 0xffffff);
        for (let i = 0; i < PUFFS; i++) {
          const p = puffs[i], t = 0.5 * sim.time + p.phase, k = 1 - 0.75 * clear;
          dust.setMatrixAt(i, place.makeScale(k, k, k).setPosition(p.x + 0.015 * Math.sin(t), p.y, p.z + 0.01 * Math.cos(1.3 * t)));
        }
        dust.instanceMatrix.needsUpdate = true;
      },
    };
  },

  *solution(s) {
    const { run } = s, tractor = s.sim.body('tractor');
    s.say('The base is off by the red arrow, and so is the tractor. So its dot must run beside the lane, by one arrow.');
    let x: number = STARTS[0][0], y: number = STARTS[0][1], told = false;
    while (run.sown() < seeds.length) {
      const goal = seeds[run.next()], e = run.error();
      if (run.sown() >= SEEDS && !told) {
        told = true;
        s.say('The base next door counts: 90 km away the air is different.');
      }
      // Around the end of the rows into the second lane, then along it.
      const turning = run.sown() >= SEEDS && tractor.pos.y < LANES[1] - 0.04, gx = turning ? 0.6 : goal.x, gy = turning && tractor.pos.x < 0.55 ? LANES[0] : goal.y;
      if (run.driving()) {
        x += Math.max(-0.012, Math.min(0.012, gx + Math.sign(gx - x) * 0.03 - x));
        y += Math.max(-0.012, Math.min(0.012, gy - y));
      }
      yield s.set('lead', [x + e.x, y + e.y, 0.03], 0.06);
    }
    yield s.wait(1);
  },
});
