import { bench, defineChallenge, v } from '@kit';
import { BalanceView, FootForces, Humanoid, MotorHeat, PlanarBiped, Quadruped, RobotFace, humanoid, planarBiped, quadruped } from '../../kits/legged/index.ts';

const DISCS = [{ x: 0.75, y: -0.35 }, { x: -0.75, y: 0.35 }] as const;
const HARD = 80; // N: a softer shove does not count
const SHOVE = 0.1; // seconds

/** Everything the legged kit can do. Copy from here; a real challenge needs far less. */
export default defineChallenge({
  hook: 'Two legs, four legs, and somebody who shoves them.',
  goal: 'Take a hard shove on both green discs without falling.',
  why: 'A walking robot is always falling and always putting a foot where it is needed.',
  hints: ['Let go of the stick to stop on a disc.', 'Only a shove of 80 N or more counts.', 'The dark ring is where a foot must land to stop the fall.'],
  simplified: 'The robot knows its own position and speed exactly. Rails keep the flat walker from falling sideways.',
  camera: { from: [0.5, -3.7, 1.6], look: [0, 0, 0.5], follow: 'torso' },
  mat: { size: [3, 2], grid: 0.25 },

  controls: {
    drive: { type: 'pad', label: 'Walk and turn', keys: 'wasd' },
    sidestep: { type: 'hold', label: 'Sidestep', key: 'KeyF' },
    shove: { type: 'tap', label: 'Shove', key: 'Space' },
    strength: { type: 'slider', label: 'Shove', min: 20, max: 600, value: 120, step: 10, unit: 'N', keys: ['KeyQ', 'KeyE'] },
    knee: { type: 'toggle', label: 'Dead motor', key: 'KeyK' },
    show: { type: 'choice', label: 'Show', options: { balance: 'Balance', feet: 'Feet', motors: 'Motors' }, value: 'balance' },
    machine: { type: 'choice', label: 'Robot', options: { humanoid: 'Humanoid', quadruped: 'Four legs', planar: 'Flat' }, value: 'humanoid', rebuild: true },
  },

  mjcf: ({ machine }) => bench({ humanoid, quadruped, planar: planarBiped }[machine.value]({ x: -0.75, y: -0.35 })),

  start({ sim, controls, viz, hud, fail, sfx, tell }) {
    const { drive, sidestep, shove, strength, knee, show, machine } = controls;
    // 1. The robot. It reads the compiled model, bends its knees and stands.
    const robot = machine.value === 'humanoid' ? new Humanoid(sim) : machine.value === 'planar' ? new PlanarBiped(sim) : new Quadruped(sim);
    const lame = robot.motor(machine.value === 'quadruped' ? 'front_left_knee' : 'left_knee');
    const fastest = machine.value === 'quadruped' ? 1 : 0.6;

    // 2. Views. Each one is a line here and a line in `frame`.
    const balance = new BalanceView(viz, robot), forces = new FootForces(viz, robot, { unit: 'N' }), motors = new MotorHeat(viz, robot);
    const face = new RobotFace(viz, robot);
    const discs = DISCS.map((d) => viz.zone('disc', v(0.32, 0, 0.02), v(d.x, d.y, 0.02)));
    const plot = hud.plot({ label: 'Load on the feet', unit: 'N', min: 0, max: Math.ceil(robot.mass / 5) * 100, lines: [{ label: 'Left', color: 'force' }, { label: 'Right', color: 'signal' }] });
    const speed = viz.arrow('velocity', { scale: 0.4, unit: 'm/s', digits: 1 }), spin = viz.twist('velocity', { full: 3, radius: 0.16 });

    const force = v(0, 0, 0), above = v(0, 0, 0), flat = v(0, 0, 0);
    let turn = 0, since = -1, shown = '';
    return {
      robot,
      step(dt) {
        const { x, y } = drive.value, side = sidestep.value;
        robot.command.forward = y * fastest;
        robot.command.side = side ? -x * 0.25 : 0;
        robot.command.turn = side ? 0 : -x * 0.8;
        lame.enabled = !knee.value;
        if (shove.value) {
          // From behind, in the direction the robot looks.
          robot.push(force.set(Math.cos(robot.yaw), Math.sin(robot.yaw), 0).multiplyScalar(strength.value), SHOVE);
          sfx('thud');
          if (turn < discs.length && discs[turn].contains(force.copy(robot.com).setZ(0.02))) {
            if (strength.value >= HARD) since = 0;
            else tell('That was only a pat. Shove harder.');
          }
        }
        robot.step(); // after the commands, once per physics step
        if (robot.fallen) fail(lame.enabled ? 'It could not put a foot down in time.' : 'One dead motor, and the leg folds.');
        else if (Math.abs(robot.com.x) > 1.6 || Math.abs(robot.com.y) > 1.1) fail('It walked off the mat.');
        else if (since >= 0 && (since += dt) > 2 && robot.mode === 'stand') {
          since = -1;
          discs[turn++].fill = 1;
          sfx('ding');
        }
        plot.push(robot.feet[0].load, robot.feet[1].load);
      },
      progress: () => turn / discs.length,
      frame() {
        if (show.value !== shown) {
          shown = show.value;
          balance.visible = shown === 'balance';
          forces.visible = shown === 'feet';
          motors.visible = shown === 'motors';
        }
        balance.update();
        if (shown === 'feet') forces.update();
        motors.update();
        face.update();
        if (turn === discs.length) face.face.mood = 'happy';
        const { imu, comVel, head } = robot;
        speed.set(above.copy(head.pos).setZ(head.pos.z + 0.3), flat.copy(comVel).setZ(0));
        spin.set(robot.trunk.com, flat.copy(imu.gyro).applyQuaternion(imu.quat)); // the IMU turns with the trunk
      },
    };
  },

  *solution(s) {
    const { robot } = s.run;
    const near = (i: number, r: number) => () => Math.hypot(robot.com.x - DISCS[i].x, robot.com.y - DISCS[i].y) < r;
    const facing = (i: number, off = 0) => () => {
      const want = Math.atan2(DISCS[i].y - robot.com.y, DISCS[i].x - robot.com.x) - robot.yaw + off;
      return Math.abs(Math.atan2(Math.sin(want), Math.cos(want))) < 0.12;
    };
    s.say('Each step catches the fall that the last one began.');
    yield s.set('drive', { x: 0, y: 1 }, 0.5);
    yield s.until(near(0, 0.35));
    yield s.set('drive', { x: 0, y: 0 }, 0.2);
    yield s.until(() => robot.mode === 'stand');
    yield s.wait(0.5);
    s.say('A shove: the ring runs out of the green patch, so a foot goes after it.');
    yield s.tap('shove');
    yield s.wait(2.5);
    s.say('Turn on the spot, then walk back.');
    yield s.set('drive', { x: -1, y: 0 }, 0.3);
    yield s.until(facing(1, -0.15));
    yield s.set('drive', { x: 0, y: 1 }, 0.5);
    yield s.until(near(1, 0.35));
    yield s.set('drive', { x: 0, y: 0 }, 0.2);
    yield s.set('show', 'feet');
    yield s.until(() => robot.mode === 'stand');
    yield s.wait(0.5);
    s.say('Again. Watch the load jump from foot to foot.');
    yield s.tap('shove');
    yield s.wait(3);
  },
});
