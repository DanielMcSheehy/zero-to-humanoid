import { lessonById, lessonsOf } from '../curriculum/index.ts';

/** How a challenge was passed: alone, or after watching the solution. */
export type PassedBy = 'self' | 'solution';
type Json = Record<string, unknown>;
type Upgrade = (old: Json) => Json;

const KEY = 'zero-to-humanoid';
/** An unreadable or newer save is copied here before it is first overwritten. */
const BACKUP = `${KEY}.backup`;

const isObject = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Level 2 as it was in version 1 of the save. */
const MATH_BEFORE_IK = [
  'rotation-matrices', 'quaternions', 'homogeneous-transforms', 'forward-kinematics', 'jacobian', 'gaussian', 'bayes-rule', 'kalman-filter',
  'particle-filter', 'least-squares', 'gradient-descent', 'constrained-optimization', 'ode-integration', 'fourier-transform', 'pca',
];

/**
 * Entry i turns a version i + 1 save into version i + 2; the current version follows from the length.
 * Never edit an entry that has shipped. Version 1: { version, muted, passed: { [id]: 'self' | 'solution' }, rewarded?: level[], learned?: id[], lessons?: boolean, folded?: boolean }
 */
const UPGRADES: readonly Upgrade[] = [
  // Level 2 got inverse-kinematics. Whoever had passed all of its older challenges keeps the level, also when the reward was never seen.
  (old) => {
    const { passed, rewarded } = old, seen = Array.isArray(rewarded) ? rewarded : [];
    if (!isObject(passed) || seen.includes(2) || !MATH_BEFORE_IK.every((id) => passed[id] === 'self' || passed[id] === 'solution')) return old;
    return { ...old, rewarded: [...seen, 2] };
  },
];

/** Reading `localStorage` itself throws when the browser blocks it. */
function browserStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

/** Progress and settings. Works from memory when nothing can be stored. */
export class Saves {
  private readonly storage: Storage | undefined;
  private readonly upgrades: readonly Upgrade[];
  private readonly passes = new Map<string, PassedBy>();
  /** Levels whose reward the player has seen. */
  private readonly rewarded = new Set<number>();
  private readonly listeners = new Set<() => void>();
  /** Challenges whose lesson has been opened. */
  private readonly opened = new Set<string>();
  private quiet = false;
  private auto = true;
  private small = false;
  private unread: string | undefined;
  private written = true;

  constructor(storage: Storage | undefined = browserStorage(), upgrades = UPGRADES) {
    this.storage = storage;
    this.upgrades = upgrades;
    this.load();
  }

  /** False when progress will be lost on closing the page. */
  get durable(): boolean { return this.storage !== undefined && this.written; }

  passed(id: string): PassedBy | undefined { return this.passes.get(id); }

  markPassed(id: string, by: PassedBy): void {
    const before = this.passes.get(id);
    if (before === 'self' || before === by) return;
    this.passes.set(id, by);
    this.save();
  }

  /** Its layer is on the robot. It stays there when the level gets another challenge later. */
  levelDone(n: number): boolean {
    const level = levelByNumber.get(n);
    return level !== undefined && (this.rewarded.has(n) || lessonsOf(level).every((l) => this.passes.has(l.id)));
  }

  /** The level is done, but the player has not seen its layer go onto the robot. */
  rewardWaits(n: number): boolean { return !this.rewarded.has(n) && this.levelDone(n); }

  markRewarded(n: number): void {
    if (this.rewarded.has(n)) return;
    this.rewarded.add(n);
    this.save();
  }

  get muted(): boolean { return this.quiet; }
  set muted(on: boolean) {
    if (on === this.quiet) return;
    this.quiet = on;
    this.save();
  }

  learned(id: string): boolean { return this.opened.has(id); }
  markLearned(id: string): void {
    if (this.opened.has(id)) return;
    this.opened.add(id);
    this.save();
  }
  /** Lessons open by themselves before a new challenge. */
  get lessons(): boolean { return this.auto; }
  set lessons(on: boolean) {
    if (on === this.auto) return;
    this.auto = on;
    this.save();
  }
  /** The strip with the formula is folded away during the game. */
  get folded(): boolean { return this.small; }
  set folded(on: boolean) {
    if (on === this.small) return;
    this.small = on;
    this.save();
  }

  /** Forgets all progress. Settings stay. */
  reset(): void {
    this.passes.clear();
    this.rewarded.clear();
    this.opened.clear();
    this.unread = undefined;
    try {
      this.storage?.removeItem(BACKUP);
    } catch { /* save() below reports it */ }
    this.save();
  }

  /** Calls `fn` after every change. Returns the way to stop. */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  /** Takes over what another tab has saved. */
  reload(): void {
    this.load();
    this.notify();
  }

  private load(): void {
    this.passes.clear();
    this.rewarded.clear();
    this.opened.clear();
    this.quiet = false;
    this.auto = true;
    this.small = false;
    this.unread = undefined;
    let text: string | null = null;
    try {
      text = this.storage?.getItem(KEY) ?? null;
    } catch {
      this.written = false;
    }
    if (text === null) return;
    const data = this.parse(text);
    if (!data) return;
    this.quiet = data.muted === true;
    this.auto = data.lessons !== false;
    this.small = data.folded === true;
    if (Array.isArray(data.learned)) for (const id of data.learned) if (typeof id === 'string') this.opened.add(id);
    if (Array.isArray(data.rewarded)) for (const n of data.rewarded) if (levelByNumber.has(n)) this.rewarded.add(n);
    if (!isObject(data.passed)) return;
    for (const [id, by] of Object.entries(data.passed)) if (by === 'self' || by === 'solution') this.passes.set(id, by);
  }

  /** The save in today's format. A newer one is read as far as it makes sense. */
  private parse(text: string): Json | undefined {
    const current = this.upgrades.length + 1;
    try {
      const data: unknown = JSON.parse(text);
      if (!isObject(data)) throw new Error('not a save');
      const { version } = data;
      if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new Error('not a save');
      if (version > current) this.unread = text;
      return this.upgrades.slice(version - 1).reduce((old, upgrade) => upgrade(old), data);
    } catch {
      this.unread = text;
      return undefined;
    }
  }

  private save(): void {
    try {
      if (this.unread !== undefined) this.storage?.setItem(BACKUP, this.unread);
      this.unread = undefined;
      this.storage?.setItem(KEY, JSON.stringify({ version: this.upgrades.length + 1, muted: this.quiet, passed: Object.fromEntries(this.passes), rewarded: [...this.rewarded], learned: [...this.opened], lessons: this.auto, folded: this.small }));
      this.written = true;
    } catch {
      this.written = false;
    }
    this.notify();
  }

  private notify(): void {
    for (const fn of [...this.listeners]) fn();
  }
}

const levelByNumber = new Map([...lessonById.values()].map((l) => [l.level.n, l.level]));

export const saves = new Saves();

// Two open tabs must not overwrite each other's progress. The key is null when storage was cleared.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) saves.reload(); });
