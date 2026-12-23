import { BufferGeometry, Mesh, Quaternion, Vector3 } from 'three';
import { free, own } from '../../core/mujoco.ts';
import type { MjData } from '../../core/mujoco.ts';
import type { JointRef, Sim, SiteRef } from '../../core/sim.ts';
import { dataViews } from '../../core/views.ts';
import type { DataViews } from '../../core/views.ts';
import type { Viz } from '../../viz/viz.ts';
import type { Chain } from './models.ts';

/**
 * "Where would the hand be at these joint values?", answered by MuJoCo.
 * Works on a second MjData of the same model, so asking never disturbs the running simulation.
 */
export class Kinematics {
  readonly sim: Sim;
  readonly n: number;
  readonly joints: readonly JointRef[];
  /** Joint limits. */
  readonly min: Float64Array;
  readonly max: Float64Array;
  /** Poses of the last `at()`: `ask.xpos`, `ask.site_xpos`, ... */
  readonly ask: DataViews;
  private readonly raw: MjData;

  constructor(sim: Sim, viz: Viz, chain: Chain) {
    this.sim = sim;
    this.joints = chain.joints.map((name) => sim.joint(name));
    this.n = this.joints.length;
    this.min = Float64Array.from(this.joints, (j) => j.min);
    this.max = Float64Array.from(this.joints, (j) => j.max);
    const raw = this.raw = own(new sim.mj.MjData(sim.rawModel));
    this.ask = dataViews(raw);
    // A challenge has no exit hook, but Viz frees every geometry it holds before the model goes away.
    const geometry = new BufferGeometry();
    geometry.addEventListener('dispose', () => free(raw));
    viz.add(new Mesh(geometry)).visible = false;
  }

  /** Forward kinematics: poses everything for joint values `q`, with the rest of the scene as it is now. */
  at(q: ArrayLike<number>): void {
    const { sim, ask, joints } = this, { qpos, mocap_pos, mocap_quat } = sim.data, address = sim.model.jnt_qposadr;
    ask.qpos.set(qpos);
    if (mocap_pos.length > 0) {
      ask.mocap_pos.set(mocap_pos);
      ask.mocap_quat.set(mocap_quat);
    }
    for (let i = 0; i < this.n; i++) ask.qpos[address[joints[i].id]] = q[i];
    sim.mj.mj_kinematics(sim.rawModel, this.raw);
  }

  /**
   * The Jacobian of a site, 6 rows by n columns: what 1 rad/s (or 1 m/s) of each joint does to its velocity (rows 0-2)
   * and spin (rows 3-5), in the world frame. Built from the joint axes and anchors that MuJoCo computed for `data`.
   * Same numbers as `mj_jacSite`, whose binding leaves garbage on every call.
   */
  jacobian(data: DataViews, site: SiteRef, out: Float64Array): void {
    const { n, joints, sim: { model } } = this, { xaxis, xanchor, site_xpos } = data;
    const s = 3 * site.id, x = site_xpos[s], y = site_xpos[s + 1], z = site_xpos[s + 2], body = model.site_bodyid[site.id];
    for (let i = 0; i < n; i++) {
      const j = joints[i].id, a = 3 * j, ax = xaxis[a], ay = xaxis[a + 1], az = xaxis[a + 2];
      const moves = this.carries(model.jnt_bodyid[j], body) ? 1 : 0, hinge = model.jnt_type[j] === 3 ? moves : 0;
      const slide = moves - hinge, rx = x - xanchor[a], ry = y - xanchor[a + 1], rz = z - xanchor[a + 2];
      out[i] = hinge * (ay * rz - az * ry) + slide * ax;
      out[n + i] = hinge * (az * rx - ax * rz) + slide * ay;
      out[2 * n + i] = hinge * (ax * ry - ay * rx) + slide * az;
      out[3 * n + i] = hinge * ax;
      out[4 * n + i] = hinge * ay;
      out[5 * n + i] = hinge * az;
    }
  }

  private carries(ancestor: number, body: number): boolean {
    const parent = this.sim.model.body_parentid;
    while (body > ancestor) body = parent[body];
    return body === ancestor;
  }

  sitePos(site: SiteRef, out: Vector3): Vector3 { return out.fromArray(this.ask.site_xpos, 3 * site.id); }
  siteQuat(site: SiteRef, out: Quaternion): Quaternion {
    const q = this.ask.site_xquat, i = 4 * site.id;
    return out.set(q[i + 1], q[i + 2], q[i + 3], q[i]);
  }
}
