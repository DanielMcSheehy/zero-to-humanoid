import { Vector3 } from 'three';
import type { Point } from '../core/controls.ts';
import { ControlSet } from '../core/controls.ts';
import type { MainModule } from '../core/mujoco.ts';
import { Sim } from '../core/sim.ts';
import { Viz } from '../viz/viz.ts';
import type { Numbers, Scene } from './lesson.ts';

/** The 3D picture of a step: a model that is posed for every moment, never simulated. */
export class ScenePicture {
  readonly sim: Sim;
  readonly viz: Viz;
  private readonly pose: (t: number, n: Numbers) => void;
  private readonly spots = new Map<string, { readonly pos: Vector3 }>();
  private last = 0;

  constructor(mj: MainModule, scene: Scene) {
    this.sim = new Sim(mj, scene.mjcf);
    this.viz = new Viz(this.sim, new ControlSet({}));
    try {
      this.sim.forward();
      this.pose = scene.start({ sim: this.sim, viz: this.viz });
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  show(t: number, n: Numbers): void {
    this.pose(t, n);
    this.sim.forward();
    this.pose(t, n); // arrows and labels follow bodies that have only now moved
    this.viz.tick(Math.min(0.05, Math.max(0, t - this.last)));
    this.last = t;
    this.viz.sync();
  }
  /** Where a site or body is now. */
  spot(name: string): Vector3 {
    let spot = this.spots.get(name);
    if (!spot) {
      const { mj, rawModel } = this.sim, site = mj.mj_name2id(rawModel, mj.mjtObj.mjOBJ_SITE.value, name) >= 0;
      this.spots.set(name, (spot = site ? this.sim.site(name) : this.sim.body(name)));
    }
    return spot.pos;
  }
  dispose(): void {
    this.viz.dispose();
    this.sim.dispose();
  }
}

/** Where a point lands in a picture of this shape: -1 to 1 is inside. The same framing as Stage. */
export function framed({ from, look, fov = 40 }: { from: Point; look: Point; fov?: number }, aspect: number, point: Vector3): [number, number] {
  const back = new Vector3(...from).sub(new Vector3(...look)).normalize(), right = new Vector3(0, 0, 1).cross(back).normalize(), up = back.clone().cross(right);
  const at = point.clone().sub(new Vector3(...from)), depth = -at.dot(back), half = Math.tan((fov * Math.PI) / 360) * Math.max(1, 1.45 / aspect);
  return [at.dot(right) / depth / half / aspect, at.dot(up) / depth / half];
}
