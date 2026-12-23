import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';
import type { Sim } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';
import { polar, rim } from './l3a-motion-shapes.ts';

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

const POINTS = 120, HALF = 0.022, EDGE = 0.008; // corners of the outline; half the cam's thickness and the radius of its rim in metres
type Outline = [x: number, y: number][];

/** Cuts the outline to other bumps, in place. */
function cut(outline: Outline, bumps: readonly number[]): void {
  for (let i = 0; i < POINTS; i++) {
    const deg = (i * 360) / POINTS, r = radius(deg, bumps);
    outline[i][0] = r * Math.cos(deg * DEG);
    outline[i][1] = r * Math.sin(deg * DEG);
  }
}

/**
 * Moves the capsules of `rim()` to another outline in the running model. Compiling a new model at each step of
 * a slider would make the picture stutter.
 */
function moveRim({ model, rawModel }: Sim, first: number, outline: Outline): void {
  const { geom_pos: pos, geom_quat: quat, geom_size: size } = model, bound = rawModel.geom_rbound as Float64Array;
  for (let i = 0; i < POINTS; i++) {
    const [x0, y0] = outline[(i + POINTS - 1) % POINTS], [x1, y1] = outline[i], g = first + i;
    const k = 1 - EDGE / Math.hypot(x0, y0), l = 1 - EDGE / Math.hypot(x1, y1);
    const dx = (x1 * l - x0 * k) / 2, dy = (y1 * l - y0 * k) / 2, half = Math.hypot(dx, dy);
    pos[3 * g] = x0 * k + dx;
    pos[3 * g + 1] = y0 * k + dy;
    // A quarter turn, from z to the direction of this piece.
    quat[4 * g] = Math.SQRT1_2;
    quat[4 * g + 1] = (-dy / half) * Math.SQRT1_2;
    quat[4 * g + 2] = (dx / half) * Math.SQRT1_2;
    quat[4 * g + 3] = 0;
    size[3 * g + 1] = half;
    bound[g] = half + EDGE;
  }
}

/** The cam as the player sees it. */
class Plate {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  constructor() {
    // Four rings of corners (face and side in front, face and side behind), then the middles of both faces.
    const n = POINTS, index: number[] = [], array = () => new BufferAttribute(new Float32Array(3 * (4 * n + 2)), 3).setUsage(DynamicDrawUsage);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      index.push(4 * n, i, j, 4 * n + 1, 2 * n + j, 2 * n + i, n + i, 3 * n + i, 3 * n + j, n + i, 3 * n + j, n + j);
    }
    this.mesh = new Mesh(new BufferGeometry().setAttribute('position', array()).setAttribute('normal', array()).setIndex(index), new MeshStandardMaterial(MATERIALS.player));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  draw(outline: Outline): void {
    const { position, normal } = this.mesh.geometry.attributes, n = POINTS;
    for (let i = 0; i < n; i++) {
      const [x, y] = outline[i], [x0, y0] = outline[(i + n - 1) % n], [x1, y1] = outline[(i + 1) % n], long = Math.hypot(x1 - x0, y1 - y0);
      for (let half = 0; half < 2; half++) {
        const at = 2 * n * half + i, side = half ? -1 : 1;
        position.setXYZ(at, x, y, side * HALF);
        position.setXYZ(at + n, x, y, side * HALF);
        normal.setXYZ(at, 0, 0, side);
        // Pointing inwards: the side stays in the dark, like that of the other plates in this level, and shows how thick the cam is.
        normal.setXYZ(at + n, (y0 - y1) / long, (x1 - x0) / long, 0);
      }
    }
    for (let half = 0; half < 2; half++) {
      position.setXYZ(4 * n + half, 0, 0, half ? -HALF : HALF);
      normal.setXYZ(4 * n + half, 0, 0, half ? -1 : 1);
    }
    position.needsUpdate = normal.needsUpdate = true;
  }
}

const slider = (label: string, down: string, up: string) =>
  ({ type: 'slider', label, min: 0, max: MOST, value: 0, step: 0.5, unit: 'cm', keys: [down, up] }) as const;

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

  mjcf() {
    // Compiled with the highest bumps, because the box that MuJoCo keeps around the cam must hold every shape. The boxes
    // it keeps inside that one (the midphase) would be wrong as soon as the rim moves. `start` cuts the real shape.
    const outline = Array.from({ length: POINTS }, (_, i) => polar(ROUND + MOST / 100, (i * 360) / POINTS));
    return bench(`
    <option><flag midphase="disable"/></option>
    <default><geom contype="0" conaffinity="0"/>
      <default class="gate"><geom contype="4" conaffinity="4" material="mint" mass=".05"/></default></default>
    <worldbody>
      <geom type="box" size=".2 .06 .012" pos="0 .1 .012" material="graphite"/>
      <geom type="box" size=".03 .015 .275" pos="0 .1 .275" material="shell"/>
      <geom type="box" size=".03 .055 .012" pos="0 .05 .535" material="graphite"/>
      <body name="cam" pos="0 0 ${AXLE}" euler="90 0 0">
        <joint name="cam" axis="0 0 1" armature=".02" damping=".05"/>
        <inertial pos="0 0 0" mass=".6" diaginertia=".003 .003 .005"/>
        <geom name="axle" type="cylinder" size=".022 .09" pos="0 0 -.04" material="graphite"/>
        ${rim(outline, EDGE, 'contype="2" condim="1" solref=".004 1"')}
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
    const { a, b, c } = controls, wheel = sim.body('cam'), gates = sim.joint('gates'), first = sim.geom('axle').id + 1;
    const plate = new Plate(), outline: Outline = Array.from({ length: POINTS }, () => [0, 0]);
    const bumps = [0, 0, 0, 0], drawn = [0, -1, 0, 0], made = [0, -1, 0, 0]; // corners D, A, B, C in centimetres
    viz.add(plate.mesh);
    /** Has a slider moved since `old`? Then notes the new bumps in it and cuts the outline. */
    const changed = (old: number[]) => {
      bumps[1] = a.value;
      bumps[2] = b.value;
      bumps[3] = c.value;
      if (old[1] === bumps[1] && old[2] === bumps[2] && old[3] === bumps[3]) return false;
      for (let i = 0; i < 4; i++) old[i] = bumps[i];
      cut(outline, bumps);
      return true;
    };
    /** A new cam starts from the beginning. */
    const fit = () => {
      moveRim(sim, first, outline);
      for (const joint of [cam, lift, gates]) joint.pos = joint.vel = 0;
      for (const hole of holes) hole.fill = 0;
      passed = stuck = 0;
    };
    let passed = 0, stuck = 0;
    if (changed(made)) fit();
    return {
      step(dt) {
        if (changed(made)) fit();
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
      live(n) {
        n.h = Math.max(0, lift.pos);
        n.r_0 = ROUND;
        n.r = ROUND + n.h;
        n.left = GATES.length - passed;
        n.a = a.value;
        n.b = b.value;
        n.c = c.value;
      },
      frame() {
        if (changed(drawn)) plate.draw(outline);
        plate.mesh.position.copy(wheel.pos);
        plate.mesh.quaternion.copy(wheel.quat);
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
