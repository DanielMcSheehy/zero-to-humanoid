import { Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { bevelGear, follow } from './l3a-gears-parts.ts';

const R = 0.1, TEETH = 20, Z = 0.42; // the three equal gears, and the height where their axes cross
const DEG = Math.PI / 180;
/** Balloons in the order they come: where they start and how they drift, in degrees and degrees per second of nod and turn. `flip` may mirror them. */
const BALLOONS = [
  { nod: 14, turn: 0, up: 2.5, side: 0 },
  { nod: 0, turn: 22, up: 0, side: 3.5 },
  { nod: 12, turn: 20, up: 2.5, side: 2.5 },
  { nod: -20, turn: 44, up: 0, side: -3 },
  { nod: 25, turn: 45, up: -2.5, side: -2.5 },
] as const;
const FAST = 2.5; // rad/s
const NEAR = 12, LOOK = 1, STAY = 8; // degrees around the balloon, seconds of looking that pop it, seconds until it is gone
const FAR = 0.45; // metres from the neck

export default defineChallenge({
  hook: 'Both motors lie flat. The neck stands upright between them.',
  goal: 'Steer the head with both motors. Keep looking at each balloon until it pops.',
  why: 'Bevel gears send motion around a corner. In robot wrists and necks, two motors share both movements this way.',
  hints: ['Move one motor alone and watch what the head does.', 'Same way: the head nods. Opposite ways: the top gear spins and the head turns.', 'A balloon that drifts up or down needs both motors, one that drifts askew only one.'],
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
    const gaze = viz.line('signal', { width: 0.006 }), ring = viz.zone('ball', v(0.06, 0, 0), v(0, 0, 0)), headSpin = viz.twist('velocity', { full: 1.5, radius: 0.13 });
    const balloon = sim.body('balloon'), X = new Vector3(1, 0, 0), UP = new Vector3(0, 0, 1), way = new Quaternion(), yaw = new Quaternion(), at = new Vector3(), eye = new Vector3(), collar = new Vector3();
    const aim = { nod: 0, turn: 0 };
    let popped = 0, looking = 0, age = 0, flip = 1;

    /** Where somebody looks at who nods and turns like this. */
    const ahead = (out: Vector3, far: number) => out.set(0, -far, 0.25).applyQuaternion(way).setZ(out.z + Z);
    function next(): void {
      age = looking = 0;
      flip = rng.pick([-1, 1]);
    }
    next();
    return {
      aim: () => (popped < BALLOONS.length ? aim : undefined),
      step(dt) {
        for (const { control, motor } of sides) motor.ctrl += Math.max(-FAST * dt, Math.min(FAST * dt, control.value * DEG - motor.ctrl));
        if (popped === BALLOONS.length) return;
        const { nod: n0, turn: t0, up, side } = BALLOONS[popped];
        age += dt;
        aim.nod = n0 + up * age;
        aim.turn = flip * (t0 + side * age);
        way.setFromAxisAngle(X, aim.nod * DEG).multiply(yaw.setFromAxisAngle(UP, aim.turn * DEG));
        balloon.place(ahead(at, FAR));
        const seen = Math.hypot(nod.pos / DEG - aim.nod, turn.pos / DEG - aim.turn) < NEAR;
        looking = Math.max(0, looking + (seen ? dt : -dt));
        if (looking > LOOK) {
          viz.pop('Pop!', at, 'goal');
          sfx(++popped === BALLOONS.length ? 'ding' : 'pop');
          next();
        } else if (age > STAY) {
          tell('It drifted away. Here comes another one.');
          next();
        }
      },
      progress: () => popped / BALLOONS.length,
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
        ring.visible = popped < BALLOONS.length;
        ring.pos.copy(balloon.pos);
        ring.fill = looking / LOOK;
        way.copy(head.quat);
        gaze.set(ahead(eye, 0.1), ahead(at, FAR));
        at.copy(UP).applyQuaternion(head.quat);
        headSpin.set(collar.copy(at).multiplyScalar(0.15).add(head.pos), at.multiplyScalar(turn.vel));
        face.mood = popped === BALLOONS.length || looking > 0.1 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const texts = ['It sinks: both motors the same way, and the head nods.', 'It drifts sideways: opposite ways, and the top gear spins.', 'Askew: nod and turn at once, and one motor nearly rests.'];
    while (s.run.progress() < 1) {
      const { run } = s, { nod, turn } = run.aim()!, count = Math.round(run.progress() * BALLOONS.length);
      s.say(texts[Math.min(count, 2)]);
      yield s.all(s.set('left', nod + turn, 0.5), s.set('right', nod - turn, 0.5));
    }
  },
});
