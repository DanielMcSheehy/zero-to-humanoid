import { MathUtils } from 'three';
import { bench, defineChallenge, v } from '@kit';
import type { Rng } from '../../core/rng.ts';

const { degToRad, radToDeg, clamp, euclideanModulo } = MathUtils;
const REACH = 0.32, TOP = 0.1; // m: from the shaft to the drill, height of the table
const DISC = 0.15, EYE = 0.235; // m: radius of the slotted disc, and its height
const GAP = 0.02, BIT = 0.01; // m: half the width of a hole, radius of the drill. So 1.8 degrees off still fits.
const SLOTS = 90, STEP = 360 / (4 * SLOTS); // two light beams, a quarter slot apart, see 4 edges per slot: 1 degree each
const GEMS = 3, DARK = 0.7; // s that the encoder sleeps when the power blinks
const START = 235; // degrees
/** Degrees. Like most real arms it cannot go round and round: a post stops it, and the index mark is just before one end. */
const STOP = 18.5, LEAST = 25, MOST = 372;
const FAST = 2; // rad/s
const BITS = 2; // drill bits: a count that did not begin at the index mark costs one

const at = (deg: number, r: number) => [r * Math.cos(degToRad(deg)), r * Math.sin(degToRad(deg))] as const;
/** One block of the table, `side` metres beside the line at `deg`. */
const block = (deg: number, half: number, side = 0) => {
  const [x, y] = at(deg, REACH), [sx, sy] = at(deg + 90, side);
  return `<geom type="box" size=".06 ${half} .05" pos="${x + sx} ${y + sy} .05" euler="0 0 ${deg}" friction=".1" priority="1" group="3"/>`;
};
/** A ring with a hole at every angle. The holes are real; a drawn lid hides them. */
const ring = (holes: readonly number[]) => holes.map((hole, i) => {
  const next = i + 1 < holes.length ? holes[i + 1] : holes[0] + 360;
  let xml = block(hole, 0.02, GAP + 0.02) + block(hole, 0.02, -GAP - 0.02);
  for (let a = hole + 10; a <= next - 10; a += 4) xml += block(a, 0.015);
  return xml + block(next - 10, 0.015);
}).join('');
/** Where the gems lie, in degrees, in turn. Never where the eye can guess them, and a good way from one to the next. */
function places(rng: Rng): number[] {
  const found: number[] = [];
  while (found.length < GEMS) {
    const a = rng.int(300) + 30, near = (b: number) => Math.abs(euclideanModulo(a - b + 180, 360) - 180);
    if (a % 45 > 5 && a % 45 < 40 && found.every((b) => near(b) > 20) && (found.length === 0 || near(found[found.length - 1]) > 70)) found.push(a);
  }
  return found;
}
const slots = Array.from({ length: SLOTS }, (_, i) => {
  const deg = (360 * i) / SLOTS, [x, y] = at(deg, DISC - 0.022);
  return `<geom class="ghost" type="box" size=".012 ${(Math.PI * (DISC - 0.022)) / SLOTS / 2} .0035" pos="${x} ${y} ${EYE}" euler="0 0 ${deg}" material="graphite"/>`;
}).join('');

export default defineChallenge({
  hook: 'Three gems under a blank table. Only the joint knows where it is.',
  goal: 'Turn the arm to each angle and drill. But is the reading still true?',
  why: 'Every robot arm finds its hand this way: it reads the angle of each joint and works out the rest.',
  hints: [
    'The encoder only counts. When it wakes up it says 0, wherever the arm stands.',
    'When the power blinks, it wakes up again. Everything it says after that is off.',
    'Turn on to the red stop. Just before it the index mark passes the eye: now it is true.',
  ],
  camera: { from: [0, -1.05, 1.05], look: [0, 0.03, 0.07] },
  mat: { size: [1.25, 1.1] },
  controls: {
    turn: { type: 'slider', label: 'Turn', min: -100, max: 100, value: 0, unit: '%', spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
    drill: { type: 'tap', label: 'Drill', key: 'Space' },
  },
  mjcf: (_controls, rng) => {
    const angles = places(rng);
    return bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${ring([...angles].sort((a, b) => a - b))}
      <geom class="ghost" type="cylinder" size=".385 .0495" pos="0 0 .0495" material="wood"/>
      <geom class="ghost" type="cylinder" size=".39 .0015" pos="0 0 ${TOP}" material="mint"/>
      <geom class="ghost" type="cylinder" size=".05 .05" pos="0 0 .15" material="iron"/>
      <geom class="ghost" type="box" size=".018 .012 .07" pos="0 -.172 .17" material="graphite"/>
      <geom name="eye" class="ghost" type="box" size=".014 .03 .008" pos="0 -.15 .254" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".012 .055" pos="${at(STOP, 0.25).join(' ')} .155" rgba=".85 .12 .27 1"/>
      <body name="robot" pos="0 .47 .13">
        <geom class="ghost" type="box" size=".08 .05 .06" material="shell"/>
        <geom class="ghost" type="cylinder" size=".03 .04" pos="0 0 -.09" material="graphite"/>
      </body>
      ${angles.map((a, i) => `<body name="gem${i}" mocap="true" pos="${at(a, REACH).join(' ')} -.3">
        <geom class="ghost" type="cylinder" size=".02 .001" pos="0 0 -.034" material="graphite"/>
        <geom class="ghost" type="ellipsoid" size=".022 .022 .028" material="goal"/>
      </body>`).join('')}
      <body name="arm">
        <joint name="arm" axis="0 0 1" armature=".03" range="${LEAST} ${MOST}" limited="true"/>
        <geom class="ghost" type="box" size=".16 .022 .012" pos=".17 0 .19" mass=".3" material="shell"/>
        <geom class="ghost" type="cylinder" size=".03 .03" pos="0 0 .22" mass=".1" material="steel"/>
        <geom class="ghost" type="cylinder" size="${DISC} .002" pos="0 0 ${EYE}" mass=".05" material="glass"/>
        ${slots}
        <geom class="ghost" type="box" size=".006 .011 .005" pos="0 ${-DISC - 0.004} ${EYE}" material="goal"/>
        <geom class="ghost" type="cylinder" size=".026 .03" pos="${REACH} 0 .2" mass=".1" material="player"/>
        <body name="bit" pos="${REACH} 0 .14" gravcomp="1">
          <joint name="bit" type="slide" axis="0 0 1" range="-.09 0" damping="4" armature=".05"/>
          <geom name="bit" type="cylinder" size="${BIT} .03" pos="0 0 .03" mass=".1" friction=".1" material="steel"/>
        </body>
      </body>
    </worldbody>
    <actuator>
      <velocity name="motor" joint="arm" kv="3" forcerange="-6 6"/>
      <position name="bit" joint="bit" kp="300" dampratio="1" forcerange="-8 8"/>
    </actuator>`);
  },

  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const arm = sim.joint('arm'), motor = sim.actuator('motor'), bit = sim.joint('bit'), press = sim.actuator('bit');
    const gems = Array.from({ length: GEMS }, (_, i) => {
      const body = sim.body(`gem${i}`), deg = Math.round(euclideanModulo(radToDeg(Math.atan2(body.pos.y, body.pos.x)), 360));
      return { body, deg };
    });
    arm.pos = degToRad(START);
    const edge = () => Math.round(radToDeg(arm.pos) / STEP);
    // The count is right only when it began at the index mark. The game does not say so: that is for the player to notice.
    let zero = edge(), turnOfIndex = Math.floor(arm.pos / (2 * Math.PI)), homed = false, dark = 0, blinks = 0;
    const reading = () => (dark > 0 ? 0 : euclideanModulo((edge() - zero) * STEP, 360));

    const node = ros.node('/joint_state_broadcaster');
    const states = node.publisher('/joint_states', 'sensor_msgs/msg/JointState');
    states.msg.name = ['arm'];
    node.timer(0.02, () => {
      states.msg.position[0] = degToRad(reading());
      states.msg.velocity[0] = arm.vel;
      states.publish();
    });

    const face = viz.face(sim.body('robot'), v(0, -0.052, 0), 0.06);
    const angle = viz.label('', 'signal'), wanted = viz.label('', 'goal'), mark = viz.label('index mark', 'goal');
    const beams = hud.plot({ label: 'Light through the slots', min: 0, max: 2.5, numbers: false, seconds: 3, lines: [{ label: 'A', color: 'electric' }, { label: 'B', color: 'signal' }] });
    const gauge = hud.gauge({ label: 'Encoder', unit: '\u00b0', min: 0, max: 360, color: 'signal' });
    const overHub = v(0, 0.02, 0.33), nextTo = v(0.46, 0.3, 0.1), index = v(0, -0.21, 0.27), place = v(0, 0, 0);
    let turn = 0, digging = 0, lowest = 0, sad = 0, from = 0, blinkAfter = Infinity, blunt = 0;
    /** Somewhere on the way to the next gem the power blinks, once. */
    const next = () => {
      const way = Math.abs(gems[turn].deg - radToDeg(arm.pos));
      from = arm.pos;
      blinkAfter = degToRad(way * rng.range(0.3, 0.7));
    };

    const missed = () => {
      sad = 1.5;
      sfx('thud');
      if (homed) return tell(Math.abs(reading() - gems[turn].deg) < 4 ? 'Hit the edge. Try once more.' : `Solid wood. The gem is at ${gems[turn].deg} degrees.`);
      if (++blunt === BITS) return fail('Your last drill bit is blunt. A count is true only when it began at the index mark.');
      tell('Solid wood: this count did not begin at the index mark. One drill bit left.');
    };

    return {
      reading, homed: () => homed && dark === 0, found: () => turn, busy: () => digging > 0, wanted: () => gems[turn].deg,
      step(dt) {
        sad = Math.max(0, sad - dt);
        const x = digging > 0 ? 0 : controls.turn.value / 100;
        const want = Math.sign(x) * x * x * FAST;
        motor.ctrl += clamp(want - motor.ctrl, -8 * dt, 8 * dt);
        controls.drill.enabled = digging === 0 && turn < GEMS && Math.abs(arm.vel) < 0.03;

        if (Math.abs(arm.pos - from) > blinkAfter) {
          blinkAfter = Infinity;
          dark = DARK;
          homed = false;
          blinks++;
          viz.pop('The power blinks!', index, 'danger');
          sfx('tap');
        }
        if (dark > 0 && (dark = Math.max(0, dark - dt)) === 0) zero = edge();

        // The index mark passes the eye once per turn. It sets the count to zero.
        const now = Math.floor(arm.pos / (2 * Math.PI));
        if (now !== turnOfIndex) {
          if (dark === 0) {
            zero = (Math.max(now, turnOfIndex) * 360) / STEP;
            homed = true;
            viz.pop('Zero found', index, 'goal');
            sfx('ding');
          }
          turnOfIndex = now;
        }
        const phase = euclideanModulo(radToDeg(arm.pos) / STEP, 4);
        beams.push(dark > 0 ? 1.4 : phase < 2 ? 2.3 : 1.4, dark === 0 && phase >= 1 && phase < 3 ? 1 : 0.1);

        if (controls.drill.value && digging === 0 && turn < GEMS) {
          digging = 1.3;
          lowest = 0;
          sfx('whoosh', 0.5);
        }
        if (digging === 0) return;
        digging = Math.max(0, digging - dt);
        press.ctrl = digging > 0.6 ? -0.088 : 0;
        lowest = Math.min(lowest, bit.pos);
        if (digging > 0) return;
        const { body, deg } = gems[turn], off = euclideanModulo(radToDeg(arm.pos) - deg + 180, 360) - 180;
        if (lowest > -0.07 || Math.abs(off) > 5) return missed(); // the hole of another gem does not count
        const [px, py] = at(deg, REACH);
        body.place(place.set(px, py, TOP + 0.036));
        viz.pop(`${deg}\u00b0`, place, 'goal');
        sfx('ding');
        if (++turn < GEMS) next();
      },
      progress: () => turn / GEMS,
      live(n) {
        n.s = STEP;
        n.a = reading();
        n.n = Math.round(n.a / STEP);
        n.last = gems[GEMS - 1].deg;
        n.blinks = blinks;
      },
      frame() {
        gauge.set(reading());
        angle.text = dark > 0 ? '\u2013\u2013' : `${reading().toFixed(0)}\u00b0`;
        angle.at(overHub);
        mark.pos.set((DISC + 0.03) * Math.sin(arm.pos), -(DISC + 0.03) * Math.cos(arm.pos), EYE + 0.02);
        wanted.text = turn < GEMS ? `Gem ${turn + 1} at ${gems[turn].deg}\u00b0` : 'All found';
        wanted.at(nextTo);
        const phase = euclideanModulo(radToDeg(arm.pos) / STEP, 4), off = dark > 0 || phase >= 2;
        viz.tint('eye', off ? 0x343b52 : 0x00a896, off ? 0 : 0.6);
        face.mood = turn === GEMS ? 'happy' : dark > 0 ? 'dizzy' : sad > 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const { run } = s;
    /** Degrees still to go. Between the index mark and the stop the reading begins again at 0. */
    const left = () => run.wanted() - (run.reading() < LEAST ? run.reading() + 360 : run.reading());
    for (let i = 0; i < GEMS; i++) {
      while (run.found() === i) {
        if (!run.homed()) {
          s.say(i === 0 ? 'It says 0 because it just woke up. The true zero is the index mark, next to the stop.' : 'The count began again at 0, right here. Back to the index mark!');
          yield s.set('turn', 0);
          yield s.wait(0.8);
          yield s.set('turn', 85, 0.3);
          yield s.until(() => run.homed());
        }
        s.say(`From the index mark the reading is true. On to ${run.wanted()} degrees.`);
        if (Math.abs(left()) > 25) {
          yield s.set('turn', 85 * Math.sign(left()), 0.3);
          yield s.until(() => !run.homed() || Math.abs(left()) < 20);
        }
        yield s.set('turn', 0);
        yield s.wait(0.2);
        if (!run.homed()) continue;
        yield s.set('turn', 28 * Math.sign(left()), 0.1);
        yield s.until(() => !run.homed() || Math.abs(left()) < 0.5);
        yield s.set('turn', 0);
        yield s.wait(0.3);
        if (!run.homed()) continue;
        yield s.tap('drill');
        yield s.until(() => !run.busy(), 4);
        yield s.wait(0.4);
      }
    }
  },
});
