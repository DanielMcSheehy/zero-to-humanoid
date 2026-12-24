import { Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { follow, gear, worm } from './l3a-gears-parts.ts';

const TAU = 2 * Math.PI, DEG = Math.PI / 180;
const WHEEL = 0.12, DRUM = 0.05, X = -0.36, Z = 0.33; // radii of wheel and rope drum, and where they sit
const SCREW = 0.028; // radius of the worm, roughly: whole teeth change it a little
const FLAT = 4, STEEP = 26, STEP = 2; // thread angles to choose from, in degrees
const STALL = 1, FREE = 50; // the motor: N·m at standstill, rad/s without a load
const CALM = 35, YANK = 160; // N, what the giant pulls while the motor runs, and after the power is cut
const DRAG = 80; // N per m/s: his feet on the mat
const POWER = 2.5, HOLD = 1.6; // seconds of power, and of holding without it
const START = 0.5, LOST = 0.04; // metres of rope
const ROW = 4; // wins in a row

/** What the thread is covered with, and the angle in degrees from which things slip on it. */
const THREADS = [
  { name: 'Oil', slip: 9 },
  { name: 'Grease', slip: 13 },
  { name: 'Dry steel', slip: 17 },
  { name: 'Dust', slip: 21 },
  { name: 'Rubber', slip: 25 },
] as const;

/** One screw and wheel for every thread angle. A single thread moves the wheel by one tooth per turn, so the teeth follow from the angle. */
const PAIRS = Array.from({ length: (STEEP - FLAT) / STEP + 1 }, (_, i) => {
  const angle = (FLAT + i * STEP) * DEG, teeth = Math.round(WHEEL / (SCREW * Math.tan(angle)));
  return { angle, teeth, r: WHEEL / (teeth * Math.tan(angle)) };
});
/** Metres of rope that a pair wins while there is power, on a thread that slips from `slip` degrees. */
function wins({ angle, teeth }: (typeof PAIRS)[number], slip: number): number {
  const lead = DRUM / teeth; // metres of rope per radian of the motor, and so N·m at the motor per N of rope
  const load = CALM * lead * (1 + Math.tan(slip * DEG) / Math.tan(angle)); // the pull, and the rubbing that it causes
  return (POWER * FREE * lead * (1 - load / STALL)) / (1 + (FREE * DRAG * lead * lead) / STALL);
}
const LOW = Z - WHEEL - SCREW; // height of the screw
const RAMP = { x: 0.3, y: -0.3, z: 0.03, long: 0.26 }; // the test ramp

export default defineChallenge({
  hook: 'A giant against a motor as small as a cup. And the power will fail.',
  goal: 'Choose a thread and pull: over the line, no slipping back, 4 in a row.',
  why: 'A worm gear holds a robot arm or a lift in place with the power off, and lets a tiny motor move it.',
  hints: ['The test ramp shows from which angle things slip on this thread.', 'Steeper than that, and the giant turns the screw. Much flatter, and the screw is too slow.', 'Slips from 11°? Then 10° holds and is the fastest that does.'],
  simplified: 'The teeth and the rope are drawn. The physics has exact ratios, and thread friction that grows with the load.',
  camera: { from: [0.08, -2.1, 0.85], look: [0.08, 0, 0.32] },
  mat: { size: [1.6, 0.8] },
  controls: {
    angle: { type: 'slider', label: 'Thread angle', min: FLAT, max: STEEP, value: 16, step: STEP, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    pull: { type: 'tap', label: 'Pull', key: 'Space' },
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
      <body name="line" mocap="true" pos="0 .05 .003"><geom type="box" size=".006 .2 .002" material="goal"/></body>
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
  start({ sim, controls, viz, rng, tell, sfx }) {
    const drive = sim.actuator('motor'), screwJoint = sim.joint('motor'), rope = sim.joint('giant'), wheelJoint = sim.joint('wheel'), mesh = sim.equality('mesh');
    const giant = sim.body('giant'), wheel = sim.body('wheel'), shaft = sim.body('motor'), line = sim.body('line'), ramp = sim.body('ramp'), dof = sim.model.jnt_dofadr[screwJoint.id];
    const wheels = PAIRS.map(({ teeth }) => viz.add(gear(teeth, WHEEL, 0.03, 'brass')));
    const screws = PAIRS.map(({ teeth, r }) => viz.add(worm(0.17, r, (TAU * WHEEL) / teeth, 'player')));
    const face = viz.face(giant, v(0.07, -0.082, 0.53), 0.075), zone = viz.zone('box', v(0.02, 0.2, 0.05), v(0, 0.05, 0.05));
    const string = viz.line('signal', { width: 0.008 }), force = viz.arrow('force', { scale: 0.0017, unit: 'N' });
    const spin = viz.twist('velocity', { full: FREE, radius: 0.07 }), status = viz.label('', 'electric'), slips = viz.label('', 'danger');
    const pullBy = new Vector3(), a = v(X, 0.05, Z + DRUM), b = v(0, 0.05, Z + DRUM), chest = v(0, -0.12, 0.33), axis = new Vector3(), at = new Vector3();
    const casing = v(X - 0.17, -0.05, LOW), tilt = new Quaternion(), LEFT = new Vector3(0, -1, 0);
    let won = 0, phase: 'choose' | 'pull' | 'hold' | 'back' = 'choose', clock = 0, kind = -1, goal = 0, best = 0, pull = 0, pair = 0;

    /** Another cover on the thread, at least 8 degrees away: no angle is right twice in a row. */
    function next(): void {
      const before = kind;
      do kind = rng.int(THREADS.length);
      while (before >= 0 && Math.abs(kind - before) < 2);
      const { slip } = THREADS[kind], steepest = (slip - 1 - FLAT) / STEP;
      goal = (wins(PAIRS[steepest - 1], slip) + wins(PAIRS[steepest - 2], slip)) / 2; // the two steepest that hold are fast enough
      ramp.place(at.set(RAMP.x, RAMP.y, RAMP.z), tilt.setFromAxisAngle(LEFT, slip * DEG));
      slips.text = `${THREADS[kind].name}: slips from ${THREADS[kind].slip}°`;
      line.place(at.set(START - goal - 0.14, 0.05, 0.003));
      zone.pos.x = at.x;
      phase = 'choose';
    }
    function fit(which: number): void {
      pair = which;
      const { teeth } = PAIRS[pair], { address } = mesh;
      sim.model.eq_data[address] = 0;
      sim.model.eq_data[address + 1] = teeth;
      screwJoint.pos = wheelJoint.pos * teeth;
      screwJoint.vel = wheelJoint.vel * teeth;
    }
    next();
    fit((controls.angle.value - FLAT) / STEP);
    return {
      /** The slip angle while the player may choose. */
      slip: () => (phase === 'choose' && won < ROW ? THREADS[kind].slip : undefined),
      step(dt) {
        const free = phase === 'choose' && won < ROW, which = Math.round((controls.angle.value - FLAT) / STEP);
        controls.angle.enabled = controls.pull.enabled = free;
        if (free && which !== pair) fit(which);
        if (free && controls.pull.value) {
          phase = 'pull';
          clock = 0;
          best = 0;
        }
        clock += dt;
        // Between two tries the giant stands still and only keeps the rope straight.
        const wish = phase === 'pull' ? CALM : phase === 'hold' ? YANK : 0;
        pull += Math.max(-600 * dt, Math.min(600 * dt, wish - pull));
        giant.push(pullBy.set(pull, 0, 0));
        const { angle, r } = PAIRS[pair], rub = ((pull * DRUM) / WHEEL) * r * Math.tan(THREADS[kind].slip * DEG);
        // The rope presses the wheel on the thread, and the thread rubs.
        sim.model.dof_frictionloss[dof] = 0.001 + rub;
        drive.ctrl = phase === 'pull' ? 1 : 0;
        // Without power the motor turns freely: only the thread can hold.
        if (phase !== 'pull') screwJoint.push(-drive.force);
        if (won === ROW) return;
        best = Math.max(best, rope.pos);
        if (phase === 'pull' && clock > POWER) {
          phase = 'hold';
          clock = 0;
          sfx('whoosh', 0.4);
        } else if (phase === 'hold' && (clock > HOLD || rope.pos < best - LOST)) {
          const slipped = rope.pos < best - LOST;
          if (!slipped && best >= goal) {
            won++;
            viz.pop(won === ROW ? 'Pulled over!' : 'It holds!', at.copy(giant.pos).setZ(0.7), 'goal');
            sfx(won === ROW ? 'ding' : 'pop');
          } else {
            tell(slipped ? `The giant turned your screw: ${Math.round(angle / DEG)}° is steeper than the slip angle.` : `It holds, but ${Math.round(angle / DEG)}° was too flat to reach the line in time.`);
            sfx('thud', 0.4);
            won = 0;
          }
          clock = 0;
          if (won < ROW) phase = 'back';
        } else if (phase === 'choose') {
          rope.push(-6000 * rope.pos - 900 * rope.vel); // he waits at his mark
        } else if (phase === 'back') {
          rope.push(Math.max(-900, Math.min(900, 900 * (-0.45 * Math.min(1, clock * 3) - rope.vel))));
          if (rope.pos < 0.01) {
            rope.pos = rope.vel = wheelJoint.pos = wheelJoint.vel = 0;
            next();
            fit(pair);
          }
        }
      },
      progress: () => won / ROW,
      live(m) {
        m.n_wheel = rope.pos / DRUM / TAU;
        m.N = PAIRS[pair].teeth;
        m.n_motor = m.n_wheel * m.N;
        m.angle = PAIRS[pair].angle / DEG;
        m.slip = THREADS[kind].slip;
        m.power = drive.ctrl;
        m.off = phase === 'hold' ? 1 : 0;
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
        status.visible = phase === 'pull' || phase === 'hold';
        status.color = phase === 'pull' ? 'electric' : 'danger';
        status.text = phase === 'pull' ? 'Power on' : 'Power off';
        status.at(casing, -0.12);
        slips.at(at.set(RAMP.x + RAMP.long / 2, RAMP.y, 0.19));
        slips.visible = won < ROW;
        zone.fill = Math.max(0, Math.min(1, rope.pos / goal));
        face.mood = won === ROW ? 'dizzy' : phase === 'hold' ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Flatter than the slip angle, the wheel cannot turn the screw. But flat is slow.');
    while (s.run.progress() < 1) {
      const { run } = s, slip = run.slip();
      if (slip === undefined) {
        yield s.wait(0.1);
        continue;
      }
      yield s.set('angle', slip - 1, 0.7);
      yield s.wait(0.5);
      yield s.tap('pull');
      yield s.wait(3);
      if (run.progress() === 0) s.say('The power is off, and the thread holds him alone.');
      yield s.until(() => run.slip() !== undefined || run.progress() >= 1);
      if (run.progress() < 0.5) s.say('Another thread, another slip angle: just below it is the fastest that holds.');
    }
    yield s.wait(0.5);
  },
});
