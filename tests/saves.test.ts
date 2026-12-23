import { describe, expect, it, vi } from 'vitest';
import { Saves } from '../src/app/saves.ts';
import { lessonsOf, levels } from '../src/curriculum/index.ts';

const KEY = 'zero-to-humanoid';

function memory(initial?: string): Storage {
  const map = new Map<string, string>(initial === undefined ? [] : [[KEY, initial]]);
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
    clear: () => map.clear(),
  };
}
const save = (passed: unknown, version: unknown = 1, muted: unknown = false) => JSON.stringify({ version, muted, passed });

describe('saves', () => {
  it('come back after a reload', () => {
    const storage = memory();
    const first = new Saves(storage);
    first.markPassed('torque', 'self');
    first.markPassed('lever', 'solution');
    first.muted = true;
    const second = new Saves(storage);
    expect([second.passed('torque'), second.passed('lever'), second.passed('friction'), second.muted, second.durable]).toEqual(['self', 'solution', undefined, true, true]);
  });

  it('never turn an own pass into an assisted one, but do the opposite', () => {
    const storage = memory();
    const s = new Saves(storage);
    s.markPassed('torque', 'self');
    s.markPassed('torque', 'solution');
    s.markPassed('lever', 'solution');
    s.markPassed('lever', 'self');
    for (const x of [s, new Saves(storage)]) expect([x.passed('torque'), x.passed('lever')]).toEqual(['self', 'self']);
  });

  it.each([
    ['cut-off JSON', '{"version":1,"passed":{"torq'],
    ['empty text', ''],
    ['null', 'null'],
    ['a list', '[1,2]'],
    ['no version', JSON.stringify({ passed: { torque: 'self' } })],
    ['version 0', save({ torque: 'self' }, 0)],
    ['a text version', save({ torque: 'self' }, '1')],
  ])('start fresh and keep a copy when the data is corrupt: %s', (_, text) => {
    const storage = memory(text);
    const s = new Saves(storage);
    expect(s.passed('torque')).toBeUndefined();
    expect(storage.getItem(KEY)).toBe(text);
    s.markPassed('lever', 'self');
    expect(storage.getItem(`${KEY}.backup`)).toBe(text);
    expect(new Saves(storage).passed('lever')).toBe('self');
  });

  it('keep the good entries of a partly broken save', () => {
    const s = new Saves(memory(save({ torque: 'self', lever: 'cheated', friction: 7, momentum: 'solution' }, 1, 'yes')));
    expect([s.passed('torque'), s.passed('lever'), s.passed('friction'), s.passed('momentum'), s.muted]).toEqual(['self', undefined, undefined, 'solution', false]);
    expect(new Saves(memory(save(['torque']))).passed('0')).toBeUndefined();
  });

  it('upgrade old versions step by step', () => {
    const rename = (from: string, to: string) => ({ passed, ...rest }: Record<string, unknown>) => {
      const { [from]: by, ...others } = passed as Record<string, unknown>;
      return { ...rest, passed: by ? { ...others, [to]: by } : others };
    };
    const upgrades = [rename('twist', 'turning'), rename('turning', 'torque')];
    const old = memory(save({ twist: 'self' }, 1));
    const s = new Saves(old, upgrades);
    expect([s.passed('torque'), s.passed('twist'), s.passed('turning')]).toEqual(['self', undefined, undefined]);
    s.markPassed('lever', 'self');
    expect(JSON.parse(old.getItem(KEY)!)).toMatchObject({ version: 3, passed: { torque: 'self', lever: 'self' } });
    expect(new Saves(memory(save({ twist: 'self' }, 2)), upgrades).passed('torque')).toBeUndefined();
  });

  it('start fresh when an upgrade throws', () => {
    const s = new Saves(memory(save({ torque: 'self' })), [() => { throw new Error('bad'); }]);
    expect(s.passed('torque')).toBeUndefined();
  });

  it('read a save from a newer game and keep a copy before writing', () => {
    const text = save({ torque: 'self' }, 99);
    const storage = memory(text);
    const s = new Saves(storage);
    expect(s.passed('torque')).toBe('self');
    s.muted = true;
    expect(storage.getItem(`${KEY}.backup`)).toBe(text);
  });

  it('report a completed level once, on the last pass, in any order', () => {
    const s = new Saves(memory());
    const ids = lessonsOf(levels[2]).map((l) => l.id).reverse();
    const results = ids.map((id, i) => s.markPassed(id, i % 2 ? 'self' : 'solution').levelCompleted);
    expect(ids).toHaveLength(30);
    expect(results.slice(0, -1).every((r) => r === undefined)).toBe(true);
    expect(results.at(-1)).toBe(3);
    expect(s.levelDone(3)).toBe(true);
    expect(ids.map((id) => s.markPassed(id, 'self').levelCompleted).every((r) => r === undefined)).toBe(true);
  });

  it('accept challenges that are not in the curriculum', () => {
    const s = new Saves(memory());
    expect(s.markPassed('showcase', 'self')).toEqual({});
    expect(s.passed('showcase')).toBe('self');
  });

  it.each([
    ['is missing', undefined],
    ['throws', { ...memory(), getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } } as Storage],
    ['is full', { ...memory(), setItem() { throw new Error('quota'); } } as Storage],
  ])('work from memory when storage %s', (_, storage) => {
    const s = storage ? new Saves(storage) : new Saves(undefined);
    s.markPassed('torque', 'self');
    s.muted = true;
    expect([s.passed('torque'), s.muted, s.durable]).toEqual(['self', true, false]);
    s.reset();
    expect(s.passed('torque')).toBeUndefined();
  });

  it('survive a browser that throws on touching localStorage', () => {
    const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
    try {
      const s = new Saves();
      s.markPassed('torque', 'self');
      expect([s.passed('torque'), s.durable]).toEqual(['self', false]);
    } finally {
      if (old) Object.defineProperty(globalThis, 'localStorage', old);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  it('reset progress for good but keep the sound setting', () => {
    const storage = memory();
    const s = new Saves(storage);
    s.markPassed('torque', 'self');
    s.muted = true;
    s.reset();
    const again = new Saves(storage);
    expect([s.passed('torque'), again.passed('torque'), again.muted]).toEqual([undefined, undefined, true]);
  });

  it('tell listeners about real changes only, until they stop', () => {
    const s = new Saves(memory());
    const fn = vi.fn();
    const stop = s.onChange(fn);
    s.markPassed('torque', 'self');
    s.markPassed('torque', 'solution');
    s.muted = false;
    expect(fn).toHaveBeenCalledTimes(1);
    s.reset();
    expect(fn).toHaveBeenCalledTimes(2);
    stop();
    s.muted = true;
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('take over progress from another tab', () => {
    const storage = memory();
    const a = new Saves(storage), b = new Saves(storage);
    a.markPassed('torque', 'self');
    b.reload();
    b.markPassed('lever', 'self');
    expect(new Saves(storage).passed('torque')).toBe('self');
  });
});
