import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

const WEIGHTS = [
  { value: 8, r: 0.038, half: 0.034, x: -0.082 },
  { value: 4, r: 0.031, half: 0.026, x: -0.007 },
  { value: 2, r: 0.025, half: 0.02, x: 0.054 },
  { value: 1, r: 0.02, half: 0.016, x: 0.104 },
] as const;
const NEEDED = 3; // readings in a row
const UNIT = 0.1; // kg of the smallest weight
const VOLTS = 3.3 / 16; // volts of the smallest weight
const BALANCE = -0.2, TOP = 0.44, ARM = 0.27, HANG = 0.2; // x and height of the pivot, beam, pans
const SHELF = -0.27, LIFT = 0.42; // y of the shelf, x of the robot's mast
const STEP = 0.028, LOW = 0.1; // m per number on the mast, height of number 0
const FLY = 0.4, LOOK = 0.8; // s to carry a weight, s to watch the beam before the player decides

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
  goal: `Weigh the voltage with 8, 4, 2 and 1. Read ${NEEDED} in a row right.`,
  why: 'Every analog sensor on a robot goes through an ADC. Four bits give 16 steps, and the 12 bits of a common chip give 4,096.',
  hints: [
    'If the side with the weights sinks, the last weight was too much.',
    'Too heavy: take it back. Still too light: keep it. Then the next weight comes.',
    'The kept weights add up to the number. It may be up to one step too low.',
  ],
  simplified: 'A chip compares voltages, not weights. Here the voltage pushes on the pan with 1 N for every 0.2 V.',
  camera: { from: [0, -1.85, 0.85], look: [-0.02, 0, 0.28] },
  mat: { size: [1.45, 0.95] },
  controls: {
    back: { type: 'tap', label: 'Take it back', key: 'ArrowLeft' },
    keep: { type: 'tap', label: 'Keep it', key: 'ArrowRight' },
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
      <geom class="ghost" type="box" size=".012 .012 ${LOW / 2 + 8 * STEP}" pos="${LIFT} .06 ${LOW / 2 + 8 * STEP}" material="steel"/>
      ${Array.from({ length: 16 }, (_, i) => `<geom class="ghost" type="box" size="${i % 4 ? 0.02 : 0.034} .003 .0018" pos="${LIFT} .046 ${LOW + i * STEP}" material="graphite"/>`).join('')}
      <body name="robot" pos="${LIFT} 0 ${LOW}">
        <joint name="lift" type="slide" axis="0 0 1" range="0 ${16 * STEP}" limited="true" damping="2"/>
        <geom class="ghost" type="box" size=".05 .035 .04" pos="0 0 -.04" mass=".3" material="sky"/>
        <geom class="ghost" type="box" size=".075 .008 .008" pos=".115 0 -.008" mass=".05" material="steel"/>
        <geom class="ghost" type="cylinder" size=".045 .004" pos=".2 0 -.004" mass=".05" material="mint"/>
      </body>
      <body name="fruit" mocap="true" pos="${LIFT + 0.2} 0 .3">
        <geom class="ghost" type="sphere" size=".026" pos="0 0 .026" material="rose"/>
        <geom class="ghost" type="capsule" size=".003" fromto="0 0 .05 .008 0 .066" material="wood"/>
      </body>
    </worldbody>
    <equality>
      <joint joint1="left" joint2="beam" polycoef="0 -1 0 0 0" solref=".004 1"/>
      <joint joint1="right" joint2="beam" polycoef="0 -1 0 0 0" solref=".004 1"/>
    </equality>
    <actuator><position name="lift" joint="lift" kp="300" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const beam = sim.joint('beam'), left = sim.body('left'), right = sim.body('right'), lift = sim.actuator('lift');
    const robot = sim.body('robot'), fruit = sim.body('fruit'), face = viz.face(robot, v(0, -0.037, -0.036), 0.036);
    const weights = WEIGHTS.map((w) => {
      const body = sim.body(`w${w.value}`);
      return { ...w, body, home: body.pos.clone(), label: viz.label(String(w.value), 'signal') };
    });
    const volts = viz.arrow('electric', { scale: 0.0115, width: 0.012 }), voltLabel = viz.label('', 'electric');
    const sum = viz.label('', 'signal'), numberLabel = viz.label('', 'signal');
    const number = hud.gauge({ label: 'Number so far', min: 0, max: 15, digits: 0, color: 'signal' });
    const push = v(0, 0, 0), at = new Vector3(), from = new Vector3(), to = new Vector3(), place = v(LIFT + 0.2, 0, 0.3), sumAt = v(BALANCE, 0, TOP + 0.12);
    // A mix of numbers: each round needs both answers.
    const values = [rng.pick([10, 9]), rng.pick([5, 6]), rng.pick([11, 13])];
    let good = 0, round = 0, turn = 0, phase: 'bring' | 'look' | 'return' | 'lift' = 'bring', clock = 0, read = 0, level = values[0] + 0.5, shown = 0, goal = 0;
    const next = (p: typeof phase) => { phase = p; clock = 0; };
    const carry = () => {
      const k = Math.min(1, clock / FLY), s = k * k * (3 - 2 * k);
      at.lerpVectors(from, to, s);
      at.z += 0.14 * Math.sin(Math.PI * s);
      weights[turn].body.place(at);
      return k === 1;
    };
    return {
      good: () => good,
      /** 1 while the weights are the heavier side, and undefined while the beam still moves. */
      heavier: () => (phase === 'look' && clock > LOOK ? beam.pos > 0 : undefined),
      step(dt) {
        clock += dt;
        shown += Math.max(-20 * dt, Math.min(20 * dt, level - shown));
        push.z = -shown * UNIT * 9.81;
        left.push(push);
        place.z = LOW + shown * STEP;
        fruit.place(place);
        lift.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, goal - lift.ctrl));
        const ready = phase === 'look' && clock > LOOK;
        controls.keep.enabled = controls.back.enabled = ready;
        if (good === NEEDED) return;
        if (phase === 'bring') {
          const w = weights[turn];
          if (clock <= dt) from.copy(w.body.pos);
          to.copy(right.pos);
          to.x += w.x;
          to.z += -HANG + 0.009 + w.half;
          if (carry()) { read += w.value; sfx('tap'); next('look'); }
        } else if (ready && (controls.keep.value || controls.back.value)) {
          if (controls.back.value) {
            read -= weights[turn].value;
            from.copy(weights[turn].body.pos);
            to.copy(weights[turn].home);
            sfx('whoosh', 0.4);
            next('return');
          } else {
            sfx('tap');
            next(++turn === 4 ? 'lift' : 'bring');
          }
        } else if (phase === 'return' && carry()) next(++turn === 4 ? 'lift' : 'bring');
        else if (phase === 'lift') {
          goal = read * STEP;
          if (clock < 1.8) return;
          const off = read - Math.floor(level);
          if (off === 0) {
            good++;
            sfx('ding');
            viz.pop(`${read} is right!`, place, 'goal');
            face.mood = 'happy';
          } else {
            good = 0;
            sfx('thud');
            viz.pop(off > 0 ? 'Too high' : 'Too low', robot.pos, 'danger');
            tell(off > 0 ? `You read ${read}: a weight stayed that was too much.` : `You read ${read}: a weight was taken back that still fitted.`);
            face.mood = 'dizzy';
          }
          if (good === NEEDED) return;
          for (const w of weights) w.body.place(w.home);
          level = values[++round % 3] + 0.5;
          turn = read = goal = 0;
          next('bring');
        }
      },
      live(n) {
        n.N = read;
        n.s = VOLTS;
        n.V = read * VOLTS;
        n.next = turn < 3 ? WEIGHTS[turn + 1].value : 0;
      },
      progress: () => (good + (good < NEEDED ? 0.9 * turn / 4 : 0)) / NEEDED,
      frame() {
        at.copy(left.pos);
        at.z += -HANG + 0.006 + shown * 0.0115;
        push.z = -shown;
        volts.set(at, push);
        voltLabel.number(shown * VOLTS, 'V', 2).at(at, 0.045);
        number.set(read);
        let text = '';
        for (const w of weights) {
          w.label.at(w.body.pos, w.half + 0.03);
          w.label.visible = w.body.pos.z > 0.15; // on a phone, four more labels on the shelf land on the wrong weights
          if (w.label.visible) text += (text && ' + ') + w.value;
        }
        const tilt = beam.pos;
        sum.text = phase === 'look' && clock > LOOK ? (tilt > 0 ? 'Too heavy' : 'Not heavy enough') : text || 'Weighing';
        sum.at(sumAt);
        numberLabel.number(Math.max(0, lift.ctrl / STEP)).at(robot.pos, 0.06);
      },
    };
  },

  *solution(s) {
    const captions = ['Biggest weight first. Too heavy? Take it back.', 'Each weight halves what is left to find.', 'Four answers find one of 16 steps.'];
    while (s.run.good() < NEEDED) {
      s.say(captions[s.run.good()]);
      yield s.until(() => s.run.heavier() !== undefined);
      yield s.wait(0.15);
      yield s.tap(s.run.heavier() ? 'back' : 'keep');
      yield s.wait(0.1);
    }
  },
});
