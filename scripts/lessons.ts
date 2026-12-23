/**
 * Looks at lessons in the real page, and lists the challenges that have none.
 *
 *   npm run lessons                                   which challenges have no lesson yet, by pack
 *   npm run lessons -- <id | pack> ... [--out dir]    one contact sheet per lesson: every step at three moments, on a desk and on a phone
 *
 * More options: --size desk | phone, --step 3 (one step), --at 0.5,2,4 (seconds, instead of three moments).
 * Set CHROME_PATH if Chrome is somewhere unusual.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { Page } from 'puppeteer-core';
import { createServer } from 'vite';
import { reachable } from '../src/lesson/lesson.ts';
import { launch } from './chrome.ts';

interface Tool {
  count: number;
  steps: { seconds: number; still: number; drag?: Record<string, { min: number; max: number; step?: number }> }[];
  show(step: number, t: number, dragged?: Record<string, number>): void;
  ready(): boolean;
}
declare const window: { zthLesson?: Tool } & typeof globalThis;

const SIZES = { desk: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } } as const;
const root = fileURLToPath(new URL('..', import.meta.url));
const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, size: { type: 'string' }, step: { type: 'string' }, at: { type: 'string' } } });

const all = (readdirSync(join(root, 'src/packs'), { recursive: true, encoding: 'utf8' })).map((path) => path.split(/[\\/]/)).filter((path) => path.length === 2 && path[1].endsWith('.challenge.ts'))
  .map(([pack, name]) => ({ pack, id: name.slice(0, -'.challenge.ts'.length) })).map((e) => ({ ...e, has: existsSync(join(root, 'src/packs', e.pack, `${e.id}.lesson.ts`)) }));

if (positionals.length === 0) {
  const real = all.filter((e) => !e.pack.startsWith('_')), missing = real.filter((e) => !e.has);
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
    const moments = values.at ? values.at.split(',').map((t) => ({ t: Number(t), dragged: {} }))
      : drag ? ['min', 'middle', 'max'].map((_, k) => ({ t: still, dragged: Object.fromEntries(Object.entries(drag).map(([key, d]) => [key, reachable(d, d.min + ((d.max - d.min) * k) / 2)])) }))
      : [0.15, 0.5, 0.85].map((k) => ({ t: k * seconds, dragged: {} }));
    for (const { t, dragged } of moments) {
      await page.evaluate((step, at, d) => window.zthLesson!.show(step, at, d), i, t, dragged);
      await page.waitForFunction(() => window.zthLesson!.ready(), { timeout: 60_000 });
      await page.evaluate((step, at, d) => window.zthLesson!.show(step, at, d), i, t, dragged);
      await sleep(60);
      shots.push({ name: `step ${i + 1}, ${Object.entries<number>(dragged).map(([key, value]) => `${key} = ${+value.toFixed(3)}`).join(', ') || `${t.toFixed(1)} s`}`, src: `data:image/png;base64,${await page.screenshot({ encoding: 'base64' })}` });
    }
  }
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
      const sheet = await browser.newPage(), w = size === 'phone' ? 300 : 620;
      await sheet.setViewport({ width: size === 'phone' ? 6 * (w + 8) + 8 : 3 * (w + 8) + 8, height: 600 });
      await sheet.setContent(`<style>body{margin:8px;display:grid;grid-template-columns:repeat(${size === 'phone' ? 6 : 3},${w}px);gap:8px;background:#6b7385;font:14px system-ui;color:#fff}figure{margin:0}img{width:100%;display:block}</style>${shots.map((s) => `<figure><img src="${s.src}">${s.name}</figure>`).join('')}`, { waitUntil: 'load' });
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
