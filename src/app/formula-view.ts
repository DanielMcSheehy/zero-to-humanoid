import type { Node } from '../lesson/formula.ts';
import { RELATIONS, isTall } from '../lesson/formula.ts';
import type { Numbers, Shown, Sign, Symbols } from '../lesson/lesson.ts';
import { words } from '../lesson/lesson.ts';
import { num } from '../lesson/time.ts';
import { h } from './dom.ts';
import { Text, colorOf } from './hud-parts.ts';

const MATH = 'http://www.w3.org/1998/Math/MathML';
const m = (tag: string, ...children: (Element | Text | string)[]): Element => {
  const el = document.createElementNS(MATH, tag);
  for (const child of children) el.append(child instanceof Text ? child.node : child);
  return el;
};
const TIMES = '\u00d7';
/** An operator between two things, with the same room on both sides in every font. */
function between(sign: string): Element {
  const el = m('mo', sign);
  for (const side of ['lspace', 'rspace']) el.setAttribute(side, '0.32em');
  return el;
}

/**
 * A root, or brackets around something high. Browsers can only draw these with a special mathematical font, which
 * most machines do not have, so the CSS draws them. The sign itself stays in the text, without a size, for screen readers.
 */
function drawn(kind: 'root' | 'round' | 'square' | 'bars', open: string, inside: Element[], close = ''): Element {
  const sign = (text: string) => {
    const el = m('mo', text);
    for (const [key, value] of [['stretchy', 'false'], ['lspace', '0'], ['rspace', '0'], ['class', 'sign']]) el.setAttribute(key, value);
    return el;
  };
  const el = m('mrow', sign(open), ...inside, ...(close ? [sign(close)] : []));
  el.classList.add('drawn', kind);
  return el;
}
/** Plain brackets around one line, drawn ones around more. */
const fence = (kind: 'round' | 'bars', high: boolean, inside: Element[]): Element => {
  const [open, close] = kind === 'round' ? ['(', ')'] : ['|', '|'];
  return high ? drawn(kind, open, inside, close) : m('mrow', m('mo', open), ...inside, m('mo', close));
};

export const signOf = (key: string, symbols: Symbols) => symbols[key].sign ?? key;
export const unitOf = ({ unit }: Pick<Sign, 'unit'>) => (!unit ? '' : unit === '°' ? unit : `\u00a0${unit}`);
/** What stands for a number that the player has yet to find. */
const UNKNOWN = '?';
/** A value with its unit. */
export const full = (value: number, look: Shown) => (look.text ? look.text(value) : show(value, look) + unitOf(look));
export const show = (value: number, { digits = 0, times = 1 }: Pick<Sign, 'digits' | 'times'>) => (Number.isFinite(value) ? num(value * times, digits) : '–');

/** Words in a formula. Not `mtext`: MathML takes that for empty space and moves the signs next to it. */
const named = (text: string): Element => {
  const el = m('mi', text.replaceAll(' ', '\u00a0'));
  el.setAttribute('mathvariant', 'normal'); // else single letters change to a font of their own
  return el;
};
/** `t_rest` with a small "rest". */
function letters(sign: string): Element {
  const [base, sub] = sign.split('_');
  const of = (text: string) => (/^\d/.test(text) ? m('mn', text) : named(text));
  return sub === undefined ? of(base) : m('msub', of(base), of(sub));
}

export type Mode = 'words' | 'signs' | 'numbers';
/** Below this share of their size, the letters of the strip are hard to read on a phone. */
const LEAST = 0.85;
/**
 * One formula as native MathML, which screen readers can read. `set` puts new numbers in.
 * With `split`, a formula that is too long goes on in a new line at its `=`, before its letters get too small.
 */
export class FormulaView {
  readonly el: Element;
  private readonly symbols: Symbols;
  private readonly mode: Mode;
  private most = 0;
  private readonly live: { key: string; text: Text; unit: Text | undefined; open: Text | undefined; close: Text | undefined; always: boolean }[] = [];

  constructor(node: Node, symbols: Symbols, mode: Mode, split = false) {
    this.symbols = symbols;
    this.mode = mode;
    const { is } = node, sides = split && is === 'chain' && node.ops[0] in RELATIONS ? node : undefined;
    this.el = sides ? h('span', { class: 'split' }, ...sides.of.map((side, i) => m('math', m('mrow', ...(i > 0 ? [between(RELATIONS[sides.ops[i - 1]])] : []), this.draw(side))))) : m('math', this.draw(node));
    this.el.classList.add('formula', mode);
  }
  /** True when the formula has more letters than ever before, so that it may need a smaller size. */
  set(n: Numbers, unknown: readonly string[] = []): boolean {
    let letters = 0;
    for (const { key, text, unit, open, close, always } of this.live) {
      const sign = this.symbols[key], hidden = unknown.includes(key), shown = hidden ? UNKNOWN : sign.text ? sign.text(n[key]) : show(n[key], sign), guard = !hidden && (always || shown.startsWith('\u2212'));
      text.set(shown);
      unit?.set(hidden ? '' : unitOf(sign));
      open?.set(guard ? '(' : '');
      close?.set(guard ? ')' : '');
      letters += shown.length + (open && guard ? 2 : 0);
    }
    if (letters <= this.most) return false;
    this.most = letters;
    return true;
  }

  /** Gives a long formula smaller letters, so that it stays within `room` pixels. The size is in the CSS as `--fit`. */
  fit(room: number, onlySmaller = false): void {
    const style = (this.el as MathMLElement).style, before = onlySmaller ? Number(style.getPropertyValue('--fit') || 1) : 1;
    if (!onlySmaller) {
      style.removeProperty('--fit');
      this.el.classList.remove('stacked');
    }
    const split = this.el.classList.contains('split'), width = () => (split ? this.el : this.el.firstElementChild!).getBoundingClientRect().width;
    let wide = width();
    if (split && room > 0 && (before * room) / wide < LEAST) {
      // For good: a formula that jumped between one line and two would move the scene.
      this.el.classList.add('stacked');
      wide = width();
    }
    if (room > 0 && wide > room) style.setProperty('--fit', ((0.97 * before * room) / wide).toFixed(3));
  }

  /** `guard`: a negative number needs brackets here; `unit`: also a number with a unit. */
  private draw(node: Node, guard = false, power = false): Element {
    const all = (nodes: Node[]) => nodes.map((x) => this.draw(x));
    switch (node.is) {
      case 'number': return m('mn', node.text);
      case 'word': return named(node.text);
      case 'symbol': return this.symbol(node.key, guard, power);
      case 'minus': return m('mrow', m('mo', '\u2212'), this.draw(node.of, true));
      case 'brackets': return fence('round', isTall(node.of), [this.draw(node.of)]);
      case 'over': return m('mfrac', this.draw(node.top), this.draw(node.bottom));
      case 'power': return m('msup', this.draw(node.base, true, true), this.draw(node.to));
      case 'matrix': return drawn('square', '[', [m('mtable', ...node.rows.map((row) => m('mtr', ...row.map((x) => m('mtd', this.draw(x))))))], ']');
      case 'call': {
        if (node.name === 'sqrt') return drawn('root', '√', all(node.of));
        if (node.name === 'sum') return m('mrow', m('mo', 'Σ'), ...all(node.of));
        if (node.name === 'change') return m('mrow', m('mo', 'Δ'), ...all(node.of));
        if (node.name === 'abs') return fence('bars', isTall(node), all(node.of));
        const inside = node.of.flatMap((x, i) => (i === 0 ? [this.draw(x)] : [m('mo', ','), this.draw(x)]));
        // The brackets ⌊ ⌋ say nothing to a beginner.
        const name = node.name === 'floor' ? (this.mode === 'words' ? 'whole steps in ' : 'whole') : node.name;
        return m('mrow', named(name), fence('round', isTall(node), inside));
      }
      case 'chain': {
        const parts: Element[] = [];
        node.of.forEach((x, i) => {
          const op = node.ops[i - 1];
          const spoken = op === '' && (x.is === 'word' || node.of[i - 1].is === 'word');
          // Words get a space. Numbers side by side would run together: 2 pi f becomes 2 × π × 3.
          if (spoken) {
            const space = m('mspace');
            space.setAttribute('width', '0.3em');
            parts.push(space);
          } else if (i > 0) parts.push(op === '' && this.mode === 'signs' ? m('mspace') : between(op === '*' || op === '' ? TIMES : op === '-' ? '\u2212' : RELATIONS[op] ?? op));
          // In a - y * b, a negative y needs its brackets because of what stands before the product.
          parts.push(this.draw(x, i === 0 ? guard : !spoken && !(op in RELATIONS)));
        });
        return m('mrow', ...parts);
      }
    }
  }
  private symbol(key: string, guard: boolean, power: boolean): Element {
    const sign = this.symbols[key], parts: Element[] = [];
    if (this.mode === 'words') parts.push(named(sign.name));
    else if (this.mode === 'signs') parts.push(letters(signOf(key, this.symbols)));
    else {
      const text = new Text(), open = guard ? new Text() : undefined, close = guard ? new Text() : undefined, unit = sign.unit && !sign.text ? new Text() : undefined, always = power && (sign.unit ?? sign.text) !== undefined;
      this.live.push({ key, text, unit, open, close, always });
      if (open) parts.push(m('mtext', open));
      parts.push(m('mn', text));
      if (unit) parts.push(m('mtext', unit));
      if (close) parts.push(m('mtext', close));
    }
    const el = m('mrow', ...parts);
    el.classList.add('q');
    if (sign.color) el.setAttribute('style', `--c: ${colorOf(sign.color)}`);
    return el;
  }
}

/** A line of text with its coloured words. */
export function sentence(text: string, symbols: Symbols): (Node_ | string)[] {
  return words(text).map(({ text: part, key }) => {
    if (key === undefined) return part;
    const color = key in symbols ? symbols[key].color : key;
    return h('b', { class: 'q', style: color && `--c: var(--${color})` }, part === key && key in symbols ? signOf(key, symbols).replace('_', ' ') : part);
  });
}
type Node_ = globalThis.Node;
