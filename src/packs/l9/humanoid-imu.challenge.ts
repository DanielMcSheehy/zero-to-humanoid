import { BoxGeometry, Euler, Group, Mesh, MeshStandardMaterial, Quaternion } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { BalanceView, RobotFace, humanoid } from '../../kits/legged/index.ts';
import { clamp } from '../../kits/legged/robot.ts';
import { BodyRobot, Cheer } from './l9-body-robot.ts';

const RAD = Math.PI / 180;
/**
 * Degrees by which the chip sits crooked on the trunk: first as built, then after each hit, forwards or backwards and to
 * either side. The robot stands with that much, and tips over with a few degrees more.
 */
const BUILT = 5.5, HITS = [{ forward: 6.8, side: 0 }, { forward: 0, side: 8.8 }, { forward: 4.8, side: 6 }, { forward: 4.8, side: 6 }] as const;
const WAYS = ['forward', 'side'] as const;
const ROUNDS = 1 + HITS.length, TURN = 12; // the player can turn the chip this far
const FINE = 1.3, SLIP = 8, SCREW = 12; // degrees, and degrees per second: how fast a hit chip slips, and how fast the player can turn it
const AT = { x: -0.35, y: 0.1 }, HEADING = -30; // of the robot
const BALL = { mass: 0.5, far: 1.15, z: 0.86, speed: 4 };
const front = { x: Math.cos(HEADING * RAD), y: Math.sin(HEADING * RAD) };
const POST = { x: AT.x + BALL.far * front.x, y: AT.y + BALL.far * front.y };

export default defineChallenge({
  hook: 'This robot stands up straight. At least, that is what it feels.',
  goal: 'Turn the chip until the robot is upright. Do it again after each of 4 hits.',
  why: 'The IMU in the trunk tells a humanoid which way is down. A mounting error of a few degrees makes it lean, or walk away.',
  hints: [
    'The robot keeps the chip level, not its own body.',
    'The lid is shut? Read the body: it leans back when the chip sits tipped forward.',
    'So turn the chip the same way as the body leans, until it stands on the green line.',
  ],
  simplified: 'The IMU only tells it which way is down. The robot knows its position and speed exactly, and the chip is drawn large.',
  camera: { from: [0.1, -3, 1.5], look: [0.1, 0, 0.72] },
  mat: { size: [2.6, 1.8], grid: 0.25 },
  controls: {
    forward: { type: 'slider', label: 'Chip: back / forward', min: -TURN, max: TURN, value: 0, step: 0.5, unit: '°', keys: ['ArrowDown', 'ArrowUp'] },
    side: { type: 'slider', label: 'Chip: left / right', min: -TURN, max: TURN, value: 0, step: 0.5, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`${humanoid({ ...AT, heading: HEADING })}<worldbody>
    <geom type="cylinder" size=".02 ${(BALL.z - 0.08) / 2}" pos="${POST.x} ${POST.y} ${(BALL.z - 0.08) / 2}" contype="0" conaffinity="0" material="graphite"/>
    <body name="ball" pos="${POST.x} ${POST.y} ${BALL.z}"><freejoint/><geom name="ball" type="sphere" size=".08" mass="${BALL.mass}" contype="1" condim="6" friction=".8 .01 .004" material="rose"/></body>
  </worldbody>`),
  start({ sim, controls, viz, hud, rng, fail, tell, sfx, hold }) {
    const robot = new BodyRobot(sim), cheer = new Cheer(robot), face = new RobotFace(viz, robot);
    const balance = new BalanceView(viz, robot, { pressure: false });
    const ball = sim.body('ball'), post = v(POST.x, POST.y, BALL.z), still = new Quaternion(), upright = hold(1);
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
    // After the first round a lid hides it: from then on only the body shows how the chip sits.
    const lid = new Mesh(new BoxGeometry(0.31, 0.31, 0.07), plain(0xf5f6fa));
    mount.add(chip, lid);
    const feels = viz.arrow('signal', { scale: 0.3, width: 0.012 }), spine = viz.line('signal', { width: 0.01, shadow: false }), plumb = viz.line('goal', { width: 0.008, shadow: false });
    const word = viz.label('', 'signal'), down = v(0, 0, 0), at = v(0, 0, 0), top = v(0, 0, 0), dir = v(0, 0, 0), turn = new Euler();
    const fault = { forward: BUILT, side: 0 }, slipsTo = { forward: BUILT, side: 0 }; // forward and to the left
    const turned = { forward: 0, side: 0 }; // forward and to the right: follows the sliders
    /** `wait` counts down to the next ball: while the robot stands well, after a miss, and when it lies on the mat. */
    let round = 0, state: 'fix' | 'wait' | 'fly' | 'down' = 'fix', wait = 0, share = 0, forward = 0, right = 0, most = 0, lost = 0;

    const chance = () => (rng.next() < 0.5 ? -1 : 1);
    const slipping = () => Math.abs(slipsTo.forward - fault.forward) + Math.abs(slipsTo.side - fault.side) > 0.01;
    /** The chip will feel this lean, forward and to the left. A direction that the player could not turn back is mirrored. */
    const twist = (ahead: number, left: number) => {
      const f = controls.forward.value, s = controls.side.value;
      slipsTo.forward = (Math.abs(f - ahead) > TURN - 1 ? -ahead : ahead) - f;
      slipsTo.side = (Math.abs(s + left) > TURN - 1 ? -left : left) + s;
    };
    const straight = () => {
      turned.forward = controls.forward.value;
      turned.side = controls.side.value;
      fault.forward = slipsTo.forward = -turned.forward;
      fault.side = slipsTo.side = turned.side;
    };
    const next = (seconds: number) => {
      state = 'wait';
      wait = seconds;
      upright(false);
      share = 0;
    };
    const lose = () => {
      const why = 'The chip sat too far off, and it tipped over. The body leans the other way than the chip.';
      if (round === 0) return fail(why);
      sfx('thud');
      tell(why);
      state = 'down';
      wait = 2.2;
      lost++;
    };
    const throwBall = () => {
      ball.place(post, still);
      state = 'fly';
      wait = 1.5;
      const time = BALL.far / BALL.speed, v0 = sim.model.jnt_dofadr[sim.model.body_jntadr[ball.id]], { qvel } = sim.data;
      qvel[v0] = (robot.com.x - post.x) / time;
      qvel[v0 + 1] = (robot.com.y - post.y) / time;
      qvel[v0 + 2] = (0.92 - post.z) / time + 4.905 * time;
    };

    return {
      robot,
      round: () => round,
      /** True while the chip sits crooked and the robot stands still with it. */
      crooked: () => state === 'fix' && !slipping() && robot.comVel.length() < 0.02,
      lean: () => dir.set(forward, right, 0),
      step(dt) {
        wait -= dt;
        if (state === 'down' && wait <= 0) {
          robot.reset();
          straight();
          round = Math.max(1, round - 2); // a fall costs two, or guessing the way would win
          next(1.2);
        }
        if (state === 'wait') ball.place(post, still);
        if ((state === 'wait' || state === 'fly') && round < ROUNDS && wait <= 0) throwBall();
        for (const way of WAYS) {
          fault[way] += clamp(slipsTo[way] - fault[way], SLIP * dt);
          turned[way] += clamp(controls[way].value - turned[way], SCREW * dt);
        }
        const { error } = robot.imu;
        error.forward = (fault.forward + turned.forward) * RAD;
        error.side = (fault.side - turned.side) * RAD;
        robot.command.forward = robot.command.side = robot.command.turn = 0;
        if (round === ROUNDS) cheer.step(dt);
        robot.step();
        // What the trunk really does, in its own directions.
        dir.set(0, 0, 1).applyQuaternion(robot.trunk.quat);
        const c = Math.cos(robot.yaw), s = Math.sin(robot.yaw);
        forward = Math.asin(clamp(dir.x * c + dir.y * s, 1)) / RAD;
        right = Math.asin(clamp(dir.x * s - dir.y * c, 1)) / RAD;
        plot.push(forward, right);
        if (round === ROUNDS || state === 'down') return;
        // A standing robot can hold a small lean. As soon as it needs a step, it is on its way down.
        if (robot.mode !== 'stand') return lose();
        if (state === 'fly' && sim.touching(ball, robot.trunk)) {
          state = 'fix';
          sfx('thud');
          tell('The hit has twisted the chip!');
          const { forward: ahead, side } = HITS[round - 1];
          twist(chance() * ahead, chance() * side);
        }
        if (state !== 'fix') return;
        most = Math.max(most, robot.tilt);
        const flat = Math.abs(error.forward) < FINE * RAD && Math.abs(error.side) < FINE * RAD;
        share = upright(!slipping() && flat && robot.tilt < 2 * RAD);
        if (share < 1) return;
        round++;
        sfx('ding');
        viz.pop('Upright', robot.head.pos, 'goal');
        if (round === 1) tell('Good. The lid goes on. Now let us see if the chip is screwed on well...');
        next(round === 1 ? 1.6 : 0.8);
      },
      progress: () => (round + (round < ROUNDS ? 0.95 * share : 0)) / ROUNDS,
      live(n) {
        const { error } = robot.imu;
        n.a = robot.tilt;
        n.h = robot.com.z;
        n.s = n.h * Math.sin(n.a);
        n.felt = Math.hypot(forward + error.forward / RAD, right - error.side / RAD);
        n.most = most;
        n.lost = lost;
      },
      frame() {
        const { error } = robot.imu, flat = Math.abs(error.forward) < FINE * RAD && Math.abs(error.side) < FINE * RAD;
        mount.position.copy(robot.head.pos).add(top.set(0.5, 0, 0.12));
        mount.quaternion.copy(robot.trunk.quat);
        chip.quaternion.setFromEuler(turn.set(-error.side, error.forward, 0));
        const open = round === 0;
        chip.visible = feels.visible = open;
        lid.visible = !open;
        frame.opacity = open && flat ? 0.9 : 0.5;
        if (open) feels.set(mount.position, down.set(0, 0, -1).applyQuaternion(chip.quaternion).applyQuaternion(mount.quaternion));
        word.text = !open ? 'IMU: "I am upright"' : flat ? 'Flat in its frame' : 'IMU: "this is down"';
        word.color = open && flat ? 'goal' : 'signal';
        word.at(mount.position, 0.24);
        at.copy(robot.trunk.pos);
        dir.set(0, 0, 0.85).applyQuaternion(robot.trunk.quat);
        spine.set(at, top.copy(at).add(dir));
        plumb.set(at, top.copy(at).setZ(at.z + 0.85));
        balance.update();
        face.update();
        if (round === ROUNDS) face.face.mood = 'happy';
      },
    };
  },
  *solution(s) {
    const { round, crooked, lean } = s.run, { forward, side } = s.controls;
    s.say('It leans back, but it feels upright: the chip sits tipped forward.');
    yield s.wait(1.5);
    yield s.set('forward', -BUILT, 1.5);
    s.say('Flat in its frame. Now the robot is upright too.');
    yield s.until(() => round() === 1);
    for (let hit = 1; hit < ROUNDS; hit++) {
      yield s.until(crooked);
      yield s.wait(0.8);
      const { x: ahead, y: right } = lean();
      s.say(hit === 1 ? 'The lid is shut, but the body tells: the chip sits tipped the other way.' : 'So turn the chip the same way as the body leans.');
      const half = (degrees: number) => Math.round(2 * degrees) / 2;
      yield s.all(s.set('forward', half(forward.value + ahead), 0.8), s.set('side', half(side.value + right), 0.8));
      yield s.until(() => round() > hit);
    }
    yield s.wait(1);
  },
});
