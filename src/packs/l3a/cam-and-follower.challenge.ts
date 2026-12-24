import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';
import type { Sim } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';
import { polar, rim } from './l3a-motion-shapes.ts';

const DEG = Math.PI / 180, TAU = 2 * Math.PI;
const ROUND = 0.11, MOST = 0.12; // radius of the uncut cam and the highest lift in metres
const AXLE = 0.27, ROLLER = 0.02, HOME = 0.63; // height of the cam's axle, the roller's radius, height of the robot at rest
const ROBOT = 0.045, SLACK = 0.018, FIRM = 0.004; // half the robot's size, metres to spare above and below it, and how much less the hand gets
const GAP = 0.22, TURN = 0.75; // metres the gates move for a quarter turn; motor speed in rad/s
const PER_RAD = GAP / (90 * DEG), LAP = 4 * GAP; // the gates come round again after each turn of the cam
const STEEP = 0.17, FLAT = 0.1; // metres per radian, as a steeper edge would stop the roller; radians to each side that the hand presses level
const CLIMB = STEEP * TURN; // metres per second that the hand can lift or lower: as fast as an edge can
const GATES = 3, COPIES = 3; // gates for one turn, with a quarter to rest, and how many turns of them stand in the row
const LIFTS = [0.03, 0.045, 0.06, 0.075, 0.09, 0.105] as const, APART = 0.04; // where gates can be, and the least step between neighbours

const POINTS = 120, HALF = 0.022, EDGE = 0.008; // corners of the outline; half the cam's thickness and the radius of its rim in metres
type Outline = [x: number, y: number][];

/** Shapes the outline of an edge, given as a radius in metres every 3 degrees. */
function shape(outline: Outline, edge: Float64Array): void {
  for (let i = 0; i < POINTS; i++) {
    const a = (i * TAU) / POINTS;
    outline[i][0] = edge[i] * Math.cos(a);
    outline[i][1] = edge[i] * Math.sin(a);
  }
}

/**
 * Presses the edge into the shape of the roller, which stands at the angle `at` with its lowest point `r` from the axle.
 * Next to it the edge follows as steeply as a roller can climb, so everything further away stays as it was.
 */
function press(edge: Float64Array, at: number, r: number): void {
  for (let i = 0; i < POINTS; i++) {
    const turn = (i * TAU) / POINTS - at, away = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))), side = r * away;
    const slope = STEEP * Math.max(0, away - FLAT), under = side < ROLLER ? r + ROLLER - Math.sqrt(ROLLER * ROLLER - side * side) : Infinity;
    edge[i] = Math.max(ROUND, r - slope, Math.min(edge[i], r + slope, under));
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

export default defineChallenge({
  hook: 'A wheel with bumps can remember a dance. Teach it one.',
  goal: 'Lead the robot through the gates, then let go: the cam must do it alone.',
  why: 'A cam repeats one exact motion with a single motor and no computer. Engines time their valves this way.',
  hints: ['Hold the robot and move it up or down. Watch the edge of the cam below it.', 'Let go: now the edge lifts the robot. It repeats what you showed it.', 'Only one gate is wrong? Hold the robot just there. The rest of the edge stays.'],
  camera: { from: [-0.3, -1.25, 0.76], look: [0.1, 0, 0.47] },
  mat: { size: [1.1, 0.6] },
  controls: { hand: { type: 'grab', label: 'Lead the robot', bodies: { robot: 'Robot' }, maxForce: 25, plane: 'upright' } },

  mjcf() {
    // Compiled as the biggest disc, because the box that MuJoCo keeps around the cam must hold every shape. The boxes
    // it keeps inside that one (the midphase) would be wrong as soon as the rim moves. `start` cuts the real shape.
    const outline = Array.from({ length: POINTS }, (_, i) => polar(ROUND + MOST, (i * 360) / POINTS)), hole = ROBOT + SLACK, under = AXLE + ROUND + ROLLER - HOME;
    return bench(`
    <option><flag midphase="disable"/></option>
    <default><geom contype="0" conaffinity="0"/>
      <default class="gate"><geom contype="4" conaffinity="4" condim="1" material="mint" mass=".05"/></default></default>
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
        <joint name="lift" type="slide" axis="0 0 1" range="0 ${MOST}" damping="1"/>
        <geom name="roller" type="sphere" size="${ROLLER}" pos="0 0 ${under}" mass=".05" material="graphite" conaffinity="2" condim="1"/>
        <geom type="capsule" size=".008" fromto="0 0 ${under} 0 0 -.04" mass=".05" material="steel"/>
        <geom type="box" size="${ROBOT} .04 ${ROBOT}" mass=".3" material="player" contype="4" conaffinity="4" condim="1"/>
        <geom name="firm" type="box" group="3" size="${ROBOT} .04 ${ROBOT + FIRM}" mass="0" contype="4" conaffinity="4" condim="1"/>
      </body>
      <body name="gates" pos="0 0 ${HOME}">
        <joint name="gates" type="slide" axis="-1 0 0"/>
        ${[-1, 1].map((side) => `<geom type="box" size="${(LAP * COPIES) / 2} .006 .008" pos="${(LAP * COPIES) / 2 - GAP} ${side * 0.05} -.066" material="steel" mass=".05"/>`).join('')}
        ${Array.from({ length: GATES * COPIES }, (_, i) => `<body name="gate${i}" pos="${GAP * ((i % GATES) + 1) + LAP * Math.floor(i / GATES)} 0 0"><joint name="gate${i}" type="slide" axis="0 0 1"/>
          ${[-1, 1].map((side) => `<geom class="gate" type="box" size=".01 .014 .065" pos="0 ${side * 0.034} ${-hole - 0.065}"/>
            <geom class="gate" type="box" size=".01 .004 ${hole}" pos="0 ${side * 0.06} 0"/>`).join('')}
          <geom class="gate" type="box" size=".01 .064 .02" pos="0 0 ${hole + 0.02}"/></body>`).join('')}
      </body>
    </worldbody>
    <equality><joint joint1="gates" joint2="cam" polycoef="0 ${PER_RAD} 0 0 0" solref=".004 1"/></equality>
    <actuator><velocity name="motor" joint="cam" kv="4" forcerange="-3 3"/></actuator>`);
  },

  start({ sim, controls, rng, viz, tell, sfx }) {
    const hand = controls.hand.value, cam = sim.joint('cam'), lift = sim.joint('lift'), slide = sim.joint('gates'), motor = sim.actuator('motor');
    const robot = sim.body('robot'), wheel = sim.body('cam'), first = sim.geom('axle').id + 1, face = viz.face(robot, v(0, -0.041, 0.005), 0.034);
    const gates = Array.from({ length: GATES * COPIES }, (_, i) => ({ body: sim.body(`gate${i}`), joint: sim.joint(`gate${i}`), zone: viz.zone('box', v(0.012, 0.045, ROBOT + SLACK), v(0, 0, HOME)), x: 9 }));
    const meets = sim.rawModel.geom_conaffinity as Int32Array, touches = sim.rawModel.geom_contype as Int32Array, roller = sim.geom('roller').id, firm = sim.geom('firm').id;
    const plate = new Plate(), outline: Outline = Array.from({ length: POINTS }, () => [0, 0]), edge = new Float64Array(POINTS).fill(ROUND);
    const lifts = [0, 0, 0], arrow = viz.twist('velocity', { full: 1, radius: 0.075 }), way = v(0, -0.6, 0), front = v(0, -0.05, AXLE), above = v(-0.25, 0, 0.72), up = v(0, 0, 0.4 * 9.81);
    const mark = viz.label('', 'signal');
    let caught = false, taught = false;
    let alone = 0, stuck = 0, round = 0, moved = -1; // radians without the hand; seconds; dances done; the gate that changes
    do for (let i = 0; i < GATES; i++) lifts[i] = rng.pick(LIFTS);
    while (Math.abs(lifts[0] - lifts[1]) < APART || Math.abs(lifts[1] - lifts[2]) < APART);
    gates.forEach(({ joint }, i) => { joint.pos = lifts[i % GATES]; });
    viz.add(plate.mesh);
    shape(outline, edge);
    moveRim(sim, first, outline);
    /** The angle on the cam that is on top now. */
    const top = () => 90 * DEG - cam.pos;
    return {
      /** Where the next gate wants the robot, and how far away it is. */
      ahead: () => {
        let near = 9, at = 0;
        for (let i = 0; i < gates.length; i++) {
          const { x } = gates[i].body.pos;
          if (x > -0.06 && x < near) {
            near = x;
            at = lifts[i % GATES];
          }
        }
        return { x: near, lift: at };
      },
      round: () => round, alone: () => alone, blocked: () => stuck > 0.3, moved: () => moved,
      step(dt) {
        const held = hand.body !== null;
        hand.target.x = hand.point.x;
        hand.target.y = hand.point.y;
        for (let i = 0; i < gates.length; i++) {
          const { joint } = gates[i], to = lifts[i % GATES] - joint.pos;
          joint.pos += Math.min(0.1 * dt, Math.max(-0.1 * dt, to));
          joint.vel = 0;
          const { x } = gates[i].body.pos;
          if (x < -0.06 && gates[i].x >= -0.06) sfx('tap');
          gates[i].x = x;
        }
        // One turn further everything looks the same, so the row of gates never ends.
        if (cam.pos > 1.5 * TAU) {
          cam.pos -= TAU;
          slide.pos -= LAP;
        }
        // Stopped by a gate, the motor waits until the hand has moved the robot to its place.
        if (stuck > 0.1) caught = true;
        else if (!held || cam.vel > 0.5) caught = false;
        motor.ctrl = caught && held ? TURN * Math.max(0, 1 - Math.abs(lift.vel) / 0.05) : TURN;
        // In the hand the robot does not rest on the edge: it shapes it.
        meets[roller] = held ? 0 : 2;
        meets[firm] = touches[firm] = held ? 4 : 0;
        if (held) {
          robot.push(up);
          lift.vel = Math.min(CLIMB, Math.max(-CLIMB, lift.vel));
          taught = true;
          press(edge, top(), ROUND + Math.max(0, lift.pos));
          shape(outline, edge);
          moveRim(sim, first, outline);
        }
        const stop = cam.vel < 0.15;
        if (stop && !held && stuck >= 0 && stuck + dt > 0.3 && stuck <= 0.3) {
          sfx('thud');
          tell(taught ? 'The edge is wrong here. Hold the robot and show it this gate again.' : 'The edge does not lift it far enough. Hold the robot and lead it.');
        }
        stuck = stop ? stuck + dt : 0;
        alone = held || stuck > 0.3 ? 0 : alone + Math.max(0, cam.vel) * dt;
        if (alone < TAU || round === 2) return;
        round++;
        viz.pop('All alone!', above, 'goal');
        sfx('ding');
        if (round === 2) return;
        alone = 0;
        // Another place for one gate, chosen while it is far away. The rest of the dance stays.
        let far = -1;
        for (let i = 0; i < gates.length; i++) if (gates[i].body.pos.x > 0.3 && (far < 0 || gates[i].body.pos.x < gates[far].body.pos.x)) far = i;
        moved = far % GATES;
        const was = lifts[moved];
        do lifts[moved] = rng.pick(LIFTS);
        while (Math.abs(lifts[moved] - was) < APART);
        tell('One gate moves. Teach the cam only that part again.');
      },
      progress: () => Math.min(1, (round + Math.min(0.95, alone / TAU)) / 2),
      live(n) {
        n.r_0 = ROUND;
        n.h = Math.max(0, lift.pos);
        n.r = ROUND + n.h;
        n.held = Number(hand.body !== null);
      },
      frame() {
        plate.draw(outline);
        plate.mesh.position.copy(wheel.pos);
        plate.mesh.quaternion.copy(wheel.quat);
        let next = -1;
        for (let i = 0; i < gates.length; i++) {
          const { body, zone } = gates[i];
          zone.pos.copy(body.pos);
          zone.fill = body.pos.x < -0.06 ? 1 : 0;
          if (i % GATES === moved && body.pos.x > -0.06 && (next < 0 || body.pos.x < gates[next].body.pos.x)) next = i;
        }
        mark.visible = next >= 0 && round < 2;
        if (mark.visible) mark.at(gates[next].body.pos, 0.12);
        mark.text = 'new place';
        arrow.set(front, way);
        face.mood = round === 2 || alone > 0.5 ? 'happy' : stuck > 0.3 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const lead = function* (seconds: number) {
      for (let t = 0; t < seconds; t += 0.1) {
        const { x, lift } = s.run.ahead();
        // Straight to the next gate, once the last one is behind.
        yield s.drag('hand', 'robot', [0, 0, HOME + (x < 0.2 ? lift : s.sim.joint('lift').pos)], 0.1);
      }
    };
    s.say('The round cam lifts nothing, so the robot bumps into the gate.');
    yield s.until(() => s.run.blocked());
    yield s.wait(0.4);
    s.say('Lead it through one turn. The edge takes the shape you show it.');
    yield* lead(TAU / TURN + 0.4);
    yield s.drop('hand');
    s.say('Hands off: now the edge leads the robot.');
    yield s.until(() => s.run.round() === 1, 25);
    s.say('One gate has moved. Show the cam only that part.');
    yield s.until(() => s.run.blocked(), 20);
    yield* lead(2);
    yield s.drop('hand');
    yield s.until(() => s.run.round() === 2, 40);
    yield s.wait(0.5);
  },
});
