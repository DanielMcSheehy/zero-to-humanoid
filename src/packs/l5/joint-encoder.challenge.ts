import { MathUtils } from 'three';
import { bench, defineChallenge, v } from '@kit';

const { degToRad, radToDeg, clamp, euclideanModulo } = MathUtils;
const REACH = 0.32, TOP = 0.1; // m: from the shaft to the drill, height of the table
const DISC = 0.15, EYE = 0.235; // m: radius of the slotted disc, and its height
const DIGS = [75, 210, 320] as const; // degrees
const GAP = 0.016, BIT = 0.01; // m: half the width of a hole, radius of the drill. So 1 degree off still fits.
const START = -125; // degrees
const SLOTS = { coarse: 8, fine: 90 } as const;
const FAST = 2; // rad/s

const at = (deg: number, r: number) => [r * Math.cos(degToRad(deg)), r * Math.sin(degToRad(deg))] as const;
/** One block of the table, `side` metres beside the line at `deg`. */
const block = (deg: number, half: number, side = 0) => {
  const [x, y] = at(deg, REACH), [sx, sy] = at(deg + 90, side);
  return `<geom type="box" size=".06 ${half} .05" pos="${x + sx} ${y + sy} .05" euler="0 0 ${deg}" friction=".1" priority="1" group="3"/>`;
};
/** A ring with a hole at every dig. The holes are real; a drawn lid hides them. */
const ring = DIGS.map((dig, i) => {
  const next = i + 1 < DIGS.length ? DIGS[i + 1] : DIGS[0] + 360;
  let xml = block(dig, 0.02, GAP + 0.02) + block(dig, 0.02, -GAP - 0.02);
  for (let a = dig + 8; a <= next - 8; a += 4) xml += block(a, 0.015);
  return xml + block(next - 8, 0.015);
}).join('');

const slots = (n: number) => Array.from({ length: n }, (_, i) => {
  const deg = (360 * i) / n, [x, y] = at(deg, DISC - 0.022);
  return `<geom class="ghost" type="box" size=".012 ${(Math.PI * (DISC - 0.022)) / n / 2} .0035" pos="${x} ${y} ${EYE}" euler="0 0 ${deg}" material="graphite"/>`;
}).join('');

export default defineChallenge({
  hook: 'Three gems under a blank table. Only the joint knows where it is.',
  goal: 'Turn the arm to each angle and drill. The encoder tells you the angle.',
  why: 'Every robot arm finds its hand this way: it reads the angle of each joint and works out the rest.',
  hints: [
    'The encoder counts from where it woke up. Turn the green index mark past the eye: zero.',
    'With 8 slots, one step is 11 degrees: too rough for a small hole. Take 90 slots.',
    'Go fast, then push the slider only a little. After a power cut, find zero again.',
  ],
  camera: { from: [0, -1.05, 1.05], look: [0, 0.03, 0.07] },
  mat: { size: [1.25, 1.1] },
  controls: {
    disc: { type: 'choice', label: 'Encoder disc', options: { coarse: '8 slots', fine: '90 slots' }, value: 'coarse', rebuild: true },
    turn: { type: 'slider', label: 'Turn', min: -100, max: 100, value: 0, unit: '%', spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
    drill: { type: 'tap', label: 'Drill', key: 'Space' },
  },
  mjcf: ({ disc }) => bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${ring}
      <geom class="ghost" type="cylinder" size=".385 .0495" pos="0 0 .0495" material="wood"/>
      <geom class="ghost" type="cylinder" size=".39 .0015" pos="0 0 ${TOP}" material="mint"/>
      <geom class="ghost" type="cylinder" size=".05 .05" pos="0 0 .15" material="iron"/>
      <geom class="ghost" type="box" size=".018 .012 .07" pos="0 -.172 .17" material="graphite"/>
      <geom name="eye" class="ghost" type="box" size=".014 .03 .008" pos="0 -.15 .254" material="graphite"/>
      <body name="robot" pos="0 .47 .13">
        <geom class="ghost" type="box" size=".08 .05 .06" material="shell"/>
        <geom class="ghost" type="cylinder" size=".03 .04" pos="0 0 -.09" material="graphite"/>
      </body>
      ${DIGS.map((_, i) => `<body name="gem${i}" mocap="true" pos="0 0 -.3">
        <geom class="ghost" type="cylinder" size=".02 .001" pos="0 0 -.034" material="graphite"/>
        <geom class="ghost" type="ellipsoid" size=".022 .022 .028" material="goal"/>
      </body>`).join('')}
      <body name="arm">
        <joint name="arm" axis="0 0 1" armature=".03"/>
        <geom class="ghost" type="box" size=".16 .022 .012" pos=".17 0 .19" mass=".3" material="shell"/>
        <geom class="ghost" type="cylinder" size=".03 .03" pos="0 0 .22" mass=".1" material="steel"/>
        <geom class="ghost" type="cylinder" size="${DISC} .002" pos="0 0 ${EYE}" mass=".05" material="glass"/>
        ${slots(SLOTS[disc.value])}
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
    </actuator>`),

  start({ sim, controls, viz, hud, ros, tell, sfx }) {
    const arm = sim.joint('arm'), motor = sim.actuator('motor'), bit = sim.joint('bit'), press = sim.actuator('bit');
    const gems = DIGS.map((_, i) => sim.body(`gem${i}`));
    arm.pos = degToRad(START);

    // Two light beams, a quarter slot apart, see 4 edges per slot. Their order tells the direction.
    const steps = 4 * SLOTS[controls.disc.value], step = 360 / steps;
    const edge = () => Math.round(radToDeg(arm.pos) / step);
    let zero = edge(), turnOfIndex = Math.floor(arm.pos / (2 * Math.PI)), homed = false;
    const reading = () => euclideanModulo((edge() - zero) * step, 360);

    const node = ros.node('/joint_state_broadcaster');
    const states = node.publisher('/joint_states', 'sensor_msgs/msg/JointState');
    states.msg.name = ['arm'];
    node.timer(0.02, () => {
      states.msg.position[0] = degToRad(reading());
      states.msg.velocity[0] = arm.vel;
      states.publish();
    });

    const face = viz.face(sim.body('robot'), v(0, -0.052, 0), 0.06);
    const angle = viz.label('', 'signal'), order = viz.label('', 'goal'), mark = viz.label('index mark', 'goal');
    const beams = hud.plot({ label: 'Light through the slots', min: 0, max: 2.5, seconds: 3, lines: [{ label: 'A', color: 'electric' }, { label: 'B', color: 'signal' }] });
    const gauge = hud.gauge({ label: 'Encoder', unit: '°', min: 0, max: 360, digits: step < 2 ? 0 : 1, color: 'signal' });
    const overHub = v(0, 0.02, 0.33), nextTo = v(0.46, 0.3, 0.1), index = v(0, -0.21, 0.27), place = v(0, 0, 0);
    let turn = 0, digging = 0, lowest = 0, sad = 0, dark = false;

    const missed = () => {
      sad = 1.5;
      sfx('thud');
      if (!homed) return tell('The count started wherever the arm woke up. First pass the index mark.');
      if (step > 2) return tell(`This disc feels only every ${step} degrees. The hole is much smaller.`);
      return tell(Math.abs(reading() - DIGS[turn]) < 0.6 ? 'Hit the edge. Try once more.' : `Solid wood. The gem is at ${DIGS[turn]} degrees.`);
    };

    return {
      reading, homed: () => homed, found: () => turn, busy: () => digging > 0,
      step(dt) {
        sad = Math.max(0, sad - dt);
        const x = digging > 0 ? 0 : controls.turn.value / 100;
        const want = Math.sign(x) * x * x * FAST;
        motor.ctrl += clamp(want - motor.ctrl, -8 * dt, 8 * dt);
        controls.drill.enabled = digging === 0 && turn < DIGS.length && Math.abs(arm.vel) < 0.03;

        // The index mark passes the eye once per turn. It sets the count to zero.
        const now = Math.floor(arm.pos / (2 * Math.PI));
        if (now !== turnOfIndex) {
          zero = Math.max(now, turnOfIndex) * steps;
          turnOfIndex = now;
          if (!homed) {
            homed = true;
            dark = false;
            viz.pop('Zero found', index, 'goal');
            sfx('ding');
          }
        }
        const phase = euclideanModulo(radToDeg(arm.pos) / step, 4);
        beams.push(phase < 2 ? 2.3 : 1.4, phase >= 1 && phase < 3 ? 1 : 0.1);

        if (controls.drill.value && digging === 0 && turn < DIGS.length) { digging = 1.3; lowest = 0; sfx('whoosh', 0.5); }
        if (digging > 0) {
          digging = Math.max(0, digging - dt);
          press.ctrl = digging > 0.6 ? -0.088 : 0;
          lowest = Math.min(lowest, bit.pos);
          if (digging > 0) return;
          if (lowest > -0.07) return missed();
          const [px, py] = at(DIGS[turn], REACH);
          place.x = px; place.y = py; place.z = TOP + 0.036;
          gems[turn].place(place);
          viz.pop(`${DIGS[turn]}°`, place, 'goal');
          sfx('ding');
          if (++turn !== 2) return;
          homed = false;
          dark = true;
          zero = edge();
          tell('Power cut! The encoder forgot its count. Find the index mark again.');
        }
      },
      progress: () => turn / DIGS.length,
      live(n) {
        n.s = step;
        n.a = reading();
        n.n = Math.round(n.a / step);
        n.homed = +homed;
        n.slots = SLOTS[controls.disc.value];
        n.last = DIGS[DIGS.length - 1];
      },
      frame() {
        const deg = reading();
        gauge.set(deg);
        angle.text = homed ? `${deg.toFixed(step < 2 ? 0 : 1)}°` : `${deg.toFixed(step < 2 ? 0 : 1)}° from where?`;
        angle.color = homed ? 'signal' : 'danger';
        angle.at(overHub);
        mark.visible = !homed;
        mark.pos.set((DISC + 0.03) * Math.sin(arm.pos), -(DISC + 0.03) * Math.cos(arm.pos), EYE + 0.02);
        order.text = turn < DIGS.length ? `Gem ${turn + 1} at ${DIGS[turn]}°` : 'All found';
        order.at(nextTo);
        const phase = euclideanModulo(radToDeg(arm.pos) / step, 4);
        viz.tint('eye', dark || phase >= 2 ? 0x343b52 : 0x00a896, dark || phase >= 2 ? 0 : 0.6);
        face.mood = turn === DIGS.length ? 'happy' : sad > 0 ? 'worried' : homed ? 'calm' : 'dizzy';
      },
    };
  },

  *solution(s) {
    /** Fast while far away, slow when near: always the short way round. */
    const off = (deg: number) => euclideanModulo(deg - s.run.reading() + 180, 360) - 180;
    s.say('8 slots and no zero: the first try is a guess.');
    yield s.wait(0.5);
    yield s.tap('drill');
    yield s.wait(1.6);
    s.say('More slots: finer steps.');
    yield s.set('disc', 'fine');
    yield s.wait(0.6);
    for (const [i, deg] of DIGS.entries()) {
      if (!s.run.homed()) {
        s.say(i === 0 ? 'Turn until the index mark passes the eye. That is zero.' : 'The count is lost. Back to the index mark.');
        yield s.set('turn', 75, 0.4);
        yield s.until(() => s.run.homed());
      }
      s.say(`Now count to ${deg} degrees.`);
      const way = Math.sign(off(deg)) || 1;
      yield s.set('turn', 85 * way, 0.4);
      yield s.until(() => off(deg) * way < 14);
      yield s.set('turn', 22 * way, 0.2);
      yield s.until(() => Math.abs(off(deg)) < 0.5);
      yield s.set('turn', 0);
      yield s.wait(0.4);
      yield s.tap('drill');
      yield s.until(() => s.run.found() > i, 4);
      yield s.wait(0.4);
    }
  },
});
