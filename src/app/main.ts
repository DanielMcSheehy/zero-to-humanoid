import './tokens.css';
import { extraById, extras, lessonById, levels } from '../curriculum/index.ts';
import { isBuilt } from '../packs/registry.ts';
import { h } from './dom.ts';
import { FINALE } from './layers.ts';
import type { Mounted } from './dom.ts';
import { saves } from './saves.ts';
import type { Stage } from './stage.ts';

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
const menuLink = (text = 'Back to the menu') => h('a', { href: '#/' }, text);

/** `#/`, `#/level/3`, `#/play/torque`, `#/learn/torque` (the lesson, then the game), `#/learn/ros2-topics` (a lesson without a game). Anything after `?` is for the page, not the route. */
const route = () => location.hash.replace(/^#?\/?/, '').split('?')[0].split('/').filter(Boolean).map(decodeSafely);
function decodeSafely(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** Brings three.js along, so only the robot and the challenges ask for it. Throws without WebGL. */
async function openStage(): Promise<Stage> {
  const { Stage } = await import('./stage.ts');
  return (stage ??= new Stage());
}

/** Fetches the physics engine while the player looks at the menu, so that the first challenge opens quickly. */
function warmUp(): void {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  setTimeout(() => {
    // A failure does not matter here: opening a challenge tries again and tells the player.
    void Promise.all([import('./play.ts'), import('./lesson.ts'), import('../core/mujoco.ts').then(({ loadMujoco }) => loadMujoco())]).catch(() => undefined);
  }, 1000);
}

/** The level to celebrate before the next screen: the one just played or, on the way to the menu, any other. */
function waitingReward(toMenu: boolean): number | undefined {
  const played = lastPlayed === undefined ? undefined : lessonById.get(lastPlayed)?.level.n;
  if (played !== undefined && saves.rewardWaits(played)) return played;
  return toMenu ? levels.find((l) => saves.rewardWaits(l.n))?.n : undefined;
}

async function open(attempt = 0): Promise<void> {
  const mine = ++visit;
  screen?.dispose();
  screen = undefined;
  app.replaceChildren();
  delete document.documentElement.dataset.ready;

  const [place, name] = route();
  const toMenu = place === undefined || (place === 'level' && (levels.some((l) => String(l.n) === name) || extras.some((x) => x.pack === name)));
  try {
    const level = waitingReward(toMenu);
    if (level !== undefined) {
      const { mountLevelReward } = await import('./menu.ts');
      if (mine !== visit) return;
      document.title = 'Zero to Humanoid';
      document.documentElement.dataset.ready = 'reward';
      await new Promise<void>((goOn) => {
        const reward = (screen = mountLevelReward(app, openStage, level, () => {
          reward.dispose();
          screen = undefined;
          goOn();
        }));
      });
      delete document.documentElement.dataset.ready;
      if (name !== FINALE && levels.every((l) => saves.levelDone(l.n))) {
        location.hash = `#/play/${FINALE}`; // comes back here
        return;
      }
    }

    if ((place === 'play' || place === 'learn') && name) {
      if (extraById.has(name) && !isBuilt(name)) {
        lastPlayed = name;
        const show = await import('./extra.ts').then(({ prepareExtra }) => prepareExtra(name));
        if (mine === visit) screen = show();
        return;
      }
      if (!isBuilt(name)) {
        const lesson = lessonById.get(name);
        screen = lesson
          ? notice(`${lesson.name} is not built yet`, `It will teach you this: ${lesson.lesson}.`, menuLink('Pick another one'))
          : notice('That part is not in the box', 'There is no challenge with this name.', menuLink());
        return;
      }
      lastPlayed = name;
      const [{ mountPlay }] = await Promise.all([import('./play.ts'), import('./stage.ts')]);
      // Both files are here now, so only WebGL itself can still fail.
      const opened = await openStage().catch((error: unknown) => { console.warn(error); });
      if (mine !== visit) return;
      screen = opened
        ? mountPlay(app, opened, name, place === 'learn')
        : notice('This game needs 3D graphics', 'Your browser could not start WebGL. Turn on hardware acceleration, or try another browser.', menuLink());
    } else if (toMenu) {
      const { mountMenu } = await import('./menu.ts');
      if (mine !== visit) return;
      document.title = 'Zero to Humanoid';
      screen = mountMenu(app, openStage, name ?? lastPlayed);
      warmUp();
      document.documentElement.dataset.ready = 'menu';
    } else {
      screen = notice('That page is not in the box', 'The link may be old or mistyped.', menuLink());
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
