import { MathUtils, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';
import { armGraph } from './l6-touch-ros.ts';

const G = 9.81, RAD = MathUtils.DEG2RAD;
const BASE = { x: -0.12, z: 0.13 }; // where the base plate tilts
/** Where the hand must float, and how far the base leans to the right by then, in degrees. */
const STOPS = [
  { at: v(0.3, 0, 0.66), lean: 0 }, { at: v(0.02, 0, 0.98), lean: 0 },
  { at: v(0.4, 0, 0.76), lean: 35 }, { at: v(-0.02, 0, 0.68), lean: -40 },
] as const;
const COMPASS = v(-0.52, 0, 0.42); // where the two arrows for down start
// The elbow never gets straight: a hand cannot push a straight arm back in.
const model = planarArm({ home: [40, -70], limits: [[-170, 170], [-150, -30]],
  tool: { body: '<geom type="capsule" fromto="0 0 0 0 0 .04" size=".012" mass=".02" material="steel"/><geom type="sphere" pos="0 0 .05" size=".032" mass=".02" material="player"/>', tip: [0, 0, 0.05] },
});

export default defineChallenge({
  hook: 'This arm can float in every pose. If it knows which way is down.',
  goal: 'Guide the hand into each green ball and let go. It must float there.',
  why: 'Arms on walls, ceilings and walking robots add this torque all the time. A wrong mounting angle makes them drift.',
  hints: ['One fixed torque fits one pose only. Let the motors use the joint angles.', 'When the base tilts, turn the dark arrow until it lies on the orange one.', 'Base angle: 0° for the first two balls, then 35°, then -40°.'],
  camera: { from: [-0.02, -2, 0.9], look: [0, 0, 0.55] },
  mat: { size: [1.2, 0.7] },
  controls: {
    hand: { type: 'grab', label: 'Guide', bodies: { arm_mount: 'Robot hand' }, maxForce: 6, arrowScale: 0.05 },
    motors: { type: 'choice', label: 'Motor torque', options: { off: 'Off', fixed: 'Fixed', angles: 'From joint angles' }, value: 'off' },
    base: { type: 'slider', label: 'Base angle in model', min: -60, max: 60, value: 0, step: 1, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".16 .1 .012" pos="${BASE.x} .05 .012" material="graphite"/>
      <geom class="ghost" type="box" size=".03 .012 .055" pos="${BASE.x} .14 .07" material="steel"/>
      <geom class="ghost" type="box" size=".03 .012 .055" pos="${BASE.x} -.04 .07" material="steel"/>
      <body name="plate" pos="${BASE.x} 0 ${BASE.z}">
        <joint name="lean" axis="0 1 0" armature="2" damping="20"/>
        <geom class="ghost" type="cylinder" size=".016 .105" pos="0 .05 -.012" euler="90 0 0" material="brass" mass=".5"/>
        <geom class="ghost" type="box" size=".13 .085 .01" pos="0 .05 -.01" material="wood" mass="2"/>
        ${model.body}
      </body>
    </worldbody>
    ${model.sections}
    <actuator><position name="lean" joint="lean" kp="20000" kv="900"/></actuator>`),

  start({ sim, viz, hud, controls, ros, tell, sfx, hold }) {
    const arm = openArm({ sim, viz }, model), guide = controls.hand.value;
    arm.gravity = 0; // this challenge computes the gravity torque itself
    // Gear friction, so that a tiny error does not make the arm creep.
    [0.2, 0.12].forEach((friction, i) => { sim.model.dof_frictionloss[sim.model.jnt_dofadr[arm.joints[i].id]] = friction; });
    // A firm grip: the engine makes a grab as stiff as the held body is heavy, and this one counts as very light.
    sim.model.body_invweight0[2 * sim.body('arm_mount').id] = 1 / 0.6;
    armGraph(ros, arm, '/gravity_compensation');

    const links = [sim.body('arm_link1'), sim.body('arm_link2')];
    const lean = sim.joint('lean'), leaning = sim.actuator('lean');
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    const ball = viz.zone('ball', v(0.055, 0, 0), STOPS[0].at);
    const real = viz.arrow('force', { scale: 1, width: 0.012 }), thought = viz.arrow('signal', { scale: 1, width: 0.009 });
    viz.label('gravity', 'force').at(COMPASS, 0.06);
    const thoughtText = viz.label('model', 'signal');
    const twists = [viz.twist('torque', { full: 14, radius: 0.1 }), viz.twist('torque', { full: 14, radius: 0.075 })];
    const plot = hud.plot({ label: 'Shoulder torque', unit: 'N m', min: -12, max: 12, seconds: 8, lines: [{ label: 'Gravity', color: 'force' }, { label: 'Motor', color: 'torque' }] });
    const torque = new Float64Array(2), needed = new Float64Array(2), down = v(0, 0, -1), believed = new Vector3();
    const at = new Vector3(), dir = new Vector3(), floats = hold(1.5);
    let stop = 0, held = 0, mode = '', hinted = 0, stuck = 0, drift = 0;

    /** Motor torques that hold the arm up when gravity pulls along `pull`. Joints turn from x towards z. */
    const weigh = (pull: Vector3, out: Float64Array) => {
      for (let i = 0; i < 2; i++) {
        const { com, pos, mass } = links[i];
        out[i] = -mass * G * ((com.x - pos.x) * pull.z - (com.z - pos.z) * pull.x);
      }
    };
    return {
      stop: () => stop,
      settled: () => Math.abs(lean.pos - STOPS[Math.min(stop, STOPS.length - 1)].lean * RAD) < 0.01,
      step(dt) {
        guide.target.y = guide.point.y;
        const now = STOPS[Math.min(stop, STOPS.length - 1)], goal = now.lean * RAD;
        leaning.ctrl += Math.max(-0.6 * dt, Math.min(0.6 * dt, goal - leaning.ctrl));

        // The model only knows its own joint angles and the base angle it was told.
        const off = lean.pos - controls.base.value * RAD;
        believed.set(-Math.sin(off), 0, -Math.cos(off));
        weigh(down, needed);
        if (controls.motors.value === 'angles') weigh(believed, torque);
        else if (controls.motors.value === 'off') torque.fill(0);
        else if (mode !== 'fixed') weigh(believed, torque); // taken once, then kept
        mode = controls.motors.value;
        arm.toTorques(torque);
        arm.step();
        plot.push(needed[0], torque[0]);

        if (stop === STOPS.length) return;
        ball.pos.copy(now.at);
        const inside = ball.contains(arm.tip.pos);
        held = floats(inside && !guide.body && arm.tip.vel.length() < 0.04);
        hinted -= dt;
        // Only a real difference counts: a hand also pulls hard for a moment when it starts to move the arm.
        const wrong = Math.max(Math.abs(needed[0] - torque[0]), Math.abs(needed[1] - torque[1])) > 0.4, speed = arm.tip.vel.length();
        stuck = wrong && guide.body && guide.force.length() > 5.7 && speed < 0.03 ? stuck + dt : 0;
        drift = wrong && !guide.body && mode !== 'off' && speed > 0.08 ? drift + dt : 0;
        if (hinted < 0 && (stuck > 0.4 || drift > 0.4)) {
          hinted = 6;
          tell(mode === 'off' ? 'Too heavy for your hand. Let the motors carry the arm.'
            : mode === 'fixed' ? 'This fixed torque belongs to another pose.'
              : 'The model has the wrong idea of down, so its torque does not fit.');
        }
        if (held < 1) return;
        viz.pop('It floats!', now.at, 'goal');
        sfx('ding');
        held = 0;
        if (++stop < STOPS.length) {
          ball.pos.copy(STOPS[stop].at);
          if (STOPS[stop].lean !== now.lean) {
            tell('The base tilts. The model does not know that yet.');
            hinted = 5;
            sfx('whoosh');
          }
        }
      },
      progress: () => (stop + 0.99 * held) / STOPS.length,
      frame() {
        ball.visible = stop < STOPS.length;
        ball.fill = held;
        face.mood = held > 0 || stop === STOPS.length ? 'happy' : arm.tip.vel.length() > 0.4 ? 'dizzy' : 'calm';
        // Down for real, and down for the model: the same place, so that they can be compared.
        real.set(at.copy(COMPASS), dir.copy(down).multiplyScalar(0.26));
        thought.visible = thoughtText.visible = mode === 'angles';
        if (mode === 'angles') {
          thought.set(at.setY(-0.03), dir.copy(believed).multiplyScalar(0.2));
          thoughtText.at(dir.multiplyScalar(1.1).add(at)).pos.x -= 0.12;
        }
        for (let i = 0; i < 2; i++) twists[i].set(at.copy(links[i].pos).setY(-0.07), dir.set(0, -torque[i], 0));
      },
    };
  },

  *solution(s) {
    const guide = function* (i: number) {
      yield s.drag('hand', 'arm_mount', STOPS[i].at, 1.6, [0, 0, 0.05]);
      yield s.wait(0.9);
      yield s.drop('hand');
      yield s.until(() => s.run.stop() > i, 5);
    };
    s.say('Motors off: too heavy for one hand.');
    yield s.drag('hand', 'arm_mount', STOPS[0].at, 1, [0, 0, 0.05]);
    yield s.wait(0.8);
    s.say('Torque from the joint angles fits every pose.');
    yield s.set('motors', 'angles');
    yield* guide(0);
    s.say('A new pose needs a new torque. The model adds it by itself.');
    yield* guide(1);
    s.say('Now the base leans: tell the model which way is down.');
    yield s.wait(0.8);
    yield s.set('base', STOPS[2].lean, 1);
    yield s.until(() => s.run.settled());
    yield* guide(2);
    s.say('Leaning the other way: a new angle again.');
    yield s.set('base', STOPS[3].lean, 1.8);
    yield s.until(() => s.run.settled());
    yield* guide(3);
  },
});
