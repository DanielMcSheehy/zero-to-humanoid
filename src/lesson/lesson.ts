import type { Point } from '../core/controls.ts';
import type { Sim } from '../core/sim.ts';
import type { Quantity } from '../viz/palette.ts';
import type { Viz } from '../viz/viz.ts';
import type { Pen } from './pen.ts';

/** Named numbers: what the player drags, what a formula shows, what the running game reports. */
export type Numbers = Record<string, number>;

export interface Sign {
  /** What it is, in one or two plain words: "distance". The formula in words uses it. */
  name: string;
  /** The colour of the thing it stands for in the picture. Leave out for plain numbers. */
  color?: Quantity;
  unit?: string;
  /** Digits after the point. Default 0. */
  digits?: number;
  /** Shown value = value * times. Keep numbers in SI units and show 0.35 m as 35 cm, 0.25 as 25 %, radians as degrees. */
  times?: number;
  /** The whole text of a value, unit included, when digits and unit cannot say it: 4700 as `4.7 kΩ`, 1000 as `×1000`. */
  text?(value: number): string;
  /** How it is written, when the key is not enough: `t_rest`, `Δx`, `ω`. */
  sign?: string;
}
export type Symbols = Readonly<Record<string, Sign>>;

/** One thing the player can move. `at` is where its yellow knob sits in the picture. */
export interface Drag {
  label: string;
  min: number;
  max: number;
  value: number;
  step?: number;
  /** Equal ways multiply by the same factor, for values from 10 to 10000. They have two significant digits, and `step` does not count. */
  log?: boolean;
  /** How the slider shows its value. Left out, it is shown like the symbol with the same name. */
  unit?: string;
  digits?: number;
  times?: number;
  text?(value: number): string;
  at?(n: Numbers): readonly [x: number, y: number];
  /** In a 3D picture: the site or body of the MJCF that carries the knob. */
  on?: string;
}

/** A 3D picture on the game's own stage, for ideas that need depth. Joints are posed, not simulated. */
export interface Scene {
  camera: { from: Point; look: Point; fov?: number };
  mat?: { size: readonly [x: number, y: number]; grid?: number };
  mjcf: string;
  /** Look up handles and create visuals once. The returned function poses everything for a moment. */
  start(ctx: { sim: Sim; viz: Viz }): (t: number, n: Numbers) => void;
}

export interface Step {
  /** One or two short sentences. `{r:distance}` colours a word like the symbol `r`. */
  say: string;
  /** The picture in words, for players who do not see it. */
  alt: string;
  /** Length of the loop. Default 6. */
  seconds?: number;
  /** The moment that explains most, shown when the player wants no motion. Default: the middle. */
  still?: number;
  /** Draws the moment `t` with the numbers `n`. Must depend on nothing else. */
  draw?(p: Pen, t: number, n: Numbers): void;
  scene?: Scene;
  /** What the player can move, by name. At most two; one is better. */
  drag?: Readonly<Record<string, Drag>>;
  /** Everything that follows from the time and from what the player drags. */
  numbers?(d: Numbers, t: number): Numbers;
  /** Shown in words, in symbols and with the numbers of this moment. */
  formula?: string;
  /** What happens when one symbol doubles, in plain words. */
  twice?: string;
  /** For ideas without an honest formula: the rule that engineers use. */
  rule?: string;
  /** What you type on a real machine, or a few lines of a file. It may follow the numbers of this moment. */
  code?: string | ((n: Numbers) => string);
}

/** What the page shows step by step. */
export interface Teaching {
  symbols: Symbols;
  steps: readonly Step[];
}
export interface Lesson extends Teaching {
  /** The strip in the game. Its numbers come from `live` in the challenge. */
  live: {
    /** Several by name, when the tool changes on the way: `live` in the challenge returns `{ formula: 'cone' }`. The first is shown until then. */
    formula?: string | Readonly<Record<string, string>>;
    /** Seconds between two readings, for numbers that jump. Default 0.15. */
    every?: number;
    /** A short line next to it: a rule, or what is needed right now. */
    say?(n: Numbers): string;
  };
  /** Why it worked, after a win, with the last numbers of `live`. */
  won(n: Numbers): string;
}

/** The file name is the id of the challenge: `src/packs/l1/torque.lesson.ts`. */
export const defineLesson = (lesson: Lesson): Lesson => lesson;
/** A lesson beside the levels, without a game. Its id is in an `Extra` section of docs/CURRICULUM.md. */
export const defineExtra = (lesson: Teaching): Teaching => lesson;

export const SECONDS = 6;
export const secondsOf = (step: Step) => step.seconds ?? SECONDS;
export const stillOf = (step: Step) => step.still ?? secondsOf(step) / 2;

export type Shown = Pick<Sign, 'unit' | 'digits' | 'times' | 'text'>;
/** How a drag shows its value: with a unit of its own, or like its symbol, so that slider, picture and formula agree. */
export function shownAs(key: string, drag: Drag, symbols: Symbols): Shown {
  const own = drag.unit !== undefined || drag.times !== undefined || drag.text !== undefined, like = own ? undefined : symbols[key];
  return { unit: drag.unit ?? like?.unit, digits: drag.digits ?? like?.digits, times: drag.times ?? like?.times, text: drag.text ?? like?.text };
}

/** The nearest value that the player can really reach: inside the range, and on a step. The end of the range is always one. */
export function reachable({ min, max, step, log }: Range, value: number): number {
  const v = Math.min(max, Math.max(min, value)), near = log ? Math.max(min, Number(v.toPrecision(2))) : step ? min + Math.round((v - min) / step) * step : v;
  return max - v <= Math.abs(near - v) ? max : near;
}
type Range = Pick<Drag, 'min' | 'max' | 'step' | 'log'>;
/** The value at a share of the way from min to max, 0 to 1, and back. */
export const valueAt = ({ min, max, log }: Range, share: number) => (log ? min * (max / min) ** share : min + (max - min) * share);
export const shareOf = ({ min, max, log }: Range, value: number) => (log ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min));

/**
 * The slider of a drag counts whole stops. With `min`, `max` and `step` of its own, a browser leaves out the last stop
 * when rounding puts it just above `max`. With `log`, a stop is at least 10 % more, which always changes two digits.
 */
export function sliderOf(drag: Range): { stops: number; valueAt(stop: number): number; stopAt(value: number): number } {
  const { min, max, step, log } = drag;
  if (step && !log) {
    const stops = Math.max(1, Math.ceil((max - min) / step - 1e-6));
    return { stops, valueAt: (stop) => stop >= stops ? max : min + stop * step, stopAt: (value) => value >= max ? stops : Math.round((value - min) / step) };
  }
  const stops = log ? Math.floor(Math.min(100, Math.log(max / min) / Math.log(1.1))) || 1 : 100;
  return { stops, valueAt: (stop) => valueAt(drag, stop / stops), stopAt: (value) => Math.round(shareOf(drag, value) * stops) };
}
/** The formulas of the strip by name. One alone has the name ''. */
export const formulasOf = ({ live: { formula } }: Lesson): Readonly<Record<string, string>> => (formula === undefined ? {} : typeof formula === 'string' ? { '': formula } : formula);

/** All numbers of a step at one moment. `dragged` holds what the player has moved so far. */
export function numbersOf(step: Step, t: number, dragged: Numbers = {}): Numbers {
  const d: Numbers = {};
  for (const [key, { value }] of Object.entries(step.drag ?? {})) d[key] = dragged[key] ?? value;
  return Object.assign(d, step.numbers?.(d, t));
}

/** The code of a step at one moment. */
export const codeOf = ({ code = '' }: Step, n: Numbers): string => (typeof code === 'string' ? code : code(n));

/** A text cut at its coloured words: `Pull {r:further out}.` */
export function words(text: string): { text: string; key?: string }[] {
  return text.split(/(\{[^{}]+\})/).filter(Boolean).map((part) => {
    const m = /^\{([\p{L}\p{N}_]+)(?::([^{}]+))?\}$/u.exec(part);
    return m ? { text: m[2] ?? m[1], key: m[1] } : { text: part };
  });
}
