import type { Quantity } from '../viz/palette.ts';
import { h } from './dom.ts';

const ICONS = {
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  next: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  pause: '<path d="M8.5 6v12M15.5 6v12"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  slow: '<path d="M4 17.5h14.5c1.5 0 2.5-1 2.5-2.2 0-1-.8-1.8-1.8-1.8H18"/><path d="M5 17.5a6.5 6.5 0 1 1 13 0"/><path d="M11.5 17.5a2.5 2.5 0 1 0-2.5-2.5M19.5 13.5V10"/>',
  reset: '<path d="M5 12a7 7 0 1 0 2.3-5.2"/><path d="M4.5 4.5v4.3h4.3"/>',
  view: '<path d="M4 9V6.5A2.5 2.5 0 0 1 6.5 4H9M15 4h2.5A2.5 2.5 0 0 1 20 6.5V9M20 15v2.5a2.5 2.5 0 0 1-2.5 2.5H15M9 20H6.5A2.5 2.5 0 0 1 4 17.5V15"/><circle cx="12" cy="12" r="2.2"/>',
  sound: '<path d="M4.5 9.5v5H8l4.5 3.7V5.8L8 9.5z" fill="currentColor"/><path d="M16 9.2a4 4 0 0 1 0 5.6M18.5 6.7a7.5 7.5 0 0 1 0 10.6"/>',
  muted: '<path d="M4.5 9.5v5H8l4.5 3.7V5.8L8 9.5z" fill="currentColor"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  hint: '<path d="M9 17.5h6M10 20.5h4"/><path d="M8.8 14.5a6 6 0 1 1 6.4 0c-.5.4-.7.9-.7 1.5h-5c0-.6-.2-1.1-.7-1.5z"/>',
  solution: '<path d="M8 11.5V5.7a1.6 1.6 0 0 1 3.2 0v4.8M11.2 10V8.8a1.6 1.6 0 0 1 3.2 0V11M14.4 10.6a1.6 1.6 0 0 1 3.2 0v3.6a6 6 0 0 1-6 6c-2.2 0-3.6-.9-4.7-2.6l-2.3-3.7a1.5 1.5 0 0 1 2.5-1.7L8 13.5"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor"/>',
  graph: '<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="7" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.5 7h7M7.2 9.2l3.5 6.5M16.8 9.2l-3.5 6.5"/>',
  learn: '<path d="M12 7.2C10.3 5.6 7.7 5 4 5.2v12.6c3.7-.2 6.3.4 8 2 1.7-1.6 4.3-2.2 8-2V5.2c-3.7-.2-6.3.4-8 2zM12 7.2v12.6"/>',
  fold: '<path d="m6.5 14.5 5.5-5.5 5.5 5.5"/>',
  close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  move: '<path d="M12 3.5v17M3.5 12h17M12 3.5 9.5 6M12 3.5 14.5 6M12 20.5 9.5 18M12 20.5l2.5-2.5M3.5 12 6 9.5M3.5 12 6 14.5M20.5 12 18 9.5M20.5 12 18 14.5"/>',
  check: '<path d="m5.5 12.5 4.5 4.5 8.5-9.5"/>',
  menu: '<rect x="4.5" y="4.5" width="6" height="6" rx="1.5"/><rect x="13.5" y="4.5" width="6" height="6" rx="1.5"/><rect x="4.5" y="13.5" width="6" height="6" rx="1.5"/><rect x="13.5" y="13.5" width="6" height="6" rx="1.5"/>',
} as const;
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): HTMLElement {
  const el = h('span', { class: 'icon', 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return el;
}

export const colorOf = (q: Quantity) => `var(--${q})`;

/** Number of digits that makes the smallest visible change readable. */
export const digitsOf = (min: number, max: number) => (max - min >= 50 ? 0 : max - min >= 5 ? 1 : 2);
/** Like toFixed, but never "-0". */
export const fixed = (value: number, digits: number) => value.toFixed(digits).replace(/^-(0(\.0*)?)$/, '$1');

/** Text that touches the page only when it changes. */
export class Text {
  readonly node = document.createTextNode('');
  private shown = '';
  set(text: string): void {
    if (text === this.shown) return;
    this.shown = text;
    this.node.data = text;
  }
}
