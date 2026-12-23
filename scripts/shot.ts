/**
 * Takes screenshots of the real game in Chrome.
 *
 *   npm run shot -- <challenge id | menu> [--solution] [--at 2,6,end] [--size 1280x800] [--touch] [--out dir]
 *
 * --at counts simulated seconds since the start (of the solution); `end` waits for the result card.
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

const USAGE = 'npm run shot -- <challenge id | menu> [--solution] [--at 2,6,end] [--size 1280x800] [--touch] [--out dir]';
const LONGEST_S = 180;

/** What `?debug` puts on the page, plus the clock this script adds. */
interface Debug { session: { step(): void; startSolution(): void; state: string; sim: { dt: number } }; seconds: number }
declare const window: { zth?: Debug } & typeof globalThis;

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

function options() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { solution: { type: 'boolean' }, at: { type: 'string' }, size: { type: 'string', default: '1280x800' }, touch: { type: 'boolean' }, out: { type: 'string' } },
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

  const base = server.resolvedUrls!.local[0], playing = target !== 'menu';
  await page.goto(`${base}?debug#/${playing ? `play/${target}` : ''}`, { waitUntil: 'load' });
  await page.addStyleTag({ content: '.debug { display: none !important; }' });
  await page.waitForFunction(() => document.documentElement.dataset.ready !== undefined, { timeout: 60_000 }).catch(() => undefined);
  const [ready, text] = await page.evaluate(() => [document.documentElement.dataset.ready, document.body.innerText.trim().slice(0, 300)]);
  if (ready !== (playing ? 'play' : 'menu')) throw new Error(`"${target}" did not open. The page says: ${text}`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  if (playing) {
    await page.evaluate((solve) => {
      const zth = window.zth!, { session } = zth, step = session.step;
      zth.seconds = 0;
      session.step = () => {
        step.call(session);
        zth.seconds += session.sim.dt;
      };
      if (solve) document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', shiftKey: true, bubbles: true }));
    }, values.solution ?? false);
  }
  for (const moment of moments) {
    if (!playing) await sleep(Number(moment === 'end' ? 3 : moment) * 1000);
    else if (moment === 'end') {
      await page.waitForFunction((longest) => document.querySelector('.result:not([hidden])') !== null || window.zth!.seconds > longest, { timeout: LONGEST_S * 4000 }, LONGEST_S);
      const state = await page.evaluate(() => window.zth!.session.state);
      console.log(`state at the end: ${state}`);
      if (state !== 'passed') problems++;
      await sleep(700); // the card slides in
    } else await page.waitForFunction((s) => window.zth!.seconds >= s, { timeout: LONGEST_S * 4000 }, Number(moment));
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
