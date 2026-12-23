/** Starts Chrome for the scripts that look at the real game. */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import type { Browser } from 'puppeteer-core';

export function findChrome(): string {
  const { CHROME_PATH, LOCALAPPDATA = '', PROGRAMFILES = '' } = process.env;
  if (CHROME_PATH) return CHROME_PATH;
  const found = [
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/opt/google/chrome/chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', join(homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
    join(PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'), join(LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  ].find((path) => existsSync(path));
  if (found === undefined) throw new Error('Chrome was not found. Set CHROME_PATH to its program file.');
  return found;
}

/** Uses the graphics card when Chrome can reach it, otherwise the software renderer. */
export async function launch(): Promise<Browser> {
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
