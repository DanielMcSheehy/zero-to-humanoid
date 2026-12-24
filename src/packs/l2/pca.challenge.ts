import { CircleGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Path } from './l2-signals-path.ts';

const COUNT = 96; // points in the cloud
const Y = 0.14, Z = 0.58, GLASS = 0.27; // the globe
const PAPER = 0.006; // height of the paper
const RAD = Math.PI / 180;
/** The same noise every time: -1 to 1. */
const noise = (i: number) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return 2 * (s - Math.floor(s)) - 1; };

/** Outlines of the hidden pictures, long side along x. */
const FISH: [number, number][] = [];
for (let i = 0; i <= 20; i++) {
  const a = (-155 + i * 15.5) * RAD;
  FISH.push([0.05 + 0.17 * Math.cos(a), 0.125 * Math.sin(a)]);
}
FISH.push([-0.23, 0.15], [-0.18, 0], [-0.23, -0.15], FISH[0]);
const ROCKET: [number, number][] = [
  [0.27, 0], [0.17, 0.07], [-0.06, 0.07], [-0.2, 0.17], [-0.2, 0.06], [-0.16, 0.05], [-0.25, 0], [-0.16, -0.05], [-0.2, -0.06], [-0.2, -0.17], [-0.06, -0.07], [0.17, -0.07], [0.27, 0],
].map(([x, y]) => [x * 0.84, y * 0.84]);

/** Points at equal distances along an outline, with their middle at zero and a little spread in depth. */
function cloud(outline: [number, number][], seed: number): Vector3[] {
  const long = outline.slice(1).map(([x, y], i) => Math.hypot(x - outline[i][0], y - outline[i][1]));
  const all = long.reduce((a, b) => a + b), points: Vector3[] = [];
  for (let k = 0; k < COUNT; k++) {
    let s = (k / COUNT) * all, i = 0;
    while (s > long[i]) s -= long[i++];
    const [ax, ay] = outline[i], [bx, by] = outline[i + 1], t = s / long[i], n = seed + 3 * k;
    points.push(new Vector3(ax + (bx - ax) * t + 0.004 * noise(n), ay + (by - ay) * t + 0.004 * noise(n + 1), 0.035 * noise(n + 2)));
  }
  const middle = points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(COUNT);
  return points.map((p) => p.sub(middle));
}

/** Each cloud is laid into the globe at a slant: these three angles bring it flat over the paper. */
const ROUNDS = [
  { points: cloud(FISH, 0), yaw: 48, tilt: -38, roll: -55, name: 'A fish!' },
  { points: cloud(ROCKET, 500), yaw: -35, tilt: 42, roll: 50, name: 'A rocket!' },
].map(({ points, yaw, tilt, roll, name }) => {
  const turn = (x: number, y: number, z: number, a: number) => new Quaternion().setFromAxisAngle(new Vector3(x, y, z), a * RAD);
  const back = turn(1, 0, 0, roll).multiply(turn(0, 1, 0, tilt)).multiply(turn(0, 0, 1, yaw)).invert();
  const sums = points.reduce((s, p) => s.add(new Vector3(p.x * p.x, p.y * p.y, p.z * p.z)), new Vector3());
  const total = sums.x + sums.y + sums.z;
  return { points: points.map((p) => p.applyQuaternion(back)), yaw, tilt, roll, name, first: (100 * sums.x) / total, lost: (100 * sums.z) / total };
});
// Percent of the spread that may be missed. The first direction is locked as soon as it is close, and what it misses cannot be found
// again by rolling: the second one needs more.
const SLACK = 1.2, SLACK_2 = 3;

export default defineChallenge({
  hook: 'There is a flat picture inside this cloud of points.',
  goal: 'Turn the cloud so that its shadow is as wide as can be. Find both pictures.',
  why: 'A robot has hundreds of readings per moment. PCA keeps the few directions that carry the news.',
  hints: [
    'First make the shadow as long as you can along the ruler: Turn a bit, Tilt a bit, repeat.',
    'The long direction then stays locked. Roll around it until nothing is lost in the shadow.',
    'Try big moves first, then small ones. Every time the number gets worse, go back.',
  ],
  camera: { from: [-0.05, -1.74, 1.7], look: [-0.05, 0.08, 0.22] },
  mat: { size: [1.4, 0.9] },
  controls: {
    turn: { type: 'slider', label: 'Turn', min: -180, max: 180, value: 0, step: 1, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    tilt: { type: 'slider', label: 'Tilt', min: -180, max: 180, value: 0, step: 1, unit: '°', keys: ['ArrowDown', 'ArrowUp'] },
    roll: { type: 'slider', label: 'Roll', min: -180, max: 180, value: 0, step: 1, unit: '°', keys: ['KeyA', 'KeyD'] },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="box" size=".4 .25 .003" pos="0 ${Y} .003" material="shell"/>
      <geom type="box" size=".4 .018 .006" pos="0 ${Y - 0.29} .006" material="wood"/>
      ${Array.from({ length: 17 }, (_, i) => `<geom type="box" size=".0012 ${i % 4 ? 0.006 : 0.012} .001" pos="${(i - 8) * 0.05} ${Y - 0.281} .012" material="graphite"/>`).join('')}
      <geom type="box" size=".05 .07 .012" pos="-.52 ${Y} .012" material="graphite"/><geom type="box" size=".05 .07 .012" pos=".52 ${Y} .012" material="graphite"/>
      <geom type="cylinder" size=".016 .26" pos="-.52 ${Y} .28" material="steel"/><geom type="cylinder" size=".016 .28" pos=".52 ${Y} .3" material="steel"/>
      <body name="robot" pos=".52 ${Y} ${Z}">
        <geom type="box" size=".075 .055 .06" material="sky"/><geom type="capsule" size=".005" fromto="0 0 .06 0 0 .1" material="steel"/><geom type="sphere" size=".012" pos="0 0 .105" material="rose"/>
      </body>
      <geom type="cylinder" size=".035 .04" pos="-.52 ${Y} ${Z}" euler="0 90 0" material="graphite"/>
      <body name="roll" pos="0 ${Y} ${Z}">
        <joint name="roll" axis="1 0 0" armature=".02"/>
        <geom type="cylinder" size=".01 .1" pos="-.37 0 0" euler="0 90 0" mass=".05" material="steel"/><geom type="cylinder" size=".01 .1" pos=".37 0 0" euler="0 90 0" mass=".05" material="steel"/>
        <body name="tilt"><joint name="tilt" axis="0 1 0" armature=".02"/><geom type="sphere" size=".002" mass=".01"/>
          <body name="cloud"><joint name="turn" axis="0 0 1" armature=".02"/>
            <geom name="glass" type="sphere" size="${GLASS}" mass=".3" material="glass"/>
            ${ROUNDS[0].points.map((p, i) => `<geom name="p${i}" type="sphere" size=".0085" mass=".004" pos="${p.x} ${p.y} ${p.z}" material="graphite"/>`).join('')}
          </body>
        </body>
      </body>
    </worldbody>
    <actuator>${['turn', 'tilt', 'roll'].map((j) => `<position name="${j}" joint="${j}" kp="12" dampratio="1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const motors = [sim.actuator('turn'), sim.actuator('tilt'), sim.actuator('roll')];
    const cloudBody = sim.body('cloud'), first = sim.geom('p0').id;
    const face = viz.face(sim.body('robot'), v(0, -0.058, 0), 0.055);
    // The straight-down shadow is drawn on the paper; the slanted one of the lamp would only confuse.
    for (const mesh of viz.scene.meshes.slice(first - 1, first + COUNT)) if (mesh) mesh.castShadow = false;
    const dots = viz.add(new InstancedMesh(new CircleGeometry(0.0085, 14), new MeshBasicMaterial({ color: QUANTITY.signal }), COUNT));
    dots.frustumCulled = false;
    const drawing = viz.add(new Path(COUNT, 0.004, QUANTITY.goal));
    const wide = viz.line('signal', { width: 0.008 }), deep = viz.line('signal', { width: 0.008 });
    const along = hud.gauge({ label: 'Along the ruler', unit: '%', min: 0, max: 100, color: 'signal', digits: 0 });
    const lost = hud.gauge({ label: 'Lost in the shadow', unit: '%', min: 0, max: 100, color: 'danger', digits: 0 });
    const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), a = v(0, 0, 0), b = v(0, 0, 0), spot = v(0, Y, 0.27);
    const meter = hold(1.2), world = Array.from({ length: COUNT }, () => new Vector3());
    const kept = [0, 0]; // share of the spread that each picture kept, for the lesson
    let round = 0, stage = 0, rest = 0, full = 0, x2 = 0, y2 = 0, z2 = 0, blend = 1, drawn = false;
    controls.roll.enabled = false;
    return {
      stage: () => 2 * round + stage,
      ready: () => rest <= 0,
      step(dt) {
        motors[0].ctrl = controls.turn.value * RAD;
        motors[1].ctrl = controls.tilt.value * RAD;
        motors[2].ctrl = controls.roll.value * RAD;
        rest -= dt;
        // The points of the solved cloud flow into the next one.
        const { points } = ROUNDS[round];
        if (blend < 1 && rest < 1) {
          drawn = false;
          blend = Math.min(1, blend + dt);
          const { geom_pos } = sim.model, k = blend * blend * (3 - 2 * blend), from = ROUNDS[round - 1].points;
          for (let i = 0; i < COUNT; i++) {
            p.copy(from[i]).lerp(points[i], k);
            const at = 3 * (first + i);
            geom_pos[at] = p.x;
            geom_pos[at + 1] = p.y;
            geom_pos[at + 2] = p.z;
          }
        }
        // The variance along the ruler, across it, and straight down, where a shadow shows nothing.
        x2 = y2 = z2 = 0;
        q.copy(cloudBody.quat);
        const { geom_pos } = sim.model;
        for (let i = 0; i < COUNT; i++) {
          const at = 3 * (first + i), w = world[i].set(geom_pos[at], geom_pos[at + 1], geom_pos[at + 2]).applyQuaternion(q);
          x2 += w.x * w.x;
          y2 += w.y * w.y;
          z2 += w.z * w.z;
        }
        const total = x2 + y2 + z2, now = ROUNDS[round];
        const ok = rest <= 0 && stage < 2 && (stage === 0 ? (100 * x2) / total > now.first - SLACK : (100 * z2) / total < now.lost + SLACK_2);
        full = meter(ok);
        if (full === 1) {
          stage++;
          rest = 0.4;
          sfx('ding');
          if (stage === 1) {
            viz.pop('Longest direction found', spot, 'goal');
            tell('That direction is locked. Now roll around it to find the second one.');
          } else {
            drawn = true;
            kept[round] = 1 - z2 / total;
            viz.pop(now.name, spot, 'goal');
            if (round === 0) {
              round = 1;
              stage = 0;
              rest = 2.6;
              blend = 0;
              tell('Two directions were enough. Here comes another cloud.');
            }
          }
        }
        controls.turn.enabled = controls.tilt.enabled = stage === 0 && rest <= 0;
        controls.roll.enabled = stage === 1;
        face.mood = drawn ? 'happy' : ok ? 'happy' : 'calm';
      },
      live(n) {
        const total = x2 + y2 + z2 || 1;
        n.a = x2 / total;
        n.b = y2 / total;
        n.c = z2 / total;
        n.all = n.a + n.b + n.c;
        n.stage = stage;
        n.fish = kept[0];
        n.rocket = kept[1];
      },
      progress: () => (2 * round + stage + (rest > 0 ? 0 : full)) / 4,
      frame() {
        const total = x2 + y2 + z2 || 1;
        along.set((100 * x2) / total);
        lost.set((100 * z2) / total);
        for (let i = 0; i < COUNT; i++) dots.setMatrixAt(i, m.makeTranslation(world[i].x, world[i].y + Y, PAPER + 0.0015));
        dots.instanceMatrix.needsUpdate = true;
        drawing.empty();
        a.z = b.z = PAPER + 0.003;
        for (let i = 0; drawn && i < COUNT; i++) {
          const from = world[i], to = world[(i + 1) % COUNT];
          a.x = from.x;
          a.y = from.y + Y;
          b.x = to.x;
          b.y = to.y + Y;
          drawing.piece(a, b);
        }
        // Bars two standard deviations to each side.
        a.z = b.z = 0.022;
        b.x = 2 * Math.sqrt(x2 / COUNT);
        a.x = -b.x;
        a.y = b.y = Y - 0.29;
        wide.set(a, b);
        a.x = b.x = -0.37;
        b.y = Y + 2 * Math.sqrt(y2 / COUNT);
        a.y = 2 * Y - b.y;
        a.z = b.z = 0.014;
        deep.set(a, b);
      },
    };
  },

  *solution(s) {
    for (let i = 0; i < 2; i++) {
      const { yaw, tilt, roll } = ROUNDS[i];
      yield s.until(() => s.run.ready());
      s.say(i === 0 ? 'Turn until the shadow is longest along the ruler.' : 'A new cloud, the same two steps. First the longest direction.');
      yield s.set('turn', yaw * 1.3, 1.5);
      yield s.set('turn', yaw, 0.6);
      s.say('Tilt as well: it grows a little more. This is the first direction.');
      yield s.set('tilt', tilt, 1.5);
      yield s.until(() => s.run.stage() === 2 * i + 1);
      s.say('Now roll around it, until nothing is lost in the shadow.');
      yield s.wait(0.6);
      yield s.set('roll', roll, 2);
      yield s.until(() => s.run.stage() === 2 * i + 2);
    }
    yield s.wait(0.5);
  },
});
