/** Shows formulas in the real styles of the lesson and of the strip, for tests/formula-view.test.ts. */
import '../../src/app/tokens.css';
import '../../src/app/play.css';
import '../../src/app/lesson.css';
import { FormulaView } from '../../src/app/formula-view.ts';
import { h } from '../../src/app/dom.ts';
import { parse } from '../../src/lesson/formula.ts';
import type { Numbers, Symbols } from '../../src/lesson/lesson.ts';

const MODES = ['words', 'signs', 'numbers'] as const;

/** The card of a lesson and the strip of the game, with one formula. */
function show(source: string, symbols: Symbols, n: Numbers, unknown?: string[]): void {
  const node = parse(source, symbols), views = [...MODES, 'words', 'numbers'].map((mode, i) => new FormulaView(node, symbols, mode as (typeof MODES)[number], i > 2));
  document.body.replaceChildren(
    h('div', { class: 'lesson', style: 'position: static; height: auto; overflow: visible; background: none; touch-action: auto' },
      h('div', { class: 'lesson-math', style: 'box-shadow: none' }, ...views.slice(0, 3).map((v) => h('div', {}, v.el)))),
    h('div', { class: 'strip', style: 'padding: 12px; font-family: var(--body)' }, h('div', { class: 'strip-formula' }, ...views.slice(3).map((v) => v.el))));
  for (const v of views) {
    v.set(n, unknown);
    v.fit(innerWidth - 40);
  }
}
Object.assign(window, { show });
await Promise.all([document.fonts.load('600 20px "Fredoka Variable"'), document.fonts.load('20px "Atkinson Hyperlegible Next Variable"')]);
document.documentElement.dataset.ready = 'yes';
