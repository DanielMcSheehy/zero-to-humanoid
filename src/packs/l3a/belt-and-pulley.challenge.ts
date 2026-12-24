import { BoxGeometry, Color, InstancedMesh, Matrix4, Vector3 } from 'three';
import { bench, defineChallenge, heat as heatColor, v } from '@kit';
import { gear, paintOf } from './l3a-gears-parts.ts';

const SMALL = 0.04, BIG = 0.12, IDLER = 0.025; // pulley radii
const MOTOR = { x: -0.36, z: 0.3 }, WHEEL = { x: 0.3, z: 0.34 }, SLIDE = -0.06; // x of the tightener
const LOOSE = 0.42, TIGHT = 0.31; // its height
const RATIO = BIG / SMALL;
const FAST = 8, BAND = 0.6; // rad/s, the speed that every fan needs
const GRIP = 0.5, RUB = 0.008; // N of pull per N of tension, N·m of bearing drag per N of tension
const TENSE = [5, 60] as const; // N, the least and the most tension
const STRENGTH = 1.1; // N·m, the motor
/** Pull in N that the fan needs, by how wide its blades are open. They open and close every few seconds. */
const OPEN = [[5, 7], [10, 11], [17, 18]] as const;
const BLOW = 15, COOL = 3.5; // seconds in the green band to win, and of rest after overheating
const SPIN_UP = 0.3; // seconds that a fan takes to follow
/** Tension that bearings bear for ever. More heats them, the more the faster. */
const EASY = 27;
const BLOCKS = 96, WIDTH = 0.045, FRONT = -0.06;

export default defineChallenge({
  hook: 'The motor is here, the fan is over there. Only a belt between them.',
  goal: 'Pull or loosen the belt while it runs. Keep the fan in the green for 15 s.',
  why: 'Belts carry motion quietly to a far joint or a printer head, but only if they are tight enough and not too tight.',
  hints: ['Smoke at the small wheel? The belt slips and gets hot. Pull the tightener down.', 'Nothing slips? Then loosen it a little: a tight belt squeezes the bearings hot.', 'Blades wide open need a tight belt. When they close, let the bearings cool.'],
  simplified: 'The belt is drawn. In the physics it is a friction clutch: it slips when the pull exceeds what the tension can grip.',
  camera: { from: [0.02, -1.45, 0.64], look: [0.02, 0, 0.33] },
  mat: { size: [1.15, 0.6] },
  controls: {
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
        <joint name="fan" axis="0 1 0" armature=".05"/>
        <geom type="cylinder" size=".045 .012" pos="0 .1 0" euler="90 0 0" mass=".1" material="graphite"/>
        ${[0, 90, 180, 270].map((a) => `
        <body euler="0 ${a} 0">
          <geom name="blade0_${a}" type="box" size=".026 .003 .055" pos="0 .1 .1" euler="0 0 20" mass=".01" material="sky"/>
          <geom name="blade1_${a}" type="box" size=".04 .003 .068" pos="0 .1 .115" euler="0 0 35" mass=".01" material="sky"/>
          <geom name="blade2_${a}" type="box" size=".054 .004 .08" pos="0 .1 .13" euler="0 0 50" mass=".01" material="mint"/>
        </body>`).join('')}
      </body>
      <body name="slider" mocap="true" pos="${SLIDE} ${FRONT} ${LOOSE}">
        <geom name="idler" type="cylinder" size="${IDLER} .03" euler="90 0 0" material="player"/>
        <geom name="arm" type="box" size=".014 .05 .01" pos="0 .07 0" material="player"/>
      </body>
    </worldbody>
    <tendon><fixed name="belt"><joint joint="fan" coef="${RATIO}"/><joint joint="motor" coef="-1"/><joint joint="slip" coef="-1"/></fixed></tendon>
    <equality><tendon tendon1="belt" polycoef="0 0 0 0 0" solref=".004 1" solimp=".99 .999 .001"/></equality>
    <actuator><velocity name="motor" joint="motor" kv="1" forcerange="${-STRENGTH} ${STRENGTH}"/></actuator>`),
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const motor = sim.joint('motor'), turn = sim.joint('fan'), slip = sim.joint('slip'), drive = sim.actuator('motor');
    const idler = sim.body('slider'), dof = sim.model.jnt_dofadr;
    const pulley = viz.add(gear(16, SMALL, 0.05, 'steel', 3)), rim = viz.add(gear(48, BIG, 0.05, 'brass', 5));
    pulley.position.set(MOTOR.x, FRONT, MOTOR.z);
    rim.position.set(WHEEL.x, FRONT, WHEEL.z);
    const face = viz.face(sim.body('robot'), v(MOTOR.x, -0.013, 0.16), 0.06);
    const pull = viz.arrow('force', { scale: 0.009, unit: 'N' }), status = viz.label('', 'danger'), wants = viz.label('', 'force'), hotShaft = viz.label('', 'danger');
    const beltHeat = hud.gauge({ label: 'Belt heat', unit: '%', min: 0, max: 100, digits: 0, color: 'danger' }), shaftHeat = hud.gauge({ label: 'Bearing heat', unit: '%', min: 0, max: 100, digits: 0, color: 'danger' });
    const ring = viz.zone('disc', v(0.235, 0, 0.015), v(WHEEL.x, 0.09, WHEEL.z));
    ring.object.rotation.x = Math.PI / 2;
    const air = v(MOTOR.x + 0.02, FRONT, MOTOR.z + SMALL + 0.01), at = v(0, 0, 0), where = new Vector3(), drag = new Vector3();
    const beltPaint = paintOf('shell'), chain = viz.add(new InstancedMesh(new BoxGeometry(1, WIDTH, 0.007), beltPaint, BLOCKS));
    chain.castShadow = true;
    chain.frustumCulled = false;
    const tone = new Color();
    for (let i = 0; i < BLOCKS; i++) chain.setColorAt(i, tone.setHex(i % 12 < 3 ? 0xa8c8e8 : 0x23283a));
    // The belt runs clockwise: over the wheel, back below, around the motor, under the tightener.
    const cx = [MOTOR.x, SLIDE, WHEEL.x], cz = [MOTOR.z, LOOSE, WHEEL.z], r = [SMALL, -IDLER, BIG];
    const heading = [0, 0, 0], line = [0, 0, 0], arc = [0, 0, 0], m = new Matrix4();
    let good = 0, open = 0, need: number = OPEN[0][0], wish = need, stay = 5, tension: number = TENSE[0], slipping = 0, hotBelt = 0, hotShafts = 0, cooling = 0, puffIn = 0, travel = 0, most = 0, out = 0, now = 0;
    const done = () => good >= BLOW;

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
      need: () => wish,
      step(dt) {
        now += dt;
        const { pos } = idler, { model } = sim, speed = turn.vel;
        // The blades open wide, and close again at least half.
        if (!done() && (stay -= dt) <= 0) {
          open = open === 2 ? rng.int(2) : 2;
          wish = rng.range(OPEN[open][0], OPEN[open][1]);
          stay = open === 2 ? rng.range(5, 5.6) : rng.range(7, 8);
          sfx('tap', 0.5);
        }
        need += Math.max(-4 * dt, Math.min(4 * dt, wish - need));
        where.copy(pos);
        where.z += Math.max(-0.3 * dt, Math.min(0.3 * dt, controls.tight.value.z - pos.z));
        idler.place(where);
        tension = TENSE[0] + ((TENSE[1] - TENSE[0]) * (LOOSE - pos.z)) / (LOOSE - TIGHT);
        const load = (need * BIG) / FAST, rub = 0.01 + RUB * tension; // N·m per rad/s of the fan, N·m in the bearings
        model.dof_armature[dof[turn.id]] = SPIN_UP * load;
        model.dof_frictionloss[dof[slip.id]] = GRIP * tension * SMALL;
        model.dof_frictionloss[dof[motor.id]] = rub;
        turn.push(-load * speed);
        // The motor asks for a little more speed, because it gives way under load.
        drive.ctrl = cooling > 0 ? 0 : FAST * RATIO + Math.min(GRIP * tension, need) * SMALL + rub;
        const rubbing = Math.abs(slip.vel) * SMALL;
        slipping = rubbing > 0.02 ? Math.min(1, slipping + 6 * dt) : Math.max(0, slipping - 6 * dt);
        travel += speed * BIG * dt;
        if (done()) return;
        // Slipping heats the belt, squeezing heats the bearings. Both cool by themselves.
        const running = cooling <= 0 && now > 1.5;
        hotBelt = Math.max(0, hotBelt + ((running && slipping > 0.5 ? 0.3 : 0) - 0.12 * hotBelt) * dt);
        hotShafts = Math.max(0, hotShafts + 0.12 * ((cooling > 0 ? 0 : (tension / EASY) ** 2) - 1) * dt);
        if (cooling > 0) cooling -= dt;
        else if (hotBelt >= 1 || hotShafts >= 1) {
          tell(hotBelt >= 1 ? 'The belt smokes from slipping. The motor stops until it is cool.' : 'The bearings are too hot from the tight belt. The motor stops until they are cool.');
          sfx('thud', 0.5);
          cooling = COOL;
          hotBelt = Math.min(hotBelt, 0.6);
          hotShafts = Math.min(hotShafts, 0.8);
        }
        if (slipping === 1 && running && (puffIn -= dt) < 0) {
          puffIn = 0.12;
          viz.puff(air, undefined, { size: 0.012 + 0.02 * hotBelt });
        }
const green = Math.abs(speed - FAST) < BAND && slipping === 0 && cooling <= 0;
        out = green || now < 1.5 ? 0 : out + dt;
        if (green) good += dt;
        else if (out > 1.5) good = Math.max(0, good - 3 * dt); // a short slip costs nothing, a long one a lot
        most = Math.max(most, need);
        if (!done()) return;
        at.x = WHEEL.x;
        at.z = 0.62;
        viz.pop('Fresh air!', at, 'goal');
        sfx('ding');
      },
      progress: () => Math.min(1, good / BLOW),
      live(m) {
        m.T = tension;
        m.mu = GRIP;
        m.F = GRIP * tension;
        m.need = need;
        m.most = most;
      },
      frame() {
        pulley.rotation.y = motor.pos;
        rim.rotation.y = turn.pos;
        drawBelt();
        for (const a of [0, 90, 180, 270]) for (let i = 0; i < 3; i++) viz.scene.meshes[sim.geom(`blade${i}_${a}`).id]!.visible = i === open;
        beltPaint.emissive.setHex(heatColor(0.4 + hotBelt));
        beltPaint.emissiveIntensity = Math.min(1, hotBelt);
        // The pull that the belt carries to the fan, at the lower side of the wheel.
        at.x = WHEEL.x - 0.05;
        at.z = WHEEL.z - BIG - 0.03;
        pull.set(at, drag.set(-Math.min(GRIP * tension, (need * Math.abs(turn.vel)) / FAST), 0, 0));
        at.x = WHEEL.x;
        at.z = WHEEL.z + 0.27;
        wants.number(need, 'N needed').at(at);
        at.x = MOTOR.x;
        at.z = MOTOR.z + 0.12;
        status.at(at);
        status.visible = cooling > 0 || (slipping === 1 && now > 1.5);
        status.text = cooling > 0 ? 'Cooling down' : 'Slipping!';
        at.x = WHEEL.x;
        at.z = 0.16;
        hotShaft.at(at);
        hotShaft.text = 'Bearings hot!';
        hotShaft.visible = hotShafts > 0.75;
        beltHeat.set(100 * hotBelt);
        shaftHeat.set(100 * Math.min(1, hotShafts));
        ring.fill = good / BLOW;
        face.mood = done() ? 'happy' : cooling > 0 ? 'dizzy' : (slipping === 1 && now > 1.5) || hotShafts > 0.75 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('The blades open: more pull. Tighten the belt before it slips.');
    while (s.run.progress() < 1) {
      const { run } = s, tension = (1.12 * run.need()) / GRIP;
      if (run.progress() > 0.4) s.say('They close: loosen it, and the bearings cool.');
      yield s.set('tight', [SLIDE, 0, LOOSE - ((LOOSE - TIGHT) * (tension - TENSE[0])) / (TENSE[1] - TENSE[0])], 0.3);
      yield s.wait(0.1);
    }
  },
});
