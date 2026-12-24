import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { MotorHeat, RobotFace, humanoid } from '../../kits/legged/index.ts';
import { clamp } from '../../kits/legged/robot.ts';
import { BodyRobot, Cheer } from './l9-body-robot.ts';

const RING = 0.7, SPEED = 0.5; // metres, m/s
const FULL = 2 * Math.PI;
/** Two jobs: a heavy crate once round, and a small one twice round. */
const JOBS = [{ crate: 17, laps: 1 }, { crate: 2, laps: 2 }] as const;
const MOST = 24; // kg of battery
const JOULES = 370; // that one kilogram of battery holds
const COMPUTER = 60; // W, also while the robot stands
/** N·m on average that a knee driver stands before it switches off, and how fast that average follows, seconds. */
const KNEE = 70, SLOW = 1;
/** Half sizes of 1 kg: the battery grows upwards on the back, the crate on the belly. */
const CELL = { x: 0.045, y: 0.11, z: 0.008 }, CRATE = { x: 0.05, y: 0.1, z: 0.0095 };

/** The kit's humanoid with an empty battery holder and an empty crate holder on its trunk. */
const MODEL = humanoid({ x: 0, y: -RING }).replace('<site name="imu"', `
  <body name="pack" pos="-.185 0 .2"><inertial pos="0 0 0" mass="1" diaginertia=".01 .01 .01"/></body>
  <body name="crate" pos=".14 0 .13"><inertial pos="0 0 0" mass="1" diaginertia=".01 .01 .01"/></body>
  <site name="imu"`);

export default defineChallenge({
  hook: 'Every kilogram of battery has to be carried too.',
  goal: 'Carry the crate home: once round the ring, then twice, on one battery.',
  why: 'The battery is the heaviest single part of a humanoid. It must last some hours, and the legs must still carry it.',
  hints: [
    'Too small, and it runs empty on the way. Too big, and the knees give in.',
    'The heavy crate leaves little room: a small battery, just enough for one round.',
    'First about 7 kg with the heavy crate. Then about 12 kg for the two rounds.',
  ],
  simplified: 'The battery holds over a thousand times less than a real one, to empty in seconds. The robot knows its own state exactly.',
  camera: { from: [0, -3.3, 1.7], look: [0, 0, 0.54] },
  mat: { size: [2.1, 1.9], grid: 0.25 },
  controls: {
    battery: { type: 'slider', label: 'Battery', min: 1, max: MOST, value: 1, step: 0.5, unit: 'kg', keys: ['ArrowDown', 'ArrowUp'] },
    walk: { type: 'hold', label: 'Walk', key: 'Space' },
  },
  mjcf: bench(MODEL),
  start({ sim, controls, viz, hud, fail, tell, sfx }) {
    const robot = new BodyRobot(sim), cheer = new Cheer(robot), face = new RobotFace(viz, robot), motors = new MotorHeat(viz, robot);
    const knees = [robot.motor('left_knee'), robot.motor('right_knee')], squares = [0, 0];
    const pack = sim.body('pack'), crate = sim.body('crate'), half = v(0, 0, 0);
    const box = (color: number, opacity = 1) => viz.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color, roughness: 0.6, transparent: opacity < 1, opacity })));
    const holder = box(0xdfe7ee, 0.45), charge = box(QUANTITY.electric), load = box(0xc99a5e);
    const packLabel = viz.label('', 'electric');
    const home = viz.zone('disc', v(0.24, 0, 0.01), v(0, -RING, 0.01)), trail = viz.trail('velocity', { every: 0.12, beads: 70 });
    const gauge = hud.gauge({ label: 'Charge left', unit: '%', min: 0, max: 100, digits: 0, color: 'electric' });
    const plot = hud.plot({ label: 'Knee load', unit: 'N m', min: 0, max: 100, seconds: 5, lines: [{ label: 'left', color: 'torque' }, { label: 'right', color: 'signal' }], goal: [0, KNEE] });
    const spot = v(0, 0, 0), up = v(0, 0, 0);
    const took = [0, 0]; // kg of battery that brought each crate home
    let job = 0, kg = 1, crateKg: number = JOBS[0].crate, joules = kg * JOULES, walked = 0, last = -Math.PI / 2, over = false, rest = 0, again = 0, misses = 0;

    const weigh = () => {
      half.set(CELL.x, CELL.y, CELL.z * kg);
      robot.setMass(pack, kg, half);
      half.set(CRATE.x, CRATE.y, CRATE.z * crateKg);
      robot.setMass(crate, crateKg, half);
    };
    weigh();
    sim.forward();
    /** The first job starts over. The second one may be missed once, or trying any weight would do. */
    const lose = (why: string) => {
      over = true;
      if (job === 0) return fail(why);
      sfx('thud');
      tell(++misses === 2 ? `${why} Second miss: back to the heavy crate.` : why);
      again = 3;
    };

    return {
      robot,
      job: () => job,
      load: () => squares,
      step(dt) {
        const { command, com } = robot;
        if (again > 0 && (again -= dt) <= 0) {
          robot.reset();
          if (misses === 2) job = misses = 0;
          over = false;
          walked = 0;
          last = -Math.PI / 2;
          rest = 0.5;
          joules = kg * JOULES;
          trail.clear();
        }
        const loading = walked < 0.05 && robot.mode === 'stand' && !over && job < JOBS.length;
        controls.battery.enabled = loading;
        if (loading) {
          const most = 12 * dt, now = kg + clamp(controls.battery.value - kg, most), crateNow = crateKg + clamp(JOBS[job].crate - crateKg, most);
          if (now !== kg || crateNow !== crateKg) { kg = now; crateKg = crateNow; weigh(); joules = kg * JOULES; }
        }
        const goal = job < JOBS.length ? JOBS[job].laps * FULL : 0, ready = Math.abs(controls.battery.value - kg) < 0.01 && rest <= 0;
        rest -= dt;
        const go = controls.walk.value && !over && job < JOBS.length && walked < goal - 0.1 && (ready || walked > 0.05);
        // The robot follows the ring by itself.
        const angle = Math.atan2(com.y, com.x), turned = angle - last, along = angle + Math.PI / 2 - robot.yaw;
        if (loading && !go) walked = 0; // a crate or a battery that is put on moves the weight, but not the robot
        else if (!over) walked += Math.atan2(Math.sin(turned), Math.cos(turned));
        last = angle;
        command.forward = go ? SPEED : 0;
        command.turn = go ? SPEED / RING + 0.8 * Math.atan2(Math.sin(along), Math.cos(along)) : 0;
        command.side = go ? clamp(Math.hypot(com.x, com.y) - RING, 0.15) : 0;
        if (job === JOBS.length) cheer.step(dt);
        robot.step();
        for (let i = 0; i < 2; i++) squares[i] += (knees[i].torque ** 2 - squares[i]) * (dt / SLOW);
        plot.push(Math.sqrt(squares[0]), Math.sqrt(squares[1]));
        if (over || job === JOBS.length) return;
        if (walked > 0.05) {
          joules -= (robot.watts + COMPUTER) * dt;
          trail.add(spot.copy(com).setZ(0.01), dt);
        }
        if (joules <= 0) {
          robot.powered = false;
          sfx('whoosh');
          lose(walked > goal - 0.05 * FULL ? 'Empty on the very last steps. A little more battery.' : `Empty after ${(walked / FULL).toFixed(1)} rounds. It needs more battery.`);
        } else if (robot.fallen || Math.max(squares[0], squares[1]) > KNEE ** 2) {
          // The drivers of the knees switch off before the motors burn. Without them it sinks down.
          for (const knee of knees) knee.enabled = false;
          lose(`${(kg + crateKg).toFixed(0)} kg on its back and belly: too much for the knees.`);
        } else if (walked >= goal - 0.15 && robot.mode === 'stand') {
          took[job++] = kg;
          sfx('ding');
          viz.pop('Delivered', robot.head.pos, 'goal');
          walked = 0;
          rest = 1;
          joules = kg * JOULES;
          trail.clear();
          if (job < JOBS.length) tell('Now a small crate, but two rounds on one battery.');
        }
      },
      progress: () => (job + (job < JOBS.length ? Math.max(0, Math.min(0.99, walked / (JOBS[job].laps * FULL))) : 0)) / JOBS.length,
      live(n) {
        const rounds = walked / FULL;
        n.m = kg;
        n.R = robot.carried - kg;
        n.laps = JOBS[Math.min(job, 1)].laps;
        [n.one, n.two] = took;
        if (rounds < 0.12) return { unknown: ['N_max', 'N'] };
        const cost = (kg * JOULES - joules) / (rounds * robot.carried); // of one kilogram on one round, as this walk goes
        n.N_max = JOULES / cost;
        n.N = (n.N_max * kg) / robot.carried;
      },
      frame() {
        const tall = 2 * CELL.z * kg, share = Math.max(0.001, joules / (kg * JOULES));
        holder.position.copy(pack.pos);
        holder.quaternion.copy(pack.quat);
        holder.scale.set(2 * CELL.x, 2 * CELL.y, tall);
        charge.quaternion.copy(pack.quat);
        charge.scale.set(1.8 * CELL.x, 1.9 * CELL.y, 0.97 * tall * share);
        charge.position.copy(pack.pos).addScaledVector(up.set(0, 0, 1).applyQuaternion(pack.quat), -0.485 * tall * (1 - share));
        (charge.material as MeshStandardMaterial).color.setHex(share < 0.2 ? QUANTITY.danger : QUANTITY.electric);
        load.position.copy(crate.pos);
        load.quaternion.copy(crate.quat);
        load.scale.set(2 * CRATE.x, 2 * CRATE.y, 2 * CRATE.z * crateKg);
        packLabel.text = `Battery ${kg.toFixed(1)} kg, crate ${crateKg.toFixed(0)} kg`;
        packLabel.at(robot.head.pos, 0.42);
        home.fill = job < JOBS.length ? Math.max(0, walked / (JOBS[job].laps * FULL)) : 1;
        gauge.set(100 * share);
        motors.update();
        face.update();
        if (job === JOBS.length) face.face.mood = 'happy';
        else if (share < 0.2 && !robot.fallen) face.face.mood = 'worried';
      },
    };
  },
  *solution(s) {
    s.say('A heavy crate and a short way: just enough battery.');
    yield s.set('battery', 7, 1);
    yield s.wait(0.6);
    yield s.hold('walk', () => s.run.job() === 1);
    s.say('A light crate leaves room for a bigger battery.');
    yield s.until(() => s.controls.battery.enabled);
    yield s.set('battery', 12, 1);
    yield s.wait(0.8);
    s.say('Heavier, so each round costs more. It still lasts for two.');
    yield s.hold('walk', 10);
    yield s.hold('walk', () => s.run.job() === 2);
    yield s.wait(1);
  },
});
