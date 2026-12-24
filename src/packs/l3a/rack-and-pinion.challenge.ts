import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { follow, gear, rack } from './l3a-gears-parts.ts';

const TAU = 2 * Math.PI;
/** Metres per turn, teeth, and seconds until the ball drops. The rail fits both: 2.5 cm per tooth. */
const PINIONS = [{ turn: 0.5, teeth: 20, wait: 2.6 }, { turn: 0.25, teeth: 10, wait: 3.6 }] as const;
const EACH = 3; // balls in a row with each gear
const RAIL = 0.1, RIM = 0.47, DROP = 0.95; // heights in metres
const SPIN = 9; // rad/s, the motor's top speed
const FRONT = -0.1;

export default defineChallenge({
  hook: 'This robot only knows how to turn. The balls want it to slide.',
  goal: 'Catch 3 balls in a row with the big gear, then 3 with the small one.',
  why: 'Motors spin, but many robots must slide: rack and pinion moves gantries, lifts, grippers and steering.',
  hints: ['One turn of the gear always rolls the same distance.', 'The big gear rolls 50 cm per turn: for 20 cm turn it 0.4.', 'The small gear rolls only 25 cm per turn: turn it twice as far.'],
  simplified: 'The teeth are drawn. The physics links turning and sliding exactly, without play or friction.',
  camera: { from: [0, -2.05, 0.95], look: [0, 0, 0.45] },
  mat: { size: [1.3, 0.8] },
  controls: { turns: { type: 'slider', label: 'Turn the gear', min: -1.5, max: 1.5, value: 0, step: 0.05, unit: 'turns', keys: ['ArrowLeft', 'ArrowRight'] } },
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
      ${Array.from({ length: 2 * EACH }, (_, i) => `<geom name="lamp_${i}" class="ghost" type="sphere" size=".018" pos="${(i - EACH + 0.5) * 0.07 + (i < EACH ? -0.03 : 0.03)} .02 1.06" material="glass"/>`).join('')}
    </worldbody>
    <equality><joint name="mesh" joint1="slide" joint2="pinion" polycoef="0 ${-PINIONS[0].turn / TAU} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/></equality>
    <actuator><position name="motor" joint="pinion" kp="20" dampratio="1"/></actuator>`),
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const slide = sim.joint('slide'), pinion = sim.joint('pinion'), motor = sim.actuator('motor'), mesh = sim.equality('mesh');
    const robot = sim.body('robot'), wheel = sim.body('pinion'), hopper = sim.body('hopper'), ball = sim.body('ball');
    const rail = viz.add(rack(1.04, PINIONS[0].turn / PINIONS[0].teeth, 0.03, 'steel'));
    rail.position.set(0, FRONT, RAIL);
    const gears = PINIONS.map(({ turn, teeth }) => viz.add(gear(teeth, turn / TAU, 0.03, 'player', teeth > 12 ? 5 : 3)));
    const face = viz.face(robot, v(0, -0.033, 0.215), 0.06);
    const zone = viz.zone('box', v(0.035, 0.05, 0.16), v(0, 0, 0.72));
    const way = viz.line('signal', { width: 0.004 }), wayLabel = viz.label('', 'signal');
    const target = viz.label('', 'goal'), rule = viz.label('', 'signal');
    const position = hud.gauge({ label: 'Robot at', unit: 'cm', min: -40, max: 40, digits: 0, color: 'signal' });
    const at = v(0, 0, DROP), from = v(0, -0.2, 0.012), to = v(0, -0.2, 0.012), ruleAt = new Vector3();
    let caught = 0, size = 0, x = 0, wait = 0, falling = false, rest = 0, lit = 0, last = 0;

    function next(): void {
      const before = x;
      do x = (rng.pick([-1, 1]) * Math.round(rng.range(3, 7))) / 20;
      while (Math.abs(x - before) < 0.24);
      wait = PINIONS[size].wait;
      falling = false;
      at.x = x;
    }
    /** The other gear on the same shaft: the robot stays where it is. */
    function fit(which: number): void {
      size = which;
      const perRad = PINIONS[size].turn / TAU;
      sim.model.eq_data[mesh.address + 1] = -perRad;
      pinion.pos = motor.ctrl = -slide.pos / perRad;
      pinion.vel = -slide.vel / perRad;
    }
    next();
    return {
      caught: () => caught,
      waiting: () => !falling && caught < 2 * EACH,
      turnsNeeded: () => x / PINIONS[size].turn,
      step(dt) {
        const goal = -controls.turns.value * TAU, most = SPIN * dt;
        motor.ctrl += Math.max(-most, Math.min(most, goal - motor.ctrl));
        const { pos } = hopper;
        ruleAt.copy(pos);
        ruleAt.x += Math.max(-dt, Math.min(dt, x - pos.x));
        hopper.place(ruleAt);
        if (caught === 2 * EACH) {
          ruleAt.z = DROP - 0.03;
          ball.place(ruleAt);
          return;
        }
        if (!falling) {
          ruleAt.z = DROP - 0.03;
          ball.place(ruleAt);
          if ((wait -= dt) <= 0) {
            falling = true;
            rest = 0;
            sfx('tap');
          }
          return;
        }
        const { z } = ball.pos, off = ball.pos.x - robot.pos.x;
        const inside = Math.abs(off) < 0.062 && z > RIM - 0.1 && z < RIM - 0.045;
        rest = inside ? rest + dt : 0;
        if (rest > 0.1) {
          caught++;
          last = x;
          viz.pop('Caught!', ball.pos, 'goal');
          sfx('pop');
          if (caught === EACH) {
            fit(1);
            sfx('ding');
            tell('New gear, half the size: the same turn now rolls half as far.');
          }
          if (caught < 2 * EACH) next();
        } else if (z < 0.13 || (wait -= dt) < -2.5) {
          tell(`Missed. ${Math.round(Math.abs(x) * 100)} cm is ${(Math.abs(x) / PINIONS[size].turn).toFixed(1)} turns of this gear.`);
          sfx('thud', 0.4);
          caught = size * EACH;
          next();
        }
      },
      progress: () => caught / (2 * EACH),
      live(m) {
        m.C = PINIONS[size].turn;
        m.r = m.C / TAU;
        m.x = robot.pos.x;
        m.n = m.x / m.C;
        m.ball = x;
        m.left = 2 * EACH - caught;
        m.last = last;
      },
      frame() {
        const { turn } = PINIONS[size], r = turn / TAU;
        for (let i = 0; i < gears.length; i++) gears[i].visible = i === size;
        follow(gears[size], wheel);
        gears[size].position.z += r;
        to.x = robot.pos.x;
        way.set(from, to);
        way.visible = Math.abs(to.x) > 0.01;
        wayLabel.number(to.x * 100, 'cm').at(to, -0.05);
        zone.pos.x = x;
        zone.visible = caught < 2 * EACH;
        target.visible = zone.visible;
        target.number(x * 100, 'cm').at(zone.pos, 0.1);
        ruleAt.set(robot.pos.x + (robot.pos.x > 0 ? -0.33 : 0.33), FRONT, 0.25);
        rule.text = size === 0 ? '1 turn = 50 cm' : '1 turn = 25 cm';
        rule.at(ruleAt);
        position.set(robot.pos.x * 100);
        if (lit !== caught) {
          for (let i = 0; i < 2 * EACH; i++) viz.tint(`lamp_${i}`, i < caught ? 0x1fae63 : 0xcfe4f5, i < caught ? 0.5 : 0);
          lit = caught;
        }
        face.mood = caught === 2 * EACH ? 'happy' : falling ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < 2 * EACH; i++) {
      const { run } = s, turns = run.turnsNeeded();
      if (i === 0) s.say(`The big gear rolls 50 cm per turn. This ball needs ${Math.abs(turns).toFixed(1)} turns.`);
      if (i === EACH) s.say('The small gear rolls 25 cm per turn: twice the turns.');
      yield s.set('turns', turns, 0.7);
      yield s.until(() => run.caught() > i);
      yield s.wait(0.2);
    }
  },
});
