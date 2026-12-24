import { Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { around, lightCoil } from './l3b-electric-parts.ts';

const X = -0.36, Z = 0.36; // the motor shaft, which points at the viewer
const R = 0.115; // metres from the shaft to a coil side
const DRUM = 0.02; // metres of rope per radian
const LIFT = 0.44, PULLEY = 0.72; // x of the lift, height of the pulley
const WIRE = 4; // newtons on one coil side per ampere: magnet strength x wire length
const OHM = 20;
const COILS = [0, 1, 2] as const; // 60 degrees apart, only the first is wired at the start
const SHELF = 0.3; // how high the lift must go
const RING = -0.1, BRUSH = 0.052; // y of the ring, x of the brushes when they touch it

export default defineChallenge({
  hook: 'A coil between two magnets turns half a turn. Then it is stuck.',
  goal: 'Lift the robot into the green box. Then hold it there, also with crates.',
  why: 'Brushes and a split ring flip the current every half turn. Toys and pumps use it: just add a battery.',
  hints: [
    'The orange arrows push the coil. Upright, they only stretch it.',
    'Tap Flip just after the lit coil passes upright, again and again.',
    'More volts, more push. Two crates need about twice the volts of one.',
  ],
  simplified: 'The magnet force on each wire is computed from the current, not from a field simulation.',
  camera: { from: [0.03, -2.1, 0.8], look: [0.03, 0, 0.37] },
  mat: { size: [1.5, 0.9] },
  controls: {
    flip: { type: 'tap', label: 'Flip current', key: 'Space' },
    ring: { type: 'toggle', label: 'Split ring', key: 'KeyF' },
    volts: { type: 'slider', label: 'Battery', min: 0, max: 12, value: 6, step: 0.1, unit: 'V', keys: ['ArrowDown', 'ArrowUp'] },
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
      ${[0, 1].map((i) => `<body name="crate_${i}" pos="${0.64 + 0.03 * i} ${0.2 - 0.2 * i} .06"><freejoint/>
        <geom type="box" size=".05 .045 .05" mass="1.75" material="wood"/>
        <geom class="ghost" type="box" size=".052 .047 .008" mass=".01" material="iron"/>
      </body>`).join('')}
    </worldbody>
    <equality><joint joint1="lift" joint2="rotor" polycoef="0 ${DRUM} 0 0 0" solref=".004 1"/></equality>`),
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const rotor = sim.joint('rotor'), lift = sim.joint('lift'), cabin = sim.body('lift');
    const sleeve = sim.body('sleeve'), battery = sim.body('battery'), crates = [sim.body('crate_0'), sim.body('crate_1')], hook = sim.site('hook');
    const shaft = sim.body('rotor');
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
    const plus = viz.label('+', 'electric'), tag = viz.label('N', 'signal'), tag2 = viz.label('S', 'signal'), mark = v(0, 0, 0);
    tag.at(v(X - 0.21, -0.06, Z + 0.21)); tag2.at(v(X + 0.21, -0.06, Z + 0.21));
    const force = new Vector3(), quat = new Quaternion(), up = new Vector3(0, 0, 1), away = v(X, -50, 0), middle = v(X, -0.17, 0.1);
    const steady = hold(2);
    let sign = 1, turned = 0, stage = 0, held = 0, stuck = 0, flips = 0, one = 0;
    /** Sets a crate on the lift, or on the first crate. */
    const load = (i: number) => {
      crates[i].place(mark.set(LIFT + 0.055, -0.02, cabin.pos.z + 0.062 + 0.104 * i));
      sfx('thud');
    };
    controls.ring.enabled = false;
    return {
      stage: () => stage,
      step(dt) {
        if (controls.flip.value) {
          sign = -sign;
          sfx('tap');
          if (stage === 0) flips++;
        }
        turned += Math.max(-9 * dt, Math.min(9 * dt, (sign > 0 ? 0 : Math.PI) - turned));
        if (stage === 1 && controls.ring.value) {
          stage = 2;
          sign = 1;
          sleeve.place(away);
          load(0);
          controls.ring.enabled = false;
          tell('Now the ring flips the current by itself, in three coils.');
        }
        const angle = rotor.pos, wired = stage >= 2 ? 3 : 1;
        for (let k = 0; k < 3; k++) {
          const across = Math.cos(angle + (k * Math.PI) / 3); // how much the push turns this coil
          const way = stage >= 2 && across < 0 ? -sign : sign;
          // A moving wire makes a voltage of its own, against the battery.
          current[k] = k < wired ? (way * controls.volts.value - 2 * WIRE * R * across * rotor.vel) / OHM : 0;
        }
        for (let i = 0; i < sides.length; i++) {
          const side = sides[i];
          if (side.k < wired) shaft.push(force.set(0, 0, side.sign * WIRE * current[side.k]), side.site.pos);
        }
        plot.push(current[0]);
        if (stage === 0) {
          // It swings around upright for a long time before it rests there: that is stuck as well.
          stuck = Math.abs(Math.cos(angle)) < 0.5 && !controls.flip.value ? stuck + dt : 0;
          if (stuck > 2.5) { tell('Stuck upright: the push must change direction.'); stuck = -6; }
          if (lift.pos > SHELF) {
            stage = 1;
            controls.ring.enabled = true;
            viz.pop('Lifted!', cabin.pos, 'goal');
            sfx('ding');
            tell('Tired of tapping? Fit the split ring.');
          }
        }
      },
      progress() {
        held = steady(stage >= 2 && Math.abs(lift.pos - SHELF - 0.02) < 0.05 && Math.abs(lift.vel) < 0.05 && crates[stage - 2].pos.z > lift.pos);
        if (stage === 2 && held === 1) {
          stage = 3;
          one = controls.volts.value;
          held = steady(false);
          load(1);
          viz.pop('Held!', cabin.pos, 'goal');
          sfx('ding');
          tell('One more crate! Catch it before it sinks.');
        }
        zone.fill = held;
        return stage === 3 ? 0.7 + 0.3 * held : stage === 2 ? 0.4 + 0.3 * held : stage === 1 ? 0.4 : 0.39 * Math.max(0, Math.min(1, lift.pos / SHELF));
      },
      live(n) {
        n.k = WIRE;
        n.I = Math.abs(current[0]);
        n.F = WIRE * n.I;
        n.reach = R * Math.abs(Math.cos(rotor.pos));
        n.ring = stage >= 2 ? 1 : 0;
        n.volts = controls.volts.value;
        n.flips = flips;
        n.one = one;
      },
      frame() {
        for (let k = 0; k < 3; k++) {
          const share = current[k] / 0.4;
          lightCoil(viz, `coil_${k}`, share); lightCoil(viz, `end_${k}a`, share); lightCoil(viz, `end_${k}b`, share);
        }
        for (let i = 0; i < sides.length; i++) {
          const { arrow, k, sign: s, site } = sides[i];
          arrow.visible = Math.abs(current[k]) > 0.02;
          if (arrow.visible) arrow.set(site.pos, force.set(0, 0, s * WIRE * current[k]));
        }
        battery.place(middle, quat.setFromAxisAngle(up, turned));
        wires[0].set(poles[0], brushes[0]); wires[1].set(poles[1], brushes[1]);
        rope.set(drum, wheel); down.set(edge, hook.pos);
        plus.at(poles[sign > 0 ? 1 : 0], -0.06);
        face.mood = held > 0 || stage === 1 ? 'happy' : stuck > 0.5 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const rotor = s.sim.joint('rotor'), lift = s.sim.joint('lift');
    s.say('The push turns the coil upright. There it stays.');
    yield s.wait(2);
    s.say('Swing it back for a run-up. Then flip each time it has just passed upright.');
    yield s.tap('flip');
    yield s.until(() => rotor.pos < 0.5);
    yield s.tap('flip');
    let way = 1;
    while (s.run.stage() === 0) {
      yield s.until(() => way * Math.cos(rotor.pos) < -0.02 || s.run.stage() > 0, 6);
      if (s.run.stage() > 0) break;
      yield s.tap('flip');
      way = -way;
      yield s.wait(0.05);
    }
    s.say('The split ring does the flipping. Now find the volts that hold the crate.');
    yield s.set('ring', true);
    const steer = function* (volts: number) {
      while (Math.abs(lift.pos - SHELF - 0.02) > 0.025) {
        yield s.set('volts', volts + 20 * (SHELF + 0.02 - lift.pos), 0.1);
      }
      yield s.set('volts', volts, 0.2);
    };
    yield* steer(4.2);
    yield s.until(() => s.run.stage() === 3);
    s.say('Twice the crates, about twice the push: up with the volts.');
    yield s.wait(0.5);
    yield* steer(8.2);
    yield s.wait(4);
  },
});

