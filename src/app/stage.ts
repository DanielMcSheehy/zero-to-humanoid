import {
  CanvasTexture, CircleGeometry, Color, DirectionalLight, ExtrudeGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, Shape, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { BufferGeometry, Material, Object3D, Texture } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Point } from '../core/controls.ts';
import type { Vec3 } from '../core/sim.ts';
import { reducedMotion } from './dom.ts';

export interface StageView {
  /** What to draw. The stage never disposes it. */
  root: Object3D;
  camera: { from: Point; look: Point; fov?: number; follow?: string };
  /** Cutting mat with its top at z = 0. Leave out for none. Sizes in metres. */
  mat?: { size: readonly [x: number, y: number]; grid?: number };
  /** Colour of the mat, from LEVEL_COLOR. The backdrop is a pale tint of it. */
  levelColor: number;
  /** A fixed backdrop colour, or null for a see-through canvas on top of the page. */
  background?: number | null;
}

/** Pixels at each edge of the host that are covered by panels. The view is centred in what is left. */
export interface Insets { top: number; right: number; bottom: number; left: number }

const WHITE = new Color(0xffffff);
const MAT_THICKNESS = 0.014;
/**
 * The framing of a challenge holds down to this shape; narrower screens zoom out instead of cropping.
 * A scene that is taller than wide holds down to a square, which leaves it some room to move sideways.
 */
const MIN_ASPECT = 1.45, MIN_ASPECT_TALL = 1;
const SLOW_MS = 21, WATCH_MS = 1000, LEAST_RATIO = 0.6;

const EASE_MS = 95; // how far the view is behind when a panel appears or grows
const FOLLOW_S = 0.45; // how far behind the view follows a body: long enough to smooth out the sway of a walk

/** Owns the only WebGL context of the app. Screens borrow the canvas with `show` and give it back with `clear`. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(40, 1, 0.01, 60);
  /** Defaults are restored by every `show`; change them after it. */
  readonly orbit: OrbitControls;
  /** Size of the canvas in CSS pixels. */
  width = 1;
  height = 1;

  private readonly sun = new DirectionalLight(0xfff4e6, 2.1);
  private readonly tint = new Color();
  private readonly resizer: ResizeObserver;
  /** Keeps the framing as it is, while the player drags towards something. */
  still = false;
  private readonly insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private readonly shown: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private view: StageView | undefined;
  private preparing: StageView | undefined;
  private props: Object3D[] = [];
  private fov = 40;
  private minAspect = MIN_ASPECT;
  private reach = 2;
  /** How far the view has slid along with what it follows. */
  private readonly slid = new Vector3();
  /** The part of the scene that has shadows: its radius, and how far it has slid. It moves in steps, or shadow edges would shimmer. */
  private lit = 2;
  private readonly litSlid = new Vector3();
  private ratio = 1;
  private lastFrame = 0;
  private readonly speed = { ms: 0, frames: 0, warmup: true, settled: false, mean: 0, ratio: 1 };
  private readonly kept = new Set<object>();
  private readonly corner = new Vector3();

  constructor() {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;outline-offset:-4px';
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV; // the answer takes a tenth of a second per shader
    this.renderer.capabilities.getMaxAnisotropy(); // three.js remembers it; asked later, it waits for all drawing to end
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.lightRoom();
    this.scene.environmentRotation.x = Math.PI / 2; // the room is y-up, the world is z-up
    this.scene.environmentIntensity = 0.46;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 4;
    this.scene.add(this.sun, this.sun.target);

    this.camera.up.set(0, 0, 1);
    this.orbit = new OrbitControls(this.camera, this.canvas);
    this.orbit.enabled = false;
    this.resizer = new ResizeObserver(() => {
      this.resize();
      if (this.view) this.render();
    });

    // Registered after those of three.js, which gets its own things back first.
    this.canvas.addEventListener('webglcontextlost', () => { this.canvas.style.opacity = '0'; }); // else a white box with a broken picture
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.canvas.style.opacity = '';
      this.kept.clear();
      this.speed.warmup = true;
      this.lightRoom();
      if (this.view) this.render();
    });
  }

  /** The browser has taken the graphics away, for now or for good. */
  get lost(): boolean { return this.renderer.getContext().isContextLost(); }

  /** Moves the canvas into `host` (which must be positioned) and draws `view` from now on. */
  show(host: HTMLElement, view: StageView): void {
    this.clear();
    this.view = view;
    this.still = false;
    host.prepend(this.canvas);
    this.resizer.observe(host);

    const { background, levelColor, mat } = view;
    this.tint.setHex(levelColor).lerp(WHITE, 0.52);
    if (typeof background === 'number') this.tint.setHex(background);
    this.scene.background = background === null ? null : this.tint;
    this.scene.add(view.root);

    this.fov = view.camera.fov ?? 40;
    this.minAspect = MIN_ASPECT;
    this.slid.set(0, 0, 0);
    const { from, look } = view.camera, distance = Math.hypot(from[0] - look[0], from[1] - look[1], from[2] - look[2]);
    this.camera.near = distance * 0.02;
    this.camera.far = distance * 40;
    this.reach = mat ? Math.hypot(...mat.size) / 2 : distance * 0.45;
    this.lit = view.camera.follow === undefined ? this.reach : Math.min(this.reach, distance * 0.9); // sharp shadows on a long mat
    this.placeSun();

    const { orbit } = this;
    orbit.enabled = orbit.enableRotate = orbit.enableZoom = orbit.enablePan = true;
    orbit.dampingFactor = 0.09;
    orbit.rotateSpeed = 0.75;
    orbit.zoomSpeed = 0.8;
    orbit.minDistance = distance * 0.25;
    orbit.maxDistance = distance * 2.5;
    orbit.minPolarAngle = 0.02;
    orbit.maxPolarAngle = Math.PI / 2 - 0.02;
    orbit.maxTargetRadius = this.reach * 1.2;
    orbit.cursor.set(...look);
    this.resetCamera(); // after the limits: those of the last view would hold it back

    if (mat) this.props.push(...cuttingMat(mat.size, mat.grid ?? 0.1, levelColor));
    this.props.push(...backdrop(this.reach, background === undefined, mat ? -MAT_THICKNESS : 0));
    this.scene.add(...this.props);

    this.setInsets(0, 0, 0, 0);
    this.lastFrame = 0;
    this.ratio = Math.min(2, devicePixelRatio);
    Object.assign(this.speed, { ms: 0, frames: 0, warmup: true, settled: false, mean: 0 });
    this.resize();
  }

  /** Back to the framing the view asked for. */
  resetCamera(): void {
    if (!this.view) return;
    const { from, look } = this.view.camera;
    this.orbit.enableDamping = false; // drops the remaining swing
    this.orbit.update();
    this.orbit.target.set(...look).add(this.slid);
    this.camera.position.set(...from).add(this.slid);
    this.orbit.update();
    this.orbit.enableDamping = !reducedMotion();
  }

  /** Frames a scene by its shape, once it stands in its first view: the things in `root`, and other points it needs. */
  measure(root: Object3D, points: readonly Vector3[]): void {
    const { from, look } = this.view!.camera, camera = new PerspectiveCamera(this.fov, 1), at = new Vector3();
    camera.up.set(0, 0, 1);
    camera.position.set(...from);
    camera.lookAt(...look);
    camera.updateMatrixWorld();
    let wide = 0, low = 1, high = -1;
    const add = (point: Vector3) => {
      const { x, y, z } = point.project(camera);
      if (z > 1) return; // behind the viewer
      wide = Math.max(wide, Math.abs(x));
      low = Math.max(-1, Math.min(low, y));
      high = Math.min(1, Math.max(high, y));
    };
    for (const point of points) add(at.copy(point));
    root.updateMatrixWorld(true);
    root.traverseVisible((o) => {
      if (!(o instanceof Mesh) || o instanceof InstancedMesh) return;
      const geometry = o.geometry as BufferGeometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      if (min.x <= max.x) for (let k = 0; k < 8; k++) add(at.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z).applyMatrix4(o.matrixWorld));
    });
    if ((high - low) / 2 > wide) this.minAspect = MIN_ASPECT_TALL;
    this.frame();
  }

  /**
   * Slides the view towards `x`, `y` metres from its first place, `dt` seconds after the last call. The player's own
   * angle and zoom stay. With reduced motion it does not glide: it cuts to the new place when that is far enough away.
   */
  follow(x: number, y: number, dt: number): void {
    const { slid, orbit, camera } = this, dx = x - slid.x, dy = y - slid.y;
    let k = 1 - Math.exp(-dt / FOLLOW_S);
    if (reducedMotion()) k = dt === Infinity || Math.hypot(dx, dy) > camera.position.distanceTo(orbit.target) * 0.25 ? 1 : 0;
    this.corner.set(dx * k, dy * k, 0);
    for (const point of [slid, camera.position, orbit.target, orbit.cursor]) point.add(this.corner);
    if (slid.distanceTo(this.litSlid) > this.lit * 0.2) this.placeSun();
  }

  /** Turns the camera by angles in radians and moves it closer or away: the keyboard's way to orbit. */
  turn(yaw: number, pitch: number, zoom: number): void {
    const { orbit, camera } = this, arm = camera.position.sub(orbit.target);
    const r = Math.min(orbit.maxDistance, Math.max(orbit.minDistance, arm.length() * zoom));
    const around = Math.atan2(arm.y, arm.x) + yaw;
    const down = Math.min(orbit.maxPolarAngle, Math.max(orbit.minPolarAngle, Math.acos(arm.z / arm.length()) + pitch));
    camera.position.set(Math.sin(down) * Math.cos(around), Math.sin(down) * Math.sin(around), Math.cos(down)).multiplyScalar(r).add(orbit.target);
  }

  /** Pixels from the top of the host to the front edge of the mat, once the view has settled in its insets. */
  matBottom(): number {
    const { view, camera, corner, slid } = this, [w, d] = view?.mat?.size ?? [0, 0];
    this.frame(this.insets);
    camera.updateMatrixWorld();
    let bottom = 0;
    for (const x of [-w / 2, w / 2]) for (const y of [-d / 2, d / 2]) bottom = Math.max(bottom, this.project(corner.set(x, y, 0).add(slid), corner).y);
    this.frame();
    return bottom;
  }

  setInsets(top: number, right: number, bottom: number, left: number): void {
    const { insets } = this;
    insets.top = top;
    insets.right = right;
    insets.bottom = bottom;
    insets.left = left;
  }

  /**
   * Compiles the shaders of everything in the view, also of what is still hidden, all at once and without blocking the page.
   * Drawing without this compiles them one after another, while the page is frozen. Until it is done, nothing is drawn.
   */
  async prepare(): Promise<void> {
    const { view } = this;
    this.preparing = view;
    await this.renderer.compileAsync(this.scene, this.camera);
    if (this.view !== view) return;
    // Ask for all inputs before the first drawing: after it, every question waits until the graphics driver is done.
    for (const program of this.renderer.info.programs!) {
      program.getUniforms();
      program.getAttributes();
    }
    this.preparing = undefined;
  }

  render(): void {
    if (!this.view || this.preparing === this.view) return;
    const now = performance.now(), ms = now - this.lastFrame; // very long for the first frame of a view
    this.lastFrame = now;
    this.watchSpeed(ms);
    this.easeInsets(ms);
    this.orbit.update();
    this.renderer.render(this.scene, this.camera);
    this.keepPrograms();
  }

  /** Takes the view away and frees what the stage made for it. */
  clear(): void {
    if (!this.view) return;
    this.resizer.disconnect();
    this.view.root.removeFromParent();
    for (const prop of this.props) {
      prop.removeFromParent();
      const { geometry, material } = prop as Mesh<BufferGeometry, Material & { map?: Texture | null }>;
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    }
    this.props = [];
    this.orbit.enabled = false;
    this.canvas.remove();
    this.canvas.style.cursor = '';
    for (const name of ['tabindex', 'role', 'aria-label']) this.canvas.removeAttribute(name);
    this.view = undefined;
  }

  /** World point to CSS pixels in the host. `out.z` is above 1 when the point is behind the viewer. */
  project(point: Vec3, out: Vector3): Vector3 {
    out.set(point.x, point.y, point.z).applyMatrix4(this.camera.matrixWorldInverse);
    const behind = out.z > 0;
    out.applyMatrix4(this.camera.projectionMatrix);
    return out.set((out.x * 0.5 + 0.5) * this.width, (0.5 - out.y * 0.5) * this.height, behind ? 2 : out.z);
  }

  /** CSS pixels relative to the page to the -1..1 range a Raycaster wants. */
  pointer(clientX: number, clientY: number, out: Vector2): Vector2 {
    const box = this.canvas.getBoundingClientRect();
    return out.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2);
  }

  private resize(): void {
    const host = this.canvas.parentElement;
    if (!host) return;
    this.width = Math.max(1, host.clientWidth);
    this.height = Math.max(1, host.clientHeight);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.frame();
  }

  /** The light that everything reflects. It lives on the graphics card only. */
  private lightRoom(): void {
    const pmrem = new PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.03).texture;
    room.dispose();
    pmrem.dispose();
  }

  /** Points the lens so that the designed picture fills the part of the canvas that no panel covers. */
  private frame({ top, right, bottom, left } = this.shown): void {
    const { width, height, camera } = this;
    const freeW = Math.max(80, width - left - right), freeH = Math.max(80, height - top - bottom);
    const zoomOut = Math.max(1, this.minAspect / (freeW / freeH));
    camera.fov = (2 * Math.atan(Math.tan((this.fov * Math.PI) / 360) * zoomOut * (height / freeH)) * 180) / Math.PI;
    camera.aspect = width / height;
    camera.setViewOffset(width, height, (right - left) / 2, (bottom - top) / 2, width, height);
  }

  /** By time, not by frame: on a slow phone the machine would stay under the panels for seconds. */
  private easeInsets(ms: number): void {
    if (this.still) return;
    const { insets, shown } = this;
    const dt = Math.abs(insets.top - shown.top) + Math.abs(insets.right - shown.right) + Math.abs(insets.bottom - shown.bottom) + Math.abs(insets.left - shown.left);
    if (dt === 0) return;
    const k = dt < 1 || reducedMotion() ? 1 : 1 - Math.exp(-ms / EASE_MS);
    shown.top += (insets.top - shown.top) * k;
    shown.right += (insets.right - shown.right) * k;
    shown.bottom += (insets.bottom - shown.bottom) * k;
    shown.left += (insets.left - shown.left) * k;
    this.frame();
  }

  /**
   * Every second: fewer pixels when frames come late. If that does not help, the browser itself holds the rate
   * back (a phone saving power), so the pixels come back and stay.
   */
  private watchSpeed(ms: number): void {
    const { speed } = this;
    if (speed.settled || ms > 400) return;
    speed.ms += ms;
    speed.frames++;
    if (speed.ms < WATCH_MS) return;
    const mean = speed.ms / speed.frames;
    speed.ms = speed.frames = 0;
    if (speed.warmup) {
      speed.warmup = false; // the first second is loading and compiling
      return;
    }
    if (mean <= SLOW_MS) {
      speed.mean = 0;
      return;
    }
    if (speed.mean && mean > speed.mean * 0.93) {
      this.ratio = speed.ratio;
      speed.settled = true;
    } else {
      speed.mean = mean;
      speed.ratio = this.ratio;
      this.ratio = Math.max(LEAST_RATIO, this.ratio * 0.75);
      speed.settled = this.ratio === speed.ratio;
    }
    this.resize();
  }

  /**
   * three.js deletes a shader program with the last material that uses it. A restart frees every material and
   * makes the same ones again, which would compile for a tenth of a second each time. There are only a few
   * dozen different programs in the whole game, so they stay.
   */
  private keepPrograms(): void {
    for (const program of this.renderer.info.programs!) {
      // A ShaderMaterial gets a new program every time, so keeping those would pile them up.
      if (this.kept.has(program) || (program as { type?: string }).type === 'ShaderMaterial') continue;
      this.kept.add(program);
      program.usedTimes++;
    }
  }

  private placeSun(): void {
    const { sun, lit: reach, slid } = this, { camera } = sun.shadow, { mat, camera: { look, follow } } = this.view!;
    const [x, y] = mat && follow === undefined ? [0, 0] : [look[0] + slid.x, look[1] + slid.y];
    this.litSlid.copy(slid);
    sun.target.position.set(x, y, 0);
    sun.position.set(x - reach * 1.1, y - reach * 1.3, reach * 2.9);
    camera.left = camera.bottom = -reach * 1.25;
    camera.right = camera.top = reach * 1.25;
    camera.near = reach * 0.3;
    camera.far = reach * 6;
    camera.updateProjectionMatrix();
    sun.shadow.normalBias = reach * 0.004;
    sun.shadow.bias = -0.0004;
  }
}

/** Soft light on the table plus the shadows on it: no visible horizon, like a photo studio. */
function backdrop(reach: number, glow: boolean, z: number): Mesh[] {
  const shade = new Mesh(new CircleGeometry(reach * 6, 48), new ShadowMaterial({ color: 0x1f2743, opacity: 0.26, depthWrite: false }));
  shade.position.z = z;
  shade.receiveShadow = true;
  shade.renderOrder = -1;
  if (!glow) return [shade];
  const light = new Mesh(new CircleGeometry(reach * 6, 48), new MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  light.position.z = z - 0.001;
  light.renderOrder = -2;
  return [light, shade];
}

function glowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, alpha] of [[0, 0.72], [0.12, 0.62], [0.35, 0.25], [0.65, 0.05], [1, 0]]) fade.addColorStop(at, `rgb(255 255 255 / ${alpha})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 256, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function cuttingMat([w, d]: readonly [number, number], grid: number, color: number): Mesh[] {
  const small = Math.min(w, d), corner = small * 0.045, bevel = MAT_THICKNESS * 0.22;
  const x = w / 2 - bevel, y = d / 2 - bevel;
  const outline = new Shape()
    .moveTo(-x + corner, -y).lineTo(x - corner, -y).quadraticCurveTo(x, -y, x, -y + corner)
    .lineTo(x, y - corner).quadraticCurveTo(x, y, x - corner, y)
    .lineTo(-x + corner, y).quadraticCurveTo(-x, y, -x, y - corner)
    .lineTo(-x, -y + corner).quadraticCurveTo(-x, -y, -x + corner, -y);
  const geometry = new ExtrudeGeometry(outline, { depth: MAT_THICKNESS - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10 });
  geometry.translate(0, 0, bevel - MAT_THICKNESS);

  // The grid stops at whole squares and leaves a margin for the print.
  const margin = Math.max(small * 0.05, 0.4 * grid);
  const half = new Vector2(Math.floor((w / 2 - margin) / grid) * grid, Math.floor((d / 2 - margin) / grid) * grid);
  const material = new MeshStandardMaterial({ color, roughness: 0.78, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gridStep = { value: grid };
    shader.uniforms.gridHalf = { value: half };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 matPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nmatPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 matPos;
        uniform float gridStep;
        uniform vec2 gridHalf;
        // Lines of a fixed width in the world that never get thinner than a pixel, only fainter.
        vec2 stripes(vec2 at, float every, float width) {
          vec2 px = fwidth(at), wide = max(vec2(width), px);
          vec2 off = abs(fract(at / every + 0.5) - 0.5) * every;
          return (1.0 - smoothstep(wide * 0.5 - px * 0.5, wide * 0.5 + px * 0.5, off)) * min(vec2(1.0), width / px) ;
        }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        if (matPos.z > -0.0002) {
          vec2 soft = fwidth(matPos.xy), edge = gridHalf + gridStep * 0.012;
          vec2 within = 1.0 - smoothstep(edge - soft * 0.5, edge + soft * 0.5, abs(matPos.xy));
          vec2 fine = stripes(matPos.xy, gridStep, gridStep * 0.022);
          vec2 bold = stripes(matPos.xy, gridStep * 5.0, gridStep * 0.04);
          float ink = max(max(fine.x, fine.y) * 0.42, max(bold.x, bold.y) * 0.72) * within.x * within.y;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), ink);
        }`);
  };
  const mat = new Mesh(geometry, material);
  mat.castShadow = mat.receiveShadow = true;

  const size = Math.min(small * 0.045, (d / 2 - half.y) * 0.6);
  const print = new Mesh(new PlaneGeometry(size * 10, size), new MeshBasicMaterial({
    map: printTexture(`1 square = ${grid >= 1 ? `${+grid.toFixed(2)} m` : `${+(grid * 100).toFixed(1)} cm`}`), transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  }));
  print.position.set(-half.x + size * 5, -(half.y + d / 2) / 2, 0.0004);
  return [mat, print];
}

function printTexture(text: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 96;
  const g = canvas.getContext('2d')!;
  g.font = "600 74px 'Fredoka Variable', system-ui, sans-serif";
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, 4, 52);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
