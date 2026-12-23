import { seenFrom, turned } from './l7b-localize-rover.ts';
import type { Pose } from './l7b-localize-rover.ts';

/** Place `b` is at `at` as seen from place `a`; `xy` (m) and `yaw` (rad) say how sure that is. */
export interface Edge { a: number; b: number; at: Pose; xy: number; yaw: number }

/** Shifts all places but the first so that they agree with all edges as well as possible (Gauss-Newton, as in SLAM). */
export function relax(places: Pose[], edges: readonly Edge[], rounds = 10): void {
  const n = 3 * places.length, H = new Float64Array(n * n), g = new Float64Array(n), J = new Float64Array(18), e: Pose = { x: 0, y: 0, yaw: 0 };
  for (let round = 0; round < rounds; round++) {
    H.fill(0);
    g.fill(0);
    for (let k = 0; k < 3; k++) H[k * n + k] = 1e12; // the first place stays
    for (const { a, b, at, xy, yaw } of edges) {
      const A = places[a], B = places[b], c = Math.cos(A.yaw), s = Math.sin(A.yaw), dx = B.x - A.x, dy = B.y - A.y;
      seenFrom(A, B, e);
      const error = [e.x - at.x, e.y - at.y, turned(e.yaw - at.yaw)], weight = [xy ** -2, xy ** -2, yaw ** -2];
      J.set([-c, -s, -s * dx + c * dy, c, s, 0, s, -c, -c * dx - s * dy, -s, c, 0, 0, 0, -1, 0, 0, 1]);
      for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
        const at1 = i < 3 ? 3 * a + i : 3 * b + i - 3, w = J[row * 6 + i] * weight[row];
        g[at1] -= w * error[row];
        for (let j = 0; j < 6; j++) H[at1 * n + (j < 3 ? 3 * a + j : 3 * b + j - 3)] += w * J[row * 6 + j];
      }
    }
    solve(H, g, n);
    for (let i = 0; i < places.length; i++) {
      places[i].x += g[3 * i];
      places[i].y += g[3 * i + 1];
      places[i].yaw = turned(places[i].yaw + g[3 * i + 2]);
    }
  }
}

/** Solves H x = g by Cholesky; the answer replaces g. */
function solve(H: Float64Array, g: Float64Array, n: number): void {
  for (let j = 0; j < n; j++) for (let i = j; i < n; i++) {
    let sum = H[i * n + j];
    for (let k = 0; k < j; k++) sum -= H[i * n + k] * H[j * n + k];
    H[i * n + j] = i === j ? Math.sqrt(Math.max(sum, 1e-9)) : sum / H[j * n + j];
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) g[i] -= H[i * n + k] * g[k];
    g[i] /= H[i * n + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) g[i] -= H[k * n + i] * g[k];
    g[i] /= H[i * n + i];
  }
}
