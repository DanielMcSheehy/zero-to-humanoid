import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { follow, gear, worm } from './l3a-gears-parts.ts';

const TAU = 2 * Math.PI;
const WHEEL = 0.12, DRUM = 0.05, X = -0.36, Z = 0.33; // radii of wheel and rope drum, and where they sit
const SCREW = 0.028, PITCH = (TAU * WHEEL) / 24; // the worm: one tooth of the 24 per turn
const RATIO = { plain: 5, worm: 24 } as const;
const STALL = 0.5, FREE = 50; // the motor: N·m at standstill, rad/s without a load
const CALM = 35, YANK = 160; // N, what the giant pulls
const START = 0.5, GOAL = 0.42, LOST = 0.16; // metres of rope
const FRICTION = 1.4; // of the load on the thread. Above 1 the load cannot turn the screw

export default defineChallenge({
  hook: 'Tug of war: a giant against a motor as small as a cup.',
  goal: 'Pull the giant over the green line without burning out the motor.',
  why: 'A worm gear holds a robot arm or a lift in place with the power off, and lets a tiny motor move it.',
  hints: ['Let go of the button with plain gears: who turns whom?', 'The worm holds the rope by itself. Rest while the giant yanks.', 'Pull only when his force arrow is short. A stalled motor gets hot.'],
  simplified: 'The teeth and the rope are drawn. The physics has exact ratios, and thread friction that grows with the load.',
  camera: { from: [0.08, -2.1, 0.85], look: [0.08, 0, 0.32] },
  mat: { size: [1.6, 0.8] },
  controls: {
    gears: { type: 'choice', label: 'Gears', options: { plain: 'Plain', worm: 'Worm' }, value: 'plain', rebuild: true },
    pull: { type: 'hold', label: 'Pull', key: 'Space' },
  },
  mjcf: ({ gears }) => {
    const isWorm = gears.value === 'worm', low = Z - WHEEL - (isWorm ? SCREW : WHEEL / 5);
    return bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <body name="winch" pos="${X} 0 0">
        <geom type="box" size=".2 .1 .02" pos="-.02 .03 .02" material="graphite"/>
        <geom type="box" size=".03 .02 .17" pos="0 .11 .19" material="graphite"/>
        <geom type="cylinder" size=".014 .1" pos="0 .02 ${Z}" euler="90 0 0" material="steel"/>
        ${isWorm
          ? `<geom type="box" size=".05 .045 .045" pos="-.17 0 ${low}" material="shell"/><geom type="box" size=".03 .03 ${low / 2}" pos="-.17 0 ${low / 2}" material="graphite"/>
             <geom type="capsule" size=".008" fromto="-.12 0 ${low} .12 0 ${low}" material="steel"/><geom type="box" size=".012 .02 ${low / 2}" pos=".12 0 ${low / 2}" material="graphite"/>`
          : `<geom type="box" size=".045 .05 .045" pos="0 .03 ${low}" material="shell"/><geom type="cylinder" size=".007 .06" pos="0 -.02 ${low}" euler="90 0 0" material="steel"/>`}
      </body>
      <body name="motor" pos="${X} 0 ${low}">
        <joint name="motor" axis="${isWorm ? '1 0 0' : '0 1 0'}" armature=".0004" frictionloss=".001" solimpfriction=".99 .99 .001"/>
        <geom type="sphere" size=".01" mass=".02" group="3"/>
      </body>
      <body name="wheel" pos="${X} 0 ${Z}">
        <joint name="wheel" axis="0 -1 0" armature=".01"/>
        <geom type="cylinder" size="${DRUM} .025" pos="0 .05 0" euler="90 0 0" mass=".3" material="wood"/>
        <geom type="cylinder" size="${DRUM + 0.018} .004" pos="0 .078 0" euler="90 0 0" mass=".1" material="graphite"/>
        <geom type="cylinder" size="${DRUM + 0.018} .004" pos="0 .024 0" euler="90 0 0" mass=".1" material="graphite"/>
      </body>
      <body name="giant" pos="${START} .05 0">
        <joint name="giant" type="slide" axis="-1 0 0" damping="80"/>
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
    </worldbody>
    <equality>
      <joint joint1="motor" joint2="wheel" polycoef="0 ${RATIO[gears.value]} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
      <joint joint1="giant" joint2="wheel" polycoef="0 ${DRUM} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
    </equality>
    <actuator><general name="motor" joint="motor" ctrlrange="0 1" gainprm="${STALL}" biastype="affine" biasprm="0 0 ${-STALL / FREE}"/></actuator>`);
  },
  start({ sim, controls, viz, hud, rng, fail, tell, sfx }) {
    const isWorm = controls.gears.value === 'worm', ratio = RATIO[controls.gears.value];
    const motor = sim.actuator('motor'), rope = sim.joint('giant'), giant = sim.body('giant'), wheel = sim.body('wheel'), shaft = sim.body('motor');
    const dof = sim.model.jnt_dofadr[sim.joint('motor').id];
    const big = viz.add(gear(isWorm ? 24 : 40, WHEEL, 0.03, 'brass'));
    const small = viz.add(isWorm ? worm(0.17, SCREW, PITCH, 'player') : gear(8, WHEEL / 5, 0.03, 'player', 0));
    const face = viz.face(giant, v(0.07, -0.082, 0.53), 0.075);
    const zone = viz.zone('box', v(0.02, 0.2, 0.05), v(START - GOAL - 0.14, 0.05, 0.05));
    const string = viz.line('signal', { width: 0.008 }), force = viz.arrow('force', { scale: 0.0017, unit: 'N' });
    const spin = viz.twist('torque', { full: STALL, radius: 0.07 });
    const heatGauge = hud.gauge({ label: 'Motor heat', unit: '%', min: 0, max: 100, digits: 0, color: 'danger' });
    const plot = hud.plot({ label: 'Rope won', unit: 'cm', min: -20, max: 50, seconds: 12, lines: [{ label: 'Rope', color: 'signal' }], goal: [GOAL * 100, 50] });
    const pullBy = new Vector3(), a = v(X, 0.05, Z + DRUM), b = v(0, 0.05, Z + DRUM), chest = v(0, -0.12, 0.33), axis = new Vector3();
    const casing = isWorm ? v(X - 0.17, -0.05, shaft.pos.z) : v(X, -0.06, shaft.pos.z), status = viz.label('', 'danger');
    let pull = 0, started = false, yanking = false, left = 2.2, heat = 0, hot = false, over = false, rests = 0;
    return {
      yanking: () => yanking,
      left: () => left,
      step(dt) {
        started ||= controls.pull.value || sim.time > 2;
        if (started && !over && (left -= dt) <= 0) {
          yanking = !yanking;
          left = yanking ? rng.range(1.2, 1.9) : rng.range(1.5, 2.4);
          if (yanking) sfx('whoosh', 0.4);
        }
        pull += Math.max(-600 * dt, Math.min(600 * dt, (over || !started ? 0 : yanking ? YANK : CALM) - pull));
        giant.push(pullBy.set(pull, 0, 0));
        // The rope presses the wheel on the thread, and the thread rubs.
        if (isWorm) sim.model.dof_frictionloss[dof] = 0.01 + (FRICTION * pull * DRUM) / ratio;
        motor.ctrl = controls.pull.value && !over ? 1 : 0;
        if (started && !over && !motor.ctrl) rests += dt;
        const load = motor.ctrl ? motor.force / STALL : 0;
        heat += (0.62 * load * load - 0.13 * heat) * dt;
        if (!hot && heat > 0.65) tell('The motor is getting hot. Let go while the giant yanks.');
        hot = heat > (hot ? 0.4 : 0.65);
        if (over) return;
        if (heat >= 1) {
          viz.puff(casing, undefined, { count: 14, size: 0.05 });
          fail('The motor burned out: it pushed on while it could not turn.');
        } else if (rope.pos < -LOST) fail('The giant spun your motor backwards. These gears cannot hold.');
        else if (rope.pos >= GOAL) {
          over = true;
          viz.pop('Pulled over!', giant.pos.clone().setZ(0.7), 'goal');
          sfx('ding');
        }
        plot.push(rope.pos * 100);
      },
      progress: () => (over ? 1 : Math.min(0.99, Math.max(0, rope.pos / GOAL))),
      live(m) {
        m.n_wheel = rope.pos / DRUM / TAU;
        m.N = ratio;
        m.n_motor = m.n_wheel * ratio;
        m.worm = isWorm ? 1 : 0;
        m.pulling = motor.ctrl;
        m.giant = pull;
        m.rests = rests;
      },
      frame() {
        follow(big, wheel);
        follow(small, shaft);
        if (!isWorm) small.rotateY(-Math.PI / 8);
        b.x = giant.pos.x - 0.2;
        string.set(a, b);
        chest.x = giant.pos.x + 0.16;
        force.set(chest, pullBy.set(pull, 0, 0));
        // The orange arrow is the giant's pull, the violet one the motor's torque.
        spin.set(casing, isWorm ? axis.set(motor.ctrl ? motor.force : 0, 0, 0) : axis.set(0, motor.ctrl ? motor.force : 0, 0));
        heatGauge.set(heat * 100);
        status.visible = heat > 0.45;
        status.text = hot ? 'Too hot!' : 'Warm';
        status.at(casing, -0.12);
        zone.fill = Math.max(0, rope.pos / GOAL);
        face.mood = over ? 'dizzy' : yanking ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const rope = s.sim.joint('giant');
    s.say('Plain gears pull well. But let go, and the rope turns the motor.');
    yield s.hold('pull', 1);
    yield s.until(() => rope.pos < -0.04);
    yield s.set('gears', 'worm');
    s.say('The worm can turn the wheel, but the wheel cannot turn the worm.');
    yield s.wait(0.6);
    for (let i = 0; i < 30; i++) {
      const { run } = s;
      yield s.hold('pull', () => run.yanking() || run.progress() >= 1);
      if (run.progress() >= 1) break;
      if (i === 0) s.say('He yanks: rest. The worm holds without any power.');
      yield s.until(() => !run.yanking());
      yield s.wait(0.2);
      if (i === 0) s.say('Pull while his arrow is short. Rest while he yanks.');
    }
    yield s.wait(0.5);
  },
});
