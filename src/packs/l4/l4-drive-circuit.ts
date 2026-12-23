import { InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { bench, QUANTITY } from '@kit';
import type { Context, Quantity } from '@kit';

/** Circuits drawn upright, facing the player: every point is [x, z] in metres. */
export type Wire = readonly (readonly [x: number, z: number])[];

/**
 * `bench` for scenes that are mostly scenery: a geom touches nothing unless it has `class="solid"`, whose
 * attributes are `solid`. A plain `<default><geom contype="0"/></default>` would let things fall through the floor.
 */
export const scenery = (solid: string, sections: string): string => bench(`
  <default><default class="ghost"><geom contype="0" conaffinity="0"/></default><default class="solid"><geom ${solid}/></default></default>
  ${sections.replaceAll(/<geom (?![^>]*class=)/g, '<geom class="ghost" ')}`);

/** Wires that touch nothing, as MJCF. */
export function wire(path: Wire, y: number, material = 'iron', r = 0.006): string {
  let xml = '';
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i];
    xml += `<geom type="capsule" size="${r}" fromto="${ax} ${y} ${az} ${bx} ${y} ${bz}" contype="0" conaffinity="0" material="${material}"/>`;
  }
  return xml;
}

/** A battery that stands upright. The brass end is plus: on top, or below with `up` = -1. */
export const battery = (x: number, y: number, z: number, up: 1 | -1 = 1): string => `
  <geom type="cylinder" size=".045 .07" pos="${x} ${y} ${z}" contype="0" conaffinity="0" material="graphite"/>
  <geom type="cylinder" size=".046 .02" pos="${x} ${y} ${z + 0.045 * up}" contype="0" conaffinity="0" material="brass"/>
  <geom type="cylinder" size=".016 .008" pos="${x} ${y} ${z + 0.077 * up}" contype="0" conaffinity="0" material="steel"/>`;

/** Beads that run along a wire: more current, faster beads. Call `run` in `frame`. */
export class Flow {
  private readonly mesh: InstancedMesh;
  private readonly at: Vector3[];
  private readonly ends: number[] = [0];
  private readonly m = new Matrix4();
  private readonly p = new Vector3();
  private shift = 0;
  private time = 0;

  constructor(viz: Context<{}>['viz'], path: Wire, y: number, color: Quantity = 'electric', size = 0.013) {
    this.at = path.map(([x, z]) => new Vector3(x, y, z));
    for (let i = 1; i < this.at.length; i++) this.ends.push(this.ends[i - 1] + this.at[i].distanceTo(this.at[i - 1]));
    const material = new MeshStandardMaterial({ color: QUANTITY[color], emissive: QUANTITY[color], emissiveIntensity: 0.4, roughness: 0.4 });
    this.mesh = viz.add(new InstancedMesh(new SphereGeometry(size, 12, 8), material, Math.max(1, Math.round(this.ends.at(-1)! / 0.06))));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** `speed` in metres per second, negative runs backwards; almost 0 hides the beads. */
  run(speed: number, time: number): void {
    const { at, ends, mesh, m, p } = this, dt = Math.min(0.05, Math.max(0, time - this.time)), long = ends.at(-1)!;
    this.time = time;
    mesh.visible = Math.abs(speed) > 0.004;
    if (!mesh.visible) return;
    const gap = long / mesh.count;
    this.shift = (((this.shift + speed * dt) % gap) + gap) % gap;
    for (let i = 0, k = 1; i < mesh.count; i++) {
      const s = this.shift + i * gap;
      while (k < ends.length - 1 && ends[k] < s) k++;
      p.lerpVectors(at[k - 1], at[k], (s - ends[k - 1]) / (ends[k] - ends[k - 1]));
      mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}
