import { Mesh, MeshStandardMaterial, TorusGeometry, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { TURN, around, lightCoil } from './l3b-electric-parts.ts';

const MOTOR = 0.09, TOP = 0.74; // heights of the motor and of the arms
const ARM = 0.17, ROPE = 0.3; // metres
const PEAK = 0.75; // N m, the most the motor can pull
const GRIP = 0.4; // turns/s of slip where it pulls hardest: with more slip it loses its grip
const AIR = 0.05; // N per (m/s)² on each chair
const BAND = [0.72, 0.8] as const; // turns/s that lift the chairs to the ring
const BRAKE = 13; // N on the brake shoe in the second round
const CHAIRS = 4;

export default defineChallenge({
  hook: 'Nothing touches this rotor. A turning field drags it, always late.',
  goal: 'Keep the chairs at the green ring, when the brake bites and when it lets go.',
  why: 'Factory motors and some electric cars work like this: no magnets, and no brushes to wear out.',
  hints: [
    'The rotor is always slower than the field. Without that slip nothing pulls it.',
    'Turn the field a little faster than the chairs should fly. Braked, faster still.',
    'Lost its grip? Slow the field down until the rotor catches up, then speed up gently.',
  ],
  simplified: 'The pull of the field on the copper cage comes from the standard slip curve, not from a field simulation.',
  camera: { from: [0, -2, 1.25], look: [0, 0, 0.4] },
  mat: { size: [1.5, 1.3] },
  controls: {
    field: { type: 'slider', label: 'Field speed', min: 0, max: 2.4, value: 0, step: 0.02, unit: 'turns/s', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="cylinder" size=".27 .018" pos="0 0 .018" material="graphite"/>
      ${around(6, (i, a) => `<geom class="ghost" name="coil_${i}" type="box" size=".04 .05 .055" pos="${0.2 * Math.cos(a)} ${0.2 * Math.sin(a)} ${MOTOR}" euler="0 0 ${60 * i}"/>
        <geom class="ghost" type="box" size=".012 .034 .036" pos="${0.15 * Math.cos(a)} ${0.15 * Math.sin(a)} ${MOTOR}" euler="0 0 ${60 * i}" material="steel"/>`)}
      <body name="rotor">
        <joint name="rotor" axis="0 0 1" armature=".02" damping=".01"/>
        <geom class="ghost" type="cylinder" size=".018 ${TOP / 2}" pos="0 0 ${TOP / 2 + 0.02}" mass=".5" material="steel"/>
        <!-- the squirrel cage: copper bars between two rings, around iron -->
        <geom class="ghost" type="cylinder" size=".1 .05" pos="0 0 ${MOTOR}" mass=".5" material="iron"/>
        <geom class="ghost" type="cylinder" size=".122 .008" pos="0 0 ${MOTOR + 0.056}" mass=".1" material="brass"/>
        <geom class="ghost" type="cylinder" size=".122 .008" pos="0 0 ${MOTOR - 0.056}" mass=".1" material="brass"/>
        ${around(12, (i, a) => `<geom class="ghost" name="bar_${i}" type="capsule" size=".011 .05" pos="${0.112 * Math.cos(a)} ${0.112 * Math.sin(a)} ${MOTOR}" mass=".01"/>`)}
        <geom name="drum" class="ghost" type="cylinder" size=".06 .03" pos="0 0 .3" mass=".1" contype="2" friction=".5" priority="1" material="stone"/>
        <geom class="ghost" type="cylinder" size=".09 .012" pos="0 0 ${TOP + 0.02}" mass=".1" material="sky"/>
        <geom class="ghost" type="cylinder" size=".05 .02" pos="0 0 ${TOP + 0.05}" mass=".05" material="rose"/>
        ${around(CHAIRS, (_, a) => `<geom class="ghost" type="capsule" size=".009" fromto="0 0 ${TOP} ${ARM * Math.cos(a)} ${ARM * Math.sin(a)} ${TOP}" mass=".03" material="graphite"/>`)}
        ${around(CHAIRS, (i, a) => `<body euler="0 0 ${(360 * i) / CHAIRS}" pos="${ARM * Math.cos(a)} ${ARM * Math.sin(a)} ${TOP}">
          <joint name="swing_${i}" axis="0 -1 0" damping=".004"/>
          <geom class="ghost" type="capsule" size=".003" fromto="0 0 0 0 -.035 ${-ROPE + 0.02}" mass=".003" material="graphite"/>
          <geom class="ghost" type="capsule" size=".003" fromto="0 0 0 0 .035 ${-ROPE + 0.02}" mass=".003" material="graphite"/>
          <body name="chair_${i}" pos="0 0 ${-ROPE}">
            <geom class="ghost" type="box" size=".035 .045 .006" pos="0 0 -.01" mass=".03" material="wood"/>
            <geom class="ghost" type="box" size=".026 .03 .03" pos="0 0 .028" mass=".15" material="${['shell', 'mint', 'sky', 'rose'][i]}"/>
            <geom class="ghost" type="box" size=".004 .023 .015" pos=".026 0 .034" mass=".001" material="graphite"/>
            <geom class="ghost" type="sphere" size=".005" pos=".03 -.009 .036" mass=".001" material="glass"/>
            <geom class="ghost" type="sphere" size=".005" pos=".03 .009 .036" mass=".001" material="glass"/>
          </body>
        </body>`)}
      </body>
      <geom class="ghost" type="box" size=".02 .03 .15" pos=".33 0 .15" material="graphite"/>
      <geom class="ghost" type="box" size=".07 .012 .012" pos=".26 0 .3" material="steel"/>
      <body name="shoe" pos=".135 0 .3">
        <joint name="shoe" type="slide" axis="-1 0 0" damping="20" range="0 .1"/>
        <geom type="box" size=".018 .035 .024" mass=".1" contype="0" conaffinity="2" material="rubber"/>
        <geom class="ghost" type="cylinder" size=".008 .06" pos=".07 0 0" euler="0 90 0" mass=".02" material="steel"/>
      </body>
    </worldbody>
    <actuator><motor name="motor" joint="rotor"/><motor name="shoe" joint="shoe"/></actuator>`),
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const rotor = sim.joint('rotor'), motor = sim.actuator('motor'), shoe = sim.actuator('shoe');
    const chairs = Array.from({ length: CHAIRS }, (_, i) => sim.body(`chair_${i}`));
    const ring = viz.add(new Mesh(new TorusGeometry(1, 0.012, 12, 72), new MeshStandardMaterial({ color: 0x1fae63, transparent: true, opacity: 0.75 })));
    // Where the chairs hang at the middle of the band: gravity against the turn.
    const spin = ((BAND[0] + BAND[1]) / 2) * TURN;
    let lean = 0.5;
    for (let i = 0; i < 60; i++) lean = Math.atan((spin * spin * (ARM + ROPE * Math.sin(lean))) / 9.81);
    ring.scale.set(ARM + ROPE * Math.sin(lean) + 0.075, ARM + ROPE * Math.sin(lean) + 0.075, 1);
    ring.position.z = TOP - ROPE * Math.cos(lean);
    const field = viz.arrow('electric', { scale: 1 }), notch = viz.arrow('signal', { scale: 1 });
    const plot = hud.plot({ label: 'Speed', unit: 'turns/s', min: 0, max: 1.6, seconds: 10, lines: [{ label: 'Field', color: 'electric' }, { label: 'Rotor', color: 'signal' }], goal: BAND });
    const slipGauge = hud.gauge({ label: 'Slip', unit: 'turns/s', min: 0, max: 1.2, digits: 2, color: 'signal', goal: [0, GRIP] });
    const pull = hud.gauge({ label: 'Pull', unit: 'N m', min: 0, max: 0.8, digits: 2, color: 'torque' });
    const drag = new Vector3(), at = v(0, 0, MOTOR + 0.085), dir = v(0, 0, 0);
    const rounds = [hold(2.5), hold(2.5), hold(2.5)];
    let angle = 0, slip = 0, round = 0, share = 0, lost = 0, brake = 0;
    const slips = [0, 0, 0], fields = [0, 0, 0]; // of the rounds that were won
    return {
      round: () => round,
      speed: () => rotor.vel / TURN,
      step(dt) {
        angle += controls.field.value * TURN * dt;
        slip = controls.field.value - rotor.vel / TURN;
        // Only a rotor that lags gets a current, and so a pull. Too much lag: the current comes too late to pull well.
        motor.ctrl = controls.field.value > 0 ? (2 * PEAK) / (slip / GRIP + GRIP / (slip || 1e-9)) : 0;
        for (let i = 0; i < CHAIRS; i++) {
          drag.copy(chairs[i].vel);
          chairs[i].push(drag.multiplyScalar(-AIR * drag.length()));
        }
        brake = Math.min(round === 1 ? BRAKE : 0, brake + 12 * dt);
        shoe.ctrl = round === 1 ? brake : -2;
        plot.push(controls.field.value, rotor.vel / TURN);
        lost = slip > 1.6 * GRIP && Math.abs(controls.field.value) > 0 ? lost + dt : 0;
        if (lost > 2) { lost = -8; tell('The field runs away from the rotor. Slow it down to grip again.'); }
      },
      progress() {
        if (round < rounds.length) {
          const speed = rotor.vel / TURN;
          share = rounds[round]((round !== 1 || brake === BRAKE) && speed > BAND[0] && speed < BAND[1]);
          if (share === 1) {
            slips[round] = slip;
            fields[round] = controls.field.value;
            round++;
            share = 0;
            sfx('ding');
            viz.pop(['Flying!', 'Still flying!', 'What a ride!'][round - 1], ring.position, 'goal');
            if (round === 1) tell('Now a brake rubs on the shaft. The same field is not enough.');
            else if (round === 2) tell('The brake lets go. Not too fast now!');
          }
        }
        return (round + share) / rounds.length;
      },
      live(n) {
        n.n_f = controls.field.value;
        n.n_r = rotor.vel / TURN;
        n.s = n.n_f - n.n_r;
        n.pull = motor.ctrl;
        n.slip_1 = slips[0];
        n.slip_2 = slips[1];
        n.braked = fields[1];
      },
      frame() {
        for (let i = 0; i < 6; i++) lightCoil(viz, `coil_${i}`, controls.field.value > 0 ? Math.cos(angle - (i * TURN) / 6) : 0);
        for (let i = 0; i < 12; i++) {
          // The bars where the field sweeps past fastest carry the most current.
          const current = Math.min(1, slip / GRIP) * Math.cos(angle - rotor.pos - (i * TURN) / 12);
          viz.tint(`bar_${i}`, 0xc9783a, 0.9 * Math.abs(current));
        }
        dir.x = 0.27 * Math.cos(angle); dir.y = 0.27 * Math.sin(angle);
        field.visible = controls.field.value > 0;
        field.set(at, dir);
        dir.x = 0.13 * Math.cos(rotor.pos); dir.y = 0.13 * Math.sin(rotor.pos);
        notch.set(at, dir);
        slipGauge.set(Math.max(0, slip));
        pull.set(motor.ctrl);
        (ring.material as MeshStandardMaterial).emissive.setHex(0x1fae63);
        (ring.material as MeshStandardMaterial).emissiveIntensity = share;
      },
    };
  },
  *solution(s) {
    s.say('The field turns at just the wanted speed. The rotor stays behind.');
    yield s.set('field', 0.72, 3);
    yield s.wait(3);
    s.say('It needs some slip to be pulled. So turn the field faster.');
    yield s.set('field', 0.86, 1);
    yield s.until(() => s.run.round() === 1, 12);
    s.say('The brake asks for more pull: that takes more slip.');
    yield s.set('field', 1, 1);
    yield s.until(() => s.run.round() === 2, 12);
    s.say('Brake off: less load, less slip. So the field slows down as well.');
    yield s.set('field', 0.86, 1);
    yield s.until(() => s.run.round() === 3, 12);
  },
});
