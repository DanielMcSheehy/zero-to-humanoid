import { CylinderGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge, heat, QUANTITY, v } from '@kit';

const FULL = 40; // J in the battery
const KG = 2, CRATE = 1; // the robot, and what it carries home
const MAX = 20; // N, the motor
const LOSS = 0.012; // W per N²: the motor's heat grows with the square of its force
const ROTOR = 6; // kg: how heavy the spinning motor feels when it speeds up, through its gears
const DRAG = 0.5; // N per m/s in the wheels
const HILLS = [{ x: -0.45, w: 0.45, h: 0.15 }, { x: 0.45, w: 0.45, h: 0.23 }] as const;
const END = 0.95, RAIL = 0.12;
const G = 9.81;

/** Height, slope and bend of the track at x. */
function track(x: number, out: { h: number; slope: number; bend: number }): void {
  out.h = out.slope = out.bend = 0;
  for (const { x: c, w, h } of HILLS) {
    const u = (Math.PI * (x - c)) / w;
    if (Math.abs(u) >= Math.PI) continue;
    out.h += (h / 2) * (1 + Math.cos(u));
    out.slope -= ((h / 2) * Math.PI * Math.sin(u)) / w;
    out.bend -= ((h / 2) * Math.PI ** 2 * Math.cos(u)) / w ** 2;
  }
}
function rails(): string {
  const a = { h: 0, slope: 0, bend: 0 }, b = { ...a };
  let xml = '';
  for (let i = 0; i < 44; i++) {
    const x0 = -1.08 + (2.16 * i) / 44, x1 = x0 + 2.16 / 44;
    track(x0, a);
    track(x1, b);
    for (const y of [-0.06, 0.06]) xml += `<geom type="capsule" size=".009" fromto="${x0} ${y} ${RAIL + a.h} ${x1} ${y} ${RAIL + b.h}" material="steel"/>`;
    if (i % 4 === 2) xml += `<geom type="box" size=".008 .07 ${(RAIL + a.h) / 2 - 0.005}" pos="${x0} 0 ${(RAIL + a.h) / 2 - 0.005}" material="wood"/>`;
  }
  return xml;
}

export default defineChallenge({
  hook: 'One small battery, two hills, and you have to come back.',
  goal: 'Fetch the crate on the right and bring it home on one charge.',
  why: 'Every joule in the battery ends up as motion, height or heat. Less heat means a longer day for the robot.',
  hints: ['Full power makes mostly heat. Push only as hard as the hill needs.', 'About 10 N is enough on the way out, 13 N with the crate. Downhill: 0 N.', 'Pull the slider back downhill: the motor charges the battery.'],
  simplified: 'Motor heat and charging are computed by a formula. MuJoCo moves the cart along the track.',
  camera: { from: [0, -2.6, 1.05], look: [0, 0, 0.27] },
  mat: { size: [2.3, 0.9] },
  controls: {
    motor: { type: 'slider', label: 'Motor', min: -MAX, max: MAX, value: 0, unit: 'N', step: 0.5, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  // Rollers under the rail keep the cart on it: the constraint `track` ties its height to its place, and `step` bends it.
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      ${rails()}
      <geom type="box" size=".02 .08 .07" pos="-1.12 0 .13" material="rubber"/>
      <geom type="box" size=".02 .08 .07" pos="1.12 0 .13" material="rubber"/>
      <body name="robot" pos="0 0 ${RAIL + 0.03}">
        <joint name="x" type="slide" axis="1 0 0" range="${-END - 0.02} ${END + 0.02}" limited="true" armature="${ROTOR}" solreflimit=".03 1"/>
        <joint name="z" type="slide" axis="0 0 1"/>
        <joint name="pitch" axis="0 -1 0" armature=".001"/>
        <geom type="box" size=".1 .055 .022" pos="0 0 .025" mass="${KG - 0.5}" material="shell"/>
        <geom name="motor" type="cylinder" size=".028 .03" pos="-.075 0 .072" euler="90 0 0" mass=".1" material="iron"/>
        <geom type="box" size=".045 .045 .04" pos=".02 0 .125" mass=".1" material="shell"/>
        <geom type="cylinder" size=".015 .02" pos=".02 0 .065" mass=".02" material="graphite"/>
        ${[-0.06, 0.06].flatMap((x) => [-0.06, 0.06].map((y) => `<geom type="cylinder" size=".02 .01" pos="${x} ${y} 0" euler="90 0 0" mass=".07" material="rubber"/>`)).join('')}
        <body name="crate" pos=".02 0 .2"><geom name="crate" type="box" size=".04 .04 .03" mass=".0001" material="wood"/></body>
      </body>
    </worldbody>
    <equality><joint name="track" joint1="z" joint2="x" polycoef="0 0 0 0 0" solref=".004 1"/></equality>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const x = sim.joint('x'), pitch = sim.joint('pitch'), robot = sim.body('robot'), crate = sim.body('crate');
    const eq = 11 * sim.equality('track').id;
    const here = { h: 0, slope: 0, bend: 0 };
    const face = viz.face(robot, v(0.02, -0.048, 0.125), 0.037);
    const goal = viz.zone('box', v(0.13, 0.09, 0.13), v(END, 0, 0.25));
    const force = viz.arrow('force', { scale: 0.014, unit: 'N' });
    const cell = new CylinderGeometry(0.035, 0.035, 1, 28).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    const tank = viz.add(new Mesh(cell, new MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false })));
    const juice = viz.add(new Mesh(cell, new MeshStandardMaterial({ color: QUANTITY.energy, roughness: 0.4, emissive: QUANTITY.energy, emissiveIntensity: 0.3 })));
    tank.position.set(0, 0.25, 0.42);
    juice.position.copy(tank.position);
    tank.scale.set(1.12, 1.12, 0.36);
    const charge = viz.label('', 'energy');
    const gauge = hud.gauge({ label: 'Battery', unit: 'J', min: 0, max: FULL, digits: 1, color: 'energy' });
    const plot = hud.plot({
      label: 'Where the joules are', unit: 'J', min: 0, max: FULL, seconds: 14,
      lines: [{ label: 'Battery', color: 'energy' }, { label: 'Motion', color: 'velocity' }, { label: 'Height', color: 'signal' }, { label: 'Heat', color: 'danger' }],
    });
    const push = new Vector3(), at = new Vector3(), along = new Vector3();
    const steady = hold(0.7);
    let battery = FULL, lost = 0, warm = 0, leg = 0, held = 0, told = false, kg = KG;
    let motion = 0, height = 0, back = 0; // J: back is what braking with the motor returned
    x.pos = -END;
    const loaded = viz.scene.meshes[sim.geom('crate').id]!; // on the robot, but not seen until it is picked up
    loaded.visible = false;
    const waiting = viz.add(new Mesh(loaded.geometry, loaded.material));
    waiting.position.set(END, 0.2, 0.03);

    return {
      leg: () => leg,
      battery: () => battery,
      step(dt) {
        // The rail around the cart, as a parabola: height, slope and bend are exact at its place.
        track(x.pos, here);
        const { eq_data } = sim.model;
        eq_data[eq] = here.h - here.slope * x.pos + (here.bend / 2) * x.pos ** 2;
        eq_data[eq + 1] = here.slope - here.bend * x.pos;
        eq_data[eq + 2] = here.bend / 2;
        pitch.pos = Math.atan(here.slope);
        pitch.vel = 0;

        const run = Math.hypot(1, here.slope);
        along.set(1 / run, 0, here.slope / run);
        const speed = x.vel * run, f = battery > 0 && leg < 2 ? controls.motor.value : 0;
        robot.push(push.copy(along).multiplyScalar(f - DRAG * speed - 0.25 * Math.tanh(speed / 0.02)));
        const hot = LOSS * f * f;
        const before = battery;
        battery = Math.max(0, Math.min(FULL, battery - (f * speed + hot) * dt));
        back += Math.max(0, battery - before);
        warm += (hot / 5 - warm) * dt * 2;
        motion = 0.5 * (kg * speed * speed + ROTOR * x.vel * x.vel);
        height = kg * G * here.h;
        lost = Math.max(lost, FULL - battery - motion - height);
        plot.push(battery, motion, height, lost);

        if (leg === 2) return;
        if (battery === 0) return fail('Battery empty. Most of it became heat: push more gently.');
        const station = leg === 0 ? END : -END;
        held = steady(Math.abs(x.pos - station) < 0.1 && Math.abs(speed) < 0.15);
        if (!told && warm > 0.8) {
          told = true;
          tell('The motor glows: at this force most of the energy becomes heat.');
        }
        if (held < 1) return;
        held = 0;
        leg++;
        sfx('ding');
        if (leg === 2) return viz.pop('Home!', robot.pos, 'goal');
        sim.model.body_mass[crate.id] = CRATE;
        kg = KG + CRATE;
        loaded.visible = true;
        waiting.visible = false;
        viz.pop('+1 kg', at.copy(robot.pos).setZ(0.4), 'signal');
        tell('Crate on board: every hill costs more now. Go home!');
      },
      progress: () => (leg + 0.99 * held) / 2,
      live(n) {
        n.B = battery;
        n.M = motion;
        n.H = height;
        n.Q = lost;
        n.back = back;
      },
      frame() {
        goal.pos.x = leg === 0 ? END : -END;
        goal.fill = held;
        goal.visible = leg < 2;
        gauge.set(battery);
        juice.scale.z = Math.max(0.001, (0.36 * battery) / FULL);
        charge.number(battery, 'J', 1).at(tank.position, 0.42);
        viz.tint('motor', heat(0.1 + Math.min(0.9, warm)), Math.min(0.8, warm));
        const f = leg < 2 ? controls.motor.value : 0;
        force.set(at.copy(robot.pos).setY(-0.13).setZ(robot.pos.z + 0.03), push.copy(along).multiplyScalar(f));
        face.mood = leg === 2 ? 'happy' : battery < 4 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const x = s.sim.joint('x');
    s.say('Enough push for the hill, not more.');
    yield s.set('motor', 11, 0.4);
    yield s.until(() => x.pos > -0.48);
    s.say('Roll down for free: height becomes motion.');
    yield s.set('motor', 0, 0.1);
    yield s.until(() => x.pos > 0.02);
    yield s.set('motor', 10, 0.2);
    yield s.until(() => x.pos > 0.4);
    s.say('Downhill the motor brakes and charges the battery.');
    yield s.set('motor', -9, 0.2);
    yield s.until(() => x.pos > 0.84 || x.vel < 0.15);
    yield s.set('motor', 0, 0.1);
    yield s.until(() => s.run.leg() === 1);
    s.say('Heavier now: more push, and more to win back.');
    yield s.set('motor', -15, 0.4);
    yield s.until(() => x.pos < 0.5);
    yield s.set('motor', 0, 0.1);
    yield s.until(() => x.pos < -0.05);
    yield s.set('motor', -10, 0.1);
    yield s.until(() => x.pos < -0.42);
    s.say('Brake with the motor once more.');
    yield s.set('motor', 9, 0.2);
    yield s.until(() => x.pos < -0.84 || x.vel > -0.15);
    yield s.set('motor', 0, 0.1);
    yield s.until(() => s.run.leg() === 2);
  },
});
