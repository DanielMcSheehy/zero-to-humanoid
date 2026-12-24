import { CylinderGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { ART, Flow, wire } from './l4-power-parts.ts';
import type { Path } from './l4-power-parts.ts';

const VOLTS = 12, RISE = 0.3; // battery, and metres from the ground to the beam
/** Two hoists. ohm: the motor's winding. grip: newtons per ampere, and also volts per m/s, as in every DC motor. */
const HOISTS = [
  { x: -0.42, kg: 2, ohm: 6, grip: 40, half: 0.075 },
  { x: 0.42, kg: 9, ohm: 2.4, grip: 46, half: 0.1 },
] as const;
const FUSE_Y = -0.32, FUSE_Z = 0.1, SLOW = 1.5; // seconds a fuse wire takes to warm up
/** Amperes while a hoist lifts at a steady speed, and while it is stuck. */
const WORK = HOISTS.map(({ kg, grip }) => (kg * 9.81) / grip), JAM = HOISTS.map(({ ohm }) => VOLTS / ohm);
const BURN = 1.1; // seconds a stuck motor survives
const FLOOR = 0.012, DRUM = 0.68;
const paths = HOISTS.map(({ x }): Path => [[Math.sign(x) * 0.13, FUSE_Y, FUSE_Z], [Math.sign(x) * 0.66, FUSE_Y, FUSE_Z], [Math.sign(x) * 0.66, 0.05, FUSE_Z], [Math.sign(x) * 0.66, 0.05, DRUM], [x + Math.sign(x) * 0.09, 0.05, DRUM]]);

export default defineChallenge({
  hook: 'One of these parts costs a penny. Make sure that one dies.',
  goal: 'Lift until the hoist jams: only the fuse may burn. Save both motors.',
  why: 'A stuck robot joint draws many times its normal current. The fuse opens before motor, wires or battery burn.',
  hints: ['Hold Lift all the way into the beam and watch the current.', 'Blows on the way up: too small. Motor burns at the beam: too big.', 'Left hoist: about 0.9 A. The bigger right one: about 2.2 A.'],
  simplified: 'The heat in the fuse and in the motor is a small model. Loads, speed and the jam are MuJoCo.',
  camera: { from: [-0.07, -2.3, 1], look: [-0.07, 0, 0.38] },
  mat: { size: [1.7, 1.1] },
  controls: {
    fuse: { type: 'slider', label: 'Fuse', min: 0.2, max: 5, value: 0.4, step: 0.1, unit: 'A', keys: ['KeyA', 'KeyD'] },
    lift: { type: 'hold', label: 'Lift', key: 'Space' },
  },
  mjcf: bench(`${ART}
    <worldbody>
      ${HOISTS.map(({ x, kg, half }, i) => `
        <geom class="art" type="box" size=".012 .02 .37" pos="${x - 0.17} .12 .37" material="shell"/><geom class="art" type="box" size=".012 .02 .37" pos="${x + 0.17} .12 .37" material="shell"/>
        <geom class="art" type="box" size=".19 .02 .014" pos="${x} .12 .75" material="shell"/>
        <geom name="beam${i}" type="box" size=".17 .05 .012" pos="${x} .07 ${FLOOR + 2 * half + RISE + 0.022}" material="iron" solref=".01 1"/>
        <body name="load${i}" pos="${x} 0 ${FLOOR + half}">
          <joint name="load${i}" type="slide" axis="0 0 1" range="0 1" armature="40" limited="true"/>
          <geom type="box" size="${half} .07 ${half}" mass="${kg}" material="${i ? 'sky' : 'mint'}"/>
          <site name="hook${i}" pos="0 -.03 ${half}"/>
        </body>
        <body pos="${x} -.03 ${DRUM}">
          <joint name="drum${i}" axis="0 1 0"/>
          <geom class="art" type="cylinder" size=".03 .03" euler="90 0 0" material="wood"/><geom class="art" type="box" size=".034 .032 .005" material="graphite"/>
        </body>
        <geom name="motor${i}" class="art" type="cylinder" size="${half * 0.75} .05" pos="${x} .06 ${DRUM}" euler="90 0 0" material="steel"/>
        <site name="rope${i}" pos="${x} -.03 ${DRUM}"/>
        ${wire(paths[i])}`).join('')}
      <geom class="art" type="capsule" size=".05 .1" pos="0 ${FUSE_Y} ${FUSE_Z}" euler="0 90 0" material="glass"/>
      ${[-1, 1].map((side) => `<geom class="art" type="cylinder" size=".055 .02" pos="${side * 0.12} ${FUSE_Y} ${FUSE_Z}" euler="0 90 0" material="steel"/>
        <geom class="art" type="box" size=".018 .03 .025" pos="${side * 0.12} ${FUSE_Y} .025" material="graphite"/>`).join('')}
    </worldbody>
    <tendon>${HOISTS.map((_, i) => `<spatial width=".004" material="graphite"><site site="rope${i}"/><site site="hook${i}"/></spatial>`).join('')}</tendon>
    <equality>${HOISTS.map((_, i) => `<joint joint1="drum${i}" joint2="load${i}" polycoef="0 33 0 0 0"/>`).join('')}</equality>`),

  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const { fuse, lift } = controls;
    const hoists = HOISTS.map((spec, i) => ({
      ...spec, warm: 0, motor: `motor${i}`, joint: sim.joint(`load${i}`), body: sim.body(`load${i}`), flow: new Flow(viz, paths[i]),
      face: viz.face(sim.body(`load${i}`), v(0, -0.072, 0.01), spec.half * 0.62), top: v(spec.x, -0.05, DRUM),
    }));
    // The wire in the fuse: two stubs, and the middle part that melts.
    const metal = new MeshStandardMaterial({ color: 0xb9c1cf, roughness: 0.4 });
    const pieces = [-0.07, 0, 0.07].map((x) => {
      const piece = viz.add(new Mesh(new CylinderGeometry(1, 1, x ? 0.06 : 0.08, 12).rotateZ(Math.PI / 2), metal));
      piece.position.set(x, FUSE_Y, FUSE_Z);
      return piece;
    });
    const plot = hud.plot({ label: 'Current', unit: 'A', min: 0, max: 5.5, seconds: 6, lines: [{ label: 'Motor', color: 'electric' }, { label: 'Fuse size', color: 'player' }] });
    const temp = hud.gauge({ label: 'Motor heat', unit: '%', min: 0, max: 100, color: 'danger' });
    const middle = v(0, FUSE_Y, FUSE_Z), price = viz.label('', 'electric'), spark = { count: 12, size: 0.025, spread: 0.6 }, smoke = { count: 1, size: 0.04, spread: 0.2 }, up = v(0, 0, 0.7);
    let turn = 0, melt = 0, whole = true, stuck = 0, amps = 0, burned = false, puffIn = 0;
    const sizes = [0, 0]; // of the two fuses that did their job
    return {
      turn: () => turn,
      ready: () => whole && hoists[Math.min(turn, 1)].joint.pos < 0.01,
      step(dt) {
        const busy = lift.value && whole && !burned && turn < 2;
        fuse.enabled = !lift.value && !burned; // nobody swaps a fuse under load
        amps = 0;
        for (let i = 0; i < hoists.length; i++) {
          const h = hoists[i], on = busy && i === turn;
          if (on) amps = Math.max(0, (VOLTS - h.grip * h.joint.vel) / h.ohm);
          const force = on ? h.grip * amps : -120 * h.joint.vel; // without power a brake lets the load down gently
          h.joint.push(force);
          const stall = VOLTS / h.ohm, share = on ? amps / stall : 0;
          h.warm = Math.max(0, h.warm + (share * share / BURN - 0.25 * h.warm * (on ? 0 : 1)) * dt);
          h.flow.move(on ? amps * dt * 0.25 : 0);
        }
        plot.push(amps, fuse.value);
        const h = hoists[Math.min(turn, 1)];
        stuck = busy && h.joint.pos > RISE - 0.01 && h.joint.vel < 0.03 ? stuck + dt : 0;
        if (stuck > 0 && stuck <= dt) sfx('thud');

        if (whole) melt += ((amps / fuse.value) ** 2 - melt) * dt / SLOW;
        else if (!lift.value && h.joint.pos < 0.01) {
          whole = true;
          melt = 0;
          sfx('tap');
        }
        if (whole && melt >= 1) {
          whole = false;
          plot.mark(stuck > 0 ? 'goal' : 'danger');
          viz.puff(middle, undefined, spark);
          sfx('pop');
          if (stuck > 0) {
            viz.pop('Motor saved!', h.top, 'goal');
            sfx('ding');
            sizes[turn] = fuse.value;
            if (++turn === 1) tell('Saved. Now the big hoist: it needs more current.');
          } else tell('The fuse blew during normal work: too small.');
        }
        if (h.warm >= 1 && !burned) {
          burned = true;
          fail('The motor burned and the fuse did nothing: it was too big.');
        }
        puffIn -= dt;
        if ((burned || h.warm > 0.75) && puffIn <= 0) {
          puffIn = 0.12;
          viz.puff(h.top, up, smoke);
        }
      },
      live(n) {
        n.I = amps;
        n.F = fuse.value;
        n.h = (amps / fuse.value) ** 2;
        n.melt = whole ? Math.min(1, melt) : 1;
        [n.small, n.big] = sizes;
        [n.work1, n.work2] = WORK;
        [n.jam1, n.jam2] = JAM;
      },
      progress: () => (turn === 2 ? 1 : (turn + Math.min(0.9, (3 * hoists[turn].joint.pos))) / 2),
      frame() {
        const r = 0.004 + 0.005 * fuse.value, hot = whole ? Math.min(1, melt) : 0;
        for (const piece of pieces) piece.scale.set(1, r, r);
        pieces[1].visible = whole;
        metal.color.setHex(hot > 0.1 ? heat(0.4 + 0.6 * hot) : 0xb9c1cf);
        metal.emissive.copy(metal.color);
        metal.emissiveIntensity = hot;
        price.text = whole ? `${fuse.value.toFixed(1)} A fuse` : 'Blown';
        price.color = whole ? 'electric' : 'danger';
        price.at(middle, 0.1);
        temp.set(Math.min(100, hoists[Math.min(turn, 1)].warm * 100));
        for (let i = 0; i < hoists.length; i++) {
          const { warm, motor, face, flow } = hoists[i];
          viz.tint(motor, warm > 0.1 ? heat(0.4 + 0.6 * warm) : 0xb9c1cf, Math.min(1, warm));
          face.mood = turn > i ? 'happy' : i === turn && burned ? 'dizzy' : i === turn && stuck > 0 ? 'worried' : 'calm';
          flow.draw();
        }
      },
    };
  },
  *solution(s) {
    const { ready, turn } = s.run;
    s.say('A thin fuse blows as soon as the motor works.');
    yield s.hold('lift', 1.2);
    yield s.until(ready);
    s.say('It must carry the lift, but not the jam.');
    yield s.set('fuse', 0.9, 0.8);
    yield s.hold('lift', () => turn() === 1);
    s.say('Stuck: the current jumps, the fuse dies, the motor lives.');
    yield s.wait(1.8);
    s.say('A bigger motor draws more, so it gets a bigger fuse.');
    yield s.set('fuse', 2.2, 0.8);
    yield s.hold('lift', () => turn() === 2);
  },
});
