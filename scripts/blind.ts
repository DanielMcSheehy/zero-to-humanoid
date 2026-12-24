/**
 * Can somebody win without looking? Plays a challenge with blind strategies made from its controls, and counts the wins.
 *
 *   npm run blind -- <challenge id | pack/id | pack> ... [--seeds 3] [--seconds 90]
 *
 * There is no browser and nothing to fail: what a win means is for the author to judge.
 * Every run lasts 90 s of game time and tries again after a fail, each time with other random numbers.
 */
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createServer } from 'vite';
import type { ControlSpec, ControlSpecs, GrabState } from '../src/core/controls.ts';
import type { Session } from '../src/core/session.ts';

const USAGE = 'npm run blind -- <challenge id | pack/id | pack> ... [--seeds 3] [--seconds 90]';
const FRAME = 1 / 60, MOST_SETTINGS = 27, MOST_CORNERS = 8;
/** Seconds between two presses of a button that is only tapped. */
const TAP_EVERY = 2;
/** Seconds on and off. */
const RHYTHMS = [[0.15, 0.15], [0.5, 0.5], [1, 1], [2, 2], [0.3, 1.2], [1.2, 0.3], [3, 1]] as const;
const PACES = [['slow', [0.5, 4]], ['quick', [0.05, 1.5]], ['frantic', [0.03, 0.25]]] as const;

type Load = <T>(path: string) => Promise<T>;
type Player = (t: number) => void;
interface Strategy { group: string; name: string; make(session: Session, seed: number): Player }
interface Job { strategy: number; seed: number }
/** `at` is the game time of the win. */
interface Result extends Job { at?: number; best: number; tries: number; crash?: string }

// What can be set

/** One thing that can be set: a slider, a direction of a stick, a switch. */
interface Axis {
  control: string;
  part: string;
  start: unknown;
  /** Only the ends of a range, or every choice there is. */
  ends: readonly unknown[];
  /** Evenly spaced values, or every choice there is. */
  values(count: number): readonly unknown[];
  /** Can be pressed and let go in a rhythm. */
  press: boolean;
  /** Can go to and fro without starting the attempt again. */
  swings: boolean;
}
const PULLS = { left: [-0.3, 0, 0], right: [0.3, 0, 0], away: [0, 0.3, 0], near: [0, -0.3, 0], up: [0, 0, 0.3] } as const;

function axesOf(specs: ControlSpecs): Axis[] {
  const range = (control: string, part: string, [min, max]: readonly [number, number], start: number, swings = true): Axis =>
    ({ control, part, start, ends: [min, max], values: (count) => Array.from({ length: count }, (_, i) => min + ((max - min) * i) / (count - 1)), press: false, swings });
  const choice = (control: string, all: readonly unknown[], start: unknown, press: boolean, swings: boolean): Axis => ({ control, part: '', start, ends: all, values: () => all, press, swings });
  return Object.entries(specs).flatMap(([name, spec]: [string, ControlSpec]): Axis[] => {
    switch (spec.type) {
      case 'slider': return [range(name, '', [spec.min, spec.max], spec.value, !spec.rebuild)];
      case 'hold': return [choice(name, [false, true], false, true, false)];
      case 'toggle': return [choice(name, [false, true], spec.value ?? false, !spec.rebuild, false)];
      case 'choice': return [choice(name, Object.keys(spec.options), spec.value, false, !spec.rebuild)];
      case 'pad': return [range(name, 'x', [-1, 1], 0), range(name, 'y', [-1, 1], 0)];
      case 'handle': return (['x', 'y', 'z'] as const).flatMap((axis, i) => (spec[axis] ? [range(name, axis, spec[axis], spec.at[i])] : []));
      case 'grab': return [choice(name, ['', ...Object.keys(spec.bodies).flatMap((body) => (spec.tap ? [body] : Object.keys(PULLS).map((way) => `${body} ${way}`)))], '', false, true)];
      case 'tap': return [];
    }
  });
}

/** One value for every axis. */
type Setting = readonly unknown[];

const show = (value: unknown) => (typeof value === 'number' ? String(+value.toPrecision(3)) : value === true ? 'on' : value === false ? 'off' : value === '' ? 'none' : String(value));
const nameOf = (axes: readonly Axis[], setting: Setting) => axes.map(({ control, part }, i) => `${control}${part && `.${part}`}=${show(setting[i])}`).join(', ');

/** Puts every control where the setting wants it. Doing it again changes nothing, so it also works after a control was locked. */
function apply(session: Session, axes: readonly Axis[], setting: Setting, t: number): void {
  const { controls } = session, points = new Map<string, Record<string, number>>();
  axes.forEach(({ control, part }, i) => {
    const { spec, value } = controls.get(control), to = setting[i];
    if (spec.type === 'grab') pull(session, control, String(to), t);
    else if (part === '') {
      if (value !== to) controls.set(control, to);
    } else {
      const now = value as Record<string, number>;
      if (!points.has(control)) points.set(control, { x: now.x, y: now.y, z: now.z });
      points.get(control)![part] = to as number;
    }
  });
  for (const [control, point] of points) controls.set(control, point);
}
/** Pulls steadily in one direction, or touches again and again when a touch is all that counts. */
function pull({ controls, sim }: Session, control: string, to: string, t: number): void {
  const { spec, value } = controls.get(control), grip = value as GrabState, [body, way] = to.split(' ');
  if (spec.type !== 'grab') return;
  if (grip.body !== null && (grip.body !== body || (spec.tap && t % TAP_EVERY > 0.2))) controls.letGo(control);
  if (!body || (spec.tap && t % TAP_EVERY > 0.2)) return;
  const { x, y, z } = sim.body(body).pos, [dx, dy, dz] = PULLS[way as keyof typeof PULLS] ?? [0, 0, 0], target = { x: x + dx, y: y + dy, z: z + dz };
  if (grip.body === null) controls.grab(control, body, { x: 0, y: 0, z: 0 }, target);
  else controls.moveGrab(control, target);
}

// Strategies

const product = (lists: readonly (readonly unknown[])[]) => lists.reduce<unknown[][]>((all, list) => all.flatMap((row) => list.map((x) => [...row, x])), [[]]);
/** Rows of a large product, far apart from each other, without building the whole of it. */
function some(lists: readonly (readonly unknown[])[], most: number): unknown[][] {
  const size = lists.reduce((n, list) => n * list.length, 1);
  if (size <= most) return product(lists);
  return Array.from({ length: most }, (_, k) => {
    let left = Math.round((k * (size - 1)) / (most - 1));
    return lists.map((list) => {
      const x = list[left % list.length];
      left = Math.floor(left / list.length);
      return x;
    });
  });
}

function strategiesFor(specs: ControlSpecs, Monkey: typeof import('../tests/monkey.ts').Monkey): Strategy[] {
  const axes = axesOf(specs), taps = Object.keys(specs).filter((name) => specs[name].type === 'tap'), all: Strategy[] = [], names = new Set<string>();
  const add = (group: string, name: string, make: Strategy['make']) => {
    if (names.has(name)) return;
    names.add(name);
    all.push({ group, name, make });
  };
  const start = axes.map((a) => a.start), pressed = axes.map((a) => (a.press ? true : a.start)), last = (a: Axis) => a.ends[a.ends.length - 1];
  const tapped = taps.length > 0 ? `, ${taps.join(' and ')} every ${TAP_EVERY} s` : '';
  /** Presses the buttons that only know a tap, once each time `beat` goes up. */
  const tapper = (session: Session, only = taps) => {
    let was = -1;
    return (beat: number) => {
      if (beat !== was) for (const name of only) session.controls.set(name, true);
      was = beat;
    };
  };
  const constant = (group: string, setting: Setting) => add(group, (nameOf(axes, setting) || 'taps') + tapped, (session) => {
    const tap = tapper(session);
    return (t) => {
      apply(session, axes, setting, t);
      tap(Math.floor(t / TAP_EVERY));
    };
  });

  add('nothing', 'hands off', () => () => {});
  constant('everything held', pressed);
  constant('everything held', axes.map((a) => (a.press ? true : last(a))));
  constant('everything held', axes.map((a) => (a.press ? true : a.ends[0])));
  for (const setting of some(axes.map((a) => a.ends), MOST_CORNERS)) constant('extremes', setting);
  const count = [9, 5, 3, 2].find((n) => axes.reduce((size, a) => size * a.values(n).length, 1) <= MOST_SETTINGS) ?? 3;
  for (const setting of some(axes.map((a) => a.values(count)), MOST_SETTINGS)) constant('constant settings', setting);

  const presses = axes.flatMap((a, i) => (a.press ? [i] : [])), swings = axes.flatMap((a, i) => (a.swings ? [i] : [])), buttons = presses.length + taps.length;
  for (const [on, off] of RHYTHMS) {
    const beat = `${on} s on, ${off} s off`, down = (t: number) => t % (on + off) < on, round = (t: number) => Math.floor(t / (on + off));
    const press = (name: string, base: Setting) => add('steady rhythms', `${name}, ${beat}`, (session) => {
      const tap = tapper(session);
      return (t) => {
        apply(session, axes, base.map((v, i) => (axes[i].press ? down(t) : v)), t);
        tap(round(t));
      };
    });
    if (buttons > 0) press('all buttons', start);
    if (buttons > 0 && swings.length > 0) press('all buttons, the rest at its end', axes.map((a) => (a.swings ? last(a) : a.start)));
    if (buttons > 1) add('steady rhythms', `one button after another, ${beat}`, (session) => {
      const each = taps.map((name) => tapper(session, [name]));
      return (t) => {
        const turn = round(t) % buttons;
        apply(session, axes, start.map((v, i) => (axes[i].press ? presses[turn] === i && down(t) : v)), t);
        if (turn >= presses.length) each[turn - presses.length](round(t));
      };
    });
    if (swings.length > 0) add('steady rhythms', `to and fro, ${on} s and ${off} s${tapped}`, (session) => {
      const tap = tapper(session);
      return (t) => {
        const k = 2 * round(t) + (down(t) ? 1 : 0);
        apply(session, axes, axes.map((a) => (a.swings ? a.ends[k % a.ends.length] : a.press ? true : a.start)), t);
        tap(Math.floor(t / TAP_EVERY));
      };
    });
  }
  for (const [name, pace] of PACES) add('random input', name, (session, seed) => {
    const monkey = new Monkey(session, 100 + seed, pace);
    let now = 0; // its own clock: it plays on after a fail
    return () => monkey.act((now += FRAME));
  });
  return all;
}

// The workers play

async function open(): Promise<{ load: Load; close(): Promise<void> }> {
  const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error', appType: 'custom', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  return { load: (path) => server.ssrLoadModule(path) as Promise<never>, close: () => server.close() };
}
async function setUp(load: Load, id: string) {
  const { loadChallenge } = await load<typeof import('../src/packs/registry.ts')>('/src/packs/registry.ts');
  const { Monkey } = await load<typeof import('../tests/monkey.ts')>('/tests/monkey.ts'), challenge = await loadChallenge(id);
  return { challenge, strategies: strategiesFor(challenge.controls, Monkey) };
}

async function work({ id, seconds }: { id: string; seconds: number }): Promise<void> {
  const { load } = await open(), { challenge, strategies } = await setUp(load, id);
  const { Session, loadFiles } = await load<typeof import('../src/core/session.ts')>('/src/core/session.ts'), { loadMujoco } = await load<typeof import('../src/core/mujoco.ts')>('/src/core/mujoco.ts');
  const mj = await loadMujoco(), files = await loadFiles(challenge);
  const play = ({ strategy, seed }: Job): Result => {
    const session = new Session(mj, challenge, files), result: Result = { strategy, seed, best: 0, tries: 1 };
    try {
      if (seed > 0) {
        Object.assign(session, { tries: 1000 * seed }); // private: the random numbers of a player who has tried this often
        session.reset();
      }
      let act = strategies[strategy].make(session, seed), t = 0, began = 0, next = 0;
      const random = strategies[strategy].group === 'random input';
      while (t < seconds) {
        if (t >= next) {
          next += FRAME;
          if (session.state === 'failed') {
            session.reset();
            result.tries++;
            began = t;
            if (!random) act = strategies[strategy].make(session, seed);
          }
          act(t - began);
          session.frame();
        }
        session.step();
        t += session.sim.dt;
        result.best = Math.max(result.best, session.progress);
        if (session.state === 'passed') return { ...result, at: t };
      }
      return result;
    } catch (error) {
      return { ...result, crash: (error as Error).message };
    } finally {
      session.dispose();
    }
  };
  parentPort!.on('message', (job: Job) => parentPort!.postMessage(play(job)));
  parentPort!.postMessage('ready');
}

// The main thread hands out the runs and counts

async function runAll(id: string, jobs: Job[], seconds: number): Promise<Result[]> {
  const results: Result[] = [], many = jobs.length, queue = [...jobs], loud = process.stderr.isTTY;
  await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, availableParallelism() - 1)) }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { id, seconds } });
    worker.on('error', fail);
    worker.on('message', (message: Result | 'ready') => {
      if (message !== 'ready') results.push(message);
      if (loud) process.stderr.write(`\r${id}: ${results.length} of ${many} runs `);
      const job = queue.shift();
      if (job) worker.postMessage(job);
      else void worker.terminate().then(() => done());
    });
  })));
  if (loud) process.stderr.write('\r\x1b[K');
  return results;
}

function report(name: string, strategies: Strategy[], results: Result[], seconds: number, took: number): void {
  const wins = (list: Result[]) => list.filter((r) => r.at !== undefined), row = (...cells: (string | number)[]) => console.log(`  ${String(cells[0]).padEnd(26)}${cells.slice(1).map((c) => String(c).padStart(10)).join('')}`);
  const line = (label: string, list: Result[]) => {
    const won = wins(list);
    row(label, list.length, won.length, won.length > 0 ? `${Math.min(...won.map((r) => r.at!)).toFixed(0)} s` : '-', `${Math.floor(100 * Math.max(...list.map((r) => r.best)))}%`, list.reduce((n, r) => n + r.tries, 0));
  };
  console.log(`\n${name}: ${results.length} runs of ${seconds} s, in ${took.toFixed(0)} s`);
  row('', 'runs', 'wins', 'first', 'furthest', 'tries');
  for (const group of new Set(strategies.map((s) => s.group))) {
    const members = strategies.flatMap((s, i) => (s.group === group ? [i] : []));
    line(`${group}${members.length > 1 ? ` (${members.length})` : ''}`, results.filter((r) => members.includes(r.strategy)));
  }
  const winners = strategies.map((s, i) => ({ s, runs: results.filter((r) => r.strategy === i) })).filter(({ runs }) => wins(runs).length > 0).sort((a, b) => wins(b.runs).length / b.runs.length - wins(a.runs).length / a.runs.length);
  if (winners.length > 0) console.log('  Won by:');
  for (const { s, runs } of winners.slice(0, 8)) console.log(`    ${wins(runs).length} of ${runs.length}  ${s.group === 'random input' ? `random, ${s.name}` : s.name}`);
  if (winners.length > 8) console.log(`    and ${winners.length - 8} more`);
  const crashes = results.filter((r) => r.crash);
  if (crashes.length > 0) console.log(`  ${crashes.length} runs crashed, such as "${strategies[crashes[0].strategy].name}": ${crashes[0].crash}`);
}

function options() {
  const stop = (message: string): never => {
    console.error(`${message}\n${USAGE}`);
    process.exit(2);
  };
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { seeds: { type: 'string', default: '3' }, seconds: { type: 'string', default: '90' } } }), seeds = Number(values.seeds), seconds = Number(values.seconds);
    if (positionals.length === 0) stop('Which challenge?');
    if (!Number.isInteger(seeds) || seeds < 1 || !(seconds > 0)) stop('--seeds needs a whole number from 1, and --seconds a number above 0.');
    return { seeds, seconds, wanted: positionals, stop };
  } catch (error) {
    return stop((error as Error).message);
  }
}

async function main(): Promise<void> {
  const { seeds, seconds, wanted, stop } = options(), { load, close } = await open();
  const { allEntries } = await load<typeof import('../src/packs/registry.ts')>('/src/packs/registry.ts'), fits = (word: string) => allEntries().filter(({ id, pack }) => [id, pack, `${pack}/${id}`].includes(word));
  const unknown = wanted.filter((word) => fits(word).length === 0);
  if (unknown.length > 0) stop(`No challenge or pack named ${unknown.join(', ')}.`);
  for (const { id, pack } of new Set(wanted.flatMap((word) => fits(word).map((e) => allEntries().findIndex((x) => x.id === e.id))).map((i) => allEntries()[i]))) {
    const { strategies } = await setUp(load, id), began = performance.now();
    // Random input differs from seed to seed, so it gets more of them.
    const jobs = strategies.flatMap(({ group }, strategy) => Array.from({ length: seeds * (group === 'random input' ? 4 : 1) }, (_, seed) => ({ strategy, seed })));
    report(`${pack}/${id}`, strategies, await runAll(id, jobs, seconds), seconds, (performance.now() - began) / 1000);
  }
  await close();
}

if (isMainThread) await main();
else await work(workerData as { id: string; seconds: number });
