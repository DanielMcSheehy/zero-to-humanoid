import { Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../../core/sim.ts';

// Small dense linear algebra on arrays the caller owns, row by row. Nothing here allocates.

/** out = J Jᵀ + damping I, for a J of m rows and n columns. */
export function gram(J: Float64Array, m: number, n: number, damping: number, out: Float64Array): void {
  for (let r = 0; r < m; r++) {
    for (let c = 0; c <= r; c++) {
      let sum = r === c ? damping : 0;
      for (let k = 0; k < n; k++) sum += J[r * n + k] * J[c * n + k];
      out[r * m + c] = out[c * m + r] = sum;
    }
  }
}

/** Solves A x = b in place for a symmetric positive definite A, which is overwritten by its Cholesky factor. */
export function solveSpd(A: Float64Array, m: number, b: Float64Array): void {
  for (let r = 0; r < m; r++) {
    for (let c = 0; c <= r; c++) {
      let sum = A[r * m + c];
      for (let k = 0; k < c; k++) sum -= A[r * m + k] * A[c * m + k];
      A[r * m + c] = r === c ? Math.sqrt(Math.max(sum, 1e-18)) : sum / A[c * m + c];
    }
  }
  for (let r = 0; r < m; r++) {
    for (let k = 0; k < r; k++) b[r] -= A[r * m + k] * b[k];
    b[r] /= A[r * m + r];
  }
  for (let r = m - 1; r >= 0; r--) {
    for (let k = r + 1; k < m; k++) b[r] -= A[k * m + r] * b[k];
    b[r] /= A[r * m + r];
  }
}

const NULL_DAMPING = 1e-6;
const A = new Float64Array(36), y = new Float64Array(6);

/** Removes from z everything that moves the hand: what is left only changes the arm's posture. */
export function toNullSpace(J: Float64Array, m: number, n: number, z: Float64Array): void {
  for (let r = 0; r < m; r++) {
    y[r] = 0;
    for (let k = 0; k < n; k++) y[r] += J[r * n + k] * z[k];
  }
  gram(J, m, n, NULL_DAMPING, A);
  solveSpd(A, m, y);
  for (let k = 0; k < n; k++) for (let r = 0; r < m; r++) z[k] -= J[r * n + k] * y[r];
}

const turn = new Quaternion();

/** The turn that brings `from` to `to`, as axis times angle in the world frame. */
export function turnBetween(from: Quaternion, to: Quaternion, out: Vector3): Vector3 {
  turn.copy(from).conjugate().premultiply(to);
  const sin = Math.sqrt(turn.x * turn.x + turn.y * turn.y + turn.z * turn.z), side = turn.w < 0 ? -1 : 1;
  const k = sin < 1e-9 ? 2 * side : (2 * side * Math.atan2(sin, Math.abs(turn.w))) / sin;
  return out.set(turn.x * k, turn.y * k, turn.z * k);
}

const S = new Float64Array(9), V = new Float64Array(9);

/**
 * Principal axes of the ellipsoid that J (first 3 rows) makes of all joint speeds of total size 1.
 * `size` gets the half lengths, longest first (the singular values), `quat` the matching x, y, z axes.
 */
export function ellipsoid(J: Float64Array, n: number, size: Vector3, quat: Quaternion): void {
  gram(J, 3, n, 0, S);
  V.fill(0);
  V[0] = V[4] = V[8] = 1;
  for (let sweep = 0; sweep < 12; sweep++) { // Jacobi rotations
    if (Math.abs(S[1]) + Math.abs(S[2]) + Math.abs(S[5]) < 1e-14) break;
    for (let p = 0; p < 2; p++) for (let q = p + 1; q < 3; q++) rotate(p, q);
  }
  for (let i = 0; i < 2; i++) for (let k = i + 1; k < 3; k++) if (S[4 * k] > S[4 * i]) swap(i, k);
  size.set(Math.sqrt(Math.max(0, S[0])), Math.sqrt(Math.max(0, S[4])), Math.sqrt(Math.max(0, S[8])));
  // The third axis follows from the first two, so that the frame is right-handed.
  V[2] = V[3] * V[7] - V[6] * V[4];
  V[5] = V[6] * V[1] - V[0] * V[7];
  V[8] = V[0] * V[4] - V[3] * V[1];
  fromColumns(V[0], V[3], V[6], V[1], V[4], V[7], V[2], V[5], V[8], quat);
}

function rotate(p: number, q: number): void {
  const off = S[3 * p + q];
  if (Math.abs(off) < 1e-300) return;
  const theta = (S[4 * q] - S[4 * p]) / (2 * off);
  const t = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
  const c = 1 / Math.sqrt(t * t + 1), s = t * c;
  for (let k = 0; k < 3; k++) mix(S, 3 * k + p, 3 * k + q, c, s);
  for (let k = 0; k < 3; k++) mix(S, 3 * p + k, 3 * q + k, c, s);
  for (let k = 0; k < 3; k++) mix(V, 3 * k + p, 3 * k + q, c, s);
}
function mix(M: Float64Array, a: number, b: number, c: number, s: number): void {
  const x = M[a], z = M[b];
  M[a] = c * x - s * z;
  M[b] = s * x + c * z;
}
function swap(i: number, k: number): void {
  const value = S[4 * i];
  S[4 * i] = S[4 * k];
  S[4 * k] = value;
  for (let r = 0; r < 3; r++) {
    const x = V[3 * r + i];
    V[3 * r + i] = V[3 * r + k];
    V[3 * r + k] = x;
  }
}

function fromColumns(
  xx: number, xy: number, xz: number, yx: number, yy: number, yz: number, zx: number, zy: number, zz: number, out: Quaternion,
): Quaternion {
  const trace = xx + yy + zz;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return out.set((yz - zy) * s, (zx - xz) * s, (xy - yx) * s, 0.25 / s);
  }
  if (xx > yy && xx > zz) {
    const s = 2 * Math.sqrt(1 + xx - yy - zz);
    return out.set(0.25 * s, (yx + xy) / s, (zx + xz) / s, (yz - zy) / s);
  }
  if (yy > zz) {
    const s = 2 * Math.sqrt(1 + yy - xx - zz);
    return out.set((yx + xy) / s, 0.25 * s, (zy + yz) / s, (zx - xz) / s);
  }
  const s = 2 * Math.sqrt(1 + zz - xx - yy);
  return out.set((zx + xz) / s, (zy + yz) / s, 0.25 * s, (xy - yx) / s);
}

const ax = new Vector3(), ay = new Vector3(), az = new Vector3();
const TO_VIEWER: Vec3 = { x: 0, y: -1, z: 0 };

/**
 * The hand orientation whose tool points along `direction`: `aim(v(0, 0, -1))` is "straight down".
 * `side` is where the hand's y axis goes, as nearly as possible. A gripper opens along x, so with the
 * default (towards the viewer) the player sees it open and close.
 */
export function aim(direction: Vec3, out = new Quaternion(), side: Vec3 = TO_VIEWER): Quaternion {
  az.set(direction.x, direction.y, direction.z).normalize();
  ay.set(side.x, side.y, side.z).addScaledVector(az, -az.dot(side as Vector3));
  if (ay.lengthSq() < 1e-6) ay.set(0, 0, 1).addScaledVector(az, -az.z); // pointing along `side` itself
  ay.normalize();
  ax.crossVectors(ay, az);
  return fromColumns(ax.x, ax.y, ax.z, ay.x, ay.y, ay.z, az.x, az.y, az.z, out);
}
