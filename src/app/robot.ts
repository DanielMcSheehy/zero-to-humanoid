import { CatmullRomCurve3, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LEVEL_COLOR, MATERIALS } from '../viz/palette.ts';
import type { MaterialName } from '../viz/palette.ts';
import { softCylinder } from '../viz/shapes.ts';
import { h, reducedMotion } from './dom.ts';
import type { Mounted } from './dom.ts';
import type { Stage } from './stage.ts';

type P = readonly [x: number, y: number, z: number];
/** A palette material, a number for that level's colour, or 'glow' for what lights up on power-on. */
type Paint = MaterialName | number | 'glow';
interface Part { solid: Mesh; ghosts: Mesh[]; rest: Vector3; away: Vector3; level: number; order: number }

const SIDES = [-1, 1] as const;
const Z = new Vector3(0, 0, 1);
const LEVELS = 9;
const FLIGHT = 0.6;
const SNAP_SECONDS = 1.5;
const AWAKE = new Color(0x8ff3ff);
const ASLEEP = new Color(0x35506b);

const box = (x: number, y: number, z: number, r = 0.02) => new RoundedBoxGeometry(2 * x, 2 * y, 2 * z, 4, Math.min(r, 0.95 * Math.min(x, y, z)));
const ball = (r: number) => new SphereGeometry(r, 28, 20);

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
/** Runs past 1 and comes back, like a part that clicks into place. */
const click = (x: number) => { const t = clamp01(x) - 1; return 1 + 2.6 * t * t * t + 1.6 * t * t; };

/** The toy robot: one layer of parts per level, on a stand, looking towards -y. */
export class Robot {
  readonly root = new Group();
  private readonly turntable = new Group();
  private readonly head = new Group();
  private readonly shoulders = SIDES.map(() => new Group());
  private readonly elbows = SIDES.map(() => new Group());
  private readonly parts: Part[] = [];
  private readonly eyes: Mesh[] = [];
  private readonly materials = new Map<Paint, MeshStandardMaterial | MeshBasicMaterial>();
  private readonly glow = new MeshBasicMaterial({ color: ASLEEP });
  private readonly ghostDepth = ghostMaterial(false);
  private readonly ghostColor = ghostMaterial(true);
  private done: ReadonlySet<number> = new Set();
  /** The level whose parts are flying in, or 0. */
  snapping = 0;
  private snapTime = 0;
  /** 0 asleep to 1 awake. */
  private awake = 0;
  private time = 0;
  private wakeTime = 0;

  constructor() {
    this.root.add(this.turntable);
    this.turntable.add(this.head, ...this.shoulders);
    this.head.position.set(0, 0, 0.715);
    SIDES.forEach((side, i) => {
      this.shoulders[i].position.set(side * 0.172, 0, 0.635);
      this.shoulders[i].add(this.elbows[i]);
      this.elbows[i].position.set(0, 0, -0.13);
    });
    this.frame();
    this.skeleton();
    this.motors();
    this.wiring();
    this.headAndSensors();
    this.core();
    this.legs();
    this.armsAndHands();
    this.shell();
    this.show(this.done);
  }

  get angle(): number { return this.turntable.rotation.z; }
  set angle(a: number) { this.turntable.rotation.z = a; }
  /** Something still moves by itself. */
  get busy(): boolean { return this.snapping > 0 || this.done.has(LEVELS); }

  /** Shows the layers of these levels at once, the others as ghosts. */
  show(done: ReadonlySet<number>): void {
    this.done = new Set(done);
    this.snapping = 0;
    this.awake = this.done.has(LEVELS) ? 1 : 0;
    this.wakeTime = 0;
    for (const p of this.parts) {
      const on = this.done.has(p.level);
      p.solid.visible = on;
      p.solid.position.copy(p.rest);
      p.solid.scale.setScalar(1);
      for (const g of p.ghosts) g.visible = !on;
    }
    this.pose();
  }

  /** Flies the parts of one layer in and clicks them into place. */
  snap(level: number): void {
    this.show(new Set([...this.done].filter((n) => n !== level)));
    this.done = new Set([...this.done, level]);
    this.snapping = level;
    this.snapTime = 0;
    if (level === LEVELS) this.awake = 0;
    this.pose();
  }

  /** For a still picture: a robot that is awake holds up its hand. */
  hold(): void {
    this.time = 1; // not in the middle of a blink
    this.wakeTime = 1.5;
    this.pose();
  }

  update(dt: number): void {
    this.time += dt;
    if (this.snapping) this.fly(dt);
    else if (this.done.has(LEVELS)) {
      this.awake = Math.min(1, this.awake + dt / 0.7);
      if (this.awake === 1) this.wakeTime += dt;
    }
    this.pose();
  }

  dispose(): void {
    for (const p of this.parts) p.solid.geometry.dispose();
    for (const m of [...this.materials.values(), this.glow, this.ghostDepth, this.ghostColor]) m.dispose();
    this.root.removeFromParent();
  }

  private fly(dt: number): void {
    this.snapTime += dt;
    let count = 0;
    for (const p of this.parts) if (p.level === this.snapping) count = Math.max(count, p.order + 1);
    const gap = (SNAP_SECONDS - FLIGHT) / count;
    for (const p of this.parts) {
      if (p.level !== this.snapping) continue;
      const t = (this.snapTime - 0.35 - p.order * gap) / FLIGHT;
      p.solid.visible = t > 0;
      p.solid.position.copy(p.rest).addScaledVector(p.away, 1 - click(t));
      p.solid.scale.setScalar(0.4 + 0.6 * smooth(2.5 * t));
      for (const g of p.ghosts) g.visible = t < 0.8;
    }
    if (this.snapTime > 0.35 + SNAP_SECONDS + 0.45) this.snapping = 0;
  }

  private pose(): void {
    const up = smooth(this.awake), t = this.time;
    const landed = this.snapTime - 0.35 - SNAP_SECONDS;
    // One small squash when the last part lands.
    const hop = this.snapping && landed > -0.1 ? 0.035 * Math.sin((landed + 0.1) * 22) * Math.exp(-7 * (landed + 0.1)) : 0;
    this.turntable.scale.set(1 - hop * 0.6, 1 - hop * 0.6, 1 + hop);

    const cycle = this.wakeTime % 11;
    const wave = up === 1 ? smooth(cycle / 0.55 - 0.3) * smooth((3.4 - cycle) / 0.55) : 0;
    this.shoulders[1].rotation.set(0, -0.1 - 2.25 * wave, 0);
    this.elbows[1].rotation.set(-0.12 * (1 - wave), wave * (-0.45 - 0.35 * Math.sin(8.5 * cycle)), 0);
    this.shoulders[0].rotation.set(0, 0.1 + 0.02 * up * Math.sin(1.6 * t), 0);
    this.elbows[0].rotation.set(-0.12, 0, 0);
    this.head.rotation.set(0.2 * (1 - up) + 0.02 * up * Math.sin(1.6 * t), 0.14 * wave, up * 0.16 * Math.sin(0.5 * t) * (1 - wave));

    this.glow.color.lerpColors(ASLEEP, AWAKE, up);
    const blink = up === 1 && t % 3.7 < 0.12 ? 0.12 : 1;
    for (const eye of this.eyes) eye.scale.z = (0.14 + 0.86 * up) * blink * eye.scale.x;
  }

  private paint(paint: Paint): Material {
    if (paint === 'glow') return this.glow;
    let material = this.materials.get(paint);
    if (!material) {
      const look = typeof paint === 'number' ? { color: LEVEL_COLOR[paint - 1], roughness: 0.42, metalness: 0 } : MATERIALS[paint];
      material = new MeshStandardMaterial(look);
      this.materials.set(paint, material);
    }
    return material;
  }

  private add(level: number, geometry: BufferGeometry, paint: Paint, at: P, { on = this.turntable, turn }: { on?: Object3D; turn?: P } = {}): Mesh {
    const solid = new Mesh(geometry, this.paint(paint));
    solid.position.set(...at);
    if (turn) solid.rotation.set(...turn);
    solid.castShadow = solid.receiveShadow = paint !== 'glow';
    const ghosts = [this.ghostDepth, this.ghostColor].map((material, i) => {
      const ghost = new Mesh(geometry, material);
      ghost.position.copy(solid.position);
      ghost.quaternion.copy(solid.quaternion);
      ghost.renderOrder = 1 + i;
      return ghost;
    });
    on.add(solid, ...ghosts);
    // Parts come from outside: away from the middle of whatever they belong to, and a little from above.
    const away = on === this.turntable ? new Vector3(at[0], at[1] - 0.05, 0) : new Vector3(on.position.x, at[1] - 0.05, on === this.head ? 0.15 : 0);
    away.normalize().multiplyScalar(0.34).setZ(away.z + 0.12);
    const order = this.parts.reduce((n, p) => n + (p.level === level ? 1 : 0), 0);
    this.parts.push({ solid, ghosts, rest: solid.position.clone(), away, level, order });
    return solid;
  }

  private rod(level: number, a: P, b: P, r: number, paint: Paint, on?: Object3D): void {
    const from = new Vector3(...a), dir = new Vector3(...b).sub(from), length = dir.length();
    const mesh = this.add(level, softCylinder(r, length / 2, 24), paint, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], { on });
    mesh.quaternion.copy(new Quaternion().setFromUnitVectors(Z, dir.divideScalar(length)));
    for (const g of this.parts[this.parts.length - 1].ghosts) g.quaternion.copy(mesh.quaternion);
  }

  private frame(): void {
    this.add(1, softCylinder(0.25, 0.017, 72), 'graphite', [0, 0, 0.017]);
    this.add(1, softCylinder(0.215, 0.008, 72), 1, [0, 0, 0.036]);
    this.add(1, softCylinder(0.035, 0.018), 'graphite', [0, 0.15, 0.05]);
    this.rod(1, [0, 0.15, 0.05], [0, 0.15, 0.5], 0.013, 'steel');
    this.rod(1, [0, 0.15, 0.485], [0, 0.04, 0.485], 0.011, 'steel');
    this.add(1, ball(0.021), 1, [0, 0.15, 0.5]);
    for (const side of SIDES) this.rod(1, [side * 0.088, 0.02, 0.44], [side * 0.088, 0.02, 0.675], 0.0115, 1);
    for (const z of [0.455, 0.565, 0.665]) this.rod(1, [-0.098, 0.02, z], [0.098, 0.02, z], 0.0095, 'steel');
    this.add(1, box(0.075, 0.034, 0.02), 'graphite', [0, 0.01, 0.425]);
  }

  private skeleton(): void {
    const bone = (a: P, b: P, r: number, on?: Object3D) => {
      this.rod(2, a, b, r, 'shell', on);
      for (const end of [a, b]) this.add(2, ball(r * 1.7), 2, end, { on });
    };
    for (let i = 0; i < 6; i++) this.add(2, softCylinder(0.022, 0.0125), i % 2 ? 2 : 'shell', [0, 0.045, 0.47 + i * 0.036]);
    bone([-0.15, 0.01, 0.635], [0.15, 0.01, 0.635], 0.0105);
    this.rod(2, [0, 0, -0.045], [0, 0, 0.05], 0.014, 'shell', this.head);
    SIDES.forEach((side, i) => {
      bone([side * 0.082, 0, 0.385], [side * 0.086, 0, 0.255], 0.0115);
      bone([side * 0.086, 0, 0.235], [side * 0.088, 0.005, 0.115], 0.0105);
      bone([0, 0, -0.02], [0, 0, -0.112], 0.0095, this.shoulders[i]);
      bone([0, 0, -0.018], [0, 0, -0.112], 0.0085, this.elbows[i]);
    });
  }

  private motors(): void {
    const motor = (at: P, r: number, half: number, on?: Object3D, axis: 'x' | 'z' = 'x') => {
      const turn: P = axis === 'x' ? [0, Math.PI / 2, 0] : [0, 0, 0];
      this.add(3, softCylinder(r, half), 'graphite', at, { on, turn });
      this.add(3, softCylinder(r * 0.72, half + 0.006), 'brass', at, { on, turn });
      this.add(3, softCylinder(r * 0.42, half + 0.01), 3, at, { on, turn });
    };
    motor([0, 0.01, 0.4], 0.036, 0.014, undefined, 'z');
    motor([0, 0, -0.022], 0.03, 0.011, this.head, 'z');
    SIDES.forEach((side, i) => {
      motor([side * 0.084, 0, 0.385], 0.032, 0.021);
      motor([side * 0.087, 0, 0.245], 0.027, 0.023);
      motor([side * 0.088, 0.005, 0.112], 0.02, 0.021);
      motor([0, 0, 0], 0.031, 0.02, this.shoulders[i]);
      motor([0, 0, 0], 0.024, 0.02, this.elbows[i]);
    });
  }

  private wiring(): void {
    this.add(4, box(0.062, 0.03, 0.036, 0.012), 4, [0, -0.012, 0.49]);
    for (const x of [-0.035, 0, 0.035]) this.add(4, box(0.006, 0.0315, 0.0375, 0.004), 'shell', [x, -0.012, 0.49]);
    for (const x of SIDES) this.add(4, softCylinder(0.009, 0.008), 'brass', [x * 0.03, -0.012, 0.532]);
    const wire = (points: P[], paint: Paint, on?: Object3D) => {
      this.add(4, new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 40, 0.0052, 10), paint, [0, 0, 0], { on });
    };
    for (const s of SIDES) {
      wire([[s * 0.03, -0.012, 0.535], [s * 0.045, -0.03, 0.575], [s * 0.1, -0.025, 0.6], [s * 0.125, 0.005, 0.655], [s * 0.155, 0.01, 0.65]], s < 0 ? 'rose' : 'sky');
      wire([[s * 0.055, -0.01, 0.47], [s * 0.11, -0.02, 0.455], [s * 0.122, -0.025, 0.41], [s * 0.112, -0.02, 0.38]], s < 0 ? 'sky' : 'mint');
      wire([[s * 0.112, 0.02, 0.38], [s * 0.128, 0.035, 0.32], [s * 0.122, 0.025, 0.26]], s < 0 ? 'rose' : 'mint');
    }
    wire([[0.012, 0.02, 0.53], [0.035, 0.04, 0.6], [0.02, 0.035, 0.68], [0.024, 0.02, 0.73]], 'mint');
    wire([[-0.012, 0.02, 0.53], [-0.035, 0.04, 0.6], [-0.02, 0.035, 0.68], [-0.024, 0.02, 0.73]], 'rose');
  }

  private headAndSensors(): void {
    const on = this.head;
    this.add(5, box(0.112, 0.085, 0.078, 0.045), 'shell', [0, 0.005, 0.125], { on });
    this.add(5, box(0.092, 0.02, 0.054, 0.019), 'rubber', [0, -0.079, 0.122], { on });
    for (const side of SIDES) {
      this.add(5, softCylinder(0.034, 0.014), 5, [side * 0.12, 0.005, 0.12], { on, turn: [0, Math.PI / 2, 0] });
      this.add(5, softCylinder(0.018, 0.019), 'steel', [side * 0.12, 0.005, 0.12], { on, turn: [0, Math.PI / 2, 0] });
      this.eyes.push(this.add(5, new SphereGeometry(1, 24, 16).scale(0.0145, 0.005, 0.024), 'glow', [side * 0.036, -0.098, 0.124], { on }));
    }
    this.add(5, softCylinder(0.0045, 0.028, 16), 'steel', [0.06, 0.02, 0.222], { on });
    this.add(5, ball(0.0135), 5, [0.06, 0.02, 0.256], { on });
    this.add(5, softCylinder(0.013, 0.008), 'steel', [0, -0.077, 0.187], { on, turn: [Math.PI / 2, 0, 0] });
  }

  private core(): void {
    this.add(6, box(0.06, 0.007, 0.05, 0.006), 'mint', [0, -0.05, 0.6]);
    for (const [x, z] of [[-0.044, 0.635], [0.044, 0.635], [-0.044, 0.565], [0.044, 0.565]]) this.add(6, box(0.01, 0.008, 0.008, 0.003), 'graphite', [x, -0.057, z]);
    const turn: P = [Math.PI / 2, 0, 0];
    this.add(6, softCylinder(0.041, 0.021), 6, [0, -0.076, 0.6], { turn });
    this.add(6, new TorusGeometry(0.034, 0.0055, 14, 44), 'steel', [0, -0.098, 0.6], { turn });
    this.add(6, softCylinder(0.027, 0.004), 'glow', [0, -0.096, 0.6], { turn });
  }

  private legs(): void {
    for (const side of SIDES) {
      const x = side * 0.088;
      this.add(7, box(0.04, 0.036, 0.042, 0.02), 7, [side * 0.085, 0, 0.32]);
      this.add(7, box(0.034, 0.034, 0.044, 0.02), 7, [x, 0.004, 0.178]);
      this.add(7, box(0.048, 0.078, 0.0115, 0.01), 'rubber', [x, -0.022, 0.055]);
      this.add(7, box(0.045, 0.072, 0.019, 0.017), 'shell', [x, -0.022, 0.08]);
      this.add(7, box(0.03, 0.02, 0.012, 0.01), 7, [x, -0.07, 0.092]);
    }
  }

  private armsAndHands(): void {
    SIDES.forEach((side, i) => {
      this.add(8, box(0.027, 0.027, 0.031, 0.016), 8, [0, 0, -0.066], { on: this.shoulders[i] });
      const on = this.elbows[i];
      this.add(8, box(0.028, 0.028, 0.034, 0.016), 8, [0, 0, -0.063], { on });
      this.add(8, softCylinder(0.0175, 0.008), 'graphite', [0, 0, -0.112], { on });
      this.add(8, box(0.029, 0.02, 0.021, 0.014), 'shell', [0, 0, -0.14], { on });
      for (const x of [-0.019, 0, 0.019]) this.add(8, box(0.0082, 0.0095, 0.018, 0.008), 'graphite', [x, 0, -0.174], { on });
      this.add(8, box(0.0085, 0.0095, 0.017, 0.008), 'graphite', [-side * 0.036, -0.004, -0.146], { on, turn: [0, side * 0.6, 0] });
    });
  }

  private shell(): void {
    // Open at the sides, so the layers inside stay visible when it turns.
    this.add(9, box(0.12, 0.024, 0.102, 0.022), 'shell', [0, -0.062, 0.565]);
    this.add(9, box(0.12, 0.022, 0.102, 0.02), 'shell', [0, 0.092, 0.565]);
    this.add(9, box(0.1, 0.07, 0.012, 0.011), 'shell', [0, 0.012, 0.683]);
    this.add(9, box(0.104, 0.07, 0.017, 0.015), 9, [0, 0.012, 0.452]);
    this.add(9, box(0.07, 0.052, 0.022, 0.02), 'shell', [0, 0, 0.412]);
    for (const x of [-0.075, 0.075]) this.add(9, box(0.017, 0.005, 0.005, 0.004), 9, [x, -0.086, 0.5]);
    this.add(9, box(0.12, 0.094, 0.03, 0.028), 'shell', [0, 0.012, 0.187], { on: this.head });
    this.add(9, box(0.016, 0.092, 0.012, 0.011), 9, [0, 0.014, 0.213], { on: this.head });
    this.add(9, box(0.118, 0.03, 0.07, 0.028), 'shell', [0, 0.076, 0.13], { on: this.head });
    SIDES.forEach((side, i) => {
      this.add(9, new SphereGeometry(0.05, 32, 16, 0, 2 * Math.PI, 0, 0.55 * Math.PI).rotateX(Math.PI / 2), 'shell', [side * 0.006, 0, -0.006], { on: this.shoulders[i], turn: [0, side * 0.45, 0] });
      this.add(9, box(0.034, 0.034, 0.024, 0.018), 'shell', [0, 0, -0.082], { on: this.elbows[i] });
      this.add(9, box(0.043, 0.016, 0.04, 0.015), 'shell', [side * 0.086, -0.036, 0.322]);
      this.add(9, box(0.023, 0.01, 0.017, 0.009), 9, [side * 0.087, -0.034, 0.248]);
      this.add(9, box(0.037, 0.016, 0.042, 0.015), 'shell', [side * 0.088, -0.032, 0.178]);
    });
  }
}

/** Two passes, depth then colour, so only the outline of the nearest missing part shows and not every part inside. */
function ghostMaterial(color: boolean): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: !color,
    colorWrite: color,
    uniforms: { color: { value: new Color(0x5a6a92) } },
    vertexShader: `varying vec3 n; varying vec3 v;
      void main() { vec4 e = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-e.xyz); gl_Position = projectionMatrix * e; }`,
    fragmentShader: `uniform vec3 color; varying vec3 n; varying vec3 v;
      void main() { float rim = pow(1. - abs(dot(normalize(n), normalize(v))), 2.); gl_FragColor = vec4(color, .07 + .34 * rim);
      #include <colorspace_fragment>
      }`,
  });
}

export interface RobotView extends Mounted {
  /** Shows these layers at once. */
  show(done: ReadonlySet<number>): void;
}

const LOOK: P = [0, 0, 0.485];
const DISTANCE = 2.9;
/** Metres that must fit, with room for the raised hand and the parts flying in. */
const TALL = 1.12, WIDE = 0.78;

/**
 * Draws the robot into `host` (positioned, with a size), to turn by dragging or with the arrow keys.
 * `snap` starts with that layer flying in; `landed` is called when it sits.
 */
export function mountRobot(host: HTMLElement, stage: Stage, done: ReadonlySet<number>, { snap, landed }: { snap?: number; landed?: () => void } = {}): RobotView {
  const robot = new Robot(), still = reducedMotion();
  let target = 0.42, frame = 0, last = 0, seen = true, ready = false, aspect = 0;
  let resized = true;
  let dragging: number | undefined, dragX = 0, speed = 0, movedAt = 0;
  let waiting = snap !== undefined;

  const place = () => {
    const { clientWidth: w, clientHeight: hh } = host;
    if (!w || !hh || Math.abs(w / hh - aspect) < 0.01) return;
    aspect = w / hh;
    // The stage zooms out on narrow hosts to protect the framing of a challenge; this figure is framed for its own host.
    const half = Math.max(TALL, WIDE / aspect) / 2 / DISTANCE, stageZoom = Math.max(1, 1.3 / aspect);
    stage.show(host, {
      root: robot.root, levelColor: LEVEL_COLOR[0], background: null,
      camera: { from: [0, -DISTANCE * 0.985, LOOK[2] + DISTANCE * 0.17], look: LOOK, fov: (2 * Math.atan(half / stageZoom) * 180) / Math.PI },
    });
    stage.orbit.enabled = false;
    stage.canvas.style.touchAction = 'pan-y'; // a finger can still scroll the page
    if (!ready) void stage.prepare().then(() => { ready = true; draw(); });
  };

  const draw = () => { if (!frame && seen) frame = requestAnimationFrame(tick); };
  const tick = (now: number) => {
    const dt = Math.min(0.25, last ? (now - last) / 1000 : 0);
    last = now;
    frame = 0;
    if (resized) place();
    resized = false;
    if (!ready) { last = 0; return; }
    if (!still) robot.update(dt);
    if (waiting && !robot.snapping) {
      waiting = false;
      landed?.();
    }
    const left = target - robot.angle;
    robot.angle = still || Math.abs(left) < 0.002 ? target : robot.angle + left * (1 - Math.exp(-14 * dt));
    stage.render();
    if (robot.angle !== target || (robot.busy && !still)) draw();
    else last = 0;
  };

  const turnTo = (angle: number) => {
    target = angle;
    const degrees = Math.round((angle * 180) / Math.PI) % 360;
    turner.setAttribute('aria-valuenow', String((degrees + 360) % 360));
    draw();
  };
  const release = (e: PointerEvent) => {
    if (e.pointerId !== dragging) return;
    dragging = undefined;
    turner.classList.remove('is-turning');
    if (!still && e.type === 'pointerup' && e.timeStamp - movedAt < 60) turnTo(target + speed * 0.18);
  };
  const turner = h('div', {
    class: 'robot-turner', role: 'slider', tabindex: 0, 'aria-label': 'Turn the robot', 'aria-valuemin': 0, 'aria-valuemax': 359,
    onpointerdown: (e: PointerEvent) => {
      if (e.button !== 0 || dragging !== undefined) return;
      dragging = e.pointerId;
      dragX = e.clientX;
      speed = 0;
      movedAt = e.timeStamp;
      turner.setPointerCapture(e.pointerId);
      turner.classList.add('is-turning');
    },
    onpointermove: (e: PointerEvent) => {
      if (e.pointerId !== dragging) return;
      const by = (e.clientX - dragX) * (4.5 / host.clientWidth);
      speed = by / Math.max(0.004, (e.timeStamp - movedAt) / 1000);
      dragX = e.clientX;
      movedAt = e.timeStamp;
      turnTo(target + by);
    },
    onpointerup: release,
    onpointercancel: release,
    onkeydown: (e: KeyboardEvent) => {
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      turnTo(target + by * (Math.PI / 8));
    },
  });
  host.append(turner);

  const show = (levels: ReadonlySet<number>) => {
    robot.show(levels);
    if (still) robot.hold();
    draw();
  };
  if (snap !== undefined && !still) {
    robot.show(done);
    robot.snap(snap);
  } else show(snap === undefined ? done : new Set([...done, snap]));
  robot.angle = target;
  turnTo(target);

  const resizer = new ResizeObserver(() => {
    resized = true;
    draw();
  });
  resizer.observe(host);
  const watcher = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    draw();
  });
  watcher.observe(host);

  return {
    show,
    dispose() {
      seen = false;
      cancelAnimationFrame(frame);
      resizer.disconnect();
      watcher.disconnect();
      turner.remove();
      if (stage.canvas.parentElement === host) stage.clear();
      stage.canvas.style.touchAction = 'none';
      robot.dispose();
    },
  };
}
