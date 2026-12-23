import { MathUtils } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const POSTS = { left: -55, middle: 0, right: 55 } as const; // degrees, seen from above; 0 looks at the viewer
type Post = keyof typeof POSTS;
/** One test: point at these, one after the other. */
const TEST: readonly Post[] = ['right', 'left', 'middle'];
const CHIPS = [160, 110] as const; // updates per second that each chip can do
const EACH = 2.6, STILL = 0.6; // seconds for one post, and of these at rest
const CLOSE = MathUtils.degToRad(2.5), SLOW = 0.12; // rad, rad/s
const REACH = 0.4; // length of the pointer, metres

// The motor winding, slowed down like the loops: volts drive the current, the current makes the torque.
const OHM = 1, HENRY = 0.05, KT = 0.5, VOLTS = 48, MAX_AMPS = 10;
const INERTIA = 0.02, TINY = 0.0005; // kg m2 of the turning part, seconds per step of the winding
// Each loop is as strong as is good for its own job. That is why each needs its own pace.
const PER_ANGLE = 5, PER_SPEED = (25 * INERTIA) / KT, PER_AMP = 145 * HENRY, MAX_SPEED = 5;

const RINGS = [
  { name: 'position', r: 0.3, color: QUANTITY.signal },
  { name: 'speed', r: 0.225, color: QUANTITY.velocity },
  { name: 'current', r: 0.15, color: QUANTITY.electric },
] as const;
const PALE = [0x8f95a8, 0x9dbbd8, 0x9cc4bf] as const; // the same rings between two updates

export default defineChallenge({
  hook: 'Three loops share one small chip. Who gets to update most often?',
  goal: 'Hit all three posts without shaking. Then again with a weaker chip.',
  why: 'Real joints do this: position about 1000 times a second, current 10,000 times and more.',
  hints: [
    'Position asks for a speed, speed asks for a current, current sets the volts.',
    'An outer loop can only work if the loop inside has already done its job.',
    'Give the current loop most: 10, 30 and 120. Weak chip: 7, 20 and 80.',
  ],
  simplified: 'Loops and motor winding run about 100 times slower than in a real robot, so that you can see them. The winding is a small model.',
  camera: { from: [0, -1.45, 1.05], look: [0, -0.08, 0.1] },
  mat: { size: [1.3, 1.0] },
  controls: {
    position: { type: 'slider', label: 'Position → speed', min: 2, max: 150, step: 1, value: 50, unit: 'Hz', keys: ['KeyQ', 'KeyW'] },
    speed: { type: 'slider', label: 'Speed → current', min: 2, max: 150, step: 1, value: 50, unit: 'Hz', keys: ['KeyA', 'KeyD'] },
    current: { type: 'slider', label: 'Current → volts', min: 2, max: 150, step: 1, value: 50, unit: 'Hz', keys: ['KeyZ', 'KeyX'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${RINGS.map(({ name, r }, i) => `<geom name="${name}" class="ghost" type="cylinder" size="${r} .004" pos="0 0 ${0.004 + 0.006 * i}" material="shell"/>
        <geom class="ghost" type="cylinder" size="${r - 0.03} .004" pos="0 0 ${0.0052 + 0.006 * i}" material="shell"/>`).join('')}
      <geom class="ghost" type="cylinder" size=".075 .03" pos="0 0 .05" material="graphite"/>
      ${Object.entries(POSTS).map(([name, angle]) => {
        const a = MathUtils.degToRad(angle), at = `${(REACH + 0.045) * Math.sin(a)} ${-(REACH + 0.045) * Math.cos(a)}`;
        return `<geom class="ghost" type="cylinder" size=".009 .05" pos="${at} .05" material="graphite"/>
          <geom name="${name}" class="ghost" type="sphere" size=".022" pos="${at} .118" material="stone"/>`;
      }).join('')}
      <body name="robot" pos="0 0 .08">
        <joint name="yaw" axis="0 0 1" damping=".01"/>
        <inertial pos="0 0 0" mass=".6" diaginertia="${INERTIA} ${INERTIA} ${INERTIA}"/>
        <geom class="ghost" type="cylinder" size=".055 .008" pos="0 0 .008" material="brass"/>
        <geom class="ghost" type="box" size=".062 .05 .05" pos="0 0 .115" material="shell"/>
        <geom class="ghost" type="cylinder" size=".02 .03" pos="0 0 .04" material="graphite"/>
        <geom class="ghost" type="capsule" size=".008" fromto="0 -.03 .038 0 ${-REACH + 0.06} .038" material="steel"/>
        <geom name="tip" class="ghost" type="cylinder" size=".013 .024" pos="0 ${-REACH + 0.024} .038" euler="90 0 0" material="rose"/>
        <site name="tip" pos="0 ${-REACH} .038" group="4"/>
      </body>
    </worldbody>
    <actuator><motor name="motor" joint="yaw"/></actuator>`),
  start({ sim, controls, viz, hud, tell, sfx }) {
    const yaw = sim.joint('yaw'), motor = sim.actuator('motor'), robot = sim.body('robot'), tip = sim.site('tip');
    const face = viz.face(robot, v(0, -0.051, 0.115), 0.055);
    const twist = viz.twist('torque', { full: 5, radius: 0.1 }), moving = viz.arrow('velocity', { scale: 0.12 });
    const trail = viz.trail('velocity', { beads: 40, every: 0.02, size: 0.005 });
    const load = hud.gauge({ label: 'Chip load', unit: '%', min: 0, max: 200, color: 'electric', goal: [0, 100] });
    const plot = hud.plot({
      label: 'Speed', unit: 'rad/s', min: -6, max: 6, seconds: 5,
      lines: [{ label: 'Asked', color: 'signal' }, { label: 'Real', color: 'velocity' }],
    });
    const spots = Object.fromEntries((Object.keys(POSTS) as Post[]).map((name) => [name, sim.geom(name).pos.clone()])) as Record<Post, ReturnType<typeof v>>;
    const want = { speed: 0, amps: 0 }, due = [0, 0, 0], glow = [0, 0, 0], known = [0, 0, 0];
    const up = v(0, 0, 0), center = v(0, 0, 0.1);
    let volts = 0, amps = 0, round = 0, next = 0, left = EACH, still = 0, busy = 0, over = 0, quiet = 0;

    const loops = [
      // Position: how far off? Ask for a speed.
      () => { want.speed = MathUtils.clamp(PER_ANGLE * (goal() - yaw.pos), -MAX_SPEED, MAX_SPEED); },
      // Speed: too slow? Ask for a current.
      () => { want.amps = MathUtils.clamp(PER_SPEED * (want.speed - yaw.vel), -MAX_AMPS, MAX_AMPS); },
      // Current: too little? Set the volts.
      () => { volts = MathUtils.clamp(PER_AMP * (want.amps - amps) + OHM * amps + KT * yaw.vel, -VOLTS, VOLTS); },
    ] as const;
    const goal = () => MathUtils.degToRad(POSTS[TEST[Math.min(next, TEST.length - 1)]]);
    const restart = () => {
      next = still = 0;
      left = EACH;
    };
    return {
      round: () => round,
      step(dt) {
        const { position, speed, current } = controls, chip = CHIPS[Math.min(round, CHIPS.length - 1)];
        busy = (position.value + speed.value + current.value) / chip;
        if (known[0] !== position.value || known[1] !== speed.value || known[2] !== current.value) {
          known[0] = position.value;
          known[1] = speed.value;
          known[2] = current.value;
          if (round < CHIPS.length) restart(); // one test, one setting
        }
        // An overloaded chip misses its deadlines. As in a real drive, a safety stop then cuts the motor.
        over = busy > 1.005 ? over + dt : 0;
        quiet -= dt;
        if (over > 0) {
          volts = amps = want.speed = want.amps = 0;
          due.fill(0);
          if (round < CHIPS.length) restart();
          if (over > 0.7 && quiet <= 0) {
            quiet = 7;
            tell('Chip overloaded: the safety stop cuts the motor. Take updates from an outer loop.');
            sfx('thud', 0.5);
          }
        } else for (let t = 0; t < dt - 1e-9; t += TINY) {
          for (let i = 0; i < 3; i++) {
            if ((due[i] -= TINY) > 0) continue;
            due[i] += 1 / known[i];
            glow[i] = 1;
            loops[i]();
          }
          amps += ((volts - OHM * amps - KT * yaw.vel) / HENRY) * TINY;
        }
        motor.ctrl = KT * amps;
        for (let i = 0; i < 3; i++) glow[i] *= 1 - dt / 0.05;
        plot.push(want.speed, yaw.vel);
        trail.add(tip.pos, dt);
        if (round === CHIPS.length) return;

        left -= dt;
        still = Math.abs(goal() - yaw.pos) < CLOSE && Math.abs(yaw.vel) < SLOW ? still + dt : 0;
        if (still >= STILL) {
          viz.pop('Hit!', spots[TEST[next]], 'goal');
          sfx('pop');
          next++;
          left = EACH;
          still = 0;
          if (next < TEST.length) return;
          round++;
          sfx('ding');
          if (round < CHIPS.length) {
            restart();
            quiet = 4.5;
            tell(`Now a weaker chip: only ${CHIPS[round]} updates a second.`);
          }
        } else if (left < 0) {
          tell('Not at rest in time. Some loop gets its answers too late.');
          sfx('thud', 0.5);
          restart();
        }
      },
      progress: () => (round === CHIPS.length ? 1 : (round + next / TEST.length) / CHIPS.length),
      frame() {
        load.set(100 * busy);
        for (let i = 0; i < 3; i++) viz.tint(RINGS[i].name, glow[i] > 0.3 ? RINGS[i].color : PALE[i], glow[i] * 0.5);
        for (const name in spots) {
          const on = round < CHIPS.length && TEST[next] === name;
          viz.tint(name, on || round === CHIPS.length ? QUANTITY.goal : 0x8d93a3, on ? 0.4 + still / STILL : 0);
        }
        twist.set(center, up.set(0, 0, motor.force));
        moving.set(tip.pos, tip.vel);
        face.mood = round === CHIPS.length || still > 0 ? 'happy' : Math.abs(want.speed - yaw.vel) > 2.5 ? 'dizzy' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Equal shares: the current loop is too slow, so everything shakes.');
    yield s.wait(4);
    s.say('The inner loop must be the fastest, the outer one can be slow.');
    yield s.all(s.set('position', 10, 1), s.set('speed', 30, 1), s.set('current', 120, 1));
    yield s.until(() => s.run.round() === 1, 20);
    s.say('Weaker chip: less for all, but the same order.');
    yield s.all(s.set('position', 7, 1), s.set('speed', 20, 1), s.set('current', 80, 1));
    yield s.until(() => s.run.round() === 2, 20);
  },
});
