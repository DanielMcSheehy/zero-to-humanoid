import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';

/** Which of the seven bars are lit per digit: top, upper left, upper right, middle, lower left, lower right, bottom. */
const LIT = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
const BLANK = '0000000';
/** Middle of each bar in digit widths and half heights, and whether it lies down. */
const BARS = [[0, 1, 1], [-0.5, 0.5, 0], [0.5, 0.5, 0], [0, 0, 1], [-0.5, -0.5, 0], [0.5, -0.5, 0], [0, -1, 1]] as const;
const PER_CELL = 23; // a minus, three digits of seven bars, a point

export interface DigitCell { x: number; z: number }

/**
 * Numbers such as -0.87 on a panel that faces the viewer (-y), drawn as a seven-segment display.
 * They keep their place on a phone, where many labels close together would push each other away.
 */
export class Digits extends InstancedMesh<BoxGeometry, MeshBasicMaterial> {
  private readonly cells: readonly DigitCell[];
  private readonly high: number;
  private readonly shown: number[];
  private readonly m = new Matrix4();
  private readonly tone = new Color();

  constructor(cells: readonly DigitCell[], y: number, high = 0.056) {
    super(new BoxGeometry(1, 0.002, 1), new MeshBasicMaterial({ color: 0xffffff }), cells.length * PER_CELL);
    this.cells = cells;
    this.high = high;
    this.shown = cells.map(() => Infinity);
    this.position.y = y;
    this.frustumCulled = false;
    for (let i = 0; i < cells.length; i++) {
      this.paint(i, 0x27304f);
      this.show(i, 0);
    }
  }

  paint(cell: number, color: number): void {
    this.tone.setHex(color);
    for (let k = 0; k < PER_CELL; k++) this.setColorAt(cell * PER_CELL + k, this.tone);
    this.instanceColor!.needsUpdate = true;
  }

  /** Shows a value such as -0.87, or with `whole` a number up to 999. NaN clears the cell. */
  show(cell: number, value: number, whole = false): void {
    const all = Math.round(whole ? value : value * 100), key = whole ? all + 1e6 : all;
    if (Object.is(key, this.shown[cell])) return;
    this.shown[cell] = key;
    const { high } = this, wide = high * 0.5, thick = high * 0.15, base = cell * PER_CELL;
    const size = Math.min(999, Math.abs(all));
    const skipped = !whole || size > 99 ? 0 : size > 9 ? 1 : 2; // the minus stands right before the first digit
    this.bar(base, cell, (skipped === 0 ? -1.55 : skipped * 0.82 - 1.37) * high, 0, all < 0 ? wide * 0.8 : 0, thick);
    for (let d = 0; d < 3; d++) {
      const blank = Number.isNaN(all) || (whole && d < 2 && size < 10 ** (2 - d));
      const lit = blank ? BLANK : LIT[Math.floor(size / 10 ** (2 - d)) % 10], x = (d === 0 ? -0.8 : d * 0.82 - 0.62) * high;
      for (let k = 0; k < 7; k++) {
        const [bx, bz, flat] = BARS[k], on = lit[k] === '1' ? 1 : 0;
        this.bar(base + 1 + d * 7 + k, cell, x + bx * wide, bz * high * 0.5, on * (flat ? wide + thick * 0.6 : thick), on * (flat ? thick : high * 0.5));
      }
    }
    const dot = whole || Number.isNaN(all) ? 0 : thick * 1.2;
    this.bar(base + 22, cell, -0.31 * high, -0.5 * high, dot, dot);
    this.instanceMatrix.needsUpdate = true;
  }

  private bar(index: number, cell: number, x: number, z: number, wide: number, high: number): void {
    const { cells, m } = this;
    this.setMatrixAt(index, m.makeScale(wide, wide && 1, high).setPosition(cells[cell].x + x, 0, cells[cell].z + z));
  }
}
