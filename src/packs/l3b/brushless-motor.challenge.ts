import { MathUtils, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { around, lightCoil } from './l3b-electric-parts.ts';

const WHEEL = 0.13; // metres
const TORQUE = 1.6; // N m when the field pulls exactly sideways on the magnet
const GENERATOR = 0.3; // N m lost per rad/s: a turning magnet pushes back on the coils
const START = -0.78;
/** The track: flat, gentle ramp, first bay, steep ramp, second bay. x and height of each corner. */
const TRACK = [[-1, 0], [-0.55, 0], [-0.17, 0.09], [0.2, 0.09], [0.52, 0.275], [1, 0.275]] as const;
const BAYS = [{ x: 0.03, z: 0.09 }, { x: 0.76, z: 0.275 }] as const;
const HALF = 0.09; // half the length of a bay
const FRONT = -0.062; // y of the motor parts that the viewer sees

const track = TRACK.slice(1).map(([x1, z1], i) => {
  const [x0, z0] = TRACK[i], slope = Math.atan2(z1 - z0, x1 - x0), long = Math.hypot(x1 - x0, z1 - z0) / 2;
  const x = (x0 + x1) / 2 + 0.02 * Math.sin(slope), z = (z0 + z1) / 2 - 0.02 * Math.cos(slope) + 0.04;
  return `<geom type="box" size="${long} .11 .02" pos="${x} 0 ${z}" euler="0 ${-MathUtils.radToDeg(slope)} 0" material="${i % 2 ? 'wood' : 'stone'}"/>`
    + (z1 > 0.05 ? `<geom type="box" size=".02 .09 ${z1 / 2}" pos="${x1 - 0.03} 0 ${z1 / 2}" material="graphite"/>` : '');
}).join('');

export default defineChallenge({
  hook: 'No brushes in here. The electronics must turn the magnetic field.',
  goal: 'Climb to the first green bay and stop. Then climb the steep ramp to the second.',
  why: 'Drones, e-bikes and humanoid joints keep the field a quarter turn ahead of the magnet, many times a second.',
  hints: [
    'The teal arrow is the field. The dark magnet arrow chases it.',
    'Pulling straight ahead of the magnet does nothing. Pull it from the side.',
    'A lead of 90 degrees pulls hardest. Go back to 0 to stop pulling.',
  ],
  simplified: 'One magnet pair instead of many, its pull is a formula, and a guide keeps the robot upright.',
  camera: { from: [0, -2.35, 0.95], look: [0, 0, 0.3] },
  mat: { size: [2.1, 0.9] },
  controls: {
    lead: { type: 'slider', label: 'Field ahead of magnet', min: -180, max: 180, value: 0, step: 5, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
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
        <geom class="ghost" type="box" size=".1 .065 .055" pos="0 0 .245" mass="1" material="shell"/>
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
    const field = viz.arrow('electric', { scale: 0.15 }), magnet = viz.arrow('signal', { scale: 0.11 });
    const twist = viz.twist('torque', { full: TORQUE, radius: 0.16 });
    const gauge = hud.gauge({ label: 'Torque', unit: 'N m', min: -TORQUE, max: TORQUE, digits: 1, color: 'torque' });
    const plot = hud.plot({ label: 'Current in one coil pair', unit: 'A', min: -10, max: 10, seconds: 4, lines: [{ label: 'Coils', color: 'electric' }] });
    const at = new Vector3(), dir = new Vector3(), parked = [hold(0.8), hold(1.2)];
    let turn = 0, angle = 0, pull = 0, stuck = 0, steep = 0;
    return {
      turn: () => turn,
      step(dt) {
        // The electronics know where the magnet is, and keep the field this far ahead of it.
        const lead = MathUtils.degToRad(controls.lead.value);
        angle = wheel.pos + lead;
        pull = TORQUE * Math.sin(lead);
        motor.ctrl = pull - GENERATOR * wheel.vel;
        if (turn === 1 && robot.pos.x > 0.3 && Math.sin(lead) > Math.sin(steep)) steep = lead;
        plot.push(8 * Math.cos(angle));
        const still = Math.abs(robot.vel.x) < 0.012;
        stuck = still && Math.abs(controls.lead.value) > 5 && robot.pos.x > TRACK[0][0] + 0.2 && robot.pos.x < BAYS[1].x - HALF ? stuck + dt : 0;
        if (stuck > 1.2) {
          stuck = -5;
          tell(Math.abs(pull) < 0.6 * TORQUE ? 'Too little sideways pull: most of it goes along the magnet.' : 'Not enough torque for this slope.');
        }
      },
      progress() {
        if (turn === BAYS.length) return 1;
        const inside = Math.abs(robot.pos.x - BAYS[turn].x) < HALF && Math.abs(robot.vel.x) < 0.03;
        const share = parked[turn](inside);
        zones[turn].fill = share;
        if (share === 1) {
          turn++;
          sfx('ding');
          viz.pop('Parked!', robot.pos, 'goal');
          if (turn === 1) tell('Now the steep one. It needs nearly all the torque.');
        }
        return Math.min(1, (turn + (turn < 2 ? share * 0.9 : 0)) / BAYS.length);
      },
      live(n) {
        n.T_max = TORQUE;
        n.a = MathUtils.degToRad(controls.lead.value);
        n.T = TORQUE * Math.sin(n.a);
        n.steep = steep;
      },
      frame() {
        for (let i = 0; i < 6; i++) lightCoil(viz, `coil_${i}`, Math.cos(angle - (i * Math.PI) / 3));
        at.copy(robot.pos).y = FRONT - 0.02;
        magnet.set(at, dir.set(Math.sin(wheel.pos), 0, Math.cos(wheel.pos)));
        at.y -= 0.008;
        field.set(at, dir.set(Math.sin(angle), 0, Math.cos(angle)));
        twist.set(at, dir.set(0, motor.ctrl, 0));
        gauge.set(motor.ctrl);
        zones[1].visible = turn > 0;
        face.mood = turn === 2 ? 'happy' : stuck > 0.4 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const robot = s.sim.body('robot');
    s.say('A small lead: the field pulls mostly along the magnet.');
    yield s.set('lead', 15, 0.8);
    yield s.wait(2.5);
    s.say('More sideways, more torque.');
    yield s.set('lead', 60, 1);
    yield s.until(() => robot.pos.x > BAYS[0].x - 0.09);
    s.say('Lead 0: no torque, it rolls out.');
    yield s.set('lead', 0, 0.2);
    yield s.until(() => s.run.turn() === 1);
    s.say('Steep: a quarter turn ahead pulls hardest.');
    yield s.set('lead', 90, 0.8);
    yield s.until(() => robot.pos.x > BAYS[1].x - 0.09);
    yield s.set('lead', 0, 0.2);
    yield s.wait(3);
  },
});
