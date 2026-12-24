import { CircleGeometry, DoubleSide, Mesh, MeshBasicMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { driveGraph, SHOW, towards, wheel, wrap, yawOf } from './l7a-wheels-parts.ts';

const R = 0.026, ARM = 0.062, SPEED = 0.3, DEG = Math.PI / 180;
const STAR = v(0.05, 0.05, 0), START = v(-0.68, 0.12, R);
const SPOTS = [[-0.42, -0.36], [0.2, -0.42], [0.66, -0.06], [0.38, 0.42]] as const;
const VIEW = 20 * DEG; // half the angle that the camera sees
const FILM = 60, LOST = 1.8; // seconds: enough for one mouse that walks between stick and slider
const MODULES = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y], i) => ({ name: `m${i}`, x: x * ARM, y: y * ARM }));

export default defineChallenge({
  hook: 'Every wheel steers itself: drive one way while you look another.',
  goal: 'Film all four spots in one take. The star must stay in the picture.',
  why: 'Swerve drives go any way while facing any way, on full rubber tyres. Camera dollies and fast warehouse robots use them.',
  hints: ['The stick moves the robot. The slider only turns it. Use both at once.', 'Watch the wheels: each one points along its own path. Their paths differ while it turns.', 'Drive in short pushes, and turn the camera back to the star before each next one.'],
  camera: { from: [0, -1.45, 1.4], look: [0, 0.02, 0.02] },
  mat: { size: [1.8, 1.2] },
  controls: {
    move: { type: 'pad', label: 'Move', keys: 'wasd' },
    face: { type: 'slider', label: 'Turn the camera', min: -270, max: 90, value: 0, step: 1, unit: '°', keys: ['KeyQ', 'KeyE'] },
  },
  mjcf: bench(`${SHOW}
    <worldbody>
      <geom type="cylinder" size=".07 .015" pos="${STAR.x} ${STAR.y} .015" material="shell"/>
      <body name="star" pos="${STAR.x} ${STAR.y} .03">
        <geom type="capsule" size=".026" fromto="0 0 .03 0 0 .075" material="rose"/>
        <geom type="sphere" size=".03" pos="0 0 .12" material="shell"/>
        <geom class="show" type="cylinder" size=".024 .014" pos="0 0 .158" material="graphite"/><geom class="show" type="cylinder" size=".036 .002" pos="0 0 .145" material="graphite"/>
      </body>
      <body name="robot" pos="${START.x} ${START.y} ${START.z}"><freejoint/>
        <geom type="box" size=".08 .08 .012" pos="0 0 .042" mass="1.2" material="shell"/>
        <geom class="show" type="box" size=".035 .028 .022" pos=".012 0 .077" material="graphite"/>
        <geom class="show" type="cylinder" size=".016 .014" pos=".058 0 .077" euler="0 90 0" material="sky"/>
        <geom class="show" type="cylinder" size=".016 .005" pos=".022 .034 .1" euler="90 0 0" material="steel"/><geom class="show" type="cylinder" size=".016 .005" pos="-.014 .034 .1" euler="90 0 0" material="steel"/>
        ${MODULES.map(({ name, x, y }) => `<body name="${name}" pos="${x} ${y} 0"><joint name="${name}" axis="0 0 1" armature=".0002"/>
          <geom class="show" type="cylinder" size=".016 .003" pos="0 0 .03" mass=".01" material="brass"/>${wheel(`${name}_wheel`, '0 0 0', R, 0.008)}</body>`).join('')}
      </body>
    </worldbody>
    <actuator>${MODULES.map(({ name }) => `<position name="${name}" joint="${name}" kp="1.2" kv=".03" forcerange="-.6 .6"/>
      <velocity name="${name}_wheel" joint="${name}_wheel" kv=".04" forcerange="-.1 .1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, ros, sfx, fail, hold }) {
    const robot = sim.body('robot');
    const modules = MODULES.map(({ name, x, y }) => ({ x, y, hub: sim.body(name), steer: sim.joint(name), servo: sim.actuator(name), roll: sim.joint(`${name}_wheel`), motor: sim.actuator(`${name}_wheel`), arrow: viz.arrow('velocity', { scale: 0.4, width: 0.008 }) }));
    const graph = driveGraph(ros, START);

    const star = viz.face(sim.body('star'), v(0, -0.028, 0.122), 0.024);
    const picture = new Mesh(new CircleGeometry(0.62, 24, -VIEW, 2 * VIEW), new MeshBasicMaterial({ color: QUANTITY.goal, transparent: true, opacity: 0.34, side: DoubleSide, depthWrite: false }));
    viz.add(picture);
    const spots = SPOTS.map(([x, y]) => viz.zone('disc', v(0.075, 0, 0.02), v(x, y, 0.021)));
    const names = SPOTS.map(([x, y], i) => viz.label(`${i + 1}`, 'signal').at(v(x, y, 0.05)));
    const film = hud.gauge({ label: 'Film left', unit: 's', min: 0, max: FILM, digits: 0, color: 'signal' });
    const off = hud.gauge({ label: 'Star off centre', unit: '°', min: 0, max: 40, digits: 0, color: 'signal', goal: [0, VIEW / DEG] });
    const shot = hold(0.4), at = v(0, 0, 0), arrow = v(0, 0, 0);
    let next = 0, held = 0, left = FILM, lost = 0, facing = 0, miss = 0, rolling = false, spin = 0, way = 0, turned = 0;
    const wheels = [0, 0, 0, 0], split = [0, 0]; // how fast each wheel rolls now, and the slowest and fastest at the moment when they differed most

    return {
      next: () => next,
      step(dt) {
        const yaw = yawOf(robot.quat), cos = Math.cos(yaw), sin = Math.sin(yaw), { x, y } = controls.move.value;
        const push = SPEED / Math.max(1, Math.hypot(x, y));
        facing = towards(facing, -controls.face.value * DEG, 1.8 * dt); // to the right on the slider is clockwise
        const { linear, angular } = graph.wish;
        linear.x = (x * cos + y * sin) * push;
        linear.y = (y * cos - x * sin) * push;
        angular.z = Math.max(-2, Math.min(2, 10 * wrap(facing - yaw)));
        if (Math.abs(angular.z) < 0.02) angular.z = 0;

        // Each wheel gets its own direction and speed: the drive plus the turn at the place of the wheel.
        const wish = graph.heard();
        let forward = 0, side = 0, turn = 0;
        for (let i = 0; i < 4; i++) {
          const m = modules[i];
          const vx = wish ? wish.linear.x - wish.angular.z * m.y : 0, vy = wish ? wish.linear.y + wish.angular.z * m.x : 0, speed = Math.hypot(vx, vy);
          const now = m.steer.pos;
          if (speed > 0.004) {
            const aim = Math.atan2(vy, vx);
            m.servo.ctrl = aim + Math.PI * Math.round((now - aim) / Math.PI); // the shorter way: rolling backwards is fine too
          }
          const error = m.servo.ctrl - now, ahead = vx * Math.cos(m.servo.ctrl) + vy * Math.sin(m.servo.ctrl);
          m.motor.ctrl = (ahead * Math.max(0, Math.cos(error)) ** 3) / R;
          wheels[i] = Math.hypot(vx, vy);
          const real = m.roll.vel * R, rx = real * Math.cos(now), ry = real * Math.sin(now);
          forward += rx / 4;
          side += ry / 4;
          turn += (m.x * ry - m.y * rx) / (8 * ARM * ARM);
        }
        graph.count(forward, side, turn, dt);
        spin = wish?.angular.z ?? 0;

        if (next === SPOTS.length) return;
        rolling ||= x !== 0 || y !== 0;
        if (rolling) left -= dt;
        way += Math.hypot(forward, side) * dt;
        turned += Math.abs(turn) * dt;
        const slow = Math.min(...wheels), fast = Math.max(...wheels);
        if (fast - slow > split[1] - split[0]) [split[0], split[1]] = [slow, fast];
        const p = robot.pos;
        miss = Math.abs(wrap(Math.atan2(STAR.y - p.y, STAR.x - p.x) - yaw));
        const seen = miss < VIEW;
        if (!seen && lost === 0) sfx('whoosh', 0.4);
        lost = seen ? 0 : lost + dt;
        held = shot(seen && spots[next].contains(at.set(p.x, p.y, 0.021)));
        if (held === 1) {
          held = 0;
          sfx('ding');
          viz.pop('Got it', at.set(p.x, p.y, 0.16), 'goal');
          next++;
        } else if (lost > LOST) fail('Cut! The star left the picture. Turn while you drive.');
        else if (left <= 0) fail('Out of film. Move and turn at the same time.');
      },
      progress: () => (next + held * 0.9) / SPOTS.length,
      live(n) {
        n.w = spin;
        n.r = ARM * Math.SQRT2;
        n.u = n.w * n.r;
        n.slow = Math.min(...wheels);
        n.fast = Math.max(...wheels);
        n.way = way;
        n.turned = turned / DEG;
        [n.near, n.far] = split;
      },
      frame() {
        const p = robot.pos, yaw = yawOf(robot.quat);
        for (const m of modules) {
          const a = yaw + m.steer.pos, speed = m.roll.vel * R;
          m.arrow.set(at.copy(m.hub.pos).setZ(0.06), arrow.set(Math.cos(a) * speed, Math.sin(a) * speed, 0));
        }
        picture.position.set(p.x, p.y, 0.006);
        picture.rotation.z = yaw;
        picture.material.color.setHex(lost > 0 ? QUANTITY.danger : QUANTITY.goal);
        for (let i = 0; i < spots.length; i++) {
          spots[i].visible = i === next;
          spots[i].fill = i === next ? held : 0;
          names[i].color = i < next ? 'goal' : 'signal';
          names[i].text = i < next ? '✓' : `${i + 1}`;
        }
        film.set(Math.max(0, left));
        off.set(Math.min(40, miss / DEG));
        star.mood = lost > 0 ? 'worried' : next === SPOTS.length ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const { run } = s, robot = s.sim.body('robot');
    const says = ['Drive one way, look another way.', 'It slides past the star and turns at the same time.', 'Each wheel points along its own curve.', 'Backwards, sideways: it is all the same to a swerve drive.'];
    let face = 0;
    for (let i = 0; i < SPOTS.length; i++) {
      s.say(says[i]);
      while (run.next() === i) {
        const dx = SPOTS[i][0] - robot.pos.x, dy = SPOTS[i][1] - robot.pos.y, far = Math.hypot(dx, dy), push = Math.min(1, far / 0.08) / Math.max(far, 1e-6);
        face += wrap(Math.atan2(STAR.y - robot.pos.y, STAR.x - robot.pos.x) - face);
        yield s.set('move', far < 0.01 ? { x: 0, y: 0 } : { x: dx * push, y: dy * push });
        yield s.set('face', -face / DEG);
        yield s.wait(0.03);
      }
    }
    yield s.set('move', { x: 0, y: 0 });
    s.say('One take, four spots.');
    yield s.wait(0.5);
  },
});
