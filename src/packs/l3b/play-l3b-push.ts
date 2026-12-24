import type { Rng } from '../../core/rng.ts';

/** `n` different items in any order, so that neither the last answer nor a recipe helps. */
export function draw<T>(rng: Rng, items: readonly T[], n: number): T[] {
  const left = [...items];
  return Array.from({ length: n }, () => left.splice(rng.int(left.length), 1)[0]);
}
