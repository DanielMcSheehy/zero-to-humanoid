import { Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, Quaternion, v } from '@kit';

const START = -0.8, WHEEL = 0.03, MASS = 1;
const TUNNEL = [-0.5, 0.84] as const, ICE = [0.2, 0.83] as const; // metres along x
const HATCHES = [-0.1, 0.5] as const; // 0.70 m and 1.30 m from the start; the second one is above the ice
const ROOF = 0.17, HOLE = 0.035, WALL = 0.115, BALL = 0.016;
const roofs = [[TUNNEL[0], HATCHES[0] - HOLE], [HATCHES[0] + HOLE, HATCHES[1] - HOLE], [HATCHES[1] + HOLE, TUNNEL[1]]] as const;
const box = (name: string, from: number, to: number, rest: string) => `<geom name="${name}" type="box" size="${(to - from) / 2} ${rest}" `;

export default defineChallenge({
  hook: 'In this tunnel nobody sees the robot. It can only count wheel turns.',
  goal: 'Stop under a hatch by the odometer and drop the ball in. Both hatches.',
  why: 'Counting wheel turns is cheap and smooth, but each slip stays in the sum. So robots also check with a laser, camera or IMU.',
  hints: ['The blue ghost is where the wheels say the robot is. Stop it under the green hatch.', 'Braking on ice: the wheels stop, the robot slides on. The odometer does not notice.', 'Brake before the ice begins. Then creep at about 0.1 m/s to the second hatch.'],
  camera: { from: [0, -1.75, 0.85], look: [0, 0, 0.1] },
  mat: { size: [2, 0.8] },
  controls: {
    drive: { type: 'slider', label: 'Wheel speed', min: -0.6, max: 0.6, value: 0, unit: 'm/s', spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
    drop: { type: 'tap', label: 'Drop the ball', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${box('ice', ICE[0], ICE[1], '.1 .001')} pos="${(ICE[0] + ICE[1]) / 2} 0 0" friction=".04 .005 .0001" priority="1" material="sky"/>
      ${box('front', TUNNEL[0], TUNNEL[1], `.004 ${ROOF / 2}`)} pos="${(TUNNEL[0] + TUNNEL[1]) / 2} ${-WALL} ${ROOF / 2}" material="card"/>
      ${box('back', TUNNEL[0], TUNNEL[1], `.004 ${ROOF / 2}`)} pos="${(TUNNEL[0] + TUNNEL[1]) / 2} ${WALL} ${ROOF / 2}" material="card"/>
      ${roofs.map(([a, b], i) => `${box(`roof${i}`, a, b, `${WALL} .004`)} pos="${(a + b) / 2} 0 ${ROOF}" material="card"/>`).join('')}
      ${box('frost', ICE[0], ICE[1], '.002 .03')} pos="${(ICE[0] + ICE[1]) / 2} ${-WALL - 0.005} .031" contype="0" conaffinity="0" material="sky"/>
      ${HATCHES.map((x, i) => `
        ${[-1, 1].map((s) => `<geom name="chute${i}${s}" type="box" size=".004 .034 .05" pos="${x + s * 0.03} 0 ${ROOF + 0.05}" material="shell"/>`).join('')}
        <geom name="chute${i}" type="box" size=".034 .004 .05" pos="${x} .034 ${ROOF + 0.05}" material="shell"/>
        <body name="ball${i}" pos="${x} 0 ${ROOF + 0.09}"><freejoint/><geom name="ball${i}" type="sphere" size="${BALL}" mass=".01" solref=".01 1" material="brass"/></body>`).join('')}
      <body name="robot" pos="${START} 0 ${WHEEL}">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="z" type="slide" axis="0 0 1"/><joint name="pitch" axis="0 1 0"/>
        <geom name="hull" type="box" size=".07 .045 .016" pos="0 0 .016" mass="${MASS * 0.8}" material="shell"/>
        ${[-1, 1].map((s) => `<geom type="box" size=".003 .04 .022" pos="${s * 0.045} 0 .052" mass=".01" material="mint"/><geom type="box" size=".045 .003 .022" pos="0 ${s * 0.04} .052" mass=".01" material="mint"/>`).join('')}
        ${[['rear', -1], ['front', 1]].map(([name, s]) => `<body name="${name}_wheels" pos="${Number(s) * 0.05} 0 0"><joint name="${name}" axis="0 1 0" armature=".00005"/>
          ${[-1, 1].map((y) => `<geom type="cylinder" size="${WHEEL} .006" pos="0 ${y * 0.054} 0" euler="90 0 0" mass=".03" friction="1 .005 .0001" material="rubber"/>
          <geom class="show" type="box" size="${WHEEL * 0.75} .007 .004" pos="0 ${y * 0.054} 0" mass=".001" material="steel"/>`).join('')}</body>`).join('')}
      </body>
    </worldbody>
    <actuator>${['rear', 'front'].map((name) => `<velocity name="${name}" joint="${name}" kv=".12" forcerange="-.06 .06"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, ros, sfx, tell, fail }) {
    const robot = sim.body('robot'), hull = sim.geom('hull'), axles = [sim.joint('rear'), sim.joint('front')], motors = [sim.actuator('rear'), sim.actuator('front')];
    const balls = HATCHES.map((x, i) => ({ body: sim.body(`ball${i}`), home: v(x, 0, ROOF + 0.075) }));

    // --- /base: wheel angles in, a place out ---
    const base = ros.node('/base');
    const joints = base.publisher('/joint_states', 'sensor_msgs/msg/JointState'), odom = base.publisher('/odom', 'nav_msgs/msg/Odometry');
    joints.msg.name = ['rear_wheels', 'front_wheels'];
    joints.msg.position = [0, 0];
    joints.msg.velocity = [0, 0];
    odom.msg.header.frame_id = 'odom';
    odom.msg.child_frame_id = 'base_link';
    const moved = base.transform('odom', 'base_link'), place = v(0, 0, 0), level = new Quaternion();
    let distance = 0, speed = 0;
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
    const pace = hud.gauge({ label: 'Wheel speed', unit: 'm/s', min: 0, max: 0.6, digits: 2, color: 'velocity' });
    const turns = hud.gauge({ label: 'Wheel turns', min: 0, max: 9, digits: 2, color: 'signal' });
    const odometer = viz.label('', 'velocity');
    const signs = HATCHES.map((x) => viz.label(`${(x - START).toFixed(2)} m`, 'signal').at(v(x, 0, ROOF + 0.16)));
    viz.label('Ice', 'signal').at(v(0.79, -WALL, 0.03));
    const cover = ['front', ...roofs.map((_, i) => `roof${i}`), 'frost'].map((name) => sim.geom(name).id);
    let round = 0, falling = -1, slip = 0, over = false, inside = false, open = 0;

    return {
      odometer: () => distance,
      round: () => round,
      /** The ball is still on its way. */
      busy: () => falling >= 0,
      step(dt) {
        const now = controls.drive.value / WHEEL;
        motors[0].ctrl = motors[1].ctrl = over ? 0 : now;
        distance = ((axles[0].pos + axles[1].pos) / 2) * WHEEL;
        speed = ((axles[0].vel + axles[1].vel) / 2) * WHEEL;
        if (!inside && robot.pos.x > TUNNEL[0]) {
          inside = true;
          tell('Out of sight. From here on only the wheel turns count.');
        }
        controls.drop.enabled = falling < 0 && !over;
        if (controls.drop.value && falling < 0 && !over) {
          falling = 0;
          sfx('whoosh', 0.5);
        }
        for (let i = 0; i < balls.length; i++) if (i > round || (i === round && falling < 0)) balls[i].body.place(balls[i].home);
        if (falling < 0) return;
        falling += dt;
        const ball = balls[round].body.pos;
        if (sim.touching(balls[round].body, hull) && falling > 0.1 && Math.abs(ball.x - robot.pos.x) < 0.042) {
          viz.pop('In!', v(HATCHES[round], 0, ROOF + 0.1), 'goal');
          sfx('ding');
          falling = -1;
          slip = Math.abs(robot.pos.x - START - distance);
          over = ++round === HATCHES.length;
          if (!over) tell('Now 1.30 m. There the floor is ice.');
        } else if (falling > 0.7) {
          const truth = robot.pos.x - START, wrong = Math.abs(truth - distance) > 0.02;
          over = true;
          falling = -1;
          sfx('thud');
          fail(wrong ? `Slipped! The wheels counted ${distance.toFixed(2)} m, but the robot is at ${truth.toFixed(2)} m.` : `Missed. The robot stood at ${truth.toFixed(2)} m, the hatch is at ${(HATCHES[round] - START).toFixed(2)} m.`);
        }
      },
      progress: () => round / HATCHES.length,
      live(n) {
        n.r = WHEEL;
        n.d = Math.abs(distance);
        n.n = n.d / (2 * Math.PI * WHEEL);
        n.left = HATCHES.length - round;
        n.need = HATCHES[Math.min(round, HATCHES.length - 1)] - START;
        n.slip = slip;
      },
      frame() {
        ghost.position.set(START + distance, robot.pos.y, WHEEL);
        odometer.number(distance, 'm', 2).at(ghost.position, 0.1);
        pace.set(Math.abs(speed));
        turns.set(Math.abs(distance) / (2 * Math.PI * WHEEL));
        for (let i = 0; i < signs.length; i++) {
          signs[i].color = i <= round && !(over && i === round) ? 'goal' : 'signal';
          const color = i === round ? QUANTITY.goal : 0xf5f6fa;
          viz.tint(`chute${i}`, color);
          viz.tint(`chute${i}-1`, color);
          viz.tint(`chute${i}1`, color);
        }
        // At the end the tunnel opens, and everybody sees where the robot really is.
        if (over && open === 0) for (const id of cover) viz.scene.meshes[id]!.visible = open++ < 0;
        face.mood = !over ? 'calm' : round === HATCHES.length ? 'happy' : 'dizzy';
      },
    };
  },

  *solution(s) {
    const { run } = s;
    s.say('Each turn of the wheels is 19 cm of road. The ghost adds them up.');
    yield s.set('drive', 0.4, 0.4);
    yield s.until(() => run.odometer() > 0.58);
    yield s.set('drive', 0.1, 0.4);
    yield s.until(() => run.odometer() > 0.693);
    yield s.set('drive', 0, 0.1);
    s.say('0.70 m: under the hatch.');
    yield s.wait(0.4);
    yield s.tap('drop');
    yield s.until(() => run.round() === 1);
    yield s.wait(0.8);
    s.say('Ice ahead. Brake now, while the wheels still grip.');
    yield s.set('drive', 0.3, 0.5);
    yield s.until(() => run.odometer() > 0.85);
    yield s.set('drive', 0.09, 0.4);
    s.say('Creep over the ice: no slip, so the count stays true.');
    yield s.until(() => run.odometer() > 1.29);
    yield s.set('drive', 0, 0.6);
    yield s.wait(0.6);
    yield s.tap('drop');
    yield s.until(() => run.round() === 2);
    yield s.wait(0.5);
  },
});
