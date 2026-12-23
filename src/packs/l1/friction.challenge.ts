import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** The wall from the floor up: how well a rubber wheel grips it (the friction coefficient). */
const WALL = [
  { name: 'Brick', top: 0.42, mu: 1, material: 'rose' },
  { name: 'Glass', top: 0.6, mu: 0.3, material: 'glass' },
  { name: 'Wood', top: 0.81, mu: 0.6, material: 'wood' },
  { name: 'Wet glass', top: 1, mu: 0.205, material: 'sky' },
  { name: 'Brick', top: 1.3, mu: 1, material: 'rose' },
] as const;
const FACE = 0.1; // x of the wall
const WHEEL = 0.04, HALF = 0.08; // wheel radius, half the distance between the wheels
const KG = 1.2, WEIGHT = KG * 9.81;
const MAX = 60; // N, the fan
const CHARGE = 6.2; // seconds at full fan
const SPEED = 0.15; // m/s
const TOP = 1.12;
const grip = (z: number) => (WALL.find((w) => z < w.top) ?? WALL[4]).mu;

export default defineChallenge({
  hook: 'It climbs walls with nothing but a fan and four wheels.',
  goal: 'Climb to the green zone and stay there before the fan battery is empty.',
  why: 'Friction holds a cup in a gripper too: squeeze too little and it slips, too much and you waste energy or break it.',
  simplified: 'The fan is a plain push without airflow, and a safety line keeps the robot near the wall.',
  hints: ['The fan presses the wheels to the wall. More press, more grip.', 'Smooth wall, less grip: press harder there. On brick, save the battery.', 'About 20 N on brick, 45 N on glass, 30 N on wood, 60 N on wet glass.'],
  camera: { from: [-0.75, -2.3, 0.95], look: [-0.02, 0, 0.6] },
  mat: { size: [1.3, 0.8] },
  controls: {
    press: { type: 'slider', label: 'Fan press', min: 0, max: MAX, value: 0, unit: 'N', step: 1, keys: ['ArrowLeft', 'ArrowRight'] },
    climb: { type: 'toggle', label: 'Climb', key: 'Space' },
  },
  mjcf: bench(`
    <option cone="elliptic" impratio="20"/>
    <worldbody>
      ${WALL.map(({ top, mu, material }, i) => {
        const low = i ? WALL[i - 1].top : 0;
        return `<geom name="wall_${i}" type="box" size=".04 .2 ${(top - low) / 2}" pos="${FACE + 0.04} 0 ${(top + low) / 2}" friction="${mu} .005 .0001" priority="1" material="${material}"/>`;
      }).join('')}
      <geom type="box" size=".03 .22 .65" pos="${FACE + 0.111} 0 .65" material="shell"/>
      <body name="robot" pos="${FACE - WHEEL - 0.03} 0 ${HALF + WHEEL}">
        <joint name="x" type="slide" axis="1 0 0" range="-.02 .05" limited="true"/>
        <joint name="z" type="slide" axis="0 0 1"/>
        <joint name="tilt" axis="0 1 0" range="-6 6" limited="true" damping=".02"/>
        <geom type="box" size=".035 .085 .095" pos="-.005 0 0" mass=".6" contype="0" conaffinity="0" material="shell"/>
        <geom type="cylinder" size=".075 .02" pos="-.06 0 0" euler="0 90 0" mass=".1" contype="0" conaffinity="0" material="graphite"/>
        <geom type="box" size=".03 .05 .025" pos="0 0 .12" mass=".1" contype="0" conaffinity="0" material="mint"/>
        <site name="fan" pos="-.085 0 0"/>
        ${[-1, 1].flatMap((y) => [-1, 1].map((z) => `<body name="wheel_${y}_${z}" pos=".03 ${y * 0.105} ${z * HALF}">
          <joint name="wheel_${y}_${z}" axis="0 1 0" armature=".0005"/>
          <geom type="cylinder" size="${WHEEL} .014" euler="90 0 0" mass=".1" material="rubber"/>
          <geom type="box" size="${WHEEL * 0.7} .015 .006" mass=".001" contype="0" conaffinity="0" material="steel"/>
        </body>`)).join('')}
      </body>
    </worldbody>
    <actuator>${[-1, 1].flatMap((y) => [-1, 1].map((z) => `<velocity name="wheel_${y}_${z}" joint="wheel_${y}_${z}" kv="4" ctrlrange="-20 20" forcerange="-.8 .8"/>`)).join('')}</actuator>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const robot = sim.body('robot'), fan = sim.site('fan'), floor = sim.geom('floor');
    const names = [-1, 1].flatMap((y) => [-1, 1].map((z) => `wheel_${y}_${z}`));
    const motors = names.map((n) => sim.actuator(n)), wheels = names.map((n) => sim.joint(n));

    const face = viz.face(robot, v(-0.005, -0.088, 0.02), 0.032);
    const zone = viz.zone('box', v(0.09, 0.14, 0.11), v(FACE - 0.09, 0, TOP + 0.02));
    const press = viz.arrow('force', { scale: 0.005, unit: 'N', labelAt: 'tail' });
    const weight = viz.arrow('force', { scale: 0.012 }), friction = viz.arrow('force', { scale: 0.012 });
    WALL.forEach((w, i) => viz.label(w.name).at(v(FACE + 0.31, -0.2, (w.top + (i ? WALL[i - 1].top : 0)) / 2)));
    const holds = hud.gauge({ label: 'Grip (needs 12 N)', unit: 'N', min: 0, max: 30, color: 'force', goal: [WEIGHT, 30] });
    const battery = hud.gauge({ label: 'Fan battery', unit: '%', min: 0, max: 100, color: 'energy' });
    const push = new Vector3(), at = new Vector3(), arrow = new Vector3(), jet = new Vector3();
    const steady = hold(1.5);
    let charge = 1, grips = 0, lift = 0, best = 0, puff = 0, slip = 0, patch = 0, high = 0, normal = 0;
    const wet = { press: 0, time: 0 }, brick = { press: 0, time: 0 }; // while climbing there

    return {
      step(dt) {
        const force = charge > 0 ? controls.press.value : 0;
        charge = Math.max(0, charge - ((force / MAX) ** 1.5 / CHARGE) * dt); // a fan needs more power per newton the harder it blows
        if (charge === 0) return fail('Fan battery empty. Press hard only where the wall is smooth.');
        robot.push(push.set(force, 0, 0));
        // It slows down and parks in the zone, or it would drive off the top of the wall.
        const drive = controls.climb.value ? (SPEED / WHEEL) * Math.max(0, Math.min(1, (TOP + 0.04 - robot.pos.z) / 0.04)) : 0;
        for (const m of motors) m.ctrl = drive;

        grips = lift = normal = 0;
        const { contacts } = sim;
        for (let i = 0; i < contacts.length; i++) {
          const c = contacts[i];
          if (floor.owns(c.geom1) || floor.owns(c.geom2)) continue;
          normal += c.normalForce;
          grips += c.normalForce * grip(c.pos.z);
          lift += Math.abs(c.force.z);
        }
        const { z } = robot.pos, falling = robot.vel.z < -0.05, spinning = controls.climb.value && wheels[0].vel * WHEEL > robot.vel.z + 0.08;
        slip = falling || spinning ? slip + dt : Math.min(0, slip + dt);
        if (slip > 0.35) {
          slip = -3;
          tell('Slipping: too little grip. Press harder.');
          sfx('whoosh', 0.4);
        }
        const mu = grip(z), here = mu === 1 ? brick : mu === WALL[3].mu ? wet : undefined;
        if (here && robot.vel.z > 0.02) {
          here.press += force * dt;
          here.time += dt;
        }
        const now = WALL.findIndex((w) => z + HALF < w.top);
        if (now > patch) tell(`${WALL[now].name}: ${WALL[now].mu < WALL[patch].mu ? 'less' : 'more'} grip for the same press.`);
        patch = now;
        best = Math.max(best, (z - HALF - WHEEL) / (TOP - HALF - WHEEL));
        high = steady(z > TOP - 0.05 && !falling);
        if ((puff -= dt) < 0 && force > 2) {
          puff = 0.07;
          viz.puff(fan.pos, jet.set(-0.4 - force / 25, 0, 0), { size: 0.012 + force / 4000, spread: 0.1 });
        }
      },
      live(n) {
        n.N = normal;
        n.mu = normal > 0.01 ? grips / normal : grip(robot.pos.z); // the wheels may stand on two materials
        n.f_max = n.mu * normal;
        n.wet = wet.time > 0 ? wet.press / wet.time : 0;
        n.brick = brick.time > 0 ? brick.press / brick.time : 0;
        n.left = charge;
      },
      progress: () => (high === 1 ? 1 : Math.min(0.9, best * 0.8 + high * 0.1)),
      frame() {
        zone.fill = high;
        face.mood = slip > 0 ? 'dizzy' : high > 0 ? 'happy' : charge < 0.25 ? 'worried' : 'calm';
        holds.set(Math.min(30, grips));
        battery.set(charge * 100);
        const p = robot.pos, force = controls.press.value;
        press.set(at.set(p.x - 0.1 - force * 0.005, -0.13, p.z), arrow.set(force, 0, 0));
        weight.set(at.set(p.x - 0.01, -0.13, p.z - 0.02), arrow.set(0, 0, -WEIGHT));
        friction.set(at.set(FACE - 0.005, -0.15, p.z), arrow.set(0, 0, lift));
      },
    };
  },

  *solution(s) {
    const robot = s.sim.body('robot');
    s.say('No press, no grip: the wheels just spin.');
    yield s.set('climb', true);
    yield s.wait(1.2);
    s.say('Brick is rough: a little press is enough.');
    yield s.set('press', 17, 0.6);
    yield s.until(() => robot.pos.z > 0.31);
    s.say('Glass is smooth. Press harder before you get there.');
    yield s.set('press', 47, 0.4);
    yield s.until(() => robot.pos.z > 0.69);
    s.say('Wood grips better: save the battery.');
    yield s.set('press', 26, 0.3);
    yield s.until(() => robot.pos.z > 0.72);
    s.say('Wet glass: nearly full press.');
    yield s.set('press', 60, 0.3);
    yield s.until(() => robot.pos.z > TOP - 0.02);
    s.say('Brick again: a little press holds it.');
    yield s.set('press', 20, 0.3);
    yield s.wait(2);
  },
});
