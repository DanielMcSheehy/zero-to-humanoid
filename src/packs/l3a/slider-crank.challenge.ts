import { bench, defineChallenge } from '@kit';
import { GHOST, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';

const AXLE = 0.25; // height of the crankshaft
const R = 0.1, L = 0.24; // crank and rod in metres
const TILT = 0.7; // rad from the top, clockwise: where the engine rests
const PUSH = 44, BURN = 0.12, PAUSE = 0.3; // newtons at the start of a shot, seconds
const RPM = 60 / (2 * Math.PI), FAST = 80;
const KEEP = 1.5; // seconds at speed
const BRAKE = 0.09, CALM = 45; // N·m per rad/s, and rpm: a brake shortens the wait before the second round

const A = { x: R * Math.sin(TILT), z: R * Math.cos(TILT) };
const UP = Math.sqrt(L * L - A.x * A.x); // from the crank pin up to the piston pin
const PISTON = AXLE + A.z + UP;

export default defineChallenge({
  hook: 'The piston can only push down. Make the wheel spin.',
  goal: `Fire the piston to spin right at ${FAST} rpm. Then do it spinning left.`,
  why: 'Engines and pumps swap straight and spinning motion like this. At a dead centre no push can turn the crank.',
  hints: ['Fire at the very top does nothing. Fire just after the top.', 'To spin right, fire while the brass pin is on the right side, going down.', 'To spin left, fire only while the pin is on the left. First it brakes, then it turns.'],
  simplified: 'Each shot is a short, fading push on the piston. The gas itself is not simulated.',
  camera: { from: [0, -1.75, 0.65], look: [0, 0, 0.4] },
  mat: { size: [1.3, 0.8] },
  controls: { fire: { type: 'tap', label: 'Fire', key: 'Space' } },
  mjcf: bench(`${GHOST}
    <worldbody>
      <geom type="box" size=".26 .1 .012" pos="0 .05 .012" material="iron"/>
      <geom type="box" size=".03 .02 .13" pos="0 .13 .13" material="iron"/>
      <geom type="box" size=".03 .02 .3" pos="0 .13 .5" material="iron"/>
      <geom type="box" size=".01 .055 .15" pos="-.071 0 .56" material="glass"/>
      <geom type="box" size=".01 .055 .15" pos=".071 0 .56" material="glass"/>
      <body name="head" pos="0 0 .755">
        <geom type="box" size=".09 .065 .045" material="shell"/>
        <geom name="spark" type="cylinder" size=".012 .02" pos="0 0 -.05" material="brass"/>
      </body>
      <body name="crank" pos="0 0 ${AXLE}">
        <joint name="crank" axis="0 1 0" damping=".012"/>
        <geom type="cylinder" size=".2 .014" pos="0 .07 0" euler="90 0 0" mass="3.6" material="graphite"/>
        <geom type="cylinder" size=".17 .015" pos="0 .068 0" euler="90 0 0" mass=".1" material="steel"/>
        ${pin(ZERO, 0.06, 0.09, 'iron', 0.02)}
        ${rod({ x: -0.9 * A.x, z: -0.9 * A.z }, A, 0.034, 'brass', 0.1, 0.017)}
        <geom type="cylinder" size=".04 .012" pos="${-0.9 * A.x} .034 ${-0.9 * A.z}" euler="90 0 0" mass=".55" material="brass"/>
        <geom type="cylinder" size=".02 .012" pos="${0.6 * A.z} .034 ${-0.6 * A.x}" euler="90 0 0" mass=".12" material="iron"/>
        <body name="rod" pos="${A.x} 0 ${A.z}">
          <joint axis="0 1 0" damping=".001"/>
          ${rod(ZERO, { x: -A.x, z: UP }, 0, 'steel', 0.08, 0.013)}${pin(ZERO, 0.01, 0.035, 'brass', 0.02)}
          <site name="small_end" pos="${-A.x} 0 ${UP}"/>
        </body>
      </body>
      <body name="piston" pos="0 0 ${PISTON}">
        <joint name="piston" type="slide" axis="0 0 1" damping=".1"/>
        <geom type="cylinder" size=".058 .03" pos="0 0 .018" mass=".3" material="mint"/>
        <geom type="cylinder" size=".0595 .004" pos="0 0 .034" mass=".01" material="graphite"/>
        ${pin(ZERO, 0, 0.061)}
        <site name="crown" pos="0 0 .05"/><site name="wrist"/>
      </body>
    </worldbody>
    <equality><connect site1="small_end" site2="wrist" solref=".004 1"/></equality>`),

  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const crank = sim.joint('crank'), rodBody = sim.body('rod'), piston = sim.body('piston'), crown = sim.site('crown');
    const face = viz.face(sim.body('head'), v(0, -0.067, 0.004), 0.06);
    const push = viz.arrow('force', { scale: 0.004 }), turning = viz.twist('torque', { full: 4, radius: 0.15 });
    const spin = viz.twist('velocity', { full: 12, radius: 0.24 });
    const want = viz.label('Spin right', 'goal'), wantAt = v(0.4, 0, 0.3);
    const gauge = hud.gauge({ label: 'Speed', unit: 'rpm', min: -120, max: 120, color: 'velocity', goal: [FAST, 120] });
    const plot = hud.plot({ label: 'Piston height', unit: 'cm', min: -12, max: 12, seconds: 5, lines: [{ label: 'Piston', color: 'signal' }] });
    const force = v(0, 0, 0), twist = v(0, 0, 0), centre = v(0, -0.06, AXLE), tip = v(0, 0, 0), at = v(0, 0, 0), jet = v(0, 0, -1.5);
    const held = hold(KEEP), middle = AXLE + L;
    const shots = [0, 0], arms = [0, 0]; // for each round: how many, and the sum of their arms in metres
    /** From the axle to the line of the rod, level with the axle: right is positive. The push has this lever. */
    const arm = () => {
      const { x, z } = rodBody.pos;
      return x + (x * (z - AXLE)) / (piston.pos.z - z);
    };
    let left = 0, wait = 0, round = 0, braked = false, kept = 0, said = -9;

    return {
      round: () => round,
      ready: () => wait <= 0,
      /** Sideways place of the crank pin, -1 to 1: right is positive. */
      side: () => rodBody.pos.x / R,
      step(dt) {
        const way = round === 0 ? 1 : -1, side = rodBody.pos.x / R;
        wait -= dt;
        if (controls.fire.value && wait <= 0) {
          left = BURN;
          wait = PAUSE;
          if (round < 2) {
            shots[round]++;
            arms[round] += arm();
          }
          sfx('thud', 0.7);
          viz.puff(crown.pos, jet, { count: 8, size: 0.02, spread: 0.4 });
          at.copy(piston.pos).setX(0.2);
          const dead = Math.abs(side) < 0.2, good = side * way > 0;
          viz.pop(dead ? 'Dead centre' : good ? 'Good push' : 'Wrong side', at, dead ? 'signal' : good ? 'goal' : 'danger');
          if (dead && sim.time - said > 5) {
            said = sim.time;
            tell('Rod and crank in one line: the push cannot turn the wheel.');
          }
        }
        force.z = left > 0 ? -PUSH * (left / BURN) : 0;
        if (left > 0) piston.push(force);
        left -= dt;
        plot.push((piston.pos.z - middle) * 100);
        if (round === 2) return;
        if (round === 1 && !braked) {
          braked = crank.vel * RPM < CALM;
          crank.push(-BRAKE * crank.vel);
        }
        kept = held(crank.vel * way * RPM >= FAST);
        if (kept < 1) return;
        round++;
        kept = 0;
        held(false);
        sfx('ding');
        viz.pop(round === 1 ? 'Spinning right!' : 'Spinning left!', wantAt, 'goal');
        if (round === 1) tell('Now spin it left. The piston still only pushes down.');
        want.text = 'Spin left';
        wantAt.x = -0.4;
      },
      progress: () => round === 2 ? 1 : (round + 0.95 * kept) / 2,
      live(n) {
        n.F = PUSH;
        n.x = arm();
        n.T = n.F * n.x;
        n.right = shots[0];
        n.left = shots[1];
        n.rightArm = shots[0] && arms[0] / shots[0];
        n.leftArm = shots[1] && arms[1] / shots[1];
      },
      frame() {
        const way = round === 0 ? 1 : -1, speed = crank.vel * RPM * way;
        gauge.set(speed);
        face.mood = speed > FAST ? 'happy' : speed < -20 ? 'dizzy' : 'calm';
        want.at(wantAt);
        // The arrow ends on the piston, in front of the cylinder.
        tip.copy(crown.pos).setY(-0.075).z -= force.z * 0.004;
        push.set(tip, force);
        // Torque on the crank: the push, times the arm of the rod around the axle.
        twist.y = -force.z * arm();
        turning.set(centre, twist);
        twist.y = crank.vel;
        spin.set(centre, twist);
        viz.tint('spark', left > 0 ? 0xffa73d : 0xc9a86a, left > 0 ? 1 : 0);
      },
    };
  },

  *solution(s) {
    s.say('Pin on the right side: a push down turns the wheel right.');
    yield s.wait(1);
    while (s.run.round() === 0) {
      yield s.until(() => s.run.round() !== 0 || (s.run.ready() && s.run.side() > 0.35 && s.sim.joint('crank').vel > -0.5 && s.sim.body('rod').pos.z > AXLE));
      if (s.run.round() === 0) yield s.tap('fire');
      yield s.wait(0.05);
    }
    s.say('Now fire on the left side: first it brakes, then it turns left.');
    while (s.run.round() === 1) {
      yield s.until(() => s.run.round() !== 1 || (s.run.ready() && s.run.side() < -0.35 && (s.sim.joint('crank').vel > 0 || s.sim.body('rod').pos.z > AXLE)));
      if (s.run.round() === 1) yield s.tap('fire');
      yield s.wait(0.05);
    }
  },
});
