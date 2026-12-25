/*
 * One set of colours for the whole game.
 *
 * Quantities own the saturated colours, and nothing else may use them. The world is made of quiet
 * materials, so an orange arrow is always a force and a yellow thing is always yours to move.
 */
export const QUANTITY = {
  force: 0xff6a13,
  torque: 0x8a4dff,
  velocity: 0x1487ff,
  acceleration: 0x19b5d8,
  energy: 0xf0479a,
  electric: 0x00a896,
  /** Of a gas or a liquid. What it pushes with is a force. */
  pressure: 0x8b8f00,
  /** Positions, angles, distances, plain signals. */
  signal: 0x27304f,
  goal: 0x1fae63,
  danger: 0xd81f45,
  /** Whatever the player can move. */
  player: 0xffc21a,
} as const;
export type Quantity = keyof typeof QUANTITY;

export interface Look { color: number; roughness: number; metalness: number; opacity?: number }
/** Use these names as `material="..."` in MJCF. */
export const MATERIALS = {
  shell: { color: 0xf5f6fa, roughness: 0.32, metalness: 0 },
  graphite: { color: 0x343b52, roughness: 0.45, metalness: 0.1 },
  steel: { color: 0xb9c1cf, roughness: 0.28, metalness: 0.85 },
  brass: { color: 0xc9a86a, roughness: 0.3, metalness: 0.85 },
  rubber: { color: 0x23283a, roughness: 0.9, metalness: 0 },
  wood: { color: 0xdcb98a, roughness: 0.7, metalness: 0 },
  card: { color: 0xc49a6c, roughness: 0.9, metalness: 0 },
  stone: { color: 0x8d93a3, roughness: 0.85, metalness: 0 },
  iron: { color: 0x565d70, roughness: 0.4, metalness: 0.7 },
  mint: { color: 0xa9d8c8, roughness: 0.45, metalness: 0 },
  sky: { color: 0xa8c8e8, roughness: 0.45, metalness: 0 },
  rose: { color: 0xe8b4b8, roughness: 0.45, metalness: 0 },
  glass: { color: 0xcfe4f5, roughness: 0.1, metalness: 0, opacity: 0.35 },
  /** Things the player drags. */
  player: { color: QUANTITY.player, roughness: 0.35, metalness: 0 },
  /** Things that mark where to go. */
  goal: { color: QUANTITY.goal, roughness: 0.4, metalness: 0 },
} as const satisfies Record<string, Look>;
export type MaterialName = keyof typeof MATERIALS;

/** Mat colour of each level, quiet enough to let the quantity colours stand out. */
export const LEVEL_COLOR = [0x5f86ab, 0x7f79b5, 0xb67b62, 0x4a9088, 0x966b92, 0x6176b4, 0x789160, 0xb0904f, 0x59607c] as const;

/** The same for the lessons beside the levels. */
export const EXTRA_COLOR = 0xa65f6c;

export const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

const HEAT = [0x3b6fd6, 0x7fb2e5, 0xf2e9c9, 0xffa73d, 0xe0312f];
const mix = (a: number, b: number, k: number, shift: number) => Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k) << shift;
/** Blue (0) through sand (0.5) to red (1), for temperature, pressure or stress. */
export function heat(t: number): number {
  const x = Math.min(1, Math.max(0, t)) * (HEAT.length - 1);
  const i = Math.min(HEAT.length - 2, Math.floor(x)), k = x - i, a = HEAT[i], b = HEAT[i + 1];
  return mix(a, b, k, 16) | mix(a, b, k, 8) | mix(a, b, k, 0);
}
