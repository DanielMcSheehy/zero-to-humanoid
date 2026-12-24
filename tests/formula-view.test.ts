import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser, Page } from 'puppeteer-core';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findChrome, launch } from '../scripts/chrome.ts';
import type { Symbols } from '../src/lesson/lesson.ts';

/*
 * Every part of a formula must leave ink on the screen. A browser that cannot draw a part says nothing: a root
 * without its sign is still a formula, only a false one. So each part is shown alone, and its pixels are counted.
 */
const symbols: Symbols = {
  a: { name: 'length', color: 'force', unit: 'm', digits: 2 }, b: { name: 'gravity', color: 'acceleration', unit: 'm/s²', digits: 1 },
  c: { name: 'turning speed', color: 'velocity', unit: 'rad/s', sign: 'ω_out' }, d: { name: 'angle', unit: '°', sign: 'θ' }, e: { name: 'change', sign: 'Δx' },
};
const numbers = { a: -0.5, b: 9.8, c: 3, d: 45, e: 2 };
const FORMULAS = ['c = 2 pi * sqrt(a / b)', 'c = sqrt(b)', 'b = (a / b + 1) * (a - b)^2', '[a, b; c, d] * [a; e]', 'd <= abs(a / b) -> sum(e^2)', 'a >= abs(b) ~ change(d) < c > sin(d)', 'e = exp(-(a / b)^2) + atan2(a, b)', 'c = "largest" a "with" b <= e', 'e = floor(b / a)', 'e = floor(b)'];
/** Parts that go around others, drawn by the CSS. */
const AROUND = ['msqrt', 'root', 'round', 'square', 'bars'];
interface Shown { show(formula: string, symbols: unknown, numbers: unknown, unknown?: string[]): void; layers: Element[][] }
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844, deviceScaleFactor: 2 }];

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
let chrome = true;
try {
  findChrome();
} catch (error) {
  if (process.env.CI) throw error;
  chrome = false; // a machine without Chrome can still run the other tests
}

describe.runIf(chrome)('every part of a formula can be seen', () => {
  let server: ViteDevServer, browser: Browser, page: Page;
  const cacheDir = mkdtempSync(join(tmpdir(), 'zth-formula-'));
  beforeAll(async () => {
    server = await createServer({ root: here('..'), cacheDir, logLevel: 'error', server: { port: 5399, strictPort: false, hmr: false, watch: null, open: false } });
    await server.listen();
    browser = await launch();
    page = await browser.newPage();
    await page.goto(`${server.resolvedUrls!.local[0]}tests/browser/formulas.html`);
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'yes');
  }, 90_000); // Chrome starts slowly on a busy machine
  afterAll(async () => {
    await browser?.close();
    await server?.close();
    rmSync(cacheDir, { recursive: true, force: true });
  });

  /** The parts of a formula, in all rows of the lesson and the strip, that leave no ink or too little. */
  async function unseen(formula: string): Promise<string[]> {
    const layers = await page.evaluate((f, s, n) => {
      const all = window as unknown as Shown, around = ':is(mfrac, msqrt, .drawn)';
      all.show(f, s, n);
      const parts = [...document.querySelectorAll('.formula :is(mi, mn, mo:not(.sign), mfrac, msqrt, .drawn)')].filter((e) => getComputedStyle(e.closest('.formula')!).display !== 'none' && (e.childElementCount > 0 || e.textContent!.trim() !== ''));
      // Parts that do not lie inside each other share a picture: the letters and signs, then one layer for each depth.
      all.layers = [];
      for (const e of parts) {
        let depth = 0;
        if (e.matches(around)) for (let x: Element | null = e; x; x = x.parentElement!.closest(around)) depth++;
        (all.layers[depth] ??= []).push(e);
      }
      return all.layers.length;
    }, formula, symbols, numbers);
    const missing: string[] = [];
    for (let i = 0; i < layers; i++) {
      await page.evaluate((k) => {
        const shown = new Set((window as unknown as Shown).layers[k]);
        document.querySelectorAll<HTMLElement>('.formula, .formula *').forEach((x) => (x.style.visibility = shown.has(x) ? 'visible' : 'hidden'));
      }, i);
      const picture = await page.screenshot({ encoding: 'base64' });
      missing.push(...await page.evaluate(async (src, k, kinds) => {
        const image = new Image();
        image.src = `data:image/png;base64,${src}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height), g = canvas.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(image, 0, 0);
        return ((window as unknown as Shown).layers[k] ?? []).filter((e) => {
          const box = e.getBoundingClientRect(), [left, top, width, height] = [box.left, box.top, box.width, box.height].map((v) => v * devicePixelRatio), w = Math.ceil(width), h = Math.ceil(height);
          if (width < 1 || height < 1 || left < 0 || top < 0 || left + width > image.width || top + height > image.height) return true;
          const { data } = g.getImageData(Math.floor(left), Math.floor(top), w, h);
          let count = 0, x0 = w, x1 = -1, y0 = h, y1 = -1;
          for (let p = 0; p < w * h; p++) {
            if (data[4 * p] + data[4 * p + 1] + data[4 * p + 2] > 640) continue;
            const x = p % w, y = Math.floor(p / w);
            count++;
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
          // The line of a fraction runs across it; roots and drawn brackets go around what is in them.
          const around = kinds.some((kind) => e.localName === kind || e.classList.contains(kind));
          return count < 2 || ((around || e.localName === 'mfrac') && x1 - x0 + 1 < 0.8 * width) || (around && y1 - y0 + 1 < 0.8 * height);
        }).map((e) => `${e.getAttribute('class') ?? e.localName} "${e.textContent}" in ${e.closest('.formula')!.classList[1]} of the ${e.closest('.strip') ? 'strip' : 'lesson'}`);
      }, picture, i, AROUND));
    }
    return missing;
  }

  it.each(SIZES)('at $width x $height', async (size) => {
    await page.setViewport(size);
    for (const formula of FORMULAS) expect(await unseen(formula), formula).toEqual([]);
  });

  it('a long fraction in the strip of a phone keeps letters that can be read', async () => {
    await page.setViewport(SIZES[1]);
    const rows = await page.evaluate((s, n) => {
      (window as unknown as Shown).show('d = (a * b + e * c) / (a + e)', s, n);
      return [...document.querySelectorAll('.strip .formula')].map((e) => ({ smallest: Math.min(...[...e.querySelectorAll('mi, mn')].map((x) => parseFloat(getComputedStyle(x).fontSize))), right: Math.max(...[...e.querySelectorAll('mi, mn')].map((x) => x.getBoundingClientRect().right)) }));
    }, symbols, numbers);
    expect(rows.map((r) => r.right < 390)).toEqual([true, true]);
    expect(rows[0].smallest).toBeGreaterThan(9); // the names, 12.8 when they are short
    expect(rows[1].smallest).toBeGreaterThan(13); // the numbers, 16.6 when they are short
  });

  it('plain words are joined by a space, factors by a times sign', async () => {
    const rows = await page.evaluate((s, n) => {
      (window as unknown as Shown).show('c = "largest" a "with" 2 b <= e', s, n);
      return [...document.querySelectorAll('.lesson .formula')].map((e) => e.textContent!.replaceAll('\u00a0', ' '));
    }, symbols, numbers);
    expect(rows).toEqual(['turning speed=largestlengthwith2×gravity≤change', 'ωout=largestawith2b≤Δx', '3 rad/s=largest\u22120.50 mwith2×9.8 m/s²≤2']);
  });

  it('an unknown symbol is a question mark, and a value can write itself', async () => {
    const rows = await page.evaluate((s, n) => {
      const write = (unknown: string[]) => { (window as unknown as Shown).show('c = a * b', { ...s, b: { name: 'gain', text: (v: number) => `\u00d7${v}` } }, n, unknown); return document.querySelector('.lesson .numbers')!.textContent!.replaceAll('\u00a0', ' '); };
      return [write([]), write(['a', 'c'])];
    }, symbols, numbers);
    expect(rows).toEqual(['3 rad/s=\u22120.50 m×\u00d79.8', '?=?×\u00d79.8']);
  });

  it('a negative number after a sign has brackets, also as the first factor', async () => {
    const rows = await page.evaluate((s, n) => ['b - a * e', 'a * b - e', 'c = a * b', 'b + a / e'].map((f) => {
      (window as unknown as Shown).show(f, s, n);
      return document.querySelector('.lesson .numbers')!.textContent!.replaceAll('\u00a0', ' ').replaceAll('\u2212', '-');
    }), symbols, numbers);
    expect(rows).toEqual(['9.8 m/s²-(-0.50 m)×2', '-0.50 m×9.8 m/s²-2', '3 rad/s=-0.50 m×9.8 m/s²', '9.8 m/s²+-0.50 m2']);
  });

  it('and one that cannot is found', async () => {
    const broken = await page.addStyleTag({ content: '.formula .root { background-image: none !important; }' });
    expect((await unseen('c = sqrt(b)')).join()).toMatch(/root .* of the lesson.*root .* of the strip/);
    await broken.evaluate((style) => (style as HTMLElement).remove());
  });
});
