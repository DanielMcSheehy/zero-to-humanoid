/**
 * Measures what every challenge costs in Chrome, worst first.
 *
 *   npm run perf -- [challenge id | pack ...] [--out file.json] [--seconds 4] [--throttle 4] [--mouse] [--port 5233]
 *
 * It plays the solution fast to find its most expensive seconds, then plays those in real time.
 * Times are CPU time of the main thread at full speed, multiplied by `throttle`: a laptop so many times slower.
 * Other programs hardly change them. "Per frame" means one sixtieth of a second of play, however fast this screen is.
 * "slowed" is the same with Chrome's own CPU throttling, for the expensive ones. On a busy machine that reads too high,
 * up to twice, because Chrome also stretches the time in which other programs ran.
 * With --mouse the mouse moves over the scene meanwhile, so the page keeps looking for what is under it.
 * A challenge that costs too much is measured three times and keeps its cheapest result.
 * All challenges run in one page, so whatever one of them leaves behind adds up in the last columns.
 * Graphics cards differ too much to time: judge them by draw calls and triangles (shadows included) and by pixel ratio.
 */
import { readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { Browser, CDPSession, Page } from 'puppeteer-core';
import { build, preview } from 'vite';
import { launch } from './chrome.ts';

const FRAME_MS = 1000 / 60;
/** A laptop with a 1920x1080 screen at 125 %. */
const SCREEN = { width: 1536, height: 864, deviceScaleFactor: 1.25 };
const LONGEST_S = 180, BUCKET_S = 0.5, AFTER_PASS_S = 1;

interface Renderer {
  info: { autoReset: boolean; reset(): void; render: { calls: number; triangles: number }; memory: { geometries: number; textures: number }; programs: unknown[] };
  getPixelRatio(): number;
}
interface Session { step(): void; frame(): void; state: string; solving: boolean; sim: { dt: number } }
interface Stage { render(): void; renderer: Renderer }
declare const window: {
  zth?: { session: Session; stage: Stage };
  perf: {
    wasm?: WebAssembly.Memory;
    stage?: Stage;
    seconds: number;
    step: (() => void) | undefined;
    marking: boolean;
    openedMs: number;
    open(id: string): Promise<string>;
    solve(): void;
    skip(until: number): void;
  };
} & typeof globalThis;

interface Cost { frame: number; p95: number; step: number; sync: number; render: number; other: number }
interface Left { geometries: number; textures: number; programs: number; wasmMB: number; heapMB: number; nodes: number; listeners: number }
interface Row extends Cost {
  id: string; pack: string; from: number; calls: number; triangles: number; ratio: number; openMs: number; slowed?: number;
  state: string; errors: string[]; left: Left;
}

const root = fileURLToPath(new URL('..', import.meta.url));
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: 'string' }, seconds: { type: 'string', default: '4' }, throttle: { type: 'string', default: '4' }, mouse: { type: 'boolean' }, port: { type: 'string', default: '5233' } },
});
const seconds = Number(values.seconds), throttle = Number(values.throttle);

const all = readdirSync(join(root, 'src/packs'), { recursive: true, encoding: 'utf8' })
  .filter((file) => /^[^_].*\.challenge\.ts$/.test(file))
  .map((file) => { const [pack, name] = file.split(/[\\/]/); return { pack, id: name.replace('.challenge.ts', '') }; })
  .sort((a, b) => a.pack.localeCompare(b.pack) || a.id.localeCompare(b.id));
const chosen = positionals.length === 0 ? all : all.filter(({ id, pack }) => positionals.includes(id) || positionals.includes(pack));
if (chosen.length === 0) { console.error(`No such challenge or pack: ${positionals.join(', ')}`); process.exit(2); }

/** Runs in the page before anything else. */
function instrument(): void {
  // No reward screens on the way: every level already gave its reward.
  localStorage.setItem('zero-to-humanoid', JSON.stringify({ version: 1, passed: {}, rewarded: [1, 2, 3, 4, 5, 6, 7, 8, 9], lessons: false }));
  const raf = requestAnimationFrame.bind(window), { instantiate, instantiateStreaming } = WebAssembly;
  const perf: typeof window.perf = window.perf = {
    seconds: 0, step: undefined, marking: false, openedMs: 0,
    async open(id) {
      const { dataset } = document.documentElement, start = performance.now();
      const link = document.querySelector<HTMLElement>(`a[href="#/play/${id}"]`);
      if (link) link.click(); else location.hash = `#/play/${id}`;
      await new Promise<void>((done) => {
        const stop = () => { watcher.disconnect(); clearTimeout(timer); done(); };
        const watcher = new MutationObserver(() => { if (dataset.ready === 'play' || dataset.ready === 'notice') stop(); });
        watcher.observe(document.documentElement, { attributes: true });
        const timer = setTimeout(stop, 60_000);
      });
      perf.openedMs = performance.now() - start;
      const { zth } = window;
      if (!zth) return `did not open: ${document.body.innerText.slice(0, 200)}`;
      const { session, stage } = zth, step = session.step.bind(session), frame = session.frame.bind(session);
      let steps = 0;
      perf.step = () => { step(); steps++; perf.seconds += session.sim.dt; };
      session.step = perf.step;
      session.frame = () => { if (perf.marking) performance.mark(`zth-sync-${steps}`); steps = 0; frame(); };
      if (!perf.stage) watch(stage);
      return '';
    },
    solve() {
      const press = (code: string) => document.dispatchEvent(new KeyboardEvent('keydown', { code, shiftKey: true, bubbles: true }));
      press('KeyR');
      press('KeyS');
      perf.seconds = 0;
    },
    skip(until) {
      const { session } = window.zth!, { dt } = session.sim, every = Math.round(1 / 60 / dt);
      for (let n = 1; perf.seconds < until; n++) { perf.step!(); if (n % every === 0) session.frame(); }
    },
  };
  // The stage outlives every challenge: wrap it once, and hold no session here.
  const watch = (stage: Stage) => {
    const render = stage.render.bind(stage);
    perf.stage = stage;
    stage.render = () => {
      if (!perf.marking) return render();
      performance.mark('zth-render');
      render();
      performance.mark('zth-page');
    };
  };
  window.requestAnimationFrame = (callback) => raf((time) => {
    if (!perf.marking) return callback(time);
    performance.mark('zth-start');
    callback(time);
    performance.mark('zth-end');
  });
  const keep = (result: WebAssembly.WebAssemblyInstantiatedSource | WebAssembly.Instance) => {
    const { exports } = 'instance' in result ? result.instance : result;
    perf.wasm ??= Object.values(exports).find((x) => x instanceof WebAssembly.Memory);
    return result;
  };
  WebAssembly.instantiate = ((...args: Parameters<typeof instantiate>) => instantiate(...args).then(keep)) as typeof instantiate;
  WebAssembly.instantiateStreaming = ((...args: Parameters<typeof instantiateStreaming>) => instantiateStreaming(...args).then(keep)) as typeof instantiateStreaming;
}

/** Plays the whole solution as fast as possible. Returns when its most expensive seconds begin, and the most that was drawn. */
function scan(seconds: number, longest: number, bucket: number, afterPass: number) {
  const { perf, zth } = window, { session, stage } = zth!, { info } = stage.renderer, { dt } = session.sim;
  const perFrame = Math.round(1 / 60 / dt), perBucket = Math.round(bucket * 60), costs: number[] = [];
  let calls = 0, triangles = 0, ended = Infinity, times: number[] = [], worst = -1, from = 0;
  perf.solve();
  while (perf.seconds < Math.min(longest, ended + afterPass)) {
    const start = performance.now();
    for (let i = 0; i < perFrame; i++) perf.step!();
    session.frame();
    times.push(performance.now() - start);
    if (session.state !== 'playing') ended = Math.min(ended, perf.seconds);
    if (times.length < perBucket) continue;
    // Without the slowest tenth, which other programs may have caused.
    costs.push(times.sort((a, b) => a - b).slice(0, Math.ceil(times.length * 0.9)).reduce((a, b) => a + b));
    times = [];
    info.autoReset = false;
    info.reset();
    stage.render();
    info.autoReset = true;
    calls = Math.max(calls, info.render.calls);
    triangles = Math.max(triangles, info.render.triangles);
  }
  const n = Math.round(seconds / bucket);
  for (let i = 0; i + n <= Math.max(n, costs.length); i++) {
    const sum = costs.slice(i, i + n).reduce((a, b) => a + b, 0);
    if (sum > worst) { worst = sum; from = i * bucket; }
  }
  return { from, calls, triangles, state: session.state };
}

interface TraceEvent { name: string; ph: string; pid: number; tid: number; tts?: number; tdur?: number; ts: number }

/** Splits the marks of `instrument` into the cost of each sixtieth of a second. */
function costOf(trace: TraceEvent[], dt: number, slowdown: number): Cost {
  const marks = trace.filter((e) => e.name.startsWith('zth-') && e.tts !== undefined).sort((a, b) => a.ts - b.ts);
  const perFrame = 1 / 60 / dt, spans: { step: number; sync: number; render: number; total: number }[] = [];
  let at: Record<string, number> = {}, steps = 0, frames = 0, whole = 0, sum = { steps: 0, frames: 0, step: 0, sync: 0, render: 0 };
  for (const { name, tts } of marks) {
    const [, kind, count] = name.split('-');
    if (kind === 'start') at = {};
    if (kind === 'sync') steps = Number(count);
    at[kind] = (tts! / 1000) * slowdown;
    if (kind !== 'end' || at.start === undefined || at.sync === undefined || at.render === undefined) continue;
    frames++;
    whole += at.end - at.start;
    sum = { steps: sum.steps + steps, frames: sum.frames + 1, step: sum.step + at.sync - at.start, sync: sum.sync + at.render - at.sync + at.end - at.page, render: sum.render + at.page - at.render };
    // A fast screen needs several frames for a sixtieth of a second of play; a frame that came late has more than one.
    if (sum.steps < Math.floor(perFrame)) continue;
    const step = (sum.step / sum.steps) * perFrame, sync = sum.sync / sum.frames, render = sum.render / sum.frames;
    spans.push({ step, sync, render, total: step + sync + render });
    sum = { steps: 0, frames: 0, step: 0, sync: 0, render: 0 };
  }
  if (spans.length < 5) throw new Error(`Only ${frames} frames were drawn`);
  const [first] = marks, last = marks.at(-1)!;
  const tasks = trace.filter((e) => e.ph === 'X' && e.pid === first.pid && e.tid === first.tid && e.name.endsWith('RunTask') && e.ts >= first.ts && e.ts <= last.ts);
  const other = Math.max(0, tasks.reduce((ms, e) => ms + ((e.tdur ?? 0) / 1000) * slowdown, 0) - whole) / frames;
  const middle = (of: (span: (typeof spans)[0]) => number, share = 0.5) => spans.map(of).sort((a, b) => a - b)[Math.floor((spans.length - 1) * share)];
  return {
    frame: middle((f) => f.total) + other, p95: middle((f) => f.total, 0.95) + other,
    step: middle((f) => f.step), sync: middle((f) => f.sync), render: middle((f) => f.render), other,
  };
}

interface Game { page: Page; cdp: CDPSession; errors: string[] }

/** The menu in a fresh browser profile. */
async function start(browser: Browser, base: string): Promise<Game> {
  const page = await (await browser.createBrowserContext()).newPage(), errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error instanceof Error ? error.message : String(error)));
  page.on('console', (message) => { if (['error', 'warn'].includes(message.type())) errors.push(message.text()); });
  await page.setViewport(SCREEN);
  const cdp = await page.createCDPSession();
  await cdp.send('Performance.enable');
  await page.evaluateOnNewDocument(instrument);
  await page.goto(`${base}?debug#/`, { waitUntil: 'load' });
  await page.addStyleTag({ content: '.debug { display: none !important; }' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'menu', { timeout: 60_000 });
  return { page, cdp, errors };
}

async function measure({ page, cdp, errors }: Game, pack: string, id: string): Promise<Row> {
  errors.length = 0;
  const openMs = await open(page, id);
  const { from, ...seen } = await page.evaluate(scan, seconds, LONGEST_S, BUCKET_S, AFTER_PASS_S);
  let cost = await play(page, from);
  for (let i = 0; i < 2 && cost.p95 > FRAME_MS; i++) {
    const again = await play(page, from);
    if (again.frame < cost.frame) cost = again;
  }
  const ratio = await page.evaluate(() => window.perf.stage!.renderer.getPixelRatio());
  const slowed = cost.frame > FRAME_MS / 2 ? (await play(page, from, throttle)).frame : undefined;
  const left = await leave(page, cdp);
  return { id, pack, from, ...cost, ...seen, ratio, openMs, slowed, errors: [...new Set(errors)], left };
}

/** From the click to the first frame of the challenge, in milliseconds. */
async function open(page: Page, id: string): Promise<number> {
  await page.emulateCPUThrottling(throttle);
  const problem = await page.evaluate((id) => window.perf.open(id), id);
  await page.emulateCPUThrottling(1);
  if (problem) throw new Error(problem);
  return page.evaluate(() => window.perf.openedMs);
}

/** Plays `seconds` of the solution in real time. */
async function play(page: Page, from: number, slowdown = 1): Promise<Cost> {
  // The first half second is for the page to settle after the jump.
  await page.evaluate((to) => { window.perf.solve(); window.perf.skip(to); }, Math.max(0, from - 0.5));
  await page.emulateCPUThrottling(slowdown);
  await new Promise((done) => setTimeout(done, 500));
  await page.tracing.start({ categories: ['blink.user_timing', 'toplevel'] });
  const dt = await page.evaluate(() => { window.perf.marking = true; return window.zth!.session.sim.dt; });
  const end = performance.now() + seconds * 1000;
  for (let i = 0; performance.now() < end; i++) {
    if (values.mouse) await page.mouse.move(SCREEN.width * (0.5 + 0.2 * Math.cos(i / 20)), SCREEN.height * (0.5 + 0.2 * Math.sin(i / 13)));
    await new Promise((done) => setTimeout(done, values.mouse ? 15 : seconds * 1000));
  }
  await page.evaluate(() => { window.perf.marking = false; performance.clearMarks(); });
  const trace = new TextDecoder().decode(await page.tracing.stop());
  await page.emulateCPUThrottling(1);
  return costOf((JSON.parse(trace) as { traceEvents: TraceEvent[] }).traceEvents, dt, throttle / slowdown);
}

/** Goes to a page without any 3D and counts what is still there. */
async function leave(page: Page, cdp: CDPSession): Promise<Left> {
  await page.evaluate(() => { location.hash = '#/nothing-here'; });
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'notice');
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const metric = (name: string) => metrics.find((m) => m.name === name)!.value;
  const graphics = await page.evaluate(() => {
    const { info } = window.perf.stage!.renderer;
    return { geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs.length, wasmMB: (window.perf.wasm?.buffer.byteLength ?? NaN) / 2 ** 20 };
  });
  return { ...graphics, heapMB: metric('JSHeapUsedSize') / 2 ** 20, nodes: metric('Nodes'), listeners: metric('JSEventListeners') };
}

function report(rows: Row[]): string {
  const head = ['challenge', 'frame ms', 'p95', 'step', 'sync', 'render', 'other', 'slowed', 'calls', 'triangles', 'ratio', 'open ms', 'left: geometries', 'textures', 'programs', 'WASM MB', 'heap MB', 'nodes', 'problems'];
  const line = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
  return [line(head), line(head.map(() => '---')), ...[...rows].sort((a, b) => b.frame - a.frame).map((r) => line([
    `${r.pack}/${r.id}`, ...[r.frame, r.p95, r.step, r.sync, r.render, r.other, r.slowed].map((x) => x?.toFixed(1) ?? ''),
    r.calls, `${Math.round(r.triangles / 1000)}k`, r.ratio.toFixed(2), Math.round(r.openMs),
    r.left.geometries, r.left.textures, r.left.programs, r.left.wasmMB.toFixed(1), r.left.heapMB.toFixed(1), r.left.nodes,
    [...(r.state === 'passed' ? [] : [`solution ${r.state}`]), ...r.errors].join('; ').replaceAll('|', '/').slice(0, 200),
  ]))].join('\n');
}

const outDir = join(tmpdir(), `zero-to-humanoid-perf-${process.pid}`);
await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true } });
// Isolated pages get a clock of 5 microseconds instead of 100.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
const server = await preview({ root, logLevel: 'error', build: { outDir }, preview: { port: Number(values.port), strictPort: true, headers, open: false } });
const browser = await launch(), base = server.resolvedUrls!.local[0], rows: Row[] = [];
let failed = false, game: Game | undefined;
for (const { pack, id } of chosen) {
  try {
    game ??= await start(browser, base);
    const row = await measure(game, pack, id);
    rows.push(row);
    console.log(`${rows.length}/${chosen.length} ${pack}/${id}: ${row.frame.toFixed(1)} ms, p95 ${row.p95.toFixed(1)}, opens in ${Math.round(row.openMs)} ms${row.state === 'passed' ? '' : `, solution ${row.state}`}${row.errors.length > 0 ? `, ${row.errors.length} problems` : ''}`);
    if (values.out) writeFileSync(values.out, JSON.stringify(rows, null, 1));
  } catch (error) {
    failed = true;
    console.error(`${pack}/${id}: ${error instanceof Error ? error.message : error}`);
    await game?.page.browserContext().close();
    game = undefined;
  }
}
await browser.close();
await server.close();
console.log(`\n${report(rows)}`);
process.exit(failed ? 1 : 0);
