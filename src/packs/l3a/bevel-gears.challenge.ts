import { Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { bevelGear, follow } from './l3a-gears-parts.ts';

const R = 0.1, TEETH = 20, Z = 0.42; // the three equal gears, and the height where their axes cross
const DEG = Math.PI / 180;
/** What the head should do: nod and turn in degrees. */
const POSES = [
  { ask: 'Are you a robot? Yes: down...', nod: 25, turn: 0, hold: 0.5 },
  { ask: '...and up.', nod: -20, turn: 0, hold: 0.5 },
  { ask: 'Are you a toaster? No: this way...', nod: 0, turn: 40, hold: 0.5 },
  { ask: '...and that way.', nod: 0, turn: -40, hold: 0.5 },
  { ask: 'Look down at the ball!', nod: 30, turn: 50, hold: 1 },
] as const;
const NEAR = 5 * DEG;

export default defineChallenge({
  hook: 'Both motors lie flat. The neck stands upright between them.',
  goal: 'Match the green head: nod yes, shake no, then look at the ball.',
  why: 'Bevel gears send motion around a corner. In robot wrists and necks, two motors share both movements this way.',
  hints: ['Move one motor alone and look what the head does.', 'Same way: the head nods. Opposite ways: the top gear spins and the head turns.', 'For the ball: left motor 80, right motor -20.'],
  simplified: 'The teeth are drawn. The physics links the three gears with exact ratios, without play or friction.',
  camera: { from: [0.38, -1.75, 1.06], look: [0.04, 0, 0.45] },
  mat: { size: [1.1, 0.95] },
  controls: {
    left: { type: 'slider', label: 'Left motor', min: -90, max: 90, value: 0, step: 5, unit: '°', keys: ['KeyA', 'KeyD'] },
    right: { type: 'slider', label: 'Right motor', min: -90, max: 90, value: 0, step: 5, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <body name="base">
        <geom type="box" size=".3 .12 .02" pos="0 .02 .02" material="graphite"/>
        ${[-1, 1].map((side) => `
        <geom type="box" size=".025 .05 ${(Z - 0.05) / 2}" pos="${side * 0.22} .02 ${(Z - 0.05) / 2}" material="graphite"/>
        <geom type="cylinder" size=".062 .06" pos="${side * 0.235} 0 ${Z}" euler="0 90 0" material="shell"/>
        <geom type="cylinder" size=".064 .008" pos="${side * 0.27} 0 ${Z}" euler="0 90 0" material="sky"/>`).join('')}
        <geom type="capsule" size=".013" fromto="-.18 0 ${Z} .18 0 ${Z}" material="steel"/>
      </body>
      ${(['left', 'right'] as const).map((name) => `
      <body name="${name}" pos="0 0 ${Z}">
        <joint name="${name}" axis="1 0 0" armature=".01"/>
        <geom type="sphere" size=".02" mass=".05" group="3"/>
        <geom type="box" size=".018 .012 .012" pos="${name === 'left' ? -0.155 : 0.155} 0 .058" mass=".01" material="player"/>
      </body>`).join('')}
      <body name="neck" pos="0 0 ${Z}">
        <joint name="nod" axis="1 0 0" damping=".05"/>
        <geom type="sphere" size=".026" mass=".1" material="graphite"/>
        <geom type="capsule" size=".013" fromto="0 0 0 0 0 .14" mass=".05" material="steel"/>
        <body name="head">
          <joint name="turn" axis="0 0 1" damping=".05"/>
          <geom type="cylinder" size=".04 .03" pos="0 0 .14" mass=".05" material="graphite"/>
          <geom type="box" size=".115 .085 .08" pos="0 0 .25" mass=".5" material="shell"/>
          <geom type="cylinder" size=".03 .013" pos="-.125 0 .25" euler="0 90 0" mass=".02" material="sky"/>
          <geom type="cylinder" size=".03 .013" pos=".125 0 .25" euler="0 90 0" mass=".02" material="sky"/>
          <geom type="capsule" size=".005" fromto="0 0 .32 0 0 .38" mass=".005" material="steel"/>
          <geom type="sphere" size=".014" pos="0 0 .39" mass=".005" material="rose"/>
        </body>
      </body>
      <geom type="cylinder" size=".045 .012" pos=".383 -.4 .012" material="graphite"/>
      <geom type="cylinder" size=".014 .21" pos=".383 -.4 .22" material="graphite"/>
      <geom type="sphere" size=".04" pos=".383 -.4 .47" material="rose"/>
    </worldbody>
    <tendon>
      <fixed name="left"><joint joint="left" coef="1"/><joint joint="nod" coef="-1"/><joint joint="turn" coef="-1"/></fixed>
      <fixed name="right"><joint joint="right" coef="1"/><joint joint="nod" coef="-1"/><joint joint="turn" coef="1"/></fixed>
    </tendon>
    <equality>
      <tendon tendon1="left" polycoef="0 0 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
      <tendon tendon1="right" polycoef="0 0 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
    </equality>
    <actuator>
      <position name="left" joint="left" kp="60" dampratio="1"/>
      <position name="right" joint="right" kp="60" dampratio="1"/>
    </actuator>`),
  start({ sim, controls, viz, hud, tell, sfx }) {
    const nod = sim.joint('nod'), turn = sim.joint('turn'), head = sim.body('head');
    const sides = (['left', 'right'] as const).map((name, i) => {
      const sign = i === 0 ? 1 : -1, gear = viz.add(bevelGear(TEETH, R, R, 'player', 5));
      // Wide face outwards, tip in the middle, and a gap between two teeth on top.
      gear.geometry.rotateZ(Math.PI / TEETH).rotateY((sign * Math.PI) / 2).translate(-sign * R, 0, 0);
      return { control: controls[name], motor: sim.actuator(name), joint: sim.joint(name), body: sim.body(name), gear, spin: viz.twist('velocity', { full: 1.5, radius: 0.09 }), at: v(-sign * 0.31, 0, Z) };
    });
    const top = viz.add(bevelGear(TEETH, R, R, 'brass', 5));
    top.geometry.rotateX(Math.PI).translate(0, 0, R);
    const face = viz.face(head, v(0, -0.09, 0.25), 0.09);
    const ghost = viz.ghost(head), ask = viz.label('', 'goal'), headSpin = viz.twist('velocity', { full: 1.5, radius: 0.13 });
    const nodGauge = hud.gauge({ label: 'Nod', unit: '°', min: -90, max: 90, digits: 0, color: 'signal' });
    const turnGauge = hud.gauge({ label: 'Turn', unit: '°', min: -90, max: 90, digits: 0, color: 'signal' });
    const X = new Vector3(1, 0, 0), UP = new Vector3(0, 0, 1), yaw = new Quaternion(), at = new Vector3(), collar = new Vector3(), askAt = v(0, 0, Z + 0.45);
    let step = 0, held = 0, alone = 0;

    function show(): void {
      const { nod: p, turn: y, ask: text } = POSES[step];
      ghost.quaternion.setFromAxisAngle(X, p * DEG).multiply(yaw.setFromAxisAngle(UP, y * DEG));
      ask.text = text;
    }
    show();
    return {
      step(dt) {
        for (const { control, motor } of sides) motor.ctrl += Math.max(-2.5 * dt, Math.min(2.5 * dt, control.value * DEG - motor.ctrl));
        const one = Math.abs(sides[0].motor.ctrl) > 0.4 !== Math.abs(sides[1].motor.ctrl) > 0.4;
        if (alone >= 0 && one && step === 0 && (alone += dt) > 1) {
          alone = -1;
          tell('One motor alone does half a nod and half a turn.');
        }
        if (step === POSES.length) return;
        const pose = POSES[step], near = Math.abs(nod.pos - pose.nod * DEG) < NEAR && Math.abs(turn.pos - pose.turn * DEG) < NEAR;
        held = near ? held + dt : 0;
        if (held < pose.hold) return;
        held = 0;
        viz.pop(['Yes!', 'Yes!', 'No!', 'No!', 'Found it!'][step], at.set(0, -0.1, Z + 0.42), 'goal');
        sfx(++step === 2 || step === 4 ? 'ding' : 'pop');
        if (step < POSES.length) show();
      },
      progress: () => step / POSES.length,
      live(m) {
        m.left = sides[0].joint.pos / DEG;
        m.right = sides[1].joint.pos / DEG;
        m.nod = (m.left + m.right) / 2;
        m.turn = (m.left - m.right) / 2;
      },
      frame() {
        for (const { gear, body, spin, joint, at: where } of sides) {
          follow(gear, body);
          spin.set(where, at.set(joint.vel, 0, 0));
        }
        follow(top, head);
        ghost.visible = ask.visible = step < POSES.length;
        ghost.position.copy(head.pos);
        ask.at(askAt);
        at.copy(UP).applyQuaternion(head.quat);
        headSpin.set(collar.copy(at).multiplyScalar(0.15).add(head.pos), at.multiplyScalar(turn.vel));
        nodGauge.set(nod.pos / DEG);
        turnGauge.set(turn.pos / DEG);
        face.mood = step === POSES.length || held > 0 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const texts = ['Both motors the same way: the top gear cannot spin, so the head nods.', '', 'Opposite ways: the top gear spins, and the motion turns a corner.', '', 'Nod and turn together: add for one motor, subtract for the other.'];
    for (const [i, { nod, turn, hold }] of POSES.entries()) {
      if (texts[i]) s.say(texts[i]);
      yield s.wait(0.4);
      yield s.all(s.set('left', nod + turn, 1), s.set('right', nod - turn, 1));
      yield s.wait(hold + 0.6);
    }
  },
});
