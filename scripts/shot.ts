/**
 * Takes screenshots of the real game in Chrome.
 *
 *   npm run shot -- <challenge id | menu> [--solution] [--at 2,6,end] [--size 1280x800] [--touch] [--out dir] [--realtime]
 *
 * --at counts simulated seconds since the start (of the solution); `end` waits for the result card.
 * It skips to each moment with the same steps as normal play. --realtime plays at normal speed, to judge motion and frame times.
 * Set CHROME_PATH if Chrome is somewhere unusual.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import type { Browser } from 'puppeteer-core';
import { createServer } from 'vite';

const USAGE = 'npm run shot -- <challenge id | menu> [--solution] [--at 2,6,end] [--size 1280x800] [--touch] [--out dir] [--realtime]';
const LONGEST_S = 180;

/** What `?debug` puts on the page, plus what this script adds. */
interface Debug {
  session: { step(): void; frame(): void; state: string; sim: { dt: number } };
  /** Simulated time since the start. */
  seconds: number;
  /** When the attempt passed or failed. */
  ended?: number;
  /** Steps as fast as possible to a moment, or to the end of the attempt, and holds the scene there. */
  skipTo(moment: number): void;
}
declare const window: { zth?: Debug; skippedMs: number } & typeof globalThis;

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

function options() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { solution: { type: 'boolean' }, at: { type: 'string' }, size: { type: 'string', default: '1280x800' }, touch: { type: 'boolean' }, out: { type: 'string' }, realtime: { type: 'boolean' } },
    });
  } catch (error) {
    return fail(`${(error as Error).message}\n${USAGE}`);
  }
}

function findChrome(): string {
  const { CHROME_PATH, LOCALAPPDATA = '', PROGRAMFILES = '' } = process.env;
  if (CHROME_PATH) return CHROME_PATH;
  const found = [
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/opt/google/chrome/chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', join(homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
    join(PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'), join(LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  ].find((path) => existsSync(path));
  return found ?? fail('Chrome was not found. Set CHROME_PATH to its program file.');
}

/** Uses the graphics card when Chrome can reach it, otherwise the software renderer. */
async function launch(): Promise<Browser> {
  const executablePath = findChrome(), args = ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio', '--hide-scrollbars'];
  if (process.platform === 'linux') args.push('--use-angle=gl-egl'); // headless Chrome finds no GPU by itself there
  const browser = await puppeteer.launch({ executablePath, args });
  const [page] = await browser.pages();
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    return gl && String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  });
  console.log(`graphics: ${gpu ?? 'software'}`);
  if (gpu) return browser;
  await browser.close();
  return puppeteer.launch({ executablePath, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--hide-scrollbars'] });
}

const { values, positionals: [target] } = options();
if (!target) fail(USAGE);
const size = /^(\d+)x(\d+)$/.exec(values.size!);
if (!size) fail(`--size needs a value such as 390x844, not "${values.size}"`);
const [width, height] = [Number(size[1]), Number(size[2])];
const moments = (values.at ?? (values.solution ? '2,6,end' : '1')).split(',').map((x) => x.trim());
for (const m of moments) if (m !== 'end' && !(Number(m) >= 0)) fail(`--at needs seconds or "end", not "${m}"`);
const out = resolve(values.out ?? join(tmpdir(), 'zero-to-humanoid-shots'));
mkdirSync(out, { recursive: true });

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  logLevel: 'error',
  server: { port: 5199, strictPort: false, hmr: false, watch: null, open: false },
});
let browser: Browser | undefined;
let problems = 0;
try {
  await server.listen();
  browser = await launch();
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: values.touch ? 2 : 1, hasTouch: values.touch ?? false, isMobile: values.touch ?? false });
  page.on('pageerror', (error) => {
    problems++;
    console.error(`page error: ${error instanceof Error ? error.stack : String(error)}`);
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    problems++;
    console.error(`console error: ${message.text()} ${message.location().url ?? ''}`);
  });

  // The page clock skips along with the simulation, so messages expire when they would in normal play.
  await page.evaluateOnNewDocument(() => {
    window.skippedMs = 0;
    const now = performance.now.bind(performance), raf = requestAnimationFrame.bind(window);
    performance.now = () => now() + window.skippedMs;
    window.requestAnimationFrame = (callback) => raf((time) => callback(time + window.skippedMs));
  });
  const base = server.resolvedUrls!.local[0], playing = target !== 'menu';
  await page.goto(`${base}?debug#/${playing ? `play/${target}` : ''}`, { waitUntil: 'load' });
  await page.addStyleTag({ content: '.debug { display: none !important; }' });
  await page.waitForFunction(() => document.documentElement.dataset.ready !== undefined, { timeout: 60_000 }).catch(() => undefined);
  const [ready, text] = await page.evaluate(() => [document.documentElement.dataset.ready, document.body.innerText.trim().slice(0, 300)]);
  if (ready !== (playing ? 'play' : 'menu')) throw new Error(`"${target}" did not open. The page says: ${text}`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  if (playing) {
    await page.evaluate((solve, realtime) => {
      const zth = window.zth!, { session } = zth, original = session.step;
      const step = () => {
        original.call(session);
        zth.seconds += session.sim.dt;
        if (session.state !== 'playing') zth.ended ??= zth.seconds;
      };
      const hold = () => { session.step = () => {}; };
      zth.seconds = 0;
      zth.skipTo = (moment) => {
        const from = zth.seconds;
        for (let frame = from; zth.seconds < moment && zth.ended === undefined;) {
          step();
          if (zth.seconds - frame < 1 / 60) continue;
          frame = zth.seconds;
          session.frame();
        }
        window.skippedMs += (zth.seconds - from) * 1000;
        if (zth.ended === undefined) hold();
        else session.step = step; // what follows a result runs on timers
      };
      if (realtime) session.step = step;
      else hold();
      if (solve) document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', shiftKey: true, bubbles: true }));
    }, values.solution ?? false, values.realtime ?? false);
  }
  for (const moment of moments) {
    if (playing && !values.realtime) await page.evaluate((to) => window.zth!.skipTo(to), moment === 'end' ? LONGEST_S : Number(moment));
    if (!playing) await sleep(Number(moment === 'end' ? 3 : moment) * 1000);
    else if (moment === 'end') {
      await page.waitForFunction((longest) => document.querySelector('.result:not([hidden])') !== null || window.zth!.seconds >= longest, { timeout: LONGEST_S * 4000 }, LONGEST_S);
      const { state, at } = await page.evaluate(() => ({ state: window.zth!.session.state, at: window.zth!.ended ?? window.zth!.seconds }));
      console.log(`state at the end: ${state}, after ${at.toFixed(3)} s`);
      if (state !== 'passed') problems++;
      await sleep(700); // the card slides in
    } else await page.waitForFunction((s) => window.zth!.seconds >= s, { timeout: LONGEST_S * 4000 }, Number(moment));
    if (playing && !values.realtime) await sleep(500); // captions and the camera settle while the scene is held
    const file = join(out, `${target}-${width}x${height}-${moment}.png`);
    await page.screenshot({ path: file as `${string}.png` });
    console.log(file);
  }
} catch (error) {
  problems++;
  console.error(error instanceof Error ? error.message : error);
} finally {
  await browser?.close();
  await server.close();
}
process.exit(problems ? 1 : 0);
