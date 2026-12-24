import { BoxGeometry, Euler, Group, Mesh, MeshStandardMaterial, Quaternion } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { BalanceView, RobotFace, humanoid } from '../../kits/legged/index.ts';
import { clamp } from '../../kits/legged/robot.ts';
import { BodyRobot, Cheer } from './l9-body-robot.ts';

const RAD = Math.PI / 180;
/** Degrees by which the chip sits crooked on the trunk, forward and to the left: first as built, then after the hit. */
const CROOKED = [{ forward: 5.5, side: 0 }, { forward: -3, side: 4 }] as const;
const FINE = 1.3, SLIP = 8; // degrees, and degrees per second by which the hit chip slips
const AT = { x: -0.35, y: 0.1 }, HEADING = -30; // of the robot
const BALL = { mass: 1.6, far: 1.15, z: 0.86, speed: 4 };
const front = { x: Math.cos(HEADING * RAD), y: Math.sin(HEADING * RAD) };
const POST = { x: AT.x + BALL.far * front.x, y: AT.y + BALL.far * front.y };

export default defineChallenge({
  hook: 'This robot stands up straight. At least, that is what it feels.',
  goal: 'Turn the chip until the robot is upright. Then take a hit and do it again.',
  why: 'The IMU in the trunk tells a humanoid which way is down. A mounting error of a few degrees makes it lean, or walk away.',
  hints: [
    'The robot keeps the chip level, not its own body.',
    'It leans back? Then the chip sits tipped forward. Turn it flat into the green frame.',
    'First: 5.5° back. After the hit: about 3° forward and 4° right.',
  ],
  simplified: 'The IMU only tells it which way is down. The robot knows its position and speed exactly, and the chip is drawn large.',
  camera: { from: [0.1, -3, 1.5], look: [0.1, 0, 0.72] },
  mat: { size: [2.6, 1.8], grid: 0.25 },
  controls: {
    forward: { type: 'slider', label: 'Chip: back / forward', min: -12, max: 12, value: 0, step: 0.5, unit: '°', keys: ['ArrowDown', 'ArrowUp'] },
    side: { type: 'slider', label: 'Chip: left / right', min: -12, max: 12, value: 0, step: 0.5, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`${humanoid({ ...AT, heading: HEADING })}<worldbody>
    <geom type="cylinder" size=".02 ${(BALL.z - 0.08) / 2}" pos="${POST.x} ${POST.y} ${(BALL.z - 0.08) / 2}" contype="0" conaffinity="0" material="graphite"/>
    <body name="ball" pos="${POST.x} ${POST.y} ${BALL.z}"><freejoint/><geom name="ball" type="sphere" size=".08" mass="${BALL.mass}" contype="1" condim="6" friction=".8 .01 .004" material="rose"/></body>
  </worldbody>`),
  start({ sim, controls, viz, hud, fail, tell, sfx, hold }) {
    const robot = new BodyRobot(sim), cheer = new Cheer(robot), face = new RobotFace(viz, robot);
    const balance = new BalanceView(viz, robot, { pressure: false });
    const ball = sim.body('ball'), post = v(POST.x, POST.y, BALL.z), still = new Quaternion(), upright = hold(1.2);
    const plot = hud.plot({ label: 'Real lean of the trunk', unit: '°', min: -12, max: 12, seconds: 6, goal: [-FINE, FINE], lines: [{ label: 'forward', color: 'signal' }, { label: 'right', color: 'velocity' }] });
    // The chip in its frame on the trunk, five times as large, beside the head.
    const mount = viz.add(new Group()), chip = new Group();
    const plain = (color: number, opacity = 1) => new MeshStandardMaterial({ color, roughness: 0.5, transparent: opacity < 1, opacity });
    const frame = plain(QUANTITY.goal, 0.55);
    for (const s of [-1, 1]) {
      const long = new Mesh(new BoxGeometry(0.34, 0.012, 0.03), frame), short = new Mesh(new BoxGeometry(0.012, 0.34, 0.03), frame);
      long.position.y = 0.17 * s;
      short.position.x = 0.17 * s;
      mount.add(long, short);
    }
    const board = new Mesh(new BoxGeometry(0.29, 0.29, 0.02), plain(0x2f6f8f)), core = new Mesh(new BoxGeometry(0.13, 0.13, 0.035), plain(0x22262c));
    core.position.z = 0.02;
    chip.add(board, core);
    for (let i = 0; i < 10; i++) {
      const pin = new Mesh(new BoxGeometry(0.03, 0.012, 0.012), plain(0xd8b25a));
      pin.position.set(i % 2 ? 0.08 : -0.08, 0.05 - 0.025 * Math.floor(i / 2), 0.02);
      chip.add(pin);
    }
    mount.add(chip);
    const feels = viz.arrow('signal', { scale: 0.3, width: 0.012 }), spine = viz.line('signal', { width: 0.01, shadow: false }), plumb = viz.line('goal', { width: 0.008, shadow: false });
    const word = viz.label('', 'signal'), down = v(0, 0, 0), at = v(0, 0, 0), top = v(0, 0, 0), dir = v(0, 0, 0), turn = new Euler();
    const fault = { forward: CROOKED[0].forward as number, side: CROOKED[0].side as number };
    let round = 0, flying = false, hit = false, over = false, share = 0, forward = 0, right = 0, first = 0;

    return {
      robot,
      round: () => round,
      hit: () => hit,
      step(dt) {
        if (!flying) ball.place(post, still);
        // The hit has twisted the chip on its screws.
        if (hit) {
          fault.forward += clamp(CROOKED[1].forward - fault.forward, SLIP * dt);
          fault.side += clamp(CROOKED[1].side - fault.side, SLIP * dt);
        }
        const { error } = robot.imu;
        error.forward = (fault.forward + controls.forward.value) * RAD;
        error.side = (fault.side - controls.side.value) * RAD;
        robot.command.forward = robot.command.side = robot.command.turn = 0;
        if (round === 2) cheer.step(dt);
        robot.step();
        // What the trunk really does, in its own directions.
        dir.set(0, 0, 1).applyQuaternion(robot.trunk.quat);
        const c = Math.cos(robot.yaw), s = Math.sin(robot.yaw);
        forward = Math.asin(clamp(dir.x * c + dir.y * s, 1)) / RAD;
        right = Math.asin(clamp(dir.x * s - dir.y * c, 1)) / RAD;
        plot.push(forward, right);
        if (over || round === 2) return;
        const flat = Math.abs(error.forward) < FINE * RAD && Math.abs(error.side) < FINE * RAD;
        share = upright((round === 0 || hit) && flat && robot.mode === 'stand' && robot.tilt < 2 * RAD);
        if (share === 1) {
          if (round === 0) first = controls.forward.value;
          round++;
          share = 0;
          upright(false);
          sfx('ding');
          viz.pop('Upright', robot.head.pos, 'goal');
          if (round === 1) {
            tell('Good. Now let us see if the chip is screwed on well...');
            flying = true;
            const time = BALL.far / BALL.speed;
            const v0 = sim.model.jnt_dofadr[sim.model.body_jntadr[ball.id]], { qvel } = sim.data;
            qvel[v0] = (robot.com.x - post.x) / time;
            qvel[v0 + 1] = (robot.com.y - post.y) / time;
            qvel[v0 + 2] = (0.92 - post.z) / time + 4.905 * time;
          }
        }
        if (flying && !hit && sim.touching(ball, robot.trunk)) {
          hit = true;
          sfx('thud');
          tell('The hit has twisted the chip!');
        }
        if (robot.fallen) {
          over = true;
          fail('It trusted a crooked chip until it fell.');
        } else if (Math.abs(robot.com.x) > 1.4 || Math.abs(robot.com.y) > 1) {
          over = true;
          fail('It leans, so it walks, all the way off the mat. Turn the chip sooner.');
        }
      },
      progress: () => (round + (round < 2 ? 0.95 * share : 0)) / 2,
      live(n) {
        const { error } = robot.imu;
        n.a = robot.tilt;
        n.h = robot.com.z;
        n.s = n.h * Math.sin(n.a);
        n.felt = Math.hypot(forward + error.forward / RAD, right - error.side / RAD);
        n.first = first;
        n.forward = controls.forward.value;
        n.side = controls.side.value;
      },
      frame() {
        const { error } = robot.imu, flat = Math.abs(error.forward) < FINE * RAD && Math.abs(error.side) < FINE * RAD;
        mount.position.copy(robot.head.pos).add(top.set(0.5, 0, 0.12));
        mount.quaternion.copy(robot.trunk.quat);
        chip.quaternion.setFromEuler(turn.set(-error.side, error.forward, 0));
        frame.opacity = flat ? 0.9 : 0.5;
        feels.set(mount.position, down.set(0, 0, -1).applyQuaternion(chip.quaternion).applyQuaternion(mount.quaternion));
        word.text = flat ? 'Flat in its frame' : 'IMU: "this is down"';
        word.color = flat ? 'goal' : 'signal';
        word.at(mount.position, 0.24);
        at.copy(robot.trunk.pos);
        dir.set(0, 0, 0.85).applyQuaternion(robot.trunk.quat);
        spine.set(at, top.copy(at).add(dir));
        plumb.set(at, top.copy(at).setZ(at.z + 0.85));
        balance.update();
        face.update();
        if (round === 2) face.face.mood = 'happy';
      },
    };
  },
  *solution(s) {
    s.say('It leans back, but it feels upright: the chip sits tipped forward.');
    yield s.wait(1.5);
    yield s.set('forward', -5.5, 1.5);
    s.say('Flat in its frame. Now the robot is upright too.');
    yield s.until(() => s.run.hit());
    s.say('Twisted! It feels a lean that is not there, and walks off.');
    yield s.wait(2.2);
    yield s.all(s.set('forward', 3, 0.8), s.set('side', 4, 0.8));
    s.say('Both directions corrected: it comes to rest.');
    yield s.until(() => s.run.round() === 2);
    yield s.wait(1);
  },
});
