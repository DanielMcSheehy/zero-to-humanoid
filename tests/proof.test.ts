import { describe, expect, test } from 'vitest';
import type { AnyChallenge } from '../src/core/challenge.ts';
import type { ControlSet, ControlSpec, GrabState } from '../src/core/controls.ts';
import { live, loadMujoco } from '../src/core/mujoco.ts';
import { Rng } from '../src/core/rng.ts';
import { loadFiles, Session } from '../src/core/session.ts';
import type { Files } from '../src/core/session.ts';
import { lessonById, lessons, levels } from '../src/curriculum/index.ts';
import { allEntries, builtIds, isBuilt, loadChallenge } from '../src/packs/registry.ts';

/**
 * The automated proof: what every challenge must do before a person plays it.
 * One challenge only: `npx vitest run tests/proof.test.ts -t l1/torque`.
 */
const IDLE = 20, MONKEY = 30, SEEDS = [1, 2, 3], SOLVE = 120, CYCLES = 40, WARM_UP = 10;
const FRAME = 1 / 60;

const mj = await loadMujoco();
const failWith = (what: string, fix: string): never => { throw new Error(`${what}\nFix: ${fix}`); };

/** Plays for some simulated seconds the way the page does: fixed steps, 60 frames a second. */
class Player {
  readonly session: Session;
  private nextFrame = 0;
  private time = 0;
  constructor(session: Session) {
    this.session = session;
  }
  /** Returns the seconds played when `until` came true, or undefined. */
  play(seconds: number, beforeFrame: () => void, until: () => boolean): number | undefined {
    const end = this.time + seconds;
    while (this.time < end) {
      if (this.time >= this.nextFrame) {
        this.nextFrame += FRAME;
        checkWarnings(this.session); // before the next input: a restart forgets them
        beforeFrame();
        this.session.frame();
      }
      this.session.step();
      this.time += this.session.sim.dt;
      if (until()) return seconds - (end - this.time);
    }
    checkWarnings(this.session);
    return undefined;
  }
}

function checkWarnings(session: Session): void {
  const warnings = session.sim.warnings();
  if (warnings.length > 0) {
    failWith(`MuJoCo warned about ${warnings.join(', ')}`,
      'CONTACTFULL or CNSTRFULL: raise `memory` in bench(). BADCTRL: an actuator got NaN. INERTIA or BADQ...: the model is unstable, use a smaller timestep, more damping or softer contacts.');
  }
}

/** Presses everything at random, but only in ways the page allows too. */
class Monkey {
  private readonly rng: Rng;
  private readonly controls: ControlSet;
  private readonly session: Session;
  private readonly next = new Map<string, number>();
  constructor(session: Session, seed: number) {
    this.session = session;
    this.controls = session.controls;
    this.rng = new Rng(seed);
  }
  act(now: number): void {
    for (const [name, { spec }] of Object.entries(this.controls.live)) {
      if (now < (this.next.get(name) ?? 0)) {
        if (spec.type === 'grab') this.wave(name);
        continue;
      }
      // Design changes restart the attempt, so a wild monkey would never get anywhere.
      const rest = 'rebuild' in spec && spec.rebuild ? this.rng.range(3, 12) : this.rng.range(0.05, 1.5);
      this.next.set(name, now + rest);
      this.press(name, spec);
    }
  }
  private press(name: string, spec: ControlSpec): void {
    const { rng, controls } = this;
    switch (spec.type) {
      case 'slider': return controls.set(name, rng.next() < 0.3 ? rng.pick([spec.min, spec.max]) : rng.range(spec.min, spec.max));
      case 'hold':
      case 'toggle': return controls.set(name, rng.next() < 0.5);
      case 'tap': return controls.set(name, true);
      case 'choice': return controls.set(name, rng.pick(Object.keys(spec.options)));
      case 'pad': return controls.set(name, { x: rng.range(-1, 1), y: rng.range(-1, 1) });
      case 'handle': {
        const at = (axis: 'x' | 'y' | 'z', i: number) => (spec[axis] ? rng.range(...spec[axis]) : spec.at[i]);
        return controls.set(name, [at('x', 0), at('y', 1), at('z', 2)]);
      }
      case 'grab': {
        if (rng.next() < 0.3) return controls.letGo(name);
        const body = rng.pick(Object.keys(spec.bodies)), { pos } = this.session.sim.body(body);
        const local = { x: rng.range(-0.05, 0.05), y: rng.range(-0.05, 0.05), z: rng.range(-0.05, 0.05) };
        controls.grab(name, body, local, pos);
        this.wave(name);
      }
    }
  }
  /** Moves the hand up to 2 cm a frame: 1.2 m/s. */
  private wave(name: string): void {
    const { body, target } = this.controls.get(name).value as GrabState, { rng } = this;
    if (body) this.controls.moveGrab(name, { x: target.x + rng.range(-0.02, 0.02), y: target.y + rng.range(-0.02, 0.02), z: target.z + rng.range(-0.02, 0.025) });
  }
}

const LIMITS = { hook: 70, goal: 80, why: 130, simplified: 160, label: 24 };
const HINT = 90;

function checkWords(challenge: AnyChallenge): string[] {
  const wrong: string[] = [];
  const check = (what: string, text: unknown, limit: number) => {
    if (typeof text !== 'string' || text.trim() === '') wrong.push(`${what} is missing`);
    else if (text.includes('\n')) wrong.push(`${what} must be one line`);
    else if (text.length > limit) wrong.push(`${what} has ${text.length} characters, the limit is ${limit}`);
  };
  check('hook', challenge.hook, LIMITS.hook);
  check('goal', challenge.goal, LIMITS.goal);
  check('why', challenge.why, LIMITS.why);
  if (challenge.simplified !== undefined) check('simplified', challenge.simplified, LIMITS.simplified);
  const hints = challenge.hints as readonly unknown[];
  if (hints.length < 1 || hints.length > 3) wrong.push(`there are ${hints.length} hints, there must be 1 to 3`);
  hints.forEach((hint, i) => check(`hint ${i + 1}`, hint, HINT));
  const specs = Object.entries(challenge.controls as Record<string, ControlSpec>);
  if (specs.length === 0) wrong.push('there are no controls, so nothing to play with');
  for (const [name, spec] of specs) {
    check(`the label of control "${name}"`, spec.label, LIMITS.label);
    if (spec.type === 'slider' && !(spec.min < spec.max && spec.value >= spec.min && spec.value <= spec.max)) wrong.push(`slider "${name}" needs min < max and a start value between them`);
    if (spec.type === 'choice' && !(spec.value in spec.options)) wrong.push(`choice "${name}" starts with "${spec.value}", which is not an option`);
    if (spec.type === 'handle') {
      if (!spec.x && !spec.y && !spec.z) wrong.push(`handle "${name}" needs a range for x, y or z, or it cannot move`);
      (['x', 'y', 'z'] as const).forEach((axis, i) => {
        const range = spec[axis];
        if (range && !(range[0] < range[1] && spec.at[i] >= range[0] && spec.at[i] <= range[1])) wrong.push(`handle "${name}" starts outside its ${axis} range`);
      });
    }
    if (spec.type === 'grab' && !(spec.maxForce > 0 && Object.keys(spec.bodies).length > 0)) wrong.push(`grab "${name}" needs bodies and a maxForce above 0`);
  }
  return wrong;
}

test('the curriculum has 9 levels and 179 challenges with unique ids', () => {
  expect(levels.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(lessons.length).toBe(179);
  expect(lessonById.size, 'an id appears twice in docs/CURRICULUM.md').toBe(179);
  for (const l of lessons) expect(l.name && l.lesson && l.section.pack, `${l.id} has a name, a lesson and a pack`).toBeTruthy();
});

test('every challenge file sits in the folder of its curriculum section', () => {
  const wrong = allEntries().filter((e) => !e.lab && lessonById.get(e.id)?.section.pack !== e.pack).map((e) => {
    const pack = lessonById.get(e.id)?.section.pack;
    return `src/packs/${e.pack}/${e.id}.challenge.ts: ${pack ? `move it to src/packs/${pack}/` : 'no such id in docs/CURRICULUM.md; the file name must be the id'}`;
  });
  expect(wrong).toEqual([]);
  const clash = allEntries().filter((e) => e.lab && lessonById.has(e.id)).map((e) => e.id);
  expect(clash, 'lab examples must not take the id of a real challenge').toEqual([]);
});

test('the registry knows menu challenges from lab examples', async () => {
  expect(isBuilt('showcase')).toBe(true);
  expect(isBuilt('no-such-thing')).toBe(false);
  expect(builtIds()).not.toContain('showcase');
  await expect(loadChallenge('no-such-thing')).rejects.toThrow(/no-such-thing/);
});

describe.each(allEntries().map((e) => ({ ...e, name: `${e.pack}/${e.id}` })))('$name', ({ id, name }) => {
  let challenge: AnyChallenge, files: Files;

  const enter = async () => {
    challenge ??= await loadChallenge(id);
    files ??= await loadFiles(challenge);
    try {
      return new Session(mj, challenge, files);
    } catch (error) {
      return failWith(`${name} does not start: ${(error as Error).message}`, 'the MJCF or the `start` function.');
    }
  };
  /** Runs one attempt and names the challenge and the moment in every error. */
  const attempt = async (what: string, body: (session: Session) => void) => {
    const session = await enter();
    try {
      body(session);
    } catch (error) {
      throw new Error(`${name}, ${what}, at ${session.sim.time.toFixed(2)} s: ${(error as Error).message}`, { cause: error });
    } finally {
      session.dispose();
    }
  };

  test('has complete and short texts, and sound controls', async () => {
    const wrong = checkWords((await enterOnly()).challenge);
    if (wrong.length > 0) failWith(`${name}:\n- ${wrong.join('\n- ')}`, 'the fields at the top of the challenge file.');
  });
  const enterOnly = async () => ({ challenge: (challenge ??= await loadChallenge(id)) });

  test(`does not pass when nobody plays for ${IDLE} s`, () => attempt('left alone', (session) => {
    const passed = new Player(session).play(IDLE, () => {}, () => session.state === 'passed');
    if (passed !== undefined) failWith(`passed by itself after ${passed.toFixed(1)} s`, '`progress` must need something the player does.');
  }));

  test.each(SEEDS)(`does not pass by random input for ${MONKEY} s (seed %i)`, (seed) => attempt(`random input, seed ${seed}`, (session) => {
    const monkey = new Monkey(session, seed);
    let now = 0;
    const passed = new Player(session).play(MONKEY, () => {
      if (session.state === 'failed') session.reset(); // "Try again"
      monkey.act(now);
      now += FRAME;
    }, () => session.state === 'passed');
    if (passed !== undefined) failWith(`random input passed it after ${passed.toFixed(1)} s`, 'ask for the state to be held longer (`hold`), or make the goal narrower.');
  }));

  test('its solution passes', () => attempt('solution', (session) => {
    session.startSolution();
    let said = '';
    const over = () => session.state !== 'playing' || !session.solving;
    const seconds = new Player(session).play(SOLVE, () => { said = session.solver?.caption || said; }, over);
    if (session.state === 'passed') return;
    const where = `progress ${session.progress.toFixed(2)}, last caption "${said}"`;
    if (session.state === 'failed') failWith(`the solution ran into fail() (${where})`, 'the solution script.');
    if (seconds === undefined) failWith(`not solved within ${SOLVE} simulated seconds (${where})`, 'make the solution shorter.');
    failWith(`the solution ended without passing (${where})`, 'the solution script; end with `s.until` or `s.wait` if the goal must be held.');
  }));

  test(`frees everything after ${CYCLES} visits`, async () => {
    const before = live.objects;
    let memory = 0;
    for (let i = 0; i < CYCLES; i++) {
      const session = await enter();
      for (let k = 0; k < 5; k++) session.step();
      session.frame();
      session.reset();
      session.step();
      session.frame();
      if (i === WARM_UP) memory = session.sim.data.xpos.buffer.byteLength;
      if (i > WARM_UP && session.sim.data.xpos.buffer.byteLength > memory) {
        failWith(`${name}: WASM memory still grows after ${i} visits`, 'delete every MuJoCo object you create yourself (`new mj.DoubleBuffer`, `rawData.contact`).');
      }
      session.dispose();
    }
    if (live.objects !== before) failWith(`${name} leaves ${live.objects - before} MuJoCo objects behind`, 'free what `start` creates with `own`.');
  });
});
