import { isTall, parse } from '../lesson/formula.ts';
import type { Session } from '../core/session.ts';
import type { Lesson } from '../lesson/lesson.ts';
import { h } from './dom.ts';
import { FormulaView, sentence } from './formula-view.ts';
import { icon } from './hud-parts.ts';
import { saves } from './saves.ts';

const BAND = 460, HALF = 256; // pixels for a formula between the buttons, and when words and numbers stand side by side
/** Same limits as in play.css. */
const ROOMY = matchMedia('(min-width: 1240px)');
const EVERY = 0.15; // seconds: numbers that change faster cannot be read

/**
 * The idea of the lesson with the live numbers of the game. It can be folded away. On a wide screen the CSS puts it into
 * the free band at the top, where it covers nothing of the scene; else it stands in the goal card.
 */
export class Strip {
  readonly el: HTMLElement;
  readonly toggle: HTMLButtonElement;
  private readonly lesson: Lesson;
  private readonly words: FormulaView | undefined;
  private readonly numbers: FormulaView | undefined;
  private readonly line = h('p', { class: 'strip-say' });
  private readonly formula: HTMLElement | undefined;
  private readonly tall: boolean;
  private room = 0;
  private widest = 0;
  private said = '';
  private readonly note = h('b', { class: 'strip-note' });
  private due = 0;

  constructor(lesson: Lesson) {
    this.lesson = lesson;
    const { live, symbols } = lesson, node = live.formula === undefined ? undefined : parse(live.formula, symbols);
    this.tall = node !== undefined && isTall(node);
    this.words = node && new FormulaView(node, symbols, 'words', true);
    this.numbers = node && new FormulaView(node, symbols, 'numbers', true);
    this.formula = node && h('div', { class: 'strip-formula' }, this.words!.el, this.numbers!.el);
    const close = h('button', { type: 'button', class: 'strip-close', 'aria-label': 'Hide the live formula', title: 'Hide the live formula', onclick: () => {
      const focused = document.activeElement === close;
      saves.folded = true;
      if (focused) this.toggle.focus();
    } }, icon('fold'));
    this.el = h('div', { class: 'strip', id: 'strip' }, this.formula, this.line, close);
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
  /** Not in the goal card but above the scene, where the view has to make room. */
  get outside(): boolean { return !this.el.hidden && getComputedStyle(this.el).position === 'fixed'; }
  draw(now: number, session: Pick<Session, 'numbers' | 'reading'>): void {
    if (now < this.due || this.el.hidden) return;
    this.due = now + 1000 * (this.lesson.live.every ?? EVERY);
    const n = session.numbers(), { note = '', unknown } = session.reading ?? {}, say = this.lesson.live.say?.(n) ?? '', said = `${note}|${say}`;
    if (this.numbers) {
      this.numbers.set(n, unknown);
      const room = this.outside && ROOMY.matches ? (this.tall ? HALF : BAND) : this.outside ? innerWidth * 0.525 - 118 : this.el.clientWidth;
      // The letters only ever get smaller, or they would pulse with the numbers. A new place starts over.
      const same = room === this.room;
      this.room = room;
      this.words!.fit(room, same);
      this.numbers.fit(room, same);
      if (!same) {
        this.widest = 0;
        this.formula!.style.removeProperty('--widest');
      }
      // Only ever wider, or the band would twitch with every digit.
      if (this.formula!.offsetWidth > this.widest) this.formula!.style.setProperty('--widest', `${(this.widest = this.formula!.offsetWidth)}px`);
    }
    if (said === this.said) return;
    this.said = said;
    this.note.textContent = note;
    this.line.replaceChildren(...(note ? [this.note, ' '] : []), ...sentence(say, this.lesson.symbols));
    this.line.hidden = !note && !say;
  }
}
