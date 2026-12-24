import { Mesh, MeshStandardMaterial, TorusGeometry, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { TURN, around, lightCoil } from './l3b-electric-parts.ts';

const MOTOR = 0.09, TOP = 0.74; // heights of the motor and of the arms
const ARM = 0.17, ROPE = 0.3; // metres
const PEAK = 0.6; // N m, the most the motor can pull
const GRIP = 0.6; // turns/s of slip where it pulls hardest: with more slip it loses its grip
const AIR = 0.01; // N per (m/s)² on each chair
const DRUM = 0.06, RUBBER = 0.5; // radius of the brake drum, and its friction
const BAND = 0.035; // turns/s that the chairs may be too slow or too fast
const LOADS = [0.1, 0.2, 0.3]; // N m, once each in any order
const SPEEDS = [0.6, 0.65, 0.7, 0.75, 0.8]; // turns/s
const CHAIRS = 4;

/** The angle of the chairs at a speed: gravity against the turn. */
function leanAt(speed: number): number {
  const w = speed * TURN;
  let lean = 0.8;
  for (let i = 0; i < 80; i++) lean = Math.atan((w * w * (ARM + ROPE * Math.sin(lean))) / 9.81);
  return lean;
}

export default defineChallenge({
  hook: 'Nothing touches this rotor. A turning field drags it, always late.',
  goal: 'Set the field so that the rotor turns at the speed on the sign, three times.',
  why: 'Factory motors and some electric cars work like this: no magnets, and no brushes to wear out.',
  hints: [
    'The rotor is always slower than the field. Without that slip nothing pulls it.',
    'More load, more slip: 0.05 turns/s for every 0.1 N m.',
    'For 0.50 turns/s with 0.4 N m, the field must turn 0.50 + 0.20 = 0.70 turns/s.',
  ],
  simplified: 'The pull of the field on the copper cage comes from the standard slip curve, not from a field simulation.',
  camera: { from: [0, -2, 1.25], look: [0, 0, 0.4] },
  mat: { size: [1.5, 1.3] },
  controls: {
    field: { type: 'slider', label: 'Field speed', min: 0.4, max: 1.2, value: 0.4, step: 0.01, unit: 'turns/s', keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Start', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="cylinder" size=".27 .018" pos="0 0 .018" material="graphite"/>
      ${around(6, (i, a) => `<geom class="ghost" name="coil_${i}" type="box" size=".04 .05 .055" pos="${0.2 * Math.cos(a)} ${0.2 * Math.sin(a)} ${MOTOR}" euler="0 0 ${60 * i}"/>
        <geom class="ghost" type="box" size=".012 .034 .036" pos="${0.15 * Math.cos(a)} ${0.15 * Math.sin(a)} ${MOTOR}" euler="0 0 ${60 * i}" material="steel"/>`)}
      <body name="rotor">
        <joint name="rotor" axis="0 0 1" armature=".02" damping=".002"/>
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
  start({ sim, controls, rng, viz, hud, tell, sfx, hold }) {
    const rotor = sim.joint('rotor'), motor = sim.actuator('motor'), shoe = sim.actuator('shoe');
    const chairs = Array.from({ length: CHAIRS }, (_, i) => sim.body(`chair_${i}`));
    const ring = viz.add(new Mesh(new TorusGeometry(1, 0.012, 12, 72), new MeshStandardMaterial({ color: 0x1fae63, transparent: true, opacity: 0.75 })));
    const sign = viz.label('', 'goal'), plate = viz.label('', 'force').at(v(0.36, -0.05, 0.37));
    const field = viz.arrow('electric', { scale: 1 }), notch = viz.arrow('signal', { scale: 1 });
    const plot = hud.plot({ label: 'Speed', unit: 'turns/s', min: 0, max: 1.2, seconds: 8, lines: [{ label: 'Field', color: 'electric' }, { label: 'Rotor', color: 'signal' }] });
    const slipGauge = hud.gauge({ label: 'Slip', unit: 'turns/s', min: 0, max: 1.2, digits: 2, color: 'signal' });
    const pull = hud.gauge({ label: 'Pull', unit: 'N m', min: 0, max: PEAK, digits: 2, color: 'torque' });
    const drag = new Vector3(), at = v(0, 0, MOTOR + 0.085), dir = v(0, 0, 0), top = new Vector3();
    const loads = [...LOADS], steady = hold(1.2);
    let rides = 0, state: 'ready' | 'run' | 'rest' = 'ready', t = 0, angle = 0, slip = 0, load = 0, wanted = 0, n = 0, happy = false, air = 0, share = 0;
    const last = { n_f: 0, n_r: 0, load: 0 };

    /** A load that was not used yet, and a speed that asks for quite another field than the last ride. */
    const place = () => {
      const old = wanted + load / 2;
      load = loads.splice(rng.int(loads.length), 1)[0];
      do wanted = rng.pick(SPEEDS); while (Math.abs(wanted + load / 2 - old) < 0.09);
      if (loads.length === 0) loads.push(...LOADS.filter((x) => x !== load));
      const lean = leanAt(wanted), r = ARM + ROPE * Math.sin(lean) + 0.075;
      ring.scale.set(r, r, 1);
      ring.position.z = TOP - ROPE * Math.cos(lean);
      sign.text = `${wanted.toFixed(2)} turns/s`;
      sign.at(top.set(-r, 0, ring.position.z), 0.06);
      plate.text = `load ${load.toFixed(1)} N m`;
      state = 'ready';
      t = 0;
      controls.field.enabled = controls.go.enabled = true;
    };
    place();
    return {
      ready: () => state === 'ready' && t > 0.5,
      task: () => ({ wanted, load }),
      step(dt) {
        t += dt;
        if (state === 'ready' && controls.go.value && rides < LOADS.length) {
          n = controls.field.value;
          state = 'run';
          t = 0;
          controls.field.enabled = controls.go.enabled = false;
          sfx('whoosh', 0.5);
        }
        const speed = rotor.vel / TURN;
        angle += n * TURN * dt;
        slip = n - speed;
        // Only a rotor that lags gets a current, and so a pull. Too much lag: the current comes too late to pull well.
        motor.ctrl = n > 0 ? (2 * PEAK) / (slip / GRIP + GRIP / (slip || 1e-9)) : 0;
        air = 0;
        for (let i = 0; i < CHAIRS; i++) {
          drag.copy(chairs[i].vel);
          const v2 = drag.length();
          air += AIR * v2 * v2 * Math.hypot(chairs[i].pos.x, chairs[i].pos.y);
          chairs[i].push(drag.multiplyScalar(-AIR * v2));
        }
        // The brake adds what is missing to the load on the plate.
        shoe.ctrl = Math.max(0, load - air - 0.002 * rotor.vel) / (DRUM * RUBBER);
        plot.push(n, speed);
        if (state === 'run') {
          share = steady(t > 2 && Math.abs(speed - wanted) < BAND);
          if (share === 1) finish(true);
          else if (t > 7) finish(false);
        } else if (state === 'rest' && t > 1.6 && rides < LOADS.length) place();
      },
      progress: () => (rides + (state === 'run' ? 0.9 * share : 0)) / LOADS.length,
      live(m) {
        m.n_f = n;
        m.n_r = rotor.vel / TURN;
        m.s = m.n_f - m.n_r;
        m.load = last.load;
        m.last_f = last.n_f;
        m.last_r = last.n_r;
      },
      frame() {
        for (let i = 0; i < 6; i++) lightCoil(viz, `coil_${i}`, n > 0 ? Math.cos(angle - (i * TURN) / 6) : 0);
        for (let i = 0; i < 12; i++) {
          // The bars where the field sweeps past fastest carry the most current.
          const current = Math.min(1, (2 * Math.abs(slip)) / GRIP) * Math.cos(angle - rotor.pos - (i * TURN) / 12);
          viz.tint(`bar_${i}`, 0xc9783a, 0.9 * Math.abs(current));
        }
        dir.x = 0.27 * Math.cos(angle); dir.y = 0.27 * Math.sin(angle);
        field.visible = n > 0;
        field.set(at, dir);
        dir.x = 0.13 * Math.cos(rotor.pos); dir.y = 0.13 * Math.sin(rotor.pos);
        notch.set(at, dir);
        slipGauge.set(Math.max(0, slip));
        pull.set(motor.ctrl);
        (ring.material as MeshStandardMaterial).emissive.setHex(0x1fae63);
        (ring.material as MeshStandardMaterial).emissiveIntensity = state === 'rest' && happy ? 1 : state === 'run' ? share : 0;
      },
    };

    function finish(won: boolean): void {
      const speed = rotor.vel / TURN;
      state = 'rest';
      t = share = steady(false);
      happy = won;
      if (won) {
        rides++;
        Object.assign(last, { n_f: n, n_r: speed, load });
        viz.pop(`${rides} of ${LOADS.length}`, ring.position, 'goal');
        sfx('ding');
        return;
      }
      rides = Math.max(0, rides - 1);
      tell(`Field ${n.toFixed(2)}, rotor ${speed.toFixed(2)}, sign ${wanted.toFixed(2)}. With ${load.toFixed(1)} N m it slipped ${slip.toFixed(2)}.`);
      sfx('fail', 0.5);
    }
  },
  *solution(s) {
    for (let i = 0; i < LOADS.length; i++) {
      yield s.until(() => s.run.ready());
      const { wanted, load } = s.run.task(), slip = load / 2;
      s.say(`${load.toFixed(1)} N m needs a slip of ${slip.toFixed(2)}. So ${wanted.toFixed(2)} + ${slip.toFixed(2)} = ${(wanted + slip).toFixed(2)}.`);
      yield s.set('field', wanted + slip, 0.8);
      yield s.wait(0.6);
      yield s.tap('go');
      yield s.until(() => !s.run.ready());
    }
    yield s.until(() => s.run.progress() === 1);
  },
});
