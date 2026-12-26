import { describe, expect, it, vi } from 'vitest';
import { Saves } from '../src/app/saves.ts';
import { lessons, lessonsOf, levels } from '../src/curriculum/index.ts';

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

  it('remember lessons and their settings, and read saves from before there were any', () => {
    const storage = memory(save({ torque: 'self' })), old = new Saves(storage);
    expect([old.passed('torque'), old.learned('torque'), old.lessons, old.folded]).toEqual(['self', false, true, false]);
    old.markLearned('torque');
    old.lessons = false;
    old.folded = true;
    const again = new Saves(storage);
    expect([again.passed('torque'), again.learned('torque'), again.lessons, again.folded]).toEqual(['self', true, false, true]);
    again.reset();
    expect([again.learned('torque'), again.lessons]).toEqual([false, false]);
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

  it('keep the reward of a level waiting from its last pass until it is seen, also after a reload', () => {
    const storage = memory();
    const s = new Saves(storage);
    const ids = lessonsOf(levels[2]).map((l) => l.id).reverse();
    const waits = ids.map((id, i) => {
      s.markPassed(id, i % 2 ? 'self' : 'solution');
      return s.rewardWaits(3);
    });
    expect(waits).toEqual(ids.map((_, i) => i === ids.length - 1));
    expect([s.levelDone(3), new Saves(storage).rewardWaits(3), s.rewardWaits(1)]).toEqual([true, true, false]);
    s.markRewarded(3);
    for (const id of ids) s.markPassed(id, 'self');
    for (const x of [s, new Saves(storage)]) expect([x.levelDone(3), x.rewardWaits(3)]).toEqual([true, false]);
  });

  const levelOne = Object.fromEntries(lessonsOf(levels[0]).map((l) => [l.id, 'self']));

  it.each([
    ['is missing', undefined, true],
    ['is not a list', { 1: true }, true],
    ['has odd entries', ['1', null, 99, 2], true],
    ['has the level', [null, 1], false],
  ])('read a save where the list of seen rewards %s', (_, rewarded, waits) => {
    const storage = memory(JSON.stringify({ version: 1, muted: false, passed: levelOne, rewarded }));
    const s = new Saves(storage);
    expect([s.passed('torque'), s.levelDone(1), s.rewardWaits(1)]).toEqual(['self', true, waits]);
    s.muted = true;
    expect([storage.getItem(`${KEY}.backup`), new Saves(storage).rewardWaits(1)]).toEqual([null, waits]);
  });

  describe('from before level 2 had inverse-kinematics', () => {
    const NEW = 'inverse-kinematics';
    const passedAll = (list: readonly { id: string }[]) => Object.fromEntries(list.filter((l) => l.id !== NEW).map((l) => [l.id, 'self']));
    const old = (passed: object, rewarded?: number[]) => memory(JSON.stringify({ version: 1, muted: false, passed, rewarded, learned: ['torque'], lessons: true, folded: false }));
    const every = levels.map((l) => l.n), done = (s: Saves) => every.filter((n) => s.levelDone(n)), waiting = (s: Saves) => every.filter((n) => s.rewardWaits(n));

    it.each([['seen', every], ['not seen yet', every.filter((n) => n !== 2)]])('a full save keeps all layers and the walk, with the reward of level 2 %s', (_, rewarded) => {
      const storage = old(passedAll(lessons), rewarded), s = new Saves(storage);
      expect([done(s), waiting(s), s.passed(NEW), s.passed('pca')]).toEqual([every, [], undefined, 'self']);
      s.markPassed(NEW, 'self'); // written in the new version, and no second reward
      for (const x of [s, new Saves(storage)]) expect([done(x), waiting(x), x.passed(NEW)]).toEqual([every, [], 'self']);
      expect(storage.getItem(`${KEY}.backup`)).toBeNull();
    });

    it('a save with only level 2 complete keeps its layer', () => {
      const storage = old(passedAll(lessonsOf(levels[1])), [2]), s = new Saves(storage);
      expect([done(s), waiting(s), s.learned('torque')]).toEqual([[2], [], true]);
      s.muted = true;
      expect(done(new Saves(storage))).toEqual([2]);
      s.reset();
      expect(done(s)).toEqual([]);
    });

    it('a level 2 that was not complete needs the new challenge as well', () => {
      const { pca, ...most } = passedAll(lessonsOf(levels[1])), s = new Saves(old(most, []));
      s.markPassed('pca', 'self');
      expect([pca, done(s)]).toEqual(['self', []]);
      s.markPassed(NEW, 'self');
      expect([done(s), waiting(s)]).toEqual([[2], [2]]);
    });
  });

  it('give the reward again to a player who starts over', () => {
    const s = new Saves(memory(JSON.stringify({ version: 1, muted: false, passed: levelOne, rewarded: [1] })));
    s.reset();
    for (const id of Object.keys(levelOne)) s.markPassed(id, 'self');
    expect(s.rewardWaits(1)).toBe(true);
  });

  it('accept challenges that are not in the curriculum', () => {
    const s = new Saves(memory());
    s.markPassed('showcase', 'self');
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
