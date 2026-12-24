import { bench, defineChallenge, v } from '@kit';
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import { MATERIALS } from '../../viz/palette.ts';
import { ellipsoid } from '../../viz/shapes.ts';
import { HAND_SETUP, hoist, Hoist } from './l8b-fingers-hands.ts';

const n = (x: number) => String(Math.round(x * 1e5) / 1e5);

/** The bag: columns of coffee grains in rings around the middle, [columns, radius, how much higher the ring hangs]. */
const RINGS = [[1, 0, 0], [6, 0.0175, 0.001], [12, 0.035, 0.004], [18, 0.052, 0.011]] as const;
const COLUMNS = RINGS.flatMap(([count, r, up], ring) => Array.from({ length: count }, (_, i) => {
  const a = 2 * Math.PI * (i + (ring % 2) * 0.5) / count;
  return { x: r * Math.cos(a), y: r * Math.sin(a), up };
}));
const GRAIN = 0.0088, LOW = -0.112; // m: radius of a column, and its lowest tip below the flange
const LOOSE = { stiffness: 14, damping: 0.8 }, LOCKED = { stiffness: 2600, damping: 14 }; // N/m and Ns/m of a column
const BEAN = [0.0068, 0.006, 0.0092] as const; // m: half sizes of the three grains drawn in each column
const PRESS = 110; // N/m: outside air presses a column towards its neighbours that were pushed up by a thing
/** For each column: the columns next to it, and the direction to them. */
const NEAR = COLUMNS.map((a) => COLUMNS.flatMap((b, i) => {
  const x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y);
  return d > 0 && d < 0.024 ? [{ i, x: x / d, y: y / d }] : [];
}));

/** Things to grab, each as geoms around its middle: round one is one odd thing, round two a set of three. */
const SETS = [
  [{ name: 'tap', x: 0, y: 0, high: 0.012, material: 'brass', geoms: [
    'type="cylinder" size=".010 .012" mass=".05"', 'type="capsule" size=".007" fromto="-.026 0 .012 .026 0 .012" mass=".04"',
    'type="capsule" size=".007" fromto="0 -.026 .012 0 .026 .012" mass=".04"', 'type="sphere" size=".009" pos="0 0 .02" mass=".02"'] }],
  [
    { name: 'bolt', x: -0.027, y: -0.012, high: 0.018, material: 'steel', geoms: ['type="cylinder" size=".012 .005" pos="0 0 -.013" mass=".03"', 'type="capsule" size=".006" fromto="0 0 -.01 0 0 .014" mass=".02"'] },
    { name: 'die', x: 0.024, y: -0.018, high: 0.011, material: 'shell', geoms: ['type="box" size=".011 .011 .011" mass=".03"'] },
    { name: 'marble', x: 0.004, y: 0.027, high: 0.013, material: 'sky', geoms: ['type="sphere" size=".013" mass=".03"'] },
  ],
] as const;
const FROM = -0.15, TO = 0.15, TABLE = 0.04; // m: plates left and right, and their height
const X = [-0.2, 0.2] as const, Z = [TABLE - LOW - 0.014, 0.31] as const, HOME = [FROM, 0.29] as const;

export default defineChallenge({
  hook: 'A bag of coffee grains, and not a single finger.',
  goal: 'Move the tap handle, then all three things in one grab. A miss costs one.',
  why: 'Without air the grains jam and turn hard. One simple bag then fits a tool, a bolt or a whole set.',
  simplified: 'The bag is 37 columns of grains on springs. Pumping out the air stiffens them and presses them onto what they surround.',
  hints: [
    'A hard bag cannot change its shape. Which must come first?',
    'Press the soft bag far down over the thing, then pump the air out and lift.',
    'To let go, stop the pump just above the green plate.',
  ],
  camera: { from: [0, -0.78, 0.42], look: [0, 0, 0.15] },
  mat: { size: [0.66, 0.36] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [HOME[0], -0.05, HOME[1]], x: X, z: Z, knob: false, geoms: ['wrist', 'stem', 'cup'] },
    pump: { type: 'toggle', label: 'Pump air out', key: 'Space' },
  },
  mjcf: () => {
    const bag = {
      body: `
        <geom name="cup" class="look" type="cylinder" size=".064 .024" pos="0 0 -.024" material="graphite"/>
        <geom class="look" type="cylinder" size=".067 .005" pos="0 0 -.047" material="steel"/>
        ${COLUMNS.map(({ x, y, up }, i) => `
        <body name="grain_${i}" pos="${n(x)} ${n(y)} ${n(LOW + up + GRAIN)}" gravcomp="1">
          ${(['x', 'y', 'z'] as const).map((axis) => `<joint name="${axis}_${i}" type="slide" axis="${axis === 'x' ? '1 0 0' : axis === 'y' ? '0 1 0' : '0 0 1'}" range="${axis === 'z' ? '-.012 .055' : '-.016 .016'}" stiffness="${LOOSE.stiffness}" damping="${LOOSE.damping}" armature=".02"/>`).join('')}
          <geom name="grain_${i}" class="pad" type="capsule" size="${GRAIN}" fromto="0 0 0 0 0 .045" mass=".004" group="3" contype="2" conaffinity="1"/>
          ${[0, 1, 2].map((k) => `<geom name="bean_${i}_${k}" class="look" group="3" type="ellipsoid" size="${BEAN.join(' ')}" euler="${(i * 67 + k * 40) % 180} ${(i * 31 + k * 73) % 180} 0" pos="${n(0.002 * Math.cos(i + 2 * k))} ${n(0.002 * Math.sin(i + 2 * k))} ${n(0.002 + 0.016 * k)}" mass=".0003"/>`).join('')}
        </body>`).join('')}`,
      sections: '',
    };
    const crane = hoist(bag, { x: X, z: Z, at: HOME, beam: 0.4, posts: [-0.28, 0.28] });
    return bench(`${HAND_SETUP}
      <worldbody>${crane.body}
        <geom name="from" type="cylinder" size=".085 ${TABLE / 2}" pos="${FROM} 0 ${TABLE / 2}" material="wood"/>
        <geom name="to" type="cylinder" size=".085 ${TABLE / 2}" pos="${TO} 0 ${TABLE / 2}" material="mint"/>
        ${SETS.flatMap((set, turn) => set.map(({ name, x, y, high, material, geoms }) => `
        <body name="${name}" pos="${turn ? x : FROM + x} ${turn ? 0.13 + y : y} ${(turn ? 0 : TABLE) + high + 0.0005}"><freejoint/>
          ${geoms.map((g) => `<geom ${g} material="${material}" friction="1 .01 .002" condim="6" priority="1" solref=".006 1"/>`).join('')}</body>`)).join('')}
      </worldbody>${crane.sections}`, { memory: '8M', timestep: 0.004 });
  },

  start({ sim, controls, viz, hud, tell, sfx }) {
    const crane = new Hoist(sim, HOME, 0.3), hand = sim.body('hand'), { model } = sim;
    const grains = COLUMNS.map((c, i) => ({
      ...c, joints: [sim.joint(`x_${i}`), sim.joint(`y_${i}`), sim.joint(`z_${i}`)],
    }));
    const sets = SETS.map((set) => set.map((t) => ({ ...t, body: sim.body(t.name) })));
    const face = viz.face(hand, v(0, -0.032, 0.026), 0.032);
    const vacuum = hud.gauge({ label: 'Air pumped out', unit: '%', min: 0, max: 100, color: 'signal' });
    const touch = hud.gauge({ label: 'Grains touching', min: 0, max: 40, digits: 0, color: 'force' });
    const zone = viz.zone('disc', v(0.083, 0, 0.022), v(TO, 0, TABLE + 0.022));
    // All grains in one draw call: one by one they cost more than the rest of the scene.
    const beans = COLUMNS.flatMap((_, i) => [0, 1, 2].map((k) => sim.geom(`bean_${i}_${k}`)));
    const coffee = viz.add(new InstancedMesh(ellipsoid(...BEAN), new MeshStandardMaterial(MATERIALS.card), beans.length)), pose = new Matrix4(), one = v(1, 1, 1);
    coffee.instanceMatrix.setUsage(DynamicDrawUsage);
    coffee.castShadow = coffee.receiveShadow = true;
    coffee.frustumCulled = false;
    const skin = new Skin();
    viz.add(skin.mesh);
    const at = v(0, 0, 0);
    const touched = [0, 0]; // grains on each set while it was carried
    let turn = 0, air = 0, locked = false, spots = 0, calm = 0, sad = 0, pressed = false, soft = false, carried = false, lost = 0, missed = false;
    const lay = (): void => {
      for (const { body, x, y, high } of sets[turn]) body.place(at.set(FROM + x, y, TABLE + high + 0.002), still);
      viz.puff(at.set(FROM, 0, TABLE + 0.02), undefined, { count: 8 });
      sfx('pop');
      carried = false;
      lost = 0;
    };
    const back = (): string => (turn === 1 ? ' The tap handle comes back.' : '');
    const still = hand.quat.clone().identity();
    return {
      turn: () => turn,
      spots: () => spots,
      step(dt) {
        const goal = controls.hand.value;
        crane.to(goal.x, goal.z, dt);
        air = Math.max(0, Math.min(1, air + (controls.pump.value ? 3 : -4) * dt));
        // Below a little vacuum the grains flow; above it they stay where they are.
        if (!locked && air > 0.1) {
          locked = true;
          sfx('whoosh', 0.5);
          for (const { joints: [, , z] } of grains) model.qpos_spring[model.jnt_qposadr[z.id]] = z.pos;
        } else if (locked && air < 0.1) {
          locked = false;
          for (const { joints: [, , z] } of grains) model.qpos_spring[model.jnt_qposadr[z.id]] = 0;
        }
        const hard = locked ? air : 0;
        for (let i = 0; i < grains.length; i++) {
          const [x, y, z] = grains[i].joints, near = NEAR[i];
          model.jnt_stiffness[z.id] = LOOSE.stiffness + (LOCKED.stiffness - LOOSE.stiffness) * hard;
          for (let k = 0; k < 3; k++) model.dof_damping[model.jnt_dofadr[grains[i].joints[k].id]] = LOOSE.damping + (LOCKED.damping - LOOSE.damping) * hard;
          if (hard === 0) continue;
          let fx = 0, fy = 0;
          for (let k = 0; k < near.length; k++) {
            const step = Math.max(0, Math.min(0.025, grains[near[k].i].joints[2].pos + COLUMNS[near[k].i].up - z.pos - COLUMNS[i].up) - 0.004);
            fx += near[k].x * step;
            fy += near[k].y * step;
          }
          x.push(PRESS * hard * fx);
          y.push(PRESS * hard * fy);
        }
        sad -= dt;
        spots = 0;
        if (turn === sets.length) return;
        const set = sets[turn], { contacts } = sim;
        for (let k = 0; k < contacts.length; k++) {
          for (let i = 0; i < set.length; i++) {
            const { body } = set[i], c = contacts[k];
            const other = body.owns(c.geom1) ? c.geom2 : body.owns(c.geom2) ? c.geom1 : -1;
            if (other >= 0 && hand.owns(other) && c.normalForce > 0.02) spots++;
          }
        }
        let up = 0, home = 0, down = 0;
        for (let i = 0; i < set.length; i++) {
          const { body, high } = set[i], { pos } = body;
          if (pos.z > TABLE + high + 0.05) up++;
          else if (zone.contains(pos)) home++;
          if (pos.z < TABLE - 0.005 || (pos.z < TABLE + 0.05 && !zone.contains(pos) && Math.abs(pos.x - FROM) > 0.09)) down++;
        }
        if (up === set.length) {
          carried = true;
          missed = false;
          touched[turn] = Math.max(touched[turn], spots);
        }
        const lifted = crane.z > Z[0] + 0.07, clear = spots === 0;
        if (air > 0.9 && !pressed && crane.z < Z[0] + 0.045) {
          pressed = true;
          if (spots === 0) { sad = 2; missed = true; tell(`The bag was already hard. Let the air in, press, then pump.${back()}`); }
        } else if (crane.z > Z[0] + 0.06) pressed = air > 0.9 && up > 0;
        // Pressed down and lifted again, all without the pump.
        if (air > 0.1 || up + home > 0) soft = false;
        else if (spots > 0 && crane.z < Z[0] + 0.03 && Math.abs(crane.x - FROM) < 0.06) soft = true;
        else if (soft && lifted) { soft = false; sad = 2; missed = true; tell(`A soft bag holds nothing. Press down, pump the air out, then lift.${back()}`); }
        calm = clear && home === set.length && carried ? calm + dt : 0;
        // Lost some, or left some behind: the set goes back for another grab.
        lost = clear && lifted && !controls.pump.value && (down > 0 || (home > 0 && home < set.length)) ? lost + dt : 0;
        if (lost > 0.6) {
          sad = 2;
          missed = true;
          tell(turn === 1 ? `All three in one grab: press deep over the middle of the set.${back()}` : 'It fell. Press deeper before you pump.');
          lay();
        } else if (calm > 0.5) {
          missed = false;
          calm = 0;
          sfx('ding');
          viz.pop(turn ? 'All in one grab!' : 'Got it!', zone.pos, 'goal');
          turn++;
          if (turn < sets.length) {
            for (const { body, high } of set) body.place(at.set(0, 0.13, high + 0.001), still);
            lay();
            tell('Now three things. Grab them all at once.');
          }
        }
        if (missed && clear && lifted) { // the tap handle once more, so that guessing gets nowhere
          missed = false;
          if (turn === 1) {
            for (const { body, x, y, high } of sets[1]) body.place(at.set(x, 0.13 + y, high + 0.001), still);
            turn = 0;
            lay();
          }
        }
        zone.fill = turn / 2;
      },
      progress: () => turn / 2,
      live(n) {
        n.m = 0.6; // of coffee grains
        n.p = 8 * air; // N/cm²: what is left of 10 when a pump has done its work
        n.s = n.m * n.p;
        n.n = spots;
        [n.first, n.second] = touched;
      },
      frame() {
        vacuum.set(100 * air);
        touch.set(spots);
        for (let i = 0; i < beans.length; i++) coffee.setMatrixAt(i, pose.compose(beans[i].pos, beans[i].quat, one));
        coffee.instanceMatrix.needsUpdate = true;
        skin.update(hand, grains, air);
        face.mood = turn === 2 ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Hard first: a hard bag cannot mould around the handle.');
    yield s.set('pump', true, 0.6);
    yield s.set('hand', [FROM, 0, Z[0] + 0.03], 1.1);
    yield s.wait(0.3);
    yield s.set('hand', [FROM, 0, 0.27], 0.8);
    for (let i = 0; i < 2; i++) {
      s.say(i ? 'The soft bag flows around all three.' : 'Soft first: press down, and the grains flow around it.');
      yield s.set('pump', false, 0.4);
      yield s.set('hand', [FROM, 0, 0.27], 0.8);
      yield s.set('hand', [FROM, 0, Z[0]], 1.2);
      yield s.wait(0.5);
      if (i === 0) s.say('Now pump: the grains jam and squeeze.');
      yield s.set('pump', true, 0.7);
      yield s.set('hand', [FROM, 0, 0.28], 1);
      yield s.set('hand', [TO, 0, 0.28], 1.3);
      yield s.set('hand', [TO, 0, Z[0] + 0.012], 1);
      yield s.set('pump', false, 0.6);
      yield s.set('hand', [TO, 0, 0.28], 0.8);
      yield s.wait(0.8);
    }
    yield s.wait(0.5);
  },
});

/** The rubber around the grains: rings of points that lie on the outermost columns. Drawing only. */
class Skin {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private static readonly SIDES = 36;
  /** Radius, height above the lowest tip, and how much the grains move it. */
  private static readonly PROFILE = [[0.066, 0.064, 0], [0.069, 0.048, 0.3], [0.067, 0.027, 0.8], [0.0625, 0.013, 1], [0.052, 0.0045, 1], [0.035, -0.0015, 1], [0.0175, -0.0025, 1], [0, -0.003, 1]] as const;
  /** For each point, the grains that move it and how much. */
  private readonly pulls: { c: number; w: number }[][] = [];
  constructor() {
    const { SIDES, PROFILE } = Skin, index: number[] = [];
    for (let r = 0; r < PROFILE.length - 1; r++) {
      for (let i = 0; i < SIDES; i++) {
        const a = r * SIDES + i, b = r * SIDES + (i + 1) % SIDES;
        index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
      }
    }
    const points = PROFILE.length * SIDES;
    for (let p = 0; p < points; p++) {
      const [r] = PROFILE[Math.floor(p / SIDES)], a = 2 * Math.PI * (p % SIDES) / SIDES;
      const near = COLUMNS.map(({ x, y }) => Math.exp(-((Math.hypot(r * Math.cos(a) - x, r * Math.sin(a) - y) / 0.011) ** 2)));
      const sum = near.reduce((total, w) => total + w);
      this.pulls.push(near.map((w, c) => ({ c, w: w / sum })).filter(({ w }) => w >= 0.01));
    }
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(3 * points), 3));
    geometry.setIndex(index);
    this.mesh = new Mesh(geometry, new MeshStandardMaterial({ color: 0xe8b4b8, transparent: true, opacity: 0.36, roughness: 0.4, side: DoubleSide, depthWrite: false }));
    this.mesh.frustumCulled = false;
  }
  update(hand: { pos: { x: number; y: number; z: number } }, grains: readonly { joints: readonly { pos: number }[] }[], air: number): void {
    const { SIDES, PROFILE } = Skin, { pos } = hand, xyz = this.mesh.geometry.attributes.position;
    for (let p = 0; p < xyz.count; p++) {
      const [r, high, follow] = PROFILE[Math.floor(p / SIDES)], a = 2 * Math.PI * (p % SIDES) / SIDES;
      const pulls = this.pulls[p];
      let dx = 0, dy = 0, dz = 0;
      for (let k = 0; k < pulls.length; k++) {
        const { c, w } = pulls[k], { joints } = grains[c];
        dx += w * joints[0].pos;
        dy += w * joints[1].pos;
        dz += w * joints[2].pos;
      }
      const tight = r - 0.003 * air * follow; // the rubber sucks itself onto the grains
      xyz.setXYZ(p, pos.x + tight * Math.cos(a) + dx * follow, pos.y + tight * Math.sin(a) + dy * follow, pos.z + LOW + high + dz * follow);
    }
    xyz.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}
