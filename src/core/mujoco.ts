import load from '@mujoco/mujoco';
import type { MainModule, MjData, MjModel } from '@mujoco/mujoco';

export type { MainModule, MjData, MjModel };

let module: Promise<MainModule> | undefined;

/** The one MuJoCo module of the app. Loading is started once and shared. */
export function loadMujoco(): Promise<MainModule> {
  module ??= load({ printErr: (text: string) => console.warn(`[mujoco] ${text}`) }).catch((error: unknown) => {
    module = undefined; // a failed download can be retried
    throw error;
  });
  return module;
}

/** Counts live MuJoCo objects, so the tests can prove that leaving a challenge frees them. */
export const live = { objects: 0 };

export function own<T extends { delete(): void }>(object: T): T {
  live.objects++;
  return object;
}

export function free(object: { delete(): void }): void {
  live.objects--;
  object.delete();
}
