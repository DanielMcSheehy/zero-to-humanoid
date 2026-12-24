import { Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, Quaternion, v } from '@kit';

const START = -0.88, WHEEL = 0.03, MASS = 1; // metres along x; every way is counted from the start
const TUNNEL = [-0.7, 0.86] as const, ICE = [0.24, 0.85] as const;
const MARK = 0.1; // the flag inside the tunnel: the robot sees it, and knows its place
const ROOF = 0.17, WALL = 0.115, BALL = 0.016;
const LAMP = 40; // seconds of light on one battery
const HATCHES = [[0.34, 0.4], [-0.6, -0.54], [0.47, 0.53], [-0.5, -0.42]] as const, COUNT = HATCHES.length; // where the hatches may be: on the ice, on the dry floor, in turns
const box = (name: string, from: number, to: number, rest: string) => `<geom name="${name}" type="box" size="${(to - from) / 2} ${rest}" `;

export default defineChallenge({
  hook: 'In this tunnel nobody sees the robot. It can only count wheel turns.',
  goal: 'Stop under the green hatch and drop the ball in. Four before the lamp dies.',
  why: 'Counting wheel turns is cheap and smooth, but each slip stays in the sum. So robots also check with a laser, camera or IMU.',
  hints: ['The blue ghost is where the wheels say the robot is. Rush where it is dry, not on ice.', 'Brake hard on ice, and the wheels stop while the robot slides on. Slow down before it.', 'Slipped? The ghost stays wrong. Go back until the robot sees the flag and calls out.'],
  camera: { from: [0, -1.75, 0.85], look: [0, 0, 0.1] },
  mat: { size: [2, 0.8] },
  controls: {
    drive: { type: 'slider', label: 'Wheel speed', min: -0.6, max: 0.6, value: 0, unit: 'm/s', spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
    drop: { type: 'tap', label: 'Drop the ball', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${box('ice', ICE[0], ICE[1], '.1 .001')} pos="${(ICE[0] + ICE[1]) / 2} 0 0" friction=".012 .005 .0001" priority="1" material="sky"/>
      <geom type="box" size=".02 .1 .002" pos="${ICE[0] - 0.02} 0 -.0015" euler="0 ${-Math.atan(0.001 / 0.04) * (180 / Math.PI)} 0" material="sky"/>
      ${box('front', TUNNEL[0], TUNNEL[1], `.004 ${ROOF / 2}`)} pos="${(TUNNEL[0] + TUNNEL[1]) / 2} ${-WALL} ${ROOF / 2}" material="card"/>
      ${box('back', TUNNEL[0], TUNNEL[1], `.004 ${ROOF / 2}`)} pos="${(TUNNEL[0] + TUNNEL[1]) / 2} ${WALL} ${ROOF / 2}" material="card"/>
      ${box('roof', TUNNEL[0], TUNNEL[1], `${WALL} .004`)} pos="${(TUNNEL[0] + TUNNEL[1]) / 2} 0 ${ROOF}" contype="0" conaffinity="0" material="card"/>
      ${box('frost', ICE[0], ICE[1], '.002 .03')} pos="${(ICE[0] + ICE[1]) / 2} ${-WALL - 0.005} .031" contype="0" conaffinity="0" material="sky"/>
      <geom class="show" type="capsule" size=".004" fromto="${MARK} 0 ${ROOF} ${MARK} 0 ${ROOF + 0.13}" material="graphite"/>
      <geom class="show" type="box" size=".032 .002 .022" pos="${MARK + 0.034} 0 ${ROOF + 0.106}" material="sky"/>
      ${HATCHES.map(([x], i) => `<body name="hatch${i}" mocap="true" pos="${x} 0 ${ROOF}">
        ${[-1, 1].map((s) => `<geom name="chute${i}${s}" type="box" size=".004 .034 .05" pos="${s * 0.03} 0 .05" material="shell"/>`).join('')}
        <geom name="chute${i}" type="box" size=".034 .004 .05" pos="0 .034 .05" material="shell"/>
        <geom class="show" type="box" size=".04 .04 .003" pos="0 0 .004" material="graphite"/></body>`).join('')}
      <body name="ball" pos="0 0 ${ROOF + 0.09}"><freejoint/><geom name="ball" type="sphere" size="${BALL}" mass=".01" solref=".01 1" material="brass"/></body>
      <body name="robot" pos="${START} 0 ${WHEEL}">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="z" type="slide" axis="0 0 1"/><joint name="pitch" axis="0 1 0"/>
        <geom name="hull" type="box" size=".07 .045 .016" pos="0 0 .016" mass="${MASS * 0.8}" material="shell"/>
        ${[-1, 1].map((s) => `<geom type="box" size=".003 .04 .022" pos="${s * 0.055} 0 .052" mass=".01" material="mint"/><geom type="box" size=".055 .003 .022" pos="0 ${s * 0.04} .052" mass=".01" material="mint"/>`).join('')}
        ${[['rear', -1], ['front', 1]].map(([name, s]) => `<body name="${name}_wheels" pos="${Number(s) * 0.05} 0 0"><joint name="${name}" axis="0 1 0" armature=".00005"/>
          ${[-1, 1].map((y) => `<geom type="cylinder" size="${WHEEL} .006" pos="0 ${y * 0.054} 0" euler="90 0 0" mass=".03" friction="1 .005 .0001" material="rubber"/>
          <geom class="show" type="box" size="${WHEEL * 0.75} .007 .004" pos="0 ${y * 0.054} 0" mass=".001" material="steel"/>`).join('')}</body>`).join('')}
      </body>
    </worldbody>
    <actuator>${['rear', 'front'].map((name) => `<velocity name="${name}" joint="${name}" kv=".12" forcerange="-.06 .06"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail }) {
    const robot = sim.body('robot'), hull = sim.geom('hull'), axles = [sim.joint('rear'), sim.joint('front')], motors = [sim.actuator('rear'), sim.actuator('front')];
    // Onto the ice and back to the dry floor, twice: other places in every try.
    const spots = HATCHES.map(([a, b]) => rng.range(a, b));
    spots.forEach((x, i) => sim.body(`hatch${i}`).place(v(x, 0, ROOF)));
    const ball = sim.body('ball'), home = v(0, 0, ROOF + 0.075);

    // --- /base: wheel angles in, a place out ---
    const base = ros.node('/base');
    const joints = base.publisher('/joint_states', 'sensor_msgs/msg/JointState'), odom = base.publisher('/odom', 'nav_msgs/msg/Odometry');
    joints.msg.name = ['rear_wheels', 'front_wheels'];
    joints.msg.position = [0, 0];
    joints.msg.velocity = [0, 0];
    odom.msg.header.frame_id = 'odom';
    odom.msg.child_frame_id = 'base_link';
    const moved = base.transform('odom', 'base_link'), place = v(0, 0, 0), level = new Quaternion();
    let distance = 0, speed = 0, zero = 0; // the way from the start, by the wheels
    base.timer(0.02, () => {
      for (let i = 0; i < 2; i++) {
        joints.msg.position[i] = axles[i].pos;
        joints.msg.velocity[i] = axles[i].vel;
      }
      joints.publish();
      odom.msg.pose.pose.position.x = distance;
      odom.msg.twist.twist.linear.x = speed;
      odom.publish();
      moved.send(place.set(distance, 0, 0), level);
    });

    const ghost = viz.ghost(robot);
    ghost.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const look = part.material as MeshStandardMaterial;
      look.color.setHex(QUANTITY.velocity);
      look.opacity = 0.28;
      look.depthTest = false;
      part.renderOrder = 5;
    });
    const face = viz.face(robot, v(0, -0.047, 0.02), 0.03);
    const light = hud.gauge({ label: 'Lamp', unit: 's', min: 0, max: LAMP, digits: 0, color: 'energy' });
    const turns = hud.gauge({ label: 'Wheel turns', min: 0, max: 9, digits: 2, color: 'signal' });
    const odometer = viz.label('', 'velocity');
    const signs = spots.map((x) => viz.label(`${(x - START).toFixed(2)} m`, 'signal').at(v(x, 0, ROOF + 0.16)));
    viz.label('Ice', 'signal').at(v(0.8, -WALL, 0.03));
    viz.label('Flag', 'signal').at(v(MARK, 0, ROOF + 0.19));
    const cover = ['front', 'roof', 'frost'].map((name) => sim.geom(name).id);
    let round = 0, falling = -1, slip = 0, over = false, lost = false, left = LAMP, slips = 0, wasX = START, resets = 0, away = false;
    let dry = 0, icy = 0; // m/s: the fastest on each floor, for the lesson

    return {
      odometer: () => distance,
      round: () => round,
      /** The ball is still on its way. */
      busy: () => falling >= 0,
      hatch: () => spots[Math.min(round, COUNT - 1)] - START,
      ice: () => ICE[0] - START,
      slipped: () => robot.pos.x - START - distance,
      step(dt) {
        const now = over ? 0 : controls.drive.value / WHEEL, { x } = robot.pos, rolled = ((axles[0].pos + axles[1].pos) / 2) * WHEEL;
        // Nothing drives out of the picture.
        motors[0].ctrl = motors[1].ctrl = (x < -0.9 && now < 0) || (x > 0.9 && now > 0) ? 0 : now;
        // At the flag the robot knows where it is, whatever the wheels have counted.
        if ((wasX - MARK) * (x - MARK) <= 0 && !over) {
          if (Math.abs(rolled - zero - (x - START)) > 0.02) {
            tell('The flag! The robot sees where it is, and the count is right again.');
            sfx('pop');
            resets++;
          }
          zero = rolled - (x - START);
        }
        wasX = x;
        if (x < ICE[0]) dry = Math.max(dry, Math.abs(robot.vel.x));
        else icy = Math.max(icy, Math.abs(robot.vel.x));
        distance = rolled - zero;
        speed = ((axles[0].vel + axles[1].vel) / 2) * WHEEL;
        slip = Math.abs(x - START - distance);
        if (!over && (left -= dt) < 0) {
          over = lost = true;
          sfx('thud');
          fail(slip > 0.03 ? `The lamp is out. The wheels count ${distance.toFixed(2)} m, but the robot stands at ${(x - START).toFixed(2)} m.` : 'The lamp is out. The dry floor forgives speed, only the ice wants it slow.');
        }
        controls.drop.enabled = falling < 0 && !over;
        if (controls.drop.value && falling < 0 && !over) {
          falling = 0;
          away = false;
          sfx('whoosh', 0.5);
        }
        if (falling < 0 && round < COUNT) ball.place(home.setX(spots[round]));
        if (falling < 0) return;
        falling += dt;
        if (!away && sim.touching(ball, hull) && falling > 0.1 && Math.abs(ball.pos.x - x) < 0.05) {
          viz.pop('In!', home, 'goal');
          sfx('ding');
          slips = Math.max(slips, slip);
          falling = -1;
          over = ++round === COUNT;
        } else if (falling > 0.6 && !away) {
          away = true;
          sfx('thud');
          tell(slip > 0.03 ? 'Missed: the robot slipped, so it is not where its ghost is. Go back until it sees the flag.' : 'Missed: the ghost was not under the hatch.');
        } else if (falling > 1.2) falling = -1; // the next ball
      },
      progress: () => round / COUNT,
      live(n) {
        n.r = WHEEL;
        n.d = Math.max(0, distance);
        n.n = n.d / (2 * Math.PI * WHEEL);
        n.left = COUNT - round;
        n.need = spots[Math.min(round, COUNT - 1)] - START;
        n.slip = slips;
        n.resets = resets;
        n.time = LAMP - left;
        n.dry = dry;
        n.icy = icy;
      },
      frame() {
        ghost.position.set(START + distance, robot.pos.y, WHEEL);
        odometer.number(distance, 'm', 2).at(ghost.position, 0.1);
        light.set(Math.max(0, left));
        turns.set(Math.max(0, distance) / (2 * Math.PI * WHEEL));
        for (let i = 0; i < spots.length; i++) {
          signs[i].color = i <= round ? 'goal' : 'signal';
          signs[i].visible = i === round;
          const color = i === round ? QUANTITY.goal : 0xf5f6fa;
          viz.tint(`chute${i}`, color);
          viz.tint(`chute${i}-1`, color);
          viz.tint(`chute${i}1`, color);
        }
        // At the end the tunnel opens, and everybody sees where the robot really is.
        for (const id of cover) viz.scene.meshes[id]!.visible = !over;
        face.mood = lost ? 'dizzy' : over ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const { run } = s;
    const texts = ['Fast on the dry floor, but slow before the ice, while the wheels still grip.', 'Off the ice gently, then fast. The flag sets the count right.', 'And gently onto the ice once more.', 'The last one is on the dry floor again.'];
    for (let round = 0; round < COUNT; round++) {
      s.say(texts[round]);
      let speed = 0;
      while (Math.abs(run.hatch() - run.odometer()) > 0.006) {
        const at = run.odometer(), off = run.hatch() - at, ice = run.ice() - 0.06;
        const most = at > ice - 0.02 ? 0.12 : off > 0 && run.hatch() > ice ? Math.min(0.5, 0.12 + 1.6 * (ice - at)) : 0.5;
        const want = Math.sign(off) * Math.min(most, 0.03 + 1.6 * Math.abs(off)), step = at > ice - 0.02 ? 0.006 : 0.05;
        speed += Math.max(-step, Math.min(step, want - speed));
        yield s.set('drive', speed, 0.04);
      }
      yield s.set('drive', 0, 0.15);
      yield s.wait(0.5);
      yield s.tap('drop');
      yield s.until(() => run.round() === round + 1);
      yield s.wait(0.2);
    }
    yield s.wait(0.5);
  },
});
