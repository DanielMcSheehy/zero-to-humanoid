import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QOS, QUANTITY, v } from '@kit';
import { softBox } from '../../viz/shapes.ts';

const ROOM = [1.0, 0.62] as const, WALL = 0.09; // half sizes of the room, half height of the walls
/** Walls and crates: middle x, y and half sizes x, y. Nobody sees them until the lights go on. */
const HIDDEN = [
  [0, ROOM[1], ROOM[0] + 0.02, 0.02], [0, -ROOM[1], ROOM[0] + 0.02, 0.02], [-ROOM[0], 0, 0.02, ROOM[1]], [ROOM[0], 0, 0.02, ROOM[1]],
  [-0.42, -0.19, 0.02, 0.42], [0.36, 0.17, 0.02, 0.44], [-0.83, 0.1, 0.09, 0.07], [0.8, -0.08, 0.12, 0.05],
] as const;
const CART = { x: -0.02, half: [0.09, 0.07], reach: 0.42, pace: 0.55 } as const; // drives up and down the middle room
const START = v(-0.76, -0.42, 0.05), BAYS = [v(0.72, 0.36, 0.05), v(-0.2, -0.42, 0.05)] as const;
const RADIUS = 0.065, HEAD = 0.085; // the robot's radius, the height of the laser
const BEAMS = 240, TURNS = 2; // laser shots per turn, turns per second
const DOTS = 3 * BEAMS; // the picture keeps the last three turns
const RANGE = 3, SPEED = 0.4;
const LIGHT = 299792458; // metres per second

export default defineChallenge({
  hook: 'Lights out! The walls are there, but only the laser can find them.',
  goal: 'Drive by the red dots. Stop in the green bay, then in the next. Do not crash.',
  why: 'A spinning laser measures distances all around, day or night. Self-driving cars and mapping robots steer by it.',
  hints: ['Each dot is a place where the laser hit something. Gaps in the dots are doors.', 'First go up, through the gap at the top. The second gap is at the bottom.', 'The dots that move are a cart. Wait until it is out of your way.'],
  simplified: 'The laser fires 240 times a turn at 2 turns a second. A real one is a hundred times faster.',
  camera: { from: [0, -1.55, 2.0], look: [0, 0, 0] },
  mat: { size: [2.2, 1.45] },
  controls: { drive: { type: 'pad', label: 'Drive', keys: 'arrows' } },
  mjcf: bench(`
    <worldbody>
      <geom type="box" size="${ROOM[0] + 0.04} ${ROOM[1] + 0.04} .002" pos="0 0 .001" contype="0" conaffinity="0" material="graphite"/>
      ${HIDDEN.map(([x, y, w, d], i) => `<geom name="hidden${i}" type="box" size="${w} ${d} ${WALL}" pos="${x} ${y} ${WALL}" group="3"/>`).join('')}
      <body name="cart" pos="${CART.x} 0 ${WALL}">
        <joint name="cart" type="slide" axis="0 1 0"/>
        <geom name="cart" type="box" size="${CART.half.join(' ')} ${WALL - 0.01}" mass="5" group="3"/>
      </body>
      <body name="robot" pos="${START.x} ${START.y} 0">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/>
        <geom name="robot" type="cylinder" size="${RADIUS} .022" pos="0 0 .034" mass="1" material="shell"/>
        <geom type="cylinder" size=".045 .006" pos="0 0 .062" mass=".1" contype="0" conaffinity="0" material="sky"/>
        <geom type="cylinder" size=".05 .008" pos="0 0 .012" mass=".1" contype="0" conaffinity="0" material="rubber"/>
        <body name="laser" pos="0 0 ${HEAD}">
          <joint name="spin" axis="0 0 1" armature=".0001"/>
          <geom type="cylinder" size=".026 .016" mass=".05" contype="0" conaffinity="0" material="graphite"/>
          <site name="beam" zaxis="1 0 0"/>
          <geom type="box" size=".006 .01 .008" pos=".022 0 0" mass=".002" contype="0" conaffinity="0" material="rose"/>
        </body>
      </body>
    </worldbody>
    <actuator>
      <velocity name="x" joint="x" kv="30" forcerange="-3 3"/><velocity name="y" joint="y" kv="30" forcerange="-3 3"/>
      <velocity name="spin" joint="spin" kv=".01"/>
      <position name="cart" joint="cart" kp="800" dampratio="1"/>
    </actuator>
    <sensor><rangefinder name="range" site="beam"/></sensor>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail, hold }) {
    const robot = sim.body('robot'), shell = sim.geom('robot'), floor = sim.geom('floor'), spin = sim.joint('spin'), range = sim.sensor('range');
    const drives = [sim.actuator('x'), sim.actuator('y')], cart = sim.actuator('cart'), cartBody = sim.body('cart');
    sim.actuator('spin').ctrl = spin.vel = TURNS * 2 * Math.PI;

    // The cart starts somewhere else on its way in every try, so nobody passes it by heart.
    const early = rng.range(0, 2 * Math.PI), cartAt = (time: number) => CART.reach * Math.sin(CART.pace * time + early);
    sim.joint('cart').pos = cart.ctrl = cartAt(0);
    sim.joint('cart').vel = CART.reach * CART.pace * Math.cos(early);

    const driver = ros.node('/lidar');
    const scan = driver.publisher('/scan', 'sensor_msgs/msg/LaserScan', QOS.sensor);
    Object.assign(scan.msg, {
      angle_max: 2 * Math.PI * (1 - 1 / BEAMS), angle_increment: (2 * Math.PI) / BEAMS, scan_time: 1 / TURNS, time_increment: 1 / TURNS / BEAMS,
      range_min: 0.03, range_max: RANGE, ranges: new Array<number>(BEAMS).fill(Infinity),
    });
    scan.msg.header.frame_id = 'laser';
    const base = ros.node('/base'), moved = base.transform('odom', 'base_link');
    base.staticTransform('base_link', 'laser', v(0, 0, HEAD));
    base.timer(0.05, () => moved.send(robot.pos));

    const dots = viz.add(new InstancedMesh(new OctahedronGeometry(0.0085), new MeshBasicMaterial({ color: QUANTITY.danger, toneMapped: false }), DOTS));
    dots.frustumCulled = false;
    const place = new Matrix4().makeScale(0, 0, 0), head = new Vector3(), hit = new Vector3();
    for (let i = 0; i < DOTS; i++) dots.setMatrixAt(i, place);
    const beam = viz.line('danger', { width: 0.003, shadow: false });
    const face = viz.face(robot, v(0, -RADIUS, 0.035), 0.036);
    const bay = viz.zone('disc', v(0.12, 0, 0.05), BAYS[0]);
    const nearest = hud.gauge({ label: 'Nearest thing', unit: 'm', min: 0, max: 0.6, digits: 2, color: 'signal' });
    // The lights go on when both bays are done: these stand exactly where MuJoCo has had its walls all along.
    const wood = new MeshStandardMaterial({ color: 0xdcb98a, roughness: 0.7 });
    const reveal = [...HIDDEN, [CART.x, 0, ...CART.half] as const].map(([x, y, w, d]) => {
      const wall = viz.add(new Mesh(softBox(w, d, WALL), wood));
      wall.position.set(x, y, WALL);
      wall.castShadow = wall.receiveShadow = true;
      wall.visible = false;
      return wall;
    });

    const parked = hold(0.6);
    let shot = 0, angle = 0, visited = 0, held = 0, closest = RANGE, shown = RANGE, record = RANGE, crashed = false;
    return {
      bay: () => visited,
      step() {
        const { x, y } = controls.drive.value, over = crashed || visited === BAYS.length;
        drives[0].ctrl = over ? 0 : x * SPEED;
        drives[1].ctrl = over ? 0 : y * SPEED;
        cart.ctrl = cartAt(sim.time);

        // One shot every time the head has turned by one step.
        const now = Math.floor((angle / (2 * Math.PI)) * BEAMS);
        if (now > shot) {
          shot = now;
          const i = shot % BEAMS, distance = range.value, seen = distance > 0 && distance < RANGE;
          head.set(robot.pos.x, robot.pos.y, HEAD);
          hit.set(Math.cos(angle), Math.sin(angle), 0).multiplyScalar(seen ? distance : 0).add(head);
          scan.msg.ranges[i] = seen ? distance : Infinity;
          dots.setMatrixAt(shot % DOTS, seen ? place.makeTranslation(hit) : place.makeScale(0, 0, 0));
          dots.instanceMatrix.needsUpdate = true;
          if (seen) closest = Math.min(closest, distance - RADIUS);
          if (i === 0) {
            scan.publish();
            shown = closest;
            record = Math.min(record, shown);
            closest = RANGE;
          }
        }
        angle = spin.pos; // the sensor answers for where the head is before the next step

        const { contacts } = sim;
        for (let i = 0; i < contacts.length && !over; i++) {
          const c = contacts[i];
          if (!shell.owns(c.geom1) && !shell.owns(c.geom2)) continue;
          if (floor.owns(c.geom1) || floor.owns(c.geom2)) continue;
          crashed = true;
          viz.puff(c.pos, undefined, { count: 10 });
          sfx('thud');
          fail(cartBody.owns(c.geom1) || cartBody.owns(c.geom2) ? 'The cart got you. Its dots move: watch them for a turn or two.' : 'Crash! The red dots showed a wall there.');
        }
        held = visited < BAYS.length ? parked(bay.contains(robot.pos.setZ(0.05)) && robot.vel.length() < 0.03) : 0;
        if (held === 1) {
          viz.pop('Parked!', robot.pos, 'goal');
          sfx('ding');
          held = 0;
          visited++;
          if (visited < BAYS.length) {
            bay.pos.copy(BAYS[visited]);
            tell('Now back to the middle room. The moving dots are a cart.');
          }
        }
      },
      progress: () => (visited + held) / BAYS.length,
      live(n) {
        n.c = LIGHT;
        n.d = Math.min(shown, RANGE - RADIUS) + RADIUS; // from the laser, not from the hull
        n.t = (2 * n.d) / LIGHT;
        n.shots = shot;
        n.close = record + RADIUS;
        n.quick = (2 * n.close) / LIGHT;
      },
      frame() {
        const done = visited === BAYS.length; // after a crash it stays dark: the next try must find the walls too
        bay.fill = held;
        bay.visible = visited < BAYS.length;
        beam.set(head, hit);
        nearest.set(shown);
        face.mood = crashed ? 'dizzy' : done ? 'happy' : shown < 0.05 ? 'worried' : 'calm';
        for (const wall of reveal) wall.visible = done;
        reveal[reveal.length - 1].position.copy(cartBody.pos);
      },
    };
  },

  *solution(s) {
    const robot = s.sim.body('robot'), cart = s.sim.body('cart');
    const stick = { x: 0, y: 0 };
    /** Pushes the stick towards a point, and eases off close to it. */
    function* to(x: number, y: number) {
      const far = () => Math.hypot(x - robot.pos.x, y - robot.pos.y);
      while (far() > 0.025) {
        const k = Math.min(1, 6 * far()) / far();
        stick.x = (x - robot.pos.x) * k;
        stick.y = (y - robot.pos.y) * k;
        yield s.set('drive', stick, 0.05);
      }
      yield s.set('drive', { x: 0, y: 0 }, 0.05);
    }
    s.say('One turn of the laser draws the room around the robot.');
    yield s.wait(1.2);
    s.say('Dots on the right: a wall. The gap is at the top.');
    yield* to(-0.58, -0.25);
    yield* to(-0.58, 0.42);
    s.say('Some dots move: a cart. Let it go down first.');
    yield s.until(() => cart.pos.y < 0.12 && cart.pos.y > -0.1 && cart.vel.y < 0);
    yield* to(-0.26, 0.42);
    yield* to(-0.26, -0.44);
    s.say('Wait for it to go up again.');
    yield s.until(() => cart.pos.y > -0.05 && cart.vel.y > 0);
    yield* to(0.2, -0.44);
    s.say('Through the lower gap, around the crate, into the bay.');
    yield* to(0.52, -0.42);
    yield* to(0.52, 0.3);
    yield* to(0.72, 0.36);
    yield s.until(() => s.run.bay() === 1);
    s.say('Back the same way, and let the cart pass.');
    yield* to(0.52, 0.3);
    yield* to(0.52, -0.42);
    yield s.until(() => cart.pos.y > -0.05 && cart.vel.y > 0);
    yield* to(-0.2, -0.42);
    yield s.wait(1);
  },
});
