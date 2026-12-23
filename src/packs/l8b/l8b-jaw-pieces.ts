/** Wooden pieces for the parallel jaw, cut from a thick board: seen from the front, each is a stack of slices with straight sides. */

/** Height, left edge and right edge in centimetres, from the table up. */
type Cut = readonly [z: number, left: number, right: number];
export interface Piece { readonly name: string; readonly material: string; readonly cuts: readonly Cut[]; readonly kg: number }

const DEPTH = 0.022; // half of the thickness of the board, metres

/** Every piece has one stretch where both faces are parallel. The last two lean there. */
export const PIECES: readonly Piece[] = [
  { name: 'cone', material: 'rose', kg: 0.35, cuts: [[0, -5, 5], [9.2, -1.6, 1.6], [12.6, -1.6, 1.6]] },
  { name: 'rocket', material: 'sky', kg: 0.35, cuts: [[0, -3.2, 3.2], [4.4, -3.2, 3.2], [12.6, -0.4, 0.4]] },
  { name: 'step', material: 'wood', kg: 0.35, cuts: [[0, -3, 6], [5, -3, 2.6], [7.8, -3, 2.6], [12.6, 0.4, 2.6]] },
  { name: 'sail', material: 'mint', kg: 0.35, cuts: [[0, -5.5, 5], [4, -3.2, 1.2], [9.5, -0.6, 3.8], [12.6, 2.2, 3]] },
  { name: 'fin', material: 'brass', kg: 0.35, cuts: [[0, -5, 5.5], [6.5, -0.2, 3.6], [12, -2.8, 1]] },
];

const slices = ({ cuts }: Piece) => cuts.slice(1).map((top, i) => [cuts[i], top] as const);
const corners = ([z, left, right]: Cut) => [-DEPTH, DEPTH].flatMap((y) => [left, right].map((x) => `${x / 100} ${y} ${z / 100}`));

/** How far the left and the right face lean at this height (metres), in radians from upright. Positive leans to the right. */
export function lean({ cuts }: Piece, height: number): readonly [left: number, right: number] {
  let i = 1;
  while (i < cuts.length - 1 && height * 100 > cuts[i][0]) i++;
  const [z0, l0, r0] = cuts[i - 1], [z1, l1, r1] = cuts[i];
  return [Math.atan2(l1 - l0, z1 - z0), Math.atan2(r1 - r0, z1 - z0)];
}

/** Goes into <asset>. */
export const pieceMeshes = PIECES.map((piece) => slices(piece).map(([low, top], i) => `<mesh name="${piece.name}${i}" vertex="${[...corners(low), ...corners(top)].join('  ')}"/>`).join('')).join('');

/** One body per piece with its origin on the table, `x` metres to the side. Goes into <worldbody>. */
export const pieceBody = (piece: Piece, x: number, y: number, friction: number): string => {
  const area = ([low, top]: readonly [Cut, Cut]) => ((low[2] - low[1] + top[2] - top[1]) / 2) * (top[0] - low[0]), all = slices(piece), total = all.reduce((sum, s) => sum + area(s), 0);
  return `<body name="${piece.name}" pos="${x} ${y} 0"><freejoint/>${all.map((s, i) => `<geom type="mesh" mesh="${piece.name}${i}" mass="${(piece.kg * area(s)) / total}"
    friction="${friction} .005 .0001" priority="2" solref=".004 1" material="${piece.material}"/>`).join('')}</body>`;
};
