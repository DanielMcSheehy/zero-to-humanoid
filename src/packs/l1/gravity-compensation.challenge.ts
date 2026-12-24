import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

const SHOULDER = { x: -0.5, z: 0.72 };
const LONG = 0.95, HOOK = 0.09; // m, the arm, and how far the bag hangs below it
const G = 9.81, MAX = 30; // N·m, the motor
/** The bags in the order they come: masses that may come (kg), the way of the trolley along the arm (m), and its speed (m/s). */
const BAGS = [
  { kg: [3, 3.5], way: [0.2, 0.75], pace: 0.1, look: 'rose' },
  { kg: [5, 5.5], way: [0.5, 0.2, 0.5], pace: 0.12, look: 'iron' },
  { kg: [2, 2.5], way: [0.25, 0.85, 0.3], pace: 0.17, look: 'mint' },
] as const;
const LEVEL = 0.14; // rad, how far off level is still in the green
const LOW = -0.45, HIGH = 0.45; // rad, where the arm stops
const SLACK = 0.06; // the share of the load that dry friction in the joint forgives

export default defineChallenge({
  hook: 'You are the motor in this shoulder. And the bag will not stay put.',
  goal: 'Hold the arm level while each bag rides along it. Three bags.',
  why: 'Arms that people guide by hand cancel gravity all the time. The motors work hard just to stand still.',
  hints: ['The arm sinks: more torque. It rises: less.', 'The same bag needs more torque the further out it rides. Turn along with it.', 'Twice as far out takes twice the torque. A bag half as heavy takes half.'],
  simplified: 'The robot holds up its own arm, so you only carry the bag. The trolley waits while the arm is not level.',
  camera: { from: [0, -2.5, 1.05], look: [-0.06, 0, 0.62] },
  mat: { size: [1.7, 1] },
  controls: {
    torque: { type: 'slider', label: 'Motor torque', min: 0, max: MAX, value: 0, unit: 'N·m', step: 0.1, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <body name="robot" pos="${SHOULDER.x} 0 ${SHOULDER.z}">
        <geom type="cylinder" size=".15 .03" pos="0 .05 ${0.03 - SHOULDER.z}" material="graphite"/>
        <geom type="cylinder" size=".045 .24" pos="0 .05 ${0.28 - SHOULDER.z}" material="steel"/>
        <geom type="box" size=".1 .06 .15" pos="0 .08 -.08" material="shell"/>
        <geom type="box" size=".09 .07 .07" pos="0 .07 .19" material="shell"/>
        <geom type="cylinder" size=".03 .03" pos="0 .07 .1" material="graphite"/>
        <body name="arm" gravcomp="1">
          <joint name="shoulder" axis="0 -1 0" range="${(LOW * 180) / Math.PI} ${(HIGH * 180) / Math.PI}" limited="true" damping="22" armature=".3" solreflimit=".05 1"/>
          <geom type="cylinder" size=".06 .035" euler="90 0 0" mass=".3" material="graphite"/>
          <geom type="capsule" size=".026" fromto="0 -.01 0 ${LONG} -.01 0" mass="1" material="shell"/>
          <geom type="sphere" size=".036" pos="${LONG} -.01 0" mass=".1" material="sky"/>
          ${[0.2, 0.4, 0.6, 0.8].map((x) => `<geom type="box" size=".003 .029 .029" pos="${x} -.01 0" mass=".001" material="graphite"/>`).join('')}
          <body name="trolley" pos="0 -.01 0" gravcomp="1">
            <joint name="trolley" type="slide" axis="1 0 0" damping="2"/>
            <geom type="box" size=".035 .04 .014" pos="0 0 .036" mass=".05" material="sky"/>
            ${[-0.022, 0.022].map((x) => `<geom type="cylinder" size=".013 .042" pos="${x} 0 .05" zaxis="0 1 0" mass=".01" material="graphite"/>`).join('')}
          </body>
        </body>
      </body>
      ${BAGS.map(({ look }, i) => `<body name="bag_${i}" mocap="true" pos="${0.28 + 0.17 * i} .36 .13">
        <geom type="box" size=".062 .05 .06" pos="0 0 -.07" material="${look}"/>
        <geom type="capsule" size=".006" fromto="-.045 0 -.012 0 0 .04"  material="graphite"/>
        <geom type="capsule" size=".006" fromto=".045 0 -.012 0 0 .04" material="graphite"/>
      </body>`).join('')}
    </worldbody>
    <actuator><position name="trolley" joint="trolley" kp="4000" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const shoulder = sim.joint('shoulder'), arm = sim.body('arm'), trolley = sim.joint('trolley'), servo = sim.actuator('trolley'), hook = sim.body('trolley');
    const { dof_frictionloss: friction, jnt_dofadr: dof } = sim.model;
    const bags = BAGS.map((bag, i) => ({ ...bag, kg: rng.pick<number>(bag.kg), body: sim.body(`bag_${i}`), home: v(0.28 + 0.17 * i, 0.36, 0.13) }));

    const face = viz.face(sim.body('robot'), v(0, -0.003, 0.19), 0.066);
    const zone = viz.zone('ball', v(LEVEL * LONG, 0, 0), v(SHOULDER.x + LONG, 0, SHOULDER.z));
    const twist = viz.twist('torque', { full: 40, radius: 0.13 }), weight = viz.arrow('force', { scale: 0.0035 });
    const tag = viz.label('', 'force'), side = viz.line('signal', { measure: true });
    const ride = hud.gauge({ label: 'Ride of the bag', unit: '%', min: 0, max: 100, color: 'goal' });
    const at = new Vector3(), end = new Vector3(), axis = new Vector3();
    let turn = 0, state: 'fetch' | 'ride' | 'done' = 'fetch', t = 0, leg = 1, far = 0, torque = 0, off = 0, warned = -9;
    const near = { T: 0, x: 0, kg: 0 }, out = { T: 0, x: 0, kg: 0 }; // the first bag, close in and far out
    let total = 0; // m, the whole way of this bag
    const fetch = () => {
      const { way } = bags[turn];
      state = 'fetch';
      t = far = 0;
      leg = 1;
      total = 0;
      for (let i = 1; i < way.length; i++) total += Math.abs(way[i] - way[i - 1]);
    };
    fetch();
    trolley.pos = servo.ctrl = bags[0].way[0];

    return {
      turn: () => turn,
      /** What the label and the ruler say, for the solution. */
      load: () => (state === 'ride' ? bags[turn].kg * G * trolley.pos : 0),
      tilt: () => shoulder.pos,
      step(dt) {
        t += dt;
        const over = turn === bags.length, bag = bags[Math.min(turn, bags.length - 1)], loaded = state === 'ride';
        torque = controls.torque.value;
        friction[dof[shoulder.id]] = 0.25;
        if (!loaded) {
          // The robot holds the empty arm level by itself, until you have the bag.
          shoulder.push(-120 * shoulder.pos - 12 * shoulder.vel);
          if (over) return;
          servo.ctrl += Math.max(-0.6 * dt, Math.min(0.6 * dt, bag.way[0] - servo.ctrl));
          // The robot helps until your torque is about right.
          const share = torque / (bag.kg * G * trolley.pos);
          if (t < 0.8 || Math.abs(trolley.pos - bag.way[0]) > 0.005) return;
          if (share < 0.6 || share > 1.5) {
            if (t > 5) {
              t = 0.8;
              tell(share < 1 ? 'Still too little torque for this bag. Turn it up.' : 'Too much torque for this bag. Turn it down.');
            }
            return;
          }
          state = 'ride';
          t = 0;
          sfx('tap');
          return;
        }
        const x = trolley.pos, need = bag.kg * G * x * Math.cos(shoulder.pos);
        friction[dof[shoulder.id]] = 0.25 + SLACK * need;
        shoulder.push(torque - need);
        const level = Math.abs(shoulder.pos) < LEVEL;
        off = level ? 0 : off + dt;
        if (off > 0.6 && t - warned > 6) {
          warned = t;
          const moved = x - bag.way[leg - 1]; // since the last turn of the trolley: above 0 it went out
          tell(shoulder.pos < 0 ? `It sinks. ${moved > 0.03 ? 'Further out, the bag needs more torque.' : 'More torque!'}` : `It rises. ${moved < -0.03 ? 'Closer in, the bag needs less torque.' : 'Less torque!'}`);
        }
        if (!level) return;
        if (turn === 0) {
          const now = near.T === 0 && t > 0.8 ? near : out;
          now.T = bag.kg * G * x;
          now.x = x;
          now.kg = bag.kg;
        }
        const goal = bag.way[leg], move = Math.max(-bag.pace * dt, Math.min(bag.pace * dt, goal - servo.ctrl));
        servo.ctrl += move;
        far += Math.abs(move);
        if (servo.ctrl !== goal || Math.abs(x - goal) > 0.01) return;
        if (++leg < bag.way.length) return;
        viz.pop('Held!', at.set(SHOULDER.x + LONG, 0, SHOULDER.z + 0.12), 'goal');
        sfx('ding');
        bag.body.place(bag.home);
        warned = -9;
        if (++turn === bags.length) {
          state = 'done';
          return;
        }
        fetch();
        tell(turn === 1 ? 'A heavy one. It starts far out, and comes in first.' : 'A light one, but it is quick.');
      },
      progress: () => (turn + (turn < bags.length ? Math.min(0.99, far / total) : 0)) / bags.length,
      live(n) {
        n.x = trolley.pos;
        n.g = G;
        n.T = torque;
        n.m = torque / (G * n.x); // what this torque holds up at this place
        n.kg = bags[Math.min(turn, bags.length - 1)].kg;
        n.left = bags.length - turn;
        n.riding = state === 'ride' ? 1 : 0;
        n.T_near = near.T;
        n.x_near = near.x;
        n.T_far = out.T;
        n.x_far = out.x;
        n.kg_first = bags[0].kg;
      },
      frame() {
        const over = turn === bags.length, bag = bags[Math.min(turn, bags.length - 1)], level = Math.abs(shoulder.pos) < LEVEL;
        zone.visible = !over;
        zone.fill = over ? 1 : far / total;
        ride.set(over ? 100 : (100 * far) / total);
        face.mood = over || (state === 'ride' && level) ? 'happy' : level ? 'calm' : 'worried';
        twist.set(at.copy(arm.pos).setY(-0.07), axis.set(0, over ? 0 : -torque, 0));
        weight.visible = tag.visible = side.visible = !over;
        if (over) return;
        const p = hook.pos;
        bag.body.place(at.set(p.x, -0.01, p.z - HOOK));
        weight.set(at.set(p.x, -0.07, p.z - HOOK - 0.14), end.set(0, 0, -bag.kg * G));
        tag.number(bag.kg, 'kg', bag.kg % 1 && 1).at(at.set(p.x + 0.14, -0.06, p.z - HOOK - 0.07));
        side.set(at.set(SHOULDER.x, -0.08, 0.3), end.set(p.x, -0.08, 0.3));
      },
    };
  },

  *solution(s) {
    for (const [turn, text] of ['The further out the bag, the more torque it needs.', 'A heavy bag. Coming in, it gets lighter for me.', 'Light and quick: out and in again.'].entries()) {
      yield s.wait(turn ? 1.2 : 0.8);
      s.say(text);
      // Before the bag hangs, a first guess. Then follow it.
      yield s.set('torque', [8, 20, 6][turn], 0.8);
      yield s.until(() => s.run.load() > 0);
      while (s.run.turn() === turn) yield s.set('torque', Math.min(MAX, Math.max(0, s.run.load() * (1 - s.run.tilt()))), 0.1);
    }
  },
});
