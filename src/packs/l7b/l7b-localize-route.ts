import { FREE, GridMap, inside, WALL } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';
import { AStar, cellsOf, spotsOf } from './l7b-plan-search.ts';

/** Metres that a path keeps between the middle of the rover and a wall. */
export const ROOM_TO_TURN = 0.085;

/** A grid for planning: walls are thicker by the size of the rover. */
export function roomy(cols: number, rows: number, cell: number, boxes: readonly Box[]): GridMap {
  const map = new GridMap(cols, rows, cell);
  for (let i = 0; i < map.size; i++) if (boxes.some((b) => inside(b, map.x(i), map.y(i), ROOM_TO_TURN))) map.data[i] = WALL;
  return map;
}

export function nearestFree(map: GridMap, { x, y }: Readonly<Spot>): number {
  let best = -1, least = Infinity;
  for (let i = 0; i < map.size; i++) {
    const d = map.data[i] === FREE ? (map.x(i) - x) ** 2 + (map.y(i) - y) ** 2 : Infinity;
    if (d < least) [best, least] = [i, d];
  }
  return best;
}

/** The shortest path between the free cells nearest to two points; empty when there is none. */
export function route(map: GridMap, from: Readonly<Spot>, to: Readonly<Spot>): Spot[] {
  const start = nearestFree(map, from), goal = nearestFree(map, to);
  if (start < 0 || goal < 0) return [];
  const search = new AStar(map, start, goal, 1);
  while (search.step() >= 0 && !search.done);
  return search.done ? spotsOf(map, cellsOf(search)) : [];
}
