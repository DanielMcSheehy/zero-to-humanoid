import { Quaternion, Vector3 } from 'three';
import { Rng } from '../../core/rng.ts';
import type { SiteRef, Vec3 } from '../../core/sim.ts';
import type { Kinematics } from './kinematics.ts';
import { gram, solveSpd, toNullSpace, turnBetween } from './math.ts';
import type { Chain } from './models.ts';

/** Where the hand should go. Without `quat` any orientation will do. */
export interface HandGoal {
  pos: Vec3;
  quat?: Quaternion | undefined;
  /** Second goal: bring the elbow close to this point, as far as the hand allows. */
  elbow?: Vec3 | undefined;
}

/** The answer of `solve`. One object, refilled by every call. */
export interface IkAnswer {
  /** The hand gets there: within 0.1 mm and 0.001 rad. */
  ok: boolean;
  /** The best joint values found, also when the goal is out of reach. */
  readonly q: Float64Array;
  /** How far the hand stays away: metres, and radians. */
  miss: number;
  turnMiss: number;
  /** Total number of damped least squares steps, and how many start poses they were spread over. */
  iterations: number;
  starts: number;
}

const POS_TOL = 1e-4, TURN_TOL = 1e-3;
const DAMPING = 1e-6; // floor of the damping, for goals already reached
const POSTURE = 0.02; // share of the way home per step, where the hand does not care
const STEPS = 60, STALL = 12; // per start pose; steps without 3 % progress before giving up

/**
 * Damped least squares. The damping grows with the error, which keeps steps small and steady when the goal is out of
 * reach and still converges fast near it. Joints at a limit are taken out of the step, not just clipped.
 */
export class IkSolver {
  /** Errors of the last pose looked at. */
  miss = 0;
  turnMiss = 0;
  readonly answer: IkAnswer;

  private readonly kin: Kinematics;
  private readonly tip: SiteRef;
  private readonly elbow: SiteRef | undefined;
  private readonly home: Float64Array;
  private readonly n: number;
  /** Metres per radian: weighs orientation against position. */
  private readonly lever: number;
  private readonly reach: number;

  private readonly J: Float64Array; // scaled, with the columns of stuck joints zeroed
  private readonly E: Float64Array; // elbow Jacobian, later without what would move the hand
  private readonly free: Uint8Array;
  private readonly dq: Float64Array;
  private readonly row: Float64Array;
  private readonly now: Float64Array;
  private readonly A = new Float64Array(36);
  private readonly y = new Float64Array(6);
  private readonly e = new Float64Array(6);
  private readonly p = new Vector3();
  private readonly turn = new Vector3();
  private readonly quat = new Quaternion();

  constructor(kin: Kinematics, chain: Chain, home: Float64Array) {
    const n = this.n = kin.n;
    this.kin = kin;
    this.home = home;
    this.tip = kin.sim.site(chain.tip);
    this.elbow = chain.elbow === undefined ? undefined : kin.sim.site(chain.elbow);
    this.J = new Float64Array(6 * n);
    this.E = new Float64Array(6 * n);
    this.free = new Uint8Array(n);
    this.dq = new Float64Array(n);
    this.row = new Float64Array(n);
    this.now = new Float64Array(n);
    this.answer = { ok: false, q: new Float64Array(n), miss: 0, turnMiss: 0, iterations: 0, starts: 0 };
    this.reach = this.measureReach();
    this.lever = 0.25 * this.reach;
  }

  /**
   * One step from `q` towards the goal, in place. Returns the largest joint change.
   * `miss` and `turnMiss` describe `q` as it was before the step.
   */
  step(q: Float64Array, goal: HandGoal, maxStep: number, second = true): number {
    this.look(q, goal);
    return this.move(q, goal, maxStep, second);
  }

  /** Both errors as one distance in metres, of the last pose looked at or of an answer. */
  cost(of: { readonly miss: number; readonly turnMiss: number } = this): number {
    const turn = of.turnMiss * this.lever;
    return Math.sqrt(of.miss * of.miss + turn * turn); // Math.hypot leaves garbage
  }

  /** Measures the errors of `q` and leaves its Jacobian ready for `move`. */
  look(q: Float64Array, goal: HandGoal): number {
    const { kin, p, e, turn, lever } = this;
    kin.at(q);
    kin.sitePos(this.tip, p);
    e[0] = goal.pos.x - p.x;
    e[1] = goal.pos.y - p.y;
    e[2] = goal.pos.z - p.z;
    this.miss = Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]);
    this.turnMiss = 0;
    if (goal.quat) {
      turnBetween(kin.siteQuat(this.tip, this.quat), goal.quat, turn);
      this.turnMiss = turn.length();
      e[3] = turn.x * lever;
      e[4] = turn.y * lever;
      e[5] = turn.z * lever;
    }
    return this.cost();
  }

  private move(q: Float64Array, goal: HandGoal, maxStep: number, second: boolean): number {
    const { kin, n, J, e, y, A, dq, free, elbow, lever } = this, { min, max } = kin, m = goal.quat ? 6 : 3;
    kin.jacobian(kin.ask, this.tip, J);
    for (let k = 3 * n; k < 6 * n; k++) J[k] *= lever;
    let size = 0;
    for (let r = 0; r < m; r++) size += e[r] * e[r];
    // Half the reach bounds how strongly the hand's path can bend, so this much damping never overshoots.
    const damping = DAMPING + 0.5 * this.reach * Math.sqrt(size);
    const pull = second && elbow ? goal.elbow : undefined;

    free.fill(1);
    for (let again = true; again;) {
      for (let r = 0; r < 6; r++) y[r] = e[r];
      gram(J, m, n, damping, A);
      solveSpd(A, m, y);
      for (let i = 0; i < n; i++) {
        dq[i] = 0;
        for (let r = 0; r < m; r++) dq[i] += J[r * n + i] * y[r];
      }
      if (pull && elbow) this.pullElbow(pull, elbow, m);
      else if (second) this.leanHome(q, m);

      again = false;
      for (let i = 0; i < n; i++) {
        if (!free[i] || !((q[i] <= min[i] && dq[i] < 0) || (q[i] >= max[i] && dq[i] > 0))) continue;
        free[i] = 0;
        again = true;
        for (let r = 0; r < 6; r++) J[r * n + i] = 0;
      }
    }

    let largest = 0;
    for (let i = 0; i < n; i++) largest = Math.max(largest, Math.abs(dq[i]));
    const scale = largest > maxStep ? maxStep / largest : 1;
    for (let i = 0; i < n; i++) q[i] = Math.min(max[i], Math.max(min[i], q[i] + dq[i] * scale));
    return largest * scale;
  }

  /** Adds the best elbow step among those that leave the hand alone. */
  private pullElbow(goal: Vec3, elbow: SiteRef, m: number): void {
    const { kin, n, J, E, dq, y, A, p, row, free } = this;
    kin.jacobian(kin.ask, elbow, E);
    for (let i = 0; i < n; i++) if (!free[i]) for (let r = 0; r < 3; r++) E[r * n + i] = 0;
    kin.sitePos(elbow, p);
    p.set(goal.x - p.x, goal.y - p.y, goal.z - p.z).clampLength(0, 0.1);
    for (let r = 0; r < 3; r++) {
      let left = p.getComponent(r);
      for (let i = 0; i < n; i++) left -= E[r * n + i] * dq[i];
      y[r] = left;
      for (let i = 0; i < n; i++) row[i] = E[r * n + i];
      toNullSpace(J, m, n, row);
      for (let i = 0; i < n; i++) E[r * n + i] = row[i];
    }
    gram(E, 3, n, 1e-4 + 0.5 * this.reach * Math.sqrt(y[0] * y[0] + y[1] * y[1] + y[2] * y[2]), A);
    solveSpd(A, 3, y);
    for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) dq[i] += E[r * n + i] * y[r];
  }

  /** Where the hand does not care, lean towards the home pose. This also keeps a stretched arm from locking straight. */
  private leanHome(q: Float64Array, m: number): void {
    const { n, J, dq, row, home, free } = this;
    for (let i = 0; i < n; i++) row[i] = free[i] ? POSTURE * (home[i] - q[i]) : 0;
    toNullSpace(J, m, n, row);
    for (let i = 0; i < n; i++) dq[i] += row[i];
  }

  /**
   * Solves from scratch: first from `from`, then from home, then from random poses, always the same ones.
   * Takes about 0.1 ms, but a few milliseconds when the goal is out of reach: call it on an event, not in every step.
   */
  solve(goal: HandGoal, from: ArrayLike<number>, starts = 30): IkAnswer {
    const { now, n, answer, home, kin: { min, max } } = this, rng = new Rng(7);
    let best = Infinity;
    answer.iterations = 0;
    answer.ok = false;
    for (answer.starts = 0; answer.starts < starts && !answer.ok; answer.starts++) {
      for (let i = 0; i < n; i++) {
        now[i] = answer.starts === 0 ? from[i] : answer.starts === 1 ? home[i] : rng.range(min[i], max[i]);
        now[i] = Math.min(max[i], Math.max(min[i], now[i]));
      }
      const cost = this.descend(goal);
      if (cost >= best) continue;
      best = cost;
      answer.q.set(now);
      answer.miss = this.miss;
      answer.turnMiss = this.turnMiss;
      answer.ok = this.there();
    }
    return answer;
  }

  private descend(goal: HandGoal): number {
    const { now, answer } = this;
    let mark = Infinity, moved = Infinity, cost = 0;
    const settle = goal.elbow !== undefined && this.elbow !== undefined;
    for (let i = 0; i < STEPS; i++) {
      cost = this.look(now, goal);
      if (this.there() && (!settle || moved < 1e-3)) return cost;
      if (!settle && i % STALL === 0) {
        if (cost > 0.97 * mark) break;
        mark = cost;
      }
      moved = this.move(now, goal, 0.4, true);
      answer.iterations++;
    }
    // The second goal may still tug at the hand: finish without it.
    for (let i = 0; i < 20; i++) {
      cost = this.look(now, goal);
      if (this.there() || moved < 1e-6) return cost;
      moved = this.move(now, goal, 0.4, false);
      answer.iterations++;
    }
    return this.look(now, goal);
  }

  private there(): boolean { return this.miss < POS_TOL && this.turnMiss < TURN_TOL; }

  /** Length of the arm: the sum of the distances from joint to joint to tip. */
  private measureReach(): number {
    const { kin, p } = this, { xanchor } = kin.ask, last = new Vector3();
    kin.at(this.home);
    let sum = 0;
    for (let i = 0; i < kin.n; i++) {
      p.fromArray(xanchor, 3 * kin.joints[i].id);
      if (i > 0) sum += p.distanceTo(last);
      last.copy(p);
    }
    return Math.max(0.05, sum + kin.sitePos(this.tip, p).distanceTo(last));
  }
}
