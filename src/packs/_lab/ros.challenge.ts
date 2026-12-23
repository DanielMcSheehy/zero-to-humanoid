import { InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, Quaternion, v } from '@kit';

const RAYS = 36, RANGE_MAX = 1.5;
const WHEEL = 0.035, TRACK = 0.15; // metres: wheel radius, distance between the wheels
const START = v(-0.8, -0.35, 0), BAY = v(0.75, -0.35, 0.05);

const rays = Array.from({ length: RAYS }, (_, i) => (2 * Math.PI * i) / RAYS);
const wheel = (name: string, side: number) => `
  <body name="${name}" pos="0 ${side * TRACK / 2} 0">
    <joint name="${name}" axis="0 1 0" damping="0.0005"/>
    <geom type="cylinder" size="${WHEEL} 0.002" euler="90 0 0" mass="0.05" friction="1.2 0.005 0.0001" material="rubber"/>
    <geom type="cylinder" size="${WHEEL} 0.011" euler="90 0 0" mass="0.01" contype="0" conaffinity="0" material="rubber"/>
    <geom type="cylinder" size="0.018 0.0125" euler="90 0 0" mass="0.01" contype="0" conaffinity="0" material="brass"/>
  </body>`;

/** The reference for ROS challenges: four nodes, real topic names, and a player who only talks to them through ROS. */
export default defineChallenge({
  hook: 'This rover only listens to ROS messages.',
  goal: 'Send goals until the rover parks in the green bay.',
  why: 'Real robots work like this: small programs that only know each other by the messages they send.',
  hints: [
    'Nothing moves until you switch the motors on.',
    'The rover drives in a straight line. It stops when /scan sees a wall ahead.',
    'Send it to the gap at the far end of the wall first, then to the bay.',
  ],
  simplified: 'The robot is simulated by MuJoCo. The ROS 2 graph is a small copy that runs in your browser.',
  camera: { from: [0, -1.75, 1.6], look: [0, 0.02, 0] },
  mjcf: bench(`
    <worldbody>
      <body name="rover" pos="${START.x} ${START.y} ${WHEEL}">
        <freejoint/>
        <geom type="box" size="0.085 0.055 0.018" pos="0 0 0.016" mass="0.8" material="shell"/>
        <geom type="box" size="0.05 0.045 0.008" pos="-0.02 0 0.04" mass="0.05" material="sky"/>
        <geom type="sphere" size="0.012" pos="0.07 0 -0.0225" mass="0.02" friction="0.01 0.005 0.0001" material="steel"/>
        <geom type="sphere" size="0.012" pos="-0.07 0 -0.0225" mass="0.02" friction="0.01 0.005 0.0001" material="steel"/>
        <body name="head" pos="0.075 0 0.026" euler="0 0 90"/>
        <body name="laser" pos="-0.02 0 0.066">
          <geom type="cylinder" size="0.024 0.018" mass="0.03" material="graphite"/>
          ${rays.map((a, i) => `<site name="ray${i}" zaxis="${Math.cos(a)} ${Math.sin(a)} 0"/>`).join('')}
        </body>
        ${wheel('left', 1)}${wheel('right', -1)}
      </body>
      <geom name="wall" type="box" size="0.02 0.525 0.07" pos="0.1 -0.275 0.07" material="wood"/>
      <geom name="crate" type="box" size="0.07 0.07 0.07" pos="-0.45 0.6 0.07" euler="0 0 20" material="card"/>
    </worldbody>
    <actuator>
      <velocity name="left" joint="left" kv="0.02" forcerange="-0.12 0.12"/>
      <velocity name="right" joint="right" kv="0.02" forcerange="-0.12 0.12"/>
    </actuator>
    <sensor>${rays.map((_, i) => `<rangefinder name="ray${i}" site="ray${i}"/>`).join('')}</sensor>`),
  controls: {
    goal: { type: 'handle', label: 'Goal', at: [-0.2, -0.35, 0.03], x: [-1.05, 1.05], y: [-0.65, 0.65] },
    motors: { type: 'toggle', label: 'Motors', key: 'KeyE' },
    speed: { type: 'slider', label: 'Top speed', min: 0.1, max: 0.6, step: 0.05, value: 0.3, unit: 'm/s', keys: ['KeyA', 'KeyD'] },
    send: { type: 'tap', label: 'Send goal', key: 'Space' },
  },

  start({ sim, controls, viz, hud, ros, tell, sfx, hold }) {
    const rover = sim.body('rover');

    // --- /base: turns /cmd_vel into wheel speeds, and wheel turns into /odom ---
    const base = ros.node('/base');
    const wheels = [sim.joint('left'), sim.joint('right')], drives = [sim.actuator('left'), sim.actuator('right')];
    const odom = base.publisher('/odom', 'nav_msgs/msg/Odometry');
    odom.msg.header.frame_id = 'odom';
    odom.msg.child_frame_id = 'base_link';
    const moved = base.transform('odom', 'base_link');
    const UP = v(0, 0, 1), at = v(0, 0, 0), facing = new Quaternion();
    let yaw = 0, powered = false, lastCommand = -1;
    const cmdVel = base.subscribe('/cmd_vel', 'geometry_msgs/msg/Twist', () => { lastCommand = ros.time; });
    base.service('/set_motor_power', 'std_srvs/srv/SetBool', (request, response) => {
      powered = request.data;
      response.success = true;
      response.message = powered ? 'Motors on' : 'Motors off';
    });
    base.timer(0.02, () => {
      odom.msg.pose.pose.position = at;
      odom.msg.pose.pose.orientation = facing;
      odom.publish();
      moved.send(at, facing);
    });
    const driveBase = (dt: number) => {
      // Like a real base: no command for half a second means stop.
      const heard = powered && cmdVel.latest !== null && ros.time - lastCommand < 0.5;
      const forward = heard ? cmdVel.latest!.linear.x : 0, turn = heard ? cmdVel.latest!.angular.z : 0;
      drives[0].ctrl = (forward - turn * TRACK / 2) / WHEEL;
      drives[1].ctrl = (forward + turn * TRACK / 2) / WHEEL;

      const left = wheels[0].vel * WHEEL, right = wheels[1].vel * WHEEL;
      const { linear, angular } = odom.msg.twist.twist;
      linear.x = (left + right) / 2;
      angular.z = (right - left) / TRACK;
      yaw += angular.z * dt;
      at.x += linear.x * Math.cos(yaw) * dt;
      at.y += linear.x * Math.sin(yaw) * dt;
      facing.setFromAxisAngle(UP, yaw);
    };

    // --- /lidar: ten scans a second ---
    const lidar = ros.node('/lidar');
    lidar.staticTransform('base_link', 'laser', v(-0.02, 0, 0.066));
    const beams = rays.map((_, i) => sim.sensor(`ray${i}`));
    const scan = lidar.publisher('/scan', 'sensor_msgs/msg/LaserScan', { reliability: 'best_effort', depth: 5 });
    Object.assign(scan.msg, {
      angle_max: rays[RAYS - 1], angle_increment: rays[1], scan_time: 0.1, range_min: 0.03, range_max: RANGE_MAX,
    });
    scan.msg.header.frame_id = 'laser';
    lidar.timer(0.1, () => {
      for (let i = 0; i < RAYS; i++) {
        const range = beams[i].value;
        scan.msg.ranges[i] = range < 0 || range > RANGE_MAX ? Infinity : range;
      }
      scan.publish();
    });

    // --- /navigator: drives straight at the goal and gives up when something is in the way ---
    const navigator = ros.node('/navigator');
    navigator.staticTransform('map', 'odom', START);
    const speed = navigator.parameter('max_vel_x', controls.speed.value, { min: 0.1, max: 0.6, description: 'Top speed in m/s' });
    const command = navigator.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');
    const seen = navigator.subscribe('/scan', 'sensor_msgs/msg/LaserScan', null, { reliability: 'best_effort', depth: 1 });
    let closest = Infinity, closestAt = 0;
    const nav = navigator.actionServer('/navigate_to_pose', 'nav2_msgs/action/NavigateToPose', {
      onGoal: () => { closest = Infinity; },
    });
    const giveUp = (reason: string) => {
      nav.active!.result.error_msg = reason;
      nav.active!.abort();
    };
    const forwards = v(0, 0, 0), whereAmI = navigator.tf;
    navigator.timer(0.05, () => {
      const { linear, angular } = command.msg;
      linear.x = angular.z = 0;
      const pose = whereAmI.lookup('map', 'base_link');
      if (nav.active && pose) {
        const { goal: { pose: { pose: { position: to } } }, feedback } = nav.active;
        const dx = to.x - pose.pos.x, dy = to.y - pose.pos.y, distance = Math.hypot(dx, dy);
        forwards.set(1, 0, 0).applyQuaternion(pose.quat);
        const off = Math.atan2(forwards.x * dy - forwards.y * dx, forwards.x * dx + forwards.y * dy);
        const lined = Math.abs(off) < 0.3;
        if (lined && distance < closest - 0.02 || !lined && powered) {
          closest = Math.min(closest, distance);
          closestAt = ros.time;
        }
        feedback.current_pose.header.frame_id = 'map';
        feedback.current_pose.pose.position = pose.pos;
        feedback.current_pose.pose.orientation = pose.quat;
        feedback.distance_remaining = distance;
        nav.active.publishFeedback();
        if (distance < 0.03) nav.active.succeed();
        else if (lined && clearAhead() < Math.min(0.2, distance)) giveUp('/scan sees a wall ahead');
        else if (ros.time - closestAt > 2) giveUp(powered ? 'no progress' : 'the motors are off');
        else {
          linear.x = lined ? Math.min(speed.value, 1.5 * distance + 0.03) * Math.cos(off) : 0;
          angular.z = Math.max(-2.5, Math.min(2.5, 4 * off));
        }
      }
      command.publish();
    });
    const clearAhead = () => {
      let nearest = Infinity;
      const { latest } = seen;
      if (latest) for (let i = -3; i <= 3; i++) nearest = Math.min(nearest, latest.ranges[(i + RAYS) % RAYS]);
      return nearest;
    };

    // --- /player: the panel on the screen ---
    const player = ros.node('/player');
    const power = player.client('/set_motor_power', 'std_srvs/srv/SetBool');
    const goals = player.actionClient('/navigate_to_pose', 'nav2_msgs/action/NavigateToPose');
    let motors = false, topSpeed = controls.speed.value, parked = false;
    let sent: ReturnType<typeof goals.send> | null = null;
    const sendGoal = () => {
      parked = false;
      sent = goals.send({ pose: { header: { frame_id: 'map' }, pose: { position: controls.goal.value } } }, {
        onEnd: (status, result) => {
          if (status === 'succeeded') {
            sfx('ding');
            parked = bay.contains(rover.pos);
          } else if (result.error_msg) {
            sfx('fail');
            tell(`Goal aborted: ${result.error_msg}`);
          }
        },
      });
      target.set(controls.goal.value.x, controls.goal.value.y, 0.004);
    };

    // --- What the player sees ---
    const bay = viz.zone('box', v(0.14, 0.14, 0.05), BAY);
    const face = viz.face(sim.body('head'), v(0, -0.012, 0.006), 0.04);
    const speedArrow = viz.arrow('velocity', { scale: 0.7, unit: 'm/s', digits: 2 });
    const trail = viz.trail('velocity', { beads: 60, every: 0.15, size: 0.006 });
    const route = viz.line('goal', { width: 0.004 });
    const status = viz.label('Motors off', 'signal');
    const remaining = hud.plot({
      label: 'Distance to goal', unit: 'm', min: 0, max: 2, seconds: 10, lines: [{ label: 'Distance', color: 'goal' }],
    });
    const dots = viz.add(new InstancedMesh(
      new SphereGeometry(0.009, 10, 8), new MeshBasicMaterial({ color: QUANTITY.danger, depthTest: false, transparent: true }), RAYS));
    dots.frustumCulled = false;
    dots.renderOrder = 4; // seen through the wall that they lie on
    const dot = v(0, 0, 0), place = new Matrix4(), target = v(0, 0, 0), nose = v(0, 0, 0), arrow = v(0, 0, 0), ground = v(0, 0, 0);
    const parkedFor = hold(1);
    let held = 0;
    const stay = sim.body('rover').pos.distanceTo(BAY);

    // Dots go where the robot thinks the walls are. When its wheels slip, they drift off the real walls.
    const frames = player.tf;
    player.subscribe('/scan', 'sensor_msgs/msg/LaserScan', ({ ranges, angle_increment }) => {
      const laser = frames.lookup('map', 'laser');
      if (!laser) return;
      for (let i = 0; i < RAYS; i++) {
        const hit = Number.isFinite(ranges[i]);
        dot.set(Math.cos(i * angle_increment), Math.sin(i * angle_increment), 0).multiplyScalar(hit ? ranges[i] : 0);
        dot.applyQuaternion(laser.quat).add(laser.pos);
        dots.setMatrixAt(i, place.makeScale(+hit, +hit, +hit).setPosition(dot));
      }
      dots.instanceMatrix.needsUpdate = true;
    }, { reliability: 'best_effort' });

    return {
      /** How the last goal went. */
      status: () => sent?.status ?? 'none',
      step(dt) {
        if (controls.motors.value !== motors) power.call({ data: motors = controls.motors.value });
        if (controls.speed.value !== topSpeed) speed.set(topSpeed = controls.speed.value);
        if (controls.send.value) sendGoal();
        driveBase(dt);
        trail.add(ground.copy(rover.pos).setZ(0.008), dt);
        held = parkedFor(parked);
        const goal = sent && !sent.done ? target : controls.goal.value; // with no goal under way: to where the knob is
        remaining.push(Math.hypot(goal.x - rover.pos.x, goal.y - rover.pos.y));
      },
      frame() {
        bay.fill = held;
        const driving = sent !== null && !sent.done;
        const pace = odom.msg.twist.twist.linear.x;
        arrow.set(pace, 0, 0).applyQuaternion(rover.quat);
        nose.set(0.1, 0, 0.03).applyQuaternion(rover.quat).add(rover.pos);
        speedArrow.set(nose, arrow);
        status.at(rover.pos, 0.17);
        if (driving) {
          route.set(ground.copy(rover.pos).setZ(0.004), target);
          status.number(sent!.feedback.distance_remaining, 'm to go', 2);
        } else {
          route.hide();
          status.text = !powered ? 'Motors off' : sent ? `Goal ${sent.status}` : 'Waiting for a goal';
        }
        face.mood = parked ? 'happy' : sent?.status === 'aborted' ? 'worried' : 'calm';
      },
      progress: () => held >= 1 ? 1 : 0.8 * Math.max(0, 1 - rover.pos.distanceTo(BAY) / stay) + 0.19 * held,
    };
  },

  *solution(s) {
    const arrived = () => s.run.status() === 'succeeded';
    s.say('Switch the motors on. That calls a service.');
    yield s.set('motors', true);
    yield s.wait(0.6);
    s.say('First goal: the gap at the end of the wall');
    yield s.set('goal', [0.16, 0.52, 0.03], 1);
    yield s.tap('send');
    yield s.wait(0.1);
    yield s.until(arrived);
    s.say('Now the way to the bay is free');
    yield s.set('goal', [BAY.x, BAY.y, 0.03], 1);
    yield s.tap('send');
    yield s.wait(0.1);
    yield s.until(arrived);
    s.say('Parked. The action reports: succeeded.');
    yield s.wait(1.5);
  },
});
