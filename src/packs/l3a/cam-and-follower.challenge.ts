import { bench, defineChallenge, v } from '@kit';
import { plate, polar, rim } from './l3a-motion-shapes.ts';

const DEG = Math.PI / 180;
const ROUND = 0.11, MOST = 12; // radius of the uncut cam in metres, highest bump in centimetres
const AXLE = 0.27, ROLLER = 0.02, HOME = 0.63; // heights of the cam's axle and of the robot at rest
const GAP = 0.24, SLACK = 0.016; // metres from gate to gate, and to spare above and below the robot
const ROBOT = 0.045, TURN = 1.1; // half the robot's size; motor speed in rad/s
/** Lift in centimetres that each gate asks for. The cam turns a quarter from one to the next. */
const GATES = [{ name: 'a', lift: 9 }, { name: 'b', lift: 3 }, { name: 'c', lift: 11 }] as const;
const PER_RAD = GAP / (90 * DEG), LAP = (GATES.length * 90 + 38) * DEG;

/** Radius of the cam at an angle: flat for 46 degrees at every corner, smooth in between. */
function radius(deg: number, bumps: readonly number[]): number {
  const quarter = (((90 - deg) % 360) + 360) % 360 / 90, i = Math.floor(quarter);
  const k = Math.min(1, Math.max(0, (quarter - i - 0.26) / 0.48)), t = k * k * (3 - 2 * k);
  return ROUND + (bumps[i] * (1 - t) + bumps[(i + 1) % 4] * t) / 100;
}

const slider = (label: string, down: string, up: string) =>
  ({ type: 'slider', label, min: 0, max: MOST, value: 0, step: 0.5, unit: 'cm', keys: [down, up], rebuild: true }) as const;

export default defineChallenge({
  hook: 'A wheel with bumps can remember a dance.',
  goal: 'Cut the cam so that it lifts the robot through all three gates.',
  why: 'A cam repeats one exact motion with a single motor and no computer. Engines time their valves this way.',
  hints: ['A round cam lifts nothing. Give each corner a bump.', 'The corner that is on top sets the height. Corner A is for gate A.', 'Bumps: A 9 cm, B 3 cm, C 11 cm.'],
  camera: { from: [-0.38, -1.2, 0.79], look: [0.1, 0, 0.5] },
  mat: { size: [1.1, 0.6] },
  controls: {
    a: slider('Bump A', 'KeyQ', 'KeyA'),
    b: slider('Bump B', 'KeyW', 'KeyD'),
    c: slider('Bump C', 'KeyE', 'KeyF'),
    turn: { type: 'hold', label: 'Turn the cam', key: 'Space' },
  },

  mjcf({ a, b, c }) {
    const bumps = [0, a.value, b.value, c.value];
    const outline = Array.from({ length: 120 }, (_, i) => polar(radius(i * 3, bumps), i * 3));
    return bench(`
    <asset>${plate('cam', outline, 0.022)}</asset>
    <default><geom contype="0" conaffinity="0"/>
      <default class="gate"><geom contype="4" conaffinity="4" material="mint" mass=".05"/></default></default>
    <worldbody>
      <geom type="box" size=".2 .06 .012" pos="0 .1 .012" material="graphite"/>
      <geom type="box" size=".03 .015 .275" pos="0 .1 .275" material="shell"/>
      <geom type="box" size=".03 .055 .012" pos="0 .05 .535" material="graphite"/>
      <body name="cam" pos="0 0 ${AXLE}" euler="90 0 0">
        <joint name="cam" axis="0 0 1" armature=".02" damping=".05"/>
        <geom type="mesh" mesh="cam" mass=".5" material="player"/>
        <geom type="cylinder" size=".022 .09" pos="0 0 -.04" mass=".1" material="graphite"/>
        ${rim(outline, 0.008, 'contype="2" condim="1" solref=".004 1"')}
        ${GATES.map(({ name }, i) => `<site name="${name}" pos="${polar(0.09, -90 * i).join(' ')} .03"/>`).join('')}
      </body>
      <body name="robot" pos="0 0 ${HOME}">
        <joint name="lift" type="slide" axis="0 0 1" damping="1"/>
        <geom type="sphere" size="${ROLLER}" pos="0 0 ${AXLE + ROUND + ROLLER - HOME}" mass=".05" material="graphite" conaffinity="2" condim="1"/>
        <geom type="capsule" size=".008" fromto="0 0 ${AXLE + ROUND + ROLLER - HOME} 0 0 -.04" mass=".05" material="steel"/>
        <geom type="box" size="${ROBOT} .04 ${ROBOT}" mass=".3" material="shell" contype="4" conaffinity="4"/>
      </body>
      <body name="gates" pos="0 0 ${HOME}">
        <joint name="gates" type="slide" axis="-1 0 0"/>
        ${[-1, 1].map((side) => `<geom type="box" size="${GAP + 0.03} .006 .008" pos="${GAP * 2} ${side * 0.05} -.066" material="steel" mass=".05"/>`).join('')}
        ${GATES.map(({ lift }, i) => {
          const low = lift / 100 - ROBOT - SLACK, high = lift / 100 + ROBOT + SLACK, x = GAP * (i + 1);
          return [-1, 1].map((side) => `<geom class="gate" type="box" size=".01 .014 ${(low + 0.07) / 2}" pos="${x} ${side * 0.034} ${(low - 0.07) / 2}"/>
            <geom class="gate" type="box" size=".01 .004 ${(high - low) / 2}" pos="${x} ${side * 0.06} ${(high + low) / 2}"/>`).join('')
            + `<geom class="gate" type="box" size=".01 .064 ${(0.2 - high) / 2}" pos="${x} 0 ${(0.2 + high) / 2}"/>`;
        }).join('')}
      </body>
    </worldbody>
    <equality><joint joint1="gates" joint2="cam" polycoef="0 ${PER_RAD} 0 0 0" solref=".004 1"/></equality>
    <actuator><velocity name="motor" joint="cam" kv="4" forcerange="-3 3"/></actuator>`);
  },

  start({ sim, controls, viz, hud, tell, sfx }) {
    const cam = sim.joint('cam'), lift = sim.joint('lift'), motor = sim.actuator('motor'), robot = sim.body('robot');
    const face = viz.face(robot, v(0, -0.041, 0.005), 0.034);
    // Each gate has its letter; on the cam only the next corner has one, so that its shape stays visible on a phone.
    const names = GATES.map(({ name }) => ({ gate: viz.label(name.toUpperCase(), 'goal'), corner: sim.site(name) }));
    const next = viz.label('', 'player');
    const holes = GATES.map(({ lift: cm }) => viz.zone('box', v(0.012, 0.045, ROBOT + SLACK), v(0, 0, HOME + cm / 100)));
    const plot = hud.plot({ label: 'Lift', unit: 'cm', min: 0, max: 14, seconds: 8, lines: [{ label: 'Lift', color: 'signal' }] });
    const above = v(-0.25, 0, 0.7);
    let passed = 0, stuck = 0;
    return {
      step(dt) {
        const over = cam.pos >= LAP, running = controls.turn.value && !over;
        motor.ctrl = running ? TURN : 0;
        plot.push(lift.pos * 100);
        if (passed < GATES.length && cam.pos > ((passed + 1) * 90 + 28) * DEG) {
          viz.pop('Through!', above, 'goal');
          holes[passed].fill = 1;
          passed++;
          sfx('ding');
        }
        // A gate that hits the robot stalls the motor.
        stuck = running && passed < GATES.length && cam.vel < 0.1 ? stuck + dt : 0;
        if (stuck > 0.5) {
          const gate = GATES[passed], low = lift.pos * 100 < gate.lift;
          tell(`Bump! Too ${low ? 'low' : 'high'}: make bump ${gate.name.toUpperCase()} ${low ? 'bigger' : 'smaller'}.`);
          sfx('thud');
          stuck = -2.5;
        }
      },
      progress: () => Math.min(1, Math.max(0, cam.pos) / LAP),
      frame() {
        for (let i = 0; i < names.length; i++) {
          holes[i].pos.x = GAP * (i + 1) - cam.pos * PER_RAD;
          names[i].gate.at(holes[i].pos, 0.25 - GATES[i].lift / 100);
        }
        const corner = Math.min(passed, GATES.length - 1);
        next.text = names[corner].gate.text;
        next.at(names[corner].corner.pos);
        face.mood = passed === GATES.length ? 'happy' : stuck !== 0 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('A round cam: the robot never rises.');
    yield s.hold('turn', 2.2);
    s.say('Corner A lifts it for the first gate.');
    yield s.set('a', 9);
    yield s.wait(0.8);
    s.say('Less for gate B, most for gate C.');
    yield s.set('b', 3);
    yield s.wait(0.8);
    yield s.set('c', 11);
    yield s.wait(0.8);
    s.say('One turn plays the whole pattern.');
    yield s.hold('turn', () => s.run.progress() >= 1);
    yield s.wait(0.5);
  },
});
