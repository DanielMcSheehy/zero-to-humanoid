import { CylinderGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { ART, Flow, wire } from './l4-power-parts.ts';
import type { Path } from './l4-power-parts.ts';

const VOLTS = 12, RISE = 0.3; // battery, and metres from the ground to the beam
/** Three jobs. Every try gives their motors other currents: `work` amperes to lift, and `jam` times as much when stuck.
 * `rotor` is the inertia of the motor, seen from the rope, in kg: it takes about 0.25 s and extra current to get up to speed. */
const HOISTS = [
  { x: -0.5, kg: 2, half: 0.07, rotor: 65, work: [0.5, 0.8] },
  { x: 0, kg: 9, half: 0.1, rotor: 200, work: [2.1, 2.7] },
  { x: 0.5, kg: 5, half: 0.085, rotor: 130, work: [1.1, 1.6] },
] as const;
const JAM = [3.2, 4] as const;
const FUSE_Y = -0.36, FUSE_Z = 0.1, SLOW = 1.5; // seconds a fuse wire takes to warm up
const BURN = 1.4, REPAIR = 2; // seconds a stuck motor survives, and seconds until a new one is there
const FLOOR = 0.012, DRUM = 0.68;
const paths = HOISTS.map(({ x }): Path => {
  const side = Math.sign(x) || 1, out = x + side * 0.235;
  return [[side * 0.13, FUSE_Y, FUSE_Z], [out, FUSE_Y, FUSE_Z], [out, 0.05, FUSE_Z], [out, 0.05, DRUM], [x + side * 0.08, 0.05, DRUM]];
});

export default defineChallenge({
  hook: 'One of these parts costs a penny. Make sure that one dies.',
  goal: 'Lift four times into the beam. Only the fuse may burn, never the motor.',
  why: 'A stuck robot joint draws many times its normal current. The fuse opens before motor, wires or battery burn.',
  hints: ['Lift a little, let go, and see how warm the wire got. Then swap the fuse.', 'It should get warm while lifting, and melt fast when the box is stuck.', 'Glows on the way up: thicker. Stays cool at the beam: thinner.'],
  simplified: 'A real 1 A fuse carries 1 A for ever and melts fast from about 2 A. Heat here is a small model. Loads, speed and the jam are MuJoCo.',
  camera: { from: [0, -2.4, 1], look: [0, 0, 0.4] },
  mat: { size: [1.7, 1.1] },
  controls: {
    fuse: { type: 'slider', label: 'Fuse', min: 0.2, max: 9, value: 0.4, step: 0.1, unit: 'A', keys: ['KeyA', 'KeyD'] },
    lift: { type: 'hold', label: 'Lift', key: 'Space' },
  },
  mjcf: bench(`${ART}
    <worldbody>
      ${HOISTS.map(({ x, kg, half, rotor }, i) => `
        <geom class="art" type="box" size=".012 .02 .37" pos="${x - 0.16} .12 .37" material="shell"/><geom class="art" type="box" size=".012 .02 .37" pos="${x + 0.16} .12 .37" material="shell"/>
        <geom class="art" type="box" size=".18 .02 .014" pos="${x} .12 .75" material="shell"/>
        <geom name="beam${i}" type="box" size=".16 .05 .012" pos="${x} .07 ${FLOOR + 2 * half + RISE + 0.022}" material="iron" solref=".01 1"/>
        <body name="load${i}" pos="${x} 0 ${FLOOR + half}">
          <joint name="load${i}" type="slide" axis="0 0 1" range="0 1" armature="${rotor}" limited="true"/>
          <geom type="box" size="${half} .07 ${half}" mass="${kg}" material="${(['mint', 'sky', 'rose'] as const)[i]}"/>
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

  start({ sim, controls, viz, hud, tell, sfx, rng }) {
    const { fuse, lift } = controls;
    const machines = HOISTS.map(({ x, half }, i) => ({
      warm: 0, motor: `motor${i}`, joint: sim.joint(`load${i}`), body: sim.body(`load${i}`), flow: new Flow(viz, paths[i]),
      face: viz.face(sim.body(`load${i}`), v(0, -0.072, 0.01), half * 0.62), top: v(x, -0.05, DRUM),
    }));
    // Every hoist once, then one of them again with another motor. Nobody knows the order.
    const order = [0, 1, 2];
    for (let i = 2; i > 0; i--) {
      const k = rng.int(i + 1);
      [order[i], order[k]] = [order[k], order[i]];
    }
    const jobs = [...order, order[rng.int(2)]].map((i) => {
      // The motor follows from its two currents. grip: newtons per ampere, and also volts per m/s, as in every DC motor.
      const { kg, work: range } = HOISTS[i], work = Math.round(rng.range(range[0], range[1]) * 10) / 10, jam = Math.round(work * rng.range(JAM[0], JAM[1]) * 10) / 10;
      return { machine: machines[i], work, jam, ohm: VOLTS / jam, grip: (kg * 9.81) / work, size: 0, felt: 0, known: 0 }; // felt and known: the currents that the player has seen
    });
    const last = jobs.length - 1;
    // The wire in the fuse: two stubs, and the middle part that melts.
    const metal = new MeshStandardMaterial({ color: 0xb9c1cf, roughness: 0.4 });
    const pieces = [-0.07, 0, 0.07].map((x) => {
      const piece = viz.add(new Mesh(new CylinderGeometry(1, 1, x ? 0.06 : 0.08, 12).rotateZ(Math.PI / 2), metal));
      piece.position.set(x, FUSE_Y, FUSE_Z);
      return piece;
    });
    const plot = hud.plot({ label: 'Current', unit: 'A', min: 0, max: 11, seconds: 6, lines: [{ label: 'Motor', color: 'electric' }, { label: 'Fuse size', color: 'player' }] });
    const temp = hud.gauge({ label: 'Motor heat', unit: '%', min: 0, max: 100, color: 'danger' });
    const middle = v(0, FUSE_Y, FUSE_Z), price = viz.label('', 'player'), lifting = viz.label('', 'electric'), stalled = viz.label('', 'danger'), spark = { count: 12, size: 0.025, spread: 0.6 }, smoke = { count: 1, size: 0.04, spread: 0.2 }, up = v(0, 0, 0.7);
    let turn = 0, melt = 0, whole = true, stuck = 0, amps = 0, broken = 0, puffIn = 0;
    return {
      turn: () => turn,
      sign: () => ({ work: jobs[Math.min(turn, last)].work, jam: jobs[Math.min(turn, last)].jam }),
      step(dt) {
        const busy = lift.value && whole && broken <= 0 && turn < jobs.length;
        fuse.enabled = !lift.value && broken <= 0; // nobody swaps a fuse under load
        const before = stuck;
        amps = 0;
        const h = jobs[Math.min(turn, last)], { joint, top } = h.machine;
        for (const m of machines) {
          const on = busy && m === h.machine;
          if (on) amps = Math.max(0, (VOLTS - h.grip * joint.vel) / h.ohm);
          m.joint.push(on ? h.grip * amps : -120 * m.joint.vel); // without power a brake lets the load down gently
          const share = on ? amps / h.jam : 0;
          m.warm = Math.max(0, m.warm + (share * share / BURN - 0.25 * m.warm * (on ? 0 : 1)) * dt);
          m.flow.move(on ? Math.min(amps, 6) * dt * 0.2 : 0);
        }
        plot.push(amps, fuse.value);
        stuck = busy && joint.pos > RISE - 0.01 && joint.vel < 0.03 ? stuck + dt : 0;
        if (stuck > 0 && stuck <= dt) sfx('thud');
        // The two currents of a motor are written on its hoist once the player has seen them.
        if (busy && !stuck && joint.pos > 0.04) h.felt = h.work;
        if (stuck > 0.15) h.known = h.jam;

        if (whole) melt += ((amps / fuse.value) ** 2 - melt) * dt / SLOW;
        else if (!lift.value) {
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
            viz.pop('Motor saved!', top, 'goal');
            sfx('ding');
            h.size = fuse.value;
            h.known = h.jam; // a quick fuse melts before the reading above
            stuck = 0;
            if (++turn < jobs.length) tell('Saved. The next hoist has another motor: try how much it pulls.');
          } else {
            // The first blow shows what this motor pulls. After that, the number is on the hoist.
            tell(h.felt > 0 ? `Too thin: this motor pulls ${h.felt.toFixed(1)} A for lifting, and more to get going.${turn > 0 ? ' One hoist back.' : ''}` : 'Too thin: the wire melted while the motor only worked.');
            if (h.felt > 0 && turn > 0) turn--;
            h.felt = h.work;
          }
        }
        if (broken > 0 && (broken -= dt) <= 0) {
          h.machine.warm = 0;
          if (turn > 0) turn--;
          tell(jobs[turn] === h ? 'A new motor. Try another fuse.' : 'A new motor is in. One hoist back.');
        } else if (h.machine.warm >= 1 && broken <= 0) {
          broken = REPAIR;
          tell('The motor burned, and the wire was still whole: too thick.');
          sfx('pop');
        } else if (before > 0.2 && !busy && whole && broken <= 0) tell('Hold on: the fuse has to do this without you.');
        puffIn -= dt;
        if ((broken > 0 || h.machine.warm > 0.75) && puffIn <= 0) {
          puffIn = 0.12;
          viz.puff(top, up, smoke);
        }
      },
      live(n) {
        n.I = amps;
        n.F = fuse.value;
        n.h = (amps / fuse.value) ** 2;
        n.melt = whole ? Math.min(1, melt) : 1;
        const h = jobs[Math.min(turn, last)];
        n.work = h.felt;
        n.jam = h.known;
        n.size = h.size;
        n.left = jobs.length - turn;
      },
      progress: () => (turn === jobs.length ? 1 : (turn + Math.min(0.9, 3 * jobs[turn].machine.joint.pos)) / jobs.length),
      frame() {
        const r = 0.004 + 0.003 * fuse.value, hot = whole ? Math.min(1, melt) : 0;
        for (const piece of pieces) piece.scale.set(1, r, r);
        pieces[1].visible = whole;
        metal.color.setHex(hot > 0.1 ? heat(0.4 + 0.6 * hot) : 0xb9c1cf);
        metal.emissive.copy(metal.color);
        metal.emissiveIntensity = hot;
        price.text = whole ? `${fuse.value.toFixed(1)} A fuse` : 'Blown';
        price.color = whole ? 'player' : 'danger';
        price.at(middle, -0.11);
        temp.set(Math.min(100, jobs[Math.min(turn, last)].machine.warm * 100));
        const { felt, known, machine } = jobs[Math.min(turn, last)];
        lifting.visible = turn < jobs.length && felt > 0;
        stalled.visible = turn < jobs.length && known > 0;
        lifting.at(machine.top, 0.2).text = `lifting ${felt.toFixed(1)} A`;
        stalled.at(machine.top, 0.11).text = `stuck ${known.toFixed(1)} A`;
        for (const m of machines) {
          viz.tint(m.motor, m.warm > 0.1 ? heat(0.4 + 0.6 * m.warm) : 0xb9c1cf, Math.min(1, m.warm));
          const mine = turn < jobs.length && m === machine;
          m.face.mood = mine && broken > 0 ? 'dizzy' : mine && stuck > 0 ? 'worried' : mine ? 'calm' : 'happy';
          m.flow.draw();
        }
      },
    };
  },
  *solution(s) {
    const { sign, turn } = s.run;
    s.say('A thin wire glows and melts while the motor only works.');
    yield s.hold('lift', 0.8);
    yield s.wait(1);
    for (const text of ['Thicker: it gets warm on the way up, and melts when the box is stuck.', 'Another motor pulls another current. Try a little, then swap.', 'Warm while it works, gone when it is stuck.', 'Same hoist, new motor: feel it again.']) {
      const now = turn();
      s.say(text);
      yield s.set('fuse', 1.8 * sign().work, 1);
      yield s.wait(0.3);
      yield s.hold('lift', () => turn() > now);
      yield s.wait(1);
    }
  },
});
