import type { MainModule } from '../src/core/mujoco.ts';
import type { Drag, Numbers, Step, Symbols, Teaching } from '../src/lesson/lesson.ts';
import { numbersOf, reachable, secondsOf, shownAs, sliderOf, stillOf } from '../src/lesson/lesson.ts';
import { Pen } from '../src/lesson/pen.ts';
import type { Ink } from '../src/lesson/pen.ts';
import { drawStep } from '../src/lesson/picture.ts';
import { ScenePicture } from '../src/lesson/scene.ts';
import { Canvas, SIZES } from './lesson-canvas.ts';

/*
 * Draws every step of a lesson as densely as a player can see it. A part that is only wrong for one frame, such as a bar
 * of negative length while it starts to grow, stops the picture there and passes every look at a few moments.
 */
/** Moments in a second. Desk and phone take turns, so each has the 60 of the game, and together they see twice as many. */
const RATE = 120;
/** Between the ends of a knob, every stop of its slider is drawn at least at so many moments, each time at others. All stops together cover the loop as densely as one end. */
const MOMENTS = 24;
const GOLDEN = 0.618034;
const BOTH = ['desk', 'phone'] as const, ONE = ['desk'] as const; // a 3D part stands in the same place on every screen

/** Everything in a lesson that draws. A number that is NaN or endless is caught here: an endless arc would never return. */
const DRAWS = ['at', 'fade', 'window', 'disc', 'box', 'bar', 'shape', 'area', 'line', 'arc', 'arrow', 'twist', 'spin', 'measure', 'spot', 'label', 'text', 'floor'] as const satisfies (keyof Pen)[];
class WatchedPen extends Pen {}
for (const name of DRAWS) {
  const draw = Pen.prototype[name] as (...args: unknown[]) => void;
  Object.defineProperty(WatchedPen.prototype, name, { value(this: Pen, ...args: unknown[]) {
    for (const arg of args) {
      const bad = endless(arg);
      if (bad !== undefined) throw new Error(`p.${name} gets ${bad}`);
    }
    draw.apply(this, args);
  } });
}
/** The first number in it that is NaN or endless. */
function endless(x: unknown): number | undefined {
  if (typeof x === 'number') return Number.isFinite(x) ? undefined : x;
  if (typeof x !== 'object' || x === null) return undefined;
  if (Array.isArray(x)) {
    for (const v of x) {
      const bad = endless(v);
      if (bad !== undefined) return bad;
    }
  } else for (const key in x) {
    const bad = endless((x as Record<string, unknown>)[key]);
    if (bad !== undefined) return bad;
  }
  return undefined;
}

/** The numbers that the page writes next to the picture. */
function checkNumbers(n: Numbers, step: Step, symbols: Symbols): void {
  for (const key in n) if (!Number.isFinite(n[key])) throw new Error(`the number "${key}" is ${n[key]}`);
  for (const key in n) {
    const drag = step.drag?.[key], text = (drag ? shownAs(key, drag, symbols) : symbols[key])?.text?.(n[key]);
    if (text !== undefined && /NaN|undefined|Infinity/.test(text)) throw new Error(`the number "${key}" is written "${text}"`);
  }
}

function checkScene(scene: ScenePicture, step: Step): void {
  scene.viz.root.updateMatrixWorld(true);
  scene.viz.root.traverseVisible((part) => {
    for (const v of part.matrixWorld.elements) if (!Number.isFinite(v)) throw new Error(`a part of the machine is at ${v}`);
  });
  for (const { visible, text, pos } of scene.viz.labels) {
    if (visible && (!Number.isFinite(pos.x + pos.y + pos.z) || /NaN|undefined|Infinity/.test(text))) throw new Error(`the label "${text}" is at ${pos.x}, ${pos.y}, ${pos.z}`);
  }
  for (const { on } of Object.values(step.drag ?? {})) if (on && !Number.isFinite(scene.spot(on).length())) throw new Error(`the knob on "${on}" has no place`);
}

const stopsOf = (drag: Drag): number[] => {
  const { stops, valueAt } = sliderOf(drag);
  return Array.from({ length: stops + 1 }, (_, i) => reachable(drag, valueAt(i)));
};

/** Where the knobs are, and for which moments: all of the loop, or a few that change from stop to stop. */
function* placesOf(step: Step): Generator<{ dragged: Numbers; times: readonly number[] }> {
  const seconds = secondsOf(step), ways = Object.entries(step.drag ?? {});
  const all = Array.from({ length: Math.ceil(seconds * RATE) }, (_, i) => i / RATE);
  all.push(stillOf(step));
  yield { dragged: {}, times: all };
  const ends: Numbers[] = ways.flatMap(([key, { min, max }]) => [{ [key]: min }, { [key]: max }]);
  if (ways.length === 2) {
    const [[a, da], [b, db]] = ways;
    for (const x of [da.min, da.max]) for (const y of [db.min, db.max]) ends.push({ [a]: x, [b]: y });
  }
  for (const dragged of ends) yield { dragged, times: all };
  let phase = 0;
  for (const [key, drag] of ways) {
    const others: Numbers[] = [{}, ...ways.filter(([other]) => other !== key).flatMap(([other, { min, max }]) => [{ [other]: min }, { [other]: max }])];
    const between = stopsOf(drag).slice(1, -1), moments = Math.max(MOMENTS, Math.ceil(all.length / between.length));
    for (const other of others) for (const value of between) {
      phase = (phase + GOLDEN) % 1;
      const start = phase;
      yield { dragged: { ...other, [key]: value }, times: Array.from({ length: moments }, (_, i) => ((i + start) / moments) * seconds) };
    }
  }
}

/** Every fault of a lesson once, with the first moment that has it. */
export function checkFrames(lesson: Teaching, mj: MainModule): string[] {
  const wrong: string[] = [];
  lesson.steps.forEach((step, i) => {
    const found = new Map<string, { first: string; count: number }>();
    const scene = step.scene && new ScenePicture(mj, step.scene), pen = new WatchedPen();
    const note = (problem: string, t: number, dragged: Numbers, size: string) => {
      const knobs = Object.entries(step.drag ?? {}).map(([key, { value }]) => `, ${key} = ${+(dragged[key] ?? value).toPrecision(6)}`).join('');
      const kind = problem.replace(/-?\d+(\.\d+)?/g, '#'), known = found.get(kind);
      if (known) known.count++;
      else found.set(kind, { first: `step ${i + 1} at ${t.toFixed(3)} s${knobs}, ${size}: ${problem}`, count: 1 });
    };
    try {
      for (const { dragged, times } of placesOf(step)) {
        const ask = Object.keys(dragged).length === 0;
        const sizes = scene ? ONE : BOTH;
        for (const [turn, size] of sizes.entries()) {
          const [width, height] = SIZES[size];
          pen.glide = [];
          for (let k = turn; k < times.length; k += sizes.length) {
            const t = times[k], canvas = new Canvas();
            try {
              const n = numbersOf(step, t, dragged);
              checkNumbers(n, step, lesson.symbols);
              if (scene) {
                scene.show(t, n);
                checkScene(scene, step);
              } else {
                pen.begin(canvas as unknown as Ink, width, height, 0x5f86ab);
                drawStep(pen, step, t, n, { ask });
              }
            } catch (error) {
              canvas.problems.add((error as Error).message);
            }
            for (const problem of canvas.problems) note(problem, t, dragged, size);
          }
        }
      }
    } finally {
      scene?.dispose();
    }
    for (const { first, count } of found.values()) wrong.push(`${first} (pictures: ${count})`);
  });
  return wrong;
}
