import { BackSide, Group, Mesh, MeshBasicMaterial, Plane, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import type { Ray } from 'three';
import type { GrabSpec, GrabState, HandleSpec } from '../core/controls.ts';
import type { Session } from '../core/session.ts';
import { QUANTITY } from '../viz/palette.ts';
import type { Knob } from '../viz/viz.ts';
import type { Hands } from './controls-keys.ts';
import type { Stage } from './stage.ts';

/** Something in the scene the player can drag: a body of a `grab` control, or a `handle`. */
interface Movable { control: string; body?: string; knob?: Knob; meshes: Mesh[]; outlines: Mesh[] }

const KNOB_RADIUS = 0.028;
/** A camera that looks down more steeply than this counts as "from above", as for the arrow keys. */
const FROM_ABOVE = -0.82;
const ONE = new Vector3(1, 1, 1);

/** Drags things in the scene with the mouse or a finger. Everything else on the canvas turns the camera. */
export class Pointer {
  /** Yellow outlines around everything that can be moved. Add it to the scene. */
  readonly outlines = new Group();
  private readonly stage: Stage;
  private readonly hands: Hands;
  private readonly calm = outlineMaterial(2);
  private readonly hot = outlineMaterial(4.5);
  private session: Session | undefined;
  private movables: Movable[] = [];
  private solid: Mesh[] = [];
  /** The solid things that can be moved. */
  private grips: Mesh[] = [];
  private readonly owner = new Map<Mesh, Movable>();
  private hasFloor = false;

  private over: Movable | undefined;
  private pointed: Movable | undefined;
  private pointedUntil = 0;
  private lit: Movable | undefined;
  private held: { movable: Movable; id: number } | undefined;
  private mouse: { x: number; y: number; fresh: boolean } = { x: 0, y: 0, fresh: false };
  private readonly fingers = new Set<number>();

  private readonly caster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly plane = new Plane();
  private readonly hit = new Vector3();
  private readonly offset = new Vector3();
  private readonly normal = new Vector3();
  private readonly at = new Vector3();
  private readonly quat = new Quaternion();

  constructor(stage: Stage, hands: Hands, signal: AbortSignal) {
    this.stage = stage;
    this.hands = hands;
    const { canvas } = stage;
    canvas.addEventListener('pointerdown', (e) => this.down(e), { signal, capture: true });
    canvas.addEventListener('pointermove', (e) => this.move(e), { signal });
    canvas.addEventListener('pointerleave', () => { this.mouse.fresh = false; this.over = undefined; }, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(type, (e) => this.up(e), { signal });
  }

  /** Looks up what can be moved, after every start of an attempt. */
  use(session: Session): void {
    this.release();
    this.session = session;
    this.outlines.clear();
    this.owner.clear();
    this.movables = [];
    this.over = this.pointed = this.lit = undefined;
    const { sim, viz } = session, { meshes } = viz.scene, { geom_bodyid: bodyOf, body_weldid: weld, body_parentid: parent } = sim.model;
    this.hasFloor = sim.idOf('GEOM', 'floor') >= 0;
    for (const [control, { spec }] of Object.entries(session.controls.live)) {
      if (spec.type === 'grab') {
        const ids = Object.keys(spec.bodies).map((body) => sim.body(body).id);
        for (const id of ids) {
          // Bodies without a joint between them move as one, so all of them are the thing to grab. When several of them are named, each has only its own part.
          const alone = ids.every((other) => other === id || weld[other] !== weld[id]);
          const belongs = (b: number) => {
            if (weld[b] !== weld[id]) return false;
            while (!alone && b > 0 && !ids.includes(b)) b = parent[b];
            return alone || b === id;
          };
          this.add({ control, body: sim.nameOf('BODY', id), meshes: meshes.filter((m, geom): m is NonNullable<typeof m> => m !== undefined && belongs(bodyOf[geom])), outlines: [] });
        }
      } else if (spec.type === 'handle') {
        const parts = (spec.geoms ?? []).map((name) => meshes[sim.geom(name).id]).filter((m) => m !== undefined);
        this.add({ control, knob: viz.knobs.find((k) => k.name === control), meshes: parts, outlines: [] });
      }
    }
    this.grips = [...this.owner.keys()];
    this.solid = meshes.filter((m): m is NonNullable<typeof m> => m !== undefined && (!m.material.transparent || this.owner.has(m)));
  }

  get holding(): boolean { return this.held !== undefined; }

  /** Lights up one thing, for a focused or hovered chip in the panel, or for a while after a tap on it. */
  point(control: string | undefined, body?: string, ms = Infinity): void {
    this.pointedUntil = performance.now() + ms;
    this.pointed = control === undefined ? undefined : this.movables.find((m) => m.control === control && m.body === body);
  }

  /** Every drawn frame, after the scene has moved. */
  frame(): void {
    if (this.mouse.fresh && !this.held && this.fingers.size === 0) {
      this.mouse.fresh = false;
      this.over = this.pick(this.mouse.x, this.mouse.y, 7);
    }
    if (this.pointed && performance.now() > this.pointedUntil) this.pointed = undefined;
    const lit = this.held?.movable ?? this.over ?? this.pointed;
    if (lit !== this.lit) {
      if (this.lit) this.light(this.lit, false);
      if (lit) this.light(lit, true);
      this.lit = lit;
    }
    const cursor = this.held ? 'grabbing' : this.over ? 'grab' : '';
    if (this.stage.canvas.style.cursor !== cursor) this.stage.canvas.style.cursor = cursor;
    const { width, height } = this.stage;
    this.calm.userData.size.value.set(width, height);
    this.hot.userData.size.value.set(width, height);
    for (const { control, meshes, outlines } of this.movables) {
      const on = this.session!.controls.live[control].enabled;
      for (let i = 0; i < outlines.length; i++) {
        outlines[i].visible = on && meshes[i].visible;
        outlines[i].matrix.compose(meshes[i].position, meshes[i].quaternion, ONE);
        outlines[i].matrixWorldNeedsUpdate = true;
      }
    }
  }

  /** Lets go of whatever is held. */
  release(): void {
    this.fingers.clear();
    if (!this.held) return;
    const { movable, id } = this.held;
    this.held = undefined;
    this.stage.orbit.enabled = true;
    if (this.stage.canvas.hasPointerCapture(id)) this.stage.canvas.releasePointerCapture(id);
    if (movable.body !== undefined) this.hands.controls.letGo(movable.control);
  }

  dispose(): void {
    this.release();
    this.outlines.clear();
    this.calm.dispose();
    this.hot.dispose();
  }

  private add(movable: Movable): void {
    for (const mesh of movable.meshes) {
      this.owner.set(mesh, movable);
      const outline = new Mesh(mesh.geometry, this.calm);
      outline.matrixAutoUpdate = false;
      outline.visible = !(mesh.material as MeshBasicMaterial).transparent;
      movable.outlines.push(outline);
      this.outlines.add(outline);
    }
    this.movables.push(movable);
  }

  private light(movable: Movable, on: boolean): void {
    for (const outline of movable.outlines) outline.material = on ? this.hot : this.calm;
    movable.knob?.object.scale.setScalar(on ? 1.3 : 1);
  }

  private down(e: PointerEvent): void {
    if (e.isPrimary) this.fingers.clear(); // a release outside the window may have been missed
    this.fingers.add(e.pointerId);
    if (this.held || this.fingers.size > 1 || e.button !== 0 || !this.session) return;
    const movable = this.pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 7 : 16);
    if (!movable) return;
    const { stage, session } = this, { controls } = session;
    stage.orbit.enabled = false; // the camera's own handler runs after this one
    stage.canvas.setPointerCapture(e.pointerId);
    this.hands.touch();
    this.held = { movable, id: e.pointerId };
    this.aim(e.clientX, e.clientY); // the pick may have ended on a spot beside the finger
    const { ray } = this.caster;
    if (movable.body !== undefined) {
      // Down on the screen is straight down in the world, not towards the viewer. From above, things slide level.
      stage.camera.getWorldDirection(this.normal);
      const { plane = this.normal.z < FROM_ABOVE ? 'level' : 'upright' } = controls.get(movable.control).spec as GrabSpec;
      if (plane === 'level') this.normal.set(0, 0, 1);
      else this.normal.setZ(0).normalize();
      this.plane.setFromNormalAndCoplanarPoint(this.normal, this.hit);
      const body = session.sim.body(movable.body);
      const local = this.offset.copy(this.hit).sub(body.pos).applyQuaternion(this.quat.copy(body.quat).invert());
      this.hands.grab(movable.control, movable.body, local, this.hit);
      this.offset.set(0, 0, 0);
      if (ray.intersectPlane(this.plane, this.at)) this.offset.copy(this.hit).sub(this.at);
      return;
    }
    const value = controls.get(movable.control).value as Vector3;
    this.offset.set(0, 0, 0);
    if (this.along(ray, movable.control, value)) this.offset.copy(value).sub(this.at);
  }

  private move(e: PointerEvent): void {
    if (!this.held) {
      if (e.pointerType !== 'touch') this.mouse = { x: e.clientX, y: e.clientY, fresh: true };
      return;
    }
    if (e.pointerId !== this.held.id) return;
    const { control, body } = this.held.movable, { controls } = this.hands;
    this.aim(e.clientX, e.clientY);
    const { ray } = this.caster;
    if (body !== undefined) {
      if ((controls.get(control).value as GrabState).body !== body || !ray.intersectPlane(this.plane, this.at)) return;
      this.at.add(this.offset);
      if (this.hasFloor) this.at.z = Math.max(0, this.at.z);
      controls.moveGrab(control, this.at);
    } else if (this.along(ray, control, controls.get(control).value as Vector3)) {
      this.hands.set(control, this.at.add(this.offset));
    }
  }

  private up(e: PointerEvent): void {
    this.fingers.delete(e.pointerId);
    if (e.pointerId === this.held?.id) this.release();
  }

  private aim(x: number, y: number): void {
    this.caster.setFromCamera(this.stage.pointer(x, y, this.ndc), this.stage.camera);
  }

  /** Where the ray meets the free axes of a handle, in `this.at`. */
  private along(ray: Ray, control: string, value: Vector3): boolean {
    const { x, y, z } = this.hands.controls.get(control).spec as HandleSpec, { normal, at } = this;
    const free = (x ? 1 : 0) + (y ? 1 : 0) + (z ? 1 : 0);
    if (free === 1) {
      // The closest point between the axis through the handle and the ray.
      normal.set(x ? 1 : 0, y ? 1 : 0, z ? 1 : 0);
      const b = normal.dot(ray.direction), bend = 1 - b * b;
      if (bend < 1e-4) return false;
      at.copy(ray.origin).sub(value);
      const t = (at.dot(normal) - b * at.dot(ray.direction)) / bend;
      at.copy(value).addScaledVector(normal, t);
      return true;
    }
    if (free === 2) normal.set(x ? 0 : 1, y ? 0 : 1, z ? 0 : 1);
    if (free === 3 || Math.abs(normal.dot(ray.direction)) < 0.12) this.stage.camera.getWorldDirection(normal);
    this.plane.setFromNormalAndCoplanarPoint(normal, value);
    return ray.intersectPlane(this.plane, at) !== null;
  }

  /** What is under the pointer, with some mercy (in pixels) for thin things and fingers. The hit point goes to `this.hit`. */
  private pick(x: number, y: number, mercy: number): Movable | undefined {
    const { stage, movables } = this, { controls } = this.session!;
    if (movables.length === 0) return undefined;
    const box = stage.canvas.getBoundingClientRect(), lens = stage.height / (2 * Math.tan((stage.camera.fov * Math.PI) / 360));
    let knob: Movable | undefined, nearest = Infinity;
    for (const movable of movables) {
      const { object, spec } = movable.knob ?? {};
      if (!object || spec!.knob === false || !controls.live[movable.control].enabled) continue;
      const p = stage.project(object.position, this.at);
      if (p.z > 1) continue;
      const size = (KNOB_RADIUS * lens) / stage.camera.position.distanceTo(object.position);
      const gap = Math.hypot(p.x - (x - box.left), p.y - (y - box.top)) - size;
      if (gap > mercy * 1.6 || gap >= nearest) continue;
      nearest = gap;
      knob = movable;
    }
    // What is exactly under the pointer wins from what is only near it.
    const exact = nearest <= 1 ? knob : this.cast(x, y);
    this.aim(x, y);
    if (exact ?? knob) return exact ?? knob;
    // A ring of 8 spots, and for fingers a wider one as well.
    for (let i = 0; i < (mercy > 10 ? 16 : 8); i++) {
      const a = i * (Math.PI / 4), r = i < 8 && mercy > 10 ? mercy / 2 : mercy;
      const near = this.cast(x + Math.cos(a) * r, y + Math.sin(a) * r);
      if (near) return near;
    }
    return undefined;
  }

  private cast(x: number, y: number): Movable | undefined {
    this.aim(x, y);
    const { caster } = this, first = caster.intersectObjects(this.grips, false)[0];
    const movable = first && this.owner.get(first.object as Mesh);
    if (!movable || !this.session!.controls.live[movable.control].enabled) return undefined;
    // Only now look at everything else, for what hides it: most rays of a moving mouse end above.
    caster.far = first.distance;
    const hidden = caster.intersectObjects(this.solid, false).some((other) => other.distance < first.distance);
    caster.far = Infinity;
    if (hidden) return undefined;
    this.hit.copy(first.point);
    return movable;
  }
}

/** The back of the shape, grown by a fixed number of pixels: a clean sticker edge around it. */
function outlineMaterial(pixels: number): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color: QUANTITY.player, side: BackSide, toneMapped: false });
  material.userData.size = { value: new Vector2(1, 1) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.size = material.userData.size;
    shader.uniforms.grow = { value: pixels };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 size;\nuniform float grow;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        vec2 outward = (projectionMatrix * vec4(normalMatrix * normal, 0.0)).xy * size;
        gl_Position.xy += outward / max(length(outward), 1e-6) * grow * 2.0 / size * gl_Position.w;`);
  };
  return material;
}
