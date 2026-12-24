import { MathUtils, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { around, lightCoil } from './l3b-electric-parts.ts';

const WHEEL = 0.13; // metres
const TORQUE = 1.6; // N m when the field pulls exactly sideways on the magnets
const GENERATOR = 0.15; // N m lost per rad/s: turning magnets push back on the coils
const RAMP = 1.4; // N m that hold the robot on a ramp: the field may be 29 degrees off
/** The track: a flat start between two equal ramps, and a bay on top of each. x and height of each corner. */
const TOP = 0.16, EDGE = 0.67;
const TRACK = [[-EDGE, TOP], [-0.42, TOP], [-0.17, 0], [0.17, 0], [0.42, TOP], [EDGE, TOP]] as const;
const BAY = 0.55, HALF = 0.1; // x of the bays, and half their length
const FRONT = -0.062; // y of the motor parts that the viewer sees
const CLIMBS = 4;

const track = TRACK.slice(1).map(([x1, z1], i) => {
  const [x0, z0] = TRACK[i], slope = Math.atan2(z1 - z0, x1 - x0), long = Math.hypot(x1 - x0, z1 - z0) / 2;
  const x = (x0 + x1) / 2 + 0.02 * Math.sin(slope), z = (z0 + z1) / 2 - 0.02 * Math.cos(slope) + 0.04;
  return `<geom type="box" size="${long} .11 .02" pos="${x} 0 ${z}" euler="0 ${-MathUtils.radToDeg(slope)} 0" material="${i % 2 ? 'wood' : 'stone'}"/>`;
}).join('');
const wrap = (angle: number) => MathUtils.euclideanModulo(angle + Math.PI, 2 * Math.PI) - Math.PI;

export default defineChallenge({
  hook: 'No brushes in here. The electronics must turn the magnetic field.',
  goal: 'Point the field so that it pulls the robot up to the green bay, four times.',
  why: 'Drones, e-bikes and humanoid joints keep the field a quarter turn ahead of the magnet, many times a second.',
  hints: [
    'The dark arrow shows the magnets. They chase the teal field arrow.',
    'Pulling along the dark arrow does nothing. Only a sideways pull climbs a ramp.',
    'Bay on the right: a quarter turn clockwise from the dark arrow. Left: the other way.',
  ],
  simplified: 'One magnet pair instead of many, its pull is a formula, and a guide keeps the robot upright.',
  camera: { from: [0, -1.8, 0.75], look: [0, 0, 0.29] },
  mat: { size: [1.5, 0.8] },
  controls: {
    field: { type: 'slider', label: 'Direction of the field', min: 0, max: 360, value: 0, step: 5, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Power on', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${track}
      <geom type="box" size=".015 .11 .1" pos="${-EDGE} 0 ${TOP + 0.1}" material="graphite"/>
      <geom type="box" size=".015 .11 .1" pos="${EDGE} 0 ${TOP + 0.1}" material="graphite"/>
      <body name="robot" pos="0 0 ${WHEEL + 0.04}">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="z" type="slide" axis="0 0 1"/>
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
  start({ sim, controls, rng, viz, hud, tell, sfx }) {
    const robot = sim.body('robot'), x = sim.joint('x'), z = sim.joint('z'), wheel = sim.joint('wheel'), motor = sim.actuator('wheel');
    const face = viz.face(robot, v(0, -0.066, 0.25), 0.058);
    const zone = viz.zone('box', v(HALF, 0.11, 0.012), v(BAY, 0, TOP + 0.052));
    const field = viz.arrow('electric', { scale: 0.21, width: 0.014 }), magnet = viz.arrow('signal', { scale: 0.18, width: 0.014 });
    const twist = viz.twist('torque', { full: TORQUE, radius: 0.235 });
    const gauge = hud.gauge({ label: 'Torque', unit: 'N m', min: -TORQUE, max: TORQUE, digits: 1, color: 'torque' });
    const plot = hud.plot({ label: 'Current in one coil pair', unit: 'A', min: -10, max: 10, seconds: 4, lines: [{ label: 'Coils', color: 'electric' }] });
    const at = new Vector3(), dir = new Vector3();
    let climbs = 0, state: 'ready' | 'run' | 'rest' = 'ready', t = 0, slow = 0, side = 1, lead = 0, angle = 0, happy = false;
    let aim = 0; // where the field pulls best
    side = rng.next() < 0.5 ? -1 : 1;

    /** Back to the start, with the magnets at a new angle and the other bay. The field must point far from where it did, and does not hide the arrow of the magnets. */
    const place = () => {
      x.pos = x.vel = z.pos = z.vel = wheel.vel = 0;
      side = -side;
      const old = aim;
      do {
        wheel.pos = MathUtils.degToRad(15 * rng.int(24));
        aim = wheel.pos + (side * Math.PI) / 2;
      } while (Math.abs(wrap(aim - old)) < 1.3 || Math.abs(wrap(wheel.pos - MathUtils.degToRad(controls.field.value))) < 0.5);
      zone.pos.x = side * BAY;
      state = 'ready';
      t = 0;
      controls.field.enabled = controls.go.enabled = true;
    };
    place();
    /** Ends a run that did not reach the bay. */
    const miss = () => {
      const pull = Math.abs(TORQUE * Math.sin(lead));
      climbs = Math.max(0, climbs - 1);
      tell(side * Math.sin(lead) < -0.1 ? 'It pulled the wrong way round.' : `Only ${pull.toFixed(1)} N m went sideways. The ramp needs ${RAMP.toFixed(1)}.`);
      sfx('fail', 0.5);
      rest(false);
    };
    const rest = (won: boolean) => { state = 'rest'; t = 0; happy = won; };
    return {
      ready: () => state === 'ready' && t > 0.5,
      /** Where the field has to point, in degrees. */
      best: () => MathUtils.euclideanModulo(MathUtils.radToDeg(aim), 360),
      step(dt) {
        t += dt;
        const holding = state !== 'run';
        if (state === 'ready') {
          angle = MathUtils.degToRad(controls.field.value);
          if (controls.go.value && climbs < CLIMBS) {
            lead = wrap(angle - wheel.pos);
            state = 'run';
            t = slow = 0;
            controls.field.enabled = controls.go.enabled = false;
            sfx('whoosh', 0.5);
          }
        } else if (state === 'run') {
          // The electronics know where the magnets are, and keep the field this far ahead of them.
          angle = wheel.pos + lead;
          slow = t > 0.6 && Math.abs(x.vel) < 0.02 ? slow + dt : 0;
          if (side * x.pos > BAY - HALF) {
            climbs++;
            viz.pop(`${climbs} of ${CLIMBS}`, robot.pos, 'goal');
            sfx('ding');
            rest(true);
          } else if (slow > 0.6 || t > 6 || side * x.pos < -0.3) miss();
        } else if (t > 1.2 && climbs < CLIMBS) {
          viz.puff(robot.pos, undefined, { count: 8 });
          place();
        }
        if (holding) x.vel = wheel.vel = 0;
        motor.ctrl = state === 'run' ? TORQUE * Math.sin(lead) - GENERATOR * wheel.vel : 0;
        plot.push(state === 'run' ? 8 * Math.cos(angle) : 0);
      },
      progress: () => climbs / CLIMBS,
      live(n) {
        n.T_max = TORQUE;
        n.a = lead;
        n.T = TORQUE * Math.sin(lead);
        n.need = RAMP;
      },
      frame() {
        const on = state === 'run';
        for (let i = 0; i < 6; i++) lightCoil(viz, `coil_${i}`, (on ? 1 : 0.35) * Math.cos(angle - (i * Math.PI) / 3));
        at.copy(robot.pos).y = FRONT - 0.02;
        magnet.set(at, dir.set(Math.sin(wheel.pos), 0, Math.cos(wheel.pos)));
        at.y -= 0.008;
        field.set(at, dir.set(Math.sin(angle), 0, Math.cos(angle)));
        twist.set(at, dir.set(0, motor.ctrl, 0));
        gauge.set(motor.ctrl);
        zone.fill = state === 'rest' && happy ? 1 : 0;
        face.mood = state === 'rest' ? (happy ? 'happy' : 'worried') : 'calm';
      },
    };
  },
  *solution(s) {
    for (const text of ['A quarter turn ahead of the dark arrow, on the side of the bay.', 'The magnets stand elsewhere now, so the field does as well.', 'Always sideways: that is all the torque it has.', 'And a quarter turn the other way.']) {
      yield s.until(() => s.run.ready());
      s.say(text);
      yield s.set('field', s.run.best(), 1);
      yield s.wait(0.5);
      yield s.tap('go');
      yield s.until(() => !s.run.ready());
    }
    yield s.until(() => s.run.progress() === 1);
  },
});
