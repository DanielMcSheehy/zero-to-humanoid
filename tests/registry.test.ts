import { expect, test } from 'vitest';
import { lessonById, lessons, levels } from '../src/curriculum/index.ts';
import { loadChallenge } from '../src/packs/loaders.ts';
import { allEntries, builtIds, isBuilt } from '../src/packs/registry.ts';

test('the curriculum has 9 levels and 179 challenges with unique ids', () => {
  expect(levels.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(lessons.length).toBe(179);
  expect(lessonById.size, 'an id appears twice in docs/CURRICULUM.md').toBe(179);
  for (const l of lessons) expect(l.name && l.lesson && l.section.pack, `${l.id} has a name, a lesson and a pack`).toBeTruthy();
});

test('every challenge file sits in the folder of its curriculum section', () => {
  const wrong = allEntries().filter((e) => !e.lab && lessonById.get(e.id)?.section.pack !== e.pack).map((e) => {
    const pack = lessonById.get(e.id)?.section.pack;
    return `src/packs/${e.pack}/${e.id}.challenge.ts: ${pack ? `move it to src/packs/${pack}/` : 'no such id in docs/CURRICULUM.md; the file name must be the id'}`;
  });
  expect(wrong).toEqual([]);
  const clash = allEntries().filter((e) => e.lab && lessonById.has(e.id)).map((e) => e.id);
  expect(clash, 'lab examples must not take the id of a real challenge').toEqual([]);
});

test('the registry knows menu challenges from lab examples', async () => {
  expect(isBuilt('showcase')).toBe(true);
  expect(isBuilt('no-such-thing')).toBe(false);
  expect(builtIds()).not.toContain('showcase');
  await expect(loadChallenge('no-such-thing')).rejects.toThrow(/no-such-thing/);
});

test('every challenge and lesson has the file name that makes it one', () => {
  const others = import.meta.glob<string>(['../src/packs/**/*.ts', '!**/*.challenge.ts'], { query: '?raw', import: 'default', eager: true });
  const wrong = Object.keys(others).filter((path) => /^export default define(Challenge|Lesson)\(/m.test(others[path]) && !path.endsWith('.lesson.ts'));
  expect(wrong, 'rename to <id>.challenge.ts or <id>.lesson.ts, or nobody will find it').toEqual([]);
});
