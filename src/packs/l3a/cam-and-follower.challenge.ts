import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';
import type { Sim } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';
import { polar, rim } from './l3a-motion-shapes.ts';

const DEG = Math.PI / 180;
const LEAST = 8, MOST = 22; // centimetres from the axle to the edge that a side can have
const ROUNDS = [8, 9, 10, 11, 12] as const, LIFTS = [3, 4, 5, 6, 7, 8, 9, 10] as const; // of the round part, and for the gates, in centimetres
const APART = 4; // the least difference between both lifts in centimetres
const AXLE = 0.27, ROLLER = 0.02, MIDDLE = 10; // height of the cam's axle and the roller's radius in metres; edge in centimetres under a robot at HOME
const HOME = 0.63, ROBOT = 0.045, SLACK = 0.009; // height of the robot, half its size, and metres to spare above and below it
const GAP = 0.2, TURN = 1.4; // metres the gates move for a quarter turn; motor speed in rad/s
const GATES = [1, 3] as const; // quarter turns until each gate arrives
const PER_RAD = GAP / (90 * DEG), LAP = (GATES[1] * 90 + 30) * DEG;
const NEED = 3; // cams to cut

/** Radius of the cam at an angle, for the edge in centimetres on top, right, below and left: flat for 46 degrees at every side, smooth in between. */
function radius(deg: number, edge: readonly number[]): number {
  const quarter = (((90 - deg) % 360) + 360) % 360 / 90, i = Math.floor(quarter);
  const k = Math.min(1, Math.max(0, (quarter - i - 0.26) / 0.48)), t = k * k * (3 - 2 * k);
  return (edge[i] * (1 - t) + edge[(i + 1) % 4] * t) / 100;
}

const POINTS = 120, HALF = 0.022, EDGE = 0.008; // corners of the outline; half the cam's thickness and the radius of its rim in metres
type Outline = [x: number, y: number][];

/** Cuts the outline to another edge, in place. */
function cut(outline: Outline, edge: readonly number[]): void {
  for (let i = 0; i < POINTS; i++) {
    const deg = (i * 360) / POINTS, r = radius(deg, edge);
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
  ({ type: 'slider', label, min: LEAST, max: MOST, value: MIDDLE, step: 1, unit: 'cm', keys: [down, up] }) as const;

export default defineChallenge({
  hook: 'A wheel with bumps can remember a dance.',
  goal: 'Cut both sides of the cam for the two gates, then turn it. Three cams.',
  why: 'A cam repeats one exact motion with a single motor and no computer. Engines time their valves this way.',
  hints: ['The blue arrow shows the way the cam turns. Which side comes to the top first?', 'The gate says how far the robot must go up. The round part does not lift it.', 'Edge of a side = round part + lift of its gate.'],
  camera: { from: [-0.3, -1.25, 0.76], look: [0.1, 0, 0.47] },
  mat: { size: [1.1, 0.6] },
  controls: {
    left: slider('Left side', 'KeyQ', 'KeyA'),
    right: slider('Right side', 'KeyW', 'KeyD'),
    turn: { type: 'tap', label: 'Turn the cam', key: 'Space' },
  },

  mjcf() {
    // Compiled as the biggest disc, because the box that MuJoCo keeps around the cam must hold every shape. The boxes
    // it keeps inside that one (the midphase) would be wrong as soon as the rim moves. `start` cuts the real shape.
    const outline = Array.from({ length: POINTS }, (_, i) => polar(MOST / 100, (i * 360) / POINTS)), hole = ROBOT + SLACK, under = AXLE + MIDDLE / 100 + ROLLER - HOME;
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
      </body>
      <body name="robot" pos="0 0 ${HOME}">
        <joint name="lift" type="slide" axis="0 0 1" damping="1"/>
        <geom type="sphere" size="${ROLLER}" pos="0 0 ${under}" mass=".05" material="graphite" conaffinity="2" condim="1"/>
        <geom type="capsule" size=".008" fromto="0 0 ${under} 0 0 -.04" mass=".05" material="steel"/>
        <geom type="box" size="${ROBOT} .04 ${ROBOT}" mass=".3" material="shell" contype="4" conaffinity="4"/>
      </body>
      <body name="gates" pos="0 0 ${HOME}">
        <joint name="gates" type="slide" axis="-1 0 0"/>
        ${[-1, 1].map((side) => `<geom type="box" size="${GAP + 0.05} .006 .008" pos="${GAP * 2} ${side * 0.05} -.066" material="steel" mass=".05"/>`).join('')}
        ${GATES.map((quarters, i) => `<body name="gate${i}" pos="${GAP * quarters} 0 0"><joint name="gate${i}" type="slide" axis="0 0 1"/>
          ${[-1, 1].map((side) => `<geom class="gate" type="box" size=".01 .014 .065" pos="0 ${side * 0.034} ${-hole - 0.065}"/>
            <geom class="gate" type="box" size=".01 .004 ${hole}" pos="0 ${side * 0.06} 0"/>`).join('')}
          <geom class="gate" type="box" size=".01 .064 .02" pos="0 0 ${hole + 0.02}"/></body>`).join('')}
      </body>
    </worldbody>
    <equality><joint name="along" joint1="gates" joint2="cam" polycoef="0 ${PER_RAD} 0 0 0" solref=".004 1"/></equality>
    <actuator><velocity name="motor" joint="cam" kv="4" forcerange="-3 3"/></actuator>`);
  },

  start({ sim, controls, rng, viz, tell, sfx }) {
    const { left, right, turn } = controls, cam = sim.joint('cam'), lift = sim.joint('lift'), slide = sim.joint('gates'), motor = sim.actuator('motor'), along = sim.equality('along');
    const robot = sim.body('robot'), wheel = sim.body('cam'), first = sim.geom('axle').id + 1, face = viz.face(robot, v(0, -0.041, 0.005), 0.034);
    const gates = GATES.map((quarters, i) => ({ quarters, body: sim.body(`gate${i}`), joint: sim.joint(`gate${i}`), zone: viz.zone('box', v(0.012, 0.045, ROBOT + SLACK), v(0, 0, HOME)), label: viz.label('', 'goal') }));
    const arrow = viz.twist('velocity', { full: 1, radius: 0.075 }), way = v(0, 0, 0), front = v(0, -0.05, AXLE), above = v(-0.25, 0, 0.7);
    const inside = viz.label('', 'signal'), below = v(0, -0.1, 0.03);
    const plate = new Plate(), outline: Outline = Array.from({ length: POINTS }, () => [0, 0]);
    const edge = [0, 0, 0, 0], lifts = [0, 0]; // centimetres: on top, right, below and left; for both gates
    let round = MIDDLE, spin = rng.next() < 0.5 ? 1 : -1; // the round part in centimetres; 1 turns counter-clockwise
    let done = 0, passed = 0, stuck = 0, rest = 0, fresh = true;
    let phase: 'choose' | 'turn' | 'over' = 'choose';
    viz.add(plate.mesh);
    /** The side that is on top when gate `i` arrives. */
    const side = (i: number) => ((i === 0) === (spin > 0) ? right : left);
    /** Another round part, other gates, and a motor that turns the other way. The sides as they are now never fit. */
    const next = () => {
      const was = round;
      spin = -spin;
      while (round === was) round = rng.pick(ROUNDS);
      do for (let i = 0; i < 2; i++) lifts[i] = rng.pick(LIFTS);
      while (Math.abs(lifts[0] - lifts[1]) < APART || (Math.abs(side(0).value - round - lifts[0]) < 3 && Math.abs(side(1).value - round - lifts[1]) < 3));
      sim.model.eq_data[along.address + 1] = PER_RAD * spin;
      cam.pos = cam.vel = slide.pos = slide.vel = lift.vel = 0;
      lift.pos = (round - MIDDLE) / 100;
      gates.forEach(({ zone, label }, i) => {
        zone.fill = 0;
        label.text = `lift ${lifts[i]} cm`;
      });
      inside.text = `round part ${round} cm`;
      passed = stuck = 0;
      phase = 'choose';
      fresh = true;
    };
    next();
    return {
      ready: () => phase === 'choose', done: () => done, round: () => round, lifts: () => lifts, leftFirst: () => spin < 0,
      step(dt) {
        for (let i = 0; i < 2; i++) {
          gates[i].joint.pos = (round + lifts[i] - MIDDLE) / 100;
          gates[i].joint.vel = 0;
        }
        left.enabled = right.enabled = turn.enabled = phase === 'choose' && done < NEED;
        motor.ctrl = phase === 'turn' ? TURN * spin : 0;
        if (phase === 'choose') {
          if (fresh || edge[1] !== right.value || edge[3] !== left.value) {
            edge[0] = edge[2] = round;
            edge[1] = right.value;
            edge[3] = left.value;
            cut(outline, edge);
            moveRim(sim, first, outline);
            fresh = false;
          }
          if (turn.value && done < NEED) phase = 'turn';
          return;
        }
        if (phase === 'over') {
          rest += dt;
          if (rest > 1.6 && done < NEED) next();
          return;
        }
        const angle = cam.pos * spin;
        if (passed < 2 && angle > (gates[passed].quarters * 90 + 28) * DEG) {
          gates[passed].zone.fill = 1;
          passed++;
          sfx('ding');
        }
        if (angle > LAP) {
          viz.pop('Through!', above, 'goal');
          done++;
          rest = 0;
          phase = 'over';
          return;
        }
        // A gate that hits the robot stalls the motor.
        stuck = passed < 2 && cam.vel * spin < 0.1 ? stuck + dt : 0;
        if (stuck < 0.5) return;
        const on = side(passed);
        tell(`Gate ${passed + 1}: the ${on === left ? 'left' : 'right'} side was on top. ${on.value} − ${round} = ${on.value - round} cm of lift, not ${lifts[passed]}.`);
        sfx('thud');
        done = Math.max(0, done - 1);
        rest = -1;
        phase = 'over';
      },
      progress: () => done / NEED,
      live(n) {
        n.r_0 = round / 100;
        n.h = lift.pos + (MIDDLE - round) / 100;
        n.r = n.r_0 + n.h;
        n.spin = spin;
        n.first = side(0).value;
        n.second = side(1).value;
      },
      frame() {
        plate.draw(outline);
        plate.mesh.position.copy(wheel.pos);
        plate.mesh.quaternion.copy(wheel.quat);
        for (const { body, zone, label } of gates) {
          zone.pos.copy(body.pos);
          label.at(body.pos, 0.12);
        }
        arrow.set(front, way.set(0, -0.6 * spin, 0));
        inside.at(below, 0);
        face.mood = done === NEED || passed === 2 ? 'happy' : stuck > 0.2 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    for (const text of ['The arrow says which side comes to the top first.', 'This cam turns the other way, so the sides swap.', 'A new round part: add each lift to it.']) {
      const before = s.run.done();
      yield s.until(() => s.run.ready() && s.sim.time > 0.1);
      s.say(text);
      yield s.wait(1);
      const [a, b] = s.run.lifts(), round = s.run.round();
      yield s.set('left', round + (s.run.leftFirst() ? a : b), 0.8);
      yield s.set('right', round + (s.run.leftFirst() ? b : a), 0.8);
      yield s.wait(0.6);
      yield s.tap('turn');
      yield s.until(() => s.run.done() > before);
    }
    yield s.wait(0.5);
  },
});
