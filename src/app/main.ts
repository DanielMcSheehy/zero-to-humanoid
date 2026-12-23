import './tokens.css';
import { lessonById, levels } from '../curriculum/index.ts';
import { isBuilt } from '../packs/registry.ts';
import { h } from './dom.ts';
import type { Mounted } from './dom.ts';
import { Stage } from './stage.ts';

const app = document.getElementById('app')!;
let stage: Stage | undefined;
let screen: Mounted | undefined;
/** Goes up on every navigation, so a slow load cannot replace a newer screen. */
let visit = 0;
let lastPlayed: string | undefined;

/** A full-page message with a way out. */
function notice(title: string, text: string, ...actions: HTMLElement[]): Mounted {
  document.title = 'Zero to Humanoid';
  document.documentElement.dataset.ready = 'notice';
  app.replaceChildren(h('main', { class: 'notice' }, h('h1', {}, title), h('p', {}, text), h('div', {}, ...actions)));
  return { dispose() {} };
}
const toMenu = (text = 'Back to the menu') => h('a', { href: '#/' }, text);

/** `#/`, `#/level/3`, `#/play/torque`. Anything after `?` is for the page, not the route. */
const route = () => location.hash.replace(/^#?\/?/, '').split('?')[0].split('/').filter(Boolean).map(decodeSafely);
function decodeSafely(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

async function open(attempt = 0): Promise<void> {
  const mine = ++visit;
  screen?.dispose();
  screen = undefined;
  app.replaceChildren();
  delete document.documentElement.dataset.ready;

  try {
    stage ??= new Stage();
  } catch (error) {
    console.warn(error);
    screen = notice('This game needs 3D graphics', 'Your browser could not start WebGL. Turn on hardware acceleration, or try another browser.');
    return;
  }

  const [place, name] = route();
  try {
    if (place === 'play' && name) {
      if (!isBuilt(name)) {
        const lesson = lessonById.get(name);
        screen = lesson
          ? notice(`${lesson.name} is not built yet`, `It will teach you this: ${lesson.lesson}.`, toMenu('Pick another one'))
          : notice('That part is not in the box', 'There is no challenge with this name.', toMenu());
        return;
      }
      lastPlayed = name;
      const { mountPlay } = await import('./play.ts');
      if (mine === visit) screen = mountPlay(app, stage, name);
    } else if (place === undefined || (place === 'level' && levels.some((l) => String(l.n) === name))) {
      const { mountMenu } = await import('./menu.ts');
      if (mine !== visit) return;
      document.title = 'Zero to Humanoid';
      screen = mountMenu(app, stage, name ?? lastPlayed);
      document.documentElement.dataset.ready = 'menu';
    } else {
      screen = notice('That page is not in the box', 'The link may be old or mistyped.', toMenu());
    }
  } catch (error) {
    if (mine !== visit) return;
    console.warn(error);
    // Some browsers remember a failed module download, so the second try loads the page again.
    const retry = () => (attempt === 0 ? void open(1) : location.reload());
    screen = notice('Loading did not work', 'Check your connection and try again.', h('button', { type: 'button', onclick: retry }, 'Try again'));
  }
}

addEventListener('hashchange', () => void open());
void open();
