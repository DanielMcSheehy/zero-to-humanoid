import { extraById } from '../curriculum/index.ts';
import { loadExtra } from '../packs/loaders.ts';
import { isBuilt } from '../packs/registry.ts';
import { EXTRA_COLOR } from '../viz/palette.ts';
import type { Mounted } from './dom.ts';
import { openLesson } from './lesson.ts';
import { saves } from './saves.ts';

/** Loads a lesson that has no game of its own. The returned function shows it; from its last step the player goes on to the next one. */
export async function prepareExtra(id: string): Promise<() => Mounted> {
  const { name, extra } = extraById.get(id)!, spec = await loadExtra(id);
  const next = extra.lessons[extra.lessons.findIndex((l) => l.id === id) + 1];
  const go = !next ? '#/' : isBuilt(next.id) ? `#/play/${next.id}` : `#/learn/${next.id}`;
  return () => {
    document.title = `${name} · Zero to Humanoid`;
    document.documentElement.dataset.ready = 'lesson';
    saves.markLearned(id);
    return openLesson(spec, {
      title: name,
      color: EXTRA_COLOR,
      after: !next ? 'Back to the menu' : isBuilt(next.id) ? 'Try it' : 'Next lesson',
      borrow: () => Promise.resolve(undefined), // no 3D pictures: this page has no stage
      giveBack() {},
      closed: (finished) => void (location.hash = finished ? go : '#/'),
    });
  };
}
