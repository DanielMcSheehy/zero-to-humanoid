import { BoxGeometry, Color, InstancedMesh, Matrix4, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { gear, paintOf } from './l3a-gears-parts.ts';

const SMALL = 0.04, BIG = 0.12, IDLER = 0.025; // pulley radii
const MOTOR = { x: -0.36, z: 0.3 }, WHEEL = { x: 0.3, z: 0.34 }, SLIDE = -0.06; // x of the tightener
const LOOSE = 0.42, TIGHT = 0.31; // its height
const RATIO = BIG / SMALL;
const FAST = 8, BAND = 0.6; // rad/s, the speed that every fan needs
const RPM = 30 / Math.PI;
const RUB = 0.008; // N·m of bearing drag per N of tension
const TENSE = [5, 60] as const; // N, the least and the most tension
const REST = 0.01; // N·m of drag in the motor itself
const SPIN_UP = 0.3; // seconds that a fan takes to follow
const RUN = 3.5; // seconds until the fan has to blow
const ROW = 4; // fans in a row
/** Belts, how well they grip in N of pull per N of tension, the colour of their marks, and the pulls that a fan may need on them. */
const BELTS = [
  { name: 'Worn belt', grip: 0.25, color: 0xd8b070, needs: [3, 5, 8, 10] },
  { name: 'Rubber belt', grip: 0.5, color: 0xa8c8e8, needs: [6, 10, 16, 20] },
  { name: 'Rough belt', grip: 0.8, color: 0x7fd0a0, needs: [8, 16, 24, 32] },
] as const;
/** The motor is just strong enough for its fan: with more tension than this, the bearings eat too much. */
const most = (least: number) => 1.25 * least + 2;
const BLOCKS = 96, WIDTH = 0.045, FRONT = -0.06;

export default defineChallenge({
  hook: 'The motor is here, the fan is over there. Only a belt between them.',
  goal: 'Set the tension, then press Start: no slipping, no squeezing, 4 fans in a row.',
  why: 'Belts carry motion quietly to a far joint or a printer head, but only if they are tight enough and not too tight.',
  hints: ['The fan tells how much pull it needs, the belt how well it grips.', 'Pull = grip × tension. Which tension gives just the pull of this fan?', 'Grip 0.5 and 9 N of pull: 9 / 0.5 = 18 N. Take 1 or 2 N more, not 10.'],
  simplified: 'The belt is drawn. In the physics it is a friction clutch: it slips when the pull exceeds what the tension can grip.',
  camera: { from: [0.02, -1.45, 0.64], look: [0.02, 0, 0.33] },
  mat: { size: [1.15, 0.6] },
  controls: {
    tension: { type: 'slider', label: 'Tension', min: TENSE[0], max: TENSE[1], value: TENSE[0], step: 1, unit: 'N', keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Start', key: 'Space' },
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
          <geom name="blade_${a}" type="box" size=".034 .003 .055" pos="0 .1 .1" euler="0 0 20" mass=".01" material="sky"/>
          <geom name="heavy_${a}" type="box" size=".05 .004 .075" pos="0 .1 .125" euler="0 0 20" mass=".01" material="mint"/>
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
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const motor = sim.joint('motor'), turn = sim.joint('fan'), slip = sim.joint('slip'), drive = sim.actuator('motor');
    const idler = sim.body('slider'), dof = sim.model.jnt_dofadr;
    const pulley = viz.add(gear(16, SMALL, 0.05, 'steel', 3)), rim = viz.add(gear(48, BIG, 0.05, 'brass', 5));
    pulley.position.set(MOTOR.x, FRONT, MOTOR.z);
    rim.position.set(WHEEL.x, FRONT, WHEEL.z);
    const face = viz.face(sim.body('robot'), v(MOTOR.x, -0.013, 0.16), 0.06);
    const pull = viz.arrow('force', { scale: 0.009, unit: 'N' }), status = viz.label('', 'danger'), wants = viz.label('', 'force'), material = viz.label('', 'signal');
    const plot = hud.plot({ label: 'Fan speed', unit: 'rpm', min: 0, max: 120, seconds: 10, lines: [{ label: 'Motor ÷ 3', color: 'signal' }, { label: 'Fan', color: 'velocity' }], goal: [(FAST - BAND) * RPM, (FAST + BAND) * RPM] });
    const air = v(MOTOR.x + 0.02, FRONT, MOTOR.z + SMALL + 0.01), at = v(0, 0, 0), where = new Vector3(), drag = new Vector3();
    const beltPaint = paintOf('shell'), chain = viz.add(new InstancedMesh(new BoxGeometry(1, WIDTH, 0.007), beltPaint, BLOCKS));
    chain.castShadow = true;
    chain.frustumCulled = false;
    const tone = new Color();
    // The belt runs clockwise: over the wheel, back below, around the motor, under the tightener.
    const cx = [MOTOR.x, SLIDE, WHEEL.x], cz = [MOTOR.z, LOOSE, WHEEL.z], r = [SMALL, -IDLER, BIG];
    const heading = [0, 0, 0], line = [0, 0, 0], arc = [0, 0, 0], m = new Matrix4();
    let won = 0, phase: 'set' | 'run' | 'rest' = 'set', clock = 0, good = 0, kind = -1, need = 0, tension: number = TENSE[0], held = 0, slipping = 0, puffIn = 0, travel = 0;

    /** Another fan on another belt, so that the tension from before never fits again. */
    function next(): void {
      const before = kind, least = kind < 0 ? 0 : need / BELTS[kind].grip;
      let now = 0;
      do {
        kind = rng.int(BELTS.length);
        need = rng.pick(BELTS[kind].needs);
        now = need / BELTS[kind].grip;
      } while (kind === before || Math.max(now, least) <= most(Math.min(now, least)));
      for (let i = 0; i < BLOCKS; i++) chain.setColorAt(i, tone.setHex(i % 12 < 3 ? BELTS[kind].color : 0x23283a));
      chain.instanceColor!.needsUpdate = true;
      wants.text = `needs ${need} N of pull`;
      material.text = `${BELTS[kind].name}: grip ${BELTS[kind].grip}`;
      const load = (need * BIG) / FAST, { model } = sim; // N·m per rad/s
      model.dof_armature[dof[turn.id]] = SPIN_UP * load;
      const limit = (1 - BAND / FAST) * need * SMALL + REST + RUB * most(now), range = model.actuator_forcerange;
      range[2 * drive.id] = -limit;
      range[2 * drive.id + 1] = limit;
      phase = 'set';
    }
    next();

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
      /** Pull and grip while the player may choose. */
      asks: () => (phase === 'set' && won < ROW ? { need, grip: BELTS[kind].grip } : undefined),
      step(dt) {
        const { pos } = idler, { model } = sim, { grip } = BELTS[kind], free = phase === 'set' && won < ROW, speed = turn.vel;
        controls.tension.enabled = controls.go.enabled = free;
        if (free && controls.go.value) {
          phase = 'run';
          clock = good = 0;
          sfx('tap');
        }
        clock += dt;
        const wish = phase === 'run' ? controls.tension.value : TENSE[0], low = LOOSE - ((LOOSE - TIGHT) * (wish - TENSE[0])) / (TENSE[1] - TENSE[0]);
        where.copy(pos);
        where.z += Math.max(-0.4 * dt, Math.min(0.4 * dt, low - pos.z));
        idler.place(where);
        tension = TENSE[0] + ((TENSE[1] - TENSE[0]) * (LOOSE - pos.z)) / (LOOSE - TIGHT);
        const rub = REST + RUB * tension, load = (need * BIG) / FAST;
        model.dof_frictionloss[dof[slip.id]] = grip * tension * SMALL;
        model.dof_frictionloss[dof[motor.id]] = rub;
        turn.push(-load * speed - (phase === 'run' ? 0 : 4 * load * speed)); // the air, and a brake between two fans
        // The motor starts when the belt is tight. It asks for a little more speed, because it gives way under load.
        const on = phase === 'run' && Math.abs(low - pos.z) < 0.001;
        drive.ctrl = on ? FAST * RATIO + need * SMALL + rub : 0;
        const rubbing = Math.abs(slip.vel) * SMALL;
        slipping = rubbing > 0.02 ? Math.min(1, slipping + 6 * dt) : Math.max(0, slipping - 6 * dt);
        travel += speed * BIG * dt;
        plot.push((motor.vel / RATIO) * RPM, speed * RPM);
        if (slipping === 1 && phase === 'run' && (puffIn -= dt) < 0) {
          puffIn = 0.12;
          viz.puff(air, undefined, { size: 0.02 });
        }
        if (won === ROW) return;
        if (phase === 'run') {
          good = on && Math.abs(speed - FAST) < BAND && slipping === 0 ? good + dt : 0;
          if (good > 0.8) {
            won++;
            held = tension;
            at.x = WHEEL.x;
            at.z = 0.62;
            viz.pop(won === ROW ? 'Fresh air!' : 'It blows!', at, 'goal');
            sfx(won === ROW ? 'ding' : 'pop');
            clock = 0;
            if (won < ROW) phase = 'rest';
          } else if (clock > RUN) {
            tell(slipping > 0 ? `It slips: ${wish} N of tension can only pull ${(grip * wish).toFixed(1)} N here.` : `Too tight: ${wish} N squeeze the bearings, and the motor has too little left.`);
            sfx('thud', 0.4);
            won = clock = 0;
            phase = 'rest';
          }
        } else if (phase === 'rest' && clock > 1.2) next();
      },
      progress: () => won / ROW,
      live(m) {
        m.T = tension;
        m.mu = BELTS[kind].grip;
        m.F = m.mu * tension;
        m.need = need;
        m.held = held;
      },
      frame() {
        pulley.rotation.y = motor.pos;
        rim.rotation.y = turn.pos;
        drawBelt();
        for (const a of [0, 90, 180, 270]) {
          viz.scene.meshes[sim.geom(`blade_${a}`).id]!.visible = need < 10;
          viz.scene.meshes[sim.geom(`heavy_${a}`).id]!.visible = need >= 10;
        }
        // The pull that the belt carries to the fan, at the lower side of the wheel.
        at.x = WHEEL.x - 0.05;
        at.z = WHEEL.z - BIG - 0.03;
        pull.set(at, drag.set(-Math.min(BELTS[kind].grip * tension, (need * Math.abs(turn.vel)) / FAST), 0, 0));
        at.x = WHEEL.x;
        at.z = WHEEL.z + 0.27;
        wants.at(at);
        at.x = 0.1;
        at.z = 0.13;
        material.at(at);
        wants.visible = material.visible = won < ROW && phase !== 'rest';
        status.visible = phase === 'run' && clock > 0.5 && slipping === 1;
        status.text = 'Slipping!';
        at.x = MOTOR.x;
        at.z = MOTOR.z + 0.12;
        status.at(at);
        face.mood = won === ROW ? 'happy' : slipping === 1 && phase === 'run' ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    while (s.run.progress() < 1) {
      const { run } = s, asks = run.asks();
      if (!asks) {
        yield s.wait(0.1);
        continue;
      }
      s.say(run.progress() === 0 ? 'Pull = grip × tension. So the tension is the pull divided by the grip, and a little more.' : 'Another belt, another fan: divide again.');
      yield s.set('tension', Math.ceil(1.08 * (asks.need / asks.grip)), 0.8);
      yield s.wait(0.4);
      yield s.tap('go');
      yield s.until(() => run.asks() !== undefined || run.progress() >= 1);
    }
  },
});
