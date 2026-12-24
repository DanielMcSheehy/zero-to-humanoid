import { bench, defineChallenge, v } from '@kit';
import { MathUtils } from 'three';
import { draw } from './play-l3b-push.ts';

interface Lock { test: number; pull: number; spring: number } // cm, N, N
/**
 * Locks to build. A test tells what the coil pulls at one gap; the spring is a little weaker than 4 or 9 times that, or a 4th or 9th of it.
 * So the longest bolt has half or a third of the gap of the test, or two or three times as much. A set takes one from each row.
 */
const LOCKS: readonly (readonly Lock[])[] = [
  [{ test: 8, pull: 3, spring: 11 }, { test: 9, pull: 1.5, spring: 12.5 }], // 4 cm, 3 cm
  [{ test: 10, pull: 2, spring: 7.5 }, { test: 3, pull: 20, spring: 4.7 }], // 5 cm, 6 cm
  [{ test: 4, pull: 12, spring: 2.8 }, { test: 3, pull: 18, spring: 1.9 }], // 8 cm, 9 cm
];
const DOORS = 3;
const SHUT = 0.02; // metres of gap that stay when the bolt is in
const SPARE = 0.8; // a bolt must use this share of what the coil can do
const STOP = 0.36, HIGH = 0.27, LONG = 0.335; // x of the iron stop in the coil; height and length of the bolt
const HINGE = -0.4, EDGE = -0.015; // x of the door
const { clamp } = MathUtils;
/** N·m²: the pull is this over the gap squared. */
const strength = ({ test, pull }: Lock) => pull * (test / 100) ** 2;
/** The widest gap from which the coil still beats the spring, in metres. */
const furthest = (lock: Lock) => Math.sqrt(strength(lock) / lock.spring);

export default defineChallenge({
  hook: 'A lock without a motor: a coil, a spring and an iron bolt.',
  goal: 'Make each bolt as long as its coil can still pull in. Three doors.',
  why: 'Solenoids run door locks, valves and pinball kickers: simple parts that need one wire and a short way.',
  hints: [
    'The coil must beat the spring where the gap is widest: right at the start.',
    'Half the gap: 4 times the pull. A third: 9 times. Twice the gap: a quarter of it.',
    'Test 6 cm: 2 N, spring 7 N? At 3 cm the coil pulls 4 × 2 = 8 N, and that is enough.',
  ],
  simplified: 'The coil pull is a formula: strong when the bolt is close, weak when it is far. The spring pushes evenly. Heating is left out.',
  camera: { from: [0.03, -1.4, 0.55], look: [0.03, 0, 0.25] },
  mat: { size: [1.35, 0.8] },
  controls: {
    gap: { type: 'slider', label: 'Gap, coil to bolt', min: 2.5, max: 10, value: 2.5, unit: 'cm', step: 0.1, keys: ['ArrowLeft', 'ArrowRight'] },
    power: { type: 'tap', label: 'Power', key: 'Space' },
  },
  mjcf: bench(`<default><geom contype="0" conaffinity="0"/></default><worldbody>
      <geom type="box" size=".31 .03 .24" pos=".31 .06 .24" material="stone"/><geom type="box" size=".04 .03 .24" pos="-.45 .06 .24" material="stone"/>
      <geom type="box" size=".555 .03 .03" pos=".065 .06 .51" material="stone"/>
      <body name="door" pos="${HINGE} .06 .24"><joint name="door" axis="0 0 1" range="-115 0" limited="true" damping=".25"/>
        <geom type="box" size="${(EDGE - HINGE) / 2 - 0.004} .015 .235" pos="${(EDGE - HINGE) / 2} 0 0" mass=".8" material="sky"/>
        ${[-0.12, -0.06].map((x) => `<geom type="box" size=".008 .036 .006" pos="${EDGE - HINGE + x + 0.05} -.05 .053" mass=".01" material="graphite"/><geom type="box" size=".008 .036 .006" pos="${EDGE - HINGE + x + 0.05} -.05 .007" mass=".01" material="graphite"/>`).join('')}
        <geom type="sphere" size=".016" pos=".3 -.03 -.06" mass=".02" material="brass"/>
      </body>
      <geom type="box" size=".025 .03 .03" pos=".03 0 ${HIGH}" material="graphite"/>
      ${[0, 1, 2, 3, 4, 5, 6].flatMap((i) => [-1, 1].map((k) => `<geom name="wire_${i}_${(k + 1) / 2}" type="cylinder" size=".0085 .03" euler="90 0 0" pos="${(STOP - 0.1 + i * 0.0175).toFixed(4)} 0 ${HIGH + k * 0.03}" material="brass"/><geom name="wire2_${i}_${(k + 1) / 2}" type="cylinder" size=".0085 .03" euler="90 0 0" pos="${(STOP - 0.1 + i * 0.0175).toFixed(4)} 0 ${HIGH + k * 0.048}" material="brass"/>`)).join('')}
      <geom type="box" size=".07 .035 .006" pos="${STOP - 0.045} 0 ${HIGH + 0.065}" material="graphite"/><geom type="box" size=".07 .035 .006" pos="${STOP - 0.045} 0 ${HIGH - 0.065}" material="graphite"/>
      <geom type="box" size=".016 .035 .07" pos="${STOP + 0.04} 0 ${HIGH}" material="graphite"/><geom type="cylinder" size=".016 .014" euler="0 90 0" pos="${STOP + 0.013} 0 ${HIGH}" material="iron"/>
      <body name="bolt" pos="${STOP - SHUT} 0 ${HIGH}"><joint name="bolt" type="slide" axis="1 0 0" range="-.081 0" limited="true" solreflimit=".006 1"/>
        <geom type="capsule" size=".014" fromto="-.014 0 0 ${0.014 - LONG} 0 0" mass=".1" material="steel"/><geom type="cylinder" size=".026 .005" euler="0 90 0" pos="-.13 0 0" mass=".01" material="graphite"/>
      </body>
      <body name="robot" mocap="true" pos="-.2 .24 0">
        <geom type="box" size=".085 .06 .09" pos="0 0 .14" material="mint"/><geom type="box" size=".07 .05 .055" pos="0 0 .3" material="shell"/><geom type="cylinder" size=".02 .01" pos="0 0 .238" material="graphite"/>
        <geom type="cylinder" size=".035 .075" pos="-.05 0 .035" euler="90 0 0" material="rubber"/><geom type="cylinder" size=".035 .075" pos=".05 0 .035" euler="90 0 0" material="rubber"/>
      </body>
    </worldbody>`),
  start({ sim, controls, viz, rng, tell, fail, sfx }) {
    const bolt = sim.joint('bolt'), door = sim.joint('door'), robot = sim.body('robot'), locks = draw(rng, LOCKS, DOORS).map((two) => rng.pick(two));
    const face = viz.face(robot, v(0, -0.053, 0.3), 0.055), coil = viz.spring('steel', { radius: 0.02, turns: 6 }), out = robot.pos.clone(), home = out.clone();
    const pull = viz.arrow('force', { scale: 0.009, unit: 'N', digits: 1 }), push = viz.arrow('force', { scale: 0.009 });
    const line = viz.line('signal', { width: 0.003 }), gapLabel = viz.label('', 'signal'), test = viz.label('', 'force'), against = viz.label('', 'force');
    const wires = Array.from({ length: 7 }, (_, i) => [`wire_${i}_0`, `wire_${i}_1`, `wire2_${i}_0`, `wire2_${i}_1`]).flat();
    const a = v(0, 0, 0), b = v(0, 0, 0), vec = v(0, 0, 0);
    let round = 0, state: 'ready' | 'run' | 'open' | 'lost' = 'ready', t = 0, set = 0.025, force = 0, lock: Lock = locks[0];
    const longest = { g: 0, F: 0, spring: 0 };
    bolt.pos = SHUT - set;
    return {
      ready: () => state === 'ready' && t > 0.6,
      doors: () => round,
      lock: () => lock,
      step(dt) {
        t += dt;
        const { spring } = lock;
        door.push(state === 'open' && t > 0.15 && t < 2 ? -0.9 : 6 * -door.pos);
        if (state === 'ready') {
          const goal = controls.gap.value / 100;
          set += clamp(goal - set, -0.25 * dt, 0.25 * dt);
          bolt.pos = SHUT - set;
          bolt.vel = 0;
          force = 0;
          if (controls.power.value) {
            state = 'run';
            t = 0;
            set = goal;
            bolt.pos = SHUT - set;
            controls.gap.enabled = controls.power.enabled = false;
            sfx('tap');
          }
        } else {
          const gap = SHUT - bolt.pos;
          force = strength(lock) / gap ** 2;
          // The bolt rests against its pin until the coil is stronger than the spring.
          if (force > spring || gap < set - 1e-4) bolt.push(force - spring);
          else bolt.vel = 0;
        }
        if (state === 'run' && bolt.pos > -0.001) {
          sfx('thud');
          if (set < SPARE * furthest(lock)) {
            state = 'lost';
            fail(`Open, but a bolt of ${(set * 100).toFixed(1)} cm is easy to break. This coil reaches further.`);
            return;
          }
          if (set > longest.g) Object.assign(longest, { g: set, F: strength(lock) / set ** 2, spring });
          state = 'open';
          t = 0;
          round++;
          viz.pop('Click!', a.set(0.2, -0.1, HIGH + 0.15), 'goal');
        } else if (state === 'run' && t > 1.2) {
          state = 'lost';
          fail(`It only hums: at ${(set * 100).toFixed(1)} cm the coil pulls ${(strength(lock) / set ** 2).toFixed(1)} N, the spring pushes ${spring} N.`);
        }
        if (state === 'open') {
          out.y = home.y - 0.55 * MathUtils.smoothstep(t, 0.7, 1.7);
          if (t > 2.3 && round < DOORS) {
            viz.puff(out, undefined, { count: 8 });
            out.copy(home);
            state = 'ready';
            t = 0;
            lock = locks[round];
            controls.gap.enabled = controls.power.enabled = true;
            tell('Another lock, another coil, another spring.');
          }
          robot.place(out);
        }
      },
      progress: () => round / DOORS,
      live(n) {
        n.C = strength(lock);
        n.g = state === 'ready' ? lock.test / 100 : SHUT - bolt.pos; // the test, until the power comes on
        n.F = n.C / n.g ** 2;
        n.testing = state === 'ready' ? 1 : 0;
        n.longest = longest.g;
        n.pull = longest.F;
        n.against = longest.spring;
      },
      frame() {
        const end = STOP - SHUT + bolt.pos, on = state === 'run' || state === 'open';
        against.text = `spring: ${lock.spring} N`;
        against.at(a.set(end - 0.21, -0.05, HIGH + 0.085));
        test.text = `test at ${lock.test} cm: ${lock.pull} N`;
        test.at(a.set(STOP - 0.03, -0.05, HIGH + 0.15));
        test.visible = state === 'ready';
        coil.set(a.set(end - 0.128, 0, HIGH), b.set(STOP - 0.112, 0, HIGH));
        line.set(a.set(end, -0.05, HIGH - 0.09), b.set(STOP, -0.05, HIGH - 0.09));
        gapLabel.number((STOP - end) * 100, 'cm', 1).at(a.set((end + STOP) / 2, -0.05, HIGH - 0.125));
        push.set(a.set(end - 0.16, -0.04, HIGH + 0.05), vec.set(-lock.spring, 0, 0));
        pull.set(a.set(end - 0.02, -0.04, HIGH + 0.095), vec.set(state === 'run' ? Math.min(20, force) : 0, 0, 0));
        for (const wire of wires) viz.tint(wire, on ? 0x00a896 : 0xc9a86a, on ? 0.5 : 0);
        face.mood = state === 'open' ? 'happy' : state === 'lost' ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < DOORS; i++) {
      yield s.until(() => s.run.ready());
      const { test, pull, spring } = s.run.lock(), more = spring > pull, by = Math.max(spring / pull, pull / spring) > 6 ? 3 : 2;
      s.say(`${more ? `The spring needs almost ${by * by} times the test: ${by === 2 ? 'half' : 'a third of'} the gap.` : `A ${by === 2 ? 'quarter' : 'ninth'} of the test is enough: ${by === 2 ? 'twice' : 'three times'} the gap.`}`);
      yield s.wait(0.8);
      yield s.set('gap', more ? test / by : test * by, 1);
      yield s.wait(0.6);
      yield s.tap('power');
      yield s.until(() => s.run.doors() > i);
    }
  },
});
