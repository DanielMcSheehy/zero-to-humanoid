import { Vector3 } from 'three';
import { afterEach, describe, expect, test } from 'vitest';
import { bench, defineChallenge } from '@kit';
import type { AnyChallenge, Run } from '../src/core/challenge.ts';
import { live, loadMujoco } from '../src/core/mujoco.ts';
import { loadFiles, Session } from '../src/core/session.ts';
import type { SessionEvents } from '../src/core/session.ts';

const mj = await loadMujoco();
const open: Session[] = [];
function play(challenge: AnyChallenge, events?: SessionEvents): Session {
  const session = new Session(mj, challenge, undefined, events);
  open.push(session);
  return session;
}
afterEach(() => {
  for (const session of open.splice(0)) session.dispose();
  expect(live.objects).toBe(0);
});
const steps = (session: Session, n: number) => { for (let i = 0; i < n; i++) session.step(); };

const words = { hook: 'h', goal: 'g', why: 'w', hints: ['x'], camera: { from: [0, -2, 1], look: [0, 0, 0] } } as const;

/** Counts what a challenge sees, one entry per physics step. */
const buttons = (enabled = true) => {
  const seen: { tap: boolean; hold: boolean; pad: number }[] = [];
  const challenge = defineChallenge({
    ...words,
    mjcf: bench(''),
    controls: {
      tap: { type: 'tap', label: 'Tap' },
      hold: { type: 'hold', label: 'Hold' },
      pad: { type: 'pad', label: 'Pad' },
      stick: { type: 'slider', label: 'Stick', min: -1, max: 1, value: 0, spring: true },
      notch: { type: 'slider', label: 'Notch', min: 1, max: 2, value: 1, step: 0.25 },
    },
    start: ({ controls: c }) => {
      c.tap.enabled = enabled;
      return { step: () => void seen.push({ tap: c.tap.value, hold: c.hold.value, pad: c.pad.value.x }), progress: () => 0 };
    },
    * solution(s) {
      yield s.tap('tap');
      yield s.hold('hold', 0.01);
      yield s.wait(0.01);
      yield s.hold('hold', s.sim.dt);
      yield s.set('pad', { x: 1, y: 0 }, 0.01);
    },
  });
  return { seen, challenge };
};

describe('controls', () => {
  test('a tap lasts exactly one physics step, however often it is pressed in between', () => {
    const { seen, challenge } = buttons();
    const session = play(challenge);
    session.step();
    session.controls.set('tap', true);
    session.controls.set('tap', true);
    session.controls.set('tap', false); // the finger goes up before the next step: the tap still counts
    steps(session, 3);
    session.controls.set('tap', true);
    steps(session, 2);
    expect(seen.map((s) => s.tap)).toEqual([false, true, false, false, true, false]);
  });

  test.each([['hold', true, false], ['pad', { x: 0.5, y: 0 }, { x: 0, y: 0 }], ['stick', 0.5, 0]] as const)('a press of %s between two physics steps still counts, for exactly one step', (name, pressed, free) => {
    const seen: unknown[] = [];
    const { controls: specs } = buttons().challenge;
    const session = play(defineChallenge({ ...words, mjcf: bench(''), controls: specs, start: ({ controls: c }) => ({ step: () => void seen.push(structuredClone(c[name].value)), progress: () => 0 }), * solution() {} }));
    const { controls } = session;
    controls.set(name, pressed);
    controls.set(name, free);
    steps(session, 2);
    expect(seen.splice(0)).toEqual([pressed, free]);
    controls.set(name, pressed);
    controls.set(name, free);
    controls.set(name, pressed); // pressed again: the release before it is over
    steps(session, 2);
    controls.set(name, free); // seen before: over at once
    session.step();
    expect(seen.splice(0)).toEqual([pressed, pressed, free]);
    controls.set(name, pressed);
    controls.set(name, free);
    controls.releaseAll();
    session.step();
    expect(seen).toEqual([free]);
  });
  test('a disabled control ignores presses but can be let go', () => {
    const { challenge } = buttons(false);
    const { controls } = play(challenge);
    controls.set('tap', true);
    expect(controls.get('tap').value).toBe(false);
    controls.set('hold', true);
    controls.set('pad', { x: 1, y: 1 });
    controls.set('stick', 0.5);
    for (const name of ['hold', 'pad', 'stick']) controls.get(name).enabled = false;
    controls.set('stick', 0.9);
    expect(controls.get('stick').value).toBe(0.5);
    controls.releaseAll();
    expect(controls.get('hold').value).toBe(false);
    expect(controls.get('pad').value).toEqual({ x: 0, y: 0 });
    expect(controls.get('stick').value).toBe(0);
  });

  test('values are clamped and rounded to the step', () => {
    const { controls } = play(buttons().challenge);
    controls.set('notch', 1.4);
    expect(controls.get('notch').value).toBe(1.5);
    controls.set('notch', 99);
    expect(controls.get('notch').value).toBe(2);
    controls.set('pad', { x: -7, y: 0.5 });
    expect(controls.get('pad').value).toEqual({ x: -1, y: 0.5 });
  });

  test('a solution holds a button for as many steps as it says', () => {
    const { seen, challenge } = buttons();
    const session = play(challenge);
    session.startSolution();
    steps(session, 40);
    expect(session.solving).toBe(false);
    expect(seen.filter((s) => s.tap).length).toBe(1);
    const runs = seen.map((s) => (s.hold ? '#' : '.')).join('').split('.').filter(Boolean).map((s) => s.length);
    expect(runs).toEqual([5, 1]); // 0.01 s and one step, at 0.002 s a step
    expect(seen.at(-1)!.pad).toBe(1);
  });
});

const crate = (mass: number) => defineChallenge({
  ...words,
  mjcf: bench(`<worldbody><body name="crate" pos="0 0 .1"><freejoint/><geom type="box" size=".1 .1 .1" mass="${mass}"/></body></worldbody>`),
  controls: { hand: { type: 'grab', label: 'Pull', bodies: { crate: 'Crate' }, maxForce: 30 } },
  start: ({ sim, hold }) => {
    const body = sim.body('crate'), held = hold(0.5);
    return { progress: () => held(body.pos.z > 0.4) };
  },
  * solution(s) {
    yield s.drag('hand', 'crate', [0.2, 0, 0.6], 1, [0, 0, 0.1]);
    yield s.wait(1);
    yield s.drop('hand');
  },
});

describe('grab', () => {
  test('never pulls harder than maxForce, not even across the room', () => {
    const session = play(crate(4)); // 39 N: too heavy for 30 N
    const { controls, sim } = session;
    controls.grab('hand', 'crate', { x: 0.1, y: 0.1, z: 0.1 }, { x: 0, y: 0, z: 50 });
    const { force } = controls.get('hand').value as { force: Vector3 };
    const applied = new Vector3();
    let most = 0;
    for (let i = 0; i < 1000; i++) {
      session.step();
      applied.fromArray(sim.data.xfrc_applied, 6 * sim.body('crate').id);
      expect(applied.distanceTo(force)).toBeLessThan(1e-12);
      most = Math.max(most, applied.length());
    }
    expect(most).toBeLessThanOrEqual(30 + 1e-9);
    expect(most).toBeGreaterThan(29);
  });

  test('brings a light body to the hand without wobbling, and letting go ends the force', () => {
    const session = play(crate(0.5));
    const { controls, sim } = session, body = sim.body('crate');
    controls.grab('hand', 'crate', { x: 0, y: 0, z: 0.1 }, { x: 0.3, y: 0, z: 0.6 });
    const { point } = controls.get('hand').value as { point: Vector3 };
    let highest = 0;
    for (let i = 0; i < 1500; i++) {
      session.step();
      highest = Math.max(highest, point.z);
    }
    expect(point.x).toBeCloseTo(0.3, 1);
    expect(point.z).toBeCloseTo(0.6 - 9.81 / 14 ** 2, 2); // it hangs from the spring: every body sags 5 cm
    expect(highest - point.z).toBeLessThan(0.02);
    controls.letGo('hand');
    session.step();
    expect([...sim.data.xfrc_applied].every((f) => f === 0)).toBe(true);
    steps(session, 1000);
    expect(body.pos.z).toBeCloseTo(0.1, 2);
  });

  /** What the physics steps see of the hand. */
  const watched = () => {
    const seen: (string | null)[] = [];
    const session = play(defineChallenge({ ...crate(1), start: ({ controls }) => ({ step: () => void seen.push(controls.hand.value.body), progress: () => 0 }) }));
    return { session, seen, controls: session.controls, press: () => session.controls.grab('hand', 'crate', { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0.1 }) };
  };
  test('a press and release between two physics steps still counts, for exactly one step', () => {
    const { session, seen, controls, press } = watched();
    for (let i = 0; i < 2; i++) {
      press();
      controls.letGo('hand');
      steps(session, 2);
    }
    press();
    steps(session, 2);
    controls.letGo('hand'); // seen before: over at once
    session.step();
    expect(seen).toEqual(['crate', null, 'crate', null, 'crate', 'crate', null]);
  });
  test('a new press between the same two steps is not ended by the release before it', () => {
    const { session, seen, controls, press } = watched();
    press();
    controls.letGo('hand');
    press();
    steps(session, 3);
    expect(seen).toEqual(['crate', 'crate', 'crate']);
  });
  test.each(['releaseAll', 'reset'] as const)('%s ends even a grab that no step has seen', (end) => {
    const { session, seen, controls, press } = watched();
    press();
    controls.letGo('hand');
    controls[end]();
    session.step();
    press();
    session.step();
    expect(seen).toEqual([null, 'crate']);
  });

  const bar = (joint: string) => defineChallenge({
    ...words,
    mjcf: bench(`<worldbody><body name="bar" pos="0 0 .5">${joint}<geom type="capsule" fromto="-.15 0 0 .15 0 0" size=".006" mass=".5"/></body></worldbody>`),
    controls: { hand: { type: 'grab', label: 'Pull', bodies: { bar: 'Bar' }, maxForce: 30 } },
    start: () => ({ progress: () => 0 }),
    * solution() {},
  });

  test.each([0, 0.05, 0.14])('a free bar held %d m from its middle comes to rest', (x) => {
    const { controls, sim } = play(bar('<freejoint/>')), { spin } = sim.body('bar');
    sim.data.qvel.set([3, 4, 5], 3);
    controls.grab('hand', 'bar', { x, y: 0, z: 0.006 }, { x: 0, y: 0, z: 0.6 });
    steps(open.at(-1)!, 2000);
    expect(sim.body('bar').spin).toBe(spin);
    expect(spin.length()).toBeLessThan(0.1);
  });

  test('a hinged bar gets the pull of the hand and nothing else', () => {
    const session = play(bar('<joint axis="0 1 0"/>')), { controls, sim } = session;
    controls.grab('hand', 'bar', { x: 0.1, y: 0, z: 0 }, { x: 0, y: 0, z: 0.9 });
    const { point, force } = controls.get('hand').value as { point: Vector3; force: Vector3 };
    const applied = new Vector3(), arm = new Vector3(), middle = new Vector3();
    for (let i = 0; i < 100; i++) {
      middle.fromArray(sim.data.xipos, 3 * sim.body('bar').id);
      session.step();
      applied.fromArray(sim.data.xfrc_applied, 6 * sim.body('bar').id + 3);
      expect(applied.distanceTo(arm.copy(point).sub(middle).cross(force))).toBeLessThan(1e-9);
    }
  });

  test('a solution drags through the same spring', () => {
    const session = play(crate(0.5));
    session.startSolution();
    steps(session, 1200);
    expect(session.state).toBe('passed');
    expect(session.assisted).toBe(true);
    expect(session.solving).toBe(false);
  });
});

/** An arm whose length and number of parts are design choices. */
const design = defineChallenge({
  ...words,
  mjcf: (c) => bench(`<worldbody>
    ${c.extra.value ? '<body name="extra" pos="0 1 1"/>' : ''}
    <body name="arm" pos="0 0 1"><joint name="hinge" axis="0 1 0"/><geom type="capsule" fromto="0 0 0 ${c.length.value} 0 0" size=".02" mass="1"/><site name="tip" pos="${c.length.value} 0 0"/></body>
    <body name="weight" pos="0 -.5 .05"><freejoint/><geom size=".05" mass=".2"/></body></worldbody>`),
  controls: {
    length: { type: 'slider', label: 'Length', min: 0.1, max: 0.5, value: 0.2, step: 0.1, rebuild: true },
    extra: { type: 'toggle', label: 'Extra', rebuild: true },
    push: { type: 'slider', label: 'Push', min: 0, max: 5, value: 1 },
    hand: { type: 'grab', label: 'Pull', bodies: { weight: 'Weight' }, maxForce: 10 },
  },
  start: ({ sim, rng }) => {
    const tip = sim.site('tip'), hinge = sim.joint('hinge');
    hinge.pos = rng.range(-1, 1);
    return { tip, progress: () => 0 };
  },
  * solution(s) {
    yield s.set('length', 0.5, 0.05);
    yield s.wait(0.1);
    if (Math.abs(s.run.tip.pos.distanceTo(s.sim.body('arm').pos) - 0.5) > 1e-9) throw new Error('`run` is not the current attempt');
    yield s.set('push', 3);
  },
});

describe('rebuild controls', () => {
  test('recompile once per change, restart, and keep handles valid', () => {
    let starts = 0;
    const session = play(design, { onStart: () => starts++ });
    const { sim, controls } = session;
    expect(starts).toBe(1);
    const tip = sim.site('tip'), arm = sim.body('arm'), weight = sim.body('weight');
    const angle = sim.joint('hinge').pos;
    steps(session, 100);
    controls.set('push', 4);
    session.step();
    expect(starts).toBe(1);
    controls.grab('hand', 'weight', { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    controls.set('length', 0.4);
    controls.set('extra', true);
    session.step();
    expect(starts).toBe(2);
    expect(sim.time).toBeCloseTo(sim.dt, 12);
    expect(sim.body('arm')).toBe(arm);
    expect(tip.pos.distanceTo(arm.pos)).toBeCloseTo(0.4, 9);
    expect(weight.pos.z).toBeCloseTo(0.05, 6);
    expect(weight.mass).toBeCloseTo(0.2, 9);
    expect(sim.joint('hinge').pos).toBeCloseTo(angle, 3); // the same seed gives the same start
    expect((controls.get('hand').value as { body: string | null }).body).toBeNull();
    expect(controls.get('push').value).toBe(4); // other settings stay
    controls.set('length', 0.4);
    session.step();
    expect(starts).toBe(2);
    session.reset();
    expect(tip.pos.distanceTo(arm.pos)).toBeCloseTo(0.2, 9);
  });

  test('a solution plays on through a rebuild', () => {
    const session = play(design);
    session.startSolution();
    steps(session, 200);
    expect(session.solving).toBe(false);
    expect(session.controls.get('length').value).toBeCloseTo(0.5, 12);
    expect(session.controls.get('push').value).toBe(3);
  });
});

const outcome = (progress: Run['progress'], step?: () => void) => defineChallenge({
  ...words, mjcf: bench(''), controls: {}, start: () => ({ step, progress }), * solution(s) { yield s.until(() => false, 0.1); },
});

describe('attempts', () => {
  test('pass once, and a failed attempt cannot pass', () => {
    const log: string[] = [];
    const events: SessionEvents = { onPass: (assisted) => log.push(`pass ${assisted}`), onFail: (why) => log.push(why) };
    steps(play(outcome(() => 5), events), 3);
    const failing = play(defineChallenge({
      ...words, mjcf: bench(''), controls: {},
      start: ({ fail }) => ({ step: () => fail('Too slow'), progress: () => 1 }),
      * solution() {},
    }), events);
    steps(failing, 3);
    expect(log).toEqual(['pass false', 'Too slow']);
    expect(failing.state).toBe('failed');
    failing.reset();
    expect(failing.state).toBe('playing');
  });

  test('every try has its own luck, the solution always that of the first', () => {
    const seen: number[] = [];
    const session = play(defineChallenge({
      ...words, mjcf: bench(''), controls: {},
      start: ({ rng }) => (seen.push(rng.next()), { progress: () => 0 }),
      * solution(s) { yield s.wait(1); },
    }));
    session.reset();
    session.startSolution();
    session.reset();
    const [first, second, solution, third] = seen;
    expect(new Set([first, second, third]).size).toBe(3);
    expect(solution).toBe(first);
  });

  test('NaN progress, a stuck solution and a blow-up are errors, not silence', () => {
    expect(() => play(outcome(() => NaN)).step()).toThrow(/NaN/);
    const stuck = play(outcome(() => 0));
    stuck.startSolution();
    expect(() => steps(stuck, 100)).toThrow(/waited 0.1 s for: \(\) => false/);
    const wild = play(crate(1));
    wild.sim.data.qvel[0] = NaN;
    expect(() => wild.step(), 'in the very first step').toThrow(/blew up/);
    wild.reset();
    steps(wild, 10);
    wild.sim.data.qvel[0] = NaN;
    expect(() => wild.step()).toThrow(/blew up/);
  });

  test('a meter stays full while held, and starts again for the next round when asked to', () => {
    const seen: [number, number][] = [];
    const session = new Session(mj, defineChallenge({ ...words, mjcf: bench(''), controls: {}, start: ({ sim, hold }) => {
      const stays = hold(2.5 * sim.dt), again = hold(2.5 * sim.dt, { again: true });
      return { step: () => { seen.push([stays(true), again(true)]); }, progress: () => 0 };
    }, * solution() {} }));
    for (let i = 0; i < 6; i++) session.step();
    session.dispose();
    expect(seen.map(([stays]) => stays === 1)).toEqual([false, false, true, true, true, true]);
    expect(seen.map(([, again]) => again === 1)).toEqual([false, false, true, false, false, false]);
    expect(seen[3][1]).toBe(0);
  });

  test('what a challenge says in `start` waits for the first step, on every try', () => {
    const heard: string[] = [];
    let session: Session | undefined;
    const talks = defineChallenge({ ...words, mjcf: bench(''), controls: {}, start: ({ tell, sfx }) => { tell('Hello'); sfx('ding'); return { step: () => tell('step'), progress: () => 0 }; }, * solution() {} });
    session = play(talks, { onTell: (text) => heard.push(`${session!.state}: ${text}`), onSfx: (name) => heard.push(name) });
    expect(heard).toEqual([]);
    session.step();
    session.step();
    expect(heard).toEqual(['playing: Hello', 'ding', 'playing: step', 'playing: step']);
    session.reset();
    session.reset(); // the message of an attempt that nobody saw is dropped
    heard.length = 0;
    session.step();
    expect(heard).toEqual(['playing: Hello', 'ding', 'playing: step']);
  });

  test('a start that throws leaves nothing behind', () => {
    const before = live.objects;
    const broken = defineChallenge({ ...words, mjcf: bench(''), controls: {}, start: ({ sim }) => { sim.body('nope'); return { progress: () => 0 }; }, * solution() {} });
    expect(() => new Session(mj, broken)).toThrow(/nope/);
    expect(live.objects).toBe(before);
  });

  test('stopping the solution hands the controls back at rest', () => {
    let ended = 0;
    const session = play(crate(0.5), { onSolutionEnd: () => ended++ });
    session.startSolution();
    steps(session, 200);
    session.stopSolution();
    expect(ended).toBe(1);
    expect(session.assisted).toBe(true);
    expect((session.controls.get('hand').value as { body: string | null }).body).toBeNull();
  });
});

test('replay is deterministic: two solution runs end bit-identical', () => {
  const a = play(crate(0.5)), b = play(crate(0.5));
  a.controls.grab('hand', 'crate', { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 });
  steps(a, 333); // a messy first attempt must not leak into the next one
  for (const session of [a, b]) {
    session.startSolution();
    steps(session, 900);
  }
  expect([...a.sim.data.qpos, ...a.sim.data.qvel]).toEqual([...b.sim.data.qpos, ...b.sim.data.qvel]);
  expect(a.progress).toBe(b.progress);
});

test('files reach the MJCF, as text and as inlined binary', async () => {
  const obj = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4\n';
  const challenge = defineChallenge({
    ...words,
    files: { 'a.obj': async () => ({ default: obj }), 'b.obj': async () => ({ default: `data:model/obj;base64,${btoa(obj)}` }) },
    mjcf: bench('<asset><mesh file="a.obj"/><mesh file="b.obj"/></asset><worldbody><geom type="mesh" mesh="a"/><geom type="mesh" mesh="b"/></worldbody>'),
    controls: {},
    start: () => ({ progress: () => 0 }),
    * solution() {},
  });
  const session = new Session(mj, challenge, await loadFiles(challenge));
  open.push(session);
  expect([...session.sim.model.mesh_vertnum]).toEqual([4, 4]);
});

test('a plot keeps 60 samples a second and scrolls', () => {
  const session = play(outcome(() => 0)), plot = session.hud.plot({ label: 'x', min: 0, max: 1, seconds: 2, lines: [{ label: 'a', color: 'force' }, { label: 'b', color: 'torque' }] });
  for (let i = 0; i < 500; i++) plot.push(i, -i);
  expect(Math.abs(plot.count - 60)).toBeLessThanOrEqual(1);
  for (let i = 500; i < 2000; i++) plot.push(i, -i);
  expect(plot.count).toBe(120);
  const newest = plot.data[0][(plot.head + plot.capacity - 1) % plot.capacity], oldest = plot.data[0][plot.head];
  expect(newest).toBeGreaterThan(1985);
  expect(newest - oldest).toBeCloseTo(119 * (1 / 60 / 0.002), -1);
  expect(plot.data[1][0]).toBe(-plot.data[0][0]);
});

test('plot marks keep their colour, and old ones make room', () => {
  const session = play(outcome(() => 0)), plot = session.hud.plot({ label: 'x', min: 0, max: 1, lines: [{ label: 'a', color: 'force' }] });
  for (let i = 0; i < 70; i++) {
    for (let k = 0; k < 10; k++) plot.push(0);
    plot.mark(i === 69 ? undefined : i % 2 ? 'goal' : 'danger');
  }
  const newest = plot.marks.indexOf(Math.max(...plot.marks));
  expect(plot.markColors[newest], 'a plain mark in a used place').toBeUndefined();
  expect(plot.markColors[newest - 1]).toBe('danger');
  expect(plot.markColors[newest - 2]).toBe('goal');
  expect(plot.marks.length).toBe(plot.markColors.length);
});
