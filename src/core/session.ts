import type { AnyChallenge, Context, Reading, Run, Sfx } from './challenge.ts';
import { ControlSet } from './controls.ts';
import type { ControlSpecs } from './controls.ts';
import { Grabber } from './grab.ts';
import { Hud } from './hud.ts';
import type { MainModule } from './mujoco.ts';
import { Rng } from './rng.ts';
import { Sim } from './sim.ts';
import type { BodyRef } from './sim.ts';
import { Solver } from './solution.ts';
import type { Action, SolutionScript } from './solution.ts';
import { Ros } from '../ros/graph.ts';
import { Viz } from '../viz/viz.ts';

export interface SessionEvents {
  onTell?(text: string): void;
  onSfx?(name: Sfx, volume: number): void;
  onPass?(assisted: boolean): void;
  onFail?(reason: string): void;
  /** A fresh attempt began: plots, gauges and visuals are new objects. */
  onStart?(): void;
  onSolutionEnd?(): void;
}

export type Files = ReadonlyMap<string, Uint8Array>;

/** Loads what a challenge's MJCF refers to. */
export async function loadFiles(challenge: AnyChallenge): Promise<Files> {
  const entries = Object.entries(challenge.files ?? {}).map(async ([name, load]) => {
    const { default: content } = await load();
    const bytes = content.startsWith('data:') ? Uint8Array.from(atob(content.slice(content.indexOf(',') + 1)), (c) => c.charCodeAt(0)) : new TextEncoder().encode(content);
    return [name, bytes] as const;
  });
  return new Map(await Promise.all(entries));
}

/**
 * One open challenge: physics, controls, goal and visuals, with no page and no renderer.
 * The browser and the headless proof run exactly this code.
 */
export class Session {
  readonly challenge: AnyChallenge;
  readonly controls: ControlSet;
  readonly sim: Sim;
  viz!: Viz;
  hud!: Hud;
  state: 'playing' | 'passed' | 'failed' = 'playing';
  progress = 0;
  /** The solution was used since the last reset. */
  assisted = false;
  solver: Solver<ControlSpecs, Run> | undefined;
  /** The body that the view follows. */
  followed: BodyRef | undefined;

  private run!: Run;
  private rng!: Rng;
  /** Resets so far. Every try has its own random numbers, so that nobody wins by learning an order by heart. */
  private tries = 0;
  /** Added to the seed for this attempt. */
  private luck = 0;
  private ros_: Ros | undefined;
  private live: Record<string, number> = {};
  /** What the challenge said about the last `numbers()`. */
  reading: Reading | undefined;
  private starting = false;
  private readonly early: (() => void)[] = [];
  private grabber!: Grabber;
  private script: SolutionScript | undefined;
  private action: Action | undefined;
  private readonly files: Files;
  private readonly events: SessionEvents;

  constructor(mj: MainModule, challenge: AnyChallenge, files: Files = new Map(), events: SessionEvents = {}) {
    this.challenge = challenge;
    this.files = files;
    this.events = events;
    this.controls = new ControlSet(challenge.controls);
    this.rng = new Rng(challenge.seed ?? 1);
    this.sim = new Sim(mj, this.xml(), files);
    try {
      this.begin();
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  get ros(): Ros | undefined {
    return this.ros_;
  }
  get solving(): boolean {
    return this.script !== undefined;
  }

  /** A fresh attempt with other random numbers. */
  reset(): void {
    this.fresh(++this.tries);
  }
  private fresh(luck: number): void {
    this.luck = luck;
    this.endScript();
    this.assisted = false;
    this.controls.reset();
    this.restart();
  }

  /** Resets, then plays the solution through the player's controls. Always with the numbers of the first attempt. */
  startSolution(): void {
    this.fresh(0);
    this.assisted = true;
    this.solver = new Solver<ControlSpecs, Run>(this.sim, this.controls, () => this.run);
    this.script = this.challenge.solution(this.solver);
  }

  /** The player takes over. The attempt still counts as assisted. */
  stopSolution(): void {
    if (!this.script) return;
    this.endScript();
    this.controls.releaseAll();
    this.events.onSolutionEnd?.();
  }

  step(): void {
    const { sim, controls } = this;
    if (this.script) this.tickSolution();
    if (controls.rebuildNeeded) {
      controls.rebuildNeeded = false;
      this.restart();
    }
    if (this.early.length > 0) for (const event of this.early.splice(0)) event();
    const before = sim.time;
    sim.clearPushes();
    this.grabber.apply();
    this.run.step?.(sim.dt);
    this.ros_?.spin(sim.time);
    sim.step();
    controls.endStep();
    if (!sim.healthy(before)) throw new Error(`The simulation blew up at ${before.toFixed(3)} s`);
    this.viz.tick(sim.dt);
    if (this.state !== 'playing') return;
    this.progress = Math.min(1, Math.max(0, this.run.progress()));
    if (Number.isNaN(this.progress)) throw new Error('progress() returned NaN');
    if (this.progress >= 1) {
      this.state = 'passed';
      this.events.onPass?.(this.assisted);
    }
  }

  /** The numbers of the lesson right now. The object is reused until the next attempt. */
  numbers(): Record<string, number> {
    this.reading = this.run.live?.(this.live) ?? undefined;
    return this.live;
  }

  frame(): void {
    this.run.frame?.();
    this.viz.sync();
  }

  dispose(): void {
    this.endScript();
    this.viz?.dispose();
    this.sim.dispose();
  }

  private xml(): string {
    const { mjcf } = this.challenge;
    return typeof mjcf === 'string' ? mjcf : mjcf(this.controls.live as never, this.rng);
  }

  private restart(): void {
    this.viz.dispose();
    this.rng = new Rng((this.challenge.seed ?? 1) + this.luck);
    this.sim.load(this.xml(), this.files);
    this.begin();
  }

  /** Passes on what the challenge says. What it says in `start` waits for the first step: before that, nobody can see it. */
  private report(event: () => void): void {
    if (this.starting) this.early.push(event);
    else event();
  }
  private begin(): void {
    this.state = 'playing';
    this.progress = 0;
    this.live = {};
    this.ros_ = undefined;
    this.viz = new Viz(this.sim, this.controls);
    this.hud = new Hud(this.sim.dt);
    this.grabber = new Grabber(this.sim, this.controls);
    const session = this;
    const ctx: Context<ControlSpecs> = {
      sim: this.sim,
      controls: this.controls.live as never,
      viz: this.viz,
      hud: this.hud,
      rng: this.rng,
      get ros() {
        return (session.ros_ ??= new Ros());
      },
      tell: (text) => this.report(() => this.events.onTell?.(text)),
      fail: (reason) => {
        if (this.state !== 'playing') return;
        this.state = 'failed';
        this.report(() => this.events.onFail?.(reason));
      },
      sfx: (name, volume = 1) => this.report(() => this.events.onSfx?.(name, volume)),
      hold: (seconds, { again = false } = {}) => {
        let held = 0;
        return (ok) => {
          held = !ok || (again && held >= seconds) ? 0 : held + this.sim.dt;
          return Math.min(1, held / seconds);
        };
      },
    };
    const { follow } = this.challenge.camera;
    this.followed = follow === undefined ? undefined : this.sim.body(follow);
    this.early.length = 0;
    this.starting = true;
    this.run = this.challenge.start(ctx);
    this.starting = false;
    this.sim.forward(); // `start` may have moved things
    this.events.onStart?.();
  }

  private tickSolution(): void {
    if (this.action && !this.action.tick(this.sim.dt)) return;
    const next = this.script!.next();
    if (next.done) {
      this.endScript();
      this.events.onSolutionEnd?.();
      return;
    }
    this.action = next.value;
  }

  private endScript(): void {
    this.script = undefined;
    this.action = undefined;
    this.solver = undefined;
  }
}
