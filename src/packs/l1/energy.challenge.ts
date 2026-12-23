import { CylinderGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge, heat, QUANTITY, v } from '@kit';

const FULL = 50; // J in the battery
const KG = 2, CRATES = [0.5, 1]; // the robot, and what it carries home
const MAX = 20; // N, the motor
const LOSS = 0.012; // W per N²: the motor's heat grows with the square of its force
const ROTOR = 8; // kg: how heavy the spinning motor feels when it speeds up, through its gears
const BRAKE = 35; // N per m/s: a motor that works as a generator brakes harder the faster it turns
const GRIP = 40; // N, the most that it can brake
const DRAG = 0.5; // N per m/s in the wheels
const WIDE = 0.85, HIGH = 0.22; // the hill in the middle: half its width, and its height
const END = 0.95, RAIL = 0.12;
const CRASH = 0.6; // m/s: the bumpers only take a gentle touch
const LEGS = 2 * CRATES.length;
const G = 9.81;

/** Height, slope and bend of the track at x. */
function track(x: number, out: { h: number; slope: number; bend: number }): void {
  const u = (Math.PI * x) / WIDE, on = Math.abs(u) < Math.PI;
  out.h = on ? (HIGH / 2) * (1 + Math.cos(u)) : 0;
  out.slope = on ? -((HIGH / 2) * Math.PI * Math.sin(u)) / WIDE : 0;
  out.bend = on ? -((HIGH / 2) * Math.PI ** 2 * Math.cos(u)) / WIDE ** 2 : 0;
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
  hook: 'One small battery, one hill, two crates. And no brakes but the motor.',
  goal: 'Bring both crates home on one charge. Stop in the green box, not at the bumper.',
  why: 'Every joule in the battery ends up as motion, height or heat. Less heat means a longer day for the robot.',
  hints: ['Full power makes too much speed, and the bumper turns all of it into heat.', 'From the top of the hill, hold the brake: the motor slows it and charges the battery.', 'About 8 N up the hill, 10 N with a crate. Hold the brake until the box is full.'],
  simplified: 'Heat and charging are computed by a formula, and all the weight sits at the wheels. MuJoCo moves the cart along the track.',
  camera: { from: [0, -2.6, 1.05], look: [0, 0, 0.27] },
  mat: { size: [2.3, 0.9] },
  controls: {
    motor: { type: 'slider', label: 'Motor', min: -MAX, max: MAX, value: 0, unit: 'N', step: 0.5, keys: ['ArrowLeft', 'ArrowRight'] },
    brake: { type: 'hold', label: 'Brake with the motor', key: 'Space' },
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
        <!-- All weight at the wheels: a load that nods with the slope would take and give joules that nobody sees. -->
        <inertial pos="0 0 0" mass="${KG}" diaginertia=".001 .001 .001"/>
        <geom type="box" size=".1 .055 .022" pos="0 0 .025" material="shell"/>
        <geom name="motor" type="cylinder" size=".028 .03" pos="-.075 0 .072" euler="90 0 0" material="iron"/>
        <geom type="box" size=".045 .045 .04" pos=".02 0 .125" material="shell"/>
        <geom type="cylinder" size=".015 .02" pos=".02 0 .065" material="graphite"/>
        ${[-0.06, 0.06].flatMap((x) => [-0.06, 0.06].map((y) => `<geom type="cylinder" size=".02 .01" pos="${x} ${y} 0" euler="90 0 0" material="rubber"/>`)).join('')}
        <body name="crate" pos=".02 0 .2"><inertial pos="-.02 0 -.2" mass=".0001" diaginertia=".0001 .0001 .0001"/><geom name="crate" type="box" size=".04 .04 .03" material="wood"/></body>
      </body>
    </worldbody>
    <equality><joint name="track" joint1="z" joint2="x" polycoef="0 0 0 0 0" solref=".004 1"/></equality>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const x = sim.joint('x'), pitch = sim.joint('pitch'), robot = sim.body('robot'), crate = sim.body('crate');
    const eq = 11 * sim.equality('track').id;
    const here = { h: 0, slope: 0, bend: 0 };
    const face = viz.face(robot, v(0.02, -0.048, 0.125), 0.037);
    const goal = viz.zone('box', v(0.13, 0.09, 0.13), v(END, 0, 0.25));
    const arrow = viz.arrow('force', { scale: 0.014, unit: 'N' });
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
    let battery = FULL, lost = 0, warm = 0, leg = 0, held = 0, told = false, over = false, kg = KG;
    let motion = 0, height = 0, back = 0; // J: back is what braking with the motor returned
    x.pos = -END;
    /** What the motor does at this speed. */
    const force = (speed: number) => leg === LEGS ? 0 : controls.brake.value ? Math.max(-GRIP, Math.min(GRIP, -BRAKE * speed)) : battery > 0 ? controls.motor.value : 0;
    const loaded = viz.scene.meshes[sim.geom('crate').id]!; // on the robot, but not seen until it is picked up
    loaded.visible = false;
    const crates = CRATES.map((mass, i) => {
      const mesh = viz.add(new Mesh(loaded.geometry, loaded.material));
      mesh.scale.setScalar(Math.cbrt(mass));
      mesh.position.set(END - 0.12 * i, 0.2, 0.03 * mesh.scale.z);
      return mesh;
    });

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
        const speed = x.vel * run, f = force(speed);
        robot.push(push.copy(along).multiplyScalar(f - DRAG * speed - 0.25 * Math.tanh(speed / 0.02)));
        const hot = LOSS * f * f;
        const before = battery;
        battery = Math.max(0, Math.min(FULL, battery - (f * speed + hot) * dt));
        back += Math.max(0, battery - before);
        warm += (hot / 5 - warm) * dt * 2;
        motion = 0.5 * (kg * speed * speed + ROTOR * x.vel * x.vel);
        height = kg * G * here.h;
        lost = FULL - battery - motion - height;
        plot.push(battery, motion, height, lost);

        if (leg === LEGS || over) return;
        if (battery === 0) {
          over = true;
          return fail(`Battery empty: ${lost.toFixed(0)} J became heat, ${motion.toFixed(0)} J are still motion. Push more gently, brake with the motor.`);
        }
        if (Math.abs(x.pos) > END + 0.018 && Math.abs(speed) > CRASH) {
          over = true;
          sfx('thud');
          return fail(`Hit the bumper at ${Math.abs(speed).toFixed(1)} m/s: ${motion.toFixed(1)} J of motion become heat. Brake with the motor.`);
        }
        const station = leg % 2 ? -END : END;
        held = steady(Math.abs(x.pos - station) < 0.1 && Math.abs(speed) < 0.15);
        if (!told && warm > 0.8) {
          told = true;
          tell('The motor glows: twice the force makes four times the heat.');
        }
        if (held < 1) return;
        held = 0;
        const trip = leg >> 1, atHome = leg % 2 === 1, mass = CRATES[trip];
        leg++;
        sfx('ding');
        loaded.visible = !atHome;
        crates[trip].visible = atHome;
        if (atHome) {
          crates[trip].position.x = -END + 0.12 * trip;
          sim.model.body_mass[crate.id] = 0.0001;
          kg = KG;
          viz.pop('Home!', robot.pos, 'goal');
          if (leg < LEGS) tell('One more, and it is heavier.');
          return;
        }
        loaded.scale.copy(crates[trip].scale);
        sim.model.body_mass[crate.id] = mass;
        kg = KG + mass;
        viz.pop(`+${mass} kg`, at.copy(robot.pos).setZ(0.4), 'signal');
        tell('Crate on board: the hill costs more now. Go home!');
      },
      progress: () => (leg + 0.99 * held) / LEGS,
      live(n) {
        n.B = battery;
        n.M = motion;
        n.H = height;
        n.Q = lost;
        n.back = back;
      },
      frame() {
        goal.pos.x = leg % 2 ? -END : END;
        goal.fill = held;
        goal.visible = leg < LEGS;
        gauge.set(battery);
        juice.scale.z = Math.max(0.001, (0.36 * battery) / FULL);
        charge.number(battery, 'J', 1).at(tank.position, 0.42);
        viz.tint('motor', heat(0.1 + Math.min(0.9, warm)), Math.min(0.8, warm));
        const f = force(x.vel * Math.hypot(1, here.slope));
        arrow.set(at.copy(robot.pos).setY(-0.13).setZ(robot.pos.z + 0.03), push.copy(along).multiplyScalar(f));
        face.mood = leg === LEGS ? 'happy' : battery < 4 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const x = s.sim.joint('x'), ahead = () => (s.run.leg() % 2 ? -1 : 1) * x.pos;
    const texts = ['Enough push for the hill, not more.', 'Heavier now: a little more push.', 'Back for the other one, empty and light.', 'Heavier still.'];
    for (let leg = 0; leg < LEGS; leg++) {
      s.say(texts[leg]);
      yield s.set('motor', leg % 2 ? -8.5 - leg / 2 : 8, 0.4);
      yield s.until(() => ahead() > -0.04);
      s.say('Over the top. On the way down the motor brakes, and charges the battery.');
      yield s.set('motor', 0, 0.1);
      yield s.hold('brake', () => Math.abs(x.vel) < 0.05 || s.run.leg() > leg);
      if (s.run.leg() === leg) {
        s.say('A small push into the box, and brake again.');
        yield s.set('motor', leg % 2 ? -3 : 3, 0.2);
        yield s.until(() => ahead() > 0.88);
        yield s.set('motor', 0, 0.1);
        yield s.hold('brake', () => s.run.leg() > leg);
      }
    }
  },
});
