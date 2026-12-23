import type { Sim } from '@kit';

/** What the controller wants from one leg in this step. */
export interface LegTask {
  /** Wanted acceleration of the sole, world frame. */
  readonly acc: Float64Array;
  /** Wanted angular acceleration of the foot, world frame. Ignored for point feet. */
  readonly turn: Float64Array;
  /** Most newtons this foot may press with; 0 for a leg in the air. */
  maxLoad: number;
}

/** One leg: geometry of the last physics step, speeds of now. World frame. */
export interface Leg extends LegTask {
  readonly dofs: readonly number[];
  readonly site: number;
  readonly pos: Float64Array;
  readonly vel: Float64Array;
  readonly spin: Float64Array;
  /** Acceleration that the present speeds cause by themselves (J̇·q̇): 3 linear, 3 angular. */
  readonly bias: Float64Array;
  /** 6 rows (linear, angular) by root + leg joints. */
  readonly jac: Float64Array;
  /** Contact points in the frame of the sole: x, y pairs. */
  readonly points: readonly number[];
  /** Task rows of the Jacobian that this leg can control, as many as it has joints. */
  readonly rows: readonly number[];
  /** Which of the leg's joints is the knee, where its angle is in `qpos`, and which way it bends. */
  readonly knee: number;
  readonly kneePos: number;
  readonly bend: 1 | -1;
}

export interface MachineSpec {
  /** Body with the root joints. */
  root: string;
  /** 'free' for a body that floats, 'plane' for slide x, slide z, hinge y. */
  base: 'free' | 'plane';
  /** How much 1 N·m of wrong torque counts against 1 N of wrong force: roll and pitch, then yaw. */
  tip: number;
  spin: number;
  /** Upright joint under the upper body. It turns against the legs when the feet cannot hold the yaw torque. */
  waist?: string;
  legs: readonly { joints: readonly string[]; knee: number; bend: 1 | -1; site: string; points: readonly number[] }[];
}

const G = 9.81;
const SWEEPS = 40; // of the contact force solver; it starts from the forces of the last step
const GRIP = 0.005; // metres: the yaw torque asked from the feet, for each newton of weight
const STRAIGHT = 0.17; // rad
const KEEP = 1e-4; // prefers small forces where several sets of forces do the same

/**
 * Inverse dynamics of a legged robot that stands on whatever its feet touch.
 *
 * In: the wanted acceleration of the centre of mass, of the trunk, of each foot and of the other joints.
 * Out: joint torques. In between it looks for contact forces that a real foot can have: they only push,
 * stay inside the friction cone and act inside the sole. What the feet cannot give, the robot does not get.
 */
export class Dynamics {
  readonly legs: readonly Leg[];
  /** Root coordinates: 6, or 3 for a planar robot. */
  readonly nr: number;
  readonly mass: number;
  readonly com = new Float64Array(3);
  readonly comVel = new Float64Array(3);
  /** Wanted: acceleration of the centre of mass and of the trunk's rotation, world frame. */
  readonly comAcc = new Float64Array(3);
  readonly trunkAcc = new Float64Array(3);
  /** Wanted acceleration per joint coordinate, for joints outside the legs. */
  readonly posture: Float64Array;
  /** Result: torque per joint coordinate. */
  readonly tau: Float64Array;
  /** Result: planned contact forces, x y z per contact point, leg after leg. */
  readonly force: Float64Array;
  /** Friction coefficient the controller counts on. */
  mu = 0.7;

  private readonly sim: Sim;
  /** Where the robot's coordinates start in `qvel`. */
  readonly first: number;
  private readonly nv: number;
  private readonly planar: boolean;
  private readonly body: number;
  private readonly waist: number;
  private readonly tip: number;
  private readonly spin: number;
  private readonly free: readonly number[];
  private readonly jointOf: Int32Array;
  private readonly axis: Float64Array;
  private readonly anchor: Float64Array;
  private readonly M: Float64Array;
  private readonly h: Float64Array;
  private readonly acc: Float64Array;
  private readonly comRows: readonly number[];
  private readonly spinRows: readonly number[];
  // Per leg: joint accelerations = c - D * root accelerations.
  private readonly c: readonly Float64Array[];
  private readonly D: readonly Float64Array[];
  private readonly lu = new Float64Array(6 * 13);
  private readonly root = new Float64Array(6 * 7);
  private readonly A: Float64Array;
  private readonly want = new Float64Array(6);
  private readonly rest = new Float64Array(6);
  private readonly rownnz: Int32Array;
  private readonly rowadr: Int32Array;
  private readonly colind: Int32Array;
  private inertia: Float64Array = new Float64Array(0);

  constructor(sim: Sim, spec: MachineSpec) {
    this.sim = sim;
    const { model } = sim, raw = sim.rawModel;
    this.planar = spec.base === 'plane';
    this.nr = this.planar ? 3 : 6;
    this.comRows = this.planar ? [0, 1] : [0, 1, 2];
    this.spinRows = this.planar ? [2] : [3, 4, 5];
    this.body = sim.body(spec.root).id;
    this.mass = model.body_subtreemass[this.body];
    const first = this.first = model.body_dofadr[this.body];
    this.rownnz = Int32Array.from(raw.M_rownnz as Int32Array);
    this.rowadr = Int32Array.from(raw.M_rowadr as Int32Array);
    this.colind = Int32Array.from(raw.M_colind as Int32Array);
    // The robot's own coordinates: the root and every joint below it.
    let nv = this.nr;
    const joints: number[] = [];
    for (let j = 0; j < sim.count('JOINT'); j++) {
      if (model.body_rootid[model.jnt_bodyid[j]] !== this.body) continue;
      const dof = model.jnt_dofadr[j] - first;
      joints[dof] = j;
      nv = Math.max(nv, dof + 1);
    }
    this.nv = nv;
    this.jointOf = Int32Array.from({ length: nv }, (_, i) => joints[i] ?? -1);
    this.axis = new Float64Array(3 * nv);
    this.anchor = new Float64Array(3 * nv);
    this.M = new Float64Array(nv * nv);
    this.h = new Float64Array(nv);
    this.acc = new Float64Array(nv);
    this.posture = new Float64Array(nv);
    this.tau = new Float64Array(nv);
    this.legs = spec.legs.map(({ joints: names, site, points, knee, bend }) => {
      const dofs = names.map((n) => model.jnt_dofadr[sim.joint(n).id] - first);
      return {
        dofs, points, knee, bend, site: sim.site(site).id, kneePos: model.jnt_qposadr[sim.joint(names[knee]).id],
        rows: this.planar ? [0, 2, 4] : dofs.length === 3 ? [0, 1, 2] : [0, 1, 2, 3, 4, 5],
        pos: new Float64Array(3), vel: new Float64Array(3), spin: new Float64Array(3), bias: new Float64Array(6),
        jac: new Float64Array(6 * (this.nr + dofs.length)),
        acc: new Float64Array(3), turn: new Float64Array(3), maxLoad: 0,
      };
    });
    this.tip = spec.tip;
    this.spin = spec.spin;
    this.waist = spec.waist ? model.jnt_dofadr[sim.joint(spec.waist).id] - first : -1;
    const inLeg = new Set(this.legs.flatMap((l) => l.dofs));
    this.free = Array.from({ length: nv - this.nr }, (_, i) => i + this.nr).filter((d) => !inLeg.has(d));
    this.c = this.legs.map((l) => new Float64Array(l.dofs.length));
    this.D = this.legs.map((l) => new Float64Array(l.dofs.length * this.nr));
    const points = this.legs.reduce((n, l) => n + l.points.length / 2, 0);
    this.force = new Float64Array(3 * points);
    this.A = new Float64Array(7 * 3 * points);
  }

  /** Reads the state: call first in every step. */
  read(): void {
    const { sim, nv, nr, axis, anchor, jointOf, com, comVel, M } = this;
    const { data } = sim;
    const { xaxis, xanchor, qvel } = data;
    for (let i = this.planar ? 0 : 6; i < nv; i++) {
      const j = 3 * jointOf[i];
      for (let k = 0; k < 3; k++) {
        axis[3 * i + k] = xaxis[j + k];
        anchor[3 * i + k] = xanchor[j + k];
      }
    }
    const b = this.body;
    if (!this.planar) {
      const { xmat, xpos } = data;
      for (let i = 0; i < 3; i++) {
        axis[3 * i + i] = 1;
        for (let k = 0; k < 3; k++) {
          axis[9 + 3 * i + k] = xmat[9 * b + 3 * k + i]; // turns about its own axes
          anchor[9 + 3 * i + k] = xpos[3 * b + k];
        }
      }
    }
    if (this.inertia.length === 0) this.inertia = sim.rawData.M as Float64Array; // gone when WASM memory grew
    const { inertia, rownnz, rowadr, colind, first } = this;
    for (let i = 0; i < nv; i++) {
      for (let k = rowadr[first + i], end = k + rownnz[first + i]; k < end; k++) {
        const j = colind[k] - first;
        M[i * nv + j] = M[j * nv + i] = inertia[k];
      }
    }
    const { qfrc_bias, qfrc_passive, subtree_com, site_xpos } = data;
    for (let i = 0; i < nv; i++) this.h[i] = qfrc_bias[first + i] - qfrc_passive[first + i];
    for (let k = 0; k < 3; k++) com[k] = subtree_com[3 * b + k];
    for (let q = 0; q < this.comRows.length; q++) {
      const row = this.comRows[q];
      let p = 0;
      for (let i = 0; i < nv; i++) p += M[row * nv + i] * qvel[first + i];
      comVel[this.planar ? 2 * row : row] = p / this.mass;
    }
    for (let l = 0; l < this.legs.length; l++) {
      const leg = this.legs[l], { jac, pos, vel, spin, dofs } = leg, n = nr + dofs.length;
      for (let k = 0; k < 3; k++) pos[k] = site_xpos[3 * leg.site + k];
      vel.fill(0);
      spin.fill(0);
      for (let c = 0; c < n; c++) {
        const i = c < nr ? c : dofs[c - nr], a = 3 * i, x = axis[a], y = axis[a + 1], z = axis[a + 2];
        let jx = x, jy = y, jz = z, turns = 0;
        if (i >= (this.planar ? 2 : 3)) {
          const rx = pos[0] - anchor[a], ry = pos[1] - anchor[a + 1], rz = pos[2] - anchor[a + 2];
          jx = y * rz - z * ry;
          jy = z * rx - x * rz;
          jz = x * ry - y * rx;
          turns = 1;
        }
        jac[c] = jx;
        jac[n + c] = jy;
        jac[2 * n + c] = jz;
        jac[3 * n + c] = turns * x;
        jac[4 * n + c] = turns * y;
        jac[5 * n + c] = turns * z;
        const v = qvel[first + i];
        vel[0] += jx * v;
        vel[1] += jy * v;
        vel[2] += jz * v;
        spin[0] += turns * x * v;
        spin[1] += turns * y * v;
        spin[2] += turns * z * v;
      }
      this.velocityProducts(leg);
    }
  }

  /** Walks down the leg and collects centripetal and Coriolis accelerations of the sole. */
  private velocityProducts({ dofs, pos, bias }: Leg): void {
    const { axis, anchor, planar, first } = this, { qvel } = this.sim.data;
    let wx = 0, wy = 0, wz = 0;
    for (let i = planar ? 2 : 3; i < this.nr; i++) {
      wx += axis[3 * i] * qvel[first + i];
      wy += axis[3 * i + 1] * qvel[first + i];
      wz += axis[3 * i + 2] * qvel[first + i];
    }
    let ax = 0, ay = 0, az = 0, ux = 0, uy = 0, uz = 0; // linear and angular acceleration so far
    const start = 3 * (planar ? 2 : 3);
    let px = anchor[start], py = anchor[start + 1], pz = anchor[start + 2];
    for (let j = 0; j <= dofs.length; j++) {
      const a = 3 * (dofs[j] ?? 0), end = j === dofs.length;
      const qx = end ? pos[0] : anchor[a], qy = end ? pos[1] : anchor[a + 1], qz = end ? pos[2] : anchor[a + 2];
      const rx = qx - px, ry = qy - py, rz = qz - pz;
      const cx = wy * rz - wz * ry, cy = wz * rx - wx * rz, cz = wx * ry - wy * rx;
      ax += uy * rz - uz * ry + wy * cz - wz * cy;
      ay += uz * rx - ux * rz + wz * cx - wx * cz;
      az += ux * ry - uy * rx + wx * cy - wy * cx;
      px = qx;
      py = qy;
      pz = qz;
      if (end) break;
      const v = qvel[first + dofs[j]], sx = axis[a] * v, sy = axis[a + 1] * v, sz = axis[a + 2] * v;
      ux += wy * sz - wz * sy;
      uy += wz * sx - wx * sz;
      uz += wx * sy - wy * sx;
      wx += sx;
      wy += sy;
      wz += sz;
    }
    bias[0] = ax;
    bias[1] = ay;
    bias[2] = az;
    bias[3] = ux;
    bias[4] = uy;
    bias[5] = uz;
  }

  /** Turns the wishes into `tau`. */
  solve(): void {
    const { nv, nr, M, h, acc, legs, c, D, tau, comRows, spinRows, axis, free } = this;
    for (let l = 0; l < legs.length; l++) this.invertLeg(legs[l], c[l], D[l]);
    acc.fill(0);
    for (let q = 0; q < free.length; q++) acc[free[q]] = this.posture[free[q]];

    // Which root acceleration gives the centre of mass and the trunk what they should have?
    const R = this.root, w = nr + 1;
    R.fill(0);
    for (let q = 0; q < comRows.length; q++) {
      const row = comRows[q];
      const k = this.planar ? 2 * row : row;
      let rhs = this.mass * (this.comAcc[k] + (k === 2 ? G : 0)) - h[row];
      for (let i = 0; i < nr; i++) R[row * w + i] = M[row * nv + i];
      for (let f = 0; f < free.length; f++) rhs -= M[row * nv + free[f]] * acc[free[f]];
      for (let l = 0; l < legs.length; l++) {
        const { dofs } = legs[l];
        for (let j = 0; j < dofs.length; j++) {
          const m = M[row * nv + dofs[j]];
          rhs -= m * c[l][j];
          for (let i = 0; i < nr; i++) R[row * w + i] -= m * D[l][j * nr + i];
        }
      }
      R[row * w + nr] = rhs;
    }
    for (let q = 0; q < spinRows.length; q++) {
      const row = spinRows[q];
      R[row * w + row] = 1;
      R[row * w + nr] = axis[3 * row] * this.trunkAcc[0] + axis[3 * row + 1] * this.trunkAcc[1] + axis[3 * row + 2] * this.trunkAcc[2];
    }
    eliminate(R, nr, w);
    for (let i = 0; i < nr; i++) acc[i] = R[i * w + nr];
    for (let l = 0; l < legs.length; l++) {
      const { dofs } = legs[l];
      for (let j = 0; j < dofs.length; j++) {
        let a = c[l][j];
        for (let i = 0; i < nr; i++) a -= D[l][j * nr + i] * acc[i];
        acc[dofs[j]] = a;
      }
    }
    for (let i = 0; i < nv; i++) {
      let t = h[i];
      for (let j = 0; j < nv; j++) t += M[i * nv + j] * acc[j];
      tau[i] = t;
    }
    this.contactForces();

    // The feet carry part of it: subtract what the ground does.
    let p = 0;
    for (let l = 0; l < legs.length; l++) {
      const { dofs, points, jac, site } = legs[l], n = nr + dofs.length;
      const { site_xmat } = this.sim.data, m = 9 * site;
      for (let q = 0; q < points.length; q += 2, p += 3) {
        const fx = this.force[p], fy = this.force[p + 1], fz = this.force[p + 2];
        if (fz === 0) continue;
        const rx = site_xmat[m] * points[q] + site_xmat[m + 1] * points[q + 1];
        const ry = site_xmat[m + 3] * points[q] + site_xmat[m + 4] * points[q + 1];
        const rz = site_xmat[m + 6] * points[q] + site_xmat[m + 7] * points[q + 1];
        const tx = ry * fz - rz * fy, ty = rz * fx - rx * fz, tz = rx * fy - ry * fx;
        for (let j = 0; j < dofs.length; j++) {
          const k = nr + j;
          tau[dofs[j]] -= jac[k] * fx + jac[n + k] * fy + jac[2 * n + k] * fz + jac[3 * n + k] * tx + jac[4 * n + k] * ty + jac[5 * n + k] * tz;
        }
      }
    }
  }

  /** c = J⁻¹(wanted - bias), D = J⁻¹ J_root. */
  private invertLeg(leg: Leg, c: Float64Array, D: Float64Array): void {
    const { nr, lu } = this, { dofs, rows, jac, bias } = leg, k = dofs.length, n = nr + k, w = k + nr + 1;
    for (let r = 0; r < k; r++) {
      const row = rows[r];
      for (let j = 0; j < k; j++) lu[r * w + j] = jac[row * n + nr + j];
      for (let i = 0; i < nr; i++) lu[r * w + k + i] = jac[row * n + i];
      lu[r * w + k + nr] = (row < 3 ? leg.acc[row] : leg.turn[row - 3]) - bias[row];
    }
    // A straight leg cannot move its foot up or down. Then the knee gets its own wish instead: bend.
    const { qpos, qvel } = this.sim.data, bent = leg.bend * qpos[leg.kneePos];
    if (bent < STRAIGHT) {
      const at = rows.indexOf(2) * w;
      for (let j = 0; j < w; j++) lu[at + j] = 0;
      lu[at + leg.knee] = 1;
      lu[at + w - 1] = leg.bend * 400 * (STRAIGHT + 0.05 - bent) - 40 * qvel[this.first + dofs[leg.knee]];
    }
    eliminate(lu, k, w);
    for (let j = 0; j < k; j++) {
      for (let i = 0; i < nr; i++) D[j * nr + i] = lu[j * w + k + i];
      c[j] = lu[j * w + k + nr];
    }
  }

  /** Least squares with friction limits, by projected Gauss-Seidel. */
  private contactForces(): void {
    const { A, force, want, rest, legs, tau, axis, com, nr, planar, mu, tip, spin } = this;
    // Force and torque about the centre of mass that the ground should give.
    want.fill(0);
    if (planar) {
      want[0] = tau[0];
      want[2] = tau[1];
      want[4] = tau[2];
    } else {
      for (let i = 0; i < 3; i++) {
        want[i] = tau[i];
        for (let k = 0; k < 3; k++) want[3 + k] += axis[9 + 3 * i + k] * tau[3 + i];
      }
    }
    const o = 3 * (nr - 1), dx = this.anchor[o] - com[0], dy = this.anchor[o + 1] - com[1], dz = this.anchor[o + 2] - com[2];
    want[3] = tip * (want[3] + dy * want[2] - dz * want[1]);
    want[4] = tip * (want[4] + dz * want[0] - dx * want[2]);
    want[5] = spin * (want[5] + dx * want[1] - dy * want[0]);
    if (planar) want[3] = want[5] = 0;
    if (this.waist >= 0) {
      const w = this.waist, limit = spin * GRIP * this.mass * G, over = want[5] - Math.max(-limit, Math.min(limit, want[5]));
      if (over !== 0) {
        const { M, nv } = this, a = over / (spin * M[w * nv + w]);
        for (let i = 0; i < nv; i++) tau[i] -= M[i * nv + w] * a;
        want[5] -= over;
      }
    }
    for (let k = 0; k < 6; k++) rest[k] = -want[k];

    const { site_xmat } = this.sim.data;
    let p = 0;
    for (let l = 0; l < legs.length; l++) {
      const { points, site, pos, maxLoad } = legs[l], m = 9 * site;
      for (let q = 0; q < points.length; q += 2, p += 3) {
        if (maxLoad <= 0) {
          force[p] = force[p + 1] = force[p + 2] = 0;
          continue;
        }
        const x = points[q], y = points[q + 1];
        const rx = pos[0] + site_xmat[m] * x + site_xmat[m + 1] * y - com[0];
        const ry = planar ? 0 : pos[1] + site_xmat[m + 3] * x + site_xmat[m + 4] * y - com[1];
        const rz = pos[2] + site_xmat[m + 6] * x + site_xmat[m + 7] * y - com[2];
        column(A, 7 * p, 0, 0, tip * rz, planar ? 0 : -spin * ry);
        column(A, 7 * (p + 1), 1, -tip * rz, 0, spin * rx);
        column(A, 7 * (p + 2), 2, planar ? 0 : tip * ry, -tip * rx, 0);
        if (planar) force[p + 1] = 0;
        for (let j = 0; j < 3; j++) for (let k = 0; k < 6; k++) rest[k] += A[7 * (p + j) + k] * force[p + j];
      }
    }
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      p = 0;
      for (let l = 0; l < legs.length; l++) {
        const { points, maxLoad } = legs[l], n = points.length / 2;
        if (maxLoad <= 0) {
          p += 3 * n;
          continue;
        }
        for (let q = 0; q < n; q++, p += 3) {
          this.relax(p + 2, 0, maxLoad / n);
          const grip = mu * Math.SQRT1_2 * force[p + 2];
          this.relax(p, -grip, grip);
          if (!planar) this.relax(p + 1, -grip, grip);
        }
      }
    }
  }

  private relax(i: number, min: number, max: number): void {
    const { A, rest, force } = this, a = 7 * i;
    let g = KEEP * force[i];
    for (let k = 0; k < 6; k++) g += A[a + k] * rest[k];
    const next = Math.min(max, Math.max(min, force[i] - g / A[a + 6])), change = next - force[i];
    if (change === 0) return;
    force[i] = next;
    for (let k = 0; k < 6; k++) rest[k] += A[a + k] * change;
  }
}

/** What 1 N along axis `along` does: force, torque about the centre of mass, and the squared length of it all. */
function column(A: Float64Array, at: number, along: number, tx: number, ty: number, tz: number): void {
  A[at] = A[at + 1] = A[at + 2] = 0;
  A[at + along] = 1;
  A[at + 3] = tx;
  A[at + 4] = ty;
  A[at + 5] = tz;
  A[at + 6] = 1 + tx * tx + ty * ty + tz * tz + KEEP;
}

/** Gauss-Jordan with pivoting, in place: `n` equations, `w` numbers in a row. A dead-straight knee gives a tiny pivot, which is kept away from 0. */
function eliminate(a: Float64Array, n: number, w: number): void {
  for (let k = 0; k < n; k++) {
    let best = k;
    for (let r = k + 1; r < n; r++) if (Math.abs(a[r * w + k]) > Math.abs(a[best * w + k])) best = r;
    if (best !== k) {
      for (let j = k; j < w; j++) {
        const t = a[k * w + j];
        a[k * w + j] = a[best * w + j];
        a[best * w + j] = t;
      }
    }
    let pivot = a[k * w + k];
    if (Math.abs(pivot) < 0.02) pivot = pivot < 0 ? -0.02 : 0.02;
    for (let j = k; j < w; j++) a[k * w + j] /= pivot;
    for (let r = 0; r < n; r++) {
      const f = a[r * w + k];
      if (r === k || f === 0) continue;
      for (let j = k; j < w; j++) a[r * w + j] -= f * a[k * w + j];
    }
  }
}
