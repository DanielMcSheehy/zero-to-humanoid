import { afterEach, describe, expect, test } from 'vitest';
import { bench } from '../src/core/mjcf.ts';
import { live, loadMujoco } from '../src/core/mujoco.ts';
import { Rng } from '../src/core/rng.ts';
import { Sim } from '../src/core/sim.ts';
import { Humanoid, PlanarBiped, Quadruped, humanoid, planarBiped, quadruped } from '../src/kits/legged/index.ts';
import type { LeggedRobot, ModelOptions } from '../src/kits/legged/index.ts';

const mj = await loadMujoco();
const open: Sim[] = [];
afterEach(() => {
  for (const sim of open.splice(0)) sim.dispose();
  expect(live.objects).toBe(0);
});

const KINDS = {
  humanoid: (options: ModelOptions = {}) => new Humanoid(scene(humanoid(options)), options),
  quadruped: (options: ModelOptions = {}) => new Quadruped(scene(quadruped(options)), options),
  planar: (options: ModelOptions = {}) => new PlanarBiped(scene(planarBiped(options)), options),
};
type Kind = keyof typeof KINDS;

function scene(xml: string): Sim {
  const sim = new Sim(mj, bench(xml));
  open.push(sim);
  return sim;
}

/** Steps like the engine does. Stops at a fall and returns whether the robot is still up. */
function run(robot: LeggedRobot, seconds: number, each?: () => void): boolean {
  const { sim } = robot;
  for (let n = Math.round(seconds / sim.dt); n > 0; n--) {
    sim.clearPushes();
    robot.step();
    sim.step();
    each?.();
    if (robot.fallen) return false;
  }
  return true;
}

/** A slightly different start: every joint off by up to 2°, everything moving a little, dropped from 1 cm. */
function disturb(robot: LeggedRobot, seed: number): void {
  const rng = new Rng(seed), { qpos, qvel } = robot.sim.data, planar = robot instanceof PlanarBiped;
  for (let i = planar ? 2 : 7; i < qpos.length; i++) qpos[i] += rng.range(-0.035, 0.035);
  if (!planar) for (let i = 4; i < 6; i++) qpos[i] += rng.range(-0.015, 0.015);
  for (let i = 0; i < qvel.length; i++) qvel[i] += rng.range(-0.1, 0.1);
  qpos[planar ? 1 : 2] += 0.01;
  robot.sim.forward();
}

/** Newton-seconds, given as a 0.1 s push at the height of the centre of mass. 0° is forward, 90° is left. */
function shove(robot: LeggedRobot, impulse: number, degrees: number): void {
  const a = robot.heading + (degrees * Math.PI) / 180;
  robot.push({ x: 10 * impulse * Math.cos(a), y: 10 * impulse * Math.sin(a), z: 0 }, 0.1);
}

const AROUND = [0, 45, 90, 135, 180, 225, 270, 315];
const SEEDS = [0, 1, 2, 3]; // 0 is the undisturbed start

describe('standing', () => {
  test.each(Object.keys(KINDS) as Kind[])('%s stands 30 s without a step, from four starts', (kind) => {
    for (const seed of SEEDS) {
      const robot = KINDS[kind]();
      if (seed) disturb(robot, seed);
      let far = 0;
      expect(run(robot, 30, () => { far = Math.max(far, robot.tilt); }), `seed ${seed}`).toBe(true);
      expect(robot.steps).toBe(0);
      expect(robot.mode).toBe('stand');
      expect(far).toBeLessThan(0.06);
      expect(robot.comVel.length()).toBeLessThan(0.005);
      expect(robot.feet.reduce((sum, f) => sum + f.load, 0)).toBeCloseTo(robot.mass * 9.81, 0);
    }
  });
});

describe('pushes', () => {
  // [recovers up to, always falls from] in N·s, in any direction the robot can move.
  const RANGE = { humanoid: [16, 80], quadruped: [20, 80], planar: [8, 40] } as const;

  test.each(Object.keys(KINDS) as Kind[])('%s catches itself up to the documented push and falls beyond it', (kind) => {
    const [safe, tooHard] = RANGE[kind];
    for (const [i, degrees] of (kind === 'planar' ? [0, 180] : AROUND).entries()) {
      const robot = KINDS[kind]();
      if (i) disturb(robot, i);
      run(robot, 1.5);
      shove(robot, safe, degrees);
      expect(run(robot, 5), `${safe} N·s towards ${degrees}°`).toBe(true);
      expect(robot.mode, `stands again after ${degrees}°`).toBe('stand');
      if (degrees % 180 === 0) expect(robot.steps, `had to step, ${degrees}°`).toBeGreaterThan(0);

      shove(robot, tooHard, degrees);
      expect(run(robot, 3), `${tooHard} N·s towards ${degrees}°`).toBe(false);
      for (let n = 0; n < 1000; n++) { // it stays down
        robot.sim.clearPushes();
        robot.step();
        robot.sim.step();
      }
      expect(robot.fallen).toBe(true);
      expect(robot.com.z).toBeLessThan(kind === 'quadruped' ? 0.2 : 0.35);
      expect(robot.sim.warnings()).toEqual([]);
    }
  });

  test('without stepping the ankles alone hold a smaller push', () => {
    const push = (impulse: number) => {
      const robot = KINDS.humanoid();
      robot.canStep = false;
      run(robot, 1);
      shove(robot, impulse, 0);
      return run(robot, 4);
    };
    expect(push(10)).toBe(true);
    expect(push(20)).toBe(false);
  });

  test('a walking humanoid takes 12 N·s from any side at any moment of the step', () => {
    for (const degrees of [0, 90, 180, 270]) {
      for (const moment of [0, 0.11, 0.22, 0.33]) {
        const robot = KINDS.humanoid();
        robot.command.forward = 0.4;
        run(robot, 2 + moment);
        shove(robot, 12, degrees);
        expect(run(robot, 4), `${degrees}° at ${moment} s`).toBe(true);
        expect(robot.speed).toBeGreaterThan(0.2);
      }
    }
  });
});

describe('locomotion', () => {
  const SPEEDS = { humanoid: [-0.4, 0.2, 0.5, 0.8, 1], quadruped: [-0.6, 0.3, 0.8, 1.2], planar: [-0.3, 0.3, 0.6, 0.8] } as const;

  test.each(Object.keys(KINDS) as Kind[])('%s walks 20 s at each speed, close to the command', (kind) => {
    for (const [i, speed] of SPEEDS[kind].entries()) {
      const robot = KINDS[kind]();
      if (i) disturb(robot, i);
      robot.command.forward = speed;
      expect(run(robot, 4), `starts at ${speed} m/s`).toBe(true);
      const { x, y } = robot.com;
      let tilt = 0;
      expect(run(robot, 20, () => { tilt = Math.max(tilt, robot.tilt); }), `${speed} m/s`).toBe(true);
      const real = (robot.com.x - x) / 20;
      expect(Math.abs(real / speed - 1), `commanded ${speed}, walked ${real.toFixed(3)}`).toBeLessThan(0.05);
      expect(Math.abs(robot.com.y - y), 'keeps its line').toBeLessThan(0.15);
      expect(tilt).toBeLessThan(0.12);
      expect(robot.steps).toBeGreaterThan(40);
    }
  });

  test.each(['humanoid', 'quadruped'] as const)('%s starts, turns, goes sideways and stops', (kind) => {
    for (const seed of SEEDS) {
      const robot = KINDS[kind]();
      if (seed) disturb(robot, seed);
      run(robot, 1);
      robot.command.forward = 0.4;
      robot.command.turn = 0.5;
      expect(run(robot, 2 * Math.PI / 0.5 + 0.3)).toBe(true); // a full circle, with time to speed up
      const turned = robot.heading;
      expect(turned).toBeCloseTo(2 * Math.PI, 0);
      expect(Math.abs(Math.atan2(Math.sin(robot.yaw - turned), Math.cos(robot.yaw - turned)))).toBeLessThan(0.1);
      expect(Math.hypot(robot.com.x, robot.com.y), 'the circle closes').toBeLessThan(0.35);

      robot.command.forward = robot.command.turn = 0;
      robot.command.side = 0.2;
      expect(run(robot, 1.5)).toBe(true);
      const from = robot.com.clone();
      expect(run(robot, 5)).toBe(true);
      const c = Math.cos(robot.heading), s = Math.sin(robot.heading), dx = robot.com.x - from.x, dy = robot.com.y - from.y;
      expect((-dx * s + dy * c) / 5).toBeCloseTo(0.2, 1);

      robot.command.side = 0;
      expect(run(robot, 2.5)).toBe(true);
      expect(robot.mode).toBe('stand');
      const { steps } = robot;
      expect(run(robot, 2)).toBe(true);
      expect(robot.steps).toBe(steps);
      expect(robot.comVel.length()).toBeLessThan(0.02);
    }
  });

  test.each(Object.keys(KINDS) as Kind[])('%s survives a restless player', (kind) => {
    const top = kind === 'quadruped' ? { forward: 1.2, side: 0.5, turn: 1.5 } : { forward: 0.8, side: 0.25, turn: 0.8 };
    for (const seed of [1, 2, 3, 4]) {
      const robot = KINDS[kind](), rng = new Rng(seed), { command, sim } = robot;
      let next = 0;
      expect(run(robot, 30, () => {
        if (sim.time < next) return;
        next = sim.time + rng.range(0.1, 2);
        const go = rng.next() < 0.8 ? 1 : 0;
        command.forward = go * rng.pick([-0.5, 0, 1, rng.range(-0.5, 1)]) * top.forward;
        command.side = go * rng.pick([0, 0, rng.range(-1, 1)]) * top.side;
        command.turn = go * rng.pick([0, 1, rng.range(-1, 1)]) * top.turn;
      }), `seed ${seed}, at ${sim.time.toFixed(1)} s`).toBe(true);
    }
  });

  test.each(['humanoid', 'quadruped'] as const)('%s is carried by its feet alone', (kind) => {
    const robot = KINDS[kind](), { sim } = robot, { data, model } = sim;
    for (let a = 0; a < sim.count('ACTUATOR'); a++) expect(robot.motors.some((m) => m.joint.name === sim.nameOf('ACTUATOR', a))).toBe(true);
    expect(sim.model.body_gravcomp.every((g) => g === 0)).toBe(true);
    expect(sim.count('EQUALITY') + sim.count('TENDON')).toBe(0);
    robot.command.forward = 0.5;
    run(robot, 2);
    const sum = { x: 0, y: 0, z: 0 }, before = robot.comVel.clone(), seconds = 3;
    let swings = 0;
    expect(run(robot, seconds, () => {
      for (const list of [data.xfrc_applied, data.qfrc_applied]) for (let i = 0; i < list.length; i++) if (list[i] !== 0) throw new Error('hidden force');
      for (const c of sim.contacts) {
        sum.x += c.force.x * sim.dt; // the floor is always geom1
        sum.y += c.force.y * sim.dt;
        sum.z += c.force.z * sim.dt;
      }
      swings += robot.feet.filter((f) => f.swing).length;
    })).toBe(true);
    expect(swings).toBeGreaterThan(500);
    // What the floor gives explains the whole motion of the body.
    expect(model.body_subtreemass[robot.trunk.id]).toBeCloseTo(robot.mass, 9);
    expect(sum.z / seconds / (robot.mass * 9.81)).toBeCloseTo(1, 1.5);
    expect(sum.x / robot.mass).toBeCloseTo(robot.comVel.x - before.x, 1);
    expect(sum.y / robot.mass).toBeCloseTo(robot.comVel.y - before.y, 1);
  });

  test('a humanoid with a 5 kg backpack walks', () => {
    const robot = KINDS.humanoid({ payload: 5 });
    robot.command.forward = 0.6;
    expect(run(robot, 15)).toBe(true);
    expect(robot.speed).toBeGreaterThan(0.5);
  });
});

describe('handles', () => {
  test('sensors agree with the physics at rest', () => {
    const robot = KINDS.humanoid();
    run(robot, 3);
    expect(robot.imu.accel.length()).toBeCloseTo(9.81, 1);
    expect(robot.imu.gyro.length()).toBeLessThan(0.01);
    expect(robot.cop.distanceTo(robot.capture)).toBeLessThan(0.01);
    for (const foot of robot.feet) {
      expect(foot.touching).toBe(true);
      expect(foot.cells.reduce((a, b) => a + b, 0)).toBeCloseTo(foot.load, 6);
      expect(foot.cop.distanceTo(foot.pos)).toBeLessThan(0.1);
    }
    const knee = robot.motor('left_knee');
    expect(knee.torque).not.toBe(0);
    expect(knee.load).toBeGreaterThan(0);
    expect(() => robot.motor('knie')).toThrow(/left_knee/);
  });

  test('a dead motor gives nothing, and the robot goes down', () => {
    const robot = KINDS.humanoid();
    robot.command.forward = 0.4;
    run(robot, 2);
    const knee = robot.motor('left_knee');
    knee.enabled = false;
    let most = 0;
    expect(run(robot, 3, () => { most = Math.max(most, Math.abs(knee.torque)); })).toBe(false);
    expect(most).toBe(0);
  });

  test('leaning moves the weight, and a crooked IMU makes the robot lean', () => {
    const robot = KINDS.humanoid();
    run(robot, 2);
    const { x, y } = robot.com;
    robot.lean.side = 0.06;
    run(robot, 3);
    expect(robot.com.y - y).toBeCloseTo(0.06, 1);
    expect(robot.foot('left').load).toBeGreaterThan(2.5 * robot.foot('right').load);
    robot.lean.side = 0;
    robot.imu.error.forward = 0.04;
    run(robot, 3);
    expect(robot.com.x - x).toBeLessThan(-0.02);
    expect(robot.mode).toBe('stand');
  });

  test('no power, no robot; reset brings it back, the same every time', () => {
    const robot = KINDS.humanoid();
    const attempt = () => {
      robot.reset();
      robot.command.forward = 0.5;
      expect(run(robot, 3)).toBe(true);
      return [...robot.sim.data.qpos];
    };
    const first = attempt();
    robot.powered = false;
    expect(run(robot, 2)).toBe(false);
    expect(attempt()).toEqual(first);
  });

  test('two robots share a scene, each with its own names', () => {
    const sim = scene(humanoid({ prefix: 'a_', y: -0.6 }) + quadruped({ prefix: 'b_', y: 0.6 }));
    const a = new Humanoid(sim, { prefix: 'a_' }), b = new Quadruped(sim, { prefix: 'b_' });
    a.command.forward = b.command.forward = 0.4;
    for (let n = 0; n < 4000; n++) {
      sim.clearPushes();
      a.step();
      b.step();
      sim.step();
    }
    for (const robot of [a, b]) {
      expect(robot.mode).toBe('walk');
      expect(robot.speed).toBeGreaterThan(0.3);
    }
    expect(a.motors.length).toBe(23);
    expect(b.motors.length).toBe(12);
  });
});

test('one physics step with the controller is cheap', () => {
  for (const kind of Object.keys(KINDS) as Kind[]) {
    const robot = KINDS[kind](), { sim } = robot;
    robot.command.forward = 0.5;
    run(robot, 6); // let the compiler warm up
    let brain = 0;
    const n = 3000, start = performance.now();
    for (let i = 0; i < n; i++) {
      sim.clearPushes();
      const t = performance.now();
      robot.step();
      brain += performance.now() - t;
      sim.step();
    }
    const all = (performance.now() - start) / n;
    console.log(`${kind}: ${all.toFixed(3)} ms per step, of which the controller ${(brain / n).toFixed(3)} ms`);
    expect(all).toBeLessThan(1); // a 60 Hz frame has 8 steps in 16 ms; measured about 0.1
  }
});
