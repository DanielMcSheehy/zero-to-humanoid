import { describe, expect, it } from 'vitest';
import { compute, parse, wrongIn } from '../src/lesson/formula.ts';
import type { Lesson } from '../src/lesson/lesson.ts';
import { defineLesson, numbersOf, reachable, shareOf, shownAs, sliderOf, valueAt, words } from '../src/lesson/lesson.ts';
import { checkFrames } from './lesson-frames.ts';
import { checkLesson } from './lesson-proof.ts';
import { Pen } from '../src/lesson/pen.ts';
import type { Ink } from '../src/lesson/pen.ts';
import { DEG, noise, num, track } from '../src/lesson/time.ts';
import { loadMujoco } from '../src/core/mujoco.ts';

const symbols = { F: { name: 'pull', color: 'force' }, r: { name: 'distance', color: 'signal' }, T: { name: 'torque', color: 'torque' } } as const;
const value = (source: string, n = {}) => compute(parse(source, Object.fromEntries(Object.keys(n).map((key) => [key, { name: key }]))), n);

describe('formulas', () => {
  it.each([
    ['1 / 2 * m * v^2', { m: 4, v: 3 }, 18],
    ['p + K * (z - p)', { p: 2, z: 2.4, K: 0.25 }, 2.1],
    ['a - b - c', { a: 9, b: 3, c: 2 }, 4],
    ['1 / (2 pi) * sqrt(k / m)', { k: 100, m: 1 }, 10 / (2 * Math.PI)],
    ['-x^2', { x: 3 }, -9],
    ['floor(a / b)', { a: 65, b: 30 }, 2],
    ['floor(a / b)', { a: 0.1 * 3, b: 0.1 }, 3],
    ['a / b / c', { a: 12, b: 3, c: 2 }, 2],
    ['atan2(y, x)', { x: 0, y: 1 }, Math.PI / 2],
  ])('%s', (source, n, result) => expect(value(source, n)).toBeCloseTo(result, 9));

  it('says where it cannot read on', () => {
    expect(() => parse('F * q', symbols)).toThrow(/"q" is not explained/);
    expect(() => parse('F * (r', symbols)).toThrow(/"\)" is missing/);
    expect(() => parse('F * ', symbols)).toThrow(/ends too early/);
    expect(() => parse('F $ r', symbols)).toThrow(/cannot read/);
  });
  it('finds a sum that is wrong, and trusts a rough one', () => {
    const n = { F: 60, r: 0.35, T: 21 };
    expect(wrongIn(parse('T = F * r', symbols), n)).toBeUndefined();
    expect(wrongIn(parse('T = F * r', symbols), { ...n, T: 24 })).toMatch(/24 = 21/);
    expect(wrongIn(parse('T ~ F * r', symbols), { ...n, T: 24 })).toBeUndefined();
    expect(wrongIn(parse('T > F * r', symbols), { ...n, T: 20 })).toMatch(/not true/);
    expect(wrongIn(parse('T = F * r', symbols), { F: 60, r: 0.35 })).toMatch(/"T"/);
  });
});

it('coloured words come out of a sentence', () => {
  expect(words('Pull {r:further out}, {T}.')).toEqual([{ text: 'Pull ' }, { text: 'further out', key: 'r' }, { text: ', ' }, { text: 'T', key: 'T' }, { text: '.' }]);
  expect(words('{θ:lean} and {Δx_1}')).toEqual([{ text: 'lean', key: 'θ' }, { text: ' and ' }, { text: 'Δx_1', key: 'Δx_1' }]);
});

it('time helpers are the same every time', () => {
  expect(track(1, [[0, 0], [2, 4]])).toBe(2);
  expect(track(9, [[0, 0], [2, 4]])).toBe(4);
  expect(num(-0.04, 1)).toBe('0.0');
  const many = Array.from({ length: 2000 }, (_, i) => noise(i)), mean = many.reduce((a, b) => a + b) / 2000;
  expect(many[7]).toBe(noise(7));
  expect(Math.abs(mean)).toBeLessThan(0.08);
  expect(Math.sqrt(many.reduce((a, b) => a + (b - mean) ** 2, 0) / 2000)).toBeCloseTo(1, 1);
});

it('what the player drags goes over the start value, and numbers follow', () => {
  const step = { say: '', alt: '', drag: { r: { label: 'r', min: 0, max: 1, value: 0.2 } }, numbers: ({ r }: Record<string, number>) => ({ T: 60 * r }) };
  expect(numbersOf(step, 0)).toEqual({ r: 0.2, T: 12 });
  expect(numbersOf(step, 0, { r: 0.5 })).toEqual({ r: 0.5, T: 30 });
});

it('a drag stops at its steps, also at the end of its range', () => {
  const load = { min: 1, max: 4, step: 1 };
  expect([0, 1.4, 2.5, 9].map((v) => reachable(load, v))).toEqual([1, 1, 3, 4]);
  expect([0.9, 1].map((v) => reachable({ min: 0, max: 1, step: 0.3 }, v))).toEqual([expect.closeTo(0.9), 1]);
  expect(reachable({ min: 0, max: 1 }, 0.123)).toBe(0.123);
});

it('equal ways of a log drag multiply by the same factor', () => {
  const load = { min: 10, max: 100000, log: true };
  expect([0, 0.25, 0.5, 1].map((k) => valueAt(load, k))).toEqual([10, 100, 1000, 100000].map((v) => expect.closeTo(v, 6)));
  expect(shareOf(load, 1000)).toBeCloseTo(0.5);
  expect([4712, 3, 999999].map((v) => reachable(load, v))).toEqual([4700, 10, 100000]);
});

it.each([
  { min: 0, max: 90 * DEG, step: 3 * DEG, stops: 30 },
  { min: -30 * DEG, max: 30 * DEG, step: DEG, stops: 60 },
  { min: 0.2, max: 3, step: 0.1, stops: 28 },
  { min: 0, max: 1, step: 0.3, stops: 4 },
  { min: 0, max: 0.7, stops: 100 },
  { min: 10, max: 1240, log: true, stops: 50 },
])('slider and knob reach both ends of %o', ({ stops, ...drag }) => {
  const slider = sliderOf(drag), values = Array.from({ length: stops + 1 }, (_, i) => reachable(drag, slider.valueAt(i)));
  expect(slider.stops).toBe(stops);
  expect([values[0], values[stops], reachable(drag, valueAt(drag, 1))]).toEqual([drag.min, drag.max, drag.max]);
  expect(new Set(values).size).toBe(stops + 1);
  expect(values.map((v) => slider.stopAt(v))).toEqual(values.map((_, i) => i));
});
it('a drag is shown like its symbol, unless it has a unit of its own', () => {
  const drag = { label: 'Stretch', min: 0, max: 0.4, value: 0.2 }, centimetres = { x: { name: 'stretch', unit: 'cm', digits: 1, times: 100 } };
  expect(shownAs('x', drag, centimetres)).toEqual({ unit: 'cm', digits: 1, times: 100 });
  expect(shownAs('x', { ...drag, unit: 'm', digits: 2 }, centimetres)).toEqual({ unit: 'm', digits: 2, times: undefined });
  expect(shownAs('y', { ...drag, unit: 'mm', times: 1000 }, centimetres)).toEqual({ unit: 'mm', digits: undefined, times: 1000 });
});

it.each([0.1, 0.4, 3])('an arrow of length %f is longer than wide', (length) => {
  const points: [number, number][] = [], note = (x: number, y: number) => void points.push([x, y]);
  const ink = new Proxy({} as Record<string, unknown>, { get: (o, key: string) => o[key] ?? (key === 'moveTo' || key === 'lineTo' ? note : key.startsWith('create') ? () => ({ addColorStop() {} }) : () => {}) });
  const pen = new Pen();
  pen.begin(ink as unknown as Ink, 1200, 1000, 0);
  pen.arrow(0, 0, length, 0, '#ff0000', { width: 0.4 });
  const spread = (k: 0 | 1) => Math.max(...points.slice(-7).map((p) => p[k])) - Math.min(...points.slice(-7).map((p) => p[k]));
  expect(spread(0)).toBeCloseTo(100 * length, 6);
  expect(spread(1)).toBeLessThan(0.8 * spread(0));
});

describe('the proof of a lesson', async () => {
  const mj = await loadMujoco();
  const good: Lesson = defineLesson({
    symbols,
    steps: [0, 1, 2].map((i) => ({
      say: 'The same {F:pull}, further out.', alt: 'An arrow moves along a wrench.', formula: 'T = F * r', twice: 'Twice the {r:distance}: twice the {T:torque}.',
      drag: { r: { label: 'Distance', min: 0.1, max: 0.5, value: 0.2, at: ({ r }) => [10 * r, 0] as const } },
      numbers: ({ r }) => ({ F: 60, T: 60 * r }),
      draw(p, t, { r, T }) {
        p.mat();
        p.line([[0, 0], [10 * r, 0]], 'signal');
        p.arrow(10 * r, 0, 0, -2 - 0.1 * t, 'force');
        p.twist(0, 0, 1, 1, -T / 20, 'torque');
        p.label(`step ${i}`, 0, 2);
      },
    })),
    live: { formula: 'T = F * r' },
    won: () => 'You did.',
  });
  const spoilt = (change: Partial<Lesson['steps'][number]>) => checkLesson({ ...good, steps: [{ ...good.steps[0], ...change }, ...good.steps.slice(1)] }, mj).join('\n');

  it('accepts a good one', () => expect(checkLesson(good, mj)).toEqual([]));
  it.each<[string, Partial<Lesson['steps'][number]>, RegExp]>([
    ['a sum that is wrong', { numbers: ({ r }) => ({ F: 60, T: 50 * r }) }, /does not add up/],
    ['NaN', { draw: (p, t) => p.disc(Math.sqrt(-1 - t), 0, 1) }, /draws at NaN/],
    ['something outside', { draw: (p, t) => p.disc(6 + t, 0, 1) }, /leaves the picture/],
    ['a picture that is not a function of time', { draw: (p) => p.disc(Math.random(), 0, 1) }, /differ/],
    ['a colour that is missing in the picture', { draw: (p, t, { r }) => p.disc(r * 5, t / 3, 0.3) }, /nothing in the picture has that colour/],
    ['a drag that does nothing', { draw: (p, t) => p.disc(t / 3, 0, 0.3) }, /dragging changes nothing/],
    ['a bar that vanishes between the start and the end', { draw: (p, t, { r }) => p.bar([t / 3, 0], [Math.sqrt(Math.abs(r - 0.2) - 0.05), 0], 0.3) }, /draws at NaN/],
    ['an alpha of NaN', { draw: (p, t) => p.fade(NaN, () => p.disc(t / 3, 0, 0.3)) }, /an alpha of NaN/],
    ['an arc of NaN', { draw: (p, t) => p.arc(t / 3, 0, 1, NaN, 1) }, /without points/],
    ['a loose bracket', { say: 'A sentence with a {θ lean} in it.' }, /loose bracket/],
    ['a still picture', { draw: (p) => p.disc(0, 0, 0.3) }, /hardly moves/],
    ['code that a phone cuts off', { code: 'ros2 topic echo /a/name/that/does/not/fit/in/a/line' }, /at most 6 lines of 38/],
    ['a long text', { say: 'word '.repeat(40) }, /the limit is 140/],
    ['an unknown colour', { say: 'A sentence with an {q:unknown} colour.' }, /no symbol/],
    ['more labels than fit', { draw: (p, t) => { for (let i = 0; i < 40; i++) p.label(`label number ${i}`, t / 5, 0); } }, /overlap/],
  ])('refuses %s', (_, change, message) => expect(spoilt(change)).toMatch(message));
});

describe('every moment of a lesson', async () => {
  const mj = await loadMujoco();
  const drag = { r: { label: 'Distance', min: 0, max: 1, step: 0.01, value: 0.2, at: ({ r }) => [r, 0] } } satisfies Lesson['steps'][number]['drag'];
  const two = { ...drag, q: { ...drag.r, label: 'Force' } };
  const check = (step: Partial<Lesson['steps'][number]>) => checkFrames({ symbols, steps: [{ say: '', alt: '', seconds: 2, ...step }] }, mj).join('\n');
  const posed = (z: (t: number, r: number) => number): Lesson['steps'][number]['scene'] => ({
    camera: { from: [0, -1, 1], look: [0, 0, 0] },
    mjcf: '<mujoco><worldbody><body name="part"><joint name="up" type="slide"/><geom size=".1"/><site name="top"/></body></worldbody></mujoco>',
    start: ({ sim, viz }) => {
      const part = sim.body('part'), line = viz.line('force');
      return (t, { r = 0 }) => line.set(part.pos, { x: 0, y: 0, z: z(t, r) });
    },
  });

  it('accepts what can be drawn', () => {
    expect(check({ drag: two, draw: (p, t, { r }) => { p.mat(); p.bar([0, 0], [r, t], 0.2); p.label('ok', r, t); } })).toBe('');
    expect(check({ scene: posed((t) => 1 + t) })).toBe('');
  });
  it.each<[string, Partial<Lesson['steps'][number]>, RegExp]>([
    ['a bar that starts with a negative length', { draw: (p, t) => { const w = t - 1; if (w > 0.05) p.box(0, 0, w - 0.06, 1); } }, /^step 1 at 1\.05\d s, desk: draws a box .* negative/],
    ['a throw in one moment', { draw: (_, t) => { if (t > 1 && t < 1.01) throw new Error('lost'); } }, /^step 1 at 1\.008 s, phone: lost \(pictures: 1\)$/],
    ['a part that is lost at one stop of the knob', { drag, draw: (p, _, { r }) => p.disc(0, 0, 1 / (Math.round(100 * r) - 37)) }, /r = 0\.37, (desk|phone): p\.disc gets Infinity/],
    ['a knob without a place at its end', { drag: { r: { ...drag.r, at: ({ r }) => [Math.sqrt(0.995 - r), 0] } }, draw: (p) => p.mat() }, /r = 1, (desk|phone): p\.\w+ gets NaN/],
    ['two knobs in one corner', { drag: two, draw: (p, _, { r, q }) => p.disc(0, 0, 1.99 - r - q) }, /r = 1, q = 1, desk: draws a disc of negative size/],
    ['an arc without end', { draw: (p, t) => p.arc(0, 0, 1, 0, 1 / t) }, /at 0\.000 s, desk: p\.arc gets Infinity/],
    ['a colour of NaN', { draw: (p, t) => p.disc(0, 0, 1, { fill: `#${(t < 1 ? 0xffffff : NaN).toString(16)}` }) }, /at 1\.000 s, desk: draws with the colour "#NaN"/],
    ['a number that nobody can read', { numbers: (_, t) => ({ F: 1 / t }), draw: (p) => p.mat() }, /at 0\.000 s, desk: the number "F" is Infinity/],
    ['a 3D part without a place', { scene: posed((t) => 1 + Math.sqrt(1.99 - t)) }, /^step 1 at 1\.992 s, desk: a part of the machine is at NaN/],
  ])('refuses %s', (_, change, message) => expect(check(change)).toMatch(message));
});
