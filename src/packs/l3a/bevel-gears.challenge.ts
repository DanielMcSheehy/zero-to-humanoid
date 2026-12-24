import { Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { bevelGear, follow } from './l3a-gears-parts.ts';

const R = 0.1, TEETH = 20, Z = 0.42; // the three equal gears, and the height where their axes cross
const DEG = Math.PI / 180;
/** What the head is asked for, one after the other: the nods and turns to choose from, in degrees. A miss brings another pair. */
const ASKS: readonly (readonly [nod: readonly number[], turn: readonly number[]])[] = [
  [[-20, 20, 30], [0]],
  [[0], [-50, -40, -30, 30, 40, 50]],
  [[20, 30], [-50, -40, 40, 50]],
  [[-20, 10], [-60, -40, 40, 60]],
];
const FAST = 2.5; // rad/s
const NEAR = 5 * DEG;

export default defineChallenge({
  hook: 'Both motors lie flat. The neck stands upright between them.',
  goal: 'Set both motors, then press Move: match 4 green heads.',
  why: 'Bevel gears send motion around a corner. In robot wrists and necks, two motors share both movements this way.',
  hints: ['Same way: the head nods. Opposite ways: the top gear spins and the head turns.', 'Give both motors the nod. Then add the turn on the left and take it off on the right.', 'Nod 10° and turn 30°: 10 + 30 = 40° on the left, 10 - 30 = -20° on the right.'],
  simplified: 'The teeth are drawn. The physics links the three gears with exact ratios, without play or friction.',
  camera: { from: [0.38, -1.75, 1.06], look: [0.04, 0, 0.45] },
  mat: { size: [1.1, 0.95] },
  controls: {
    left: { type: 'slider', label: 'Left motor', min: -90, max: 90, value: 0, step: 10, unit: '°', keys: ['KeyA', 'KeyD'] },
    right: { type: 'slider', label: 'Right motor', min: -90, max: 90, value: 0, step: 10, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    move: { type: 'tap', label: 'Move', key: 'Space' },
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
      <body name="balloon" mocap="true" pos="0 -.45 .67">
        <geom type="sphere" size=".035" material="rose"/>
        <geom type="capsule" size=".002" fromto="0 0 -.035 .01 0 -.17" material="graphite"/>
      </body>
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
  start({ sim, controls, viz, rng, tell, sfx }) {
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
    const balloon = sim.body('balloon'), X = new Vector3(1, 0, 0), UP = new Vector3(0, 0, 1), yaw = new Quaternion(), at = new Vector3(), collar = new Vector3(), askAt = v(0, 0, Z + 0.45);
    const aim = { nod: 0, turn: 0 };
    let step = 0, moving = 0, still = 0;

    /** Another head to match, never the one from before. */
    function next(): void {
      const { nod: was, turn: wasTurn } = aim, [nods, turns] = ASKS[step];
      do {
        aim.nod = rng.pick(nods);
        aim.turn = rng.pick(turns);
      } while (aim.nod === was && aim.turn === wasTurn);
      ghost.quaternion.setFromAxisAngle(X, aim.nod * DEG).multiply(yaw.setFromAxisAngle(UP, aim.turn * DEG));
      ask.text = `nod ${aim.nod}°, turn ${aim.turn}°`.replaceAll('-', '\u2212');
      balloon.place(at.set(0, -0.45, 0.25).applyQuaternion(ghost.quaternion).setZ(at.z + Z));
    }
    next();
    return {
      aim: () => (step < ASKS.length && moving === 0 ? aim : undefined),
      step(dt) {
        const free = moving === 0 && step < ASKS.length;
        for (const { control } of sides) control.enabled = free;
        controls.move.enabled = free;
        if (free && controls.move.value) {
          moving = 1;
          still = 0;
          sfx('tap');
        }
        if (moving === 0) return;
        let going = false;
        for (const { control, motor, joint } of sides) {
          const goal = control.value * DEG;
          motor.ctrl += Math.max(-FAST * dt, Math.min(FAST * dt, goal - motor.ctrl));
          going ||= Math.abs(joint.pos - goal) > 1.5 * DEG;
        }
        still = going ? 0 : still + dt;
        if (still < 0.5) return;
        moving = 0;
        const right = Math.abs(nod.pos - aim.nod * DEG) < NEAR && Math.abs(turn.pos - aim.turn * DEG) < NEAR;
        if (right) {
          viz.pop('Match!', at.set(0, -0.1, Z + 0.42), 'goal');
          sfx(++step === ASKS.length ? 'ding' : 'pop');
        } else {
          tell(`The head went to nod ${Math.round(nod.pos / DEG)}°, turn ${Math.round(turn.pos / DEG)}°. Here is another one.`.replaceAll('-', '\u2212'));
          sfx('thud', 0.4);
        }
        if (step < ASKS.length) next();
      },
      progress: () => step / ASKS.length,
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
        ghost.visible = ask.visible = step < ASKS.length;
        ghost.position.copy(head.pos);
        ask.at(askAt);
        at.copy(UP).applyQuaternion(head.quat);
        headSpin.set(collar.copy(at).multiplyScalar(0.15).add(head.pos), at.multiplyScalar(turn.vel));
        face.mood = step === ASKS.length ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    while (s.run.progress() < 1) {
      const { run } = s, aim = run.aim();
      if (!aim) {
        yield s.wait(0.1);
        continue;
      }
      const { nod, turn } = aim;
      s.say(!turn ? 'A nod: both motors the same way.' : !nod ? 'A turn: opposite ways, and the top gear spins.' : 'Both: add the turn on the left, take it away on the right.');
      yield s.wait(0.4);
      yield s.all(s.set('left', nod + turn, 1), s.set('right', nod - turn, 1));
      yield s.wait(0.3);
      yield s.tap('move');
      yield s.until(() => run.aim() !== undefined || run.progress() >= 1);
      yield s.wait(0.4);
    }
  },
});
