import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

const WEIGHTS = [
  { value: 8, r: 0.038, half: 0.034, x: -0.082 },
  { value: 4, r: 0.031, half: 0.026, x: -0.007 },
  { value: 2, r: 0.025, half: 0.02, x: 0.054 },
  { value: 1, r: 0.02, half: 0.016, x: 0.104 },
] as const;
const NEEDED = 3; // numbers in a row
const STEPS = 16, ASK = 4; // steps of the ladder, comparisons for one number: 2^4 = 16
const UNIT = 0.1; // kg of the smallest weight
const VOLTS = 3.3 / STEPS; // volts of the smallest weight
const BALANCE = -0.2, TOP = 0.44, ARM = 0.27, HANG = 0.2; // x and height of the pivot, beam, pans
const SHELF = -0.27, LADDER = 0.34; // y of the shelf, x of the ladder
const STEP = 0.028, LOW = 0.1; // m for one step of the ladder, height of its foot
const FLY = 0.35, LOOK = 0.8; // s to carry a weight, s that the beam is free
const POSSIBLE = 0x7fcfc4, OUT = 0x8b93a6;

const pan = (name: string, x: number) => `
  <body name="${name}" pos="${x} 0 0"><joint name="${name}" axis="0 1 0" damping=".002"/>
    <geom class="ghost" type="capsule" size=".004" fromto="0 .055 0 0 .055 ${-HANG}" mass=".01" material="steel"/>
    <geom class="ghost" type="capsule" size=".004" fromto="0 -.055 0 0 .055 0" mass=".01" material="steel"/>
    <geom type="box" size=".135 .055 .006" pos="0 0 ${-HANG}" mass=".1" material="steel"/>
    <geom type="box" size=".135 .003 .008" pos="0 -.052 ${-HANG + 0.012}" mass=".01" material="steel"/>
    <geom type="box" size=".135 .003 .008" pos="0 .052 ${-HANG + 0.012}" mass=".01" material="steel"/>
    <geom type="box" size=".003 .055 .008" pos=".132 0 ${-HANG + 0.012}" mass=".01" material="steel"/>
    <geom type="box" size=".003 .055 .008" pos="-.132 0 ${-HANG + 0.012}" mass=".01" material="steel"/>
  </body>`;

export default defineChallenge({
  hook: 'A chip cannot read a voltage. It can only compare two.',
  goal: `Find the hidden voltage in ${ASK} comparisons, ${NEEDED} times in a row.`,
  why: 'Every analog sensor on a robot goes through an ADC. Four bits give 16 steps, and the 12 bits of a common chip give 4,096.',
  hints: [
    'Every answer rules out one whole side of the ladder.',
    'Compare near an end, and most steps may stay possible. Then four answers are not enough.',
    'Leave as many steps above the line as below it. So the first comparison is with 8.',
  ],
  simplified: 'A chip compares voltages, not weights. Here the voltage pushes on the pan with 1 N for every 0.2 V.',
  camera: { from: [0, -1.85, 0.85], look: [-0.02, 0, 0.28] },
  mat: { size: [1.45, 0.95] },
  controls: {
    weights: { type: 'slider', label: 'Compare with', min: 1, max: STEPS - 1, value: 1, step: 1, keys: ['ArrowLeft', 'ArrowRight'] },
    compare: { type: 'tap', label: 'Compare', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom friction="1" solref=".006 1"/><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".1 .08 .012" pos="${BALANCE} .02 .012" material="graphite"/>
      <geom class="ghost" type="capsule" size=".013" fromto="${BALANCE} .03 .02 ${BALANCE} .03 ${TOP}" material="shell"/>
      <geom class="ghost" type="cylinder" size=".022 .02" pos="${BALANCE} .01 ${TOP}" euler="90 0 0" material="graphite"/>
      <body name="beam" pos="${BALANCE} 0 ${TOP}">
        <joint name="beam" axis="0 1 0" range="-5 5" limited="true" damping=".12" stiffness=".15" armature=".01" solreflimit=".01 1"/>
        <geom class="ghost" type="box" size="${ARM} .008 .011" mass=".1" material="brass"/>
        ${pan('left', -ARM)}${pan('right', ARM)}
      </body>
      <geom class="ghost" type="box" size=".17 .05 .012" pos="${BALANCE} ${SHELF} .012" material="wood"/>
      ${WEIGHTS.map(({ value, r, half, x }) => `<body name="w${value}" pos="${BALANCE + x * 1.2} ${SHELF} ${0.026 + half}"><freejoint/>
        <geom type="cylinder" size="${r} ${half}" mass="${UNIT * value}" material="iron"/></body>`).join('')}
      <geom type="box" size=".17 .05 .001" pos="${BALANCE} ${SHELF} .025" material="wood"/>
      <geom class="ghost" type="box" size=".05 .05 ${LOW / 2 - 0.004}" pos="${LADDER} .03 ${LOW / 2 - 0.004}" material="graphite"/>
      ${Array.from({ length: STEPS }, (_, i) => `<geom name="step${i}" class="ghost" type="box" size=".045 .02 ${STEP / 2 - 0.0025}" pos="${LADDER} .03 ${LOW + (i + 0.5) * STEP}" material="steel"/>`).join('')}
      <body name="robot" pos="${LADDER + 0.12} 0 ${LOW}">
        <joint name="lift" type="slide" axis="0 0 1" range="0 ${STEPS * STEP}" limited="true" damping="2"/>
        <geom class="ghost" type="box" size=".045 .035 .04" pos="0 0 0" mass=".3" material="sky"/>
        <geom class="ghost" type="box" size=".095 .004 .0035" pos="-.12 -.006 0" mass=".05" material="player"/>
      </body>
      <body name="fruit" mocap="true" pos="0 -6 0">
        <geom class="ghost" type="sphere" size=".026" pos="0 0 .026" material="rose"/>
        <geom class="ghost" type="capsule" size=".003" fromto="0 0 .05 .008 0 .066" material="wood"/>
      </body>
    </worldbody>
    <equality>
      <joint joint1="left" joint2="beam" polycoef="0 -1 0 0 0" solref=".004 1"/>
      <joint joint1="right" joint2="beam" polycoef="0 -1 0 0 0" solref=".004 1"/>
      <joint name="clamp" joint1="beam" polycoef="0 0 0 0 0" solref=".01 1"/>
    </equality>
    <actuator><position name="lift" joint="lift" kp="300" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const beam = sim.joint('beam'), clamp = sim.equality('clamp'), left = sim.body('left'), right = sim.body('right'), lift = sim.actuator('lift');
    const robot = sim.body('robot'), fruit = sim.body('fruit'), face = viz.face(robot, v(0, -0.037, 0), 0.036);
    const weights = WEIGHTS.map((w) => {
      const body = sim.body(`w${w.value}`);
      return { ...w, body, home: body.pos.clone(), on: 0, label: viz.label(String(w.value), 'signal') }; // `on`: 0 on the shelf, 1 on the pan
    });
    const volts = viz.arrow('electric', { scale: 0.09, width: 0.012 }), voltLabel = viz.label('? V', 'electric');
    const sum = viz.label('', 'signal'), above = viz.label('', 'signal'), below = viz.label('', 'signal');
    const asked = hud.gauge({ label: 'Comparisons used', min: 0, max: ASK, digits: 0, color: 'signal' });
    const push = v(0, 0, 0), down = v(0, 0, -1), at = new Vector3(), pan = new Vector3(), place = v(0, -6, 0), hidden = v(0, -6, 0), sumAt = v(BALANCE, 0, TOP + 0.1);
    const left16 = [STEPS, 0, 0, 0, 0]; // `left16`: how many steps were still possible after each answer
    let value = 0, bigger = 0, sure = 0, // steps that can stay at worst, and how many the next comparisons can sort out
      good = 0, from = 0, to = STEPS, used = 0, phase: 'choose' | 'settle' | 'look' | 'done' = 'choose', clock = 0, cut = 1, heavier = false;
    const next = (p: typeof phase) => { phase = p; clock = 0; };
    const fresh = () => {
      value = (value + 3 + rng.int(STEPS - 5)) % STEPS; // never close to the last one
      from = used = 0;
      to = STEPS;
      left16.fill(0);
      left16[0] = STEPS;
      place.copy(hidden);
      fruit.place(place);
      next('choose');
    };
    fresh();
    return {
      good: () => good,
      ready: () => phase === 'choose' && clock > 0.2,
      /** The steps that are still possible: from `low`, and below `high`. */
      low: () => from,
      high: () => to,
      step(dt) {
        clock += dt;
        push.z = -(value + 0.5) * UNIT * 9.81;
        left.push(push);
        const choosing = phase === 'choose' && good < NEEDED;
        controls.weights.enabled = choosing;
        controls.compare.enabled = choosing && clock > 0.2;
        if (choosing) cut = controls.weights.value;
        let settled = true;
        for (const w of weights) {
          const target = (cut & w.value) > 0 ? 1 : 0;
          if (w.on === target) continue;
          if (w.on === 0) sfx('tap', 0.3);
          w.on = Math.min(1, Math.max(0, w.on + Math.sign(target - w.on) * dt / FLY));
          const s = w.on * w.on * (3 - 2 * w.on);
          pan.copy(right.pos);
          pan.x += w.x;
          pan.z += -HANG + 0.009 + w.half;
          at.lerpVectors(w.home, pan, s);
          at.z += 0.14 * Math.sin(Math.PI * s);
          w.body.place(at);
          settled &&= w.on === target;
        }
        lift.ctrl += Math.max(-1.2 * dt, Math.min(1.2 * dt, cut * STEP - lift.ctrl));
        clamp.active = phase !== 'look';
        if (good === NEEDED) return;
        if (choosing && clock > 0.2 && controls.compare.value) {
          bigger = Math.max(to - Math.max(from, cut), Math.min(to, cut) - from);
          sure = 2 ** (ASK - used - 1);
          next('settle');
        }
        else if (phase === 'settle' && settled && clock > 0.15) next('look');
        else if (phase === 'look' && clock > LOOK) {
          heavier = beam.pos > 0;
          if (heavier) to = Math.max(from + 1, Math.min(to, cut));
          else from = Math.min(to - 1, Math.max(from, cut));
          left16[++used] = to - from;
          sfx('pop', 0.6);
          // An ADC must find every voltage. Luck with this one does not count.
          const found = to - from === 1 && bigger <= sure;
          if (!found && bigger <= sure) next('choose');
          else {
            next('done');
            if (found) {
              good++;
              place.set(LADDER, 0, LOW + (value + 0.5) * STEP - 0.026);
              fruit.place(place);
              sfx('ding');
              viz.pop(`Only ${value} is left!`, sumAt, 'goal');
              face.mood = 'happy';
            } else {
              good = 0;
              sfx('thud');
              viz.pop('Not found', sumAt, 'danger');
              tell(sure > 1 ? `Up to ${bigger} steps could stay, and ${ASK - used} more ${ASK - used === 1 ? 'comparison sorts' : 'comparisons sort'} out only ${sure}. An ADC must find any voltage.` : `Up to ${bigger} steps could stay after the last comparison. An ADC must find any voltage.`);
              face.mood = 'dizzy';
            }
          }
        } else if (phase === 'done' && clock > 1.8) {
          face.mood = 'calm';
          fresh();
        }
      },
      live(n) {
        n.N = cut;
        n.s = VOLTS;
        n.V = cut * VOLTS;
        n.open = to - from;
        n.asks = ASK - used;
        [, n.a, n.b, n.c, n.d] = left16;
        n.value = value;
      },
      progress: () => (good + (good < NEEDED ? 0.9 * used / ASK : 0)) / NEEDED,
      frame() {
        at.copy(left.pos);
        at.z += -HANG + 0.13;
        const found = phase === 'done' && face.mood === 'happy';
        volts.set(at, down);
        if (found) voltLabel.number((value + 0.5) * VOLTS, 'V', 2);
        else voltLabel.text = '? V';
        voltLabel.at(at, 0.045);
        asked.set(used);
        let text = '';
        for (const w of weights) {
          w.label.at(w.body.pos, w.half + 0.03);
          w.label.visible = w.on > 0.5; // on a phone, four more labels on the shelf land on the wrong weights
          if (w.label.visible) text += (text && ' + ') + w.value;
        }
        const seen = phase === 'look' && clock > 0.5;
        sum.text = seen ? (beam.pos > 0 ? `Less than ${cut}` : `${cut} or more`) : text;
        sum.at(sumAt);
        for (let i = 0; i < STEPS; i++) viz.tint(`step${i}`, i < from || i >= to ? OUT : found ? 0x1fae63 : POSSIBLE, 0);
        const over = Math.max(0, to - Math.max(from, cut)), under = Math.max(0, Math.min(to, cut) - from);
        above.visible = below.visible = phase === 'choose';
        above.text = `${over} above`;
        below.text = `${under} below`;
        at.set(LADDER + 0.21, 0, LOW + cut * STEP);
        above.at(at, 0.085);
        below.at(at, -0.085);
      },
    };
  },

  *solution(s) {
    const captions = ['The first question in the middle: 8. One answer rules out half.', 'Again the middle of what is left.', '16, 8, 4, 2, 1: four answers find one of 16 steps.'];
    while (s.run.good() < NEEDED) {
      s.say(captions[s.run.good()]);
      yield s.until(() => s.run.ready() || s.run.good() === NEEDED);
      if (s.run.good() === NEEDED) return;
      yield s.set('weights', (s.run.low() + s.run.high()) / 2, 0.4);
      yield s.wait(0.2);
      yield s.tap('compare');
      yield s.until(() => !s.run.ready());
    }
  },
});
