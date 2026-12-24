import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const N = 9, STEP = 0.09, HALF = ((N - 1) / 2) * STEP; // film: 9 x 9 points
const MIDDLE = 0.52; // height of its centre
const HUB = 1; // points around the middle that are glued to the disc
const PUSH = 66; // N/m: how hard full voltage spreads the film
const LIMIT = 6, FILL = 2.4; // kV before a spark, kV per second at full stick
const REACH = 0.034, EYE = -0.05; // m: size of a target, and its place in front of the film

const id = (i: number, k: number) => k * N + i;
const glued = (i: number, k: number) => Math.max(Math.abs(i - 4), Math.abs(k - 4)) <= HUB;
const edge = (i: number, k: number) => i === 0 || k === 0 || i === N - 1 || k === N - 1;
const at = (i: number) => (i - (N - 1) / 2) * STEP;
const points = Array.from({ length: N * N }, (_, n) => ({ i: n % N, k: Math.floor(n / N) }));
const triangles: [number, number, number][] = [];
for (let k = 0; k < N - 1; k++) {
  for (let i = 0; i < N - 1; i++) {
    const a = id(i, k), b = id(i + 1, k), c = id(i + 1, k + 1), d = id(i, k + 1);
    // Diagonals run towards the middle, so that left and right, top and bottom are alike.
    if (i < 4 === k < 4) triangles.push([a, b, c], [a, c, d]);
    else triangles.push([a, b, d], [b, c, d]);
  }
}
/** Which electrode a triangle belongs to: 0 right, 1 left, 2 top, 3 bottom; -1 under the disc. */
const electrode = triangles.map((t) => {
  if (t.every((n) => glued(points[n].i, points[n].k))) return -1;
  const x = t.reduce((sum, n) => sum + at(points[n].i), 0), z = t.reduce((sum, n) => sum + at(points[n].k), 0);
  return Math.abs(x) > Math.abs(z) ? (x > 0 ? 0 : 1) : z > 0 ? 2 : 3;
});

const holder = ({ i, k }: { i: number; k: number }) => (edge(i, k) ? 'world' : glued(i, k) ? 'disc' : `p${id(i, k)}`);
const inBody = ({ i, k }: { i: number; k: number }) => (edge(i, k) ? `${at(i)} 0 ${MIDDLE + at(k)}` : glued(i, k) ? `${at(i)} 0 ${at(k)}` : '0 0 0');

/** Middle of each target, as metres from the centre. */
const TARGETS = [[-0.07, 0], [0.05, 0.06], [0.04, -0.075]] as const;

export default defineChallenge({
  hook: 'No motor, no magnet: only rubber film and high voltage.',
  goal: 'Charge the film to bring the robot eye into each green ball.',
  why: 'Charged rubber film is a silent, soft muscle. It moves lenses, valves and soft grippers.',
  hints: ['Look at the coloured film: the charged side gets bigger.', 'A bigger side pushes the eye away. To go left, charge the right side.', 'The charge stays when you let go. Tap towards the opposite side in small steps.'],
  simplified: 'The spreading force of the charge is a formula. MuJoCo stretches the film and moves the eye.',
  camera: { from: [0, -2.05, 0.75], look: [0, 0, 0.5] },
  mat: { size: [1.3, 0.8] },
  controls: {
    charge: { type: 'pad', label: 'Charge this side', keys: 'arrows' },
    empty: { type: 'tap', label: 'Discharge', key: 'Space' },
  },
  mjcf: bench(`
    <option integrator="discrete"/>
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      ${[-1, 1].map((s) => `<geom type="box" size=".02 .025 ${HALF + 0.04}" pos="${s * (HALF + 0.02)} 0 ${MIDDLE}" material="shell"/>
        <geom type="box" size="${HALF} .025 .02" pos="0 0 ${MIDDLE + s * (HALF + 0.02)}" material="shell"/>
        <geom type="box" size=".03 .14 .02" pos="${s * (HALF - 0.03)} 0 .02" material="graphite"/>
        <geom type="box" size=".014 .014 .06" pos="${s * (HALF - 0.03)} 0 .08" material="graphite"/>`).join('')}
      <body name="disc" pos="0 0 ${MIDDLE}">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="z" type="slide" axis="0 0 1"/>
        <geom type="cylinder" size=".082 .012" euler="90 0 0" mass=".018" material="graphite"/>
        <geom type="cylinder" size=".066 .02" euler="90 0 0" mass=".012" material="shell"/>
      </body>
      ${points.filter((p) => holder(p).startsWith('p')).map(({ i, k }) => `<body name="p${id(i, k)}" pos="${at(i)} 0 ${MIDDLE + at(k)}" gravcomp="1">
        <inertial pos="0 0 0" mass=".004" diaginertia="1e-5 1e-5 1e-5"/>
        <joint type="slide" axis="1 0 0"/><joint type="slide" axis="0 0 1"/></body>`).join('')}
    </worldbody>
    <deformable>
      <flex name="film" dim="2" radius=".002" rgba="0 0 0 0" body="${points.map(holder).join(' ')}" vertex="${points.map(inBody).join('  ')}" element="${triangles.flat().join(' ')}">
        <elasticity young="3e4" poisson=".3" thickness=".002" damping=".02" elastic2d="stretch"/>
        <contact contype="0" conaffinity="0" selfcollide="none"/>
      </flex>
    </deformable>`, { timestep: 0.004 }),
  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const { charge, empty } = controls;
    const disc = sim.body('disc'), rest = disc.pos.clone();
    const owner = points.map((p) => (edge(p.i, p.k) ? -1 : sim.body(holder(p)).id)), hub = disc.id;
    const face = viz.face(disc, v(0, -0.026, 0), 0.05);
    const eyes = TARGETS.map(([x, z]) => new Vector3(x, EYE, MIDDLE + z));
    const zone = viz.zone('ball', v(REACH, 0, 0), eyes[0]);
    const kilovolts = [0, 0, 0, 0]; // right, left, top, bottom
    const meter = hud.gauge({ label: 'Voltage', unit: 'kV', min: 0, max: 7, digits: 1, color: 'electric', goal: [0, 5.4] });
    const size = hud.gauge({ label: 'Film growth', unit: '%', min: 0, max: 40, color: 'signal' });
    const push = viz.arrow('force', { scale: 0.014, unit: 'N' }), sum = new Vector3(), from = new Vector3();
    const signs = [v(0.3, -0.03, MIDDLE), v(-0.3, -0.03, MIDDLE), v(0, -0.03, MIDDLE + 0.3), v(0, -0.03, MIDDLE - 0.3)].map((p) => viz.label('', 'electric').at(p));

    // Draw every triangle on its own, so that each electrode can have its own colour.
    const corners = triangles.flat(), position = new Float32Array(3 * corners.length), color = new Float32Array(3 * corners.length);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3).setUsage(DynamicDrawUsage));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(corners.flatMap(() => [0, -1, 0])), 3));
    geometry.setAttribute('color', new BufferAttribute(color, 3).setUsage(DynamicDrawUsage));
    const film = viz.add(new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.4, transparent: true, opacity: 0.88 })));
    film.frustumCulled = false;
    const links = points.flatMap(({ i, k }) => [...(i < N - 1 ? [id(i, k), id(i + 1, k)] : []), ...(k < N - 1 ? [id(i, k), id(i, k + 1)] : [])]);
    const thread = new Float32Array(3 * links.length), grid = new BufferGeometry();
    grid.setAttribute('position', new BufferAttribute(thread, 3).setUsage(DynamicDrawUsage));
    viz.add(new LineSegments(grid, new LineBasicMaterial({ color: 0x27304f, transparent: true, opacity: 0.35 }))).frustumCulled = false;
    const plain = new Color(0xeadfce), live = new Color(QUANTITY.electric), paint = new Color();

    const parked = hold(1);
    let turn = 0, held = 0, wrong = 0, top = 0, most = 0, burnt = false;
    const areaOf = (side: number) => {
      const { flexvert_xpos: p } = sim.data;
      let area = 0;
      for (let t = 0; t < triangles.length; t++) {
        if (electrode[t] !== side) continue;
        const [a, b, c] = triangles[t];
        area += Math.abs((p[3 * b] - p[3 * a]) * (p[3 * c + 2] - p[3 * a + 2]) - (p[3 * c] - p[3 * a]) * (p[3 * b + 2] - p[3 * a + 2])) / 2;
      }
      return area;
    };
    const resting = areaOf(0);

    return {
      turn: () => turn,
      kilovolts,
      offset: () => from.copy(disc.pos).sub(rest),
      step(dt) {
        // Charging one side first empties the opposite one: a single supply for each pair.
        const { x, y } = charge.value;
        for (let axis = 0; axis < 2; axis++) {
          const a = 2 * axis, change = (axis === 0 ? x : y) * FILL * dt, level = kilovolts[a] - kilovolts[a + 1] + change;
          kilovolts[a] = Math.max(0, level);
          kilovolts[a + 1] = Math.max(0, -level);
        }
        if (empty.value) {
          kilovolts.fill(0);
          sfx('tap');
        }
        top = Math.max(kilovolts[0], kilovolts[1], kilovolts[2], kilovolts[3]);
        if (top > LIMIT) kilovolts.fill(0);
        else most = Math.max(most, top);
        if (top > LIMIT && !burnt) {
          burnt = true;
          viz.pop('Zap!', disc.pos, 'danger');
          fail('Spark! Too much voltage burned a hole in the film.');
        }

        // Opposite charges on the two faces squeeze the film thin, so it spreads: every triangle wants more area.
        const { flexvert_xpos: p, xfrc_applied: f } = sim.data;
        sum.set(0, 0, 0);
        for (let t = 0; t < triangles.length; t++) {
          const side = electrode[t];
          if (side < 0 || kilovolts[side] === 0) continue;
          const s = (PUSH * (kilovolts[side] / LIMIT) ** 2) / 2, corner = triangles[t];
          for (let c = 0; c < 3; c++) {
            const body = owner[corner[c]];
            if (body < 0) continue;
            const b = corner[(c + 1) % 3], e = corner[(c + 2) % 3];
            const fx = s * (p[3 * b + 2] - p[3 * e + 2]), fz = s * (p[3 * e] - p[3 * b]);
            f[6 * body] += fx;
            f[6 * body + 2] += fz;
            if (body === hub) {
              sum.x += fx;
              sum.z += fz;
            }
          }
        }

        if (turn < TARGETS.length) {
          const goal = TARGETS[turn];
          const away = charge.value.x * goal[0] + charge.value.y * goal[1] > 0 && turn === 0;
          wrong = away ? wrong + dt : wrong;
          if (wrong > 1.2) {
            wrong = -1e9;
            tell('It moves away! The charged side grows and pushes.');
          }
          held = parked(zone.contains(from.copy(disc.pos).setY(EYE)));
          if (held >= 1) {
            if (++turn < TARGETS.length) zone.pos.copy(eyes[turn]);
            held = 0;
            sfx('ding');
            viz.pop('Got it!', disc.pos, 'goal');
          }
        }
      },
      progress: () => (turn + 0.95 * held) / TARGETS.length,
      live(n) {
        n.V = Math.max(...kilovolts);
        n.c = PUSH / LIMIT ** 2;
        n.s = n.c * n.V ** 2;
        n.kv = most;
        n.most = n.c * most ** 2;
      },
      frame() {
        const { flexvert_xpos: p } = sim.data;
        for (let n = 0; n < corners.length; n++) {
          const side = electrode[Math.floor(n / 3)], share = side < 0 ? 0 : (kilovolts[side] / LIMIT) ** 2;
          position[3 * n] = p[3 * corners[n]];
          position[3 * n + 1] = 0;
          position[3 * n + 2] = p[3 * corners[n] + 2];
          paint.copy(plain).lerp(live, Math.sqrt(share)).toArray(color, 3 * n);
        }
        geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true;
        for (let n = 0; n < links.length; n++) {
          thread[3 * n] = p[3 * links[n]];
          thread[3 * n + 1] = -0.003;
          thread[3 * n + 2] = p[3 * links[n] + 2];
        }
        grid.attributes.position.needsUpdate = true;
        zone.visible = turn < TARGETS.length;
        zone.fill = held;
        let most = 0;
        for (let side = 0; side < 4; side++) {
          signs[side].visible = kilovolts[side] > 0.05;
          signs[side].number(kilovolts[side], 'kV', 1);
          if (kilovolts[side] > kilovolts[most]) most = side;
        }
        size.set(kilovolts[most] > 0 ? (areaOf(most) / resting - 1) * 100 : 0);
        meter.set(top);
        push.set(from.copy(disc.pos).setY(-0.06), sum);
        face.mood = top > 5.4 ? 'dizzy' : held > 0 || turn === TARGETS.length ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Charge the right side: it grows and pushes the eye left.');
    for (let i = 0; i < TARGETS.length; i++) {
      const [x, z] = TARGETS[i];
      if (i === 1) s.say('Up and to the right: charge the left and the bottom.');
      if (i === 2) s.say('The charge stays by itself. Now empty the bottom, fill the top.');
      while (s.run.turn() === i) {
        const now = s.run.offset(), dx = now.x - x, dz = now.z - z, level = (e: number) => (Math.abs(e) < 0.006 ? 0 : Math.max(-1, Math.min(1, e * 25)));
        yield s.set('charge', { x: level(dx), y: level(dz) });
        yield s.wait(0.05);
      }
    }
  },
});
