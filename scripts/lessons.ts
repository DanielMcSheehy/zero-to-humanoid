/**
 * Looks at lessons in the real page, and lists the challenges that have none.
 *
 *   npm run lessons                                   which challenges have no lesson yet, by pack
 *   npm run lessons -- <id | pack> ... [--out dir]    one contact sheet per lesson: every step at three moments, on a desk and on a phone
 *
 * More options: --size desk | phone, --step 3 (one step), --at 0.5,2,4 (seconds, instead of three moments),
 *   --drag r=0.1,0.3 (values, instead of start, min, middle and max; once per knob, all combinations are shown),
 *   --frames 8 (a film strip: so many pictures of every step in motion, one step per row, without the words).
 * Set CHROME_PATH if Chrome is somewhere unusual.
 */
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { Page } from 'puppeteer-core';
import { createServer } from 'vite';
import { reachable, valueAt } from '../src/lesson/lesson.ts';
import { launch } from './chrome.ts';

interface Tool {
  count: number;
  steps: { seconds: number; still: number; drag?: Record<string, { min: number; max: number; step?: number; log?: boolean; value: number }> }[];
  show(step: number, t: number, dragged?: Record<string, number>): void;
  ready(): boolean;
}
declare const window: { zthLesson?: Tool } & typeof globalThis;

const SIZES = { desk: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } } as const;
const root = fileURLToPath(new URL('..', import.meta.url));
const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, size: { type: 'string' }, step: { type: 'string' }, at: { type: 'string' }, drag: { type: 'string', multiple: true }, frames: { type: 'string' } } });

const files = readdirSync(join(root, 'src/packs'), { recursive: true, encoding: 'utf8' }).map((path) => path.split(/[\\/]/)).filter((path) => path.length === 2);
const named = (end: string) => files.filter(([, name]) => name.endsWith(end)).map(([pack, name]) => ({ pack, id: name.slice(0, -end.length) }));
const taught = named('.lesson.ts'), same = (a: { pack: string; id: string }) => (b: typeof a) => a.pack === b.pack && a.id === b.id;
const challenges = named('.challenge.ts').map((e) => ({ ...e, has: taught.some(same(e)) }));
const all = [...challenges, ...taught.filter((e) => !challenges.some(same(e))).map((e) => ({ ...e, has: true }))]; // with the lessons that have no game

if (positionals.length === 0) {
  const real = challenges.filter((e) => !e.pack.startsWith('_')), missing = real.filter((e) => !e.has);
  for (const pack of [...new Set(missing.map((e) => e.pack))].sort()) console.log(`${pack}: ${missing.filter((e) => e.pack === pack).map((e) => e.id).sort().join(' ')}`);
  console.log(`${real.length - missing.length} of ${real.length} challenges have a lesson, ${missing.length} do not.`);
  process.exit(0);
}

const chosen = all.filter((e) => positionals.includes(e.id) || positionals.includes(e.pack)), lost = positionals.filter((x) => !all.some((e) => e.id === x || e.pack === x));
const none = [...lost, ...chosen.filter((e) => !e.has && positionals.includes(e.id)).map((e) => e.id)];
if (none.length > 0) {
  console.error(`No lesson for: ${none.join(', ')}`);
  process.exit(2);
}
const asked = (values.drag ?? []).map((text): [string, number[]] => {
  const [key, list = ''] = text.split('='), numbers = list.split(',').map(Number);
  if (!list || numbers.some((v) => !Number.isFinite(v))) {
    console.error(`--drag needs a name and values, such as r=0.1,0.3, not "${text}"`);
    process.exit(2);
  }
  return [key, numbers];
});
const frames = Number(values.frames ?? 0);
if (values.frames !== undefined && !(Number.isInteger(frames) && frames > 1 && frames <= 24)) {
  console.error(`--frames needs a whole number from 2 to 24, not "${values.frames}"`);
  process.exit(2);
}
const out = resolve(values.out ?? join(tmpdir(), 'zero-to-humanoid-lessons'));
mkdirSync(out, { recursive: true });
const cacheDir = mkdtempSync(join(tmpdir(), 'zth-vite-')); // two scripts at once must not share a cache
const server = await createServer({ root, cacheDir, logLevel: 'error', server: { port: 5299, strictPort: false, hmr: false, watch: null, open: false } });
let problems = 0;
await server.listen();
const browser = await launch();

/** All pictures of one lesson at one size, as data URLs with a caption. */
async function pictures(page: Page, id: string): Promise<{ name: string; src: string }[]> {
  await page.goto('about:blank');
  await page.goto(`${server.resolvedUrls!.local[0]}?debug#/learn/${id}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.zthLesson !== undefined, { timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const steps = await page.evaluate(() => window.zthLesson!.steps), shots: { name: string; src: string }[] = [];
  for (const [i, { seconds, still, drag }] of steps.entries()) {
    if (values.step && Number(values.step) !== i + 1) continue;
    const ways = Object.entries(drag ?? {}), own = asked.filter(([key]) => drag && key in drag);
    if (asked.length > 0 && own.length === 0) continue;
    // Every combination of the values that were asked for.
    const picked = own.reduce<Record<string, number>[]>((all, [key, list]) => all.flatMap((d) => list.map((v) => ({ ...d, [key]: reachable(drag![key], v) }))), [{}]);
    const places = own.length > 0 ? picked : drag && !values.at && !frames ? [Object.fromEntries(ways.map(([key, d]) => [key, d.value])), ...[0, 0.5, 1].map((k) => Object.fromEntries(ways.map(([key, d]) => [key, reachable(d, valueAt(d, k))])))] : [{}];
    const times = frames ? Array.from({ length: frames }, (_, k) => (k * seconds) / frames) : values.at ? values.at.split(',').map(Number) : drag ? [still] : [0.15, 0.5, 0.85].map((k) => k * seconds);
    const moments = places.flatMap((dragged) => times.map((t) => ({ t, dragged })));
    for (const { t, dragged } of moments) {
      await page.evaluate((step, at, d) => window.zthLesson!.show(step, at, d), i, t, dragged);
      await page.waitForFunction(() => window.zthLesson!.ready(), { timeout: 60_000 });
      await page.evaluate((step, at, d) => window.zthLesson!.show(step, at, d), i, t, dragged);
      await sleep(60);
      const drags = Object.entries<number>(dragged).map(([key, value]) => `${key} = ${+value.toPrecision(3)}`), from = frames ? (await page.$('.lesson-picture'))! : page;
      const name = [`step ${i + 1}`, ...drags, ...(frames || drags.length === 0 ? [`${t.toFixed(1)} s`] : [])].join(', ');
      shots.push({ name, src: `data:image/png;base64,${await from.screenshot({ encoding: 'base64' })}` });
    }
  }
  if (shots.length === 0) throw new Error(`${id}: no step fits${values.step ? ` --step ${values.step}` : ''}${asked.map(([key]) => ` --drag ${key}`).join('')}`);
  return shots;
}

try {
  for (const { id } of chosen.filter((e) => e.has)) {
    for (const [size, view] of Object.entries(SIZES)) {
      if (values.size && values.size !== size) continue;
      const page = await browser.newPage();
      page.on('pageerror', (error) => {
        problems++;
        console.error(`page error in ${id}: ${error instanceof Error ? error.stack : String(error)}`);
      });
      page.on('console', (message) => {
        if (message.type() !== 'error' && message.type() !== 'warn') return;
        console.error(`${id}: ${message.text()}`);
      });
      await page.setViewport({ ...view, hasTouch: size === 'phone', isMobile: size === 'phone' });
      const shots = await pictures(page, id);
      await page.close();
      const sheet = await browser.newPage(), w = frames || size === 'phone' ? 300 : 620, columns = frames || (size === 'phone' ? 6 : 3);
      await sheet.setViewport({ width: columns * (w + 8) + 8, height: 600 });
      await sheet.setContent(`<style>body{margin:8px;display:grid;grid-template-columns:repeat(${columns},${w}px);gap:8px;background:#6b7385;font:14px system-ui;color:#fff}figure{margin:0}img{width:100%;display:block}</style>${shots.map((s) => `<figure><img src="${s.src}">${s.name}</figure>`).join('')}`, { waitUntil: 'load' });
      const path = join(out, `${id}-${size}.png`) as `${string}.png`;
      await sheet.screenshot({ path, fullPage: true });
      await sheet.close();
      console.log(path);
    }
  }
} catch (error) {
  problems++;
  console.error(error instanceof Error ? error.message : error);
} finally {
  await browser.close();
  await server.close();
  rmSync(cacheDir, { recursive: true, force: true });
}
process.exit(problems ? 1 : 0);
