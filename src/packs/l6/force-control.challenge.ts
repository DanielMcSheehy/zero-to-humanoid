import { Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';
import { armGraph, handForce } from './l6-touch-ros.ts';

const BACK = { x: 0.1, z: 0.11, long: 0.36, high: 0.15 }; // the bear's back: an ellipsoid
/** What the hand feels: a ball that is as round as the middle of the back. Contacts with an ellipsoid drop out now and then. */
const ROUND = BACK.long ** 2 / BACK.high;
const BREATH = { deep: 0.025, every: 4 }; // m up and down, s
const TOO_HARD = 28, CLOSE = 1.5; // N: wakes the bear; how near the push must be
const REACH = 0.028; // m along the back
/** Sore spots: where along the back, and the push each one needs. */
const SPOTS = [{ x: -0.06, push: 8 }, { x: 0.11, push: 20 }, { x: 0.27, push: 13 }] as const;
const GAIN = 6; // per second, how quickly the hand corrects its push
const R = 0.035;
const top = (x: number) => BACK.high * Math.sqrt(1 - ((x - BACK.x) / BACK.long) ** 2);
const model = planarArm({
  pos: [-0.4, 0, 0], height: 0.5, links: [0.4, 0.36], home: [48, -78],
  tool: { body: `<geom type="cylinder" size=".012 .03" pos="0 0 .03" mass=".03" material="steel"/><geom name="palm" type="sphere" size="${R}" pos="0 0 .085" mass=".08" material="rubber"/>`, tip: [0, 0, 0.085] },
});

export default defineChallenge({
  hook: 'Massage a sleeping bear. Its back never stays at one height.',
  goal: 'Press each red spot with its number of newtons, until all three are green.',
  why: 'Robots that sand, wipe or massage must hold a push, although the surface is never exactly where they think.',
  hints: ['Holding a height presses harder each time the bear breathes in.', 'Switch on force control and set the push. The hand then rides up and down.', 'Set 8 N, 20 N and 13 N. Stay on each spot for three seconds.'],
  camera: { from: [0.08, -1.7, 0.8], look: [0.08, 0, 0.3] },
  mat: { size: [1.2, 0.6] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [SPOTS[0].x, -0.09, 0.45], x: [-0.12, 0.32], z: [0.2, 0.55] },
    force: { type: 'toggle', label: 'Force control', key: 'KeyF' },
    push: { type: 'slider', label: 'Push', min: 0, max: 30, value: 4, step: 0.5, unit: 'N', keys: ['KeyA', 'KeyD'] },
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
        ${SPOTS.map(({ x }, i) => `<geom class="bear" name="spot${i}" type="ellipsoid" size=".034 .034 .006" pos="${x - BACK.x} 0 ${top(x)}" euler="0 ${(Math.asin((x - BACK.x) / BACK.long) * BACK.high / BACK.long * 57.3).toFixed(1)} 0" mass=".001"/>`).join('')}
      </body>
    </worldbody>
    <contact><pair geom1="palm" geom2="skin" condim="3" friction=".1 .1 .005 .0001 .0001" solref=".04 1" solimp=".05 .6 .02"/></contact>
    <actuator><position name="breath" joint="breath" kp="60000" kv="1500"/></actuator>`),

  start({ sim, viz, hud, controls, ros, tell, sfx, hold }) {
    const arm = openArm({ sim, viz }, model), { tip } = arm, palm = sim.geom('palm'), bear = sim.body('bear'), breath = sim.actuator('breath');
    const node = armGraph(ros, arm, '/force_controller'), sensor = ros.node('/force_torque_sensor_broadcaster');
    const wrench = sensor.publisher('~/wrench', 'geometry_msgs/msg/WrenchStamped'), target = node.publisher('~/target_wrench', 'geometry_msgs/msg/WrenchStamped');
    node.subscribe('/force_torque_sensor_broadcaster/wrench', 'geometry_msgs/msg/WrenchStamped');
    sensor.timer(0.02, () => wrench.publish());
    node.timer(0.05, () => target.publish());

    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.045);
    const pushing = viz.arrow('force', { scale: 0.008, unit: 'N', width: 0.012, labelAt: 'tail' });
    const labels = SPOTS.map(({ push }) => viz.label(`${push} N`, 'danger'));
    const plot = hud.plot({ label: 'Push', unit: 'N', min: 0, max: 32, seconds: 8, lines: [{ label: 'Spot needs', color: 'goal' }, { label: 'Measured', color: 'force' }] });
    const torque = new Float64Array(2), at = new Vector3(), dir = new Vector3(), pressed = hold(3);
    let ax = tip.pos.x, az = tip.pos.z, sum = 0, felt = 0, spot = 0, held = 0, away = 0, puff = 0;
    // For the line after a win: how far the hand rode up and down on a spot, and the push meanwhile.
    const now = { bottom: 0, top: 0, low: 0, high: 0 }, last = { ride: 0, low: 0, high: 0 };

    return {
      spot: () => spot,
      step(dt) {
        const { hand, force, push } = controls, { pos, vel } = tip, t = sim.time;
        breath.ctrl = BREATH.deep * Math.sin((2 * Math.PI * t) / BREATH.every);
        if ((puff += dt) > BREATH.every) {
          puff -= BREATH.every;
          viz.pop('zzz', at.set(0.62, 0, 0.2));
        }
        felt += (sim.contactForce(palm) - felt) * Math.min(1, dt / 0.02);
        const touching = felt > 0.3;
        push.enabled = force.value;
        away = Math.max(0, away - dt);

        // Sideways the hand always follows the knob. Up and down it holds a height, or a push.
        ax += Math.max(-0.35 * dt, Math.min(0.35 * dt, hand.value.x - ax));
        const fx = 1500 * (ax - pos.x) - 60 * vel.x;
        let fz: number;
        if (force.value && away === 0) {
          sum = touching ? Math.max(-10, Math.min(10, sum + GAIN * (push.value - felt) * dt)) : 0;
          fz = -push.value - sum - 25 * vel.z;
          az = pos.z;
        } else {
          sum = 0;
          const z = away > 0 ? 0.42 : hand.value.z;
          az += Math.max(-0.3 * dt, Math.min(0.3 * dt, z - az));
          fz = 2500 * (az - pos.z) - 80 * vel.z;
        }
        if (force.value) hand.value.z = Math.max(0.2, Math.min(0.55, pos.z)); // the knob rides along
        arm.toTorques(handForce(arm, fx, fz, torque));
        arm.step();
        wrench.msg.wrench.force.z = felt;
        target.msg.wrench.force.z = force.value ? push.value : 0;
        plot.push(spot < SPOTS.length ? SPOTS[spot].push : 0, felt);

        if (felt > TOO_HARD && away === 0) {
          away = 1.5;
          viz.pop('Grrr!', at.copy(pos).setZ(pos.z + 0.12), 'danger');
          sfx('thud');
          tell(force.value ? 'Too hard! It almost woke up.' : 'Too hard! The back rose, but the hand kept its height.');
        }
        held = 0;
        if (spot === SPOTS.length) return;
        const { x, push: need } = SPOTS[spot];
        held = pressed(Math.abs(pos.x - x) < REACH && Math.abs(felt - need) < CLOSE);
        if (held < 0.02) Object.assign(now, { bottom: pos.z, top: pos.z, low: felt, high: felt });
        now.bottom = Math.min(now.bottom, pos.z);
        now.top = Math.max(now.top, pos.z);
        now.low = Math.min(now.low, felt);
        now.high = Math.max(now.high, felt);
        if (held < 1) return;
        last.ride = now.top - now.bottom;
        last.low = now.low;
        last.high = now.high;
        held = 0;
        spot++;
        pressed(false);
        viz.pop('Ahh...', at.copy(pos).setZ(pos.z + 0.1), 'goal');
        sfx('ding');
        if (spot < SPOTS.length) tell('Next spot: it needs another push.');
      },
      progress: () => (spot + 0.99 * held) / SPOTS.length,
      live(n) {
        const { force, push } = controls;
        n.K = GAIN;
        n.F = felt;
        n.w = push.value;
        n.c = GAIN * (n.w - n.F);
        n.need = spot < SPOTS.length ? SPOTS[spot].push : 0;
        n.rising = Math.cos((2 * Math.PI * sim.time) / BREATH.every) > 0 ? 1 : 0;
        Object.assign(n, last);
        if (!force.value) return { note: 'By height', unknown: ['w', 'c'] };
        return felt > 0.3 ? undefined : { note: 'No touch', unknown: ['c'] };
      },
      frame() {
        const { pos } = tip;
        for (let i = 0; i < SPOTS.length; i++) {
          viz.tint(`spot${i}`, i < spot ? QUANTITY.goal : QUANTITY.danger, i === spot ? 0.35 + 0.65 * held : 0);
          labels[i].at(at.set(SPOTS[i].x, -0.17, bear.pos.z - 0.01));
          labels[i].visible = i === spot; // all three at once collide on a phone
        }
        pushing.set(at.copy(pos).setZ(pos.z + 0.05 + 0.008 * felt).setY(-0.06), dir.set(0, 0, -felt));
        face.mood = away > 0 ? 'dizzy' : held > 0 || spot === SPOTS.length ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('First by height: down until it presses about right.');
    yield s.set('hand', [SPOTS[0].x, 0, 0.276], 1.2);
    yield s.wait(2.6);
    s.say('Breathing in lifts the back into the hand. A height is no push.');
    yield s.wait(1.2);
    s.say('Force control holds the push and lets the height follow.');
    yield s.set('force', true);
    yield s.set('push', SPOTS[0].push, 0.5);
    yield s.until(() => s.run.spot() > 0);
    for (let i = 1; i < SPOTS.length; i++) {
      s.say(i === 1 ? 'A knot in the big muscle: press harder.' : 'The last one is on a slope. The push stays the same.');
      yield s.all(s.set('hand', [SPOTS[i].x, 0, 0], 1), s.set('push', SPOTS[i].push, 1));
      yield s.until(() => s.run.spot() > i);
    }
    yield s.wait(0.5);
  },
});
