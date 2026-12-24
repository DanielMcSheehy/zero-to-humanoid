import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { RobotFace, humanoid } from '../../kits/legged/index.ts';
import { BodyRobot, Cheer } from './l9-body-robot.ts';

const X = -0.5, PIN = 0.45, SPREAD = 0.09, BALL = 0.075; // metres: the robot, the pins, each foot from its middle, the ball's radius
/** Two pins for each ball, side by side. */
const PINS = [-0.042, 0.042] as const;
const BAG = 12, BAG_AT = { x: 0, y: -0.25, z: 0.1 }; // kg, on the trunk's right side
/** A ball in front of each foot. */
const LANES = [{ foot: 'right', y: -SPREAD }, { foot: 'left', y: SPREAD }] as const;
/** The lane of each kick. Behind the first one, the bag hangs on the right and helps the left foot only. For the last one it hangs on the left. */
const KICKS = [0, 1, 0, 1] as const;
const FREE = 60; // N: a foot with less on it can lift without a fall
/** The big copies of the soles on the mat: middle, and half size of one of the four cells. */
const PAD = { x: { left: -0.45, right: 0.45 }, y: -0.42, cell: { x: 0.12, y: 0.065 } };

const MODEL = humanoid({ x: X }).replace('<site name="imu"', `
  <body name="bag" pos="${BAG_AT.x} ${BAG_AT.y} ${BAG_AT.z}"><inertial pos="0 0 0" mass=".01" diaginertia=".0001 .0001 .0001"/></body>
  <site name="imu"`);

export default defineChallenge({
  hook: 'Lift a foot that still carries weight, and down you go.',
  goal: 'Empty a foot, then kick its ball into the pins. Four kicks, three with a bag.',
  why: 'Force sensors in the soles tell a humanoid which foot is free to lift, and how close it is to tipping over an edge.',
  hints: [
    'The pads show what each sole feels. Lift only a foot that feels almost nothing.',
    'Put the weight in the middle of the other foot, not on its outer edge.',
    'First 9 cm to the left. With the bag: 3 cm to the right, 16 to the left, 16 to the right.',
  ],
  simplified: 'The robot knows its own state exactly, but not the pull of the bag. The kick is a fixed movement.',
  camera: { from: [0, -2.75, 1.55], look: [0, -0.1, 0.42] },
  mat: { size: [1.9, 1.5], grid: 0.25 },
  controls: {
    shift: { type: 'slider', label: 'Weight: right / left', min: -20, max: 20, value: 0, step: 0.5, unit: 'cm', keys: ['ArrowDown', 'ArrowUp'] },
    kick: { type: 'tap', label: 'Kick', key: 'Space' },
  },
  mjcf: bench(`${MODEL}<worldbody>${LANES.map(({ y }, i) => `
    <body name="ball${i}" pos="${X + 0.27} ${y} ${BALL}"><freejoint/><geom name="ball${i}" type="sphere" size="${BALL}" mass=".45" contype="1" condim="6" friction=".8 .01 .002" material="${i ? 'sky' : 'rose'}"/></body>
    ${PINS.map((dy, k) => `<body name="pin${i}${k}" pos="${PIN} ${y * 1.15 + dy} .11"><freejoint/><geom type="cylinder" size=".026 .11" mass=".05" contype="1" material="wood"/><geom type="sphere" size=".036" pos="0 0 .12" mass=".07" contype="1" material="${i ? 'sky' : 'rose'}"/></body>`).join('')}`).join('')}
  </worldbody>`),
  start({ sim, controls, viz, hud, fail, tell, sfx, hold }) {
    const robot = new BodyRobot(sim), cheer = new Cheer(robot), face = new RobotFace(viz, robot);
    robot.canStep = false; // this lesson is about standing: no step saves it
    const lanes = LANES.map(({ foot, y }, i) => ({ foot: robot.foot(foot), ball: sim.body(`ball${i}`), at: v(X + 0.27, y, BALL), pins: PINS.map((dy, k) => ({ body: sim.body(`pin${i}${k}`), at: v(PIN, y * 1.15 + dy, 0.11) })) }));
    const bag = sim.body('bag'), half = v(0.07, 0.05, 0.1), still = lanes[0].ball.quat.clone();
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
    let round = 0, t = -1, over = false, lean = 0, loadAtKick = 0, sinceKick = 9, rest = 0, missed = 0, again = 0, bagY: number = BAG_AT.y;
    let ignored: number | undefined; // behind a fall it stands straight until the player moves the slider
    let parked = 0; // the slider where it stood when the bag changed sides: it takes hold again from the middle on, or on its way out

    const ease = (u: number) => u * u * (3 - 2 * u);
    const kicks = KICKS.map(() => ({ load: 0, lean: 0 })); // what the foot felt and how far the robot leaned, for the lesson
    const now = () => lanes[KICKS[Math.min(round, KICKS.length - 1)]];
    const setUp = () => {
      // Both lanes: a ball that still rolls would knock over the next pins.
      for (const { ball, at, pins } of lanes) {
        ball.place(at, still);
        for (const pin of pins) pin.body.place(pin.at, still);
      }
    };
    /** Hangs the bag at `y` on the trunk. The robot does not know its pull. */
    const hang = (y: number) => {
      bagY = y;
      sim.model.body_pos[3 * bag.id + 1] = y;
      robot.unknown.y = (BAG * y) / robot.carried;
    };
    /** The first kick starts over. Later a fall costs one kick. */
    const lose = (why: string) => {
      over = true;
      if (round === 0) return fail(why);
      sfx('thud');
      tell(why);
      again = 2.5;
    };
    return {
      robot,
      round: () => round,
      ready: () => t < 0 && rest <= 0 && !over,
      load: (name: string) => robot.foot(name).load,
      step(dt) {
        if (again > 0 && (again -= dt) <= 0) {
          robot.reset();
          robot.lifted = undefined;
          round = Math.max(1, round - 1);
          hang(BAG_AT.y);
          setUp();
          over = false;
          lean = 0;
          t = -1;
          ignored = controls.shift.value;
          parked = 0;
          tell(`Again with the ${now().foot.name} foot. Move the weight anew.`);
        }
        const { foot, ball, at, pins } = now(), playing = round < KICKS.length && !over;
        if (controls.shift.value !== ignored) ignored = undefined;
        if (controls.shift.value <= 0 || controls.shift.value > parked) parked = 0;
        const wanted = ignored === undefined && parked === 0 ? controls.shift.value / 100 : 0;
        lean += Math.max(-0.12 * dt, Math.min(0.12 * dt, wanted - lean));
        robot.lean.side = lean;
        rest -= dt;
        if (round >= 3 && !over && bagY < -BAG_AT.y) hang(Math.min(-BAG_AT.y, bagY + 0.3 * dt));
        sinceKick += dt;
        controls.kick.enabled = t < 0 && playing;
        if (controls.kick.value && t < 0 && playing && rest <= 0) {
          t = sinceKick = 0;
          loadAtKick = foot.load;
          kicks[round].load = loadAtKick;
          kicks[round].lean = Math.abs(lean);
          from.copy(foot.pos);
          robot.lifted = foot;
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
        if (round === KICKS.length) cheer.step(dt);
        robot.step();
        plot.push(robot.foot('left').load, robot.foot('right').load);
        for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) smooth[i][k] += (robot.feet[i].cells[k] - smooth[i][k]) * Math.min(1, 12 * dt);
        if (!playing) return;
        if (robot.fallen) {
          lose(loadAtKick > FREE && sinceKick < 4 ? `The ${foot.name} foot still carried ${loadAtKick.toFixed(0)} N when it left the floor.` : 'Too far: it tipped over the outer edge of its foot.');
          return;
        }
        const down = pins[0].body.pos.z < 0.08 || pins[1].body.pos.z < 0.08;
        if (settled(down && t < 0 && robot.mode === 'stand') === 1) {
          round++;
          rest = 0.5;
          settled(false);
          if (round < KICKS.length) setUp();
          sfx('ding');
          viz.pop('Hit!', pins[0].body.pos, 'goal');
          if (round === 1) {
            tell('Now the left foot. But a bag pulls it to the right.');
            sack.visible = true;
            robot.setMass(bag, BAG, half);
            hang(BAG_AT.y);
          } else if (round === 2) {
            tell('And the right foot again. The bag stays where it is.');
          } else if (round === 3) {
            tell('The bag changes sides! Left foot. Move the weight anew.');
            parked = controls.shift.value; // it stands up straight, or the bag would pull it over
          }
          return;
        }
        // A ball that rolled past comes back.
        missed = t < 0 && !down && ball.pos.distanceTo(at) > 0.05 ? missed + dt : 0;
        if (missed > 1.5) { missed = 0; ball.place(at, still); tell('Missed. Here is the ball again.'); }
      },
      progress: () => round / KICKS.length,
      live(n) {
        const force = now().foot.load, weight = robot.feet[0].load + robot.feet[1].load;
        n.turn = Math.min(round, KICKS.length - 1);
        n.a = SPREAD;
        n.first = kicks[0].load;
        [n.lean, n.less, n.more] = kicks.map((kick) => kick.lean);
        if (weight > 50) {
          n.F = force;
          n.W = weight;
          n.s = SPREAD * (1 - (2 * force) / weight);
        } else if (n.W === undefined) return { unknown: ['F', 'W', 's'] };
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
        if (round === KICKS.length) face.face.mood = 'happy';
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
    yield s.set('shift', -3, 1.5);
    yield s.until(() => ready() && load('left') < FREE && robot.comVel.length() < 0.02);
    yield s.wait(0.5);
    yield s.tap('kick');
    yield s.until(() => round() === 2);
    s.say('Now the bag is in the way. This foot needs more lean than without it.');
    yield s.set('shift', 16, 1.5);
    yield s.until(() => ready() && load('right') < FREE && robot.comVel.length() < 0.02);
    yield s.wait(0.5);
    yield s.tap('kick');
    yield s.until(() => round() === 3);
    s.say('The bag hangs on the other side. Now the left foot needs the long lean.');
    yield s.wait(1.5);
    yield s.set('shift', -16, 1.5);
    yield s.until(() => ready() && load('left') < FREE && robot.comVel.length() < 0.02);
    yield s.wait(0.5);
    yield s.tap('kick');
    yield s.until(() => round() === 4);
    yield s.wait(1);
  },
});
