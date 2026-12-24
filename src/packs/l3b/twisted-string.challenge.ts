import { CylinderGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { Rod, Strands } from './l3b-soft-strands.ts';

const EACH = 2; // light loads to lift, and heavy ones
const LENGTH = 0.6; // m of string, untwisted
const HOOK = 0.31; // height of the hook when the load stands on the floor
const TOP = HOOK + LENGTH;
const BAND = 0.014; // m, how exactly the hook must stop
const MOTOR = 0.26, SPEED = 3 * 2 * Math.PI; // N·m and rad/s, all this motor has
const DRUM = 0.02; // m, radius of the plain drum
const KNOT = 0.85; // sideways over downwards: steeper than this and the strings tie a knot
const STRETCH = 3e4, DAMP = 120; // of the strings, N/m and N·s/m
const LIGHT = 4, EXTRA = 6, AWAY = 0.4; // kg: the robot, and each iron block; where a block waits
/** Radius of one string in metres; the drum winds up a single string. */
const STRING = { drum: 0.003, thick: 0.006, thin: 0.003 } as const;
const G = 9.81, TURN = 2 * Math.PI;

export default defineChallenge({
  hook: 'A motor as weak as two fingers must lift 16 kg.',
  goal: 'Lift four loads into the green band, each before its time is up.',
  why: 'Twisted strings lift like a big gearbox but weigh a few grams, so they fit inside robot fingers.',
  hints: ['The drum stalls. Motor to zero, then tie the strings another way.', 'Thick strings rise fast, but tire the motor. Thin ones are slow, but strong.', 'Each turn lifts more than the last one. Full motor first, then ease off in time.'],
  simplified: 'The twist is a formula: string length from the number of turns. MuJoCo moves the motor, robot and iron.',
  camera: { from: [0, -2.05, 0.95], look: [0, 0, 0.5] },
  mat: { size: [1.4, 0.8] },
  controls: {
    motor: { type: 'slider', label: 'Motor', min: 0, max: 100, value: 0, step: 1, unit: '%', keys: ['ArrowDown', 'ArrowUp'] },
    tie: { type: 'choice', label: 'Tie it as', options: { drum: 'Drum', thick: 'Thick twist', thin: 'Thin twist' }, value: 'drum' },
  },
  mjcf: bench(`
    <default><default class="look"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="look" type="cylinder" size=".011 .53" pos="-.24 0 .53" material="steel"/>
      <geom class="look" type="cylinder" size=".011 .53" pos=".24 0 .53" material="steel"/>
      <geom class="look" type="box" size=".28 .05 .018" pos="0 0 1.07" material="graphite"/>
      <geom class="look" type="box" size=".045 .045 .03" pos="0 0 1.03" material="graphite"/>
      <body name="rotor" pos="0 0 ${TOP + 0.045}">
        <joint name="rotor" axis="0 0 1" armature=".0002"/>
        <geom class="look" type="cylinder" size=".03 .016" pos="0 0 .025" mass=".05" material="brass"/>
        <geom class="look" type="box" size=".016 .006 .008" pos=".036 0 .025" mass=".002" material="player"/>
      </body>
      <body name="load" pos="0 0 .012">
        <joint name="lift" type="slide" axis="0 0 1" damping="6"/>
        <geom name="tray" type="box" size=".21 .1 .01" mass="1" material="wood"/>
        <geom class="look" type="cylinder" size=".02 .03" pos="-.24 0 .02" mass=".05" material="graphite"/>
        <geom class="look" type="cylinder" size=".02 .03" pos=".24 0 .02" mass=".05" material="graphite"/>
        <geom class="look" type="box" size=".24 .012 .008" pos="0 0 0" mass=".05" material="graphite"/>
        <geom type="box" size=".062 .055 .05" pos="0 0 .07" mass="1.6" material="sky"/>
        <geom type="box" size=".07 .06 .05" pos="0 0 .18" mass="1.2" material="shell"/>
        <geom class="look" type="cylinder" size=".007 .025" pos="0 0 .255" mass=".025" material="steel"/>
        <geom class="look" type="cylinder" size=".022 .006" pos="0 0 .284" mass=".025" material="brass"/>
        <site name="hook" pos="0 0 ${HOOK - 0.012}"/>
      </body>
      ${[-1, 1].map((side) => `<body name="iron${side}" pos="${AWAY * side} .1 .05"><freejoint/>
        <geom type="box" size=".045 .06 .05" mass="${EXTRA}" material="iron"/>
        <geom type="cylinder" size=".008 .03" pos="0 0 .052" euler="90 0 0" mass=".001" material="steel"/></body>`).join('')}
    </worldbody>`),
  start({ sim, controls, viz, hud, rng, tell, sfx, hold }) {
    const { motor, tie } = controls;
    const rotor = sim.joint('rotor'), lift = sim.joint('lift'), hook = sim.site('hook'), load = sim.body('load');
    const irons = [sim.body('iron-1'), sim.body('iron1')], seats = [v(-0.13, 0, 0.076), v(0.13, 0, 0.076)], floor = [v(-AWAY, 0.1, 0.051), v(AWAY, 0.1, 0.051)];
    const face = viz.face(load, v(0, -0.062, 0.18), 0.05);
    const zone = viz.zone('box', v(0.1, 0.06, BAND), v(0, 0, HOOK)), clock = viz.label('', 'goal'), beside = v(0.1, 0, 0), weight = viz.label('', 'force'), chest = v(0, -0.12, 0);
    const top = v(0, 0, TOP), chuck = v(0, 0, TOP + 0.055), low = v(0, 0, 0), up = v(0, 0, 0), axis = v(0, 0, 0), spinAt = v(0, 0, TOP + 0.075);
    const twist = new Strands({ strands: [{ way: 1, start: 0 }, { way: 1, start: 0.5 }], color: 0x8a5a3c, segments: 260 });
    const single = new Rod(STRING.drum, 0xdcb98a, 0), rod = new Rod(0.008, 0xb9c1cf);
    viz.add(twist.object);
    viz.add(single.object);
    viz.add(rod.object);
    const drum = viz.add(new Mesh(new CylinderGeometry(DRUM, DRUM, 0.05, 28), new MeshStandardMaterial({ color: 0xb9c1cf, metalness: 0.7, roughness: 0.3 })));
    const pull = viz.arrow('force', { scale: 0.0012, unit: 'N' }), effort = viz.twist('torque', { full: MOTOR, radius: 0.08 });
    const turnsGauge = hud.gauge({ label: 'Twist', unit: 'turns', min: 0, max: 24, digits: 1, color: 'signal' });
    const needGauge = hud.gauge({ label: 'Effort needed', unit: '%', min: 0, max: 150, color: 'torque', goal: [0, 100] });
    const steady = hold(1.2);
    // Light ones go far up in a short time, heavy ones not so far. One way to tie the strings does not do for both.
    const JOBS = { light: { kg: LIGHT, from: 0.082, to: 0.09, time: 5.4 }, heavy: { kg: LIGHT + 2 * EXTRA, from: 0.036, to: 0.046, time: 18 } };
    const done = { light: 0, heavy: 0 }, won = { turns: 0, thin: 0, lift: 0, torque: 0, kg: 0 };
    let kind: keyof typeof JOBS = 'light', kg = LIGHT, height = 0, left = 0, busy = false, started = false, tangled = false;
    const next = () => {
      kind = done.light === EACH ? 'heavy' : done.heavy === EACH ? 'light' : rng.next() < 0.5 ? 'light' : 'heavy';
      const job = JOBS[kind];
      if (kg !== job.kg) sfx('thud');
      kg = job.kg;
      irons.forEach((iron, i) => iron.place(kg > LIGHT ? seats[i] : floor[i]));
      height = rng.range(job.from, job.to);
      zone.pos.z = beside.z = HOOK + height;
      left = job.time;
      weight.text = `${kg} kg`;
      busy = true;
      started = false;
    };
    /** Right or wrong, the load must come down before the next one. */
    const over = () => {
      busy = false;
      held = 0;
    };
    let ctrl = 0, tied: keyof typeof STRING = 'drum', tension = 0, gain = 0, stuck = 0, held = 0, warned = false;

    return {
      lifting: () => busy,
      load: () => ({ kg, height, torque: (r: number) => (kg * G * r * Math.sqrt(LENGTH ** 2 - (LENGTH - height) ** 2)) / (LENGTH - height) }),
      down: () => lift.pos < 0.004 && rotor.pos < 1.5 && ctrl < 0.02,
      done: () => done.light + done.heavy,
      step(dt) {
        ctrl += Math.max(-3 * dt, Math.min(3 * dt, (tangled ? 0 : motor.value / 100) - ctrl));
        const down = lift.pos < 0.004 && rotor.pos < 1.5, r = STRING[tied];
        tie.enabled = down && ctrl < 0.02;
        if (tie.value !== tied) {
          tied = tie.value;
          rotor.pos = rotor.vel = 0;
          sfx('tap');
          return;
        }
        // The rope tied to a turning motor: a drum winds it up, two strings twist into a rope that gets shorter.
        const turn = Math.max(0, rotor.pos), wide = Math.min(turn * r, 0.95 * LENGTH);
        const length = tied === 'drum' ? LENGTH - DRUM * turn : Math.sqrt(LENGTH ** 2 - wide ** 2);
        gain = tied === 'drum' ? DRUM : (wide * r) / length; // metres of lift per radian
        const stretch = LENGTH - length - Math.max(0, lift.pos);
        tension = Math.max(0, STRETCH * stretch + DAMP * (gain * rotor.vel - lift.vel));
        if (stretch < 0) tension = 0;
        up.z = tension;
        load.push(up, hook.pos);
        rotor.push(ctrl * MOTOR - (MOTOR / SPEED) * rotor.vel - tension * gain); // the faster it turns, the less torque is left
        if (ctrl < 0.02 && rotor.pos > 0) rotor.push(-MOTOR * Math.min(1, rotor.pos)); // switched off, it turns back to the start
        if (rotor.pos < 0) rotor.push(-0.5 * rotor.pos - 0.004 * rotor.vel);

        if (tied !== 'drum' && wide / length > KNOT && !tangled) {
          tangled = true;
          viz.pop('Knot!', hook.pos, 'danger');
          sfx('thud', 0.6);
          tell('Too many turns: the strings tied a knot. Motor to zero.');
          over();
        }
        stuck = ctrl > 0.9 && Math.abs(rotor.vel) < 1.5 && lift.pos < height - BAND ? stuck + dt : 0;
        if (stuck > 1 && !warned) {
          warned = true;
          sfx('thud', 0.5);
          tell(tied === 'drum' ? 'Stalled: a drum asks too much of this little motor.' : 'Stalled half way: every turn got harder for the motor.');
        }
        if (ctrl < 0.05) warned = false;
        if (motor.value < 2) tangled = false;

        if (!busy) {
          if (down && ctrl < 0.02) next();
          return;
        }
        started ||= ctrl > 0.02;
        const inside = zone.contains(hook.pos);
        held = steady(inside);
        if (started && !inside) left -= dt;
        if (held >= 1) {
          done[kind]++;
          Object.assign(won, { turns: rotor.pos / TURN, thin: tied === 'thin' ? 1 : 0, lift: lift.pos, torque: tension * gain, kg });
          sfx('ding');
          viz.pop('Lifted!', hook.pos, 'goal');
          if (done.light + done.heavy < 2 * EACH) tell('Good! Now lower it: another load is waiting.');
          over();
        } else if (left < 0) {
          sfx('thud', 0.6);
          tell(tied === 'thin' ? 'Too late: so many turns take their time. Lower it.' : 'Too late. Lower it: another load is waiting.');
          over();
        }
      },
      progress: () => (done.light + done.heavy + 0.9 * held) / (2 * EACH),
      live(n) {
        const twisted = tied !== 'drum', r = STRING[tied], angle = Math.max(0, rotor.pos), left = (w: number) => Math.sqrt(LENGTH ** 2 - Math.min(w, 0.95 * LENGTH) ** 2);
        n.L = LENGTH;
        n.w = twisted ? Math.min(angle * r, 0.95 * LENGTH) : 0;
        n.x = LENGTH - left(n.w);
        n.twisted = twisted ? 1 : 0;
        n.step = left(n.w) - left(n.w + TURN * r);
        n.F = kg * G;
        n.r = DRUM;
        n.T = n.F * n.r;
        Object.assign(n, won);
        return { formula: twisted ? 'string' : 'drum' };
      },
      frame() {
        const isDrum = tied === 'drum', r = STRING[tied];
        zone.visible = clock.visible = busy;
        clock.at(beside).number(Math.max(0, left), 's', 1);
        clock.color = left < 2 ? 'danger' : 'goal';
        weight.at(chest.setZ(load.pos.z + 0.07));
        zone.fill = held;
        face.mood = stuck > 0.5 ? 'worried' : !busy || held > 0 ? 'happy' : 'calm';
        low.z = hook.pos.z;
        twist.object.visible = !isDrum;
        single.object.visible = drum.visible = isDrum;
        rod.set(top, chuck);
        if (isDrum) {
          drum.position.set(-DRUM, 0, TOP + 0.012);
          drum.rotation.y = -rotor.pos;
          single.set(low, top);
        } else twist.set(low, top, r, r * 0.95, Math.max(0, rotor.pos) / TURN);
        pull.set(hook.pos, up);
        axis.z = ctrl * MOTOR;
        effort.set(spinAt, axis);
        turnsGauge.set(isDrum ? 0 : rotor.pos / TURN);
        needGauge.set((kg * G * gain * 100) / MOTOR);
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < 2 * EACH; i++) {
      yield s.until(() => s.run.lifting());
      const { kg, height, torque } = s.run.load(), tie = kg > LIGHT ? 'thin' : 'thick';
      s.say(tie === 'thin' ? 'Heavy: thin strings, many easy turns.' : 'Light, but far up in little time: thick strings, few turns.');
      yield s.set('tie', tie, 0.4);
      yield s.set('motor', 100, 0.3);
      yield s.until(() => s.sim.joint('lift').pos > height - 0.012);
      yield s.set('motor', (100 * torque(STRING[tie])) / MOTOR, 0.15);
      yield s.until(() => s.run.done() > i);
      if (i < 2 * EACH - 1) yield s.set('motor', 0, 0.4);
    }
  },
});
