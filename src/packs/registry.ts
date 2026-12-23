import type { AnyChallenge } from '../core/challenge.ts';

export interface Entry {
  id: string;
  /** Folder name: the pack code from the curriculum, or `_lab`. */
  pack: string;
  /** A development example: reachable by deep link, not in the menu. */
  lab: boolean;
}

const files = import.meta.glob<{ default: AnyChallenge }>('./*/*.challenge.ts');

const loaders = new Map<string, () => Promise<{ default: AnyChallenge }>>();
const entries: Entry[] = [];
for (const [path, load] of Object.entries(files)) {
  const [, pack, id] = /^\.\/([^/]+)\/([^/]+)\.challenge\.ts$/.exec(path)!;
  if (loaders.has(id)) throw new Error(`Two challenge files are named "${id}"`);
  loaders.set(id, load);
  entries.push({ id, pack, lab: pack.startsWith('_') });
}

/** Has a challenge file, so it can be opened. True for lab examples as well. */
export const isBuilt = (id: string): boolean => loaders.has(id);

/** Built challenges that belong in the menu. */
export const builtIds = (): string[] => entries.filter((e) => !e.lab).map((e) => e.id);

export const allEntries = (): Entry[] => [...entries];

export async function loadChallenge(id: string): Promise<AnyChallenge> {
  const load = loaders.get(id);
  if (!load) throw new Error(`No challenge named "${id}"`);
  return (await load()).default;
}
