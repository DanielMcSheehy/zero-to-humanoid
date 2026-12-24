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
  /** How the slider shows its value. Left out, it is shown like the symbol with the same name. */
  unit?: string;
  digits?: number;
  times?: number;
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
}

export interface Lesson {
  symbols: Symbols;
  steps: readonly Step[];
  /** The strip in the game. Its numbers come from `live` in the challenge. */
  live: {
    formula?: string;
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

export const SECONDS = 6;
export const secondsOf = (step: Step) => step.seconds ?? SECONDS;
export const stillOf = (step: Step) => step.still ?? secondsOf(step) / 2;

/** How a drag shows its value: with a unit of its own, or like its symbol, so that slider, picture and formula agree. */
export function shownAs(key: string, drag: Drag, symbols: Symbols): Pick<Sign, 'unit' | 'digits' | 'times'> {
  const own = drag.unit !== undefined || drag.times !== undefined, like = own ? undefined : symbols[key];
  return { unit: drag.unit ?? like?.unit, digits: drag.digits ?? like?.digits, times: drag.times ?? like?.times };
}

/** The nearest value that the player can really reach: inside the range, and on a step. */
export function reachable({ min, max, step }: Pick<Drag, 'min' | 'max' | 'step'>, value: number): number {
  return Math.min(max, Math.max(min, step ? min + Math.round((value - min) / step) * step : value));
}

/** All numbers of a step at one moment. `dragged` holds what the player has moved so far. */
export function numbersOf(step: Step, t: number, dragged: Numbers = {}): Numbers {
  const d: Numbers = {};
  for (const [key, { value }] of Object.entries(step.drag ?? {})) d[key] = dragged[key] ?? value;
  return Object.assign(d, step.numbers?.(d, t));
}

/** A text cut at its coloured words: `Pull {r:further out}.` */
export function words(text: string): { text: string; key?: string }[] {
  return text.split(/(\{[^{}]+\})/).filter(Boolean).map((part) => {
    const m = /^\{(\w+)(?::([^{}]+))?\}$/.exec(part);
    return m ? { text: m[2] ?? m[1], key: m[1] } : { text: part };
  });
}
