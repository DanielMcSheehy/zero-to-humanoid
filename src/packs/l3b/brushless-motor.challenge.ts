import { MathUtils, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { around, lightCoil } from './l3b-electric-parts.ts';

const WHEEL = 0.13; // metres
const TORQUE = 1.6; // N m when the field pulls exactly sideways on the magnet
const GENERATOR = 0.3; // N m lost per rad/s: a turning magnet pushes back on the coils
const START = -0.78;
/** The track: flat, gentle ramp, first bay, steep ramp, second bay. x and height of each corner. */
const TRACK = [[-1, 0], [-0.55, 0], [-0.17, 0.09], [0.2, 0.09], [0.52, 0.24], [1, 0.24]] as const;
const BAYS = [{ x: 0.03, z: 0.09 }, { x: 0.76, z: 0.24 }] as const;
const HALF = 0.12; // half the length of a bay
const FRONT = -0.062; // y of the motor parts that the viewer sees

const track = TRACK.slice(1).map(([x1, z1], i) => {
  const [x0, z0] = TRACK[i], slope = Math.atan2(z1 - z0, x1 - x0), long = Math.hypot(x1 - x0, z1 - z0) / 2;
  const x = (x0 + x1) / 2 + 0.02 * Math.sin(slope), z = (z0 + z1) / 2 - 0.02 * Math.cos(slope) + 0.04;
  return `<geom type="box" size="${long} .11 .02" pos="${x} 0 ${z}" euler="0 ${-MathUtils.radToDeg(slope)} 0" material="${i % 2 ? 'wood' : 'stone'}"/>`
    + (z1 > 0.05 ? `<geom type="box" size=".02 .09 ${z1 / 2}" pos="${x1 - 0.03} 0 ${z1 / 2}" material="graphite"/>` : '');
}).join('');

export default defineChallenge({
  hook: 'No brushes in here. The electronics must turn the magnetic field.',
  goal: 'Swing the field round and round, so that the wheel climbs to each green bay.',
  why: 'Drones, e-bikes and humanoid joints keep the field a quarter turn ahead of the magnet, many times a second.',
  hints: [
    'The teal arrow is your field. The dark arrow of the magnets chases it.',
    'Move the stick in circles, clockwise, a little ahead of the dark arrow.',
    'Ahead by a quarter turn pulls hardest. Half a turn ahead, and it falls back.',
  ],
  simplified: 'One magnet pair instead of many, its pull is a formula, and a guide keeps the robot upright.',
  camera: { from: [0, -2.35, 0.95], look: [0, 0, 0.3] },
  mat: { size: [2.1, 0.9] },
  controls: {
    field: { type: 'pad', label: 'Pull of the field', keys: 'arrows' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${track}
      <geom type="box" size=".015 .11 .1" pos="-1 0 .12" material="graphite"/>
      <geom type="box" size=".015 .11 .1" pos="1 0 .4" material="graphite"/>
      <body name="robot" pos="${START} 0 ${WHEEL + 0.042}">
        <joint type="slide" axis="1 0 0"/><joint type="slide" axis="0 0 1"/>
        <geom class="ghost" type="box" size=".014 .008 .11" pos="0 .055 .09" mass=".1" material="graphite"/>
        <geom class="ghost" type="box" size=".014 .06 .012" pos="0 0 .185" mass=".1" material="graphite"/>
        <geom class="ghost" type="box" size=".1 .065 .055" pos="0 0 .245" mass=".6" material="shell"/>
        <geom class="ghost" type="capsule" size=".004" fromto=".06 0 .3 .075 0 .36" mass=".005" material="graphite"/>
        <geom class="ghost" type="sphere" size=".012" pos=".076 0 .365" mass=".005" material="rose"/>
        <!-- the stator: six coils on a fixed core, two for each phase -->
        <geom class="ghost" type="cylinder" size=".024 .012" pos="0 ${FRONT} 0" euler="90 0 0" mass=".05" material="iron"/>
        ${around(6, (i, a) => `<geom class="ghost" name="coil_${i}" type="box" size=".013 .012 .02" pos="${0.045 * Math.sin(a)} ${FRONT} ${0.045 * Math.cos(a)}" euler="0 ${i * 60} 0" mass=".02"/>`)}
        <body name="wheel">
          <joint name="wheel" axis="0 1 0" armature=".004" damping=".01"/>
          <geom type="cylinder" size="${WHEEL} .035" euler="90 0 0" mass=".5" friction="1.6" priority="1" material="rubber"/>
          <geom class="ghost" type="cylinder" size=".112 .038" euler="90 0 0" mass=".05" material="shell"/>
          ${around(24, (i, a) => `<geom class="ghost" type="box" size=".0125 .012 .008" pos="${0.093 * Math.sin(a + 0.13)} ${FRONT + 0.012} ${0.093 * Math.cos(a + 0.13)}" euler="0 ${i * 15 + 7.5} 0" mass=".004" material="${i < 6 || i >= 18 ? 'rose' : 'sky'}"/>`)}
        </body>
      </body>
    </worldbody>
    <actuator><motor name="wheel" joint="wheel"/></actuator>`),
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const robot = sim.body('robot'), wheel = sim.joint('wheel'), motor = sim.actuator('wheel');
    const face = viz.face(robot, v(0, -0.066, 0.25), 0.058);
    const zones = BAYS.map(({ x, z }) => viz.zone('box', v(HALF, 0.11, 0.012), v(x, 0, z + 0.052)));
    const field = viz.arrow('electric', { scale: 0.21, width: 0.014 }), magnet = viz.arrow('signal', { scale: 0.17, width: 0.014 });
    const twist = viz.twist('torque', { full: TORQUE, radius: 0.235 });
    const gauge = hud.gauge({ label: 'Torque', unit: 'N m', min: -TORQUE, max: TORQUE, digits: 1, color: 'torque' });
    const plot = hud.plot({ label: 'Current in one coil pair', unit: 'A', min: -10, max: 10, seconds: 4, lines: [{ label: 'Coils', color: 'electric' }] });
    const at = new Vector3(), dir = new Vector3(), parked = [hold(0.8), hold(1.2)];
    let turn = 0, angle = 0, pull = 0, stuck = 0, steep = 0, strength = 0, lead = 0;
    return {
      turn: () => turn,
      step(dt) {
        // The stick is the field. The magnets only feel how far it points ahead of them.
        const { x, y } = controls.field.value;
        strength = Math.min(1, 2 * Math.hypot(x, y));
        if (strength > 0.05) angle = Math.atan2(x, y);
        lead = strength > 0.05 ? MathUtils.euclideanModulo(angle - wheel.pos + Math.PI, 2 * Math.PI) - Math.PI : 0;
        pull = TORQUE * strength * Math.sin(lead);
        motor.ctrl = pull - GENERATOR * wheel.vel;
        if (turn === 1 && robot.pos.x > 0.3 && Math.sin(lead) > Math.sin(steep)) steep = lead;
        plot.push(8 * strength * Math.cos(angle));
        const still = Math.abs(robot.vel.x) < 0.012;
        stuck = still && strength > 0.5 && robot.pos.x > TRACK[0][0] + 0.2 && robot.pos.x < BAYS[1].x - HALF ? stuck + dt : 0;
        if (stuck > 1.2) {
          stuck = -5;
          tell(Math.abs(pull) < 0.6 * TORQUE ? 'The magnets point almost where the field does. Swing it further round.' : 'It hangs on the slope. Lead the field a little further.');
        }
      },
      progress() {
        if (turn === BAYS.length) return 1;
        const inside = Math.abs(robot.pos.x - BAYS[turn].x) < HALF && Math.abs(robot.vel.x) < 0.08;
        const share = parked[turn](inside);
        zones[turn].fill = share;
        if (share === 1) {
          turn++;
          sfx('ding');
          viz.pop('Parked!', robot.pos, 'goal');
          if (turn === 1) tell('Now the steep one. The field must run further ahead.');
        }
        return Math.min(1, (turn + (turn < 2 ? share * 0.9 : 0)) / BAYS.length);
      },
      live(n) {
        n.T_max = TORQUE * strength;
        n.a = lead;
        n.T = pull;
        n.steep = steep;
      },
      frame() {
        for (let i = 0; i < 6; i++) lightCoil(viz, `coil_${i}`, strength * Math.cos(angle - (i * Math.PI) / 3));
        at.copy(robot.pos).y = FRONT - 0.02;
        magnet.set(at, dir.set(Math.sin(wheel.pos), 0, Math.cos(wheel.pos)));
        at.y -= 0.008;
        field.set(at, dir.set(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(strength));
        twist.set(at, dir.set(0, motor.ctrl, 0));
        gauge.set(motor.ctrl);
        zones[1].visible = turn > 0;
        face.mood = turn === 2 ? 'happy' : stuck > 0.4 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const robot = s.sim.body('robot'), wheel = s.sim.joint('wheel');
    /** Moves the stick in circles, this many degrees ahead of the magnets, until the robot is there. */
    const lead = function* (degrees: number, x: number) {
      while (robot.pos.x < x) {
        const a = wheel.pos + MathUtils.degToRad(degrees);
        yield s.set('field', { x: Math.sin(a), y: Math.cos(a) }, 0.05);
      }
    };
    /** Points the field where the magnets should come to rest. */
    const stop = function* (x: number) {
      const a = wheel.pos + (x - robot.pos.x) / WHEEL;
      yield s.set('field', { x: Math.sin(a), y: Math.cos(a) }, 0.1);
    };
    s.say('The magnets chase the field. Swing it round in front of them.');
    yield* lead(55, BAYS[0].x - 0.03);
    s.say('Hold the field still, and the wheel stands still.');
    yield* stop(BAYS[0].x);
    yield s.until(() => s.run.turn() === 1);
    s.say('Steep: lead by a quarter turn. That pulls hardest.');
    yield* lead(85, BAYS[1].x - 0.03);
    yield* stop(BAYS[1].x);
    yield s.wait(3);
  },
});
