import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { RobotFace, humanoid } from '../../kits/legged/index.ts';
import { BodyRobot, Cheer } from './l9-body-robot.ts';

const X = -0.5, PIN = 0.45, SPREAD = 0.09, BALL = 0.075; // metres: the robot, the pins, each foot from its middle, the ball's radius
/** Two pins for each ball, side by side. */
const PINS = [-0.042, 0.042] as const;
const BAG = 9, BAG_AT = { x: 0, y: -0.25, z: 0.1 }; // kg, on the trunk's right side
/** Round one kicks with the right foot, round two with the left. */
const ROUNDS = [{ foot: 'right', other: 'left', y: -SPREAD }, { foot: 'left', other: 'right', y: SPREAD }] as const;
const FREE = 60; // N: a foot with less on it can lift without a fall
/** The big copies of the soles on the mat: middle, and half size of one of the four cells. */
const PAD = { x: { left: -0.45, right: 0.45 }, y: -0.42, cell: { x: 0.12, y: 0.065 } };

const MODEL = humanoid({ x: X }).replace('<site name="imu"', `
  <body name="bag" pos="${BAG_AT.x} ${BAG_AT.y} ${BAG_AT.z}"><inertial pos="0 0 0" mass=".01" diaginertia=".0001 .0001 .0001"/></body>
  <site name="imu"`);

export default defineChallenge({
  hook: 'Lift a foot that still carries weight, and down you go.',
  goal: 'Empty one foot, then kick the ball into the pins. Then use the other foot.',
  why: 'Force sensors in the soles tell a humanoid which foot is free to lift, and how close it is to tipping over an edge.',
  hints: [
    'The pads show what each sole feels. Lift only a foot that feels almost nothing.',
    'Put the weight in the middle of the other foot, not on its outer edge.',
    'Round one: about 9 cm to the left. With the bag: only about 4 cm to the right.',
  ],
  simplified: 'The robot knows its own state exactly, but not the pull of the bag. The kick is a fixed movement.',
  camera: { from: [0, -2.75, 1.55], look: [0, -0.1, 0.42] },
  mat: { size: [1.9, 1.5], grid: 0.25 },
  controls: {
    shift: { type: 'slider', label: 'Weight: right / left', min: -14, max: 14, value: 0, step: 0.5, unit: 'cm', keys: ['ArrowDown', 'ArrowUp'] },
    kick: { type: 'tap', label: 'Kick', key: 'Space' },
  },
  mjcf: bench(`${MODEL}<worldbody>${ROUNDS.map(({ y }, i) => `
    <body name="ball${i}" pos="${X + 0.27} ${y} ${BALL}"><freejoint/><geom name="ball${i}" type="sphere" size="${BALL}" mass=".45" contype="1" condim="6" friction=".8 .01 .002" material="${i ? 'sky' : 'rose'}"/></body>
    ${PINS.map((dy, k) => `<body name="pin${i}${k}" pos="${PIN} ${y * 1.15 + dy} .11"><freejoint/><geom type="cylinder" size=".026 .11" mass=".05" contype="1" material="wood"/><geom type="sphere" size=".036" pos="0 0 .12" mass=".07" contype="1" material="${i ? 'sky' : 'rose'}"/></body>`).join('')}`).join('')}
  </worldbody>`),
  start({ sim, controls, viz, hud, fail, tell, sfx, hold }) {
    const robot = new BodyRobot(sim), cheer = new Cheer(robot), face = new RobotFace(viz, robot);
    robot.canStep = false; // this lesson is about standing: no step saves it
    const rounds = ROUNDS.map(({ foot, other, y }, i) => ({ foot: robot.foot(foot), other: robot.foot(other), ball: sim.body(`ball${i}`), pins: PINS.map((_, k) => sim.body(`pin${i}${k}`)), at: v(X + 0.27, y, BALL) }));
    const bag = sim.body('bag'), half = v(0.07, 0.05, 0.1), still = rounds[0].ball.quat.clone();
    const sack = viz.add(new Mesh(new BoxGeometry(2 * half.x, 2 * half.y, 2 * half.z), new MeshStandardMaterial({ color: 0xc99a5e, roughness: 0.7 })));
    const strap = viz.line('force', { width: 0.012, shadow: false }), bagLabel = viz.label(`${BAG} kg`, 'force');
    sack.visible = false;
    // The four cells of each sole, drawn large on the mat.
    const cells = robot.feet.map((foot) => [0, 1, 2, 3].map((k) => {
      const material = new MeshStandardMaterial({ roughness: 0.6 }), mesh = viz.add(new Mesh(new BoxGeometry(1.9 * PAD.cell.x, 1.9 * PAD.cell.y, 0.012), material));
      mesh.position.set(PAD.x[foot.name as 'left' | 'right'] + (k < 2 ? 1 : -1) * PAD.cell.x, PAD.y + (k % 2 ? -1 : 1) * PAD.cell.y, 0.008);
      return material;
    }));
    const smooth = robot.feet.map(() => new Float64Array(4));
    const labels = robot.feet.map((foot) => ({ label: viz.label('', 'force'), at: v(PAD.x[foot.name as 'left' | 'right'], PAD.y - 0.36, 0.02) }));
    const press = viz.arrow('force', { scale: 0.0008, width: 0.01 }), up = v(0, 0, 0), knot = v(0, 0, 0);
    const plot = hud.plot({ label: 'Force on each foot', unit: 'N', min: 0, max: 450, seconds: 6, lines: [{ label: 'left', color: 'signal' }, { label: 'right', color: 'force' }], goal: [0, FREE] });
    const settled = hold(0.6), from = v(0, 0, 0);
    let round = 0, t = -1, over = false, lean = 0, loadAtKick = 0, rest = 0, missed = 0;

    const ease = (u: number) => u * u * (3 - 2 * u);
    const kicks = [{ load: 0, lean: 0 }, { load: 0, lean: 0 }]; // what the foot felt and how far the robot leaned, for the lesson
    return {
      robot,
      round: () => round,
      ready: () => t < 0 && rest <= 0,
      load: (name: string) => robot.foot(name).load,
      step(dt) {
        const now = rounds[Math.min(round, 1)];
        lean += Math.max(-0.12 * dt, Math.min(0.12 * dt, controls.shift.value / 100 - lean));
        robot.lean.side = lean;
        rest -= dt;
        controls.kick.enabled = t < 0 && round < 2 && !over;
        if (controls.kick.value && t < 0 && round < 2 && !over && rest <= 0) {
          t = 0;
          loadAtKick = now.foot.load;
          kicks[round].load = loadAtKick;
          kicks[round].lean = Math.abs(lean);
          from.copy(now.foot.pos);
          robot.lifted = now.foot;
          sfx('whoosh');
        }
        if (t >= 0) {
          t += dt;
          // Back, forward through the ball, home, down.
          let x = 0, z = 0.05;
          if (t < 0.5) { x = -0.13 * (t / 0.5); z = 0.1 * t; }
          else if (t < 0.8) x = -0.13 + 0.36 * ease((t - 0.5) / 0.3);
          else if (t < 1.4) x = 0.23 * (1 - ease((t - 0.8) / 0.6));
          else z = Math.max(-0.003, 0.05 * (1 - (t - 1.4) / 0.6) - 0.003);
          robot.liftTo.set(from.x + x, from.y, from.z + z);
          if (t > 2.2) { t = -1; robot.lifted = undefined; }
        }
        if (round === 2) cheer.step(dt);
        robot.step();
        plot.push(robot.foot('left').load, robot.foot('right').load);
        for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) smooth[i][k] += (robot.feet[i].cells[k] - smooth[i][k]) * Math.min(1, 12 * dt);
        if (over || round === 2) return;
        if (robot.fallen) {
          over = true;
          fail(loadAtKick > FREE && t >= 0 ? `The ${now.foot.name} foot still carried ${loadAtKick.toFixed(0)} N when it left the floor.` : 'Too far: it tipped over the outer edge of its foot.');
          return;
        }
        const down = now.pins[0].pos.z < 0.08 || now.pins[1].pos.z < 0.08;
        if (settled(down && t < 0 && robot.mode === 'stand') === 1) {
          round++;
          rest = 0.5;
          settled(false);
          sfx('ding');
          viz.pop('Hit!', now.pins[0].pos, 'goal');
          if (round === 1) {
            tell('Now the left foot. But a bag pulls it to the right.');
            sack.visible = true;
            robot.setMass(bag, BAG, half);
            robot.unknown.y = (BAG * BAG_AT.y) / robot.carried;
          }
        }
        // A ball that rolled past comes back.
        missed = t < 0 && !down && now.ball.pos.distanceTo(now.at) > 0.05 ? missed + dt : 0;
        if (missed > 1.5) { missed = 0; now.ball.place(now.at, still); tell('Missed. Here is the ball again.'); }
      },
      progress: () => round / 2,
      live(n) {
        const turn = Math.min(round, 1), force = rounds[turn].foot.load, weight = robot.feet[0].load + robot.feet[1].load;
        n.turn = turn;
        n.a = SPREAD;
        if (weight > 50) {
          n.F = force;
          n.W = weight;
          n.s = SPREAD * (1 - (2 * force) / weight);
        } else if (n.W === undefined) return { unknown: ['F', 'W', 's'] };
        [{ load: n.first, lean: n.lean }, { load: n.second, lean: n.less }] = kicks;
        return undefined;
      },
      frame() {
        for (let i = 0; i < 2; i++) {
          let sum = 0;
          for (let k = 0; k < 4; k++) {
            sum += smooth[i][k];
            cells[i][k].color.setHex(smooth[i][k] < 3 ? 0xdfe3e8 : heat(Math.min(1, smooth[i][k] / 170)));
          }
          const { label, at } = labels[i];
          label.text = `${robot.feet[i].name} ${sum.toFixed(0)} N`;
          label.color = sum < FREE ? 'goal' : 'force';
          label.at(at);
        }
        press.set(robot.cop, up.set(0, 0, robot.feet[0].load + robot.feet[1].load));
        sack.position.copy(bag.pos);
        sack.quaternion.copy(bag.quat);
        strap.visible = bagLabel.visible = sack.visible;
        if (sack.visible) {
          strap.set(bag.pos, knot.set(0, 0.1, 0.32).applyQuaternion(robot.trunk.quat).add(robot.trunk.pos));
          bagLabel.at(bag.pos, -0.17);
        }
        face.update();
        if (round === 2) face.face.mood = 'happy';
      },
    };
  },
  *solution(s) {
    const { load, round, ready, robot } = s.run;
    s.say('Both feet carry the same. Move the weight over the left foot.');
    yield s.set('shift', 9, 1);
    yield s.until(() => load('right') < 30);
    yield s.wait(0.6);
    s.say('The right foot feels almost nothing. Now it may leave the floor.');
    yield s.tap('kick');
    yield s.until(() => round() === 1);
    s.say('The bag pulls to the right already. Shift less, and watch the pads.');
    yield s.set('shift', -4, 1.5);
    yield s.until(() => ready() && load('left') < FREE && robot.comVel.length() < 0.02);
    yield s.wait(0.5);
    yield s.tap('kick');
    yield s.until(() => round() === 2);
    yield s.wait(1);
  },
});
