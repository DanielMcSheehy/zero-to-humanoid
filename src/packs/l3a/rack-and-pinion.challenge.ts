import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { follow, gear, rack } from './l3a-gears-parts.ts';

const TAU = 2 * Math.PI;
/** The two gears: metres per turn, and teeth. The rail fits both: 2.5 cm per tooth. */
const PINIONS = { big: { turn: 0.5, teeth: 20 }, small: { turn: 0.25, teeth: 10 } } as const;
type Size = keyof typeof PINIONS;
const EACH = 3; // balls to catch in calm air, and in the wind
const CALM = { near: 0.32, far: 0.36, wait: 1.7 }, WINDY = { near: 0.1, far: 0.2, wait: 3 }; // where balls drop, on either side, and after how long
const WIND = 16, TORQUE = 0.8; // N that push the robot, N·m that the motor can give
const RAIL = 0.1, RIM = 0.47, DROP = 0.95; // heights in metres
const SPIN = 9; // rad/s, the motor's top speed
const FRONT = -0.1;

export default defineChallenge({
  hook: 'This robot only knows how to turn. The balls want it to slide.',
  goal: 'Drive under the balls. Catch 3 in calm air and 3 in the wind.',
  why: 'Motors spin, but many robots must slide: rack and pinion moves gantries, lifts, grippers and steering.',
  hints: ['Same motor speed, bigger rim: which gear runs further?', 'Blown away? A smaller gear gives the motor a shorter lever, so it pushes harder.', 'Big gear in calm air, small gear in the wind. Swap while the weather changes.'],
  simplified: 'The teeth are drawn. The physics links turning and sliding exactly, without play or friction.',
  camera: { from: [0, -2.05, 0.95], look: [0, 0, 0.45] },
  mat: { size: [1.3, 0.8] },
  controls: {
    drive: { type: 'slider', label: 'Spin the motor', min: -1, max: 1, value: 0, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
    gear: { type: 'choice', label: 'Gear', options: { big: 'Big', small: 'Small' }, value: 'big' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom type="box" size=".56 .05 .012" pos="0 .02 .058" material="graphite"/>
      <geom type="box" size=".03 .1 .03" pos="-.5 0 .03" material="graphite"/>
      <geom type="box" size=".03 .1 .03" pos=".5 0 .03" material="graphite"/>
      <body name="robot" pos="0 0 ${RAIL}">
        <joint name="slide" type="slide" axis="1 0 0" range="-.42 .42" damping="3"/>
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
      ${Array.from({ length: 2 * EACH }, (_, i) => `<geom name="lamp_${i}" class="ghost" type="sphere" size=".018" pos="${(i - EACH + 0.5) * 0.07 + (i < EACH ? -0.04 : 0.04)} .02 1.06" material="glass"/>`).join('')}
    </worldbody>
    <equality><joint name="mesh" joint1="slide" joint2="pinion" polycoef="0 ${-PINIONS.big.turn / TAU} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/></equality>
    <actuator><velocity name="motor" joint="pinion" kv="1" forcerange="${-TORQUE} ${TORQUE}"/></actuator>`),
  start({ sim, controls, viz, rng, tell, sfx }) {
    const slide = sim.joint('slide'), pinion = sim.joint('pinion'), motor = sim.actuator('motor'), mesh = sim.equality('mesh');
    const robot = sim.body('robot'), wheel = sim.body('pinion'), hopper = sim.body('hopper'), ball = sim.body('ball');
    const rail = viz.add(rack(1.04, PINIONS.big.turn / PINIONS.big.teeth, 0.03, 'steel'));
    rail.position.set(0, FRONT, RAIL);
    const gears = { big: viz.add(gear(20, PINIONS.big.turn / TAU, 0.03, 'player', 5)), small: viz.add(gear(10, PINIONS.small.turn / TAU, 0.03, 'player', 0)) };
    const face = viz.face(robot, v(0, -0.033, 0.215), 0.06);
    const zone = viz.zone('box', v(0.035, 0.05, 0.16), v(0, 0, 0.72));
    const rule = viz.label('', 'signal'), gust = viz.arrow('force', { scale: 0.012, unit: 'N' }), weather = viz.label('', 'signal');
    const spot = new Vector3(), wind = new Vector3(), sky = v(0, 0, 0.86);
    const caught = { calm: 0, wind: 0 };
    let size: Size = 'big', turn: number = PINIONS.big.turn, x = 0, side = 1, windy = false, balls = 0, wait = 0, pause = 1.5, falling = false, rest = 0, blow = 0, from = 0, last = 0;
    const done = () => caught.calm === EACH && caught.wind === EACH;

    /** The other gear on the same shaft: the robot stays where it is and keeps its speed. */
    function fit(which: Size): void {
      size = which;
      ({ turn } = PINIONS[size]);
      sim.model.eq_data[mesh.address + 1] = -turn / TAU;
      pinion.pos = (-slide.pos * TAU) / turn;
      pinion.vel = (-slide.vel * TAU) / turn;
      from = slide.pos;
    }
    /** The next ball always drops on the other side. After three, or when it is no longer needed, the weather changes. */
    function next(): void {
      const enough = windy ? caught.wind === EACH && caught.calm < EACH : caught.calm === EACH && caught.wind < EACH;
      if (enough || (++balls > 3 && (windy ? caught.calm : caught.wind) < EACH)) {
        windy = !windy;
        balls = 1;
        pause = 1.8;
        sfx('whoosh', 0.4);
      }
      const { near, far, wait: time } = windy ? WINDY : CALM;
      side = -side;
      x = side * rng.range(near, far);
      wait = time;
      falling = false;
      rest = 0;
    }
    next();
    return {
      size: () => size,
      x: () => x,
      windy: () => windy,
      step(dt) {
        if (controls.gear.value !== size) {
          fit(controls.gear.value);
          sfx('tap');
        }
        motor.ctrl = -controls.drive.value * SPIN;
        blow += Math.max(-20 * dt, Math.min(20 * dt, (windy && !done() ? -side * WIND : 0) - blow));
        robot.push(wind.set(blow, 0, 0));
        const { pos } = hopper;
        spot.copy(pos);
        spot.x += Math.max(-2 * dt, Math.min(2 * dt, x - pos.x));
        hopper.place(spot);
        if (!falling) {
          spot.z = DROP - 0.03;
          ball.place(spot);
          if (done()) return;
          if (pause > 0) pause -= dt;
          else if ((wait -= dt) <= 0) {
            falling = true;
            sfx('tap');
          }
          return;
        }
        const { z } = ball.pos, inside = Math.abs(ball.pos.x - robot.pos.x) < 0.062 && z > RIM - 0.1 && z < RIM - 0.045, kind = windy ? 'wind' : 'calm';
        rest = inside ? rest + dt : 0;
        if (rest > 0.1) {
          caught[kind] = Math.min(EACH, caught[kind] + 1);
          last = turn;
          viz.pop('Caught!', ball.pos, 'goal');
          sfx(done() ? 'ding' : 'pop');
          next();
        } else if (z < 0.13 || (wait -= dt) < -2.5) {
          caught[kind] = Math.max(0, caught[kind] - 1);
          tell(windy ? 'Missed. The wind pushes hard: can your gear push back?' : 'Missed. Those are far apart: does your gear run far enough?');
          sfx('thud', 0.4);
          next();
        }
      },
      progress: () => (caught.calm + caught.wind) / (2 * EACH),
      live(m) {
        m.r = turn / TAU;
        m.x = robot.pos.x - from;
        m.n = m.x / turn;
        m.windy = blow === 0 ? 0 : 1;
        m.last = last;
      },
      frame() {
        for (const which of ['big', 'small'] as const) gears[which].visible = which === size;
        follow(gears[size], wheel);
        gears[size].position.z += turn / TAU;
        zone.pos.x = x;
        zone.visible = !done() && pause < 1;
        spot.set(robot.pos.x + (robot.pos.x > 0 ? -0.33 : 0.33), FRONT, 0.25);
        rule.text = size === 'big' ? '1 turn = 50 cm' : '1 turn = 25 cm';
        rule.at(spot);
        spot.set(robot.pos.x, FRONT, 0.33);
        gust.set(spot, wind.set(blow, 0, 0));
        weather.text = !windy ? 'Calm air' : pause > 0 ? 'Wind is coming!' : 'Wind';
        weather.visible = !done();
        weather.at(sky);
        for (let i = 0; i < 2 * EACH; i++) {
          const on = i < EACH ? i < caught.calm : i - EACH < caught.wind;
          viz.tint(`lamp_${i}`, on ? 0x1fae63 : 0xcfe4f5, on ? 0.5 : 0);
        }
        face.mood = done() ? 'happy' : falling || Math.abs(blow) > 1 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Calm air, far balls: with the big gear one turn goes a long way.');
    while (s.run.progress() < 1) {
      const { run } = s, want = run.windy() ? 'small' : 'big';
      if (run.size() !== want) {
        s.say(run.windy() ? 'Wind: the small gear is slow, but it pushes hard enough.' : 'Calm again: the big gear is fast.');
        yield s.set('gear', want);
      }
      const off = run.x() - s.sim.body('robot').pos.x;
      yield s.set('drive', Math.max(-1, Math.min(1, off * (want === 'big' ? 12 : 25))));
      yield s.wait(0.02);
    }
  },
});
