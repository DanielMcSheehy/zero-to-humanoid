import { isTall, parse } from '../lesson/formula.ts';
import type { Session } from '../core/session.ts';
import type { Lesson } from '../lesson/lesson.ts';
import { formulasOf } from '../lesson/lesson.ts';
import { h } from './dom.ts';
import { FormulaView, sentence } from './formula-view.ts';
import { icon } from './hud-parts.ts';
import { saves } from './saves.ts';

const BAND = 460, HALF = 256; // pixels for a formula between the buttons, and when words and numbers stand side by side
/** Same limits as in play.css. */
const ROOMY = matchMedia('(min-width: 1240px)');
const EVERY = 0.15; // seconds: numbers that change faster cannot be read

/** One formula, in words and with numbers. */
interface Shown { el: HTMLElement; words: FormulaView; numbers: FormulaView; tall: boolean; room: number; widest: number }

/**
 * The idea of the lesson with the live numbers of the game. It can be folded away. On a wide screen the CSS puts it into
 * the free band at the top, where it covers nothing of the scene; else it stands in the goal card.
 */
export class Strip {
  readonly el: HTMLElement;
  readonly toggle: HTMLButtonElement;
  private readonly lesson: Lesson;
  private readonly formulas = new Map<string, Shown>();
  private shown: Shown | undefined;
  private readonly line = h('p', { class: 'strip-say' });
  private said = '';
  private readonly note = h('b', { class: 'strip-note' });
  private due = 0;

  constructor(lesson: Lesson) {
    this.lesson = lesson;
    const { symbols } = lesson;
    for (const [name, text] of Object.entries(formulasOf(lesson))) {
      const node = parse(text, symbols), words = new FormulaView(node, symbols, 'words', true), numbers = new FormulaView(node, symbols, 'numbers', true);
      this.formulas.set(name, { el: h('div', { class: 'strip-formula' }, words.el, numbers.el), words, numbers, tall: isTall(node), room: 0, widest: 0 });
    }
    [this.shown] = this.formulas.values();
    const close = h('button', { type: 'button', class: 'strip-close', 'aria-label': 'Hide the live formula', title: 'Hide the live formula', onclick: () => {
      const focused = document.activeElement === close;
      saves.folded = true;
      if (focused) this.toggle.focus();
    } }, icon('fold'));
    this.el = h('div', { class: 'strip', id: 'strip' }, this.shown?.el, this.line, close);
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
    const n = session.numbers(), { note = '', unknown, formula } = session.reading ?? {}, say = this.lesson.live.say?.(n) ?? '', said = `${note}|${say}`;
    const next = this.formulas.get(formula ?? '') ?? this.formulas.values().next().value;
    if (next && this.shown !== next) {
      this.shown!.el.replaceWith(next.el);
      this.shown = next;
    }
    const { shown } = this;
    if (shown) {
      shown.numbers.set(n, unknown);
      const room = this.outside && ROOMY.matches ? (shown.tall ? HALF : BAND) : this.outside ? innerWidth * 0.525 - 118 : this.el.clientWidth;
      // The letters only ever get smaller, or they would pulse with the numbers. A new place starts over.
      const same = room === shown.room;
      shown.room = room;
      shown.words.fit(room, same);
      shown.numbers.fit(room, same);
      if (!same) {
        shown.widest = 0;
        shown.el.style.removeProperty('--widest');
      }
      // Only ever wider, or the band would twitch with every digit.
      if (shown.el.offsetWidth > shown.widest) shown.el.style.setProperty('--widest', `${(shown.widest = shown.el.offsetWidth)}px`);
    }
    if (said === this.said) return;
    this.said = said;
    this.note.textContent = note;
    this.line.replaceChildren(...(note ? [this.note, ' '] : []), ...sentence(say, this.lesson.symbols));
    this.line.hidden = !note && !say;
  }
}
