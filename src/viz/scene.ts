import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { Sim } from '../core/sim.ts';
import { MATERIALS } from './palette.ts';
import type { MaterialName } from './palette.ts';
import { capsule, ellipsoid, softBox, softCylinder, triangles } from './shapes.ts';

/** mjtGeom */
const Geom = { Plane: 0, HField: 1, Sphere: 2, Capsule: 3, Ellipsoid: 4, Cylinder: 5, Box: 6, Mesh: 7 } as const;
const Z = new Vector3(0, 0, 1);

/** Moves `out` so that a unit-long, z-aligned shape reaches from a to b. */
export function between(a: Vector3, b: Vector3, width: number, out: Matrix4, dir: Vector3, quat: Quaternion, scale: Vector3): Matrix4 {
  dir.subVectors(b, a);
  const length = dir.length();
  quat.setFromUnitVectors(Z, length > 1e-9 ? dir.divideScalar(length) : dir.copy(Z));
  return out.compose(a, quat, scale.set(width, width, Math.max(length, 1e-6)));
}

/** MuJoCo's default colour means "no colour chosen". */
const isDefaultGrey = (rgba: Float32Array, at: number) =>
  rgba[at] === 0.5 && rgba[at + 1] === 0.5 && rgba[at + 2] === 0.5 && rgba[at + 3] === 1;

/** Draws a compiled model: geoms in groups 0-2, spatial tendons and soft bodies. Sites are never drawn. */
export class SceneSync {
  readonly root = new Group();
  /** Meshes by geom id; undefined for hidden ones. */
  readonly meshes: (Mesh<BufferGeometry, MeshStandardMaterial> | undefined)[] = [];
  private readonly sim: Sim;
  /** Shared between geoms. `Viz.tint` may have replaced every use of one, so they are freed from here. */
  readonly materials = new Map<string, MeshStandardMaterial>();
  /** Geoms of the same shape and size share one geometry. */
  private readonly shapes = new Map<string, BufferGeometry | undefined>();
  private readonly tendons: { id: number; mesh: InstancedMesh }[] = [];
  private readonly soft: { vert: number; mesh: Mesh<BufferGeometry> }[] = [];
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly dir = new Vector3();
  private readonly scale = new Vector3();
  private readonly quat = new Quaternion();
  private readonly matrix = new Matrix4();

  constructor(sim: Sim) {
    this.sim = sim;
    for (let id = 0; id < sim.count('GEOM'); id++) this.addGeom(id);
    for (let id = 0; id < sim.count('TENDON'); id++) this.addTendon(id);
    for (let id = 0; id < sim.rawModel.nflex; id++) this.addFlex(id);
  }

  sync(): void {
    const { geom_xpos: p, geom_xquat: q } = this.sim.data;
    for (let id = 0; id < this.meshes.length; id++) {
      const mesh = this.meshes[id];
      if (!mesh) continue;
      mesh.position.fromArray(p, 3 * id);
      mesh.quaternion.set(q[4 * id + 1], q[4 * id + 2], q[4 * id + 3], q[4 * id]);
    }
    for (let i = 0; i < this.tendons.length; i++) this.syncTendon(this.tendons[i].id, this.tendons[i].mesh);
    for (let i = 0; i < this.soft.length; i++) this.syncSoft(this.soft[i]);
  }

  /** Geom ids of a body and, by default, everything attached below it. */
  geomsOf(body: number, deep = true): number[] {
    const { geom_bodyid, body_parentid } = this.sim.model;
    return Array.from(this.meshes.keys()).filter((id) => {
      let b = geom_bodyid[id];
      while (deep && b > body) b = body_parentid[b];
      return b === body && this.meshes[id];
    });
  }

  /** Like MuJoCo's own viewer: an `rgba` on the object wins over its material. */
  private material(matid: number, rgba: Float32Array, at: number): MeshStandardMaterial {
    const plain = isDefaultGrey(rgba, at);
    const name = plain && matid >= 0 ? this.sim.mj.mj_id2name(this.sim.rawModel, this.sim.mj.mjtObj.mjOBJ_MATERIAL.value, matid) : '';
    const known = name in MATERIALS ? (name as MaterialName) : plain && matid < 0 ? 'shell' : undefined;
    const color = plain && matid >= 0 ? this.sim.model.mat_rgba.subarray(4 * matid, 4 * matid + 4) : rgba.subarray(at, at + 4);
    const key = known ?? color.join();
    let material = this.materials.get(key);
    if (!material) {
      const look: { color: number; roughness: number; metalness: number; opacity?: number } = known
        ? MATERIALS[known]
        : { color: new Color().setRGB(color[0], color[1], color[2], 'srgb').getHex(), roughness: 0.42, metalness: 0, opacity: color[3] };
      const opacity = look.opacity ?? 1;
      material = new MeshStandardMaterial({ ...look, opacity, transparent: opacity < 1, depthWrite: opacity === 1 });
      this.materials.set(key, material);
    }
    return material;
  }

  private addGeom(id: number): void {
    const { model } = this.sim;
    const type = model.geom_type[id];
    const matid = model.geom_matid[id];
    const alpha = matid >= 0 && isDefaultGrey(model.geom_rgba, 4 * id) ? model.mat_rgba[4 * matid + 3] : model.geom_rgba[4 * id + 3];
    const isMat = type === Geom.Plane && this.sim.nameOf('GEOM', id) === 'floor';
    this.meshes[id] = undefined;
    if (model.geom_group[id] > 2 || alpha === 0 || isMat) return;
    const key = `${type} ${model.geom_dataid[id]} ${model.geom_size.subarray(3 * id, 3 * id + 3).join()}`;
    if (!this.shapes.has(key)) this.shapes.set(key, this.geometry(id, type));
    const geometry = this.shapes.get(key);
    if (!geometry) return;
    const mesh = new Mesh(geometry, this.material(matid, model.geom_rgba, 4 * id));
    mesh.castShadow = !mesh.material.transparent;
    mesh.receiveShadow = true;
    mesh.userData.geom = id;
    this.meshes[id] = mesh;
    this.root.add(mesh);
  }

  private geometry(id: number, type: number): BufferGeometry | undefined {
    const { model } = this.sim;
    const [x, y, z] = model.geom_size.subarray(3 * id, 3 * id + 3);
    switch (type) {
      case Geom.Plane:
        return softBox(x || 4, y || 4, 0.01).translate(0, 0, -0.01);
      case Geom.Sphere:
        return ellipsoid(x, x, x);
      case Geom.Capsule:
        return capsule(x, y);
      case Geom.Ellipsoid:
        return ellipsoid(x, y, z);
      case Geom.Cylinder:
        return softCylinder(x, y);
      case Geom.Box:
        return softBox(x, y, z);
      case Geom.Mesh:
        return this.mesh(model.geom_dataid[id]);
      case Geom.HField:
        return this.heightfield(model.geom_dataid[id]);
      default:
        return undefined;
    }
  }

  private mesh(id: number): BufferGeometry {
    const m = this.sim.model;
    const n = m.mesh_facenum[id] * 3, face = m.mesh_faceadr[id] * 3;
    const position = new Float32Array(n * 3), normal = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = 3 * (m.mesh_vertadr[id] + m.mesh_face[face + i]);
      const k = 3 * (m.mesh_normaladr[id] + m.mesh_facenormal[face + i]);
      for (let c = 0; c < 3; c++) {
        position[3 * i + c] = m.mesh_vert[v + c];
        normal[3 * i + c] = m.mesh_normal[k + c];
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('normal', new BufferAttribute(normal, 3));
    return g;
  }

  private heightfield(id: number): BufferGeometry {
    const m = this.sim.model;
    const rows = m.hfield_nrow[id], cols = m.hfield_ncol[id], adr = m.hfield_adr[id];
    const [sx, sy, sz] = m.hfield_size.subarray(4 * id, 4 * id + 3);
    const position = new Float32Array(rows * cols * 3), index: number[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = r * cols + c;
        position.set([((2 * c) / (cols - 1) - 1) * sx, ((2 * r) / (rows - 1) - 1) * sy, m.hfield_data[adr + k] * sz], 3 * k);
        if (r < rows - 1 && c < cols - 1) index.push(k, k + 1, k + cols + 1, k, k + cols + 1, k + cols); // split along the same diagonal as MuJoCo
      }
    }
    return triangles(position, index);
  }

  private addTendon(id: number): void {
    const { model, data } = this.sim;
    if (model.tendon_group[id] > 2 || data.ten_wrapnum[id] < 2) return; // fixed tendons have no path
    // Paths gain points when they start to wrap around something, so leave room.
    const mesh = new InstancedMesh(softCylinder(1, 0.5, 12).translate(0, 0, 0.5), this.material(model.tendon_matid[id], model.tendon_rgba, 4 * id), data.wrap_obj.length);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.tendons.push({ id, mesh });
    this.root.add(mesh);
  }

  private syncTendon(id: number, mesh: InstancedMesh): void {
    const { model, data } = this.sim;
    const start = data.ten_wrapadr[id], n = data.ten_wrapnum[id], width = model.tendon_width[id];
    let count = 0;
    for (let i = start; i < start + n - 1; i++) {
      if (data.wrap_obj[i] === -2 || data.wrap_obj[i + 1] === -2) continue; // a pulley splits the path
      this.a.fromArray(data.wrap_xpos, 3 * i);
      this.b.fromArray(data.wrap_xpos, 3 * i + 3);
      mesh.setMatrixAt(count++, between(this.a, this.b, width, this.matrix, this.dir, this.quat, this.scale));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }

  private addFlex(id: number): void {
    const m = this.sim.model;
    const dim = m.flex_dim[id];
    if (dim < 2) return; // cables are capsules already
    const [src, adr, n] = dim === 2 ? [m.flex_elem, m.flex_elemdataadr[id], m.flex_elemnum[id]] : [m.flex_shell, m.flex_shelldataadr[id], m.flex_shellnum[id]];
    const geometry = triangles(new Float32Array(3 * m.flex_vertnum[id]), Array.from(src.subarray(adr, adr + 3 * n)));
    const mesh = new Mesh(geometry, this.material(m.flex_matid[id], m.flex_rgba, 4 * id).clone());
    (mesh.material as MeshStandardMaterial).side = 2;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.soft.push({ vert: m.flex_vertadr[id], mesh });
    this.root.add(mesh);
  }

  private syncSoft({ vert, mesh }: { vert: number; mesh: Mesh<BufferGeometry> }): void {
    const x = this.sim.data.flexvert_xpos;
    const position = mesh.geometry.attributes.position;
    const out = position.array as Float32Array;
    for (let i = 0; i < out.length; i++) out[i] = x[3 * vert + i];
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
}
