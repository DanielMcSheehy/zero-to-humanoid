import { MathUtils, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const { degToRad, clamp } = MathUtils;
const WEIGHT = 30; // N: the ball in the parcel. Arm and parcel weigh next to nothing, and are carried anyway
const SHOULDER = { x: -0.1, z: 0.6 }, PARCEL = 0.36, HALF = { x: 0.14, z: 0.11 }; // metres; the parcel along the arm, and its half size
const DAMPING = 13, FRICTION = 0.35; // N m s and N m in the gearbox
const LOST = degToRad(24), STILL = 0.035, FLOAT = 1.5; // rad and rad/s: drifted away, floating; seconds to float
const LIVES = 5, FACE = -0.085; // times it may drift away, and where the front of the parcel is

/** Two parcels, and the arm angles in which each must float, in degrees above level. */
const TESTS = [[0, 78, 38], [72, 8, 118]] as const;

export default defineChallenge({
  hook: 'A heavy ball rolls around in this parcel. Where did it stop?',
  goal: 'Move the yellow mark to where the ball is: then the arm floats in every pose.',
  why: 'A robot arm must know the weight in its hand and where it sits. Then its motors cancel gravity in every pose.',
  hints: ['The motor carries a ball at the yellow mark. Let go of the mark and see if that fits.', 'It sinks: the ball is further out than the mark. It rises: further in. Sideways counts.', 'Arm level: get the mark right along the arm. Arm up: get it right across the arm.'],
  simplified: 'The motors already carry the arm and the box. The gearbox is made slow and sticky, so that you have time to look.',
  camera: { from: [-0.02, -2.25, 0.95], look: [-0.02, 0, 0.62] },
  mat: { size: [1.15, 0.6] },
  controls: { mark: { type: 'grab', label: 'Move the mark', bodies: { mark: 'Ball is here' }, maxForce: 6, arrowScale: 0, plane: 'upright' } },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="robot" childclass="ghost" pos="${SHOULDER.x} 0 ${SHOULDER.z}">
        <geom type="cylinder" size=".15 .03" pos="0 .1 ${0.03 - SHOULDER.z}" material="graphite"/>
        <geom type="cylinder" size=".045 .2" pos="0 .1 ${0.24 - SHOULDER.z}" material="steel"/>
        <geom type="box" size=".1 .06 .13" pos="0 .1 -.06" material="shell"/>
        <geom type="cylinder" size=".055 .05" pos="0 .03 0" euler="90 0 0" material="graphite"/>
        <body name="arm" gravcomp="1">
          <joint name="shoulder" axis="0 -1 0" range="-75 175" damping="${DAMPING}" frictionloss="${FRICTION}" armature=".1"/>
          <geom type="cylinder" size=".045 .03" euler="90 0 0" mass=".2" material="steel"/>
          <geom type="capsule" size=".026" fromto="0 0 0 ${PARCEL - HALF.x} 0 0" mass=".3" material="shell"/>
          <geom type="box" size=".012 .05 .07" pos="${PARCEL - HALF.x - 0.012} 0 0" mass=".1" material="graphite"/>
          <geom name="parcel" type="box" size="${HALF.x} ${-FACE - 0.005} ${HALF.z}" pos="${PARCEL} 0 0" mass=".3" material="card"/>
          <body name="ball" pos="${PARCEL} 0 0"><geom type="sphere" size=".035" mass="${WEIGHT / 9.81}" group="4"/></body>
          <body name="mark" pos="${PARCEL} ${FACE - 0.004} 0" gravcomp="1">
            <joint name="along" type="slide" axis="1 0 0" range="${0.03 - HALF.x} ${HALF.x - 0.03}" damping="1.5" frictionloss=".05" armature=".15"/>
            <joint name="across" type="slide" axis="0 0 1" range="${0.03 - HALF.z} ${HALF.z - 0.03}" damping="1.5" frictionloss=".05" armature=".15"/>
            <geom type="cylinder" size=".034 .006" euler="90 0 0" mass=".01" material="player"/>
          </body>
        </body>
      </body>
    </worldbody>`),

  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx, hold }) {
    const hand = controls.mark.value, shoulder = sim.joint('shoulder'), arm = sim.body('arm'), ball = sim.body('ball'), mark = sim.body('mark'), parcel = sim.geom('parcel');
    const slides = [sim.joint('along'), sim.joint('across')];
    const face = viz.face(sim.body('robot'), v(0, 0.036, -0.12), 0.07);
    const twist = viz.twist('torque', { full: 16, radius: 0.12 }), drift = viz.arrow('velocity', { scale: 0.7, width: 0.012 });
    const plumb = viz.line('player', { width: 0.004, shadow: false }), reach = viz.line('signal', { width: 0.006, measure: true, shadow: false });
    const gauge = hud.gauge({ label: 'Motor torque', unit: 'N·m', min: -16, max: 16, color: 'torque', digits: 1 });
    const steady = hud.gauge({ label: 'Floats for', unit: 's', min: 0, max: FLOAT, color: 'goal', digits: 1 }), spare = hud.gauge({ label: 'Tries left', min: 0, max: LIVES, color: 'signal', digits: 0 });
    // The ball is only drawn once it has been found.
    const found = viz.add(new Mesh(new SphereGeometry(0.04, 24, 18), new MeshStandardMaterial({ color: QUANTITY.goal, roughness: 0.35 })));
    found.visible = false;

    const quadrants = rng.pick([[[1, 1], [-1, -1]], [[-1, 1], [1, -1]], [[1, -1], [-1, 1]], [[-1, -1], [1, 1]]] as const);
    const places = quadrants.map(([a, b]) => [a * rng.range(0.065, 0.1), b * rng.range(0.05, 0.07)] as const);
    const hide = (i: number) => {
      sim.model.body_pos[3 * ball.id] = PARCEL + places[i][0];
      sim.model.body_pos[3 * ball.id + 2] = places[i][1];
    };
    hide(0);

    const node = ros.node('/gravity_compensation'), broadcaster = ros.node('/joint_state_broadcaster');
    const states = broadcaster.publisher('/joint_states', 'sensor_msgs/msg/JointState'), effort = node.publisher('/effort_controller/commands', 'std_msgs/msg/Float64MultiArray');
    node.subscribe('/joint_states', 'sensor_msgs/msg/JointState');
    states.msg.name = ['shoulder'];
    broadcaster.timer(0.02, () => {
      states.msg.position[0] = shoulder.pos;
      states.msg.velocity[0] = shoulder.vel;
      states.msg.effort[0] = effort.msg.data[0] = torque;
      states.publish();
      effort.publish();
    });

    const at = new Vector3(), dir = new Vector3(), floats = hold(FLOAT), smoke = { count: 10, size: 0.03, spread: 0.3 };
    let test = 0, pose = 0, set = degToRad(TESTS[0][0]), torque = 0, holding = true, rest = 0.6, held = 0, left = LIVES, touched = false, opened = 0;
    const missed = [0, 0]; // metres from the mark to the ball, for each parcel that floated
    shoulder.pos = set;

    return {
      floating: () => !holding,
      passed: () => 3 * test + pose,
      step(dt) {
        if (hand.body) {
          touched = true;
          hand.target.y = hand.point.y;
          if (!holding) set = shoulder.pos;
          holding = true; // the arm waits while the mark moves; let go to test it
          rest = 0.25;
        }
        const goal = degToRad(TESTS[Math.min(test, 1)][Math.min(pose, 2)]);
        if (holding) {
          // Between two tests the robot simply holds the angle, whatever it costs.
          if (!hand.body) set += clamp(goal - set, -1.1 * dt, 1.1 * dt);
          torque = WEIGHT * (ball.pos.x - arm.pos.x) + 160 * (set - shoulder.pos) - 12 * shoulder.vel;
          held = floats(false);
          if (test < TESTS.length && opened <= 0 && Math.abs(goal - shoulder.pos) < 0.02 && (rest -= dt) < 0) {
            holding = false;
            sfx('tap');
          }
        } else torque = WEIGHT * (mark.pos.x - arm.pos.x); // gravity compensation: weight times sideways distance
        shoulder.push(torque);

        if (opened > 0) {
          opened -= dt;
          if (opened > 0 || test === TESTS.length) return;
          hide(test);
          for (const slide of slides) slide.pos = slide.vel = 0;
          viz.puff(parcel.pos, undefined, smoke);
          sfx('whoosh');
          tell('A new parcel. This ball lies somewhere else.');
          return;
        }
        if (holding || test === TESTS.length) return;
        const off = shoulder.pos - goal;
        held = floats(touched && Math.abs(shoulder.vel) < STILL);
        if (Math.abs(off) > LOST) {
          // Which way it went tells where the ball is: towards the side of the bigger pull.
          const further = (ball.pos.x - mark.pos.x) * Math.sign(mark.pos.x - arm.pos.x) > 0, why = further
            ? 'It sank: the ball pulls further out than your mark, so the motor gave too little.' : 'It rose: the ball sits further in than your mark, so the motor gave too much.';
          holding = true;
          set = shoulder.pos;
          rest = 0.5;
          sfx('thud');
          if (touched) left--;
          if (left === 0) fail(why);
          else tell(why);
          return;
        }
        if (held < 1) return;
        holding = true;
        set = shoulder.pos;
        rest = 0.3;
        viz.pop('It floats!', parcel.pos, 'goal');
        sfx('ding');
        if (++pose < 3) {
          if (pose === 1 && test === 0) tell('One pose fits. Does the same mark fit another pose?');
          return;
        }
        pose = 0;
        missed[test] = Math.hypot(mark.pos.x - ball.pos.x, mark.pos.z - ball.pos.z);
        test++;
        opened = 1.6;
      },
      live(n) {
        n.F = WEIGHT;
        n.r = mark.pos.x - arm.pos.x;
        n.T = n.F * n.r;
        n.need = WEIGHT * (ball.pos.x - arm.pos.x);
        n.moving = !holding && Math.abs(shoulder.vel) > STILL ? 1 : 0;
        n.first = missed[0];
        n.second = missed[1];
      },
      progress: () => (test === TESTS.length ? (opened <= 0.8 ? 1 : 0.99) : (3 * test + pose + 0.9 * held) / 6),
      frame() {
        twist.set(at.copy(arm.pos).setY(-0.08), dir.set(0, -torque, 0));
        gauge.set(torque);
        steady.set(held * FLOAT);
        spare.set(left);
        drift.visible = !holding;
        if (!holding) drift.set(at.copy(parcel.pos).setY(-0.13), dir.set(-Math.sin(shoulder.pos), 0, Math.cos(shoulder.pos)).multiplyScalar(PARCEL * shoulder.vel));
        // What the motor reckons with: the sideways distance from the shoulder to the mark.
        const low = 0.09;
        plumb.set(at.copy(mark.pos).setY(-0.1), dir.set(mark.pos.x, -0.1, low));
        reach.set(at.set(arm.pos.x, -0.1, low), dir);
        found.visible = opened > 0 || test === TESTS.length;
        found.position.copy(ball.pos).setY(FACE - 0.03);
        face.mood = found.visible || held > 0.15 ? 'happy' : !holding && Math.abs(shoulder.vel) > 0.12 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const shoulder = s.sim.joint('shoulder'), mark = s.sim.body('mark'), arm = s.sim.body('arm');
    yield s.until(() => s.run.floating());
    s.say('It sinks or rises: the motor holds a ball at the mark, but the real one is elsewhere.');
    while (s.run.passed() < 6) {
      yield s.until(() => s.run.floating() || s.run.passed() === 6);
      const now = s.run.passed();
      yield s.wait(0.4);
      if (s.run.passed() !== now || Math.abs(shoulder.vel) < 0.6 * STILL) {
        yield s.wait(0.2);
        continue;
      }
      // The speed tells how much torque is missing, and so how far sideways the ball must be.
      const missing = -(DAMPING * shoulder.vel + FRICTION * Math.sign(shoulder.vel)) / WEIGHT;
      s.say(missing * (mark.pos.x - arm.pos.x) > 0 ? 'It sinks: move the mark further out, sideways.' : 'It rises: move the mark further in, sideways.');
      yield s.drag('mark', 'mark', [mark.pos.x + missing, mark.pos.y, mark.pos.z], 0.6);
      yield s.drop('mark');
    }
    yield s.wait(2);
  },
});
