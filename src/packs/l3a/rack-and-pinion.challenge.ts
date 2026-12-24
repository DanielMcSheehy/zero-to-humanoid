import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { follow, gear, rack } from './l3a-gears-parts.ts';

const TAU = 2 * Math.PI;
/** Metres per turn and teeth. The rail fits all three: 2.5 cm per tooth. `at` is where balls may drop, in metres from the middle. */
const PINIONS = [
  { turn: 0.5, teeth: 20, at: [0.2, 0.25, 0.3] },
  { turn: 0.3, teeth: 12, at: [0.3, 0.33, 0.36] },
  { turn: 0.2, teeth: 8, at: [0.25, 0.28, 0.3] },
] as const;
const ROW = 4; // balls in a row
const RAIL = 0.1, RIM = 0.47, DROP = 0.95; // heights in metres
const SPIN = 9; // rad/s, the motor's top speed
const FRONT = -0.1;
const RULES = PINIONS.map(({ turn }) => `1 turn = ${turn * 100} cm`);

export default defineChallenge({
  hook: 'This robot only knows how to turn. The balls want it to slide.',
  goal: 'Set the turns, then press Roll. Catch 4 balls in a row.',
  why: 'Motors spin, but many robots must slide: rack and pinion moves gantries, lifts, grippers and steering.',
  hints: ['One turn of the gear always rolls one rim. The rim is written next to the gear.', 'How often does the rim fit into the way? Half a rim is half a turn.', 'A rim of 50 cm and a way of 10 cm: 10 / 50 = 0.2 turns. To the left it is minus.'],
  simplified: 'The teeth are drawn. The physics links turning and sliding exactly, without play or friction.',
  camera: { from: [0, -2.05, 0.95], look: [0, 0, 0.45] },
  mat: { size: [1.3, 0.8] },
  controls: { turns: { type: 'slider', label: 'Turn the gear', min: -1.5, max: 1.5, value: 0, step: 0.05, unit: 'turns', keys: ['ArrowLeft', 'ArrowRight'] }, roll: { type: 'tap', label: 'Roll', key: 'Space' } },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom type="box" size=".56 .05 .012" pos="0 .02 .058" material="graphite"/>
      <geom type="box" size=".03 .1 .03" pos="-.5 0 .03" material="graphite"/>
      <geom type="box" size=".03 .1 .03" pos=".5 0 .03" material="graphite"/>
      <body name="robot" pos="0 0 ${RAIL}">
        <joint name="slide" type="slide" axis="1 0 0"/>
        <geom class="ghost" type="box" size=".07 .05 .12" pos="0 .02 .16" mass="1" material="shell"/>
        <geom class="ghost" type="box" size=".09 .055 .02" pos="0 .02 .02" mass=".5" material="graphite"/>
        <geom type="box" size=".065 .06 .005" pos="0 0 .285" mass=".05" material="sky"/>
        <geom type="box" size=".005 .06 .045" pos="-.065 0 .325" mass=".03" material="sky"/>
        <geom type="box" size=".005 .06 .045" pos=".065 0 .325" mass=".03" material="sky"/>
        <geom type="box" size=".07 .005 .045" pos="0 .06 .325" mass=".03" material="sky"/>
        <geom type="box" size=".07 .005 .03" pos="0 -.06 .31" mass=".03" material="sky"/>
        <body name="pinion" pos="0 ${FRONT} 0">
          <joint name="pinion" axis="0 -1 0" armature=".001"/>
          <geom class="ghost" type="cylinder" size=".03 .01" euler="90 0 0" mass=".1" group="3"/>
        </body>
      </body>
      <body name="hopper" mocap="true" pos="0 0 ${DROP}">
        <geom class="ghost" type="box" size=".045 .045 .02" pos="0 0 .05" material="graphite"/>
        <geom class="ghost" type="box" size=".006 .03 .03" pos="-.033 0 .01" material="steel"/>
        <geom class="ghost" type="box" size=".006 .03 .03" pos=".033 0 .01" material="steel"/>
      </body>
      <geom class="ghost" type="capsule" size=".01" fromto="-.5 .05 1.02 .5 .05 1.02" material="steel"/>
      <geom class="ghost" type="capsule" size=".01" fromto="-.5 .05 1.02 -.5 .05 .03" material="steel"/>
      <geom class="ghost" type="capsule" size=".01" fromto=".5 .05 1.02 .5 .05 .03" material="steel"/>
      <body name="ball" pos="0 0 ${DROP}"><freejoint/><geom type="sphere" size=".022" mass=".05" material="rose"/></body>
      ${Array.from({ length: ROW }, (_, i) => `<geom name="lamp_${i}" class="ghost" type="sphere" size=".018" pos="${(i - (ROW - 1) / 2) * 0.07} .02 1.06" material="glass"/>`).join('')}
    </worldbody>
    <equality><joint name="mesh" joint1="slide" joint2="pinion" polycoef="0 ${-PINIONS[0].turn / TAU} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/></equality>
    <actuator><position name="motor" joint="pinion" kp="20" dampratio="1"/></actuator>`),
  start({ sim, controls, viz, rng, tell, sfx }) {
    const slide = sim.joint('slide'), pinion = sim.joint('pinion'), motor = sim.actuator('motor'), mesh = sim.equality('mesh');
    const robot = sim.body('robot'), wheel = sim.body('pinion'), hopper = sim.body('hopper'), ball = sim.body('ball');
    const rail = viz.add(rack(1.04, PINIONS[0].turn / PINIONS[0].teeth, 0.03, 'steel'));
    rail.position.set(0, FRONT, RAIL);
    const gears = PINIONS.map(({ turn, teeth }) => viz.add(gear(teeth, turn / TAU, 0.03, 'player', teeth > 12 ? 5 : teeth > 8 ? 3 : 0)));
    const face = viz.face(robot, v(0, -0.033, 0.215), 0.06);
    const zone = viz.zone('box', v(0.035, 0.05, 0.16), v(0, 0, 0.72));
    const way = viz.line('signal', { width: 0.004 }), wayLabel = viz.label('', 'signal');
    const target = viz.label('', 'goal'), rule = viz.label('', 'signal');
    const from = v(0, -0.2, 0.012), to = v(0, -0.2, 0.012), ruleAt = new Vector3();
    let caught = 0, size = -1, x = 0, phase: 'set' | 'roll' | 'fall' | 'back' = 'set', rest = 0, fallen = 0, lit = 0, last = 0, turn: number = PINIONS[0].turn;

    /** A new ball, and after the big gear a smaller one, or the other way round: the same turns never fit twice. */
    function next(): void {
      size = size === 0 || (size < 0 && rng.next() < 0.5) ? 1 + rng.int(PINIONS.length - 1) : 0;
      const before = x;
      do x = rng.pick([-1, 1]) * rng.pick(PINIONS[size].at);
      while (Math.abs(x - before) < 0.13);
      ({ turn } = PINIONS[size]);
      sim.model.eq_data[mesh.address + 1] = -turn / TAU;
      pinion.pos = motor.ctrl = -slide.pos / (turn / TAU);
      pinion.vel = 0;
      phase = 'set';
      rest = 0;
    }
    next();
    return {
      caught: () => caught,
      /** What the solution sets, or undefined while the robot is busy. */
      turnsNeeded: () => (phase === 'set' && caught < ROW ? x / turn : undefined),
      step(dt) {
        const free = phase === 'set' && caught < ROW, most = SPIN * dt;
        controls.turns.enabled = controls.roll.enabled = free;
        if (free && controls.roll.value) {
          phase = 'roll';
          sfx('whoosh', 0.4);
        }
        const goal = phase === 'set' || phase === 'back' ? 0 : -controls.turns.value * TAU;
        motor.ctrl += Math.max(-most, Math.min(most, goal - motor.ctrl));
        // The hopper waits over the place of the next ball.
        const { pos } = hopper;
        ruleAt.copy(pos);
        ruleAt.x += Math.max(-1.5 * dt, Math.min(1.5 * dt, x - pos.x));
        hopper.place(ruleAt);
        const there = Math.abs(goal - pinion.pos) < 0.05 && Math.abs(slide.vel) < 0.01;
        if (phase !== 'fall') {
          ruleAt.z = DROP - 0.03;
          if (phase !== 'back') ball.place(ruleAt);
          rest = there ? rest + dt : 0;
          if (phase === 'roll' && rest > 0.25) {
            phase = 'fall';
            rest = fallen = 0;
            sfx('tap');
          } else if (phase === 'back' && rest > 0.1) next();
          return;
        }
        if (caught === ROW) return;
        fallen += dt;
        const { z } = ball.pos, off = ball.pos.x - robot.pos.x;
        const inside = Math.abs(off) < 0.062 && z > RIM - 0.1 && z < RIM - 0.045;
        rest = inside ? rest + dt : 0;
        if (rest > 0.1) {
          caught++;
          last = x;
          viz.pop('Caught!', ball.pos, 'goal');
          sfx(caught === ROW ? 'ding' : 'pop');
          if (caught < ROW) phase = 'back';
          rest = 0;
        } else if (z < 0.13 || fallen > 2) {
          tell(`Missed. You rolled ${Math.round(robot.pos.x * 100)} cm, the ball fell at ${Math.round(x * 100)} cm.`.replaceAll('-', '\u2212'));
          sfx('thud', 0.4);
          caught = 0;
          phase = 'back';
          rest = 0;
        }
      },
      progress: () => caught / ROW,
      live(m) {
        m.C = turn;
        m.r = turn / TAU;
        m.x = robot.pos.x;
        m.n = m.x / turn;
        m.ball = x;
        m.left = ROW - caught;
        m.last = last;
      },
      frame() {
        const r = turn / TAU;
        for (let i = 0; i < gears.length; i++) gears[i].visible = i === size;
        follow(gears[size], wheel);
        gears[size].position.z += r;
        to.x = robot.pos.x;
        way.set(from, to);
        way.visible = Math.abs(to.x) > 0.01;
        wayLabel.number(to.x * 100, 'cm').at(to, -0.05);
        zone.pos.x = x;
        zone.visible = target.visible = caught < ROW && phase !== 'back';
        target.number(x * 100, 'cm').at(zone.pos, 0.1);
        ruleAt.set(robot.pos.x + (robot.pos.x > 0 ? -0.33 : 0.33), FRONT, 0.25);
        rule.text = RULES[size];
        rule.at(ruleAt);
        if (lit !== caught) {
          for (let i = 0; i < ROW; i++) viz.tint(`lamp_${i}`, i < caught ? 0x1fae63 : 0xcfe4f5, i < caught ? 0.5 : 0);
          lit = caught;
        }
        face.mood = caught === ROW ? 'happy' : phase === 'fall' ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    while (s.run.progress() < 1) {
      const { run } = s, turns = run.turnsNeeded();
      if (turns === undefined) {
        yield s.wait(0.1);
        continue;
      }
      if (run.caught() === 0) s.say('How often does the rim of this gear fit into the way of the ball?');
      if (run.caught() === 1) s.say('Another gear, another rim: divide again.');
      yield s.set('turns', turns, 0.7);
      yield s.wait(0.3);
      yield s.tap('roll');
      yield s.until(() => run.turnsNeeded() !== undefined || run.progress() >= 1);
    }
  },
});
