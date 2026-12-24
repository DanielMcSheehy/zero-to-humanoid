import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { Dots, SHOW, towards, wheel, wrap, yawOf } from './l7a-wheels-parts.ts';

const R = 0.03, BASE = 0.14, HALF = 0.05, ARM = 0.034; // metres: wheel radius, axle to axle, half the car's width, steering arms
const DEG = Math.PI / 180, SPEED = 0.2, WEAR = 10; // cm of rubbing until the tyres are worn
const BEND = 0.2, EDGE = 0.13; // radius of both hairpins, half the width of the road

// The road: left along y = -0.4, a hairpin to the right, back along y = 0, a hairpin to the left, and the garage at the end.
const LEGS = [1.05, Math.PI * BEND, 1, Math.PI * BEND, 0.62], LENGTH = LEGS.reduce((a, b) => a + b);
/** The middle of the road `s` metres from its start: writes x, y and the heading. */
function road(s: number, out: { x: number; y: number; yaw: number }) {
  let d = s, k = 0;
  while (k < 4 && d > LEGS[k]) d -= LEGS[k++];
  const a = d / BEND;
  if (k === 0) { out.x = 0.55 - d; out.y = -0.4; out.yaw = Math.PI; }
  else if (k === 1) { out.x = -0.5 - BEND * Math.sin(a); out.y = -0.2 - BEND * Math.cos(a); out.yaw = Math.PI - a; }
  else if (k === 2) { out.x = -0.5 + d; out.y = 0; out.yaw = 0; }
  else if (k === 3) { out.x = 0.5 + BEND * Math.sin(a); out.y = 0.2 - BEND * Math.cos(a); out.yaw = a; }
  else { out.x = 0.5 - d; out.y = 0.4; out.yaw = Math.PI; }
  return out;
}

/** The outer wheel's angle when the inner one stands at `inner`: a rod of fixed length joins two arms that lean in by `lean`. */
function outerAngle(inner: number, lean: number): number {
  const rod = 2 * HALF - 2 * ARM * Math.sin(lean);
  const ax = -ARM * Math.cos(inner + lean), ay = HALF - ARM * Math.sin(inner + lean);
  let angle = inner;
  for (let i = 0; i < 8; i++) {
    const a = angle - lean, dx = ax + ARM * Math.cos(a), dy = ay + HALF + ARM * Math.sin(a);
    angle -= (dx * dx + dy * dy - rod * rod) / (2 * ARM * (dy * Math.cos(a) - dx * Math.sin(a)));
  }
  return angle;
}

const strip = (from: number, to: number, z: number, color: number) => {
  const n = 160, points: number[] = [], index: number[] = [], p = { x: 0, y: 0, yaw: 0 };
  for (let i = 0; i <= n; i++) {
    road((LENGTH * i) / n, p);
    for (const side of [from, to]) points.push(p.x - side * Math.sin(p.yaw), p.y + side * Math.cos(p.yaw), z);
    if (i < n) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const shape = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)).setIndex(index);
  shape.computeVertexNormals();
  const mesh = new Mesh(shape, new MeshStandardMaterial({ color, roughness: 0.9, side: DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
};

export default defineChallenge({
  hook: 'In a curve, the two front wheels of a car must not point the same way.',
  goal: 'Drive both hairpins to the garage before the front tyres are worn out.',
  why: 'Cars and delivery robots roll through curves without rubbing. That saves tyres and battery, and it stays stable at speed.',
  simplified: 'A motor turns each front wheel to the angle that the yellow rod would give. The rod itself is only drawn.',
  hints: ['With straight arms both wheels turn the same. Then they roll around two points and rub.', 'Steer while you stand still. Lean the arms until the two dots become one.', 'Lean the arms about 18°. Steer about 43° in the hairpins.'],
  camera: { from: [0, -1.35, 1.6], look: [0, 0.06, 0] },
  mat: { size: [1.9, 1.2] },
  controls: {
    lean: { type: 'slider', label: 'Lean of the arms', min: 0, max: 40, value: 0, step: 1, unit: '°', keys: ['KeyQ', 'KeyE'] },
    steer: { type: 'slider', label: 'Steer', min: -50, max: 50, value: 0, step: 1, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    drive: { type: 'toggle', label: 'Drive', key: 'Space' },
  },
  mjcf: bench(`${SHOW}
    <option cone="elliptic" impratio="10"/>
    <worldbody>
      <body name="car" pos=".5 -.4 ${R}" euler="0 0 180"><freejoint/>
        <geom type="box" size=".095 .024 .012" pos="${BASE / 2} 0 .012" mass=".8" contype="0" conaffinity="0" material="shell"/>
        <geom class="show" type="box" size=".04 .026 .014" pos=".045 0 .036" material="mint"/>
        <geom class="show" type="box" size=".006 .045 .006" pos="-.02 0 .03" material="graphite"/>
        <body name="head" pos=".085 0 .034" euler="0 0 90"/>
        ${wheel('rear_left', `0 ${HALF} 0`, R, 0.009)}${wheel('rear_right', `0 ${-HALF} 0`, R, 0.009)}
        ${[['left', 1], ['right', -1]].map(([name, side]) => `<body name="${name}" pos="${BASE} ${Number(side) * HALF} 0">
          <joint name="${name}" axis="0 0 1" armature=".0002"/><geom class="show" type="cylinder" size=".006 .02" pos="0 0 .015" mass=".01" material="steel"/>
          ${wheel(`front_${name}`, '0 0 0', R, 0.009)}</body>`).join('')}
      </body>
    </worldbody>
    <tendon><fixed name="axle"><joint joint="rear_left" coef=".5"/><joint joint="rear_right" coef=".5"/></fixed></tendon>
    <actuator>
      <velocity name="motor" tendon="axle" kv=".1" forcerange="-.2 .2"/>
      <position name="left" joint="left" kp="1.5" kv=".035"/><position name="right" joint="right" kp="1.5" kv=".035"/>
    </actuator>`),

  start({ sim, controls, viz, hud, sfx, tell, fail, hold }) {
    const car = sim.body('car'), motor = sim.actuator('motor');
    const fronts = ['left', 'right'].map((name) => ({ hub: sim.body(name), joint: sim.joint(name), servo: sim.actuator(name) }));
    viz.add(strip(-EDGE, EDGE, 0.0015, 0x59607a));
    viz.add(strip(-EDGE, -EDGE + 0.007, 0.0025, 0xf5f6fa));
    viz.add(strip(EDGE - 0.007, EDGE, 0.0025, 0xf5f6fa));

    const face = viz.face(sim.body('head'), v(0, -0.06, 0), 0.026);
    const garage = viz.zone('box', v(0.13, 0.12, 0.05), v(0.03, 0.4, 0.05)), parked = hold(0.6);
    const marks = fronts.map(() => viz.trail('danger', { beads: 90, every: 0.04, size: 0.009 }));
    const beams = [viz.line('signal', { width: 0.003 }), viz.line('signal', { width: 0.003 })], rear = viz.line('signal', { width: 0.002 });
    const rods = [0, 1, 2].map(() => viz.line('player', { width: 0.004 }));
    const dots = new Dots(2, 'signal', 0.014), sign = viz.label('', 'signal');
    viz.add(dots.mesh);
    const rubber = hud.gauge({ label: 'Tyres rubbed off', unit: 'cm', min: 0, max: WEAR, digits: 1, color: 'danger' });
    const place = { x: 0, y: 0, yaw: 0 }, side = v(0, 0, 0), spot = v(0, 0, 0), a = v(0, 0, 0), b = v(0, 0, 0), c = v(0, 0, 0), d = v(0, 0, 0);
    const angles = [0, 0], reach = [0, 0]; // both front wheels: the angle, and where the axle line crosses the rear axle line
    let along = 0.05, steer = 0, wear = 0, warned = false, held = 0;
    /** From the car's frame to the world, a little above the wheels. */
    const world = (x: number, y: number, z: number, out: typeof a) => out.set(x, y, z).applyQuaternion(car.quat).add(car.pos);

    return {
      along: () => along,
      wear: () => wear,
      step(dt) {
        steer = towards(steer, -controls.steer.value * DEG, 2.6 * dt); // positive is left, as for every angle around z
        const lean = controls.lean.value * DEG, inner = Math.abs(steer), outer = outerAngle(inner, lean);
        fronts[0].servo.ctrl = steer > 0 ? inner : -outer;
        fronts[1].servo.ctrl = steer > 0 ? outer : -inner;
        motor.ctrl = controls.drive.value ? SPEED / R : 0;

        // Rubbing: how fast each front tyre really slides along its own axle.
        for (let i = 0; i < 2; i++) {
          const { hub } = fronts[i], slip = Math.abs(side.set(0, 1, 0).applyQuaternion(hub.quat).dot(hub.vel));
          if (slip < 0.008) continue;
          wear += slip * dt * 100;
          marks[i].add(spot.copy(hub.pos).setZ(0.004), dt);
        }
        if (wear > WEAR / 3 && !warned) {
          warned = true;
          sfx('whoosh', 0.5);
          tell('Red marks: the front tyres rub, because they roll around two points.');
        }
        const { x, y } = car.pos;
        let off = Math.hypot(road(along, place).x - x, place.y - y);
        while (along < LENGTH) {
          const next = Math.hypot(road(Math.min(LENGTH, along + 0.01), place).x - x, place.y - y);
          if (next >= off) break;
          off = next;
          along += 0.01;
        }
        held = parked(garage.contains(car.pos) && car.vel.length() < 0.03);
        if (held === 1) return;
        if (wear >= WEAR) fail('Tyres worn out. Both front wheels must roll around the same point.');
        else if (along > LENGTH - 0.1 && x < garage.pos.x - 0.13) fail('Past the garage. Switch the drive off earlier.');
        else if (off > EDGE) fail('Off the road. A car needs room to turn, so steer in time.');
      },
      progress: () => (held === 1 ? 1 : 0.9 * Math.min(1, along / (LENGTH - 0.15)) + 0.09 * held),
      live(n) {
        const lean = controls.lean.value * DEG, inner = Math.abs(steer);
        n.bent = inner > 0.12 ? 1 : 0;
        n.L = BASE;
        n.d = BASE / Math.tan(Math.max(inner, 1e-3)) + 2 * HALF;
        n.a = Math.atan(BASE / n.d); // where the outer wheel should stand
        n.stands = outerAngle(inner, lean);
        n.lean = controls.lean.value;
        n.wear = wear;
        return n.bent ? undefined : { unknown: ['a', 'd'] };
      },
      frame() {
        const lean = controls.lean.value * DEG, z = 0.045;
        for (let i = 0; i < 2; i++) {
          angles[i] = fronts[i].joint.pos;
          reach[i] = (i ? -HALF : HALF) + BASE / Math.tan(angles[i]);
        }
        const curve = Math.abs(steer) > 0.12 && Math.max(Math.abs(reach[0]), Math.abs(reach[1])) < 0.9;
        for (let i = 0; i < 2; i++) {
          if (curve) beams[i].set(world(BASE, i ? -HALF : HALF, z, a), world(0, reach[i], z, b));
          else beams[i].hide();
          world(0, reach[i], z, b);
          dots.set(i, b.x, b.y, b.z, curve ? 1 : 0);
        }
        const gap = Math.abs(reach[0] - reach[1]), far = Math.abs(reach[0]) > Math.abs(reach[1]) ? reach[0] : reach[1];
        sign.visible = rear.visible = curve;
        if (curve) {
          rear.set(world(0, 0, z, a), world(0, far, z, b));
          sign.text = gap < 0.02 ? 'One point' : 'Two points';
          sign.color = gap < 0.02 ? 'goal' : 'danger';
          sign.at(b, -0.12);
        }
        world(BASE - ARM * Math.cos(angles[0] + lean), HALF - ARM * Math.sin(angles[0] + lean), z, c);
        world(BASE - ARM * Math.cos(angles[1] - lean), -HALF - ARM * Math.sin(angles[1] - lean), z, d);
        rods[0].set(world(BASE, HALF, z, a), c);
        rods[1].set(world(BASE, -HALF, z, b), d);
        rods[2].set(c, d);
        rubber.set(wear);
        garage.fill = held;
        face.mood = held > 0 ? 'happy' : wear > WEAR / 2 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const { run } = s, car = s.sim.body('car'), aim = { x: 0, y: 0, yaw: 0 };
    s.say('Steer first, standing still. The two front wheels roll around two points.');
    yield s.set('steer', 43, 0.8);
    yield s.wait(1);
    s.say('Lean the arms: the inner wheel now turns more. One point!');
    yield s.set('lean', 18, 1.2);
    yield s.wait(0.8);
    yield s.set('steer', 0, 0.5);
    s.say('Now it rolls through the hairpin without rubbing.');
    yield s.set('drive', true);
    while (run.along() < LENGTH - 0.17) {
      // Steer the circle that leads to a point a little further down the road.
      road(Math.min(LENGTH, run.along() + 0.11), aim);
      const dx = aim.x - car.pos.x, dy = aim.y - car.pos.y, off = wrap(Math.atan2(dy, dx) - yawOf(car.quat));
      const bend = (2 * Math.sin(off)) / Math.hypot(dx, dy); // 1 / radius
      yield s.set('steer', -Math.sign(bend) * Math.atan(BASE / Math.max(0.01, 1 / Math.max(1e-6, Math.abs(bend)) - HALF)) / DEG);
      yield s.wait(0.03);
      if (run.along() > 2 && s.caption.startsWith('Now')) s.say('The other way round it works just as well.');
    }
    yield s.set('drive', false);
    s.say('Parked, with good tyres.');
    yield s.wait(1.5);
  },
});
