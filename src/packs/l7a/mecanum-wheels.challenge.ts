import { bench, defineChallenge, v } from '@kit';
import { SHOW, yawOf } from './l7a-wheels-parts.ts';

const R = 0.04, THIN = 0.008, LONG = Math.sqrt(THIN * 2 * R); // wheel radius, roller radius, half length: together they roll like a round wheel
const ROLLERS = 9, X = 0.085, Y = 0.085, SPEED = 0.22;
const HULL = 0.135, SIDE = 0.108; // half length and half width of the robot
const AISLE = 0.145, BAY = 0.195; // half widths: the aisle is too narrow to turn in
const DEEP = 0.27, TOP = 0.045;
const BAYS = [{ x: 0.02, side: 1 }, { x: 0.52, side: -1 }] as const;
const START = -0.62;

const WHEELS = [
  { name: 'front_left', x: X, y: Y, lean: -1 }, { name: 'front_right', x: X, y: -Y, lean: 1 },
  { name: 'back_left', x: -X, y: Y, lean: 1 }, { name: 'back_right', x: -X, y: -Y, lean: -1 },
] as const;
/** A hub with nine free rollers at 45 degrees. Where a roller meets the floor, it lies along (1, lean). */
const mecanum = ({ name, x, y, lean }: (typeof WHEELS)[number]) => `
  <body name="${name}" pos="${x} ${y} 0"><joint name="${name}" axis="0 1 0" armature=".0001"/>
    <geom type="cylinder" size="${R - 2.3 * THIN} .014" euler="90 0 0" mass=".05" contype="0" conaffinity="0" material="steel"/>
    ${Array.from({ length: ROLLERS }, (_, i) => {
      const a = (2 * Math.PI * i) / ROLLERS, cos = Math.cos(a), sin = Math.sin(a), out = R - THIN;
      return `<body pos="${-out * sin} 0 ${-out * cos}" zaxis="${cos} ${lean} ${-sin}"><joint type="hinge" axis="0 0 1" armature="2e-7" damping="2e-6"/>
        <geom type="ellipsoid" size="${THIN} ${THIN} ${LONG}" mass=".004" conaffinity="0" friction="1 .005 .0001" material="${i % 3 ? 'rubber' : 'mint'}"/></body>`;
    }).join('')}
  </body>`;

const shelf = (x0: number, x1: number, y0: number, y1: number) =>
  `<geom type="box" size="${(x1 - x0) / 2} ${Math.abs(y1 - y0) / 2} ${TOP}" pos="${(x0 + x1) / 2} ${(y0 + y1) / 2} ${TOP}" friction=".1 .005 .0001" priority="1" material="wood"/>`;

export default defineChallenge({
  hook: 'Its wheels only roll forward or backward. Still it can slide sideways.',
  goal: 'Slide into the far bay, then into the near bay. There is no room to turn.',
  why: 'Warehouse and factory robots dock sideways in tight aisles like this. The price: less grip, and rollers that hate rough floors.',
  hints: ['A switch that is off runs its wheel backward. Each wheel drives at 45°: see its arrow.', 'Reverse two wheels so that forward and backward cancel and the sideways parts add up.', 'Reverse front left and back right to go left. Reverse the other two to go right.'],
  camera: { from: [0.02, -1.25, 1.35], look: [0.02, 0.0, 0] },
  mat: { size: [1.9, 1.1] },
  controls: {
    front_left: { type: 'toggle', label: 'Front left', value: true, key: 'KeyQ' },
    front_right: { type: 'toggle', label: 'Front right', value: true, key: 'KeyE' },
    back_left: { type: 'toggle', label: 'Back left', value: true, key: 'KeyA' },
    back_right: { type: 'toggle', label: 'Back right', value: true, key: 'KeyD' },
    go: { type: 'hold', label: 'Go', key: 'Space' },
  },
  mjcf: bench(`${SHOW}
    <worldbody>
      ${shelf(-0.87, -0.85, -AISLE, AISLE)}${shelf(0.85, 0.87, -AISLE, AISLE)}
      ${BAYS.map(({ x, side }) => `
        ${shelf(-0.85, x - BAY, side * AISLE, side * (AISLE + DEEP))}${shelf(x + BAY, 0.85, side * AISLE, side * (AISLE + DEEP))}
        ${shelf(x - BAY, x + BAY, side * (AISLE + DEEP - 0.03), side * (AISLE + DEEP))}`).join('')}
      <body name="robot" pos="${START} 0 ${R}"><freejoint/>
        <geom name="hull" type="box" size="${HULL} ${Y - 0.024} .014" pos="0 0 .022" mass="1.2" conaffinity="0" friction=".1 .005 .0001" priority="1" material="shell"/>
        ${[-1, 1].map((s) => `<geom type="box" size=".012 ${SIDE} .012" pos="${s * (HULL - 0.006)} 0 .02" mass=".05" conaffinity="0" friction=".1 .005 .0001" priority="1" material="graphite"/>`).join('')}
        <geom class="show" type="box" size=".05 .045 .02" pos="-.02 0 .056" material="card"/>
        ${WHEELS.map(mecanum).join('')}
      </body>
    </worldbody>
    <actuator>${WHEELS.map(({ name }) => `<velocity name="${name}" joint="${name}" kv=".2" forcerange="-.3 .3"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, sfx, tell, hold }) {
    const robot = sim.body('robot');
    const wheels = WHEELS.map(({ name, lean }) => ({ lean, body: sim.body(name), motor: sim.actuator(name), ahead: controls[name], arrow: viz.arrow('velocity', { scale: 0.65, width: 0.008 }) }));
    const zones = BAYS.map(({ x, side }) => viz.zone('box', v(0.08, 0.05, 0.04), v(x, side * (AISLE + DEEP - 0.03 - SIDE - 0.01), 0.05)));
    const face = viz.face(robot, v(-0.02, -0.048, 0.056), 0.032), heading = viz.arrow('velocity', { scale: 0.7 });
    const sideways = hud.gauge({ label: 'Sideways speed', unit: 'm/s', min: 0, max: 0.25, digits: 2, color: 'velocity' });
    const meters = zones.map(() => hold(0.7)), at = v(0, 0, 0), move = v(0, 0, 0), way = v(0, 0, 0);
    let round = 0, held = 0, slide = 0, stuck = 0, slid = 0, turned = 0;

    return {
      round: () => round,
      step(dt) {
        const go = controls.go.value;
        for (let i = 0; i < 4; i++) wheels[i].motor.ctrl = go ? ((wheels[i].ahead.value ? 1 : -1) * SPEED) / R : 0;
        const yaw = yawOf(robot.quat), { vel } = robot;
        move.lerp(vel, dt / 0.08); // the rollers rattle while the robot pushes against a wall
        slide = Math.abs(-move.x * Math.sin(yaw) + move.y * Math.cos(yaw));
        if (round === BAYS.length) return;
        slid += slide * dt;
        turned = Math.max(turned, Math.abs(yaw));
        const still = move.length() < 0.03, docked = still && zones[round].contains(robot.pos);
        stuck = go && still && !docked ? stuck + dt : 0;
        if (stuck > 1.2) {
          stuck = -4;
          tell('It gets nowhere. Look which way the four wheel arrows add up.');
        }
        held = meters[round](docked);
        if (held === 1) {
          sfx('ding');
          viz.pop('Docked', at.copy(robot.pos).setZ(0.12), 'goal');
          held = 0;
          if (++round < BAYS.length) tell('Now the other side.');
        }
      },
      progress: () => (round + held * 0.9) / BAYS.length,
      live(n) {
        const [a, b, c, d] = wheels.map(({ ahead }) => (ahead.value ? SPEED : -SPEED));
        n.a = a;
        n.b = b;
        n.s = (a - b) / 2;
        n.back = (d - c) / 2;
        n.slid = slid;
        n.turned = (turned * 180) / Math.PI;
      },
      frame() {
        const p = robot.pos, yaw = yawOf(robot.quat);
        // A free roller passes on only the motion along its own axis: cos 45° of the wheel's speed.
        for (const { arrow, body, ahead, lean } of wheels) {
          const share = (ahead.value ? SPEED : -SPEED) / 2;
          arrow.set(at.copy(body.pos).setZ(0.09), way.set(share * (Math.cos(yaw) - lean * Math.sin(yaw)), share * (Math.sin(yaw) + lean * Math.cos(yaw)), 0));
        }
        heading.set(at.set(p.x, p.y, 0.11), move);
        sideways.set(slide);
        for (let i = 0; i < zones.length; i++) {
          zones[i].visible = i >= round;
          zones[i].fill = i === round ? held : 0;
        }
        face.mood = round === BAYS.length ? 'happy' : stuck > 0.3 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const robot = s.sim.body('robot'), { run } = s;
    s.say('All wheels forward: the sideways parts cancel.');
    yield s.hold('go', () => robot.pos.x > BAYS[0].x - 0.015);
    s.say('Reverse one diagonal: now the forward parts cancel, and it slides left.');
    yield s.set('front_left', false, 0.4);
    yield s.set('back_right', false, 0.4);
    yield s.hold('go', () => robot.pos.y > zoneY - 0.02);
    yield s.until(() => run.round() === 1);
    s.say('The other diagonal slides it right.');
    yield s.set('front_left', true, 0.2);
    yield s.set('back_right', true, 0.2);
    yield s.set('front_right', false, 0.2);
    yield s.set('back_left', false, 0.2);
    yield s.hold('go', () => robot.pos.y < 0.005);
    yield s.set('front_right', true, 0.2);
    yield s.set('back_left', true, 0.2);
    yield s.hold('go', () => robot.pos.x > BAYS[1].x - 0.015);
    yield s.set('front_right', false, 0.2);
    yield s.set('back_left', false, 0.2);
    yield s.hold('go', () => robot.pos.y < 0.02 - zoneY);
    yield s.wait(1.2);
  },
});
const zoneY = AISLE + DEEP - 0.03 - SIDE - 0.01;
