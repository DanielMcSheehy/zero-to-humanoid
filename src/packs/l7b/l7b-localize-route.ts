import { FREE } from './l7b-plan-map.ts';
import type { GridMap, Spot } from './l7b-plan-map.ts';
import { AStar, cellsOf, spotsOf } from './l7b-plan-search.ts';

/** Metres that a path keeps between the middle of the rover and a wall. */
export const ROOM_TO_TURN = 0.085;

/** The cell nearest to a point, of those that `ok` allows; -1 when there is none. */
function nearest(map: GridMap, { x, y }: Readonly<Spot>, ok: (cell: number) => boolean): number {
  let best = -1, least = Infinity;
  for (let i = 0; i < map.size; i++) {
    const d = (map.x(i) - x) ** 2 + (map.y(i) - y) ** 2;
    if (d < least && ok(i)) [best, least] = [i, d];
  }
  return best;
}

/** The shortest path to the place nearest to `to` that can be reached at all; empty when the rover is shut in. */
export function route(map: GridMap, from: Readonly<Spot>, to: Readonly<Spot>): Spot[] {
  const start = nearest(map, from, (i) => map.data[i] === FREE);
  if (start < 0) return [];
  const all = new AStar(map, start, -1, 0); // no goal: it looks at every cell that can be reached
  while (all.step() >= 0);
  return spotsOf(map, cellsOf({ via: all.via, goal: nearest(map, to, (i) => all.cost[i] < Infinity) }));
}
