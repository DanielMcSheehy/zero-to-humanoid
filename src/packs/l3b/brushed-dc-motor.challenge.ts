import { Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { around, lightCoil } from './l3b-electric-parts.ts';

const X = -0.36, Z = 0.36; // the motor shaft, which points at the viewer
const R = 0.115; // metres from the shaft to a coil side
const DRUM = 0.02; // metres of rope per radian
const LIFT = 0.44, PULLEY = 0.72; // x of the lift, height of the pulley
const WIRE = 4; // newtons on one coil side per ampere: magnet strength x wire length
const OHM = 20; // so every volt sends 0.05 A, and pushes with 0.2 N on every wire
const COILS = [0, 1, 2] as const; // 60 degrees apart, only the first is wired at the start
const SHELF = 0.3; // how high the lift must go
const RING = -0.1, BRUSH = 0.052; // y of the ring, x of the brushes when they touch it
const HAND_VOLTS = 6, FUSE = 3; // the battery while you flip, and how many flips against the turn blow the fuse
const LIFT_KG = 0.131;
const NEEDS = [1, 1.2, 1.4, 1.6, 1.8, 2]; // N on every wire that hold each crate
const CRATES = 3; // of them are used
/** What `push` newtons on every wire can hold. The three coils add up to 6 / pi arms, on average over a turn. */
const weightOf = (push: number) => (2 * R * push * (6 / Math.PI)) / (9.81 * DRUM);

export default defineChallenge({
  hook: 'A coil between two magnets turns half a turn. Then it is stuck.',
  goal: 'Lift the robot by flipping the current. Then hold three crates still.',
  why: 'Brushes and a split ring flip the current every half turn. Toys and pumps use it: just add a battery.',
  hints: [
    'The orange arrows push the coil. Upright, they only stretch it.',
    'Flip just after the lit coil passes upright. Too early, and the push turns it back.',
    'Every volt gives 0.2 N of push. A crate that needs 3 N would take 15 V.',
  ],
  simplified: 'The magnet force on each wire is computed from the current, not from a field simulation.',
  camera: { from: [0.03, -2.1, 0.8], look: [0.03, 0, 0.37] },
  mat: { size: [1.5, 0.9] },
  controls: {
    flip: { type: 'tap', label: 'Flip current', key: 'Space' },
    volts: { type: 'slider', label: 'Battery', min: 0, max: 12, value: HAND_VOLTS, step: 0.1, unit: 'V', keys: ['ArrowDown', 'ArrowUp'] },
    release: { type: 'tap', label: 'Release brake', key: 'Enter' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".045 .07 .2" pos="${X - 0.21} .02 ${Z}" material="rose"/>
      <geom class="ghost" type="box" size=".045 .07 .2" pos="${X + 0.21} .02 ${Z}" material="sky"/>
      <geom class="ghost" type="box" size=".28 .09 .035" pos="${X} .02 .035" material="graphite"/>
      <geom class="ghost" type="box" size=".045 .02 .1" pos="${X - 0.21} .02 .1" material="graphite"/>
      <geom class="ghost" type="box" size=".045 .02 .1" pos="${X + 0.21} .02 .1" material="graphite"/>
      <geom class="ghost" type="box" size=".03 .015 .2" pos="${X} .115 .2" material="graphite"/>
      <body name="rotor" pos="${X} 0 ${Z}">
        <joint name="rotor" axis="0 -1 0" armature=".035" damping=".006"/>
        <geom class="ghost" type="cylinder" size=".012 .13" pos="0 0 0" euler="90 0 0" mass=".1" material="steel"/>
        <geom class="ghost" type="cylinder" size=".092 .05" pos="0 .02 0" euler="90 0 0" mass=".6" material="iron"/>
        ${COILS.map((k) => `<body euler="0 ${-60 * k} 0">
          <geom class="ghost" name="coil_${k}" type="box" size="${R} .056 .013" pos="0 .02 0" mass=".03"/>
          <geom class="ghost" name="end_${k}a" type="cylinder" size=".021 .058" pos="${R} .02 0" euler="90 0 0" mass=".02"/>
          <geom class="ghost" name="end_${k}b" type="cylinder" size=".021 .058" pos="${-R} .02 0" euler="90 0 0" mass=".02"/>
          <site name="side_${k}a" pos="${R} -.045 0"/><site name="side_${k}b" pos="${-R} -.045 0"/>
        </body>`).join('')}
        ${around(6, (i) => `<geom class="ghost" type="box" size=".0135 .014 .004" pos="${0.03 * Math.cos((i * Math.PI) / 3)} ${RING} ${0.03 * Math.sin((i * Math.PI) / 3)}" euler="0 ${90 - 60 * i} 0" mass=".002" material="brass"/>`)}
        <geom class="ghost" type="cylinder" size="${DRUM} .02" pos="0 -.14 0" euler="90 0 0" mass=".05" material="wood"/>
        <geom class="ghost" type="box" size=".004 .021 .018" pos="0 -.141 0" mass=".001" material="graphite"/>
      </body>
      <body name="sleeve" mocap="true" pos="${X} ${RING} ${Z}">
        <geom class="ghost" type="cylinder" size=".036 .0165" euler="90 0 0" material="brass"/>
      </body>
      <geom class="ghost" type="box" size=".014 .012 .01" pos="${X - BRUSH} ${RING} ${Z}" material="rubber"/>
      <geom class="ghost" type="box" size=".014 .012 .01" pos="${X + BRUSH} ${RING} ${Z}" material="rubber"/>
      <body name="battery" mocap="true" pos="${X} -.17 .1">
        <geom class="ghost" type="cylinder" size=".032 .05" euler="0 90 0" pos="-.012 0 0" material="graphite"/>
        <geom class="ghost" type="cylinder" size=".0325 .018" euler="0 90 0" pos=".055 0 0" material="brass"/>
        <geom class="ghost" type="cylinder" size=".012 .008" euler="0 90 0" pos=".08 0 0" material="steel"/>
      </body>
      <geom class="ghost" type="box" size=".014 .014 ${PULLEY / 2 + 0.03}" pos="${LIFT} .1 ${PULLEY / 2 + 0.03}" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".03 .012" pos="${LIFT - 0.03} -.02 ${PULLEY}" euler="90 0 0" material="steel"/>
      <geom class="ghost" type="cylinder" size=".008 .06" pos="${LIFT - 0.03} .04 ${PULLEY}" euler="90 0 0" material="graphite"/>
      <body name="lift" pos="${LIFT} -.02 .02">
        <joint name="lift" type="slide" axis="0 0 1" range="0 .47" damping="1"/>
        <geom type="box" size=".12 .06 .008" mass=".05" material="shell"/>
        <geom class="ghost" type="box" size=".006 .03 .15" pos="-.115 0 .15" mass=".01" material="shell"/>
        <geom class="ghost" type="box" size=".006 .03 .15" pos=".115 0 .15" mass=".01" material="shell"/>
        <geom class="ghost" type="box" size=".12 .03 .006" pos="0 0 .3" mass=".01" material="shell"/>
        <geom class="ghost" type="box" size=".045 .04 .05" pos="-.055 0 .06" mass=".05" material="shell"/>
        <geom class="ghost" type="sphere" size=".01" pos="-.055 0 .122" mass=".001" material="rose"/>
        <site name="hook" pos="0 0 .3"/>
      </body>
      ${NEEDS.map((need, i) => { const kg = weightOf(need) - LIFT_KG, h = 0.032 * Math.cbrt(kg); return `<body name="crate_${i}" pos="${0.62 + 0.11 * (i % 2)} ${0.1 + 0.12 * i} ${h}"><freejoint/>
        <geom type="box" size="${h} .045 ${h}" mass="${kg}" material="wood"/>
        <geom class="ghost" type="box" size="${h + 0.002} .047 .008" mass=".001" material="iron"/>
      </body>`; }).join('')}
    </worldbody>
    <equality><joint joint1="lift" joint2="rotor" polycoef="0 ${DRUM} 0 0 0" solref=".004 1"/></equality>`),
  start({ sim, controls, rng, viz, hud, tell, fail, sfx, hold }) {
    const rotor = sim.joint('rotor'), lift = sim.joint('lift'), cabin = sim.body('lift');
    const sleeve = sim.body('sleeve'), battery = sim.body('battery'), hook = sim.site('hook');
    const shaft = sim.body('rotor'), crates = NEEDS.map((_, i) => sim.body(`crate_${i}`));
    const face = viz.face(cabin, v(-0.055, -0.041, 0.07), 0.032);
    const zone = viz.zone('box', v(0.135, 0.075, 0.11), v(LIFT, -0.02, SHELF + 0.1));
    const sides = COILS.flatMap((k) => ['a', 'b'].map((end, i) => ({
      k, sign: i === 0 ? 1 : -1, site: sim.site(`side_${k}${end}`), arrow: viz.arrow('force', { scale: 0.075 }),
    })));
    const current = [0, 0, 0];
    const plot = hud.plot({ label: 'Current in the lit coil', unit: 'A', min: -0.7, max: 0.7, seconds: 5, lines: [{ label: 'Coil', color: 'electric' }] });
    const rope = viz.line('signal', { width: 0.004 }), down = viz.line('signal', { width: 0.004 });
    const wires = [viz.line('electric', { width: 0.007 }), viz.line('electric', { width: 0.007 })];
    const brushes = [v(X - BRUSH - 0.008, RING, Z - 0.008), v(X + BRUSH + 0.008, RING, Z - 0.008)];
    const poles = [v(X - 0.07, -0.17, 0.115), v(X + 0.07, -0.17, 0.115)];
    const wheel = v(LIFT - 0.02, -0.02, PULLEY + 0.03), drum = v(X, -0.14, Z + DRUM), edge = v(LIFT, -0.02, PULLEY);
    const plus = viz.label('+', 'electric'), mark = v(0, 0, 0), sign = viz.label('', 'force');
    viz.label('N', 'signal').at(v(X - 0.21, -0.06, Z + 0.21));
    viz.label('S', 'signal').at(v(X + 0.21, -0.06, Z + 0.21));
    const force = new Vector3(), quat = new Quaternion(), up = new Vector3(0, 0, 1), away = v(X, -50, 0), middle = v(X, -0.17, 0.1);
    const steady = hold(2.5), homes = crates.map((crate) => crate.pos.clone());
    let polarity = 1, turned = 0, stuck = 0, flips = 0, wrong = 0, sad = 0;
    // First you flip the current by hand. Then the ring does, and each crate is braked, released, and held or lost.
    let state: 'hand' | 'braked' | 'free' | 'rest' = 'hand', t = 0, held = 0, crate = rng.int(NEEDS.length), share = 0;
    const won = { volts: 0, need: 0 };
    controls.volts.enabled = controls.release.enabled = false;

    /** Brings a crate to the lift that is much lighter or heavier than the last one, with the brake on. */
    const load = () => {
      crates[crate].place(homes[crate]);
      const old = crate;
      while (Math.abs(crate - old) < 2) crate = rng.int(NEEDS.length);
      sign.text = `needs ${NEEDS[crate].toFixed(1)} N`;
      state = 'braked';
      t = 0;
      controls.volts.enabled = controls.release.enabled = true;
    };
    return {
      state: () => state,
      ready: () => state === 'braked' && t > 0.5,
      need: () => NEEDS[crate],
      step(dt) {
        t += dt;
        sad -= dt;
        const angle = rotor.pos;
        if (state === 'hand' && controls.flip.value) {
          polarity = -polarity;
          flips++;
          sfx('tap');
          if (polarity * Math.cos(angle) < -0.25) {
            sad = 1.2;
            sfx('fail', 0.4);
            if (++wrong === FUSE) fail(`${FUSE} flips too early. Before upright, a flip pushes the coil back.`);
            else tell(`Too early: that flip pushes the coil back. The fuse survives ${FUSE - wrong} more.`);
          }
        }
        turned += Math.max(-9 * dt, Math.min(9 * dt, (polarity > 0 ? 0 : Math.PI) - turned));
        if (state === 'braked') {
          // The brake holds the lift, and the crate stands on it.
          lift.pos = SHELF; lift.vel = 0;
          rotor.pos = SHELF / DRUM; rotor.vel = 0;
          mark.set(LIFT + 0.055, -0.02, SHELF + 0.03 + 0.032 * Math.cbrt(weightOf(NEEDS[crate]) - LIFT_KG));
          crates[crate].place(mark);
          if (controls.release.value && held < CRATES) {
            state = 'free';
            t = 0;
            controls.volts.enabled = controls.release.enabled = false;
            sfx('pop');
          }
        }
        const on = state === 'hand' || state === 'free' || (state === 'rest' && sad <= 0), wired = state === 'hand' ? 1 : 3;
        for (let k = 0; k < 3; k++) {
          const across = Math.cos(angle + (k * Math.PI) / 3); // how much the push turns this coil
          const way = state !== 'hand' && across < 0 ? -1 : state === 'hand' ? polarity : 1;
          // A moving wire makes a voltage of its own, against the battery.
          current[k] = on && k < wired ? (way * controls.volts.value - 2 * WIRE * R * across * rotor.vel) / OHM : 0;
        }
        for (let i = 0; i < sides.length; i++) {
          const side = sides[i];
          if (side.k < wired) shaft.push(force.set(0, 0, side.sign * WIRE * current[side.k]), side.site.pos);
        }
        plot.push(current[0]);
        if (state === 'hand') {
          // It swings around upright for a long time before it rests there: that is stuck as well.
          stuck = Math.abs(Math.cos(angle)) < 0.5 && !controls.flip.value ? stuck + dt : 0;
          if (stuck > 2.5) { tell('Stuck upright: the push must change direction.'); stuck = -6; }
          if (lift.pos > SHELF) {
            viz.pop('Lifted!', cabin.pos, 'goal');
            sfx('ding');
            tell('The split ring flips from now on, in three coils. Your job: enough push for each crate.');
            sleeve.place(away);
            controls.flip.enabled = false;
            polarity = 1;
            load();
          }
        } else if (state === 'free') {
          const off = lift.pos - SHELF;
          share = steady(Math.abs(off) < 0.03);
          if (share === 1) {
            held++;
            won.volts = controls.volts.value;
            won.need = NEEDS[crate];
            viz.pop(`${held} of ${CRATES}`, cabin.pos, 'goal');
            sfx('ding');
            state = 'rest';
            t = share = steady(false);
          } else if (Math.abs(off) > 0.03 && t > 0.2) {
            held = Math.max(0, held - 1);
            const push = (controls.volts.value * WIRE) / OHM;
            tell(`${controls.volts.value.toFixed(1)} V push with ${push.toFixed(2)} N. This crate needed ${NEEDS[crate].toFixed(1)} N: it ${off > 0 ? 'flew up' : 'sank'}.`);
            sfx('fail', 0.5);
            sad = 1.6;
            state = 'rest';
            t = share = steady(false);
          }
        } else if (state === 'rest' && t > 1.2 && held < CRATES) load();
      },
      progress: () => (state === 'hand' ? 0.25 * Math.max(0, Math.min(1, lift.pos / SHELF)) : 0.25 + (0.75 * (held + 0.9 * share)) / CRATES),
      live(n) {
        n.k = WIRE;
        n.I = Math.abs(current[0]);
        n.F = WIRE * n.I;
        n.reach = R * Math.abs(Math.cos(rotor.pos));
        n.ring = state === 'hand' ? 0 : 1;
        n.volts = won.volts;
        n.need = won.need;
        n.flips = flips;
      },
      frame() {
        for (let k = 0; k < 3; k++) {
          const glow = current[k] / 0.4;
          lightCoil(viz, `coil_${k}`, glow); lightCoil(viz, `end_${k}a`, glow); lightCoil(viz, `end_${k}b`, glow);
        }
        for (let i = 0; i < sides.length; i++) {
          const { arrow, k, sign: s, site } = sides[i];
          arrow.visible = Math.abs(current[k]) > 0.02;
          if (arrow.visible) arrow.set(site.pos, force.set(0, 0, s * WIRE * current[k]));
        }
        battery.place(middle, quat.setFromAxisAngle(up, turned));
        wires[0].set(poles[0], brushes[0]); wires[1].set(poles[1], brushes[1]);
        rope.set(drum, wheel); down.set(edge, hook.pos);
        plus.at(poles[polarity > 0 ? 1 : 0], -0.06);
        sign.visible = state !== 'hand';
        sign.at(mark.set(LIFT + 0.055, -0.08, cabin.pos.z + 0.15));
        zone.fill = state === 'rest' && sad <= 0 ? 1 : share;
        face.mood = sad > 0 ? 'worried' : stuck > 0.5 ? 'worried' : state === 'rest' || share > 0.3 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const rotor = s.sim.joint('rotor');
    s.say('The push turns the coil upright. There it stays.');
    yield s.wait(2);
    s.say('Swing it back for a run-up. Then flip each time it has just passed upright.');
    yield s.tap('flip');
    yield s.until(() => rotor.pos < 0.5);
    yield s.tap('flip');
    let way = 1;
    while (s.run.state() === 'hand') {
      yield s.until(() => way * Math.cos(rotor.pos) < -0.02 || s.run.state() !== 'hand', 6);
      if (s.run.state() !== 'hand') break;
      yield s.tap('flip');
      way = -way;
      yield s.wait(0.05);
    }
    for (let i = 0; i < CRATES; i++) {
      yield s.until(() => s.run.ready());
      const need = s.run.need(), volts = (need * OHM) / WIRE;
      s.say(`${need.toFixed(1)} N, and every volt gives 0.2 N: ${volts.toFixed(0)} V.`);
      yield s.set('volts', volts, 0.8);
      yield s.wait(0.5);
      yield s.tap('release');
      yield s.until(() => !s.run.ready());
    }
    yield s.until(() => s.run.progress() === 1);
  },
});
