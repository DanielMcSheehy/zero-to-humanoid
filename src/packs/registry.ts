import type { AnyChallenge } from '../core/challenge.ts';
import { lessonById } from '../curriculum/index.ts';

export interface Entry {
  id: string;
  /** Folder name: the pack code from the curriculum, or a lab folder: any name that starts with `_`, such as `_lab`. */
  pack: string;
  /** A development example: reachable by deep link, not in the menu. */
  lab: boolean;
}

const files = import.meta.glob<{ default: AnyChallenge }>('/src/**/*.challenge.ts');

const loaders = new Map<string, () => Promise<{ default: AnyChallenge }>>();
const entries: Entry[] = [];
for (const [path, load] of Object.entries(files)) {
  const id = path.slice(path.lastIndexOf('/') + 1, -'.challenge.ts'.length);
  const pack = /^\/src\/packs\/([^/]+)\/[^/]+$/.exec(path)?.[1];
  if (!pack) throw new Error(`${path.slice(1)} is in the wrong place. Move it to src/packs/${lessonById.get(id)?.section.pack ?? '<pack>'}/${id}.challenge.ts, or a lab example to src/packs/_<name>/`);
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
