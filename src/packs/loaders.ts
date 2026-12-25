import type { AnyChallenge } from '../core/challenge.ts';
import { extraById, lessonById } from '../curriculum/index.ts';
import type { Lesson, Teaching } from '../lesson/lesson.ts';

const files = import.meta.glob<{ default: AnyChallenge }>('/src/**/*.challenge.ts');

const loaders = new Map<string, () => Promise<{ default: AnyChallenge }>>();
for (const [path, load] of Object.entries(files)) {
  const id = path.slice(path.lastIndexOf('/') + 1, -'.challenge.ts'.length);
  if (!/^\/src\/packs\/[^/]+\/[^/]+$/.test(path)) throw new Error(`${path.slice(1)} is in the wrong place. Move it to src/packs/${lessonById.get(id)?.section.pack ?? '<pack>'}/${id}.challenge.ts, or a lab example to src/packs/_<name>/`);
  if (loaders.has(id)) throw new Error(`Two challenge files are named "${id}"`);
  loaders.set(id, load);
}

export async function loadChallenge(id: string): Promise<AnyChallenge> {
  const load = loaders.get(id);
  if (!load) throw new Error(`No challenge named "${id}"`);
  return (await load()).default;
}

// The lesson of a challenge is the file next to it: `torque.lesson.ts` explains `torque.challenge.ts`. An extra lesson stands alone.
const lessonFiles = import.meta.glob<{ default: Teaching }>('/src/**/*.lesson.ts');
const lessonLoaders = new Map<string, () => Promise<{ default: Teaching }>>();
for (const [path, load] of Object.entries(lessonFiles)) {
  const id = path.slice(path.lastIndexOf('/') + 1, -'.lesson.ts'.length);
  if (!extraById.has(id) && !(path.replace('.lesson.ts', '.challenge.ts') in files)) throw new Error(`${path.slice(1)}: there is no ${id}.challenge.ts next to it, and docs/CURRICULUM.md has no extra lesson with that id`);
  lessonLoaders.set(id, load);
}
/** The lesson of a challenge. */
export const loadLesson = async (id: string): Promise<Lesson | undefined> => (await lessonLoaders.get(id)?.())?.default as Lesson | undefined;
/** An extra lesson: pictures only, for no game. */
export const loadExtra = async (id: string): Promise<Teaching> => (await lessonLoaders.get(id)!()).default;
