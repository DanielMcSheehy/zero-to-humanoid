import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, QOS, QUANTITY, Quaternion, v } from '@kit';
import { Lines } from './l6-models-lines.ts';

const WHEEL = 0.03, TRACK = 0.11; // metres
const LANE = 0.1, OFF = 0.075; // half the width of the road, and how far the rover's middle may stray
const FAST = 1.25, SLOW = 0.3; // m/s
const SPIN_UP = 5; // rad/s², how quickly the base may change its turning
const STEP = 0.02; // metres between path points

interface Point2 { x: number; y: number; speed: number }
/** The road, drawn like a turtle would: straight pieces and arcs. */
function road(): Point2[] {
  let x = -1.02, y = -0.58, heading = 0, speed = FAST;
  const points: Point2[] = [{ x, y, speed }];
  const go = (length: number, turn = 0) => {
    const n = Math.round(length / STEP);
    for (let i = 0; i < n; i++) {
      heading += turn / n / 2;
      x += (length / n) * Math.cos(heading);
      y += (length / n) * Math.sin(heading);
      heading += turn / n / 2;
      points.push({ x, y, speed });
    }
  };
  const arc = (radius: number, degrees: number) => go((radius * Math.abs(degrees) * Math.PI) / 180, (degrees * Math.PI) / 180);
  go(1.3);
  speed = SLOW;
  go(0.37);
  arc(0.27, 180);
  for (const r of [0.15, 0.15]) {
    go(0.08);
    arc(r, -90);
    arc(r, 90);
    arc(r, 90);
    arc(r, -90);
  }
  go(0.06);
  arc(0.3, -180);
  speed = FAST;
  go(1.9);
  return points;
}
const ROAD = road();
const END = ROAD.length - 1, START = ROAD[0], FINISH = ROAD[END];

const wheel = (name: string, side: number) => `
  <body name="${name}" pos="0 ${(side * TRACK) / 2} 0">
    <joint name="${name}" axis="0 1 0" damping="0.0005"/>
    <geom type="cylinder" size="${WHEEL} 0.002" euler="90 0 0" mass="0.05" friction="1.5 0.005 0.0001" material="rubber"/>
    <geom type="cylinder" size="${WHEEL} 0.01" euler="90 0 0" mass="0.01" contype="0" conaffinity="0" material="rubber"/>
    <geom type="cylinder" size="0.016 0.0115" euler="90 0 0" mass="0.01" contype="0" conaffinity="0" material="brass"/>
  </body>`;

export default defineChallenge({
  hook: 'This rover chases a dot that runs ahead of it on the road.',
  goal: 'Set how far ahead the dot runs, and get the rover to the flag on the road.',
  why: 'Robot cars and mowers steer this way. Many change the look-ahead with their speed.',
  hints: ['A near dot: sharp steering, but nervous. A far dot: calm, but it cuts corners.', 'Far on the fast straights, near in the slow bends. Change it while driving.', 'About 0.45 m on the straights, 0.15 m from the first bend to the last.'],
  simplified: 'Many robots run on ROS 2: small programs that send each other messages. This is a small copy of it, in your browser.',
  camera: { from: [0, -1.9, 1.95], look: [0, -0.02, 0] },
  mat: { size: [2.5, 1.6] },
  controls: {
    ahead: { type: 'slider', label: 'Look ahead', min: 0.08, max: 0.7, step: 0.01, value: 0.1, unit: 'm', keys: ['ArrowLeft', 'ArrowRight'] },
    drive: { type: 'tap', label: 'Drive', key: 'Space' },
  },
  mjcf: bench(`
    <worldbody>
      <body name="rover" pos="${START.x} ${START.y + 0.035} ${WHEEL}"><freejoint/>
        <geom type="box" size="0.06 0.04 0.014" pos="0 0 0.012" mass="0.6" material="shell"/>
        <geom type="box" size="0.035 0.032 0.007" pos="-0.012 0 0.032" mass="0.04" material="sky"/>
        <geom type="sphere" size="0.01" pos="0.05 0 -0.0195" mass="0.02" friction="0.01 0.005 0.0001" priority="1" material="steel"/>
        <geom type="sphere" size="0.01" pos="-0.05 0 -0.0195" mass="0.02" friction="0.01 0.005 0.0001" priority="1" material="steel"/>
        <body name="head" pos="0.02 0 0.05"><geom type="box" size="0.02 0.022 0.012" mass="0.02" material="shell"/></body>
        ${wheel('left', 1)}${wheel('right', -1)}
      </body>
      <geom type="capsule" size=".006" fromto="${FINISH.x} ${FINISH.y + 0.13} 0 ${FINISH.x} ${FINISH.y + 0.13} .3" contype="0" conaffinity="0" material="steel"/>
      <geom type="box" size=".06 .003 .035" pos="${FINISH.x + 0.06} ${FINISH.y + 0.13} .265" contype="0" conaffinity="0" material="goal"/>
    </worldbody>
    <actuator>
      <velocity name="left" joint="left" kv="0.06" forcerange="-0.2 0.2"/>
      <velocity name="right" joint="right" kv="0.06" forcerange="-0.2 0.2"/>
    </actuator>`),

  start({ sim, controls, viz, hud, ros, fail, tell, sfx }) {
    const { ahead, drive } = controls;
    const rover = sim.body('rover');
    const clamp = (x: number, most: number) => Math.max(-most, Math.min(most, x));

    // --- /base: turns /cmd_vel into wheel speeds and says in /odom where the rover is ---
    const base = ros.node('/base'), drives = [sim.actuator('left'), sim.actuator('right')];
    const cmdVel = base.subscribe('/cmd_vel', 'geometry_msgs/msg/Twist');
    const odom = base.publisher('/odom', 'nav_msgs/msg/Odometry');
    odom.msg.header.frame_id = 'odom';
    odom.msg.child_frame_id = 'base_link';
    const facing = new Quaternion(), nose = v(1, 0, 0);
    let speed = 0, turning = 0;
    base.timer(0.05, () => {
      const { pose: { pose }, twist: { twist } } = odom.msg;
      pose.position = rover.pos;
      pose.orientation = facing.copy(rover.quat);
      twist.linear.x = speed;
      twist.angular.z = turning;
      odom.publish();
    });
    const driveBase = (dt: number) => {
      const wanted = cmdVel.latest;
      speed += clamp((wanted ? wanted.linear.x : 0) - speed, 2.2 * dt);
      turning += clamp((wanted ? wanted.angular.z : 0) - turning, SPIN_UP * dt);
      drives[0].ctrl = (speed - (turning * TRACK) / 2) / WHEEL;
      drives[1].ctrl = (speed + (turning * TRACK) / 2) / WHEEL;
    };

    // --- /pure_pursuit: steers along the arc that goes through the point ahead ---
    const pursuit = ros.node('/pure_pursuit');
    const plan = pursuit.publisher('/plan', 'nav_msgs/msg/Path', QOS.latched);
    plan.msg.header.frame_id = 'odom';
    plan.msg.poses = ROAD.filter((_, i) => i % 5 === 0).map(({ x, y }) => ({
      header: { stamp: { sec: 0, nanosec: 0 }, frame_id: 'odom' },
      pose: { position: { x, y, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } },
    }));
    plan.publish();
    const distance = pursuit.parameter('lookahead_dist', ahead.value as number, { min: 0.08, max: 0.7, description: 'How far ahead the target point is, in m' });
    const command = pursuit.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');
    const dot = v(ROAD[5].x, ROAD[5].y, 0.02), heading = v(1, 0, 0), turn = new Quaternion();
    let going = false, near = 0, curve = 0, away = 0, sideways = 0;
    pursuit.subscribe('/odom', 'nav_msgs/msg/Odometry', ({ pose: { pose: { position: p, orientation: q } } }) => {
      // The nearest path point only moves forward, and never jumps to a neighbouring lane.
      let best = Infinity;
      for (let i = near, to = Math.min(END, near + 15); i <= to; i++) {
        const d = Math.hypot(ROAD[i].x - p.x, ROAD[i].y - p.y);
        if (d < best) { best = d; near = i; }
      }
      let i = near;
      while (i < END && Math.hypot(ROAD[i].x - p.x, ROAD[i].y - p.y) < distance.value) i++;
      // Behind the finish the road goes on in a straight line.
      const beyond = i === END ? Math.max(0, distance.value - Math.hypot(FINISH.x - p.x, FINISH.y - p.y)) : 0;
      dot.set(ROAD[i].x + beyond, ROAD[i].y, 0.02);
      heading.set(1, 0, 0).applyQuaternion(turn.set(q.x, q.y, q.z, q.w));
      const dx = dot.x - p.x, dy = dot.y - p.y;
      const side = heading.x * dy - heading.y * dx; // how far the point is to the left
      curve = (2 * side) / (dx * dx + dy * dy);
      away = Math.hypot(dx, dy);
      sideways = side;
      const { linear, angular } = command.msg;
      linear.x = going && near < END ? ROAD[near].speed : 0;
      angular.z = clamp(linear.x * curve, 9);
      command.publish();
    });

    // --- What the player sees ---
    const strip = (half: number, z: number, color: number, offset = 0) => {
      const at: number[] = [], index: number[] = [];
      ROAD.forEach((p, i) => {
        const a = ROAD[Math.max(0, i - 1)], b = ROAD[Math.min(END, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y);
        const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
        at.push(p.x + nx * (offset + half), p.y + ny * (offset + half), z, p.x + nx * (offset - half), p.y + ny * (offset - half), z);
        if (i > 0) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
      });
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      const mesh = viz.add(new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.9, side: DoubleSide })));
      mesh.receiveShadow = true;
    };
    strip(LANE, 0.002, 0xe4e6ee);
    strip(0.005, 0.0035, QUANTITY.signal);
    strip(0.005, 0.003, 0x8d93a3, LANE);
    strip(0.005, 0.003, 0x8d93a3, -LANE);
    viz.label('Fast', 'velocity').at(v(-0.2, -0.77, 0.01));
    viz.label('Slow', 'velocity').at(v(0.3, -0.27, 0.01));
    viz.label('Fast', 'velocity').at(v(0.1, 0.78, 0.01));
    const face = viz.face(sim.body('head'), v(0, -0.024, 0), 0.028);
    const trail = viz.trail('velocity', { beads: 150, every: 0.05, size: 0.007 });
    const target = viz.add(new Mesh(new SphereGeometry(0.022, 20, 14), new MeshStandardMaterial({ color: QUANTITY.player, emissive: QUANTITY.player, emissiveIntensity: 0.3 })));
    const rod = viz.line('player', { width: 0.005 }), bend = viz.add(new Lines(16));
    const arrow = viz.arrow('velocity', { scale: 0.18 });
    const error = hud.plot({ label: 'Off the middle', unit: 'cm', min: -12, max: 12, seconds: 8, lines: [{ label: 'Rover', color: 'signal' }], goal: [-OFF * 100, OFF * 100] });
    const flag = viz.zone('disc', v(LANE, 0, 0.02), v(FINISH.x, FINISH.y, 0.02));
    const low = v(0, 0, 0), a = v(0, 0, 0), b = v(0, 0, 0);
    const looked = { fast: 0, slow: 0 }, drove = { fast: 0, slow: 0 }; // for the line after a win
    let off = 0, asked = ahead.value as number, done = false, swings = 0, side = 0;

    return {
      /** Metres of road behind the rover. */
      way: () => near * STEP,
      step(dt) {
        if (ahead.value !== asked) distance.set((asked = ahead.value));
        if (drive.value && !going) {
          going = true;
          sfx('whoosh', 0.5);
        }
        drive.enabled = !going;
        driveBase(dt);
        const p = ROAD[near], q = ROAD[Math.min(END, near + 1)], o = near === END ? ROAD[near - 1] : p, l = Math.hypot(q.x - o.x, q.y - o.y);
        const { pos } = rover;
        off = ((q.x - o.x) * (pos.y - p.y) - (q.y - o.y) * (pos.x - p.x)) / l;
        if (!going) return;
        trail.add(low.copy(pos).setZ(0.012), dt);
        error.push(off * 100);
        if (done) return;
        const part = p.speed === FAST ? 'fast' : 'slow';
        looked[part] += ahead.value * dt;
        drove[part] += dt;
        if (p.speed === FAST && Math.abs(off) > 0.03 && Math.sign(off) !== side) {
          side = Math.sign(off);
          if (++swings === 3) tell('It weaves: the dot is too near for this speed.');
        }
        if (Math.abs(off) > OFF) {
          sfx('thud');
          fail(ROAD[near].speed === FAST && distance.value < 0.35 ? 'Off the road: a near dot at high speed makes it weave.' : distance.value > 0.2 ? 'Off the road: with a far dot it cuts the corner.' : 'Off the road: the dot is so near that it steers too hard and too late.');
        } else if (near === END) {
          done = true;
          sfx('ding');
        }
      },
      progress: () => (done ? 1 : Math.min(0.99, near / END)),
      live(n) {
        n.L = away;
        n.y = sideways;
        n.c = curve;
        n.fast = ROAD[near].speed === FAST ? 1 : 0;
        n.far = looked.fast / Math.max(1e-3, drove.fast);
        n.near = looked.slow / Math.max(1e-3, drove.slow);
      },
      frame() {
        const { pos, quat } = rover;
        a.copy(pos).setZ(0.075);
        b.copy(dot).setZ(0.03);
        target.position.copy(b);
        rod.set(a, b);
        nose.set(1, 0, 0).applyQuaternion(quat);
        arrow.set(a, low.copy(nose).multiplyScalar(speed));
        // The arc from the rover through the dot: this is all that pure pursuit computes.
        bend.empty();
        const length = Math.min(0.8, distance.value * 1.1), n = 14;
        let x = pos.x, y = pos.y, yaw = Math.atan2(nose.y, nose.x);
        for (let i = 0; i < n; i++) {
          a.set(x, y, 0.01);
          yaw += (curve * length) / n;
          x += (Math.cos(yaw) * length) / n;
          y += (Math.sin(yaw) * length) / n;
          bend.piece(a, b.set(x, y, 0.01), 0.004, QUANTITY.player);
        }
        flag.fill = done ? 1 : 0;
        face.mood = done ? 'happy' : Math.abs(off) > 0.05 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Fast straight: look far ahead, steer calmly.');
    yield s.set('ahead', 0.45, 0.8);
    yield s.tap('drive');
    yield s.until(() => s.run.way() > 1.3);
    s.say('Slow, tight bends: pull the dot close.');
    yield s.set('ahead', 0.15, 0.5);
    yield s.until(() => s.run.way() > 5.15, 25);
    s.say('Fast again: look far ahead again.');
    yield s.set('ahead', 0.45, 0.5);
    yield s.wait(6);
  },
});
