import { BoxGeometry, DataTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import type { Quaternion } from 'three';
import type { Context, Sim, Vec3 } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';

type Mujoco = Sim['mj'];
interface Buffers {
  geom: InstanceType<Mujoco['IntBuffer']>;
  dist: InstanceType<Mujoco['DoubleBuffer']>;
  normal: InstanceType<Mujoco['DoubleBuffer']>;
}

/** MuJoCo writes here, and each eye copies its answer before the next one looks. One set per picture size, for the whole app. */
const buffers = new WeakMap<Mujoco, Map<number, Buffers>>();
function buffersFor(mj: Mujoco, rays: number): Buffers {
  let sizes = buffers.get(mj);
  if (!sizes) buffers.set(mj, sizes = new Map());
  let found = sizes.get(rays);
  if (!found) sizes.set(rays, found = { geom: new mj.IntBuffer(rays), dist: new mj.DoubleBuffer(rays), normal: new mj.DoubleBuffer(3 * rays) });
  return found;
}

export interface EyeOptions {
  width: number;
  height: number;
  /** Vertical opening angle in degrees. */
  fovy: number;
  /** Shifts every ray inside its pixel by up to half a pixel, so that an edge crosses the pixels one by one. */
  jitter?: () => number;
}

/**
 * A camera made of MuJoCo rays, one per pixel, so that the picture is the same in the page and in the tests.
 * It looks along its own -z with +y up, like every MuJoCo camera. Pixel 0 is the top left one.
 */
export class Eye {
  readonly width: number;
  readonly height: number;
  readonly count: number;
  /** Pixels per metre at one metre. */
  readonly focal: number;
  /** Metres along each ray, -1 where it hit nothing. */
  readonly dist: Float32Array;
  /** Geom id behind each pixel, -1 for none. */
  readonly geom: Int32Array;
  readonly normal: Float32Array;
  /** Depth divided by ray length, for depth pictures. */
  readonly cosine: Float32Array;
  /** Unit ray directions in the world, three per pixel. */
  readonly rays: Float64Array;
  readonly from = new Vector3();
  private readonly local: Float64Array;
  private readonly sim: Sim;
  private readonly start = [0, 0, 0];
  private readonly ray = new Vector3();

  constructor(sim: Sim, { width, height, fovy, jitter }: EyeOptions) {
    const n = width * height;
    this.sim = sim;
    this.width = width;
    this.height = height;
    this.count = n;
    this.focal = height / 2 / Math.tan((fovy * Math.PI) / 360);
    this.dist = new Float32Array(n);
    this.geom = new Int32Array(n);
    this.normal = new Float32Array(3 * n);
    this.cosine = new Float32Array(n);
    this.rays = new Float64Array(3 * n);
    this.local = new Float64Array(3 * n);
    for (let i = 0; i < n; i++) {
      const col = (i % width) + 0.5 + (jitter ? jitter() - 0.5 : 0), row = Math.floor(i / width) + 0.5 + (jitter ? jitter() - 0.5 : 0);
      this.ray.set(col - width / 2, height / 2 - row, -this.focal).normalize().toArray(this.local, 3 * i);
      this.cosine[i] = -this.ray.z;
    }
  }

  /**
   * Takes a picture from a point. `groups` has a 1 for each of the six geom groups to look at; leaving out
   * what is out of sight saves most of the time. Without it, all groups count.
   */
  look(pos: Vec3, quat: Quaternion, groups: number[] | null = null): void {
    const { sim, ray, local, rays, start, count } = this, out = buffersFor(sim.mj, count);
    for (let i = 0; i < 3 * count; i += 3) {
      ray.set(local[i], local[i + 1], local[i + 2]).applyQuaternion(quat);
      rays[i] = ray.x;
      rays[i + 1] = ray.y;
      rays[i + 2] = ray.z;
    }
    this.from.set(pos.x, pos.y, pos.z).toArray(start);
    sim.mj.mj_multiRay(sim.rawModel, sim.rawData, start, rays as unknown as number[], groups as number[], true, -1, out.geom, out.dist, out.normal, count, 50);
    const dist = out.dist.GetView() as Float64Array, geom = out.geom.GetView() as Int32Array, normal = out.normal.GetView() as Float64Array;
    for (let i = 0; i < count; i++) {
      this.dist[i] = dist[i];
      this.geom[i] = geom[i];
    }
    for (let i = 0; i < 3 * count; i++) this.normal[i] = normal[i];
  }

  /** Where a pixel's ray ended. */
  point(i: number, out: Vector3): Vector3 {
    return out.fromArray(this.rays, 3 * i).multiplyScalar(this.dist[i]).add(this.from);
  }

  /** How brightly the surface behind a pixel is lit, 0.35 to 1, by a lamp above the viewer's left shoulder. */
  light(i: number): number {
    const n = this.normal, k = 3 * i;
    return 0.35 + 0.65 * Math.max(0, -0.4 * n[k] - 0.55 * n[k + 1] + 0.73 * n[k + 2]);
  }
}

/** The colour of every geom as red, green, blue from 0 to 255, three per geom. */
export function geomColors(sim: Sim, floor: number): Uint8Array {
  const { model } = sim, n = sim.count('GEOM'), out = new Uint8Array(3 * n);
  for (let g = 0; g < n; g++) {
    const mat = model.geom_matid[g];
    for (let c = 0; c < 3; c++) {
      out[3 * g + c] = mat >= 0 ? model.mat_rgba[4 * mat + c] * 255 : ((sim.nameOf('GEOM', g) === 'floor' ? floor : MATERIALS.shell.color) >> (16 - 8 * c)) & 255;
    }
  }
  return out;
}

/** A monitor in the scene that shows a picture of `cols` x `rows` pixels. It faces -y, leaning back by `tilt` radians. */
export class Monitor {
  readonly pixels: Uint8Array;
  readonly object = new Group();
  private readonly texture: DataTexture;

  constructor(viz: Context<never>['viz'], cols: number, rows: number, { at, width, tilt = 0.15 }: { at: Vec3; width: number; tilt?: number }) {
    this.pixels = new Uint8Array(4 * cols * rows).fill(255);
    this.texture = new DataTexture(this.pixels, cols, rows);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.magFilter = NearestFilter;
    const height = (width * rows) / cols, rim = width * 0.03;
    const glass = new MeshBasicMaterial({ map: this.texture, toneMapped: false });
    const face = new PlaneGeometry(width, height), { uv } = face.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); // row 0 is on top
    const screen = new Mesh(face, glass).rotateX(Math.PI / 2);
    screen.position.y = -0.0115;
    const box = new Mesh(new BoxGeometry(width + 2 * rim, 0.022, height + 2 * rim), new MeshStandardMaterial({ color: MATERIALS.graphite.color, roughness: 0.5 }));
    box.castShadow = true;
    this.object.add(box, screen);
    this.object.position.set(at.x, at.y, at.z);
    this.object.rotation.x = -tilt;
    viz.add(this.object);
  }

  set(i: number, r: number, g: number, b: number): void {
    const { pixels } = this, k = 4 * i;
    pixels[k] = r;
    pixels[k + 1] = g;
    pixels[k + 2] = b;
  }
  setHex(i: number, color: number, light = 1): void {
    this.set(i, (color >> 16) * light, ((color >> 8) & 255) * light, (color & 255) * light);
  }
  /** Shows what was set. */
  show(): void {
    this.texture.needsUpdate = true;
  }
}

/** Moves a number towards a goal by at most `most`. */
export const toward = (now: number, goal: number, most: number): number => now + Math.max(-most, Math.min(most, goal - now));
