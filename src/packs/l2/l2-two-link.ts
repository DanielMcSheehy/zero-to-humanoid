/** Inverse kinematics of an arm with two links, for the game and its lesson. */
export interface Bend { shoulder: number; elbow: number }

/**
 * The joint angles that put the hand `dx`, `dy` from the shoulder, written into `out`. `side` picks one of the two
 * answers: the sign of the elbow angle, which counts from the first link. Beyond the reach of the arm it comes as
 * near as it can.
 */
export function bendTo(dx: number, dy: number, l: number, m: number, side: 1 | -1, out: Bend): Bend {
  const cos = (dx * dx + dy * dy - l * l - m * m) / (2 * l * m);
  out.elbow = side * Math.acos(Math.max(-1, Math.min(1, cos)));
  out.shoulder = Math.atan2(dy, dx) - Math.atan2(m * Math.sin(out.elbow), l + m * Math.cos(out.elbow));
  return out;
}
