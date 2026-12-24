import type { Drag, Numbers, Step } from './lesson.ts';
import { numbersOf, shareOf, valueAt } from './lesson.ts';
import type { Pen } from './pen.ts';

/** What the page knows about the knobs: which one is held, and whether they still ask to be touched. */
export interface Knobs { held?: string; ask?: boolean }

/** One moment of a 2D step, as the page shows it: the picture, the yellow knobs, and the labels on top. Call `pen.begin` before. */
export function drawStep(pen: Pen, step: Step, t: number, n: Numbers, knobs: Knobs = {}): void {
  step.draw!(pen, t, n);
  for (const key in step.drag) if (step.drag[key].at) knob(pen, step, key, step.drag[key], t, n, knobs);
  pen.end();
}

/** Yellow is whatever the player can move. It asks to be touched until it has been. */
function knob(pen: Pen, step: Step, key: string, drag: Drag, t: number, n: Numbers, { held, ask }: Knobs): void {
  const [x, y] = drag.at!(n), r = Math.max(0.36, 15 / pen.unit);
  if (ask) for (const k of [0, 0.5]) pen.spot(x, y, r * 2.2, (t * 0.7 + k) % 1);
  pen.disc(x, y, r * (held === key ? 1.15 : 1), { fill: 'player' });
  const share = shareOf(drag, n[key]), up = share <= 0.98 ? 1 : -1, [ax, ay] = drag.at!(numbersOf(step, t, { ...n, [key]: valueAt(drag, share + 0.02 * up) }));
  const turn = Math.atan2((ay - y) * up, (ax - x) * up);
  for (const way of [0, Math.PI]) pen.at(x, y, { turn: turn + way }, () => pen.line([[r * 0.3, r * 0.34], [r * 0.62, 0], [r * 0.3, -r * 0.34]], '#5a3c00', { width: 0.09 }));
}
