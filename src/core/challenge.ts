import type { Ros } from '../ros/graph.ts';
import type { Viz } from '../viz/viz.ts';
import type { ControlSpecs, LiveControls, Point } from './controls.ts';
import type { Hud } from './hud.ts';
import type { Rng } from './rng.ts';
import type { Sim } from './sim.ts';
import type { SolutionScript, Solver } from './solution.ts';

export type Sfx = 'tap' | 'pop' | 'thud' | 'ding' | 'whoosh' | 'fail' | 'win' | 'level';

/** Everything `start` gets. Destructure what you need. */
export interface Context<C extends ControlSpecs> {
  sim: Sim;
  /** `controls.name.value` is what the player is doing right now. */
  controls: LiveControls<C>;
  /** Arrows, trails, zones, labels: see docs/AUTHORING.md. Freed automatically. */
  viz: Viz;
  /** Plots and gauges next to the scene. */
  hud: Hud;
  /** Seeded. The first attempt and the solution always get the same numbers, every other try its own. */
  rng: Rng;
  /** The in-browser ROS 2 graph. Touching it adds the inspector button. */
  readonly ros: Ros;
  /** Shows a short line to the player for a few seconds, such as "Stalled: too heavy at this distance". */
  tell(text: string): void;
  /** Ends the attempt with a reason; the player gets a "Try again" button. */
  fail(reason: string): void;
  sfx(name: Sfx, volume?: number): void;
  /**
   * Makes a progress meter that fills while `ok` is true for `seconds` in a row, and empties otherwise. Call once per step.
   * It stays full while `ok` is true. With `again` it starts from zero after it was full, for the next round.
   */
  hold(seconds: number, options?: { again?: boolean }): (ok: boolean) => number;
}

export interface Run {
  /** Before every physics step. Apply forces and set actuators here. */
  step?(dt: number): void;
  /** Before every drawn frame. Update arrows, labels and gauges here. */
  frame?(): void;
  /** After every physics step: 0 to 1. Reaching 1 passes the challenge. */
  progress(): number;
  /** Fills in the numbers that the lesson shows during the game and after a win: `n.F = hand.force.length()`. Only reads. */
  live?(n: Record<string, number>): Reading | void;
}

/** What the strip should know about its numbers. */
export interface Reading {
  /** One or two words in front, when the numbers are not from this moment: 'Example', 'Last run'. */
  note?: string;
  /** Symbols that the player has yet to find out. The strip shows them as "?". */
  unknown?: readonly string[];
  /** The name of the formula that fits now, when the lesson has several. Left out, it is the first. */
  formula?: string;
}

export interface Challenge<C extends ControlSpecs = ControlSpecs, R extends Run = Run> {
  /** One line that makes the player curious. */
  hook: string;
  /** One line: what to achieve. */
  goal: string;
  /** Shown on success: why this matters on a real robot. */
  why: string;
  /** One to three, from a nudge to nearly the answer. */
  hints: readonly [string, string?, string?];
  /** Declare what is not simulated by MuJoCo itself, in one plain sentence. */
  simplified?: string;
  /** `follow` names a body: the whole view slides along with it, level. */
  camera: { from: Point; look: Point; fov?: number; follow?: string };
  /** Size of the mat in metres, and its grid spacing. Default 2.4 x 1.6 with 0.1. */
  mat?: { size: readonly [x: number, y: number]; grid?: number };
  seed?: number;
  /** The MJCF, usually from `bench()`. A function gets the start values of the controls, for `rebuild` controls. */
  mjcf: string | ((controls: LiveControls<C>, rng: Rng) => string);
  /** Files the MJCF refers to: `{ 'hand.stl': () => import('./hand.stl?inline') }`. Text files use `?raw`. */
  files?: Readonly<Record<string, () => Promise<{ default: string }>>>;
  controls: C;
  /** Runs once per attempt. Look up handles, create visuals, return the hooks. */
  start(ctx: Context<C>): R;
  /** Solves the challenge from a fresh start through the player's controls. `yield` every action. */
  solution(s: Solver<C, R>): SolutionScript;
}

/** Types everything from the controls and from what `start` returns. The file name is the challenge id. */
export function defineChallenge<const C extends ControlSpecs, R extends Run>(challenge: Challenge<C, R>): Challenge<C, R> {
  return challenge;
}

export type AnyChallenge = Challenge<any, any>;
