import { parse } from '../lesson/formula.ts';
import type { Lesson, Numbers } from '../lesson/lesson.ts';
import { h } from './dom.ts';
import { FormulaView, sentence } from './formula-view.ts';
import { icon } from './hud-parts.ts';
import { saves } from './saves.ts';

const EVERY = 0.15; // seconds: numbers that change faster cannot be read

/** The idea of the lesson with the live numbers of the game: a line under the goal that can be folded away. */
export class Strip {
  readonly el: HTMLElement;
  readonly toggle: HTMLButtonElement;
  private readonly lesson: Lesson;
  private readonly words: FormulaView | undefined;
  private readonly numbers: FormulaView | undefined;
  private readonly line = h('p', { class: 'strip-say' });
  private said = '';
  private due = 0;

  constructor(lesson: Lesson) {
    this.lesson = lesson;
    const { live, symbols } = lesson, node = live.formula === undefined ? undefined : parse(live.formula, symbols);
    this.words = node && new FormulaView(node, symbols, 'words', true);
    this.numbers = node && new FormulaView(node, symbols, 'numbers', true);
    this.el = h('div', { class: 'strip', id: 'strip' }, node && h('div', { class: 'strip-formula' }, this.words!.el, this.numbers!.el), live.say && this.line);
    this.toggle = h('button', { type: 'button', class: 'strip-toggle', 'aria-controls': 'strip', onclick: () => (saves.folded = !saves.folded) }, icon('fold'));
    this.fold();
  }
  /** Follows the setting, which another page may have changed. */
  fold(): void {
    this.el.hidden = saves.folded;
    this.toggle.setAttribute('aria-expanded', String(!saves.folded));
    this.toggle.setAttribute('aria-label', saves.folded ? 'Show the live formula' : 'Hide the live formula');
    this.toggle.title = this.toggle.getAttribute('aria-label')!;
  }
  draw(now: number, numbers: () => Numbers): void {
    if (now < this.due || this.el.hidden) return;
    this.due = now + 1000 * (this.lesson.live.every ?? EVERY);
    const n = numbers(), say = this.lesson.live.say?.(n) ?? '';
    if (this.numbers) {
      this.numbers.set(n);
      this.words!.fit(this.el.clientWidth, true);
      this.numbers.fit(this.el.clientWidth, true);
    }
    if (say === this.said) return;
    this.said = say;
    this.line.replaceChildren(...sentence(say, this.lesson.symbols));
  }
}
