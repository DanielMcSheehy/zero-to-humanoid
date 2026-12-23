import type { Box } from './l7b-plan-map.ts';

/** A building of equal square rooms, for the challenge about AMCL. Rooms count from the left, then from the bottom. */
export const ROOM = 0.25, COLS = 6, ROWS = 4; // metres
const WALL = 0.006, POST = 0.02; // half of the thickness, metres

/** `|` is a wall on the right side of a room, `_` one below it. */
const PLAN = [
  '.|. . . . .',
  '. . ._. ._.',
  '.|._.|._.|.',
  '. . . . . .',
];
const EAST: boolean[] = [], SOUTH: boolean[] = [];
for (const line of [...PLAN].reverse()) {
  const row = line.match(/\.[^.]*/g)!;
  for (const room of row) {
    EAST.push(room.includes('|'));
    SOUTH.push(room.includes('_'));
  }
}

/** Up, right, down, left: the step in x and y, and in rooms. */
export const WAYS = [{ x: 0, y: 1, by: COLS }, { x: 1, y: 0, by: 1 }, { x: 0, y: -1, by: -COLS }, { x: -1, y: 0, by: -1 }] as const;
export const roomX = (i: number) => ((i % COLS) - (COLS - 1) / 2) * ROOM;
export const roomY = (i: number) => (Math.floor(i / COLS) - (ROWS - 1) / 2) * ROOM;
export const roomAt = (x: number, y: number) => Math.min(ROWS - 1, Math.max(0, Math.floor(y / ROOM + ROWS / 2))) * COLS + Math.min(COLS - 1, Math.max(0, Math.floor(x / ROOM + COLS / 2)));

/** No wall between a room and the next one that way. */
export function open(i: number, way: number): boolean {
  const col = i % COLS, row = Math.floor(i / COLS);
  if (way === 0) return row < ROWS - 1 && !SOUTH[i + COLS];
  if (way === 1) return col < COLS - 1 && !EAST[i];
  if (way === 2) return row > 0 && !SOUTH[i];
  return col > 0 && !EAST[i - 1];
}

/** The walls around a room, as one number. Rooms with the same number look the same to the lidar. */
export const look = (i: number): number => WAYS.reduce((sum, _, way) => sum + (open(i, way) ? 1 << way : 0), 0);

/** Walls and the posts at all corners. */
export const PARTS: readonly Box[] = (() => {
  const boxes: Box[] = [], halfX = (COLS * ROOM) / 2, halfY = (ROWS * ROOM) / 2;
  for (const s of [-1, 1]) boxes.push({ x: 0, y: s * halfY, hx: halfX + POST, hy: WALL }, { x: s * halfX, y: 0, hx: WALL, hy: halfY + POST });
  for (let i = 0; i < COLS * ROWS; i++) {
    if (EAST[i]) boxes.push({ x: roomX(i) + ROOM / 2, y: roomY(i), hx: WALL, hy: ROOM / 2 });
    if (SOUTH[i]) boxes.push({ x: roomX(i), y: roomY(i) - ROOM / 2, hx: ROOM / 2, hy: WALL });
  }
  for (let c = 0; c <= COLS; c++) for (let r = 0; r <= ROWS; r++) boxes.push({ x: c * ROOM - halfX, y: r * ROOM - halfY, hx: POST, hy: POST });
  return boxes;
})();

/** Where the guesses in `rooms` go when all take one step that way, in groups that see the same walls there. */
export function split(rooms: readonly number[], way: number): number[][] {
  const groups = new Map<number, number[]>();
  for (const i of rooms) {
    const to = i + WAYS[way].by, group = groups.get(look(to));
    if (group) group.push(to);
    else groups.set(look(to), [to]);
  }
  return [...groups.values()];
}

/** The way that leaves one guess after at most `legs` steps, wherever the rover really is; -1 when there is none. */
export function plan(rooms: readonly number[], legs: number): number {
  if (legs === 0) return -1;
  return WAYS.findIndex((_, way) => open(rooms[0], way) && split(rooms, way).every((group) => group.length === 1 || plan(group, legs - 1) >= 0));
}
