import { Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';
import { armGraph, handForce } from './l6-touch-ros.ts';

const BACK = { x: 0.1, z: 0.11, long: 0.36, high: 0.15 }; // the bear's back: an ellipsoid
/** What the hand feels: a ball that is as round as the middle of the back. Contacts with an ellipsoid drop out now and then. */
const ROUND = BACK.long ** 2 / BACK.high;
const BREATH = { deep: 0.025, every: 4 }; // m up and down, s
const TOO_HARD = 32, CLOSE = 2.5, DROP = 0.075; // N: wakes the bear, and how near the push must be; m, a fall that wakes it too
const HOLD = 400; // N/m, how firmly the hand keeps a height
const FREE = 10, TOUCH = 40; // N s/m, what brakes a pushing hand in the air and on the back
type Side = 'left' | 'right';
/** Two sore muscles, each a row of spots that turn green one by one, and a small bird asleep between them. */
const MIDDLE = { left: -0.06, right: 0.26 }, SPOTS = 5, STEP = 0.024, RUB = 0.4; // m, m and s
const spotX = (side: Side, i: number) => MIDDLE[side] + (i - (SPOTS - 1) / 2) * STEP;
const BIRD = { x: 0.1, wide: 0.055, high: 0.1 }; // m, for the middle of the palm: beside it, and above the back
/** The left muscle comes twice. Each time another push is needed, in another order in every try. */
const STROKES: readonly Side[] = ['left', 'right', 'left'], PUSHES = [7, 17, 12];
const GAIN = 12; // per second, how quickly the hand corrects its push
const R = 0.035;
const top = (x: number) => BACK.high * Math.sqrt(1 - ((x - BACK.x) / BACK.long) ** 2);
/** Where the middle of the palm is when it just touches there, halfway through a breath. */
const reach = (x: number) => BACK.z + top(x) + R - 0.005;
const model = planarArm({
  pos: [-0.4, 0, 0], height: 0.5, links: [0.4, 0.36], home: [48, -78],
  tool: { body: `<geom type="cylinder" size=".012 .03" pos="0 0 .03" mass=".03" material="steel"/><geom name="palm" type="sphere" size="${R}" pos="0 0 .085" mass=".08" material="rubber"/>`, tip: [0, 0, 0.085] },
});

export default defineChallenge({
  hook: 'Massage a sleeping bear. Its back never stays at one height.',
  goal: 'Stroke the red muscle with the push it needs. Do not touch the bird.',
  why: 'Robots that sand, wipe or massage go near by height, then hold a push: no surface is exactly where they think.',
  hints: [
    'Holding a height presses harder each time the bear breathes in.',
    'Touch the back, switch on force control, and stroke. Switch it off to lift the hand.',
    'In the air there is nothing to push on, so the hand drops. Go down by height first.',
  ],
  camera: { from: [0.08, -1.7, 0.8], look: [0.08, 0, 0.3] },
  mat: { size: [1.2, 0.6] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [MIDDLE.left, -0.09, 0.45], x: [-0.14, 0.34], z: [0.2, 0.55] },
    force: { type: 'toggle', label: 'Force control', key: 'KeyF' },
    push: { type: 'slider', label: 'Push', min: 0, max: 30, value: 4, step: 1, unit: 'N', keys: ['KeyA', 'KeyD'] },
  },
  mjcf: bench(`${model.xml}
    <default><default class="bear"><geom contype="0" conaffinity="0" material="card"/></default></default>
    <worldbody>
      <body name="bear" pos="${BACK.x} 0 ${BACK.z}"><joint name="breath" type="slide" axis="0 0 1"/>
        <geom class="bear" name="back" type="ellipsoid" size="${BACK.long} .17 ${BACK.high}" mass="8"/>
        <geom class="bear" name="skin" type="sphere" group="3" size="${ROUND}" pos="0 0 ${BACK.high - ROUND}" mass=".001"/>
        <geom class="bear" type="ellipsoid" size=".12 .11 .11" pos=".42 0 .0" mass="1"/>
        <geom class="bear" type="ellipsoid" size=".06 .055 .045" pos=".53 0 -.03" material="wood" mass=".2"/>
        <geom class="bear" type="sphere" size=".016" pos=".588 0 -.02" material="graphite" mass=".02"/>
        <geom class="bear" type="capsule" size=".005" fromto=".465 -.098 .022 .5 -.082 .022" material="graphite" mass=".01"/>
        <geom class="bear" type="ellipsoid" size=".02 .035 .035" pos=".38 -.07 .1" mass=".05"/><geom class="bear" type="ellipsoid" size=".02 .035 .035" pos=".38 .07 .1" mass=".05"/>
        <geom class="bear" type="ellipsoid" size=".09 .045 .045" pos=".26 -.15 -.06" mass=".2"/><geom class="bear" type="ellipsoid" size=".09 .045 .045" pos="-.2 -.14 -.06" mass=".2"/>
        ${(['left', 'right'] as const).flatMap((side) => Array.from({ length: SPOTS }, (_, i) => {
          const x = spotX(side, i) - BACK.x;
          return `<geom class="bear" name="${side}${i}" type="ellipsoid" size=".0115 .036 .007" pos="${x} 0 ${top(x + BACK.x)}" euler="0 ${(Math.asin(x / BACK.long) * BACK.high / BACK.long * 57.3).toFixed(1)} 0" mass=".001"/>`;
        })).join('')}
        <body name="bird" pos="${BIRD.x - BACK.x} 0 ${BACK.high}">
          <geom class="bear" type="ellipsoid" size=".03 .022 .02" pos="0 0 .018" material="sky" mass=".001"/><geom class="bear" type="sphere" size=".015" pos=".022 0 .043" material="sky" mass=".001"/>
          <geom class="bear" type="ellipsoid" size=".009 .004 .003" pos=".041 0 .041" material="brass" mass=".001"/><geom class="bear" type="ellipsoid" size=".02 .008 .005" pos="-.034 0 .026" euler="0 20 0" material="sky" mass=".001"/>
          <geom class="bear" type="capsule" size=".0015" fromto=".022 -.0145 .044 .03 -.013 .044" material="graphite" mass=".001"/>
        </body>
      </body>
    </worldbody>
    <contact><pair geom1="palm" geom2="skin" condim="3" friction=".1 .1 .005 .0001 .0001" solref=".08 1" solimp=".05 .6 .02"/></contact>
    <actuator><position name="breath" joint="breath" kp="60000" kv="1500"/></actuator>`),

  start({ sim, viz, hud, controls, ros, rng, tell, sfx }) {
    const arm = openArm({ sim, viz }, model), { tip } = arm, palm = sim.geom('palm'), bear = sim.body('bear'), breath = sim.actuator('breath');
    const node = armGraph(ros, arm, '/force_controller'), sensor = ros.node('/force_torque_sensor_broadcaster');
    const wrench = sensor.publisher('~/wrench', 'geometry_msgs/msg/WrenchStamped'), target = node.publisher('~/target_wrench', 'geometry_msgs/msg/WrenchStamped');
    node.subscribe('/force_torque_sensor_broadcaster/wrench', 'geometry_msgs/msg/WrenchStamped');
    sensor.timer(0.02, () => wrench.publish());
    node.timer(0.05, () => target.publish());

    const first = rng.int(3), way = 1 + rng.int(2), pushes = PUSHES.map((_, i) => PUSHES[(first + i * way) % 3]);
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.045);
    const pushing = viz.arrow('force', { scale: 0.008, unit: 'N', width: 0.012, labelAt: 'tail' });
    const need = viz.label('', 'danger');
    const plot = hud.plot({ label: 'Push', unit: 'N', min: 0, max: 36, seconds: 8, lines: [{ label: 'Needed', color: 'goal' }, { label: 'Felt', color: 'force' }] });
    const torque = new Float64Array(2), at = new Vector3(), dir = new Vector3(), rubbed = new Float64Array(SPOTS);
    let ax = tip.pos.x, az = tip.pos.z, sum = 0, felt = 0, stroke = 0, done = 0, away = 0, puff = 0, from = 0, good = false;
    let scared = false; // force control waits until it is switched off and on again
    // For the line after a win: how far the hand rode up and down during a stroke, and the push meanwhile.
    const now = { bottom: 0, top: 0, sum: 0, time: 0 }, last = { ride: 0, mean: 0 };
    const fresh = () => {
      rubbed.fill(0);
      done = 0;
      Object.assign(now, { bottom: Infinity, top: -Infinity, sum: 0, time: 0 });
    };
    const scare = (cry: string, why: string) => {
      away = 1.2;
      scared = controls.force.value;
      viz.pop(cry, at.copy(tip.pos).setZ(tip.pos.z + 0.12), 'danger');
      sfx('thud');
      tell(why);
    };
    fresh();

    return {
      stroke: () => stroke,
      push: () => pushes[Math.min(stroke, pushes.length - 1)],
      touching: () => felt > 1,
      step(dt) {
        const { hand, force, push } = controls, { pos, vel } = tip, t = sim.time;
        breath.ctrl = BREATH.deep * Math.sin((2 * Math.PI * t) / BREATH.every);
        if ((puff += dt) > BREATH.every) {
          puff -= BREATH.every;
          viz.pop('zzz', at.set(0.62, 0, 0.2));
        }
        felt += (sim.contactForce(palm) - felt) * Math.min(1, dt / 0.02);
        const touching = felt > 0.3;
        away = Math.max(0, away - dt);
        if (!force.value) scared = false;
        const pressing = force.value && away === 0 && !scared;

        // Sideways the hand always follows the knob. Up and down it holds a height, or a push.
        ax += Math.max(-0.5 * dt, Math.min(0.5 * dt, hand.value.x - ax));
        const fx = 1500 * (ax - pos.x) - 60 * vel.x;
        let fz: number;
        if (pressing) {
          sum = touching ? Math.max(-10, Math.min(10, sum + GAIN * (push.value - felt) * dt)) : 0;
          fz = -push.value - sum - (touching ? TOUCH : FREE) * vel.z;
          az = pos.z;
        } else {
          sum = 0;
          const z = away > 0 || scared ? 0.45 : hand.value.z;
          az += Math.max(-0.25 * dt, Math.min(0.5 * dt, z - az));
          fz = HOLD * (az - pos.z) - 35 * vel.z;
        }
        if (force.value || away > 0) hand.value.z = Math.max(0.2, Math.min(0.55, pos.z)); // the knob rides along
        arm.toTorques(handForce(arm, fx, fz, torque));
        arm.step();
        wrench.msg.wrench.force.z = felt;
        target.msg.wrench.force.z = pressing ? push.value : 0;
        const over = stroke === STROKES.length, wanted = over ? 0 : pushes[stroke];
        plot.push(wanted, felt);

        const fell = touching && pressing ? from - pos.z : 0; // since it began to look for a push in the air
        if (touching || !pressing) from = pos.z;
        else from = Math.max(from, pos.z);
        good = false;
        if (over) return;
        if (away === 0 && Math.abs(pos.x - BIRD.x) < BIRD.wide && pos.z < bear.pos.z + BACK.high + BIRD.high) {
          scare('Tweet!', force.value ? 'The bird! Force control stays down. Switch it off, lift, and go over.' : 'The bird! Lift the hand higher on the way over.');
        } else if ((felt > TOO_HARD || fell > DROP) && away === 0) {
          scare('Grrr!', fell > DROP ? 'Bang! In the air it felt no push, so it dropped. Go down by height first.' : !force.value ? 'Too hard! The back rose, but the hand kept its height.' : 'Too hard! It almost woke up.');
        }
        good = away === 0 && Math.abs(felt - wanted) < CLOSE;
        const side = STROKES[stroke];
        if (!good) { // a spot forgets quickly: a push that only passes by does not help
          for (let i = 0; i < SPOTS; i++) if (rubbed[i] < RUB) rubbed[i] = Math.max(0, rubbed[i] - 2 * dt);
          return;
        }
        for (let i = 0; i < SPOTS; i++) {
          if (rubbed[i] >= RUB || Math.abs(pos.x - spotX(side, i)) > STEP * 0.6) continue;
          if ((rubbed[i] += dt) < RUB) continue;
          done++;
          sfx('tap', 0.5);
        }
        now.bottom = Math.min(now.bottom, pos.z);
        now.top = Math.max(now.top, pos.z);
        now.sum += felt * dt;
        now.time += dt;
        if (done < SPOTS) return;
        last.ride = now.top - now.bottom;
        last.mean = now.sum / now.time;
        stroke++;
        fresh();
        viz.pop('Ahh...', at.copy(pos).setZ(pos.z + 0.1), 'goal');
        sfx('ding');
        if (stroke < STROKES.length) tell('Now the other side, past the bird. It needs another push.');
      },
      progress: () => (stroke + done / SPOTS) / STROKES.length,
      live(n) {
        const { force, push } = controls;
        n.K = GAIN;
        n.F = felt;
        n.w = push.value;
        n.c = GAIN * (n.w - n.F);
        n.need = stroke < STROKES.length ? pushes[stroke] : 0;
        n.rising = Math.cos((2 * Math.PI * sim.time) / BREATH.every) > 0 ? 1 : 0;
        Object.assign(n, last);
        if (!force.value || scared || away > 0) return { note: 'By height', unknown: ['w', 'c'] };
        return felt > 0.3 ? undefined : { note: 'No touch', unknown: ['c'] };
      },
      frame() {
        const { pos } = tip, over = stroke === STROKES.length, side = over ? undefined : STROKES[stroke];
        for (const row of ['left', 'right'] as const) {
          for (let i = 0; i < SPOTS; i++) {
            const green = row === side ? rubbed[i] >= RUB : over || stroke > 0 && row === 'left' || stroke > 1;
            viz.tint(`${row}${i}`, green ? QUANTITY.goal : QUANTITY.danger, row === side && !green ? 0.7 : 0);
          }
        }
        need.visible = side !== undefined;
        if (side) {
          need.text = `${pushes[stroke]} N`;
          need.at(at.set(MIDDLE[side], -0.17, bear.pos.z - 0.01));
        }
        pushing.set(at.copy(pos).setZ(pos.z + 0.05 + 0.008 * felt).setY(-0.06), dir.set(0, 0, -felt));
        face.mood = away > 0 ? 'dizzy' : good || over ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('First by height: down until it presses.');
    yield s.set('hand', [MIDDLE.left - 0.05, 0, reach(MIDDLE.left - 0.05)], 1);
    yield s.until(() => s.run.touching());
    s.say('Breathing in lifts the back into the hand. A height is no push.');
    yield s.wait(0.8);
    s.say('Force control holds the push and lets the height follow.');
    for (let i = 0; i < STROKES.length; i++) {
      const side = STROKES[i], x = MIDDLE[side];
      yield s.set('push', s.run.push(), 0.4);
      if (i > 0) {
        s.say(i === 1 ? 'It would never let go of the back. Switch it off, and fly over the bird.' : 'Back over the bird, down gently, and only then push.');
        yield s.set('force', false);
        yield s.set('hand', [MIDDLE[STROKES[i - 1]], 0, 0.5], 0.4);
        yield s.wait(0.3);
        yield s.set('hand', [x - 0.05, 0, 0.5], 0.7);
        yield s.wait(0.3);
        yield s.set('hand', [x - 0.05, 0, reach(x - 0.05)], 0.8);
        yield s.until(() => s.run.touching());
      }
      yield s.set('force', true);
      yield s.wait(0.7);
      for (const to of [0.05, -0.05, 0.05]) if (s.run.stroke() === i) yield s.set('hand', [x + to, 0, 0], 2.4);
      yield s.until(() => s.run.stroke() > i);
    }
    yield s.wait(0.5);
  },
});
