import { Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { follow, gear, worm } from './l3a-gears-parts.ts';

const TAU = 2 * Math.PI, DEG = Math.PI / 180;
const WHEEL = 0.12, DRUM = 0.05, X = -0.36, Z = 0.33; // radii of wheel and rope drum, and where they sit
const SCREW = 0.028; // radius of the worm, roughly: whole teeth change it a little
const FLAT = 4, STEEP = 26, STEP = 2; // thread angles to choose from, in degrees
const STALL = 1, FREE = 12; // the motor: N·m at standstill, rad/s without a load
const CALM = 35, YANK = 160; // N, what the giant pulls while there is power, and without it
const DRAG = 80; // N per m/s: his feet on the mat
const START = 0.5, GOAL = 0.42; // metres of rope
const TIME = 32, WARN = 1, OFF = 1.8; // seconds for all, of flickering before the power goes, and without power
/** What drips on the thread, and the angle in degrees from which things slip on it. */
const THREADS = [
  { name: 'Oil', slip: 9 },
  { name: 'Dry steel', slip: 15 },
  { name: 'Rubber', slip: 25 },
] as const;

/** One screw and wheel for every thread angle. A single thread moves the wheel by one tooth per turn, so the teeth follow from the angle. */
const PAIRS = Array.from({ length: (STEEP - FLAT) / STEP + 1 }, (_, i) => {
  const angle = (FLAT + i * STEP) * DEG, teeth = Math.round(WHEEL / (SCREW * Math.tan(angle)));
  return { angle, teeth, r: WHEEL / (teeth * Math.tan(angle)) };
});
const LOW = Z - WHEEL - SCREW; // height of the screw
const RAMP = { x: 0.3, y: -0.3, z: 0.03, long: 0.26 }; // the test ramp

export default defineChallenge({
  hook: 'A giant against a motor as small as a cup. And the power will fail.',
  goal: 'Turn the thread steep or flat while the motor pulls. Win the rope in time.',
  why: 'A worm gear holds a robot arm or a lift in place with the power off, and lets a tiny motor move it.',
  hints: ['A steep thread pulls fast. Watch what the giant does with it when the power fails.', 'The ramp shows from which angle things slip on this thread. A flatter one holds.', 'Steep while there is power. When it flickers, go flatter than the ramp.'],
  simplified: 'The teeth and the rope are drawn. The physics has exact ratios, and thread friction that grows with the load.',
  camera: { from: [0.08, -2.1, 0.85], look: [0.08, 0, 0.32] },
  mat: { size: [1.6, 0.8] },
  controls: {
    angle: { type: 'slider', label: 'Thread angle', min: FLAT, max: STEEP, value: 16, step: STEP, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <body name="winch" pos="${X} 0 0">
        <geom type="box" size=".2 .1 .02" pos="-.02 .03 .02" material="graphite"/>
        <geom type="box" size=".03 .02 .17" pos="0 .11 .19" material="graphite"/>
        <geom type="cylinder" size=".014 .1" pos="0 .02 ${Z}" euler="90 0 0" material="steel"/>
        <geom type="box" size=".05 .045 .045" pos="-.17 0 ${LOW}" material="shell"/><geom type="box" size=".03 .03 ${LOW / 2}" pos="-.17 0 ${LOW / 2}" material="graphite"/>
        <geom type="capsule" size=".008" fromto="-.12 0 ${LOW} .12 0 ${LOW}" material="steel"/><geom type="box" size=".012 .02 ${LOW / 2}" pos=".12 0 ${LOW / 2}" material="graphite"/>
      </body>
      <body name="motor" pos="${X} 0 ${LOW}">
        <joint name="motor" axis="1 0 0" armature=".0004" frictionloss=".001" solimpfriction=".99 .99 .001"/>
        <geom type="sphere" size=".01" mass=".02" group="3"/>
      </body>
      <body name="wheel" pos="${X} 0 ${Z}">
        <joint name="wheel" axis="0 -1 0" armature=".01"/>
        <geom type="cylinder" size="${DRUM} .025" pos="0 .05 0" euler="90 0 0" mass=".3" material="wood"/>
        <geom type="cylinder" size="${DRUM + 0.018} .004" pos="0 .078 0" euler="90 0 0" mass=".1" material="graphite"/>
        <geom type="cylinder" size="${DRUM + 0.018} .004" pos="0 .024 0" euler="90 0 0" mass=".1" material="graphite"/>
      </body>
      <body name="giant" pos="${START} .05 0">
        <joint name="giant" type="slide" axis="-1 0 0" damping="${DRAG}"/>
        <geom type="box" size=".06 .06 .035" pos="-.08 0 .035" mass="3" material="graphite"/>
        <geom type="box" size=".06 .06 .035" pos=".1 0 .035" mass="3" material="graphite"/>
        <geom type="capsule" size=".035" fromto="-.07 0 .07 -.02 0 .2" mass="2" material="iron"/>
        <geom type="capsule" size=".035" fromto=".1 0 .07 .04 0 .2" mass="2" material="iron"/>
        <geom type="box" size=".12 .09 .12" pos=".03 0 .32" euler="0 12 0" mass="6" material="shell"/>
        <geom type="box" size=".1 .08 .075" pos=".07 0 .53" mass="2" material="shell"/>
        <geom type="capsule" size=".028" fromto=".0 -.1 .38 -.17 -.02 ${Z + DRUM}" mass="1" material="sky"/>
        <geom type="capsule" size=".028" fromto=".0 .1 .38 -.17 .02 ${Z + DRUM}" mass="1" material="sky"/>
        <geom type="sphere" size=".035" pos="-.18 0 ${Z + DRUM}" mass=".3" material="graphite"/>
      </body>
      <geom type="box" size=".006 .2 .002" pos="${START - GOAL - 0.14} .05 .003" material="goal"/>
      <geom type="box" size=".16 .05 .008" pos="${RAMP.x + RAMP.long / 2} ${RAMP.y} .008" material="graphite"/>
      <body name="ramp" mocap="true" pos="${RAMP.x} ${RAMP.y} ${RAMP.z}">
        <geom type="box" size="${RAMP.long / 2} .035 .005" pos="${RAMP.long / 2} 0 0" material="player"/>
        <geom type="box" size=".022 .022 .018" pos="${RAMP.long * 0.62} 0 .023" material="brass"/>
      </body>
    </worldbody>
    <equality>
      <joint name="mesh" joint1="motor" joint2="wheel" polycoef="0 ${PAIRS[0].teeth} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
      <joint joint1="giant" joint2="wheel" polycoef="0 ${DRUM} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
    </equality>
    <actuator><general name="motor" joint="motor" ctrlrange="0 1" gainprm="${STALL}" biastype="affine" biasprm="0 0 ${-STALL / FREE}"/></actuator>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const drive = sim.actuator('motor'), screwJoint = sim.joint('motor'), rope = sim.joint('giant'), wheelJoint = sim.joint('wheel'), mesh = sim.equality('mesh');
    const giant = sim.body('giant'), wheel = sim.body('wheel'), shaft = sim.body('motor'), ramp = sim.body('ramp'), dof = sim.model.jnt_dofadr[screwJoint.id];
    const wheels = PAIRS.map(({ teeth }) => viz.add(gear(teeth, WHEEL, 0.03, 'brass')));
    const screws = PAIRS.map(({ teeth, r }) => viz.add(worm(0.17, r, (TAU * WHEEL) / teeth, 'player')));
    const face = viz.face(giant, v(0.07, -0.082, 0.53), 0.075), zone = viz.zone('box', v(0.02, 0.2, 0.05), v(START - GOAL - 0.14, 0.05, 0.05));
    const string = viz.line('signal', { width: 0.008 }), force = viz.arrow('force', { scale: 0.0017, unit: 'N' });
    const spin = viz.twist('velocity', { full: FREE, radius: 0.07 }), status = viz.label('', 'electric'), slips = viz.label('', 'danger');
    const pullBy = new Vector3(), a = v(X, 0.05, Z + DRUM), b = v(0, 0.05, Z + DRUM), chest = v(0, -0.12, 0.33), axis = new Vector3(), at = new Vector3();
    const casing = v(X - 0.17, -0.05, LOW), tilt = new Quaternion(), LEFT = new Vector3(0, -1, 0);
    const clock = hud.gauge({ label: 'Time left', unit: 's', min: 0, max: TIME, digits: 0, color: 'signal' });
    const bag: number[] = [];
    let left: number = TIME, power = true, turnAt = 0, now = 0, kind = 1, tilted = THREADS[1].slip as number, pull = 0, pair = 0, wheel0 = 0, best = 0, lost = 0, told = 0, held = 0, over = false;

    /** The power is back for a while, and something new is on the thread. Every cover comes once before any comes again. */
    function next(): void {
      power = true;
      turnAt = now + rng.range(3, 4);
      if (bag.length === 0) for (let i = 0; i < THREADS.length; i++) bag.splice(rng.int(i + 1), 0, i);
      kind = bag.pop()!;
      slips.text = `${THREADS[kind].name}: slips from ${THREADS[kind].slip}°`;
    }
    next();
    function fit(which: number): void {
      pair = which;
      const { teeth } = PAIRS[pair], { address } = mesh;
      sim.model.eq_data[address] = 0;
      sim.model.eq_data[address + 1] = teeth;
      screwJoint.pos = wheelJoint.pos * teeth;
      screwJoint.vel = wheelJoint.vel * teeth;
      wheel0 = wheelJoint.pos;
    }
    fit((controls.angle.value - FLAT) / STEP);
    return {
      slip: () => THREADS[kind].slip,
      /** Seconds until the power goes, or until it is back. */
      power: () => (power ? turnAt - now : 0),
      step(dt) {
        now += dt;
        const which = Math.round((controls.angle.value - FLAT) / STEP);
        if (which !== pair) fit(which);
        if (!over && now >= turnAt) {
          if (power) {
            power = false;
            turnAt = now + OFF;
            best = rope.pos;
            sfx('whoosh', 0.4);
          } else {
            if (rope.pos > best - 0.01) held++;
            next();
          }
        }
        const { slip } = THREADS[kind], { angle, r } = PAIRS[pair];
        tilted += Math.max(-30 * dt, Math.min(30 * dt, slip - tilted));
        ramp.place(at.set(RAMP.x, RAMP.y, RAMP.z), tilt.setFromAxisAngle(LEFT, tilted * DEG));
        pull += Math.max(-600 * dt, Math.min(600 * dt, (over ? 0 : power ? CALM : YANK) - pull));
        giant.push(pullBy.set(pull, 0, 0));
        // The rope presses the wheel on the thread, and the thread rubs.
        sim.model.dof_frictionloss[dof] = 0.001 + ((pull * DRUM) / WHEEL) * r * Math.tan(slip * DEG);
        drive.ctrl = power && !over ? 1 : 0;
        // Without power the motor turns freely: only the thread can hold.
        if (!drive.ctrl) screwJoint.push(-drive.force);
        if (rope.pos < 0) rope.push(-4000 * rope.pos - 400 * rope.vel); // his heels are against the edge
        if (over) return;
        lost = power ? 0 : best - rope.pos;
        if (lost > 0.03 && now > told) {
          tell(`${Math.round(angle / DEG)}° is steeper than the slip angle: he turns your screw.`);
          told = now + 6;
        }
        if (rope.pos >= GOAL) {
          over = true;
          viz.pop('Pulled over!', at.copy(giant.pos).setZ(0.7), 'goal');
          sfx('ding');
        } else if ((left -= dt) <= 0) fail('Too slow. Flat threads hold and crawl, steep ones pull and slip: use both.');
      },
      progress: () => (over ? 1 : Math.min(0.99, Math.max(0, rope.pos / GOAL))),
      live(m) {
        m.N = PAIRS[pair].teeth;
        m.n_wheel = (wheelJoint.pos - wheel0) / TAU; // since this thread is on
        m.n_motor = m.n_wheel * m.N;
        m.angle = PAIRS[pair].angle / DEG;
        m.slip = THREADS[kind].slip;
        m.power = power ? 1 : 0;
        m.held = held;
        m.left = left;
      },
      frame() {
        for (let i = 0; i < PAIRS.length; i++) wheels[i].visible = screws[i].visible = i === pair;
        follow(wheels[pair], wheel);
        follow(screws[pair], shaft);
        b.x = giant.pos.x - 0.2;
        string.set(a, b);
        chest.x = giant.pos.x + 0.16;
        force.set(chest, pullBy.set(pull, 0, 0));
        spin.set(casing, axis.set(screwJoint.vel, 0, 0));
        const weak = power && turnAt - now < WARN;
        status.visible = !over;
        status.color = power && !weak ? 'electric' : 'danger';
        status.text = !power ? 'Power off' : weak ? 'Power fails...' : 'Power on';
        status.at(casing, -0.12);
        clock.set(Math.max(0, left));
        slips.at(at.set(RAMP.x + RAMP.long / 2, RAMP.y, 0.19));
        slips.visible = !over;
        zone.fill = Math.max(0, Math.min(1, rope.pos / GOAL));
        face.mood = over ? 'dizzy' : power ? 'calm' : lost > 0.02 ? 'happy' : 'worried';
      },
    };
  },
  *solution(s) {
    s.say('While there is power, a steep thread pulls fast.');
    while (s.run.progress() < 1) {
      const { run } = s, safe = run.power() < WARN;
      if (safe) s.say('The power fails: flatter than the slip angle, and the wheel cannot turn the screw.');
      else if (run.progress() > 0.2) s.say('Power is back: steep again.');
      yield s.set('angle', safe ? run.slip() - 1 : STEEP - 2, 0.3);
      yield s.wait(0.1);
    }
    yield s.wait(0.5);
  },
});
