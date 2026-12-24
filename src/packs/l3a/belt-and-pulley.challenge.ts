import { BoxGeometry, Color, InstancedMesh, Matrix4, Vector3 } from 'three';
import { bench, defineChallenge, heat as heatColor, v } from '@kit';
import { gear, paintOf } from './l3a-gears-parts.ts';

const SMALL = 0.04, BIG = 0.12, IDLER = 0.025; // pulley radii
const MOTOR = { x: -0.36, z: 0.3 }, WHEEL = { x: 0.3, z: 0.34 }, SLIDE = -0.06; // x of the tightener
const LOOSE = 0.42, TIGHT = 0.31; // its height
const RATIO = BIG / SMALL, FREE = 36; // rad/s, the motor at full speed
const FAST = 8, BAND = 0.6; // rad/s, the wheel's goal
const RPM = 30 / Math.PI;
const GRIP = 0.5, RUB = 0.008; // N of pull per N of tension, N·m of bearing drag per N of tension
const HOT = 22; // J of rubbing that burn the belt
/** The fan needs this torque per rad/s, first bare, then with big blades and weights. */
const FANS = [{ drag: 0.1, inertia: 0.05 }, { drag: 0.24, inertia: 0.22 }] as const;
const BLOCKS = 96, WIDTH = 0.045, FRONT = -0.06;

export default defineChallenge({
  hook: 'The motor is here, the fan is over there. Only a belt between them.',
  goal: 'Keep the fan in the green speed band for 3 s, then again with heavy blades.',
  why: 'Belts carry motion quietly to a far joint or a printer head, but only if they are tight enough and not too tight.',
  hints: ['The motor races but the fan crawls? The belt slips. Drag the tightener down.', 'Too tight, and the bearings eat the torque of the motor.', 'Tension near 25 N, then near 38 N, with the motor at about 67 %.'],
  simplified: 'The belt is drawn. In the physics it is a friction clutch: it slips when the pull exceeds what the tension can grip.',
  camera: { from: [0.02, -1.45, 0.64], look: [0.02, 0, 0.33] },
  mat: { size: [1.15, 0.6] },
  controls: {
    speed: { type: 'slider', label: 'Motor speed', min: 0, max: 100, value: 0, step: 1, unit: '%', keys: ['ArrowLeft', 'ArrowRight'] },
    tight: { type: 'handle', label: 'Tightener', at: [SLIDE, FRONT - 0.045, LOOSE], z: [TIGHT, LOOSE], geoms: ['idler', 'arm'], knob: false },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <body name="robot">
        <geom type="box" size=".1 .07 .02" pos="${MOTOR.x} .04 .02" material="graphite"/>
        <geom type="box" size=".08 .06 .13" pos="${MOTOR.x} .05 .17" material="shell"/>
        <geom type="cylinder" size=".055 .05" pos="${MOTOR.x} .03 ${MOTOR.z}" euler="90 0 0" material="graphite"/>
        <geom type="cylinder" size=".012 .06" pos="${MOTOR.x} -.04 ${MOTOR.z}" euler="90 0 0" material="steel"/>
      </body>
      <geom type="box" size=".08 .08 .02" pos="${WHEEL.x} .06 .02" material="graphite"/>
      <geom type="box" size=".022 .02 .17" pos="${WHEEL.x} .13 .18" material="graphite"/>
      <geom type="cylinder" size=".012 .11" pos="${WHEEL.x} .02 ${WHEEL.z}" euler="90 0 0" material="steel"/>
      <geom type="box" size=".01 .01 .24" pos="${SLIDE} .03 .24" material="graphite"/>
      <geom type="box" size=".06 .05 .012" pos="${SLIDE} .03 .012" material="graphite"/>
      <body name="motor" pos="${MOTOR.x} ${FRONT} ${MOTOR.z}">
        <joint name="motor" axis="0 1 0" armature=".0004" frictionloss=".01"/>
        <geom type="cylinder" size=".02 .01" euler="90 0 0" mass=".05" group="3"/>
        <body name="belt">
          <joint name="slip" axis="0 1 0" armature=".001" frictionloss="1" solimpfriction=".99 .99 .001"/>
          <geom type="sphere" size=".01" mass=".01" group="3"/>
        </body>
      </body>
      <body name="fan" pos="${WHEEL.x} ${FRONT} ${WHEEL.z}">
        <joint name="fan" axis="0 1 0" armature="${FANS[0].inertia}"/>
        <geom type="cylinder" size=".045 .012" pos="0 .1 0" euler="90 0 0" mass=".1" material="graphite"/>
        ${[0, 90, 180, 270].map((a) => `
        <body euler="0 ${a} 0">
          <geom name="blade_${a}" type="box" size=".034 .003 .055" pos="0 .1 .1" euler="0 0 20" mass=".01" material="sky"/>
          <geom name="heavy_${a}" type="box" size=".05 .004 .075" pos="0 .1 .125" euler="0 0 20" mass=".01" material="mint"/>
          <geom name="weight_${a}" type="cylinder" size=".022 .012" pos="0 .1 .185" euler="90 0 0" mass=".01" material="iron"/>
        </body>`).join('')}
      </body>
      <body name="slider" mocap="true" pos="${SLIDE} ${FRONT} ${LOOSE}">
        <geom name="idler" type="cylinder" size="${IDLER} .03" euler="90 0 0" material="player"/>
        <geom name="arm" type="box" size=".014 .05 .01" pos="0 .07 0" material="player"/>
      </body>
    </worldbody>
    <tendon><fixed name="belt"><joint joint="fan" coef="${RATIO}"/><joint joint="motor" coef="-1"/><joint joint="slip" coef="-1"/></fixed></tendon>
    <equality><tendon tendon1="belt" polycoef="0 0 0 0 0" solref=".004 1" solimp=".99 .999 .001"/></equality>
    <actuator><velocity name="motor" joint="motor" kv="1" forcerange="-1 1"/></actuator>`),
  start({ sim, controls, viz, hud, fail, tell, sfx, hold }) {
    const motor = sim.joint('motor'), turn = sim.joint('fan'), slip = sim.joint('slip'), drive = sim.actuator('motor');
    const fan = sim.body('fan'), idler = sim.body('slider'), dof = sim.model.jnt_dofadr;
    const pulley = viz.add(gear(16, SMALL, 0.05, 'steel', 3)), rim = viz.add(gear(48, BIG, 0.05, 'brass', 5));
    pulley.position.set(MOTOR.x, FRONT, MOTOR.z);
    rim.position.set(WHEEL.x, FRONT, WHEEL.z);
    const face = viz.face(sim.body('robot'), v(MOTOR.x, -0.013, 0.16), 0.06);
    const pull = viz.arrow('force', { scale: 0.009, unit: 'N' }), status = viz.label('', 'danger'), pace = viz.label('', 'velocity');
    const gauge = hud.gauge({ label: 'Tension', unit: 'N', min: 0, max: 80, digits: 0, color: 'force' });
    const plot = hud.plot({ label: 'Fan speed', unit: 'rpm', min: 0, max: 120, seconds: 10, lines: [{ label: 'Motor ÷ 3', color: 'signal' }, { label: 'Fan', color: 'velocity' }], goal: [(FAST - BAND) * RPM, (FAST + BAND) * RPM] });
    const ring = viz.zone('disc', v(0.235, 0, 0.015), v(WHEEL.x, 0.09, WHEEL.z));
    ring.object.rotation.x = Math.PI / 2;
    const steady = hold(3), air = v(MOTOR.x + 0.02, FRONT, MOTOR.z + SMALL + 0.01), at = v(0, 0, 0), where = new Vector3(), drag = new Vector3();
    const beltPaint = paintOf('shell'), chain = viz.add(new InstancedMesh(new BoxGeometry(1, WIDTH, 0.007), beltPaint, BLOCKS));
    chain.castShadow = true;
    chain.frustumCulled = false;
    const tone = new Color();
    for (let i = 0; i < BLOCKS; i++) chain.setColorAt(i, tone.setHex(i % 12 < 2 ? 0xa8c8e8 : 0x23283a));
    // The belt runs clockwise: over the wheel, back below, around the motor, under the tightener.
    const cx = [MOTOR.x, SLIDE, WHEEL.x], cz = [MOTOR.z, LOOSE, WHEEL.z], r = [SMALL, -IDLER, BIG];
    const heading = [0, 0, 0], line = [0, 0, 0], arc = [0, 0, 0], m = new Matrix4();
    let round = 0, meter = 0, tension = 0, slipping = 0, energy = 0, puffIn = 0, told = 0, travel = 0, held = 0;

    function drawBelt(): void {
      cz[1] = idler.pos.z;
      let total = 0;
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3, dx = cx[j] - cx[i], dz = cz[j] - cz[i], length = Math.hypot(dx, dz);
        heading[i] = Math.atan2(dz, dx) - Math.asin((r[i] - r[j]) / length);
        line[i] = Math.sqrt(length * length - (r[i] - r[j]) ** 2);
        total += line[i];
      }
      for (let i = 0; i < 3; i++) {
        // Turning at pulley i, from the line that arrives to the line that leaves. Positive radius: clockwise.
        let bend = heading[(i + 2) % 3] - heading[i];
        if (r[i] < 0) bend = -bend;
        arc[i] = ((bend % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        total += arc[i] * Math.abs(r[i]);
      }
      const gap = total / BLOCKS;
      for (let b = 0; b < BLOCKS; b++) {
        let s = (((travel + b * gap) % total) + total) % total, i = 0;
        while (i < 2 && s > arc[i] * Math.abs(r[i]) + line[i]) {
          s -= arc[i] * Math.abs(r[i]) + line[i];
          i++;
        }
        const curve = arc[i] * Math.abs(r[i]), along = Math.max(0, s - curve);
        const a = heading[i] + Math.max(0, curve - s) / r[i]; // direction of travel here
        const c = Math.cos(a), n = Math.sin(a);
        m.makeRotationY(-a).scale(where.set(gap * 1.04, 1, 1));
        m.setPosition(cx[i] - n * r[i] + c * along, FRONT, cz[i] + c * r[i] + n * along);
        chain.setMatrixAt(b, m);
      }
      chain.instanceMatrix.needsUpdate = true;
    }
    return {
      round: () => round,
      step(dt) {
        const { pos } = idler, { model } = sim, fanNow = FANS[Math.min(round, 1)];
        where.copy(pos);
        where.z += Math.max(-0.15 * dt, Math.min(0.15 * dt, controls.tight.value.z - pos.z));
        idler.place(where);
        tension = 5 + (75 * (LOOSE - pos.z)) / (LOOSE - TIGHT);
        model.dof_frictionloss[dof[slip.id]] = GRIP * tension * SMALL;
        model.dof_frictionloss[dof[motor.id]] = 0.01 + RUB * tension;
        const inertia = dof[turn.id], speed = turn.vel;
        model.dof_armature[inertia] += Math.max(-0.2 * dt, Math.min(0.2 * dt, fanNow.inertia - model.dof_armature[inertia]));
        fan.twist(drag.set(0, -fanNow.drag * speed, 0));
        drive.ctrl = (controls.speed.value / 100) * FREE;
        const rubbing = Math.abs(slip.vel) * SMALL;
        slipping = rubbing > 0.04 ? Math.min(1, slipping + 6 * dt) : Math.max(0, slipping - 6 * dt);
        energy = Math.max(0, energy + (GRIP * tension * rubbing - 0.08 * energy - 0.3) * dt);
        travel += speed * BIG * dt;
        plot.push((motor.vel / RATIO) * RPM, speed * RPM);
        if (energy >= HOT && round < 2) fail('The belt burned through. Tighten it before you ask for more.');
        if ((told -= dt) < 0 && round < 2) {
          if (slipping === 1 && rubbing > 0.15) {
            tell('The belt slips: the motor turns, the fan cannot follow.');
            told = 9;
          } else if (controls.speed.value > 60 && slipping === 0 && motor.vel < 0.95 * drive.ctrl && tension > 50 && speed < FAST - BAND && Math.abs(sim.data.qacc[inertia]) < 0.4) {
            tell('Too tight: the squeezed bearings hold the motor back.');
            told = 9;
          }
        }
        if (slipping === 1 && (puffIn -= dt) < 0) {
          puffIn = 0.12;
          viz.puff(air, undefined, { size: 0.012 + 0.02 * Math.min(1, energy / HOT) });
        }
        if (round === 2) return;
        meter = steady(Math.abs(speed - FAST) < BAND && slipping < 1);
        if (meter < 1) return;
        held = tension;
        round++;
        meter = 0;
        steady(false);
        at.x = WHEEL.x;
        at.z = 0.62;
        viz.pop(round === 1 ? 'Good. Now the heavy one!' : 'Fresh air!', at, 'goal');
        sfx('ding');
        if (round === 2) return;
        // Blades are changed with the belt off, so the first tension cannot also win the second round.
        controls.tight.value.z = LOOSE;
        tell('Heavy blades on. Tighten the belt again.');
        told = 5;
      },
      progress: () => (round + 0.99 * meter) / 2,
      live(m) {
        m.T = tension;
        m.mu = GRIP;
        m.F = GRIP * tension;
        m.need = (FANS[Math.min(round, 1)].drag * FAST) / BIG;
        m.held = held;
      },
      frame() {
        pulley.rotation.y = motor.pos;
        rim.rotation.y = turn.pos;
        drawBelt();
        for (const a of [0, 90, 180, 270]) {
          viz.scene.meshes[sim.geom(`blade_${a}`).id]!.visible = round === 0;
          viz.scene.meshes[sim.geom(`heavy_${a}`).id]!.visible = viz.scene.meshes[sim.geom(`weight_${a}`).id]!.visible = round > 0;
        }
        beltPaint.emissive.setHex(heatColor(0.4 + energy / HOT));
        beltPaint.emissiveIntensity = Math.min(1, energy / HOT);
        // The pull that the belt carries to the fan, at the top of the wheel's lower side.
        const carried = Math.min(GRIP * tension, Math.abs(FANS[Math.min(round, 1)].drag * turn.vel) / BIG);
        at.x = WHEEL.x - 0.05;
        at.z = WHEEL.z - BIG - 0.03;
        pull.set(at, drag.set(-carried, 0, 0));
        at.x = WHEEL.x;
        at.z = WHEEL.z + 0.27;
        pace.number(turn.vel * RPM, 'rpm').at(at);
        status.visible = slipping === 1;
        status.text = 'Slipping!';
        at.x = MOTOR.x;
        at.z = MOTOR.z + 0.12;
        status.at(at);
        gauge.set(tension);
        ring.fill = meter;
        ring.visible = round < 2 && meter > 0;
        face.mood = round === 2 ? 'happy' : energy > 0.4 * HOT ? 'dizzy' : slipping === 1 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('A loose belt slips: the motor races, the fan crawls.');
    yield s.set('speed', 50, 0.8);
    yield s.wait(1);
    yield s.set('speed', 15, 0.3);
    s.say('Tighten it, and the belt grips.');
    const height = (tension: number) => LOOSE - ((tension - 5) / 75) * (LOOSE - TIGHT);
    yield s.set('tight', [SLIDE, 0, height(25)], 1);
    yield s.set('speed', 67, 2);
    yield s.until(() => s.run.round() === 1);
    s.say('Heavy blades need more tension. Not too much: bearings rub.');
    yield s.set('tight', [SLIDE, 0, height(38)], 1);
    yield s.until(() => s.run.round() === 2, 25);
  },
});
