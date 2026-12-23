import { Quaternion, Vector3 } from 'three';
import { afterEach, describe, expect, test } from 'vitest';
import { bench } from '../src/core/mjcf.ts';
import { live, loadMujoco } from '../src/core/mujoco.ts';
import { Sim } from '../src/core/sim.ts';

const mj = await loadMujoco();
const open: Sim[] = [];
function make(xml: string): Sim {
  const sim = new Sim(mj, xml);
  open.push(sim);
  return sim;
}
afterEach(() => {
  for (const sim of open.splice(0)) sim.dispose();
  expect(live.objects).toBe(0);
});

function run(sim: Sim, seconds: number): void {
  for (let n = Math.round(seconds / sim.dt); n > 0; n--) sim.step();
}
function near(a: Vector3, b: Vector3, tolerance: number): void {
  expect(a.distanceTo(b), `${a.toArray()} should be ${b.toArray()}`).toBeLessThan(tolerance);
}

/** A pile that slides, rolls and stacks, so contacts have friction and tilted frames. */
const pile = bench(`<worldbody>
  <geom type="box" size=".3 .3 .02" pos=".3 0 .1" euler="0 20 0"/>
  <body pos=".3 0 .3"><freejoint/><geom type="box" size=".05 .04 .03" mass=".5"/></body>
  <body pos=".32 0 .4"><freejoint/><geom type="sphere" size=".04" mass=".2"/></body>
  <body pos=".1 .2 .3" euler="0 80 0"><freejoint/><geom type="capsule" size=".03 .06" mass=".3"/></body>
  <body pos="-.3 0 .05"><freejoint/><geom type="cylinder" size=".05 .05" mass="1"/></body>
</worldbody>`);

describe('contacts', () => {
  test('equal the official data.contact and mj_contactForce, step after step', () => {
    const sim = make(pile);
    const wrench = new mj.DoubleBuffer(6);
    let checked = 0, withFriction = 0;
    for (let step = 0; step < 600; step++) {
      sim.step();
      const official = sim.rawData.contact;
      const contacts = sim.contacts;
      expect(contacts.length).toBe(sim.rawData.ncon);
      expect(contacts.length).toBe(official.size());
      contacts.forEach((c, i) => {
        const o = official.get(i)!;
        expect([c.geom1, c.geom2]).toEqual([...o.geom]);
        expect(c.pos.toArray()).toEqual([...o.pos]);
        expect(c.normal.toArray()).toEqual([...o.frame].slice(0, 3));
        mj.mj_contactForce(sim.rawModel, sim.rawData, i, wrench);
        const f = wrench.GetView() as Float64Array, frame = o.frame as Float64Array;
        expect(c.normalForce).toBe(f[0]);
        expect(c.frictionForce).toBeCloseTo(Math.hypot(f[1], f[2]), 12);
        for (let k = 0; k < 3; k++) {
          expect(c.force.getComponent(k)).toBeCloseTo(f[0] * frame[k] + f[1] * frame[3 + k] + f[2] * frame[6 + k], 10);
        }
        if (c.frictionForce > 0.01) withFriction++;
        checked++;
        o.delete();
      });
      official.delete();
    }
    wrench.delete();
    expect(checked).toBeGreaterThan(1000);
    expect(withFriction).toBeGreaterThan(100);
  });

  test('push the second geom away from the first: a resting box is held up by its weight', () => {
    const sim = make(bench('<worldbody><body name="box" pos="0 0 .05"><freejoint/><geom name="box" type="box" size=".05 .05 .05" mass="2"/></body></worldbody>'));
    run(sim, 1);
    const up = sim.contacts.reduce((sum, c) => sum + (c.geom2 === sim.geom('box').id ? c.force.z : -c.force.z), 0);
    expect(up).toBeCloseTo(2 * 9.81, 2);
    expect(sim.contactForce(sim.body('box'))).toBeCloseTo(2 * 9.81, 2);
    expect(sim.contactForce(sim.geom('floor'), sim.body('box'))).toBeCloseTo(2 * 9.81, 2);
    expect(sim.touching(sim.geom('box'), sim.geom('floor'))).toBe(true);
    sim.body('box').place({ x: 0, y: 0, z: 1 });
    sim.forward();
    expect(sim.touching(sim.body('box'))).toBe(false);
    expect(sim.contacts.length).toBe(0);
  });
});

test('views, handles and contacts survive WASM memory growth', () => {
  const sim = make(pile);
  const twin = make(pile);
  run(sim, 0.5);
  run(twin, 0.5);
  expect(sim.contacts.length).toBeGreaterThan(0);
  const { qpos, xpos } = sim.data;
  const { body_mass } = sim.model;
  const before = xpos.buffer.byteLength;
  const big = new mj.DoubleBuffer(before / 8 + 1e6);
  try {
    expect(qpos.length, 'the old memory should be detached, or this test proves nothing').toBe(0);
    expect(body_mass.length).toBe(0);
    expect(sim.data.xpos.buffer.byteLength).toBeGreaterThan(before);
    sim.step();
    twin.step();
    expect([...sim.data.qpos]).toEqual([...twin.data.qpos]);
    expect(sim.contacts.map((c) => c.force.toArray())).toEqual(twin.contacts.map((c) => c.force.toArray()));
    expect(sim.contacts.some((c) => c.normalForce > 0)).toBe(true);
    expect(sim.model.body_mass[1]).toBeCloseTo(0.5, 12);
  } finally {
    big.delete();
  }
});

test('every named view exists in this MuJoCo version', () => {
  const sim = make(pile);
  for (const views of [sim.data, sim.model]) {
    for (const [name, view] of Object.entries(views)) expect(ArrayBuffer.isView(view), name).toBe(true);
  }
});

const arm = bench(`<worldbody>
  <body name="cart" pos="0 0 1"><joint name="slide" type="slide" axis="1 0 0"/><geom size=".05" mass="1"/>
    <body name="upper" pos=".1 0 0"><joint name="a" axis="0 1 0"/><geom type="capsule" fromto="0 0 0 .3 0 0" size=".02" mass=".5"/>
      <body name="lower" pos=".3 0 0"><joint name="b" axis="0 .5 1"/><geom type="capsule" fromto="0 0 0 .2 .05 0" size=".02" mass=".3"/>
        <site name="tip" pos=".2 .05 .03"/></body></body></body>
</worldbody>
<worldbody><body name="brick" pos="1 0 1"><freejoint/><geom type="box" size=".1 .06 .02" pos=".05 0 0" mass="1"/><site name="corner" pos=".15 .06 .02"/></body></worldbody>`);

test('body and site velocity match finite differences', () => {
  const sim = make(arm);
  sim.joint('slide').vel = 0.7;
  sim.joint('a').vel = 3;
  sim.joint('b').vel = -4;
  sim.data.qvel.set([0.3, -0.2, 0.5, 4, 5, -3], sim.data.qvel.length - 6);
  run(sim, 0.1);
  const points = [sim.body('cart'), sim.body('upper'), sim.body('lower'), sim.body('brick'), sim.site('tip'), sim.site('corner')];
  const old = points.map((p) => p.pos.clone()), vel = points.map((p) => p.vel.clone());
  const quat = sim.body('brick').quat.clone(), spin = sim.body('brick').spin.clone();
  const h = 1e-6;
  sim.rawModel.opt.timestep = h;
  sim.step(); // positions lag one step: this one only recomputes the state the step above ended in
  const from = points.map((p) => p.pos.clone());
  sim.step();
  points.forEach((p, i) => {
    near(p.vel, p.pos.clone().sub(from[i]).divideScalar(h), 1e-3);
    // Position and velocity must also belong together at the full step size.
    near(vel[i], from[i].clone().sub(old[i]).divideScalar(sim.dt), 0.1);
  });
  const turn = sim.body('brick').quat.clone().multiply(new Quaternion().copy(quat).invert());
  near(spin, new Vector3(turn.x, turn.y, turn.z).multiplyScalar(2 / sim.dt), 0.1);
});

describe('push', () => {
  const brick = bench('<worldbody><body name="brick" pos="0 0 1"><freejoint/><geom type="box" size=".1 .06 .02" pos=".05 0 0" mass="2"/></body></worldbody>', { gravity: '0 0 0', floor: false });

  test('at a point equals MuJoCo applying the same force there', () => {
    const force = new Vector3(3, -2, 5), at = new Vector3(0.12, 0.03, 1.02);
    const mine = make(brick), theirs = make(brick);
    mine.body('brick').push(force, at);
    const out = new mj.DoubleBuffer(6);
    mj.mj_applyFT(theirs.rawModel, theirs.rawData, force.toArray(), [0, 0, 0], at.toArray(), 1, out);
    theirs.data.qfrc_applied.set(out.GetView() as Float64Array);
    out.delete();
    mine.step();
    theirs.step();
    mine.data.qvel.forEach((v, i) => expect(v).toBeCloseTo(theirs.data.qvel[i], 12));
    expect(Math.abs(mine.data.qvel[4])).toBeGreaterThan(0.01);
  });

  test('without a point does not spin the body, and lasts one step', () => {
    const sim = make(brick), body = sim.body('brick');
    body.push({ x: 0, y: 0, z: 4 });
    sim.step();
    sim.clearPushes();
    sim.step();
    near(body.spin, new Vector3(), 1e-12);
    expect(body.vel.z).toBeCloseTo((4 / 2) * sim.dt, 10);
  });

  test('a twist spins without moving the centre of mass', () => {
    const sim = make(brick), body = sim.body('brick');
    const com = body.com.clone();
    for (let i = 0; i < 100; i++) {
      sim.clearPushes();
      body.twist({ x: 0, y: 0, z: 0.05 });
      sim.step();
    }
    expect(body.spin.z).toBeGreaterThan(0.1);
    near(body.com, com, 1e-5); // integration error only
  });
});

test('com joins a robot, the parts below it and a free body it carries', () => {
  const sim = make(bench(`<worldbody>
    <body name="robot" pos="0 0 1"><freejoint/><geom size=".05" mass="2"/><body pos=".3 0 .1"><geom size=".05" mass="1"/></body></body>
    <body name="crate" pos=".6 .2 1.2"><freejoint/><geom size=".05" pos="0 0 .1" mass="3"/></body>
  </worldbody>`));
  const robot = sim.body('robot'), crate = sim.body('crate'), out = new Vector3();
  near(sim.com([robot]), new Vector3(0.1, 0, 3.1 / 3), 1e-12);
  expect(sim.com([robot, crate], out)).toBe(out);
  near(out, new Vector3(0.35, 0.1, 7 / 6), 1e-12); // (2 * 0 + 1 * 0.3 + 3 * 0.6) / 6, and so on
  crate.place({ x: -0.6, y: 0, z: 1.2 });
  sim.forward();
  near(sim.com([robot, crate]), new Vector3(-0.25, 0, 7 / 6), 1e-12);
  near(out, new Vector3(0.35, 0.1, 7 / 6), 1e-12); // a vector of your own is left alone
});

test('a body touches with all its parts, but not with what it carries', () => {
  const leg = (name: string, x: number) => `<body name="${name}" pos="${x} 0 0"><joint type="slide" axis="1 0 0" stiffness="500" damping="20"/>
    <geom type="box" size=".05 .05 .1" pos="0 0 -.12" mass="1"/></body>`;
  const sim = make(bench(`<worldbody>
    <body name="robot" pos="0 0 .22"><freejoint/><geom type="box" size=".1 .1 .02" mass="2"/>${leg('left', -0.049)}${leg('right', 0.049)}</body>
    <body name="crate" pos="0 0 .29"><freejoint/><geom name="crate" type="box" size=".05 .05 .05" mass="3"/></body>
  </worldbody>`));
  run(sim, 3);
  const robot = sim.body('robot'), crate = sim.body('crate'), floor = sim.geom('floor');
  expect(sim.touching(sim.body('left'), sim.body('right')), 'the legs must rub, or this test proves less').toBe(true);
  expect(sim.touching(robot, floor)).toBe(true);
  expect(robot.owns(sim.geom('crate').id)).toBe(false);
  expect(sim.touching(crate, floor)).toBe(false);
  expect(sim.contactForce(robot, crate)).toBeCloseTo(3 * 9.81, 1);
  expect(sim.contactForce(robot, floor)).toBeCloseTo((robot.mass + 3) * 9.81, 1);
  expect(sim.contactForce(robot), 'floor and crate, not leg against leg').toBeCloseTo((robot.mass + 6) * 9.81, 1);
});

test('a weld holds two bodies as they are when it is switched on', () => {
  const sim = make(bench(`<worldbody>
      <body name="arm" pos="0 0 1"><joint name="arm" axis="0 1 0" damping=".1"/><geom type="capsule" fromto="0 0 0 .3 0 0" size=".02" mass="1"/></body>
      <body name="part" pos="1 0 .1"><freejoint/><geom size=".05" mass=".2"/></body>
    </worldbody>
    <equality><weld name="grip" body1="arm" body2="part" active="false"/></equality>`));
  const arm = sim.body('arm'), part = sim.body('part'), grip = sim.equality('grip');
  const pose = () => {
    const back = arm.quat.clone().invert();
    return { pos: part.pos.clone().sub(arm.pos).applyQuaternion(back), quat: back.clone().multiply(part.quat) };
  };
  const holds = (was: ReturnType<typeof pose>) => {
    near(pose().pos, was.pos, 0.004);
    expect(pose().quat.angleTo(was.quat)).toBeLessThan(0.02);
  };
  sim.joint('arm').pos = 0.5;
  part.place({ x: 0.3, y: 0.1, z: 0.7 }, new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 1));
  grip.active = true; // right after placing, with no step in between
  const first = pose();
  near(part.pos, new Vector3(0.3, 0.1, 0.7), 1e-9);
  run(sim, 1);
  expect(Math.abs(sim.joint('arm').pos - 0.5), 'the arm swings with its load').toBeGreaterThan(0.2);
  holds(first);
  grip.active = false;
  run(sim, 0.1);
  grip.active = true;
  const second = pose();
  expect(second.pos.distanceTo(first.pos)).toBeGreaterThan(0.02);
  run(sim, 1);
  grip.active = true; // already on: must not take a new pose
  holds(second);
});

test('a weld with an anchor takes the same pose as MuJoCo itself would', () => {
  const sim = make(bench(`<worldbody>
      <body name="arm" pos="0 0 1" euler="0 28 0"/><body name="part" pos=".3 .1 .7" euler="20 30 40"><freejoint/><geom size=".05"/></body>
    </worldbody>
    <equality><weld name="grip" body1="arm" body2="part" anchor=".1 .02 0"/></equality>`));
  const grip = sim.equality('grip'), compiled = [...sim.model.eq_data];
  sim.model.eq_data.fill(9, 3, 10);
  grip.active = false;
  grip.active = true;
  sim.model.eq_data.forEach((x, i) => expect(x).toBeCloseTo(compiled[i], 9));
});

test.each(['body1="part"', 'body1="world" body2="part"', 'body1="part" body2="wall"', 'body1="wall" body2="part"'])('a weld with something that stands still holds the present pose: %s', (bodies) => {
  const sim = make(bench(`<worldbody>
      <body name="wall" pos="-2 0 0" euler="0 0 40"/>
      <body name="part" pos="1.5 .5 .1"><freejoint/><geom type="box" size=".05 .1 .03" mass=".5"/></body>
    </worldbody>
    <equality><weld name="hold" ${bodies} active="false"/></equality>`));
  const part = sim.body('part'), hold = sim.equality('hold');
  for (const there of [new Vector3(1.2, -0.4, 0.9), new Vector3(-0.8, 0.6, 1.4)]) { // twice: the second time it was anchored before
    const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), there.z);
    hold.active = false;
    part.place(there, turn);
    hold.active = true;
    run(sim, 1);
    near(part.pos, there, 0.002);
    expect(part.quat.angleTo(turn)).toBeLessThan(0.01);
  }
});

test('constraints after the first use their own numbers', () => {
  const sim = make(bench(`<worldbody>
      <body name="a" pos="-1 0 1"><joint name="ja" axis="0 1 0" damping="1"/><geom size=".05" mass="1"/></body>
      <body name="b" pos="-1 1 1"><joint name="jb" axis="0 1 0" damping="1"/><geom size=".05" mass="1"/></body>
      <body name="arm" pos="0 0 1"/>
      <body name="one" pos="1 0 .1"><freejoint/><geom size=".05" mass=".2"/></body>
      <body name="two" pos="1 1 .1"><freejoint/><geom size=".05" mass=".2"/></body>
    </worldbody>
    <equality>
      <weld name="first" body1="arm" body2="one" active="false"/>
      <joint name="gears" joint1="jb" joint2="ja" polycoef="0 1 0 0 0"/>
      <weld name="third" body1="arm" body2="two" active="false"/>
    </equality>`));
  const { eq_data } = sim.model, gears = sim.equality('gears'), third = sim.equality('third');
  const two = sim.body('two'), there = new Vector3(0.2, 0.3, 0.8), before = [...eq_data];
  two.place(there);
  third.active = true;
  expect([...eq_data.slice(0, third.address)], 'the other constraints keep their numbers').toEqual(before.slice(0, third.address));
  eq_data[gears.address + 1] = -2;
  sim.joint('ja').pos = 0.3;
  run(sim, 1);
  near(two.pos, there, 0.004);
  expect(sim.joint('ja').pos).toBeGreaterThan(0.03);
  expect(sim.joint('jb').pos).toBeCloseTo(-2 * sim.joint('ja').pos, 3);
});

test('place moves free and mocap bodies and explains itself otherwise', () => {
  const sim = make(bench(`<worldbody><body name="fixed"/><body name="ghost" mocap="true"><geom size=".01" contype="0"/></body>
    <body name="ball"><freejoint/><geom size=".02"/></body></worldbody>`));
  const quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.6);
  sim.data.qvel.fill(3);
  for (const name of ['ghost', 'ball']) {
    sim.body(name).place({ x: 1, y: 2, z: 3 }, quat);
    sim.forward();
    near(sim.body(name).pos, new Vector3(1, 2, 3), 1e-12);
    expect(sim.body(name).quat.angleTo(quat)).toBeLessThan(1e-7);
  }
  near(sim.body('ball').vel, new Vector3(), 1e-12);
  expect(() => sim.body('fixed').place({ x: 0, y: 0, z: 0 })).toThrow(/fixed.*mocap/);
});

test('actuators, sensors, tendons and constraints read the right element', () => {
  const sim = make(bench(`<worldbody>
      <body name="a" pos="0 0 1"><joint name="ja" axis="0 1 0" damping="1"/><geom name="ga" type="capsule" fromto="0 0 0 .3 0 0" size=".02" mass="1"/><site name="sa" pos=".3 0 0"/></body>
      <body name="b" pos="0 .5 1"><joint name="jb" type="slide" axis="1 0 0" range="-20 40"/><geom size=".05" mass="1"/><site name="sb"/></body>
      <body name="c" pos="0 0 2"><freejoint/><geom size=".05" mass="1"/></body>
    </worldbody>
    <tendon><spatial name="string"><site site="sa"/><site site="sb"/></spatial></tendon>
    <equality><weld name="magnet" body1="c"/></equality>
    <actuator><motor name="ma" joint="ja" gear="2" ctrlrange="-3 3"/><motor name="mb" joint="jb" forcerange="-1 1"/></actuator>
    <sensor><accelerometer name="acc" site="sa"/><jointvel name="spin" joint="ja"/></sensor>`, { gravity: '0 0 -10' }));
  sim.actuator('ma').ctrl = 9;
  sim.actuator('mb').ctrl = 5;
  run(sim, 0.2);
  expect(sim.actuator('ma').force).toBe(3);
  expect(sim.actuator('mb').force).toBe(1);
  expect(sim.sensor('acc').size).toBe(3);
  expect(sim.sensor('spin').size).toBe(1);
  sim.forward();
  expect(sim.sensor('spin').value).toBeCloseTo(sim.joint('ja').vel, 12);
  expect(sim.tendon('string').length).toBeCloseTo(sim.site('sa').pos.clone().distanceTo(sim.site('sb').pos), 10);
  expect(sim.joint('jb').max).toBe(40);
  expect(sim.body('c').pos.z).toBeCloseTo(2, 2);
  sim.equality('magnet').active = false;
  expect(sim.equality('magnet').active).toBe(false);
  run(sim, 0.3);
  expect(sim.body('c').pos.z).toBeCloseTo(2 - 0.5 * 10 * 0.09, 1);
});

test('a missing name lists the names that exist', () => {
  const sim = make(arm);
  expect(() => sim.joint('elbow')).toThrow('No joint named "elbow" in the MJCF. Known: slide, a, b');
});

test('load keeps handles pointing at the same names', () => {
  const sim = make(bench('<worldbody><body name="x" pos="1 0 0"/><body name="gone"/></worldbody>'));
  const x = sim.body('x');
  sim.body('gone');
  sim.load(bench('<worldbody><body name="new"/><body name="x" pos="2 0 0"/></worldbody>'));
  expect(sim.body('x')).toBe(x);
  expect(x.pos.x).toBe(2);
  expect(() => sim.body('gone')).toThrow(/No body named "gone"/);
});

test('healthy notices a blow-up although MuJoCo resets itself to finite numbers', () => {
  const sim = make(arm);
  run(sim, 0.1);
  sim.data.qvel[0] = NaN;
  const before = sim.time;
  sim.step();
  expect(Number.isFinite(sim.data.qvel[0])).toBe(true);
  expect(sim.healthy(before)).toBe(false);
});

test('a broken MJCF throws MuJoCo\'s own message and leaks nothing', () => {
  expect(() => new Sim(mj, '<mujoco><worldbody><geom type="blob"/></worldbody></mujoco>')).toThrow(/blob|type/);
});
