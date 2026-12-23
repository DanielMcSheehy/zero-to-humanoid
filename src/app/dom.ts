type Props = Record<string, unknown>;
type Child = Node | string | number | null | undefined | false;

/** Builds an element: `h('button', { class: 'chip', onclick: go }, 'Go')`. `on*` keys are listeners, the rest attributes. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(typeof child === 'number' ? String(child) : child);
  return el;
}

/** A mounted screen or widget. */
export interface Mounted { dispose(): void }

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
