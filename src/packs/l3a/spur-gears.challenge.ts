import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { gear } from './l3a-gears-parts.ts';

/** Light, middle and heavy: disc size, masses, and the gear that lifts them fastest. */
const LOADS = [
  { r: 0.04, of: [0.4, 0.5, 0.6], best: 24 },
  { r: 0.06, of: [1.8, 2, 2.2], best: 16 },
  { r: 0.085, of: [5.2, 5.6], best: 8 },
] as const;
const ORDER = [0, 1, 0, 2, 0, 1, 0] as const, TIME = 40; // what comes, and the seconds for all of it
const TEETH = 48, SIZES = [8, 12, 16, 20, 24]; // teeth of both gears together, and the motor gears to choose from
const GAP = 0.3; // metres between the two shafts
const ARM = 0.42, LOW = -50, TOP = 58, DEG = Math.PI / 180;
const STALL = 7, FREE = 3; // the motor: N·m at standstill, rad/s without a load
const X = -0.02, Z = 0.42; // the shoulder

export default defineChallenge({
  hook: 'One small motor for feathers and monsters. Shift gears like on a bike.',
  goal: 'Hold Lift and shift: ring the bell with 7 dumbbells before the time is up.',
  why: 'Motors like to spin fast and weak. Nearly every robot joint has gears that make them slow and strong.',
  hints: ['The arm hangs still? A smaller motor gear makes it stronger.', 'The arm is light and still slow? A bigger motor gear makes it faster.', 'Shift while the arm comes down: the next dumbbell is already on it.'],
  simplified: 'The teeth are drawn. The physics joins the two shafts with an exact gear ratio, without play or friction.',
  camera: { from: [0.04, -1.95, 0.8], look: [0.04, 0, 0.52] },
  mat: { size: [1.3, 0.8] },
  controls: {
    teeth: { type: 'slider', label: 'Motor gear teeth', min: 8, max: 24, value: 16, step: 4, keys: ['ArrowLeft', 'ArrowRight'] },
    lift: { type: 'hold', label: 'Lift', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <body name="robot">
        <geom type="box" size=".2 .06 .03" pos="${X - 0.1} .13 .03" material="graphite"/>
        <geom type="box" size=".05 .04 .16" pos="${X} .13 .2" material="graphite"/>
        <geom type="box" size=".16 .06 .17" pos="${X} .13 ${Z}" material="shell"/>
        <geom type="box" size=".05 .05 .05" pos="${X - GAP} .1 ${Z}" material="graphite"/>
        <geom type="box" size=".1 .03 .025" pos="${X - 0.2} .14 ${Z}" material="graphite"/>
        <geom type="cylinder" size=".03 .03" pos="${X} .13 ${Z + 0.2}" material="graphite"/>
        <geom type="box" size=".11 .07 .075" pos="${X} .11 ${Z + 0.3}" material="shell"/>
        <geom type="cylinder" size=".016 .07" pos="${X} -.01 ${Z}" euler="90 0 0" material="steel"/>
        <geom type="cylinder" size=".014 .07" pos="${X - GAP} -.01 ${Z}" euler="90 0 0" material="steel"/>
      </body>
      <body name="motor" pos="${X - GAP} -.03 ${Z}">
        <joint name="motor" axis="0 -1 0" armature=".002"/>
        <geom type="cylinder" size=".03 .01" mass=".05" group="3" euler="90 0 0"/>
      </body>
      <body name="arm" pos="${X} .04 ${Z}">
        <joint name="arm" axis="0 -1 0" range="${LOW} 66" armature=".01" solreflimit=".01 1"/>
        <geom type="capsule" size=".026" fromto="0 0 0 ${ARM} 0 0" mass=".3" material="sky"/>
        <geom type="sphere" size=".045" mass=".01" material="graphite"/>
        <body name="load" pos="${ARM} -.03 0">
          <geom type="sphere" size=".02" mass=".5" material="graphite"/>
          ${LOADS.map(({ r }, i) => `
          <geom name="bar_${i}" type="cylinder" size=".012 .09" euler="90 0 0" mass="0" material="steel"/>
          <geom name="front_${i}" type="cylinder" size="${r} .02" pos="0 -.075 0" euler="90 0 0" mass="0" material="iron"/>
          <geom name="back_${i}" type="cylinder" size="${r} .02" pos="0 .075 0" euler="90 0 0" mass="0" material="iron"/>`).join('')}
        </body>
      </body>
      <geom type="capsule" size=".008" fromto="${X} .11 ${Z + 0.34} ${X} .11 ${Z + 0.56}" material="steel"/>
      <geom type="capsule" size=".008" fromto="${X} .11 ${Z + 0.56} ${X + 0.23} 0 ${Z + 0.56}" material="steel"/>
      <geom name="bell" type="ellipsoid" size=".05 .05 .035" pos="${X + (ARM + 0.02) * Math.cos(TOP * DEG)} 0 ${Z + ARM * Math.sin(TOP * DEG) + 0.15}" material="brass"/>
    </worldbody>
    <equality><joint name="mesh" joint1="arm" joint2="motor" polycoef="0 -.5 0 0 0" solref=".004 1" solimp=".99 .999 .001"/></equality>
    <actuator><general name="motor" joint="motor" ctrlrange="0 1" gainprm="${-STALL}" biastype="affine" biasprm="0 0 ${-STALL / FREE}"/></actuator>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const { teeth, lift } = controls;
    const motor = sim.joint('motor'), arm = sim.joint('arm'), drive = sim.actuator('motor'), load = sim.body('load'), mesh = sim.equality('mesh');
    const motorAt = sim.body('motor').pos.clone();
    const small = SIZES.map((n) => viz.add(gear(n, (GAP * n) / TEETH, 0.035, 'player')));
    const large = SIZES.map((n) => viz.add(gear(TEETH - n, (GAP * (TEETH - n)) / TEETH, 0.035, 'brass')));
    for (const g of small) g.position.copy(motorAt);
    for (const g of large) g.position.copy(motorAt).setX(X);
    const discs = LOADS.map((_, i) => ['bar', 'front', 'back'].map((part) => viz.scene.meshes[sim.geom(`${part}_${i}`).id]!));
    const face = viz.face(sim.body('robot'), v(X, 0.036, Z + 0.3), 0.075);
    const zone = viz.zone('ball', v(0.09, 0, 0), v(X + ARM * Math.cos(TOP * DEG), 0, Z + ARM * Math.sin(TOP * DEG)));
    const speed = viz.arrow('velocity', { scale: 0.12 });
    const push = viz.twist('torque', { full: 40, radius: 0.09 }), pull = viz.twist('torque', { full: 40, radius: 0.14 });
    const ratio = viz.label('', 'torque'), weight = viz.label('', 'force');
    const clock = hud.gauge({ label: 'Time left', unit: 's', min: 0, max: TIME, digits: 0, color: 'signal' });
    const torque = hud.gauge({ label: 'Arm torque', unit: 'N·m', min: 0, max: 36, digits: 0, color: 'torque' });
    const front = v(motorAt.x, -0.07, Z), hub = v(X, -0.07, Z), axis = new Vector3();
    let turn = 0, phase: 'ready' | 'lift' | 'back' = 'ready', started = false, kg = 0, left: number = TIME, n = 0, k = 1, stuck = 0, told = 0;
    arm.pos = LOW * DEG;

    /** The new pair meets where the arm stands now, and turns on as fast as the arm does. */
    function fit(count: number): void {
      n = count;
      k = n / (TEETH - n);
      motor.pos = 0;
      motor.vel = -arm.vel / k;
      const at = mesh.address;
      sim.model.eq_data[at] = arm.pos;
      sim.model.eq_data[at + 1] = -k;
    }
    /** N·m that hold the load and the arm level. */
    const need = () => 9.81 * (kg * ARM + 0.3 * (ARM / 2));
    function next(): void {
      kg = rng.pick(LOADS[ORDER[turn]].of);
      sim.model.body_mass[load.id] = kg;
    }
    fit(teeth.value);
    next();
    return {
      turn: () => turn,
      best: () => LOADS[ORDER[Math.min(turn, ORDER.length - 1)]].best,
      ready: () => phase === 'ready',
      step(dt) {
        if (teeth.value !== n) {
          fit(teeth.value);
          sfx('tap');
        }
        const over = turn === ORDER.length;
        if (phase === 'ready' && lift.value && !over) {
          phase = 'lift';
          started = true;
        }
        drive.ctrl = phase === 'lift' && lift.value ? 1 : 0;
        if (phase === 'back') {
          arm.push(Math.max(-60, 30 * (-2.2 - arm.vel))); // lowered at a steady speed, whatever the gears
          if (arm.pos < (LOW + 2) * DEG) phase = 'ready';
        }
        if (over) return;
        if (started && (left -= dt) <= 0) {
          fail(`Time is up after ${turn} of ${ORDER.length} bells. Every load has a gear that lifts it fastest.`);
          return;
        }
        if (phase !== 'lift') return;
        told -= dt;
        stuck = lift.value && arm.vel < 0.1 ? stuck + dt : 0;
        if (stuck > 0.8 && told < 0) {
          tell('The motor cannot turn the arm: too little torque for this load.');
          told = 6;
        }
        if (arm.pos < TOP * DEG) return;
        viz.pop('Ding!', zone.pos, 'goal');
        sfx('ding');
        phase = 'back';
        if (++turn < ORDER.length) next();
      },
      progress: () => turn / ORDER.length,
      live(m) {
        m.N_motor = n;
        m.N_arm = TEETH - n;
        m.T_motor = Math.max(0, -drive.force);
        m.T_arm = m.T_motor / k;
        m.kg = kg;
        m.need = need();
        m.left = left;
        m.won = turn === ORDER.length ? 1 : 0;
      },
      frame() {
        for (let i = 0; i < discs.length; i++) for (let j = 0; j < 3; j++) discs[i][j].visible = i === ORDER[Math.min(turn, ORDER.length - 1)];
        const a = motor.pos, big = TEETH - n;
        for (let i = 0; i < SIZES.length; i++) {
          small[i].visible = large[i].visible = SIZES[i] === n;
          small[i].rotation.y = -a;
          large[i].rotation.y = a * k - Math.PI - Math.PI / big;
        }
        push.set(front, axis.set(0, -drive.force, 0));
        pull.set(hub, axis.set(0, drive.force / k, 0));
        ratio.text = `${n} : ${big} teeth`;
        ratio.at(motorAt, -0.23);
        weight.number(kg, 'kg', 1).at(load.pos, -0.13);
        speed.set(load.pos, load.vel);
        clock.set(Math.max(0, left));
        torque.set(Math.max(0, -drive.force / k));
        zone.visible = turn < ORDER.length;
        face.mood = turn === ORDER.length || phase === 'back' ? 'happy' : stuck > 0.4 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    while (s.run.progress() < 1) {
      const { run } = s, turn = run.turn(), best = run.best();
      s.say(best === 24 ? 'Light load: a big motor gear makes the arm fast.' : best === 8 ? 'Heavy load: a small motor gear trades speed for torque.' : 'In between: some speed and some torque.');
      yield s.set('teeth', best, 0.5);
      yield s.until(() => run.ready());
      yield s.hold('lift', () => run.turn() > turn);
    }
  },
});
