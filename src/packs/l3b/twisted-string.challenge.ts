import { CylinderGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { Rod, Strands } from './l3b-soft-strands.ts';

const LENGTH = 0.6; // m of string, untwisted
const HOOK = 0.31; // height of the hook when the load stands on the floor
const TOP = HOOK + LENGTH;
const LIFT = 0.08, BAND = 0.016; // m: how high, and how exactly
const MOTOR = 0.26; // N·m, all this motor has
const DRUM = 0.02; // m, radius of the plain drum
const KNOT = 0.85; // sideways over downwards: steeper than this and the strings tie a knot
const STRETCH = 3e4, DAMP = 120; // of the strings, N/m and N·s/m
const LIGHT = 4, EXTRA = 4; // kg: the robot, and each iron block
/** Radius of one string in metres; the drum winds up a single string. */
const STRING = { drum: 0.003, thick: 0.006, thin: 0.003 } as const;
const G = 9.81, TURN = 2 * Math.PI;

export default defineChallenge({
  hook: 'A motor as weak as two fingers must lift 12 kg.',
  goal: 'Lift the hook to the green band, first alone, then with the iron.',
  why: 'Twisted strings lift like a big gearbox but weigh a few grams, so they fit inside robot fingers.',
  hints: ['The drum stalls. Motor to zero, then tie the strings another way.', 'More twist gives more height, but each turn gets harder for the motor.', 'Thin strings need more turns and less effort. Use them for the iron.'],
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
        <joint name="rotor" axis="0 0 1" armature=".0002" damping=".003"/>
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
      ${[-1, 1].map((side) => `<body name="iron${side}" pos="${0.4 * side} .1 .05"><freejoint/>
        <geom type="box" size=".045 .06 .05" mass="${EXTRA}" material="iron"/>
        <geom type="cylinder" size=".008 .03" pos="0 0 .052" euler="90 0 0" mass=".001" material="steel"/></body>`).join('')}
    </worldbody>`),
  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const { motor, tie } = controls;
    const rotor = sim.joint('rotor'), lift = sim.joint('lift'), hook = sim.site('hook'), load = sim.body('load');
    const irons = [sim.body('iron-1'), sim.body('iron1')], seats = [v(-0.13, 0, 0.076), v(0.13, 0, 0.076)];
    const face = viz.face(load, v(0, -0.062, 0.18), 0.05);
    const zone = viz.zone('box', v(0.1, 0.06, BAND), v(0, 0, HOOK + LIFT));
    const top = v(0, 0, TOP), chuck = v(0, 0, TOP + 0.055), low = v(0, 0, 0), up = v(0, 0, 0), axis = v(0, 0, 0), spinAt = v(0, 0, TOP + 0.075);
    const twist = new Strands({ strands: [{ way: 1, start: 0 }, { way: 1, start: 0.5 }], color: 0x8a5a3c, segments: 260 });
    const single = new Rod(STRING.drum, 0xdcb98a, 0), rod = new Rod(0.008, 0xb9c1cf);
    viz.add(twist.object);
    viz.add(single.object);
    viz.add(rod.object);
    const drum = viz.add(new Mesh(new CylinderGeometry(DRUM, DRUM, 0.05, 28), new MeshStandardMaterial({ color: 0xb9c1cf, metalness: 0.7, roughness: 0.3 })));
    const pull = viz.arrow('force', { scale: 0.0016, unit: 'N' }), effort = viz.twist('torque', { full: MOTOR, radius: 0.08 });
    const turnsGauge = hud.gauge({ label: 'Twist', unit: 'turns', min: 0, max: 24, digits: 1, color: 'signal' });
    const needGauge = hud.gauge({ label: 'Effort needed', unit: '%', min: 0, max: 150, color: 'torque', goal: [0, 100] });
    const first = hold(2), second = hold(2);
    let ctrl = 0, tied: keyof typeof STRING = 'drum', tension = 0, gain = 0, stuck = 0, stage = 0, held = 0, warned = false, knotted = false;

    return {
      stage: () => stage,
      down: () => lift.pos < 0.004 && ctrl < 0.02,
      step(dt) {
        ctrl += Math.max(-3 * dt, Math.min(3 * dt, motor.value / 100 - ctrl));
        const down = lift.pos < 0.004, r = STRING[tied];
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
        rotor.push(ctrl * MOTOR - tension * gain);
        if (rotor.pos < 0) rotor.push(-0.5 * rotor.pos - 0.004 * rotor.vel);

        if (tied !== 'drum' && wide / length > KNOT && !knotted) {
          knotted = true;
          viz.pop('Knot!', hook.pos, 'danger');
          fail('Too many turns: the strings tied a knot. Use less motor.');
        }
        stuck = ctrl > 0.9 && Math.abs(rotor.vel) < 1.5 && lift.pos < LIFT - BAND ? stuck + dt : 0;
        if (stuck > 1 && !warned) {
          warned = true;
          sfx('thud', 0.5);
          tell(tied === 'drum' ? 'Stalled: a drum asks too much of this little motor.' : 'Stalled half way: every turn got harder. Try thinner strings.');
        }
        if (ctrl < 0.05) warned = false;

        if (stage === 1 && down && ctrl < 0.02) {
          for (let i = 0; i < 2; i++) {
            irons[i].place(seats[i]);
            viz.puff(seats[i], undefined, { count: 6 });
          }
          sfx('thud');
          tell('Now with 8 kg of iron.');
          stage = 2;
        }
      },
      progress() {
        const inside = zone.contains(hook.pos);
        if (stage === 0) {
          held = first(inside);
          if (held >= 1) {
            stage = 1;
            sfx('ding');
            tell('Good! Now lower it to load the iron.');
          }
          return 0.45 * held;
        }
        if (stage === 1) return 0.5;
        held = second(inside);
        return held >= 1 ? 1 : 0.5 + 0.49 * held;
      },
      live(n) {
        const twisted = tied !== 'drum', r = STRING[tied], angle = Math.max(0, rotor.pos), left = (w: number) => Math.sqrt(LENGTH ** 2 - Math.min(w, 0.95 * LENGTH) ** 2);
        n.L = LENGTH;
        n.w = twisted ? Math.min(angle * r, 0.95 * LENGTH) : 0;
        n.x = LENGTH - left(n.w);
        n.twisted = twisted ? 1 : 0;
        n.step = left(n.w) - left(n.w + TURN * r);
        n.turns = angle / TURN;
        n.thin = tied === 'thin' ? 1 : 0;
        n.torque = tension * gain;
      },
      frame() {
        const isDrum = tied === 'drum', r = STRING[tied];
        zone.visible = stage !== 1;
        zone.fill = held;
        face.mood = stuck > 0.5 ? 'worried' : lift.pos > LIFT - BAND ? 'happy' : 'calm';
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
        needGauge.set(((stage === 2 ? LIGHT + 2 * EXTRA : LIGHT) * G * gain * 100) / MOTOR);
      },
    };
  },
  *solution(s) {
    s.say('The plain drum: full power, and it stalls.');
    yield s.set('motor', 100, 0.6);
    yield s.wait(1.8);
    yield s.set('motor', 0, 0.4);
    yield s.until(() => s.run.down());
    s.say('Two strings, twisted together, get shorter.');
    yield s.set('tie', 'thick', 0.4);
    yield s.set('motor', 53, 1);
    yield s.until(() => s.run.stage() === 1);
    s.say('Now three times the load.');
    yield s.set('motor', 0, 0.8);
    yield s.until(() => s.run.stage() === 2);
    yield s.wait(0.6);
    s.say('Thinner strings: more turns, less effort for each.');
    yield s.set('tie', 'thin', 0.4);
    yield s.set('motor', 78, 1);
    yield s.wait(8);
  },
});
