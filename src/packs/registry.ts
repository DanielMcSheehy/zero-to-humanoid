import found from 'virtual:packs';

/** Which challenges and lessons there are. How to load them is in loaders.ts: that list is long, and the menu does not need it. */
export interface Entry {
  id: string;
  /** Folder name: the pack code from the curriculum, or a lab folder: any name that starts with `_`, such as `_lab`. */
  pack: string;
  /** A development example: reachable by deep link, not in the menu. */
  lab: boolean;
}

const entries = found.challenges.map((path): Entry => {
  const [pack, id] = path.split('/');
  return { id, pack, lab: pack.startsWith('_') };
});
const built = new Set(entries.map((e) => e.id)), taught = new Set(found.lessons.map((path) => path.split('/')[1]));

/** Has a challenge file, so it can be opened. True for lab examples as well. */
export const isBuilt = (id: string): boolean => built.has(id);

/** Built challenges that belong in the menu. */
export const builtIds = (): string[] => entries.filter((e) => !e.lab).map((e) => e.id);

export const allEntries = (): Entry[] => [...entries];

/** Not every challenge has one yet; those just start. */
export const hasLesson = (id: string): boolean => taught.has(id);
