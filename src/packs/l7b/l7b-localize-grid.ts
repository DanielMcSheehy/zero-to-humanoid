import { QOS } from '@kit';
import type { RosNode } from '@kit';
import { Tiles } from './l7b-plan-draw.ts';
import { clear, GridMap, inside } from './l7b-plan-map.ts';
import type { Box } from './l7b-plan-map.ts';
import type { Base, Fan, Pose } from './l7b-localize-rover.ts';

const HIT = 0.85, MISS = 0.35, FULL = 3.5; // votes of one beam, and the most votes a square keeps (log odds)
const SURE = 0.6; // votes for calling a square free or full
const FOG = 0x8d93a3, DARK = 0x27304f, WHITE = 0xf5f6fa;

/** An occupancy grid: every beam votes "free" for the squares it crosses and "full" for the one where it ends. */
export class VoteMap {
  readonly map: GridMap;
  /** Log odds per square: 0 is unknown, above 0 rather full. */
  readonly votes: Float32Array;
  private readonly touched: Uint8Array;

  constructor(cols: number, rows: number, cell: number) {
    this.map = new GridMap(cols, rows, cell);
    this.map.data.fill(-1);
    this.votes = new Float32Array(this.map.size);
    this.touched = new Uint8Array(this.map.size).fill(1);
  }

  /** Enters one whole scan taken at this pose. */
  scan(at: Readonly<Pose>, { ranges, angles }: Pick<Base, 'ranges' | 'angles'>, { reach }: Fan): void {
    for (let i = 0; i < ranges.length; i++) {
      const hit = Number.isFinite(ranges[i]), length = hit ? ranges[i] : reach, a = at.yaw + angles[i];
      this.beam(at.x, at.y, at.x + Math.cos(a) * length, at.y + Math.sin(a) * length, hit);
    }
  }

  private beam(x0: number, y0: number, x1: number, y1: number, hit: boolean): void {
    const { map } = this, end = map.at(x1, y1), steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (map.cell * 0.34));
    let last = -1;
    for (let k = 0; k < steps; k++) {
      const cell = map.at(x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps);
      if (cell === last || cell === end) continue;
      this.vote(last = cell, -MISS);
    }
    this.vote(end, hit ? HIT : -MISS);
  }

  vote(cell: number, votes: number): void {
    const sum = this.votes[cell] = Math.max(-FULL, Math.min(FULL, this.votes[cell] + votes));
    this.map.data[cell] = Math.abs(sum) < 1e-3 ? -1 : Math.round(100 / (1 + Math.exp(-sum)));
    this.touched[cell] = 1;
  }
  /** Nobody knows any more. */
  forget(cell: number): void {
    this.votes[cell] = 0;
    this.map.data[cell] = -1;
    this.touched[cell] = 1;
  }

  free(cell: number): boolean { return this.votes[cell] < -SURE; }
  full(cell: number): boolean { return this.votes[cell] > SURE; }
  known(cell: number): boolean { return Math.abs(this.votes[cell]) > SURE; }

  /** True once for each square that has changed since the last call. */
  changed(cell: number): boolean {
    const was = this.touched[cell] === 1;
    this.touched[cell] = 0;
    return was;
  }
}

/** Draws a VoteMap: grey fog over unknown squares, white floor where it is free, a dark lid where it is full. */
export class MapView {
  readonly layers: readonly Tiles[];
  private readonly grid: VoteMap;

  constructor(grid: VoteMap, up: number) {
    this.grid = grid;
    this.layers = [new Tiles(grid.map, 0.003, 0.5), new Tiles(grid.map, up, 0.93)];
  }

  /** Call once per frame. */
  update(): void {
    const { grid, layers: [floor, lid] } = this;
    for (let i = 0; i < grid.map.size; i++) {
      if (!grid.changed(i)) continue;
      const votes = grid.votes[i], sure = Math.min(1, Math.abs(votes) / 2);
      floor.paint(i, WHITE, grid.free(i) ? 1.1 : 0);
      if (grid.known(i)) lid.paint(i, DARK, votes > 0 ? 0.45 + 0.6 * sure : 0);
      else lid.paint(i, FOG, 1.12);
    }
  }
}

/** Says the map on /map, every few tenths of a second. */
export function publishGrid(node: RosNode, { map }: VoteMap, every = 0.5): void {
  const topic = node.publisher('/map', 'nav_msgs/msg/OccupancyGrid', QOS.latched);
  topic.msg.header.frame_id = 'map';
  Object.assign(topic.msg.info, { resolution: map.cell, width: map.cols, height: map.rows });
  topic.msg.info.origin.position.x = (-map.cols * map.cell) / 2;
  topic.msg.info.origin.position.y = (-map.rows * map.cell) / 2;
  node.timer(every, () => {
    topic.msg.data = map.data as Int8Array<ArrayBuffer>;
    topic.publish();
  });
}

/** What a perfect map would say: 0 free, 1 full and visible, 2 hidden inside or behind walls. */
export function truthOf(map: GridMap, boxes: readonly Box[], room: (x: number, y: number) => boolean = () => true): Uint8Array {
  const truth = new Uint8Array(map.size).fill(2);
  const free = (i: number) => room(map.x(i), map.y(i)) && !boxes.some((b) => inside(b, map.x(i), map.y(i)));
  for (let i = 0; i < map.size; i++) if (free(i)) truth[i] = 0;
  for (let i = 0; i < map.size; i++) {
    if (truth[i] !== 2) continue;
    const col = i % map.cols;
    if ((col > 0 && truth[i - 1] === 0) || (col < map.cols - 1 && truth[i + 1] === 0) || truth[i - map.cols] === 0 || truth[i + map.cols] === 0) truth[i] = 1;
  }
  return truth;
}

/** Share of the visible squares that the map has right. */
export function rightShare(grid: VoteMap, truth: Uint8Array): number {
  let right = 0, all = 0;
  for (let i = 0; i < truth.length; i++) {
    if (truth[i] === 2) continue;
    all++;
    if (truth[i] === 0 ? grid.free(i) : grid.full(i)) right++;
  }
  return right / all;
}

/** Can the lidar see this point now? */
export const sees = (boxes: readonly Box[], at: Readonly<Pose>, x: number, y: number, { view, reach }: Fan): boolean => {
  const dx = x - at.x, dy = y - at.y, off = Math.atan2(dy, dx) - at.yaw;
  return Math.hypot(dx, dy) < reach && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < (view * Math.PI) / 360 && clear(boxes, at, { x, y }, 0);
};
