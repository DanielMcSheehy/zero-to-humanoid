import { describe, test } from 'vitest';
import type { AnyChallenge } from '../src/core/challenge.ts';
import type { ControlSet, ControlSpec } from '../src/core/controls.ts';
import { live, loadMujoco } from '../src/core/mujoco.ts';
import { loadFiles, Session } from '../src/core/session.ts';
import type { Files } from '../src/core/session.ts';
import { extras } from '../src/curriculum/index.ts';
import { loadChallenge, loadExtra, loadLesson } from '../src/packs/loaders.ts';
import { allEntries, hasLesson, isBuilt } from '../src/packs/registry.ts';
import type { Entry } from '../src/packs/registry.ts';
import { checkFrames } from './lesson-frames.ts';
import { LiveCheck, checkLesson, checkTeaching } from './lesson-proof.ts';
import { Monkey } from './monkey.ts';

/**
 * The automated proof: what every challenge must do before a person plays it.
 * One challenge only: `npm run proof -- -t l1/torque`.
 * The four files proof-*.test.ts share the challenges out, so that they run in parallel.
 * PACKS="l1 l8a" keeps to those packs. SHARD=2/3 is the second of three machines.
 */
const IDLE = 20, MONKEY = 30, SEEDS = [1, 2, 3], SOLVE = 120, CYCLES = 40, WARM_UP = 10;
const FRAME = 1 / 60, SLOW_FRAME = 1 / 20, AFTER = 2;

const sources = import.meta.glob<string>('../src/packs/*/*.challenge.ts', { query: '?raw', import: 'default' });

const mj = await loadMujoco();
const failWith = (what: string, fix: string): never => { throw new Error(`${what}\nFix: ${fix}`); };

/** Plays for some simulated seconds the way the page does: fixed steps, and a frame now and then. */
class Player {
  readonly session: Session;
  steps = 0;
  private readonly frame: number;
  private nextFrame = 0;
  private time = 0;
  constructor(session: Session, frame = FRAME) {
    this.session = session;
    this.frame = frame;
  }
  /** Returns the seconds played when `until` came true, or undefined. */
  play(seconds: number, beforeFrame: () => void, until: () => boolean): number | undefined {
    const end = this.time + seconds;
    while (this.time < end) {
      if (this.time >= this.nextFrame) {
        this.nextFrame += this.frame;
        checkWarnings(this.session); // before the next input: a restart forgets them
        beforeFrame();
        this.session.frame();
      }
      this.session.step();
      this.steps++;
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

interface Input { step: number; repeat(controls: ControlSet): void }

/** Notes everything that is done to the controls from now on, and at which step. */
function record(player: Player): Input[] {
  const inputs: Input[] = [], { controls } = player.session;
  const watch = <K extends 'set' | 'grab' | 'moveGrab' | 'letGo'>(method: K) => {
    const real = controls[method] as (...args: unknown[]) => void;
    controls[method] = ((...args: unknown[]) => {
      const copy = structuredClone(args); // vectors are reused by the caller
      inputs.push({ step: player.steps, repeat: (other) => (other[method] as typeof real).apply(other, copy) });
      real.apply(controls, args);
    }) as ControlSet[K];
  };
  watch('set');
  watch('grab');
  watch('moveGrab');
  watch('letGo');
  return inputs;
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

const prove = (entries: Entry[]) => describe.each(entries.map((e) => ({ id: e.id, name: `${e.pack}/${e.id}` })))('$name', ({ id, name }) => {
  let challenge: AnyChallenge, files: Files;

  const enter = async () => {
    challenge ??= await loadChallenge(id);
    files ??= await loadFiles(challenge);
    try {
      // Listens like the page, which has no session yet while `start` runs for the first time.
      let session: Session | undefined;
      const heard = () => { if (!session) throw new Error('an event came before the page can show it'); };
      return (session = new Session(mj, challenge, files, { onTell: heard, onSfx: heard, onPass: heard, onFail: heard, onSolutionEnd: heard }));
    } catch (error) {
      return failWith(`${name} does not start: ${(error as Error).message}`, 'the MJCF or the `start` function.');
    }
  };
  /** Runs one attempt and names the challenge and the moment in every error. */
  const attempt = async <T>(what: string, body: (session: Session) => T): Promise<T> => {
    const session = await enter();
    try {
      return body(session);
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

  test('uses no random numbers but `rng`', async () => {
    if (/\bMath\.random\b/.test(await sources[`../src/packs/${name}.challenge.ts`]())) {
      failWith(`${name} uses Math.random, so its solution will not replay`, 'use the seeded `rng` that `start` and `mjcf` get.');
    }
  });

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

  test.runIf(hasLesson(id))('its lesson is short, moves, stays in the picture and adds up', async () => {
    const wrong = checkLesson((await loadLesson(id))!, mj);
    if (wrong.length > 0) failWith(`the lesson of ${name}:\n- ${wrong.join('\n- ')}`, `src/packs/${name}.lesson.ts, see docs/LESSONS.md. Look at it with \`npm run lessons -- ${id}\`.`);
  });

  test.runIf(hasLesson(id))('its lesson draws in every moment and at every stop of its knobs', async () => {
    const wrong = checkFrames((await loadLesson(id))!, mj);
    if (wrong.length > 0) failWith(`the lesson of ${name} stops or loses a part:\n- ${wrong.join('\n- ')}`, `src/packs/${name}.lesson.ts: draw a part only once it is large enough, and never divide by zero.`);
  });

  test('its solution passes, also without its script and at 20 frames a second', async () => {
    let inputs: Input[] = [], steps = 0;
    const lesson = await loadLesson(id), live = lesson && new LiveCheck(lesson);
    await attempt('solution', (session) => {
      session.startSolution();
      const player = new Player(session);
      inputs = record(player);
      let said = '';
      const over = () => session.state !== 'playing' || !session.solving;
      const seconds = player.play(SOLVE, () => {
        said = session.solver?.caption || said;
        live?.look(session);
      }, over);
      steps = player.steps;
      if (session.state === 'passed') return live?.won(session);
      const where = `progress ${session.progress.toFixed(2)}, last caption "${said}"`;
      if (session.state === 'failed') failWith(`the solution ran into fail() (${where})`, 'the solution script.');
      if (seconds === undefined) failWith(`not solved within ${SOLVE} simulated seconds (${where})`, 'make the solution shorter.');
      failWith(`the solution ended without passing (${where})`, 'the solution script; end with `s.until` or `s.wait` if the goal must be held.');
    });

    if (live && live.problems.size > 0) failWith(`the lesson of ${name} during the game:\n- ${[...live.problems].join('\n- ')}`, `\`live\` in the lesson and \`live(n)\` in the challenge.`);

    /** Does the same at the same steps, with no script. True when it passes at the same step again. */
    const replay = (frame: number) => attempt(`solution replayed at ${Math.round(1 / frame)} frames a second`, (session) => {
      const player = new Player(session, frame);
      let next = 0;
      const act = () => { while (inputs[next]?.step === player.steps) inputs[next++].repeat(session.controls); };
      act();
      player.play(SOLVE, () => {}, () => (act(), session.state !== 'playing' || player.steps === steps));
      if (session.state !== 'passed' || player.steps !== steps) return false;
      try {
        player.play(AFTER, () => {}, () => false);
      } catch (error) {
        failWith(`after the win: ${(error as Error).message}`, '`step` and `frame` go on after a pass, so nothing may run past the end of a list such as `balls[turn]`.');
      }
      return true;
    });
    if (await replay(SLOW_FRAME)) return;
    if (await replay(FRAME)) {
      failWith(`${name}: the solution passes at 60 frames a second, but the same inputs do not pass at the same moment at 20`, 'a rule depends on `frame`. Move everything that `step` or `progress` reads out of `frame` into `step`.');
    }
    failWith(`${name}: the inputs of the solution do not pass at the same moment without its script`, 'the script changes the game behind the back of the controls. It may read `s.run` and `s.sim`, but only `s.set`, `s.hold`, `s.tap` and `s.drag` may change things.');
  });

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

/** Lessons without a game: the same as for the others, except for what happens in the game. */
const proveExtras = (names: { id: string; name: string }[]) => describe.each(names)('$name', ({ id, name }) => {
  const check = async (what: string, look: typeof checkTeaching) => {
    const lesson = await loadExtra(id), wrong = look(lesson, mj);
    if (lesson.steps.some((s) => s.scene)) wrong.push('it has a 3D picture, but without a game there is no stage for it');
    if (wrong.length > 0) failWith(`the lesson ${name} ${what}:\n- ${wrong.join('\n- ')}`, `src/packs/${name}.lesson.ts, see docs/LESSONS.md. Look at it with \`npm run lessons -- ${id}\`.`);
  };
  test('is short, moves, stays in the picture and adds up', () => check('breaks a rule', checkTeaching));
  test('draws in every moment and at every stop of its knobs', () => check('stops or loses a part', checkFrames));
});

/** One of the four files' share of the challenges. */
export function provePart(part: number): void {
  const packs = (process.env.PACKS ?? '').split(' ').filter(Boolean), [shard, shards] = (process.env.SHARD ?? '1/1').split('/').map(Number);
  const asked = ({ pack }: { pack: string }) => packs.length === 0 || packs.includes(pack), share = (_: unknown, i: number) => i % (4 * shards) === 4 * (shard - 1) + part;
  const mine = allEntries().filter(asked).filter(share);
  const alone = extras.filter(asked).flatMap(({ pack, lessons }) => lessons.filter((l) => !isBuilt(l.id)).map(({ id }) => ({ id, name: `${pack}/${id}` }))).filter(share);
  if (mine.length > 0) prove(mine);
  if (alone.length > 0) proveExtras(alone);
  if (mine.length + alone.length === 0) test.skip('no challenge for this file', () => {});
}
