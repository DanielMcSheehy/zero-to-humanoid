import type { ShaderMaterial } from 'three';
import {
  BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Material, Matrix4,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, RingGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import type { Contact } from '../core/contacts.ts';
import type { ControlSet, GrabState, HandleSpec } from '../core/controls.ts';
import type { BodyRef, Sim, Vec3 } from '../core/sim.ts';
import { QUANTITY } from './palette.ts';
import type { Quantity } from './palette.ts';
import { SceneSync, between } from './scene.ts';
import { capsule, coil, softBox, softCylinder } from './shapes.ts';

const Z = new Vector3(0, 0, 1);
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

const paint = (q: Quantity, opacity = 1) =>
  new MeshStandardMaterial({ color: QUANTITY[q], roughness: 0.4, emissive: QUANTITY[q], emissiveIntensity: 0.28, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });

/** Text that floats in the scene. The page draws it as crisp HTML. */
export class Label {
  readonly pos = new Vector3();
  text: string;
  color: Quantity;
  visible = true;
  /** Seconds left for a pop-up; Infinity for a normal label. */
  life = Infinity;
  private last = NaN;
  constructor(text: string, color: Quantity) {
    this.text = text;
    this.color = color;
  }
  at(p: Vec3, up = 0): this {
    this.pos.set(p.x, p.y, p.z + up);
    return this;
  }
  /** Shows a number, rebuilding the text only when the shown digits change. */
  number(value: number, unit = '', digits = 0): this {
    const scale = 10 ** digits, rounded = Math.round(value * scale) / scale;
    if (rounded !== this.last) {
      this.last = rounded;
      this.text = `${rounded.toFixed(digits)}${unit && ` ${unit}`}`;
    }
    return this;
  }
}

/** Anything with a three.js object that can be hidden. */
class Visual<T extends Object3D = Group> {
  readonly object: T;
  readonly label: Label | undefined;
  constructor(object: T, label?: Label) {
    this.object = object;
    this.label = label;
  }
  get visible(): boolean { return this.object.visible; }
  set visible(on: boolean) {
    this.object.visible = on;
    if (this.label) this.label.visible = on;
  }
  hide(): void { this.visible = false; }
}

/** A straight arrow for a vector quantity. */
export class Arrow extends Visual {
  private readonly labelAtTail: boolean;
  private readonly shaft: Mesh;
  private readonly head: Mesh;
  private readonly scale: number;
  private readonly unit: string;
  private readonly digits: number;
  private readonly dir = new Vector3();

  constructor(color: Quantity, options: ArrowOptions, label: Label | undefined) {
    super(new Group(), label);
    const { scale, width = 0.011, unit = '', digits = 0, labelAt = 'tip' } = options;
    this.scale = scale;
    this.labelAtTail = labelAt === 'tail';
    this.unit = unit;
    this.digits = digits;
    const material = paint(color);
    this.shaft = new Mesh(new CylinderGeometry(width, width, 1, 20).rotateX(Math.PI / 2).translate(0, 0, 0.5), material);
    this.head = new Mesh(new ConeGeometry(width * 2.4, width * 5, 24).rotateX(Math.PI / 2).translate(0, 0, width * 2.5), material);
    this.shaft.castShadow = this.head.castShadow = true;
    // A faint copy that shows through objects, so a force inside a body is never lost.
    const xray = new MeshBasicMaterial({ color: QUANTITY[color], transparent: true, opacity: 0.28, depthTest: false, depthWrite: false });
    this.shaft.add(new Mesh(this.shaft.geometry, xray));
    this.head.add(new Mesh(this.head.geometry, xray));
    this.object.add(this.shaft, this.head);
    this.visible = false;
  }

  /** Draws `vector` starting at `from`. Too short to see means hidden. */
  set(from: Vec3, vector: Vec3): void {
    const size = this.dir.set(vector.x, vector.y, vector.z).length();
    const length = size * this.scale;
    const head = (this.head.geometry as ConeGeometry).parameters.height;
    this.visible = length > 0.004;
    if (!this.visible) return;
    this.dir.divideScalar(size);
    this.object.position.set(from.x, from.y, from.z);
    this.object.quaternion.setFromUnitVectors(Z, this.dir);
    const k = Math.min(1, length / head); // tiny arrows shrink as a whole
    this.shaft.scale.set(k, k, Math.max(1e-4, length - head * k));
    this.head.scale.setScalar(k);
    this.head.position.z = Math.max(0, length - head * k);
    this.label?.number(size, this.unit, this.digits).at(this.dir.multiplyScalar(this.labelAtTail ? -0.05 : length + 0.05).add(this.object.position));
  }
}
export interface ArrowOptions {
  /** Metres drawn per unit: 0.004 draws 100 N as 40 cm. */
  scale: number;
  width?: number;
  /** Adds a live number, such as "N". */
  unit?: string;
  /** Where the number goes. 'tail' keeps it off the thing that the arrow points at. Default 'tip'. */
  labelAt?: 'tip' | 'tail';
  digits?: number;
}

/** A curved arrow around an axis, for torque and spin. Longer sweep means more. */
export class Twist extends Visual {
  private readonly arc: Mesh<TorusGeometry>;
  private readonly head: Mesh;
  private readonly full: number;
  private readonly radius: number;
  private readonly dir = new Vector3();
  private readonly turn = new Quaternion();
  private static readonly SEGMENTS = 60;
  private static readonly SWEEP = 1.7 * Math.PI;

  constructor(color: Quantity, { radius = 0.12, full }: TwistOptions) {
    super(new Group());
    this.radius = radius;
    this.full = full;
    const material = paint(color), wire = radius * 0.075;
    this.arc = new Mesh(new TorusGeometry(radius, wire, 10, Twist.SEGMENTS, Twist.SWEEP), material);
    // TorusGeometry orders its index ring by ring; reorder it along the arc so a draw range cuts it cleanly.
    const index: number[] = [], sides = 10, row = Twist.SEGMENTS + 1;
    for (let i = 1; i < row; i++) for (let j = 1; j <= sides; j++) {
      const a = row * j + i - 1, b = row * (j - 1) + i - 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
    this.arc.geometry.setIndex(index);
    this.head = new Mesh(new ConeGeometry(wire * 2.6, wire * 5.5, 20).translate(0, wire * 2, 0), material);
    this.object.add(this.arc, this.head);
    this.visible = false;
  }
  /** `axis` is the torque or spin vector: its direction is the axis, its length the amount. */
  set(center: Vec3, axis: Vec3): void {
    const size = this.dir.set(axis.x, axis.y, axis.z).length(), share = Math.min(1, size / this.full);
    this.visible = share > 0.02;
    if (!this.visible) return;
    this.object.position.set(center.x, center.y, center.z);
    this.object.quaternion.setFromUnitVectors(Z, this.dir.divideScalar(size));
    const rings = Math.max(1, Math.round(share * Twist.SEGMENTS)), angle = (rings / Twist.SEGMENTS) * Twist.SWEEP;
    // The middle of the arc is on top, or in front when the axis is upright, so floor and body do not hide it.
    const up = Math.abs(this.dir.z) < 0.9;
    this.dir.set(0, up ? 0 : -1, up ? 1 : 0).applyQuaternion(this.turn.copy(this.object.quaternion).invert());
    this.object.quaternion.multiply(this.turn.setFromAxisAngle(Z, Math.atan2(this.dir.y, this.dir.x) - angle / 2));
    this.arc.geometry.setDrawRange(0, rings * 10 * 6);
    this.head.position.set(Math.cos(angle) * this.radius, Math.sin(angle) * this.radius, 0);
    this.head.rotation.z = angle;
  }
}
export interface TwistOptions {
  /** The amount that draws a full sweep. */
  full: number;
  radius?: number;
}

/** Beads dropped at equal time steps: far apart means fast. */
export class Trail extends Visual<InstancedMesh> {
  private readonly points: Float32Array;
  private readonly n: number;
  private readonly every: number;
  private readonly m = new Matrix4();
  private head = 0;
  private count = 0;
  private wait = 0;
  constructor(color: Quantity, { beads = 48, every = 0.05, size = 0.009 }: TrailOptions) {
    super(new InstancedMesh(new SphereGeometry(size, 12, 8), paint(color), beads));
    this.n = beads;
    this.every = every;
    this.points = new Float32Array(3 * beads);
    this.object.instanceMatrix.setUsage(DynamicDrawUsage);
    this.object.frustumCulled = false;
    this.object.count = 0;
  }
  /** Call every physics step with the point to trace. */
  add(p: Vec3, dt: number): void {
    if ((this.wait -= dt) > 0) return;
    this.wait += this.every;
    this.points[3 * this.head] = p.x;
    this.points[3 * this.head + 1] = p.y;
    this.points[3 * this.head + 2] = p.z;
    this.head = (this.head + 1) % this.n;
    this.count = Math.min(this.n, this.count + 1);
    for (let i = 0; i < this.count; i++) {
      const k = (this.head - 1 - i + 2 * this.n) % this.n, s = 1 - i / this.n;
      this.m.makeScale(s, s, s).setPosition(this.points[3 * k], this.points[3 * k + 1], this.points[3 * k + 2]);
      this.object.setMatrixAt(i, this.m);
    }
    this.object.count = this.count;
    this.object.instanceMatrix.needsUpdate = true;
  }
  clear(): void {
    this.count = this.head = this.wait = 0;
    this.object.count = 0;
  }
}
export interface TrailOptions { beads?: number; every?: number; size?: number }

const ZONE_VERTEX = `varying vec3 p; varying vec3 n; varying vec3 v;
  void main() { p = position; n = normalize(normalMatrix * normal); vec4 e = modelViewMatrix * vec4(position, 1.); v = normalize(-e.xyz); gl_Position = projectionMatrix * e; }`;
/** Green alone is lost on a green mat, so white lines draw the edges, and a disc has a white floor with a green ring. */
const ZONE_FRAGMENT = `uniform vec3 color, size; uniform float time, fill, halfZ, shape; varying vec3 p; varying vec3 n; varying vec3 v;
void main() {
  float h = clamp(p.z / (2. * halfZ) + .5, 0., 1.);
  float facing = abs(dot(n, v)), rim = pow(1. - facing, 2.);
  float stripe = smoothstep(.42, .5, abs(fract((p.x + p.y + p.z) * 9. - time * .35) - .5));
  float level = (1. - smoothstep(fill - .02, fill + .02, h)) * step(.001, fill);
  vec3 d = size - abs(p);
  float r = length(p.xy), disc = step(1.5, shape), ground = disc * step(r, size.x * .985);
  float edge = shape < .5 ? max(min(d.x, d.y), min(max(d.x, d.y), d.z)) : shape < 1.5 ? facing : mix(d.z, size.x - r, ground);
  float across = length(fwidth(p)) * .7, turning = fwidth(facing), px = disc < .5 && shape > .5 ? turning : across;
  float line = (1. - smoothstep(1.5 * px, 3. * px, edge)) * (1. - ground);
  float inside = ground * (1. - smoothstep(.72, .75, r / size.x)) * (1. - step(.001, fill) * .7);
  float alpha = .2 + .4 * rim + .12 * stripe + .32 * level;
  alpha = mix(alpha, mix(.7, .5, inside), ground);
  gl_FragColor = vec4(mix(color, vec3(1.), max(line, inside)), max(alpha, .9 * line));
  #include <colorspace_fragment>
}`;

/** A see-through place to reach. */
export class Zone extends Visual<Mesh<BufferGeometry, MeshBasicMaterial>> {
  /** Engine: what this one zone tells the shader. */
  readonly uniforms: { color: { value: Color }; time: { value: number }; fill: { value: number }; halfZ: { value: number }; size: { value: Vector3 }; shape: { value: number } };
  private readonly half: Vector3;
  private readonly shape: ZoneShape;
  constructor(shape: ZoneShape, size: Vec3, pos: Vec3) {
    const { x, y, z } = size;
    const geometry = shape === 'box' ? softBox(x, y, z)
      : shape === 'ball' ? new SphereGeometry(x, 40, 28)
      : discGeometry(x, z);
    // three.js gives every new ShaderMaterial its own program once the last one is freed. A built-in material
    // with another shader inside finds the compiled program again after a restart.
    const material = new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
    const uniforms = { color: { value: new Color(QUANTITY.goal) }, time: { value: 0 }, fill: { value: 0 }, halfZ: { value: shape === 'ball' ? x : z }, size: { value: new Vector3(x, y, z) }, shape: { value: ['box', 'ball', 'disc'].indexOf(shape) } };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = ZONE_VERTEX;
      shader.fragmentShader = ZONE_FRAGMENT;
    };
    super(new Mesh(geometry, material));
    this.uniforms = uniforms;
    this.shape = shape;
    this.half = new Vector3(x, y, z);
    this.object.position.set(pos.x, pos.y, pos.z);
    this.object.renderOrder = 2;
  }
  get pos(): Vector3 { return this.object.position; }
  /** Fills up from the bottom, 0 to 1: use it for "stay here" progress. */
  set fill(share: number) { this.uniforms.fill.value = share; }
  contains(p: Vec3): boolean {
    const { half, pos } = this;
    const dx = p.x - pos.x, dy = p.y - pos.y, dz = p.z - pos.z;
    if (this.shape === 'ball') return dx * dx + dy * dy + dz * dz <= half.x * half.x;
    if (this.shape === 'disc') return dx * dx + dy * dy <= half.x * half.x && Math.abs(dz) <= half.z;
    return Math.abs(dx) <= half.x && Math.abs(dy) <= half.y && Math.abs(dz) <= half.z;
  }
}
/** A wall and a floor just above its lower edge, which often lies on the mat. */
function discGeometry(radius: number, half: number): BufferGeometry {
  const floor = Math.min(0.003, half) - half;
  return new LatheGeometry([[0, floor], [radius, floor], [radius, -half], [radius, half]].map(([x, y]) => new Vector2(x, y)), 48).rotateX(Math.PI / 2);
}

/** box: half sizes x, y, z. ball: radius x. disc: radius x, half height z. */
export type ZoneShape = 'box' | 'ball' | 'disc';

/** A straight bar between two points: a string, a beam of light, a measured distance. */
export class Line extends Visual<Mesh> {
  private readonly width: number;
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly dir = new Vector3();
  private readonly scale = new Vector3();
  constructor(geometry: BufferGeometry, material: Material, width: number, label?: Label) {
    super(new Mesh(geometry, material), label);
    this.width = width;
    this.object.matrixAutoUpdate = false;
    this.object.frustumCulled = false;
    this.object.castShadow = true;
    this.visible = false;
  }
  set(from: Vec3, to: Vec3): void {
    this.visible = true;
    this.a.set(from.x, from.y, from.z);
    this.b.set(to.x, to.y, to.z);
    between(this.a, this.b, this.width, this.object.matrix, this.dir, this.object.quaternion, this.scale);
    this.object.matrixWorldNeedsUpdate = true;
    this.label?.number(this.a.distanceTo(this.b), 'm', 2).at(this.a.lerp(this.b, 0.5));
  }
}

/** The crash-test ball that marks a centre of mass, with a plumb line to the floor. */
export class ComMarker extends Visual {
  private readonly ball = new Group();
  private readonly plumb: Mesh;
  private readonly foot: Mesh<RingGeometry, MeshBasicMaterial>;
  constructor(radius: number) {
    super(new Group());
    const look = { roughness: 0.35, depthTest: false, transparent: true };
    const dark = new MeshStandardMaterial({ color: QUANTITY.signal, ...look }), light = new MeshStandardMaterial({ color: 0xffffff, ...look });
    for (let i = 0; i < 8; i++) {
      const top = i < 4;
      const part = new Mesh(new SphereGeometry(radius, 12, 10, (i % 4) * (Math.PI / 2), Math.PI / 2, top ? 0 : Math.PI / 2, Math.PI / 2).rotateX(Math.PI / 2), (i + (top ? 0 : 1)) % 2 ? dark : light);
      part.renderOrder = 6;
      this.ball.add(part);
    }
    const flat = new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, depthTest: false });
    this.plumb = new Mesh(new CylinderGeometry(0.0025, 0.0025, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), flat);
    this.foot = new Mesh(new RingGeometry(radius * 0.45, radius * 0.75, 32), flat.clone());
    this.plumb.renderOrder = this.foot.renderOrder = 5;
    this.object.add(this.ball, this.plumb, this.foot);
  }
  /** `ok` paints the floor mark green (safe) or red (about to fall). */
  set(com: Vec3, floor = 0, ok?: boolean): void {
    this.ball.position.set(com.x, com.y, com.z);
    this.plumb.position.set(com.x, com.y, floor);
    this.plumb.scale.z = Math.max(1e-4, com.z - floor);
    this.foot.position.set(com.x, com.y, floor + 0.003);
    this.foot.material.color.setHex(ok === undefined ? QUANTITY.signal : ok ? QUANTITY.goal : QUANTITY.danger);
  }
}

/** 1 when the contact pushes one of the bodies from geom1, -1 from geom2, 0 when it is not theirs or inside one of them. */
function sideOf(bodies: readonly BodyRef[], c: Contact): number {
  for (let i = 0; i < bodies.length; i++) {
    const second = bodies[i].owns(c.geom2);
    if (second !== bodies[i].owns(c.geom1)) return second ? 1 : -1;
  }
  return 0;
}

const MICRON = 1e6;
/** The patch of floor a robot stands on. The centre of mass must stay above it. */
export class SupportPatch extends Visual<Mesh<BufferGeometry, MeshBasicMaterial>> {
  /** Metres from the last tested point to the nearest edge; negative when outside. */
  margin = 0;
  private readonly hull = new Float64Array(2 * 34); // one spare point: the walk ends where it began
  private n = 0;
  private readonly pts: { x: number; y: number }[] = Array.from({ length: 32 }, () => ({ x: 0, y: 0 }));
  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(3 * 34), 3).setUsage(DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 1; i < 33; i++) index.push(0, i, i + 1);
    g.setIndex(index);
    // Shows through the feet, or a robot standing still would hide its own patch.
    super(new Mesh(g, new MeshBasicMaterial({ color: QUANTITY.goal, transparent: true, opacity: 0.45, depthWrite: false, depthTest: false, side: DoubleSide, forceSinglePass: true })));
    this.object.frustumCulled = false;
    this.object.renderOrder = 1;
  }
  /** Takes the outline of all contacts that `feet` stand on and tests `com` against it. Returns true when it is above the patch. */
  update(sim: Sim, feet: readonly BodyRef[], com: Vec3): boolean {
    const { contacts } = sim;
    let k = 0, z = 0;
    for (let i = 0; i < contacts.length; i++) {
      const c = contacts[i];
      if (k === this.pts.length || sideOf(feet, c) * c.normal.z < 0.5) continue; // not theirs, a wall, or a load on top
      this.pts[k].x = Math.round(c.pos.x * MICRON);
      this.pts[k++].y = Math.round(c.pos.y * MICRON);
      z = Math.max(z, c.pos.z);
    }
    this.wrap(k);
    const { hull, n } = this;
    this.margin = n < 3 ? -Infinity : Infinity;
    for (let i = 0; i < n && n >= 3; i++) {
      const j = (i + 1) % n, ex = hull[2 * j] - hull[2 * i], ey = hull[2 * j + 1] - hull[2 * i + 1];
      this.margin = Math.min(this.margin, (ex * (com.y - hull[2 * i + 1]) - ey * (com.x - hull[2 * i])) / Math.sqrt(ex * ex + ey * ey));
    }
    const position = this.object.geometry.attributes.position;
    for (let i = 0; i < n; i++) position.setXYZ(i, hull[2 * i], hull[2 * i + 1], z + 0.002);
    position.needsUpdate = true;
    this.object.geometry.setDrawRange(0, Math.max(0, n - 2) * 3);
    this.object.material.color.setHex(this.margin >= 0 ? QUANTITY.goal : QUANTITY.danger);
    return this.margin >= 0;
  }
  /** Convex hull, counter-clockwise (monotone chain). Whole microns make the arithmetic exact, so flat feet cannot confuse it. */
  private wrap(k: number): void {
    const { pts } = this;
    this.n = 0;
    if (k < 3) return;
    for (let i = 1; i < k; i++) {
      const p = pts[i];
      let j = i - 1;
      for (; j >= 0 && (pts[j].x > p.x || (pts[j].x === p.x && pts[j].y > p.y)); j--) pts[j + 1] = pts[j];
      pts[j + 1] = p;
    }
    for (let i = 0; i < k; i++) this.addToHull(pts[i], 2);
    const lower = this.n + 1;
    for (let i = k - 2; i >= 0; i--) this.addToHull(pts[i], lower);
    this.n--; // the last point is the first one again
    for (let i = 0; i < 2 * this.n; i++) this.hull[i] /= MICRON;
  }
  private addToHull(p: { x: number; y: number }, keep: number): void {
    const { hull } = this;
    while (this.n >= keep) {
      const a = 2 * this.n - 4, b = 2 * this.n - 2;
      if ((hull[b] - hull[a]) * (p.y - hull[a + 1]) - (hull[b + 1] - hull[a + 1]) * (p.x - hull[a]) > 0) break;
      this.n--;
    }
    hull[2 * this.n] = p.x;
    hull[2 * this.n++ + 1] = p.y;
  }
}

export type Mood = 'happy' | 'calm' | 'worried' | 'dizzy';
const MOODS: Record<Mood, { wide: number; high: number; turn: number; up: number }> = {
  happy: { wide: 1.5, high: 0.45, turn: 0.35, up: 0.06 },
  calm: { wide: 1, high: 1, turn: 0, up: 0 },
  worried: { wide: 0.8, high: 0.75, turn: -0.5, up: 0 },
  dizzy: { wide: 0.6, high: 1.25, turn: 0, up: 0 },
};

/** A visor with two glowing eyes. Give one to every robot: it shows how things are going. */
export class Face extends Visual {
  mood: Mood = 'calm';
  private readonly eyes: Mesh[];
  private readonly body: number;
  private readonly offset: Vector3;
  private readonly size: number;
  private readonly tilt = new Quaternion();
  private t = 0;
  constructor(body: BodyRef, offset: Vec3, size: number) {
    super(new Group());
    this.body = body.id;
    this.offset = new Vector3(offset.x, offset.y, offset.z);
    this.size = size;
    const visor = new Mesh(softBox(size, size * 0.12, size * 0.62), new MeshStandardMaterial({ color: 0x1b2036, roughness: 0.15 }));
    const glow = new MeshBasicMaterial({ color: 0x8ff3ff });
    this.eyes = [-1, 1].map((side) => {
      const eye = new Mesh(capsule(size * 0.13, size * 0.12), glow);
      eye.position.set(side * size * 0.42, -size * 0.12, 0);
      return eye;
    });
    this.object.add(visor, ...this.eyes);
  }
  sync(sim: Sim, dt: number): void {
    this.t += dt;
    const { xpos, xquat } = sim.data, b = this.body;
    this.tilt.set(xquat[4 * b + 1], xquat[4 * b + 2], xquat[4 * b + 3], xquat[4 * b]);
    this.object.quaternion.copy(this.tilt);
    this.object.position.copy(this.offset).applyQuaternion(this.tilt);
    this.object.position.x += xpos[3 * b];
    this.object.position.y += xpos[3 * b + 1];
    this.object.position.z += xpos[3 * b + 2];
    const blink = this.t % 3.7 < 0.12 ? 0.1 : 1;
    const look = MOODS[this.mood];
    for (let i = 0; i < 2; i++) {
      const eye = this.eyes[i];
      eye.scale.set(look.wide, 1, look.high * blink);
      eye.rotation.y = this.mood === 'dizzy' ? this.t * 6 : (i ? 1 : -1) * look.turn;
      eye.position.z = look.up * this.size;
    }
  }
}

const PUFFS = 48, PUFF_LIFE = 0.8, PUFF_DRAG = 7; // clouds, seconds, 1/s
/** Small clouds for thrusters, dust and impacts: soft balls that rush out, stop in the air, swell and fade. */
class Puffs {
  readonly mesh: InstancedMesh<SphereGeometry, MeshStandardMaterial>;
  private readonly p = new Float32Array(PUFFS * 8).fill(9); // x y z, vx vy vz, age, size
  private readonly fade = new InstancedBufferAttribute(new Float32Array(PUFFS), 1).setUsage(DynamicDrawUsage);
  private next = 0;
  private readonly m = new Matrix4();
  constructor() {
    const material = new MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25, transparent: true, roughness: 1, depthWrite: false });
    // Each ball has its own fade and a soft rim, so that overlapping balls melt into one cloud.
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float fade; varying float vFade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;')
        .replace('#include <opaque_fragment>', 'diffuseColor.a *= vFade * smoothstep(0., .75, dot(normal, normalize(vViewPosition)));\n#include <opaque_fragment>');
    };
    this.mesh = new InstancedMesh(new SphereGeometry(1, 16, 12).setAttribute('fade', this.fade), material, PUFFS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    for (let i = 0; i < PUFFS; i++) this.mesh.setMatrixAt(i, HIDDEN);
  }
  emit(at: Vec3, vel: Vec3, size: number, spread: number): void {
    const { p, next: i } = this, o = 8 * i;
    this.next = (i + 1) % PUFFS;
    // Golden steps: directions, speeds and sizes are spread evenly and the same in every run.
    const turn = i * 2.399963, z = 1 - 2 * ((i * 0.618034) % 1), flat = Math.sqrt(1 - z * z) * spread, k = (i * 0.754878) % 1;
    const along = 0.5 + 0.7 * k;
    p[o] = at.x;
    p[o + 1] = at.y;
    p[o + 2] = at.z;
    p[o + 3] = vel.x * along + Math.cos(turn) * flat;
    p[o + 4] = vel.y * along + Math.sin(turn) * flat;
    p[o + 5] = vel.z * along + z * spread;
    p[o + 6] = 0;
    p[o + 7] = size * (1.1 + 0.9 * k);
  }
  sync(dt: number): void {
    const { p, fade, mesh } = this, slow = Math.exp(-PUFF_DRAG * dt), travel = (1 - slow) / PUFF_DRAG;
    let alive = false;
    for (let i = 0; i < PUFFS; i++) {
      const o = 8 * i;
      if (p[o + 6] >= 1) continue;
      alive = true;
      const age = p[o + 6] = Math.min(1, p[o + 6] + dt / PUFF_LIFE), left = 1 - age;
      for (let c = 0; c < 3; c++) {
        p[o + c] += p[o + 3 + c] * travel;
        p[o + 3 + c] *= slow;
      }
      const s = age === 1 ? 0 : p[o + 7] * (1 - 0.7 * left * left * left);
      fade.array[i] = Math.min(1, 1.7 * left);
      mesh.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(p[o], p[o + 1], p[o + 2]));
    }
    if (alive) mesh.instanceMatrix.needsUpdate = fade.needsUpdate = true;
    mesh.visible = alive;
  }
}

/** Yellow knob of a `handle` control, with small cones along the ways it can go. */
export interface Knob { name: string; object: Group; spec: HandleSpec }

/**
 * Everything drawn on top of the physics. Create visuals once in `start`; update them in `frame`.
 * All of it is freed when the challenge ends.
 */
export class Viz {
  readonly root = new Group();
  readonly scene: SceneSync;
  readonly labels: Label[] = [];
  readonly knobs: Knob[] = [];
  private readonly sim: Sim;
  private readonly controls: ControlSet;
  private readonly zones: Zone[] = [];
  private readonly faces: Face[] = [];
  private readonly contactArrows: { arrows: Arrow[]; bodies: readonly BodyRef[] | undefined }[] = [];
  private readonly springs: { grab: GrabState; line: Line; arrow: Arrow; ball: Mesh }[] = [];
  private readonly puffs = new Puffs();
  private readonly mats = new Map<number, MeshStandardMaterial>();
  private readonly tmp = new Vector3();
  private elapsed = 0;

  constructor(sim: Sim, controls: ControlSet) {
    this.sim = sim;
    this.controls = controls;
    this.scene = new SceneSync(sim);
    this.root.add(this.scene.root, this.puffs.mesh);
    for (const [name, { spec, value }] of Object.entries(controls.live)) {
      if (spec.type === 'handle') this.knobs.push(this.knob(name, spec));
      if (spec.type === 'grab') this.springs.push(this.grabSpring(value as GrabState, spec.arrowScale ?? 0.32 / spec.maxForce));
    }
  }

  arrow(color: Quantity, options: ArrowOptions): Arrow {
    return this.show(new Arrow(color, options, options.unit === undefined ? undefined : this.label('', color)));
  }
  twist(color: Quantity, options: TwistOptions): Twist { return this.show(new Twist(color, options)); }
  trail(color: Quantity, options: TrailOptions = {}): Trail { return this.show(new Trail(color, options)); }
  zone(shape: ZoneShape, size: Vec3, pos: Vec3): Zone {
    const zone = this.show(new Zone(shape, size, pos));
    this.zones.push(zone);
    return zone;
  }
  /** A bar of the given width in metres; `measure` adds its live length. Turn `shadow` off for a line that leaves the scene. */
  line(color: Quantity, { width = 0.004, measure = false, shadow = true }: { width?: number; measure?: boolean; shadow?: boolean } = {}): Line {
    const line = this.show(new Line(new CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5), paint(color), width, measure ? this.label('', color) : undefined));
    line.object.castShadow = shadow;
    return line;
  }
  /** A coil that stretches between two points. */
  spring(color: Quantity | 'steel' = 'steel', { radius = 0.02, turns = 9 } = {}): Line {
    const material = color === 'steel' ? new MeshStandardMaterial({ color: 0xb9c1cf, metalness: 0.8, roughness: 0.3 }) : paint(color);
    return this.show(new Line(coil(turns, radius, radius * 0.14), material, 1));
  }
  label(text: string, color: Quantity = 'signal'): Label {
    const label = new Label(text, color);
    this.labels.push(label);
    return label;
  }
  /** A short text that floats up and fades, such as "+0.4 J". */
  pop(text: string, at: Vec3, color: Quantity = 'signal'): void {
    this.label(text, color).at(at).life = 1.1;
  }
  /** Force arrows at every contact, or only at contacts of the given bodies. */
  contacts({ scale, bodies, max = 16 }: { scale: number; bodies?: readonly BodyRef[]; max?: number }): void {
    const arrows = Array.from({ length: max }, () => this.show(new Arrow('force', { scale, width: 0.006 }, undefined)));
    this.contactArrows.push({ arrows, bodies });
  }
  com(radius = 0.035): ComMarker { return this.show(new ComMarker(radius)); }
  support(): SupportPatch { return this.show(new SupportPatch()); }
  /** Eyes on a body, looking towards -y. `size` is half the visor's width. */
  face(body: BodyRef, offset: Vec3, size = 0.06): Face {
    const face = this.show(new Face(body, offset, size));
    this.faces.push(face);
    return face;
  }
  /** A see-through green copy of a body, to show a target pose. Move it with `position` and `quaternion`. */
  ghost(body: BodyRef): Object3D {
    const material = new MeshStandardMaterial({ color: QUANTITY.goal, transparent: true, opacity: 0.3, depthWrite: false });
    const ghost = new Group();
    this.scene.sync();
    const back = new Quaternion().copy(body.quat).invert();
    for (const id of this.scene.geomsOf(body.id)) {
      const mesh = this.scene.meshes[id]!, copy = new Mesh(mesh.geometry, material);
      copy.position.copy(mesh.position).sub(body.pos).applyQuaternion(back);
      copy.quaternion.copy(back).multiply(mesh.quaternion);
      ghost.add(copy);
    }
    ghost.position.copy(body.pos);
    ghost.quaternion.copy(body.quat);
    this.root.add(ghost);
    return ghost;
  }
  /** A burst of small clouds. `count` 1 per call suits a thruster called every few steps. */
  puff(at: Vec3, vel: Vec3 = { x: 0, y: 0, z: 0 }, { size = 0.03, spread = 0.15, count = 1 } = {}): void {
    for (let i = 0; i < count; i++) this.puffs.emit(at, vel, size, spread);
  }
  /** Recolours one geom, for heat, charge or a lamp. `glow` is 0 to 1. */
  tint(geom: string, color: number, glow = 0): void {
    const id = this.sim.geom(geom).id;
    const mesh = this.scene.meshes[id];
    if (!mesh) return;
    let own = this.mats.get(id);
    if (!own) {
      own = mesh.material.clone();
      this.mats.set(id, own);
      mesh.material = own;
    }
    own.color.setHex(color);
    own.emissive.setHex(color);
    own.emissiveIntensity = glow;
  }
  /** Any three.js object of your own. It is freed with the rest. */
  add<T extends Object3D>(object: T): T {
    this.root.add(object);
    return object;
  }

  /** Engine: once per physics step. */
  tick(dt: number): void {
    this.elapsed += dt;
  }

  /** Engine: once per drawn frame. Plain loops: until V8 has optimised this, `for of` leaves an object per item. */
  sync(): void {
    const { zones, faces, contactArrows, knobs, springs, elapsed: dt } = this;
    this.elapsed = 0;
    this.scene.sync();
    this.puffs.sync(dt);
    for (let i = 0; i < zones.length; i++) zones[i].uniforms.time.value += dt;
    for (let i = 0; i < faces.length; i++) faces[i].sync(this.sim, dt);
    for (let i = 0; i < contactArrows.length; i++) this.syncContacts(contactArrows[i].arrows, contactArrows[i].bodies);
    for (let i = 0; i < knobs.length; i++) knobs[i].object.position.copy(this.controls.live[knobs[i].name].value as Vector3);
    for (let i = 0; i < springs.length; i++) {
      const { grab, line, arrow, ball } = springs[i];
      ball.visible = grab.body !== null;
      if (!grab.body) {
        line.hide();
        arrow.hide();
        continue;
      }
      ball.position.copy(grab.target);
      line.set(grab.point, grab.target);
      arrow.set(grab.point, grab.force);
    }
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const label = this.labels[i];
      if (label.life === Infinity) continue;
      label.life -= dt;
      label.pos.z += 0.12 * dt;
      if (label.life <= 0) this.labels.splice(i, 1);
    }
  }

  dispose(): void {
    const seen = new Set<{ dispose(): void }>(this.scene.materials.values());
    this.root.traverse((o) => {
      const { geometry, material } = o as Partial<Mesh>;
      if (o instanceof InstancedMesh) seen.add(o);
      if (geometry) seen.add(geometry);
      for (const m of Array.isArray(material) ? material : [material]) {
        if (!m) continue;
        seen.add(m);
        const { uniforms = {} } = m as Partial<ShaderMaterial>;
        for (const v of [...Object.values(m), ...Object.values(uniforms).map((u) => u.value)]) if (v?.isTexture) seen.add(v);
      }
    });
    for (const thing of seen) thing.dispose();
    this.root.removeFromParent();
    this.root.clear();
    this.labels.length = 0;
  }

  private show<T extends Visual<any>>(visual: T): T {
    this.root.add(visual.object as Object3D);
    return visual;
  }

  private syncContacts(arrows: Arrow[], bodies: readonly BodyRef[] | undefined): void {
    const { contacts } = this.sim;
    let n = 0;
    for (let i = 0; i < contacts.length && n < arrows.length; i++) {
      const c = contacts[i];
      const side = bodies ? sideOf(bodies, c) : 1;
      if (side !== 0) arrows[n++].set(c.pos, this.tmp.copy(c.force).multiplyScalar(side));
    }
    for (; n < arrows.length; n++) arrows[n].hide();
  }

  private knob(name: string, spec: HandleSpec): Knob {
    const object = new Group();
    const material = paint('player');
    if (spec.knob !== false) {
      const ball = new Mesh(new SphereGeometry(0.028, 28, 20), material);
      ball.castShadow = true;
      object.add(ball);
    }
    for (const [axis, dir] of [['x', new Vector3(1, 0, 0)], ['y', new Vector3(0, 1, 0)], ['z', Z]] as const) {
      if (!spec[axis]) continue;
      for (const side of [-1, 1]) {
        const cone = new Mesh(new ConeGeometry(0.014, 0.026, 20).translate(0, 0.05, 0), material);
        cone.quaternion.setFromUnitVectors(new Vector3(0, side, 0), dir);
        object.add(cone);
      }
    }
    this.root.add(object);
    return { name, object, spec };
  }

  private grabSpring(grab: GrabState, scale: number): { grab: GrabState; line: Line; arrow: Arrow; ball: Mesh } {
    const line = this.show(new Line(coil(8, 0.012, 0.0022), paint('player'), 1));
    const arrow = this.arrow('force', { scale, unit: 'N' });
    const ball = new Mesh(softCylinder(0.022, 0.008), paint('player'));
    this.root.add(ball);
    return { grab, line, arrow, ball };
  }
}
