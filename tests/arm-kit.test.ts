import { Quaternion, Vector3 } from 'three';
import { afterEach, describe, expect, test } from 'vitest';
import { ControlSet } from '../src/core/controls.ts';
import { bench } from '../src/core/mjcf.ts';
import type { BenchOptions } from '../src/core/mjcf.ts';
import { live, loadMujoco } from '../src/core/mujoco.ts';
import { Rng } from '../src/core/rng.ts';
import { Sim } from '../src/core/sim.ts';
import { Viz } from '../src/viz/viz.ts';
import { aim, Gripper, openArm, parallelGripper, planarArm, sevenAxisArm, sixAxisArm } from '../src/kits/arm/index.ts';
import type { Arm, ArmModel } from '../src/kits/arm/index.ts';

const mj = await loadMujoco();
const open: { sim: Sim; viz: Viz }[] = [];

function scene(xml: string, options?: BenchOptions): { sim: Sim; viz: Viz } {
  const sim = new Sim(mj, bench(xml, options));
  const viz = new Viz(sim, new ControlSet({}));
  open.push({ sim, viz });
  return { sim, viz };
}
function make(model: ArmModel, extra = '', options?: BenchOptions) {
  const ctx = scene(model.xml + extra, options);
  return { ...ctx, arm: openArm(ctx, model) };
}
afterEach(() => {
  for (const { sim, viz } of open.splice(0)) {
    viz.dispose();
    sim.dispose();
  }
  expect(live.objects).toBe(0);
});

function run(sim: Sim, arm: Arm, seconds: number, each?: () => void): void {
  for (let k = Math.round(seconds / sim.dt); k > 0; k--) {
    sim.clearPushes();
    each?.();
    arm.step();
    sim.step();
  }
}
function randomPose(arm: Arm, rng: Rng, q: Float64Array, margin = 0): Float64Array {
  for (let i = 0; i < arm.n; i++) q[i] = rng.range(arm.joints[i].min + margin, arm.joints[i].max - margin);
  return q;
}

const ARMS: { name: string; model: ArmModel; poses: boolean }[] = [
  { name: 'planar, 2 joints', model: planarArm(), poses: false },
  { name: 'planar, 3 joints', model: planarArm({ links: [0.3, 0.24, 0.12], plane: 'flat' }), poses: true },
  { name: '6 axes', model: sixAxisArm({ pos: [0.1, -0.2, 0], yaw: 30 }), poses: true },
  { name: '7 axes', model: sevenAxisArm({ tool: parallelGripper() }), poses: true },
];

describe.each(ARMS)('$name', ({ model, poses }) => {
  test('handAt equals the tip of the simulated arm, and asking does not move it', () => {
    const { sim, arm } = make(model), rng = new Rng(1), q = new Float64Array(arm.n), pos = new Vector3(), quat = new Quaternion();
    for (let k = 0; k < 40; k++) {
      randomPose(arm, rng, q);
      const before = arm.tip.pos.clone();
      arm.handAt(q, pos, quat);
      expect(arm.tip.pos.equals(before)).toBe(true);
      arm.place(q);
      expect(arm.tip.pos.distanceTo(pos)).toBeLessThan(1e-12);
      expect(arm.tip.quat.angleTo(quat)).toBeLessThan(1e-6);
    }
    expect(sim.time).toBe(0);
  });

  test('the Jacobian equals finite differences of the tip pose, and mj_jacSite', () => {
    const { sim, arm } = make(model), rng = new Rng(2), { n } = arm, h = 1e-6;
    const q = new Float64Array(n), a = new Vector3(), b = new Vector3(), qa = new Quaternion(), qb = new Quaternion();
    const linear = new mj.DoubleBuffer(3 * sim.data.qvel.length), angular = new mj.DoubleBuffer(3 * sim.data.qvel.length);
    for (let k = 0; k < 20; k++) {
      arm.place(randomPose(arm, rng, q, 0.01));
      const J = arm.jacobian().slice();
      mj.mj_jacSite(sim.rawModel, sim.rawData, linear, angular, arm.tip.id);
      const official = [linear.GetView(), angular.GetView()] as Float64Array[], nv = sim.data.qvel.length;
      for (let i = 0; i < n; i++) {
        const at = q[i], dof = sim.model.jnt_dofadr[arm.joints[i].id];
        q[i] = at + h;
        arm.handAt(q, a, qa);
        q[i] = at - h;
        arm.handAt(q, b, qb);
        q[i] = at;
        const turn = qa.multiply(qb.invert()), side = turn.w < 0 ? -1 : 1;
        const spin = [turn.x, turn.y, turn.z].map((x) => (side * x) / h);
        a.sub(b).divideScalar(2 * h);
        for (let r = 0; r < 3; r++) {
          expect(J[r * n + i]).toBeCloseTo(a.getComponent(r), 6);
          expect(J[(r + 3) * n + i]).toBeCloseTo(spin[r], 6);
          expect(J[r * n + i]).toBeCloseTo(official[0][r * nv + dof], 12);
          expect(J[(r + 3) * n + i]).toBeCloseTo(official[1][r * nv + dof], 12);
        }
      }
    }
    linear.delete();
    angular.delete();
  });

  test.each(poses ? ['position', 'position and orientation'] : ['position'])('IK reaches 500 random reachable targets: %s', (what) => {
    const { arm } = make(model), rng = new Rng(3), N = 500, full = what !== 'position';
    const q = new Float64Array(arm.n), pos = new Vector3(), quat = new Quaternion(), tip = new Vector3(), turn = new Quaternion();
    const steps: number[] = [];
    let solved = 0, first = 0;
    for (let k = 0; k < N; k++) {
      arm.handAt(randomPose(arm, rng, q), pos, quat);
      const answer = arm.solve(pos, full ? quat : undefined);
      steps.push(answer.iterations);
      arm.joints.forEach((j, i) => {
        expect(answer.q[i]).toBeGreaterThanOrEqual(j.min);
        expect(answer.q[i]).toBeLessThanOrEqual(j.max);
      });
      // Check the claim with forward kinematics instead of believing `ok`.
      arm.handAt(answer.q, tip, turn);
      const there = tip.distanceTo(pos) < 1.01e-4 && (!full || turn.angleTo(quat) < 1.01e-3);
      expect(answer.ok).toBe(there);
      if (there) solved++;
      if (there && answer.starts === 1) first++;
    }
    steps.sort((a, b) => a - b);
    console.log(`${model.joints.length} joints (${what}): ${((100 * solved) / N).toFixed(1)} % solved, ${((100 * first) / N).toFixed(1)} % from the first start; `
      + `steps: median ${steps[N / 2]}, 95 % within ${steps[N * 0.95]}`);
    expect(solved / N).toBeGreaterThanOrEqual(0.99);
  });

  test('out of reach it says how far off it is, and stands still', () => {
    const { sim, arm } = make(model, '', { floor: false });
    const shoulder = new Vector3().fromArray(sim.data.xanchor, 3 * arm.joints[model.dims === 2 ? 0 : 1].id);
    const straight = arm.handAt(new Float64Array(arm.n), new Vector3()).distanceTo(shoulder);
    // In the plane of a planar arm, and at the height of the first joint.
    const target = shoulder.clone().add(new Vector3(1.4, 0, 0)), away = 1.4 - straight;
    expect(arm.solve(target).ok).toBe(false);
    expect(arm.solve(target).miss).toBeCloseTo(away, 3);

    run(sim, arm, 4, () => arm.toHand(target));
    expect(arm.miss).toBeCloseTo(away, 3);
    expect(arm.tip.pos.distanceTo(target)).toBeCloseTo(away, 2);
    let fastest = 0;
    run(sim, arm, 1, () => {
      arm.toHand(target);
      for (const j of arm.joints) fastest = Math.max(fastest, Math.abs(j.vel));
    });
    expect(fastest).toBeLessThan(1e-3);
  });

  test('dragged through singular poses, no joint is faster than its limit, and the hand arrives', () => {
    const { sim, arm } = make(model, '', { floor: false }), home = arm.tip.pos.clone(), target = home.clone();
    const base = new Vector3().fromArray(sim.data.xanchor, 3 * arm.joints[0].id);
    // Far out (arm straight), then over the first axis (shoulder singular), then home again.
    const stops = [home.clone().sub(base).multiplyScalar(3).add(base), base.clone().lerp(home, 0.02).setZ(home.z), home];
    let fastest = 0;
    for (const stop of stops) {
      const from = target.clone();
      let t = 0;
      run(sim, arm, 5, () => {
        t += sim.dt;
        arm.toHand(target.lerpVectors(from, stop, Math.min(1, t / 1.5)));
        for (const j of arm.joints) fastest = Math.max(fastest, Math.abs(j.vel));
      });
    }
    expect(fastest).toBeLessThan(arm.speed * 1.15);
    expect(arm.tip.pos.distanceTo(home)).toBeLessThan(1e-3);
  });

  test('floats: gravity compensation holds it still, and without it the arm falls', () => {
    const { sim, arm } = make(model), q = arm.read(new Float64Array(arm.n));
    for (let i = 0; i < arm.n; i++) q[i] += 0.2; // not the pose it was built in
    arm.place(q);
    const start = arm.tip.pos.clone();
    arm.float();
    run(sim, arm, 5);
    expect(arm.tip.pos.distanceTo(start)).toBeLessThan(1e-4);
    if (!sim.data.qfrc_bias.some((t) => Math.abs(t) > 0.1)) return; // gravity cannot turn a flat arm
    arm.gravity = 0;
    run(sim, arm, 0.5);
    expect(arm.tip.pos.distanceTo(start)).toBeGreaterThan(0.02);
  });

  test.each([100, 300, 1000])('as a spring of %i N/m it gives way by force / stiffness', (stiffness) => {
    const { sim, arm } = make(model, '', { floor: false }), start = arm.tip.pos.clone(), hand = sim.body('arm_mount');
    arm.stiffness = stiffness;
    arm.damping = 2 * Math.sqrt(stiffness);
    // A push along both axes of the plane in which every one of these arms can move.
    const flat = model.dims === 2 && Math.abs(sim.data.xaxis[3 * arm.joints[0].id + 2]) > 0.9;
    const force = flat ? new Vector3(5, -4, 0) : new Vector3(5, 0, -4);
    run(sim, arm, 4, () => {
      arm.toSpring(start);
      hand.push(force, arm.tip.pos);
    });
    const moved = arm.tip.pos.clone().sub(start), expected = force.clone().divideScalar(stiffness);
    expect(moved.distanceTo(expected)).toBeLessThan(0.01 * expected.length());
    run(sim, arm, 4, () => arm.toSpring(start));
    expect(arm.tip.pos.distanceTo(start)).toBeLessThan(1e-4);
  });

  test('joint targets: within speed and limits, without overshoot', () => {
    const { sim, arm } = make(model, '', { floor: false }), start = arm.read(new Float64Array(arm.n));
    const wish = Float64Array.from(arm.joints, (_, i) => (i === 0 ? 99 : start[i] + (i % 2 ? 0.8 : -0.8)));
    arm.speed = 1.5;
    let fastest = 0, beyond = 0;
    run(sim, arm, 4, () => {
      arm.toJoints(wish);
      arm.joints.forEach((j, i) => {
        fastest = Math.max(fastest, Math.abs(j.vel));
        beyond = Math.max(beyond, (j.pos - arm.goal[i]) * Math.sign(arm.goal[i] - start[i]));
      });
    });
    expect(arm.joints[0].pos).toBeCloseTo(arm.joints[0].max, 2);
    for (let i = 1; i < arm.n; i++) expect(arm.joints[i].pos).toBeCloseTo(arm.goal[i], 2);
    expect(fastest).toBeLessThan(1.5 * 1.1);
    expect(beyond).toBeLessThan(0.02);
  });

  test('changing orders never makes it jump', () => {
    const { sim, arm } = make(model, '', { floor: false }), at = arm.tip.pos.clone();
    let fastest = 0;
    const orders = [() => arm.toHand(at), () => arm.toSpring(at), () => arm.float(), () => arm.toJoints(arm.goal), () => arm.toHand(at, arm.tip.quat), () => arm.toSpring(at)];
    for (const order of orders) run(sim, arm, 0.3, () => {
      order();
      fastest = Math.max(fastest, arm.tip.vel.length());
    });
    expect(fastest).toBeLessThan(0.01);
  });

  test('overlays follow the arm and are freed with the scene', () => {
    const { sim, viz, arm } = make(model), { show } = arm;
    const parts = [show.axes(), show.frames(), show.reach(), show.jacobian(), show.ghost(), show.handGhost()], ellipse = show.ellipse();
    run(sim, arm, 0.1);
    arm.frame();
    viz.sync();
    viz.root.updateMatrixWorld(true);
    viz.root.traverse((o) => { for (const x of o.matrixWorld.elements) expect(Number.isFinite(x)).toBe(true); });
    // The ellipse holds every hand velocity that joint speeds of total size 1 can make.
    const J = arm.jacobian(), { n } = arm, rng = new Rng(4), speed = new Vector3();
    let largest = 0;
    for (let k = 0; k < 3000; k++) {
      const rates = Array.from({ length: n }, () => rng.gauss()), size = Math.hypot(...rates);
      speed.set(0, 0, 0);
      rates.forEach((x, i) => speed.add(new Vector3(J[i], J[n + i], J[2 * n + i]).multiplyScalar(x / size)));
      largest = Math.max(largest, speed.length());
    }
    expect(largest).toBeLessThanOrEqual(ellipse.axes.x * (1 + 1e-9));
    expect(largest).toBeGreaterThan(ellipse.axes.x * 0.9);
    for (const part of [...parts, ellipse]) part.visible = false;
    arm.frame();
  });
});

test('home positions of the hand are those in the guide', () => {
  const at = (model: ArmModel) => make(model).arm.tip.pos.toArray().map((x) => +x.toFixed(2) + 0);
  const tool = parallelGripper();
  expect(at(planarArm())).toEqual([0.41, 0, 0.65]);
  expect(at(planarArm({ tool }))).toEqual([0.44, 0, 0.64]);
  expect(at(sixAxisArm())).toEqual([0.3, 0, 0.33]);
  expect(at(sixAxisArm({ tool }))).toEqual([0.3, 0, 0.31]);
  expect(at(sevenAxisArm({ tool }))).toEqual([0.3, 0, 0.31]);
});

test('aim(down) is how the 6- and 7-axis arms hold their tool at home', () => {
  const { arm } = make(sixAxisArm());
  expect(arm.tip.quat.angleTo(aim({ x: 0, y: 0, z: -1 }))).toBeLessThan(1e-6);
  for (const d of [new Vector3(0, -1, 0), new Vector3(0, 1, 0), new Vector3(0.3, -0.5, 0.2).normalize()]) {
    expect(new Vector3(0, 0, 1).applyQuaternion(aim(d)).distanceTo(d)).toBeLessThan(1e-6);
  }
});

test('7 axes: the elbow swings to either side while the hand stays', () => {
  const { sim, arm } = make(sevenAxisArm()), hand = arm.tip.pos.clone(), down = arm.tip.quat.clone(), elbow = new Vector3();
  let slip = 0, turn = 0;
  for (const side of [-1, 1]) {
    elbow.set(0.1, side * 0.5, 0.35);
    run(sim, arm, 3, () => {
      arm.toHand(hand, down, elbow);
      slip = Math.max(slip, arm.tip.pos.distanceTo(hand));
      turn = Math.max(turn, arm.tip.quat.angleTo(down));
    });
    expect(arm.elbow!.pos.y * side).toBeGreaterThan(0.12);
    const answer = arm.solve(hand, down, elbow);
    expect(answer.ok).toBe(true);
  }
  expect(slip).toBeLessThan(0.004);
  expect(turn).toBeLessThan(0.02);
});

test('stuck at a joint limit, the hand order takes another way round', () => {
  const { sim, arm } = make(planarArm({ home: [150, 20] }), '', { floor: false }), other = arm.handAt([-2.6, -0.4], new Vector3());
  arm.detours = false;
  run(sim, arm, 5, () => arm.toHand(other));
  expect(arm.tip.pos.distanceTo(other)).toBeGreaterThan(0.05);
  arm.detours = true;
  run(sim, arm, 5, () => arm.toHand(other));
  expect(arm.tip.pos.distanceTo(other)).toBeLessThan(1e-3);
});

test('an extra load sags a float, unless the arm is told its weight', () => {
  const { sim, arm } = make(sixAxisArm()), hand = sim.body('arm_mount'), weight = new Vector3(0, 0, -9.81), start = arm.tip.pos.clone();
  arm.payload = 1;
  arm.float();
  run(sim, arm, 2, () => hand.push(weight, arm.tip.pos));
  expect(arm.tip.pos.distanceTo(start)).toBeLessThan(1e-3);
  arm.payload = 0;
  run(sim, arm, 0.5, () => hand.push(weight, arm.tip.pos));
  expect(arm.tip.pos.distanceTo(start)).toBeGreaterThan(0.05);
});

test('the gripper lifts a block, holds it while moving, and lets go', () => {
  const crate = '<worldbody><body name="crate" pos=".35 0 .025"><freejoint/><geom type="box" size=".025 .025 .025" mass=".3" material="wood"/></body></worldbody>';
  const { sim, arm } = make(sixAxisArm({ tool: parallelGripper() }), crate), gripper = new Gripper(sim), block = sim.body('crate');
  const down = aim({ x: 0, y: 0, z: -1 }), at = new Vector3(0.35, 0, 0.03), go = (seconds: number) => run(sim, arm, seconds, () => arm.toHand(at, down));
  gripper.open();
  go(2);
  expect(gripper.holds(block)).toBe(false);
  gripper.close();
  go(0.5);
  expect(gripper.holds(block)).toBe(true);
  expect(gripper.gap).toBeCloseTo(0.05, 2);
  at.set(0.2, -0.3, 0.3);
  go(2);
  expect(block.pos.distanceTo(at)).toBeLessThan(0.015);
  gripper.open();
  go(1);
  expect(block.pos.z).toBeLessThan(0.05);
});

test('two arms in one scene, one on a moving base, each keep their own control', () => {
  const left = sixAxisArm({ name: 'left', pos: [-0.5, 0, 0] }), right = planarArm({ name: 'right', height: 0.3 });
  const ctx = scene(`<worldbody>${left.body}<body name="cart" pos=".4 0 0"><joint name="cart" type="slide" axis="1 0 0" damping="50"/>${right.body}</body></worldbody>
    ${left.sections}${right.sections}`), { sim } = ctx;
  const a = openArm(ctx, left), b = openArm(ctx, right), pa = a.tip.pos.clone().add(new Vector3(0, 0.1, 0.1)), pb = b.tip.pos.clone();
  for (let k = 0; k < 2000; k++) {
    sim.clearPushes();
    sim.joint('cart').push(4);
    a.toHand(pa);
    b.toHand(pb);
    a.step();
    b.step();
    sim.step();
  }
  expect(sim.joint('cart').pos).toBeGreaterThan(0.05);
  expect(a.tip.pos.distanceTo(pa)).toBeLessThan(1e-3);
  expect(b.tip.pos.distanceTo(pb)).toBeLessThan(5e-3); // the hand stays in place while its base drives on
});

test('any chain of hinges and slides can be driven, such as a SCARA', () => {
  const ctx = scene(`<worldbody><body pos="0 0 .3"><joint name="a" axis="0 0 1" range="-150 150" limited="true" armature=".1"/><geom type="capsule" fromto="0 0 0 .3 0 0" size=".03" mass="1"/>
      <body pos=".3 0 0"><joint name="b" axis="0 0 1" range="-150 150" limited="true" armature=".05"/><geom type="capsule" fromto="0 0 0 .25 0 0" size=".025" mass=".7"/>
        <body pos=".25 0 0"><joint name="c" type="slide" axis="0 0 -1" range="0 .2" limited="true" armature=".5"/><geom type="capsule" fromto="0 0 .05 0 0 -.08" size=".012" mass=".2"/>
          <site name="tool" pos="0 0 -.08" euler="180 0 0"/></body></body></body></worldbody>
    <actuator><position name="a" joint="a" kp="400" kv="30" forcerange="-40 40"/><position name="b" joint="b" kp="200" kv="15" forcerange="-20 20"/>
      <position name="c" joint="c" kp="3000" kv="150" forcerange="-60 60"/></actuator>`), { sim } = ctx;
  const arm = openArm(ctx, { joints: ['a', 'b', 'c'], tip: 'tool', home: [0.4, 0.6, 0.02] }), goal = new Vector3(0.2, -0.3, 0.1);
  expect(arm.solve(goal).ok).toBe(true);
  run(sim, arm, 4, () => arm.toHand(goal));
  expect(arm.tip.pos.distanceTo(goal)).toBeLessThan(1e-3);
});

test('the same orders give exactly the same motion', () => {
  const play = () => {
    const { sim, arm } = make(sevenAxisArm()), goal = new Vector3(-0.3, 0.3, 0.5);
    run(sim, arm, 1, () => arm.toHand(goal));
    arm.toSpring(goal);
    run(sim, arm, 0.5);
    return [...sim.data.qpos];
  };
  expect(play()).toEqual(play());
});
