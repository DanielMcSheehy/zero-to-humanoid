import { Box3, BufferGeometry, Color, DataTexture, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, Raycaster, ShaderMaterial, Vector3 } from 'three';
import type { Object3D } from 'three';
import { afterEach, describe, expect, test } from 'vitest';
import type { Contact } from '../src/core/contacts.ts';
import { ControlSet } from '../src/core/controls.ts';
import { bench } from '../src/core/mjcf.ts';
import { live, loadMujoco } from '../src/core/mujoco.ts';
import { Rng } from '../src/core/rng.ts';
import { Sim } from '../src/core/sim.ts';
import type { BodyRef } from '../src/core/sim.ts';
import { QUANTITY } from '../src/viz/palette.ts';
import { SupportPatch, Viz } from '../src/viz/viz.ts';

const mj = await loadMujoco();
const open: { dispose(): void }[] = [];
function make(xml: string): { sim: Sim; viz: Viz } {
  const sim = new Sim(mj, xml);
  open.push(sim);
  const viz = new Viz(sim, new ControlSet({}));
  open.unshift(viz);
  return { sim, viz };
}
afterEach(() => {
  for (const o of open.splice(0)) o.dispose();
  expect(live.objects).toBe(0);
});
function show(viz: Viz): void {
  viz.sync();
  viz.root.updateMatrixWorld(true);
}
function near(a: Vector3, b: Vector3, tolerance = 1e-6): void {
  expect(a.distanceTo(b), `${a.toArray()} should be ${b.toArray()}`).toBeLessThan(tolerance);
}

/** A lopsided pyramid: any mistake in its offset, turn or winding shows. */
const PYRAMID = 'vertex="0 0 0  .3 0 0  0 .2 0  0 0 .25  .1 .1 -.05"';
const zoo = bench(`<asset><mesh name="pyramid" ${PYRAMID}/>
    <hfield name="hills" nrow="5" ncol="7" size=".5 .3 .2 .05" elevation="0 1 2 3 4 5 6  1 0 0 0 0 0 5  2 0 9 0 0 0 4  3 0 0 0 7 0 3  0 0 0 0 0 0 0"/></asset>
  <worldbody>
    <geom type="hfield" hfield="hills" pos="3 1 .2" euler="0 0 30"/>
    <geom type="box" size=".2 .3 .1" pos="1 0 .5" euler="20 30 40"/>
    <geom type="sphere" size=".2" pos="2 0 .5"/>
    <body pos="0 1 1" euler="10 50 0"><freejoint/><geom type="capsule" size=".08 .2" pos=".1 0 0" euler="0 70 0"/></body>
    <body pos="1 1 1" euler="0 -40 0"><geom type="cylinder" size=".15 .1" euler="30 0 10"/></body>
    <geom type="ellipsoid" size=".1 .2 .3" pos="2 1 1" euler="0 45 45"/>
    <body pos="0 2 1" euler="15 25 35"><freejoint/><geom type="mesh" mesh="pyramid" pos=".1 .2 .3" euler="80 0 20"/></body>
  </worldbody>`, { floor: false });

test('every kind of geom is drawn where MuJoCo has it, facing outwards', () => {
  const { sim, viz } = make(zoo);
  const caster = new Raycaster(), rng = new Rng(5), found = new mj.IntBuffer(1);
  const from = new Vector3(), to = new Vector3(), dir = new Vector3();
  for (let i = 0; i < 100; i++) sim.step();
  show(viz);
  for (let geom = 0; geom < sim.count('GEOM'); geom++) {
    const hfield = sim.model.geom_type[geom] === 1;
    let tried = 0, good = 0;
    for (let ray = 0; ray < 400; ray++) {
      to.fromArray(sim.data.geom_xpos, 3 * geom);
      to.x += rng.range(-0.08, 0.08);
      to.y += rng.range(-0.08, 0.08);
      dir.set(rng.gauss(), rng.gauss(), hfield ? 3 : rng.gauss()).normalize();
      from.copy(to).addScaledVector(dir, 1.2);
      dir.negate();
      const distance = castMujoco();
      if ((found.GetView() as Int32Array)[0] !== geom) continue;
      tried++;
      caster.set(from, dir);
      const hit = caster.intersectObject(viz.root, true)[0];
      if (hit?.object.userData.geom === geom && Math.abs(hit.distance - distance) < 0.004) good++;
    }
    expect(tried, `rays that reach geom ${geom}`).toBeGreaterThan(100);
    // The rest graze the softened edges.
    expect(good / tried, `geom ${geom} of type ${sim.model.geom_type[geom]}: share of rays that agree`).toBeGreaterThan(0.93);
  }
  found.delete();

  function castMujoco(): number {
    return mj.mj_ray(sim.rawModel, sim.rawData, from.toArray(), dir.toArray(), [1, 1, 1, 1, 1, 1], true, -1, found, null);
  }
});

test('colours: shared materials, an own rgba on top, hidden geoms and the mat', () => {
  const { sim, viz } = make(bench(`<worldbody>
    <geom name="steel" size=".1" material="steel"/><geom name="steel2" size=".1" material="steel"/><geom name="red" size=".1" material="steel" rgba="1 0 0 1"/>
    <geom name="none" size=".1"/><geom name="clear" size=".1" material="glass"/><geom name="gone" size=".1" rgba="1 1 1 0"/><geom name="group3" size=".1" group="3"/></worldbody>`));
  const mesh = (name: string) => viz.scene.meshes[sim.geom(name).id];
  expect(mesh('steel')!.material).toBe(mesh('steel2')!.material);
  expect(mesh('steel')!.material.metalness).toBeCloseTo(0.85);
  expect(mesh('red')!.material.color.getHex()).toBe(0xff0000);
  expect(mesh('none')!.material.color.getHex()).toBe(0xf5f6fa);
  expect(mesh('clear')!.material.transparent).toBe(true);
  for (const name of ['gone', 'group3', 'floor']) expect(mesh(name), name).toBeUndefined();
  viz.tint('steel', 0x00ff00, 1);
  expect(mesh('steel')!.material.color.getHex()).toBe(0x00ff00);
  expect(mesh('steel2')!.material.color.getHex()).toBe(0xb9c1cf);
});

/** Ends of every drawn piece of a tendon. */
function pieces(mesh: InstancedMesh): [Vector3, Vector3][] {
  const m = new Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, m);
    return [new Vector3(0, 0, 0).applyMatrix4(m), new Vector3(0, 0, 1).applyMatrix4(m)];
  });
}
const tendons = (viz: Viz) => viz.scene.root.children.filter((o): o is InstancedMesh => o instanceof InstancedMesh);

describe('tendons', () => {
  test('run from site to site, bend around geoms and skip the gap at a pulley', () => {
    const { sim, viz } = make(bench(`<worldbody>
        <geom name="drum" type="cylinder" size=".1 .1" pos="0 0 1" euler="90 0 0"/><site name="side" pos="0 0 1.3"/>
        <site name="a" pos="-.3 0 .8"/><body name="b" pos=".3 0 1.3"><joint type="slide" axis="0 0 1"/><geom size=".01" mass="1"/><site name="b"/></body>
        <site name="c" pos="0 1 1"/><site name="d" pos="0 1 2"/><site name="e" pos="1 1 1"/><site name="f" pos="1 1 1.5"/>
      </worldbody>
      <tendon>
        <spatial name="belt" width=".007"><site site="a"/><geom geom="drum" sidesite="side"/><site site="b"/></spatial>
        <spatial name="split"><site site="c"/><site site="d"/><pulley divisor="2"/><site site="e"/><site site="f"/></spatial>
        <fixed name="sum"><joint joint="j" coef="1"/></fixed>
      </tendon>
      <worldbody><body><joint name="j"/><geom size=".01" mass="1" pos="0 0 3"/></body></worldbody>`));
    show(viz);
    const [belt, split, ...rest] = tendons(viz).filter((m) => m.count !== 48); // not the puffs
    expect(rest).toEqual([]);
    const at = (name: string) => sim.site(name).pos.clone();
    const path = pieces(belt);
    expect(path.length).toBe(3);
    near(path[0][0], at('a'));
    near(path[2][1], at('b'));
    near(path[0][1], path[1][0]);
    near(path[1][1], path[2][0]);
    const drum = sim.geom('drum').pos;
    for (const p of path[1]) expect(Math.hypot(p.x - drum.x, p.z - drum.z)).toBeCloseTo(0.1, 6);
    expect(path[1][0].z).toBeGreaterThan(1);
    const drawn = path.reduce((sum, [p, q]) => sum + p.distanceTo(q), 0);
    expect(drawn).toBeLessThan(sim.tendon('belt').length);
    expect(drawn).toBeGreaterThan(sim.tendon('belt').length * 0.95);
    expect(pieces(split).map(([p, q]) => [p, q].map((v) => v.toArray()))).toEqual([[at('c').toArray(), at('d').toArray()], [at('e').toArray(), at('f').toArray()]]);
    // The other end moves up: the path leaves the drum and becomes one straight piece.
    sim.site('b');
    sim.data.qpos[0] = 3;
    sim.forward();
    show(viz);
    const moved = pieces(belt);
    near(moved.at(-1)![1], at('b'));
  });
});

describe('soft bodies', () => {
  const soft = bench(`<worldbody>
    <flexcomp name="cloth" type="grid" dim="2" count="5 4 1" spacing=".1 .1 .1" pos="0 0 1" radius=".005" mass=".1"><contact selfcollide="none"/></flexcomp>
    <flexcomp name="jelly" type="grid" dim="3" count="3 4 5" spacing=".1 .1 .1" pos="2 0 1" radius=".005" mass="1"><contact selfcollide="none"/><edge equality="true"/></flexcomp>
  </worldbody>`, { floor: false });
  const meshes = (viz: Viz) => viz.scene.root.children.filter((o): o is Mesh => o instanceof Mesh && !(o instanceof InstancedMesh));

  test('cloth and jelly follow their vertices with the right outside', () => {
    const { sim, viz } = make(soft);
    sim.data.qvel.set([0.5, 0, 0]);
    for (let i = 0; i < 100; i++) sim.step();
    show(viz);
    const [cloth, jelly] = meshes(viz);
    const all = [cloth, jelly].flatMap((m) => [...(m.geometry.attributes.position.array as Float32Array)]);
    expect(all.length).toBe(3 * (5 * 4 + 3 * 4 * 5));
    all.forEach((v, i) => expect(v).toBeCloseTo(sim.data.flexvert_xpos[i], 6));
    expect(area(cloth.geometry)).toBeCloseTo(0.4 * 0.3, 2);
    expect(area(jelly.geometry)).toBeCloseTo(2 * (0.2 * 0.3 + 0.2 * 0.4 + 0.3 * 0.4), 2);
    expect(volume(jelly.geometry), 'negative means inside out').toBeCloseTo(0.2 * 0.3 * 0.4, 3);
  });
});

function corners(g: BufferGeometry, visit: (a: Vector3, b: Vector3, c: Vector3) => number): number {
  const p = g.attributes.position, index = g.index!;
  let sum = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, index.getX(i + k)));
    sum += visit(a, b, c);
  }
  return sum;
}
const area = (g: BufferGeometry) => corners(g, (a, b, c) => b.sub(a).cross(c.sub(a)).length() / 2);
const volume = (g: BufferGeometry) => corners(g, (a, b, c) => a.dot(b.cross(c)) / 6);

describe('support patch', () => {
  const foot = { owns: (geom: number) => geom === 1 } as unknown as BodyRef, up = new Vector3(0, 0, 1);
  function patch(points: [number, number][], com: [number, number]): { ok: boolean; margin: number; hull: Vector3[] } {
    const contacts = points.map(([x, y]) => ({ geom1: 0, geom2: 1, pos: new Vector3(x, y, 0), normal: up }) as Contact);
    contacts.push({ geom1: 0, geom2: 2, pos: new Vector3(50, 50, 0), normal: up } as Contact); // not a foot
    contacts.push({ geom1: 1, geom2: 2, pos: new Vector3(9, 9, 1), normal: up } as Contact); // a load on the foot
    contacts.push({ geom1: 1, geom2: 1, pos: new Vector3(9, 9, 1), normal: up } as Contact); // inside the foot
    const p = new SupportPatch();
    const ok = p.update({ contacts } as unknown as Sim, [foot], { x: com[0], y: com[1], z: 1 });
    const n = p.object.geometry.drawRange.count ? p.object.geometry.drawRange.count / 3 + 2 : 0;
    const position = p.object.geometry.attributes.position;
    return { ok, margin: p.margin, hull: Array.from({ length: n }, (_, i) => new Vector3().fromBufferAttribute(position, i).setZ(0)) };
  }

  test('is the outline of the feet, and measures the distance to its edge', () => {
    const square: [number, number][] = [[0, 0], [1, 1], [0.5, 0.5], [1, 0], [0, 1], [0.5, 0], [1, 1]];
    const { ok, margin, hull } = patch(square, [0.3, 0.6]);
    expect(ok).toBe(true);
    expect(margin).toBeCloseTo(0.3, 9);
    expect(hull.map((v) => [v.x, v.y])).toEqual([[0, 0], [1, 0], [1, 1], [0, 1]]);
    expect(patch(square, [1.2, 0.5])).toMatchObject({ ok: false, margin: expect.closeTo(-0.2, 9) });
  });

  test('is nothing with fewer than three separate points', () => {
    for (const points of [[], [[0, 0]], [[0, 0], [1, 1]], [[0, 0], [1, 1], [2, 2]], [[1, 1], [1, 1], [1, 1]]] as [number, number][][]) {
      expect(patch(points, [0, 0])).toMatchObject({ ok: false, margin: -Infinity, hull: [] });
    }
  });

  test('copes with the noisy straight edges of flat feet and with random points', () => {
    const rng = new Rng(3);
    // The middle of the left edge sticks out by a rounding error.
    expect(patch([[0, 0.5], [1e-17, 0], [1e-17, 1], [1, 0], [1, 1]], [0.5, 0.5]).margin).toBeCloseTo(0.5, 9);
    for (let round = 0; round < 300; round++) {
      const grid = round % 2 === 0;
      const points = Array.from({ length: 3 + rng.int(28) }, (): [number, number] =>
        (grid ? [rng.int(4) * 0.05 + rng.gauss(0, 1e-12), rng.int(3) * 0.05 + rng.gauss(0, 1e-12)] : [rng.next(), rng.next()]));
      const { hull } = patch(points, [0, 0]);
      hull.forEach((a, i) => {
        const b = hull[(i + 1) % hull.length], c = hull[(i + 2) % hull.length];
        expect((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), 'turns left at every corner').toBeGreaterThan(0);
        for (const [x, y] of points) {
          expect(((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) / a.distanceTo(b), 'every point is inside').toBeGreaterThan(-1e-6);
        }
      });
    }
  });
});

describe('visual helpers', () => {
  const xml = bench(`<worldbody><body name="box" pos="0 0 .1"><freejoint/><geom name="box" type="box" size=".1 .1 .1" mass="1"/>
    <body name="lid" pos="0 0 .15" euler="0 0 30"><joint type="hinge" axis="1 0 0"/><geom type="box" size=".05 .02 .02" pos=".1 0 0" mass=".1"/></body></body></worldbody>`);
  const boxOf = (o: Object3D) => new Box3().setFromObject(o, true);

  test('an arrow ends where the vector ends, with its number at the tip', () => {
    const { viz } = make(xml);
    const arrow = viz.arrow('force', { scale: 0.01, unit: 'N', digits: 1 });
    expect(arrow.label!.visible, 'no empty label before the first use').toBe(false);
    arrow.set({ x: 1, y: 2, z: 3 }, { x: 0, y: 50, z: 0 });
    show(viz);
    const { min, max } = boxOf(arrow.object);
    expect([min.y, max.y]).toEqual([expect.closeTo(2, 6), expect.closeTo(2.5, 6)]);
    expect(arrow.label!.text).toBe('50.0 N');
    expect(arrow.label!.pos.y).toBeCloseTo(2.55, 6);
    arrow.set({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0.001 });
    expect([arrow.visible, arrow.label!.visible]).toEqual([false, false]);
    arrow.set({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -30 });
    show(viz);
    expect(boxOf(arrow.object).min.z).toBeCloseTo(-0.3, 6);
    arrow.visible = false;
    expect(arrow.label!.visible).toBe(false);
  });

  test('lines and springs reach both ends', () => {
    const { viz } = make(xml);
    const a = new Vector3(0.1, 0.2, 0.3), b = new Vector3(-0.4, 0.2, 0.9);
    const line = viz.line('signal', { measure: true, width: 0.001 }), spring = viz.spring();
    expect(line.label!.visible).toBe(false);
    for (const o of [line, spring]) o.set(a, b);
    show(viz);
    for (const o of [line, spring]) {
      const { min, max } = boxOf(o.object);
      near(min, new Vector3(-0.4, 0.2, 0.3), 0.03);
      near(max, new Vector3(0.1, 0.2, 0.9), 0.03);
    }
    expect(line.label!.text).toBe(`${a.distanceTo(b).toFixed(2)} m`);
  });

  test('a twist turns the right way round its axis', () => {
    const { viz } = make(xml);
    const twist = viz.twist('torque', { full: 10, radius: 0.1 });
    const rng = new Rng(8);
    for (let i = 0; i < 20; i++) {
      const axis = new Vector3(rng.gauss(), rng.gauss(), i === 0 ? 50 : rng.gauss()).setLength(2);
      twist.set({ x: 0, y: 0, z: 0 }, axis);
      show(viz);
      const head = twist.object.children[1], tip = new Vector3(0, 1, 0).transformDirection(head.matrixWorld);
      const radius = head.getWorldPosition(new Vector3());
      expect(radius.dot(axis)).toBeCloseTo(0, 6);
      near(tip, axis.clone().cross(radius).normalize(), 1e-6); // the right-hand rule
      if (i > 0 && Math.abs(axis.z) < 1.7) expect(radius.z, 'a short arc sits on top').toBeGreaterThan(0);
    }
    const { drawRange, index } = (twist.object.children[0] as Mesh).geometry;
    expect(drawRange.count / index!.count).toBeCloseTo(0.2, 6);
  });

  test('zones contain what they show', () => {
    const { viz } = make(xml);
    const at = { x: 1, y: 0, z: 0 };
    const box = viz.zone('box', { x: 0.1, y: 0.2, z: 0.3 }, at), ball = viz.zone('ball', { x: 0.2, y: 0, z: 0 }, at), disc = viz.zone('disc', { x: 0.2, y: 0, z: 0.1 }, at);
    show(viz);
    const rng = new Rng(1), p = new Vector3();
    const outer = [box, ball, disc].map((z) => boxOf(z.object).expandByScalar(1e-6));
    const inside = [0, 0, 0];
    for (let i = 0; i < 4000; i++) {
      p.set(1 + rng.range(-0.4, 0.4), rng.range(-0.4, 0.4), rng.range(-0.4, 0.4));
      [box, ball, disc].forEach((z, k) => {
        if (!z.contains(p)) return;
        inside[k]++;
        expect(outer[k].containsPoint(p)).toBe(true);
      });
    }
    const share = (volume: number) => (volume / 0.8 ** 3) * 4000;
    [8 * 0.1 * 0.2 * 0.3, (4 / 3) * Math.PI * 0.2 ** 3, Math.PI * 0.2 ** 2 * 0.2].forEach((volume, k) => expect(inside[k] / share(volume)).toBeCloseTo(1, 0));
    expect(ball.uniforms.halfZ.value, 'fill needs a height').toBe(0.2);
  });

  test('zones share one shader program, not their fill', () => {
    const { viz } = make(xml);
    const at = { x: 0, y: 0, z: 0 }, zones = [viz.zone('box', { x: 0.1, y: 0.2, z: 0.3 }, at), viz.zone('ball', { x: 0.2, y: 0, z: 0 }, at)];
    const shaders = zones.map(({ object: { material } }) => {
      const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' } as Parameters<Material['onBeforeCompile']>[0];
      material.onBeforeCompile(shader, undefined as never);
      return { ...shader, key: material.customProgramCacheKey() };
    });
    expect(shaders[0].key).toBe(shaders[1].key);
    expect(shaders[0].fragmentShader).toBe(shaders[1].fragmentShader);
    zones[0].fill = 0.7;
    expect(shaders.map((s) => s.uniforms.fill.value)).toEqual([0.7, 0]);
  });

  test('contact arrows push the given body, whichever geom comes first', () => {
    const { sim, viz } = make(xml);
    viz.contacts({ scale: 0.01, bodies: [sim.body('box')] });
    for (let i = 0; i < 300; i++) sim.step();
    show(viz);
    const arrows = viz.root.children.filter((o) => o.visible && o.children.length === 2 && o !== viz.scene.root);
    expect(arrows.length).toBe(sim.contacts.length);
    for (const o of arrows) expect(new Vector3(0, 0, 1).applyQuaternion(o.quaternion).z).toBeGreaterThan(0.9);
  });

  test('a ghost is an exact copy that can be posed', () => {
    const { sim, viz } = make(xml);
    sim.data.qpos.set([0.3, 0.2, 0.5, 0.8, 0.6, 0, 0, 0.7]);
    sim.forward();
    const ghost = viz.ghost(sim.body('box'));
    show(viz);
    const real = sim.model.geom_bodyid.reduce<Object3D[]>((list, body, id) => (body > 0 ? [...list, viz.scene.meshes[id]!] : list), []);
    ghost.children.forEach((copy, i) => near(copy.getWorldPosition(new Vector3()), real[i].getWorldPosition(new Vector3())));
    expect(ghost.children.length).toBe(2);
    expect(((ghost.children[0] as Mesh).material as { color: Color } & Material).color.getHex()).toBe(QUANTITY.goal);
  });

  test('a puff swells near its nozzle, then is gone', () => {
    const { viz } = make(xml);
    const at = { x: 0.2, y: 0, z: 1 }, m = new Matrix4(), pos = new Vector3(), size = new Vector3();
    const mesh = viz.root.children.find((o): o is InstancedMesh => o instanceof InstancedMesh)!;
    viz.puff(at, { x: -1, y: 0, z: 0 }, { count: 60, size: 0.03 }); // more than the pool holds
    const after = (dt: number) => {
      viz.tick(dt);
      viz.sync();
      let biggest = 0, far = 0;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        biggest = Math.max(biggest, size.setFromMatrixScale(m).x);
        if (size.x > 0) far = Math.max(far, pos.setFromMatrixPosition(m).distanceTo(at));
      }
      return { biggest, far };
    };
    const young = after(0.02), grown = after(0.4);
    expect(grown.biggest).toBeGreaterThan(1.5 * young.biggest);
    expect(grown.far).toBeLessThan(0.25);
    expect(after(0.5).biggest).toBe(0);
  });

  test('pop-ups rise and disappear', () => {
    const { viz } = make(xml);
    viz.pop('+1 J', { x: 0, y: 0, z: 1 });
    viz.tick(0.5);
    viz.sync();
    expect(viz.labels[0].pos.z).toBeCloseTo(1.06, 6);
    viz.tick(0.7);
    viz.sync();
    expect(viz.labels).toEqual([]);
  });

  test('dispose frees every geometry, material, texture and instance buffer that was ever shown', () => {
    const { sim, viz } = make(xml);
    const alive = new Set<object>();
    const textures = [new DataTexture(new Uint8Array(4), 1, 1), new DataTexture(new Uint8Array(4), 1, 1)];
    const watch = () => viz.root.traverse((o) => {
      const { geometry, material } = o as Mesh;
      for (const thing of [geometry, material as Material, o instanceof InstancedMesh ? o : undefined, ...textures]) {
        if (!thing || alive.has(thing)) continue;
        alive.add(thing);
        (thing as Material).addEventListener('dispose', () => alive.delete(thing));
      }
    });
    watch();
    viz.arrow('force', { scale: 1 });
    viz.twist('torque', { full: 1 });
    viz.trail('velocity');
    viz.zone('ball', { x: 1, y: 1, z: 1 }, { x: 0, y: 0, z: 0 });
    viz.line('signal');
    viz.spring();
    viz.com();
    viz.support();
    viz.face(sim.body('box'), { x: 0, y: 0, z: 0 });
    viz.ghost(sim.body('box'));
    viz.contacts({ scale: 1 });
    viz.tint('box', 0xff0000);
    viz.add(new Mesh(new BufferGeometry(), new MeshBasicMaterial({ map: textures[0] })));
    viz.add(new Mesh(new BufferGeometry(), new ShaderMaterial({ uniforms: { heat: { value: textures[1] } } })));
    for (const id of viz.scene.geomsOf(sim.body('lid').id)) sim.nameOf('GEOM', id);
    show(viz);
    watch();
    expect(alive.size).toBeGreaterThan(20);
    viz.dispose();
    expect(alive.size).toBe(0);
  });
});
