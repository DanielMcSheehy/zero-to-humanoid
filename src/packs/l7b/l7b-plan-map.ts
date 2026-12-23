/** Maps shared by the planning challenges: boxes in the world, and the grid of cells that /map carries. */

/** An upright obstacle: centre and half sizes in metres. */
export interface Box { readonly x: number; readonly y: number; readonly hx: number; readonly hy: number }
export interface Spot { x: number; y: number }

export const FREE = 0, WALL = 100;

/** Cells in the order of nav_msgs/OccupancyGrid: row by row from the near left corner. The middle of the map is at 0, 0. */
export class GridMap {
  readonly cols: number;
  readonly rows: number;
  /** Metres per cell. */
  readonly cell: number;
  /** 0 is free, 100 is a wall. */
  readonly data: Int8Array;

  constructor(cols: number, rows: number, cell: number) {
    this.cols = cols;
    this.rows = rows;
    this.cell = cell;
    this.data = new Int8Array(cols * rows);
  }

  get size(): number { return this.data.length; }
  x(i: number): number { return ((i % this.cols) - (this.cols - 1) / 2) * this.cell; }
  y(i: number): number { return (Math.floor(i / this.cols) - (this.rows - 1) / 2) * this.cell; }
  /** The cell that holds a point; points outside count as the nearest cell. */
  at(x: number, y: number): number {
    const col = Math.round(x / this.cell + (this.cols - 1) / 2), row = Math.round(y / this.cell + (this.rows - 1) / 2);
    return Math.min(this.rows - 1, Math.max(0, row)) * this.cols + Math.min(this.cols - 1, Math.max(0, col));
  }

  /** Marks every cell whose middle lies in a box. */
  fill(boxes: readonly Box[], value = WALL): this {
    for (let i = 0; i < this.size; i++) if (boxes.some((b) => inside(b, this.x(i), this.y(i)))) this.data[i] = value;
    return this;
  }
}

/** Reads a drawing, far row first: '#' is a wall. */
export function gridFrom(drawing: readonly string[], cell: number): GridMap {
  const map = new GridMap(drawing[0].length, drawing.length, cell);
  for (let i = 0; i < map.size; i++) {
    if (drawing[map.rows - 1 - Math.floor(i / map.cols)][i % map.cols] === '#') map.data[i] = WALL;
  }
  return map;
}

/** Joins the wall cells into long boxes. `inset` makes them thinner, so that a robot in the next cell has room. */
export function wallsOf(map: GridMap, inset = 0.015): Box[] {
  const { cols, rows, cell, data } = map, boxes: Box[] = [], half = cell / 2 - inset;
  const wall = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows && data[r * cols + c] === WALL;
  const add = (c: number, r: number, across: number, up: number) => boxes.push({
    x: map.x(r * cols + c) + ((across - 1) * cell) / 2, y: map.y(r * cols + c) + ((up - 1) * cell) / 2,
    hx: half + ((across - 1) * cell) / 2, hy: half + ((up - 1) * cell) / 2,
  });
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!wall(c, r)) continue;
    let across = 1, up = 1;
    if (!wall(c - 1, r)) while (wall(c + across, r)) across++;
    if (!wall(c, r - 1)) while (wall(c, r + up)) up++;
    if (across > 1) add(c, r, across, 1);
    if (up > 1) add(c, r, 1, up);
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => wall(c + dc, r + dr))) add(c, r, 1, 1);
  }
  return boxes;
}

/** MJCF for a list of boxes, `height` metres tall. */
export const boxGeoms = (boxes: readonly Box[], height = 0.07, material = 'sky'): string => boxes.map(({ x, y, hx, hy }) =>
  `<geom type="box" size="${hx} ${hy} ${height / 2}" pos="${x} ${y} ${height / 2}" material="${material}"/>`).join('');

export const inside = (b: Box, x: number, y: number, grow = 0): boolean =>
  Math.abs(x - b.x) <= b.hx + grow && Math.abs(y - b.y) <= b.hy + grow;

/** Can a robot of this radius go straight from a to b? Tests the line against boxes grown by the radius. */
export function clear(boxes: readonly Box[], a: Readonly<Spot>, b: Readonly<Spot>, radius: number): boolean {
  for (let i = 0; i < boxes.length; i++) if (crosses(boxes[i], a, b, radius)) return false;
  return true;
}

function crosses(box: Box, a: Readonly<Spot>, b: Readonly<Spot>, grow: number): boolean {
  let from = 0, to = 1;
  for (let axis = 0; axis < 2; axis++) {
    const start = axis ? a.y - box.y : a.x - box.x, move = axis ? b.y - a.y : b.x - a.x, half = (axis ? box.hy : box.hx) + grow;
    if (Math.abs(move) < 1e-9) {
      if (Math.abs(start) >= half) return false;
      continue;
    }
    const t1 = (-half - start) / move, t2 = (half - start) / move;
    from = Math.max(from, Math.min(t1, t2));
    to = Math.min(to, Math.max(t1, t2));
  }
  return from < to;
}

export const distance = (a: Readonly<Spot>, b: Readonly<Spot>): number => Math.hypot(b.x - a.x, b.y - a.y);
