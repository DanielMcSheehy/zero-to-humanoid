import { bench, defineChallenge, v } from '@kit';
import { ConeGeometry, Mesh, MeshBasicMaterial } from 'three';
import { HAND_SETUP, hoist, Hoist } from './l8b-fingers-hands.ts';
import { fiveFingers, FINGERS } from './l8b-soft-hands.ts';

/** Places of the candles, and between which heights their flames stand (m). They are never evenly spaced: a steady sweep of the hand should not hit them. */
const CANDLES = [0.17, 0.235, 0.3] as const, FLAMES = [0.255, 0.445] as const, APART = 0.034;
const SPRAY = 0.6, SOAK = 0.4; // s: a squirt, and how much of it a flame needs
const PUMPING = 0.4; // s that the thumb must press for full pressure
const LIT = 10; // s: these trick candles light themselves again
const WATER = 4; // squirts in a bottle
const WICK = 0.03; // m, from the wax to the middle of the flame
const HIT = { up: 0.011, side: 0.04 }; // m: how near the jet must pass
const NOZZLE = 0.19; // m: height on the bottle
const WRIST = -0.068, LOW = 0.205; // m: x of the hand, and its height when it holds the standing bottle
const Z = [LOW, 0.48] as const;
const PULL = 26; // N: the strongest pull on one finger cable
const CRUSH = 35; // N: a tighter grip squeezes the pressure out
const PUSH = 0.0065; // m: a full stroke of the pump
const LEVER = 0.027; // m: from the hinge of the trigger to its end
const STROKE = 0.4; // rad: the trigger sprays here, and is ready again below half of it

export default defineChallenge({
  hook: 'Five fingers, fourteen joints, one spray bottle. Good luck.',
  goal: 'Three fingers hold, two work: have all three trick candles out at once.',
  why: 'A hand like yours can hold a tool and work it at once. Many motors must agree, so it is the hardest to control.',
  simplified: 'One cable per finger pulls all its joints. The water jet is a straight line that puts out what it hits.',
  hints: [
    'Three fingers hold, so that the other two are free to work.',
    'For every squirt the thumb must pump until the bottle turns dark blue.',
    'Three fingers about 55%. Pump with the thumb while the hand still moves to the next flame.',
  ],
  camera: { from: [0.24, -0.92, 0.46], look: [0.1, 0, 0.26] },
  mat: { size: [0.8, 0.36] },
  controls: {
    lift: { type: 'handle', label: 'Hand up', at: [WRIST, -0.05, LOW], z: Z, knob: false, geoms: ['wrist', 'stem'] },
    three: { type: 'slider', label: 'Three fingers', min: 0, max: 100, value: 0, step: 1, unit: '%', keys: ['KeyZ', 'KeyX'] },
    thumb: { type: 'hold', label: 'Thumb', key: 'KeyT' },
    index: { type: 'hold', label: 'Index finger', key: 'Space' },
  },
  mjcf: (_, rng) => {
    // Two gaps of different size, and the rest is left below and above.
    const room = FLAMES[1] - FLAMES[0] - 2 * APART, small = 0.25 * rng.next() * room, big = (0.45 + 0.25 * rng.next()) * room, first = rng.next() * (room - small - big), under = rng.next() < 0.5;
    const flames = [0, APART + (under ? small : big), 2 * APART + small + big].map((up) => FLAMES[0] + first + up);
    const crane = hoist(fiveFingers([0.04, -0.075]), { x: [WRIST, WRIST], z: Z, at: [WRIST, LOW], beam: 0.56, posts: [-0.16, 0.37] });
    const touch = 'contype="1" conaffinity="3" friction=".7 .01 .001" condim="4" priority="1" solref=".004 1"';
    return bench(`${HAND_SETUP}
      <worldbody>${crane.body}
        ${CANDLES.map((x, i) => ({ x, z: flames[i] })).map(({ x, z }, i) => `
        <geom type="cylinder" size=".028 .006" pos="${x} 0 .006" material="graphite"/>
        <geom name="wax_${i}" type="cylinder" size=".013 ${(z - WICK) / 2}" pos="${x} 0 ${(z - WICK) / 2}" material="shell"/>
        <geom class="look" type="cylinder" size=".002 .006" pos="${x} 0 ${z - 0.025}" material="rubber"/>`).join('')}
        <body name="bottle" pos="0 0 .001"><freejoint/>
          <geom name="tank" type="cylinder" size=".036 .036" pos="0 0 .036" mass=".2" material="sky" ${touch}/>
          <geom class="look" type="cylinder" size=".026 .006" pos="0 0 .077" mass=".005" material="sky"/>
          <geom name="neck" type="cylinder" size=".017 .05" pos="0 0 .125" mass=".04" material="shell" ${touch}/>
          <geom name="head" type="box" size=".034 .014 .011" pos=".01 0 ${NOZZLE}" mass=".03" material="rose" ${touch}/>
          <geom class="look" type="cylinder" size=".006 .008" euler="0 90 0" pos=".05 0 ${NOZZLE}" mass=".003" material="graphite"/>
          <body name="trigger" pos=".03 0 .18"><joint name="trigger" axis="0 1 0" range="0 32" stiffness=".035" springref="-35" damping=".002" armature=".00003"/>
            <geom name="trigger" type="capsule" size=".0055" fromto="0 -.004 -.004 .014 -.004 -.023" mass=".003" material="player" ${touch}/>
            <geom type="capsule" size=".0055" fromto="0 .004 -.004 .014 .004 -.023" mass=".003" material="player" ${touch}/></body>
          <body name="pump" pos=".008 .016 .1525"><joint name="pump" type="slide" axis="0 -1 0" range="0 .011" stiffness="250" springref="-.01" solreflimit=".006 1" damping="1.5" armature=".002"/>
            <geom name="pump" type="capsule" size=".0058" fromto="0 .004 0 0 .0145 0" mass=".003" material="player" contype="0" conaffinity="4" friction=".7" priority="1" solref=".004 1"/></body>
        </body>
      </worldbody>${crane.sections}
      <contact><exclude body1="bottle" body2="trigger"/><exclude body1="bottle" body2="pump"/><exclude body1="trigger" body2="pump"/></contact>`);
  },

  start({ sim, controls, viz, hud, tell, sfx }) {
    const crane = new Hoist(sim, [WRIST, LOW], 0.25), bottle = sim.body('bottle'), trigger = sim.joint('trigger'), pump = sim.joint('pump'), palm = sim.body('palm');
    const motors = FINGERS.map((f) => ({ ...f, motor: sim.actuator(f.name), body: sim.body(`${f.name}_0`) }));
    const face = viz.face(sim.body('hand'), v(0, -0.032, 0.026), 0.032);
    const force = hud.gauge({ label: 'Grip', unit: 'N', min: 0, max: 45, color: 'force', digits: 0, goal: [8, CRUSH] });
    const tank = hud.gauge({ label: 'Squirts left', min: 0, max: WATER, color: 'signal', digits: 0 });
    viz.contacts({ scale: 0.0035, bodies: [bottle], max: 14 });
    const jet = Array.from({ length: 7 }, () => viz.line('signal', { width: 0.0014, shadow: false }));
    const candles = CANDLES.map((x, i) => ({ x, z: 2 * sim.geom(`wax_${i}`).pos.z + WICK }));
    const flames = candles.map(({ x, z }) => {
      const flame = new Mesh(new ConeGeometry(0.0115, 0.036, 14).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: 0xffa73d }));
      flame.position.set(x, 0, z);
      return viz.add(flame);
    });
    const burning = CANDLES.map(() => true), dark = CANDLES.map(() => 0), wet = CANDLES.map(() => 0); // s since it went out; s in this jet
    const dir = v(1, 0, 0), up = v(0, 0, 1), nozzle = v(0, 0, 0), a = v(0, 0, 0), b = v(0, 0, 0), flat = bottle.quat.clone().identity();
    let out = 0, ready = true, pushed = false, full = false, stuck = 0, grip = 0, quiet = 0, spray = 0, lean = 0, squeeze = 0, lost = 0, sad = 0, drops = 0, hold = 0, water = WATER, shown = false, charge = 0, hit = false;
    return {
      out: () => out,
      aim: () => nozzle.z,
      flame: (i: number) => candles[i].z,
      step(dt) {
        crane.to(WRIST, controls.lift.value.z, dt);
        for (const { name, motor } of motors) {
          const want = PULL * (name === 'thumb' ? (controls.thumb.value ? 0.7 : 0) : name === 'index' ? (controls.index.value ? 0.8 : 0) : controls.three.value / 100);
          motor.ctrl += Math.max(-80 * dt, Math.min(80 * dt, want - motor.ctrl));
        }
        const { pos, quat } = bottle;
        dir.set(1, 0, 0).applyQuaternion(quat);
        up.set(0, 0, 1).applyQuaternion(quat);
        nozzle.set(0.06, 0, NOZZLE).applyQuaternion(quat).add(pos);
        lean = Math.acos(Math.min(1, up.z)) * 180 / Math.PI;
        squeeze = sim.contactForce(bottle, palm);
        sad -= dt;
        // One push of the thumb, one squirt.
        stuck = (controls.thumb.value && !pushed) || (controls.index.value && ready) ? stuck + dt : 0;
        if (stuck > 0.5 && out < 3) {
          stuck = -3;
          tell(controls.thumb.value && controls.index.value ? 'One at a time: first the thumb on the pump, then the index finger.' : 'The grip is too loose: the bottle turns away. Open the hand, then grip harder.');
        }
        // The grip of the three fingers: read while the other two rest.
        quiet = controls.thumb.value || controls.index.value ? 0 : quiet + dt;
        if (quiet > 0.5) grip += (squeeze - grip) * Math.min(1, 4 * dt);
        if (full && grip > CRUSH) {
          full = false;
          charge = 0;
          sad = 1.5;
          sfx('whoosh', 0.4);
          viz.puff(a.set(0, 0, NOZZLE + 0.015).applyQuaternion(quat).add(pos), up, { count: 5, size: 0.008 });
          if (out < 3) tell('Too tight: the soft bottle leaks its pressure. Hold it with less force.');
        }
        if (pump.pos < PUSH / 2) pushed = false;
        else if (pump.pos > PUSH) {
          pushed = true;
          charge += dt;
          if (!full && charge > PUMPING && water > 0) {
            full = true;
            sfx('tap');
          }
        }
        if (trigger.pos < STROKE / 2) ready = true;
        else if (ready && trigger.pos > STROKE) {
          ready = false;
          if (!full) {
            if (water === 0) return;
            sad = 1.5;
            sfx('tap', 0.5);
            if (out < 3) tell('Click: no pressure. Press the pump with the thumb until the bottle turns dark blue.');
            return;
          }
          full = false;
          charge = 0;
          water--;
          spray = SPRAY;
          sfx('whoosh', 0.6);
          wet.fill(0);
          hit = false;
        }
        for (let i = 0; i < candles.length && out < 3; i++) {
          if (burning[i] || (dark[i] += dt) < LIT) continue;
          burning[i] = true;
          out--;
          sad = 1.5;
          sfx('pop', 0.6);
          tell('A trick candle: it lit itself again. Let the thumb pump while the hand moves.');
        }
        if (spray > 0) {
          spray -= dt;
          if ((drops -= dt) < 0) {
            drops = 0.02;
            viz.puff(nozzle, a.copy(dir).multiplyScalar(2.6), { size: 0.006, spread: 0.12 });
          }
          // The jet must stay on a flame for a moment.
          for (let i = 0; i < candles.length && out < 3; i++) {
            const { x, z } = candles[i], far = (x - nozzle.x) / Math.max(0.2, dir.x);
            if (!burning[i] || dir.x < 0.5 || Math.abs(nozzle.z + dir.z * far - z) > HIT.up || Math.abs(nozzle.y + dir.y * far) > HIT.side) continue;
            if ((wet[i] += dt) < SOAK) continue;
            burning[i] = false;
            dark[i] = 0;
            hit = true;
            hold = hold ? hold + (grip - hold) / 3 : grip;
            out++;
            viz.pop(`${out} of 3`, flames[i].position, 'goal');
            viz.puff(flames[i].position, a.set(0, 0, 0.3), { count: 5, size: 0.014, spread: 0.1 });
            sfx('ding');
          }
          if (spray <= 0 && out < 3 && (water === 0 || !hit)) {
            sad = 1.5;
            tell(water === 0 ? 'Empty. Open the hand and lower it for a new bottle.'
              : Math.max(...wet) > 0.02 ? 'Almost. Keep the hand still while it sprays.'
                : nozzle.z < candles[0].z - HIT.up ? 'Too low. Hold the bottle and lift it to a flame.' : 'Missed. Move the dotted line onto a flame.');
          }
        }
        // Fallen over, or the hand left without it: a new bottle once the hand is open and low again.
        // Pushed without a grip, the bottle turned in the open hand. Straighten it, or no later grip fits.
        if (controls.three.value < 5 && quiet > 0.25 && crane.z < LOW + 0.01 && Math.abs(dir.y) > 0.06 && lost === 0) {
          bottle.place(a.set(0, 0, 0.002), flat);
          viz.puff(a, undefined, { count: 8 });
        }
        const fallen = lean > 50 || Math.hypot(pos.x, pos.y) > 0.06;
        if (fallen && lost === 0 && water > 0) {
          sad = 2;
          tell('It got away. Open the hand and lower it for a new bottle.');
        }
        lost = fallen || water === 0 || lost > 0 ? lost + dt : 0;
        if (lost > 1 && crane.z < LOW + 0.01 && controls.three.value < 5) {
          bottle.place(a.set(0, 0, 0.002), flat);
          viz.puff(a, undefined, { count: 8 });
          sfx('pop');
          lost = 0;
          water = WATER;
          full = false;
        }
      },
      progress: () => out / 3,
      frame() {
        force.set(grip);
        tank.set(water);
        if (full !== shown) viz.tint('tank', (shown = full) ? 0x3f6fd8 : 0xa8c8e8); // under pressure
        for (let i = 0; i < jet.length; i++) {
          const from = 0.02 + i * 0.045;
          jet[i].set(a.copy(nozzle).addScaledVector(dir, from), b.copy(nozzle).addScaledVector(dir, from + 0.022));
          jet[i].visible = lean < 50;
        }
        for (let i = 0; i < flames.length; i++) {
          flames[i].visible = burning[i];
          flames[i].scale.z = 1 + 0.12 * Math.sin(17 * sim.time + 2 * i);
        }
        face.mood = out === 3 ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
      live(n) {
        n.turn = Math.max(0, trigger.pos);
        n.r = LEVER;
        n.d = n.turn * LEVER; // the way of the fingertip along with it
        n.grip = grip;
        n.full = full ? 1 : 0;
        n.hold = hold; // about the grip of the last hits
      },
    };
  },

  *solution(s) {
    s.say('Three fingers hold the bottle against the palm.');
    yield s.set('three', 55, 0.8);
    yield s.wait(0.5);
    for (let i = 0; i < CANDLES.length; i++) {
      const z = s.run.flame(i);
      s.say(i === 0 ? 'Lift until the dotted line meets a flame, and pump on the way.' : i === 1 ? 'Next flame: the thumb pumps while the hand moves.' : 'Three fingers hold while two others work.');
      yield s.all(s.set('lift', [WRIST, 0, LOW + z - NOZZLE], 1), s.hold('thumb', 0.9));
      yield s.wait(0.3);
      yield s.set('lift', [WRIST, 0, s.controls.lift.value.z + z - s.run.aim()], 0.3);
      yield s.wait(0.4);
      yield s.hold('index', 0.6);
      yield s.wait(0.4);
    }
    yield s.wait(0.5);
  },
});
