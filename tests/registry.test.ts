import { expect, test } from 'vitest';
import { extraById, extras, lessonById, lessons, levels } from '../src/curriculum/index.ts';
import { loadChallenge, loadExtra } from '../src/packs/loaders.ts';
import { allEntries, builtIds, hasLesson, isBuilt } from '../src/packs/registry.ts';

test('the curriculum has 9 levels and 180 challenges with unique ids', () => {
  expect(levels.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(lessons.length).toBe(180);
  expect(lessonById.size, 'an id appears twice in docs/CURRICULUM.md').toBe(180);
  for (const { n, why } of levels) expect(why.length > 0 && why.length <= 230, `level ${n} needs a reason of at most 230 characters, a line with > in docs/CURRICULUM.md`).toBe(true);
  for (const l of lessons) expect(l.name && l.lesson && l.section.pack, `${l.id} has a name, a lesson and a pack`).toBeTruthy();
});

test('extra lessons have a file and stay out of the count', async () => {
  for (const { pack, name, why, lessons: extra } of extras) {
    expect(name && why && pack, `${pack} has a name and a reason`).toBeTruthy();
    for (const { id } of extra) {
      expect(lessonById.has(id), `${id} is also a challenge`).toBe(false);
      if (!isBuilt(id)) expect(hasLesson(id) && (await loadExtra(id)).steps.length > 0, `src/packs/${pack}/${id}.lesson.ts`).toBe(true);
    }
  }
  expect(extraById.size).toBe(extras.reduce((n, x) => n + x.lessons.length, 0));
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
  const wrong = Object.keys(others).filter((path) => /^export default define(Challenge|Lesson|Extra)\(/m.test(others[path]) && !path.endsWith('.lesson.ts'));
  expect(wrong, 'rename to <id>.challenge.ts or <id>.lesson.ts, or nobody will find it').toEqual([]);
});
