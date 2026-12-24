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

/** Where the seven satellites stand, now and two hours later. */
const SKY = [
  [[0.77, 0.43, 0.61], [0.73, 0.7, 0.38], [0.05, 0.87, 0.64], [0.54, -0.09, 0.82], [0.92, 0.32, 0.4], [0.25, 0.96, 0.43], [0.36, 0.73, 0.71]],
  [[-0.7, 0.68, 0.45], [-0.18, 0.67, 0.82], [-0.85, 0.11, 0.58], [-0.72, 0.46, 0.65], [-0.29, 0.96, 0.38], [-0.5, -0.11, 0.83], [-0.46, 0.8, 0.57]],
] as const;
const COUNT = 7, NEEDED = 6; // satellites that base and tractor must share. With 6, no place is good for both lanes
const MAST = 0.17, SETTLE = 1.5; // m: antenna height of the base; s: how long it must stand still
const LINES = [-0.53, -0.31, -0.09], PLANTS = 10, GAP = 0.12; // y of the plant rows
/** The way of the tractor: along the first lane, over, and back along the second. */
const WAY = [[-0.74, -0.42], [0.7, -0.42], [0.7, -0.2], [-0.7, -0.2]] as const;
const WHEEL = 0.028, TRACK = 0.07, PACE = 0.2;
const MODEL = 20, FIELD = -0.675; // the field is a 1:20 model, and y of its near edge
const plants = LINES.flatMap((y, row) => Array.from({ length: PLANTS }, (_, i) => ({ name: `plant${row}_${i}`, x: (i - (PLANTS - 1) / 2) * GAP, y })));
const lengths = WAY.slice(1).map(([x, y], i) => Math.hypot(x - WAY[i][0], y - WAY[i][1]));
const total = lengths.reduce((a, b) => a + b);

export default defineChallenge({
  hook: 'GPS tells this tractor where it is, give or take two metres.',
  goal: 'Move the base station until the label says RTK fix. Then sow both lanes.',
  why: 'GNSS is GPS and its sisters. A base station sees the same errors as the robot: subtracting them turns metres into centimetres.',
  hints: ['Plain GPS is metres off: the seeds would land on the plants. Drag the yellow base first.', 'The base needs 6 of 7 satellites. A red line is blocked by a roof or a tree.', 'First lane: base on the far right. Then the satellites move: go in front of the silo.'],
  simplified: 'A 1:20 model: the 10 cm error here is 2 m outside. Satellites are drawn close, and error sizes are set by the game.',
  camera: { from: [0, -2.05, 1.45], look: [0, 0.13, 0.17] },
  mat: { size: [1.75, 1.35] },
  controls: {
    base: { type: 'handle', label: 'Base station', at: [0.42, 0.24, 0.05], x: [-0.72, 0.75], y: [0.24, 0.56], geoms: ['mast', 'dish'] },
    drive: { type: 'hold', label: 'Sow', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom name="barn" type="box" size=".17 .11 .1" pos="-.3 .44 .1" material="rose"/>
      <geom type="box" size=".18 .085 .006" pos="-.3 .372 .222" euler="28 0 0" material="graphite"/>
      <geom type="box" size=".18 .085 .006" pos="-.3 .508 .222" euler="-28 0 0" material="graphite"/>
      <geom class="show" type="box" size=".05 .004 .06" pos="-.3 .328 .06" material="wood"/>
      <geom type="cylinder" size=".065 .22" pos=".02 .47 .22" material="steel"/><geom type="sphere" size=".065" pos=".02 .47 .44" material="steel"/>
      <geom type="cylinder" size=".022 .08" pos=".42 .42 .08" material="wood"/><geom type="sphere" size=".13" pos=".42 .42 .27" material="mint"/>
      <geom type="cylinder" size=".02 .08" pos="-.66 .3 .08" material="wood"/><geom type="sphere" size=".1" pos="-.66 .3 .24" material="mint"/>
      <body name="base" mocap="true" pos=".42 .24 0">
        ${[0, 120, 240].map((a) => `<geom class="show" type="capsule" size=".005" fromto="0 0 .08 ${0.04 * Math.cos((a * Math.PI) / 180)} ${0.04 * Math.sin((a * Math.PI) / 180)} .005" material="steel"/>`).join('')}
        <geom name="mast" class="show" type="capsule" size=".008" fromto="0 0 .07 0 0 .14" material="player"/>
        <geom name="dish" class="show" type="cylinder" size=".034 .01" pos="0 0 ${MAST - 0.015}" material="player"/>
      </body>
      ${SKY[0].map(([x, y, z], i) => `<body name="ray${i}" mocap="true"><site name="ray${i}"/></body>
        <body name="sat${i}" mocap="true" pos="${x} ${y} ${z}"><geom class="show" type="box" size=".018 .014 .018" material="shell"/>
        <geom class="show" type="box" size=".028 .002 .013" pos=".05 0 0" euler="30 0 0" material="sky"/><geom class="show" type="box" size=".028 .002 .013" pos="-.05 0 0" euler="30 0 0" material="sky"/></body>`).join('')}
      <body name="tractor" pos="${WAY[0][0]} ${WAY[0][1]} ${WHEEL}"><freejoint/>
        <geom name="hull" type="box" size=".05 .03 .015" pos=".01 0 .018" mass=".6" conaffinity="3" material="shell"/>
        <geom class="show" type="box" size=".022 .026 .018" pos="-.015 0 .05" mass=".03" material="sky"/>
        <geom class="show" type="cylinder" size=".012 .004" pos="-.015 0 .074" mass=".01" material="graphite"/>
        <geom type="sphere" size=".01" pos=".045 0 -.018" mass=".02" friction=".01 .005 .0001" priority="1" material="steel"/>
        <geom type="sphere" size=".01" pos="-.04 0 -.018" mass=".02" friction=".01 .005 .0001" priority="1" material="steel"/>
        ${[['left', 1], ['right', -1]].map(([name, s]) => `<body name="${name}" pos="0 ${(Number(s) * TRACK) / 2} 0"><joint name="${name}" axis="0 1 0" damping=".0005"/>
          <geom type="cylinder" size="${WHEEL} .003" euler="90 0 0" mass=".04" friction="1.2 .005 .0001" material="rubber"/></body>`).join('')}
      </body>
      ${plants.map(({ name, x, y }) => `<body name="${name}" pos="${x} ${y} .004"><joint type="ball" stiffness=".012" damping=".0004" armature=".00001"/>
        <geom class="show" type="capsule" size=".004" fromto="0 0 0 0 0 .025" mass=".002" material="mint"/>
        <geom name="${name}" type="sphere" size=".017" pos="0 0 .034" mass=".004" contype="2" conaffinity="0" material="mint"/></body>`).join('')}
    </worldbody>
    <actuator><velocity name="left" joint="left" kv=".02" forcerange="-.1 .1"/><velocity name="right" joint="right" kv=".02" forcerange="-.1 .1"/></actuator>
    <sensor>${SKY[0].map((_, i) => `<rangefinder name="ray${i}" site="ray${i}"/>`).join('')}</sensor>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail }) {
    const tractor = sim.body('tractor'), base = sim.body('base'), wheels = [sim.actuator('left'), sim.actuator('right')];
    const sats = SKY[0].map((_, i) => sim.body(`sat${i}`)), rays = SKY[0].map((_, i) => ({ body: sim.body(`ray${i}`), sensor: sim.sensor(`ray${i}`) }));
    const crops = plants.map(({ name }) => ({ name, body: sim.body(name), down: false }));

    // --- ROS: the receiver on the tractor, the base station, and the driver ---
    const receiver = ros.node('/gnss_receiver'), station = ros.node('/base_station'), pilot = ros.node('/pilot');
    const fix = receiver.publisher('/fix', 'sensor_msgs/msg/NavSatFix', QOS.sensor);
    fix.msg.header.frame_id = 'gnss_link';
    fix.msg.status.service = 1;
    fix.msg.position_covariance_type = 2;
    const rtcm = station.publisher('/rtcm', 'rtcm_msgs/msg/Message');
    rtcm.msg.message = new Uint8Array([0xd3, 0, 4, 0x43, 0x50, 0, 0]);
    const heard = receiver.subscribe('/rtcm', 'rtcm_msgs/msg/Message');
    const command = pilot.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');

    const face = viz.face(tractor, v(-0.015, -0.028, 0.052), 0.022);
    const views = SKY[0].map(() => ({ free: viz.line('goal', { width: 0.0025, shadow: false }), blocked: viz.line('danger', { width: 0.0025, shadow: false }) }));
    const shared = hud.gauge({ label: 'Satellites', unit: `of ${COUNT}`, min: 0, max: COUNT, digits: 0, color: 'signal', goal: [NEEDED, COUNT] });
    const accuracy = hud.gauge({ label: 'Real error', unit: 'm', min: 0, max: 2.5, digits: 2, color: 'danger' });
    const state = viz.label('GPS ± 2 m', 'danger'), count = viz.label('', 'signal');
    const dots = new Dots(60, 0.006);
    viz.add(dots.mesh);

    const top = v(0, 0, 0), away = v(0, 0, 0), end = v(0, 0, 0), foot = v(0, 0, 0), Z = v(0, 0, 1), aim = new Quaternion(), last = v(9, 0, 0), measured = v(WAY[0][0], WAY[0][1], 0);
    const clear = SKY[0].map(() => 0);
    let seen = 0, still = 0, fixed = false, trust = 0, sky = 0, moving = 0, leg = 0, along = 0, dot = 0, lost = false, told = false, off = 0, said = 0, taken = 0, air = 0;

    receiver.timer(0.05, () => {
      const p = tractor.pos, t = sim.time;
      // The air bends the signals: a slow, wandering error that is the same for everybody close by.
      const wild = 1 - trust, ex = 0.07 + 0.03 * Math.sin(0.5 * t), ey = 0.085 + 0.025 * Math.sin(0.8 * t + 1);
      measured.set(p.x + wild * ex + rng.gauss(0, 0.001 + 0.004 * wild), p.y + wild * ey + rng.gauss(0, 0.001 + 0.004 * wild), 0);
      off = Math.hypot(measured.x - p.x, measured.y - p.y) * MODEL;
      taken = trust * ey * MODEL;
      said = (measured.y - FIELD) * MODEL + taken;
      if (fixed) air = Math.hypot(ex, ey) * MODEL;
      const { msg } = fix, sigma = fixed ? 0.02 : 2;
      msg.status.status = fixed && heard.latest ? 2 : 0; // GBAS_FIX: corrected from the ground
      msg.latitude = 47.4 + (measured.y * MODEL) / 111_320;
      msg.longitude = 8.5 + (measured.x * MODEL) / 75_350;
      msg.altitude = 440;
      msg.position_covariance[0] = msg.position_covariance[4] = msg.position_covariance[8] = sigma * sigma;
      fix.publish();
      dots.set(dot = (dot + 1) % 60, measured.x, measured.y, 0.012, 1, fixed ? QUANTITY.goal : QUANTITY.danger);
    });
    station.timer(1, () => { if (seen >= NEEDED) rtcm.publish(); });

    /** Follows the line from the last waypoint to the next one, by the measured place. */
    const steer = () => {
      const { linear, angular } = command.msg;
      linear.x = angular.z = 0;
      if (controls.drive.value && moving === 0 && !lost && leg < lengths.length) {
        const [ax, ay] = WAY[leg], [bx, by] = WAY[leg + 1], ux = (bx - ax) / lengths[leg], uy = (by - ay) / lengths[leg];
        const dx = measured.x - ax, dy = measured.y - ay, side = ux * dy - uy * dx;
        along = Math.max(0, Math.min(lengths[leg], dx * ux + dy * uy));
        const q = tractor.quat, yaw = Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z));
        const want = Math.atan2(uy, ux) - Math.max(-0.7, Math.min(0.7, 9 * side)), turn = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
        angular.z = Math.max(-2.5, Math.min(2.5, 6 * turn));
        linear.x = Math.abs(turn) > 0.6 ? 0 : PACE * Math.cos(turn);
        if (along >= lengths[leg] - 0.004) {
          along = 0;
          leg++;
          if (leg === 1) {
            moving = 2.5;
            sfx('ding');
            tell('Lane one done. Two hours later the satellites have moved.');
          }
        }
      }
      command.publish();
    };
    pilot.timer(0.02, steer);

    return {
      fixed: () => fixed,
      leg: () => leg,
      step(dt) {
        controls.drive.enabled = moving === 0;
        base.place(foot.set(controls.base.value.x, controls.base.value.y, 0));
        top.set(foot.x, foot.y, MAST);
        still = last.distanceTo(foot) > 0.002 || moving > 0 ? 0 : still + dt;
        last.copy(foot);
        if (moving > 0) {
          moving = Math.max(0, moving - dt);
          sky = 1 - moving / 2.5;
        }
        seen = 0;
        for (let i = 0; i < COUNT; i++) {
          const a = SKY[0][i], b = SKY[1][i];
          sats[i].place(end.set(a[0] + (b[0] - a[0]) * sky, a[1] + (b[1] - a[1]) * sky, a[2] + (b[2] - a[2]) * sky + 0.15 * Math.sin(Math.PI * sky)));
          away.subVectors(end, top);
          const far = away.length(), hit = rays[i].sensor.value;
          clear[i] = hit < 0 || hit > far - 0.09 ? 1 : 0; // the satellite itself does not count
          seen += clear[i];
          rays[i].body.place(top, aim.setFromUnitVectors(Z, away.divideScalar(far)));
        }
        const before = fixed;
        fixed = seen >= NEEDED && still > SETTLE;
        if (fixed && !before) sfx('pop');
        trust = Math.max(0, Math.min(1, trust + (fixed ? 2 : -0.8) * dt));

        const { linear, angular } = command.msg;
        wheels[0].ctrl = (linear.x - (angular.z * TRACK) / 2) / WHEEL;
        wheels[1].ctrl = (linear.x + (angular.z * TRACK) / 2) / WHEEL;
        if (controls.drive.value && !fixed && !told && moving === 0) {
          told = true;
          tell('No RTK fix: the tractor is not where it thinks it is.');
        }
        for (let i = 0; i < crops.length; i++) {
          const crop = crops[i];
          if (crop.down) continue;
          const { x, y } = crop.body.quat;
          if (x * x + y * y < 0.03) continue; // leans less than 20 degrees
          crop.down = true;
          viz.puff(crop.body.pos, undefined, { count: 6 });
          sfx('thud');
          if (!lost && leg < lengths.length) fail(seen < NEEDED ? 'Plant run over! Only ' + seen + ' shared satellites: that is no RTK fix.' : 'Plant run over! Wait until the label says RTK fix.');
          lost = true;
        }
      },
      progress: () => leg === lengths.length ? 1 : (lengths.slice(0, leg).reduce((a, b) => a + b, 0) + along) / total,
      /** Metres from the near edge of the field: what plain GPS says, and what the base takes off. */
      live(n) {
        n.g = said;
        n.e = taken;
        n.x = said - taken;
        n.fixed = Number(fixed);
        n.off = air;
      },
      frame() {
        for (let i = 0; i < COUNT; i++) {
          const { free, blocked } = views[i];
          end.copy(sats[i].pos);
          if (clear[i]) { free.set(top, end); blocked.hide(); } else { blocked.set(top, end); free.hide(); }
        }
        shared.set(seen);
        accuracy.set(off);
        count.number(seen, `of ${COUNT}`).at(controls.base.value, 0.19);
        count.color = seen >= NEEDED ? 'goal' : 'danger';
        const text = fixed ? 'RTK fix ± 2 cm' : seen >= NEEDED ? 'Averaging...' : 'GPS ± 2 m';
        state.text = text;
        state.color = fixed ? 'goal' : 'danger';
        state.at(tractor.pos, 0.14);
        for (const { name, down } of crops) if (down) viz.tint(name, 0xc49a6c);
        face.mood = lost ? 'dizzy' : fixed ? 'happy' : 'worried';
      },
    };
  },

  *solution(s) {
    s.say('Red lines are blocked. The base needs a clear view of 5 satellites.');
    yield s.wait(1.5);
    yield s.set('base', [0.7, 0.4, 0.05], 1.5);
    s.say('Now it stands still, measures the error and sends it to the tractor.');
    yield s.until(() => s.run.fixed());
    yield s.wait(0.6);
    yield s.hold('drive', () => s.run.leg() === 1);
    s.say('The satellites moved. This place is no good any more.');
    yield s.wait(3);
    yield s.set('base', [-0.01, 0.25, 0.05], 1.8);
    yield s.until(() => s.run.fixed());
    s.say('Seven in view, fixed again: back along the second lane.');
    yield s.wait(0.5);
    yield s.hold('drive', () => s.run.leg() === 3);
  },
});
