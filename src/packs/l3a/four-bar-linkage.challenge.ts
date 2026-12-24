import { InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, QUANTITY } from '@kit';
import { elbow, GHOST, minus, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';
import type { P2 } from './l3a-linkages-rods.ts';

const HIP = { x: -0.2, z: 0.62 }; // the motor
const CRANK = 0.1, ROD = 0.25; // metres; the coupler goes on for another ROD, down to the foot
const TURN = 2 * Math.PI, SPEED = 5, DEG = Math.PI / 180; // rad/s
const REACH = { x: [0.13, 0.35], z: [-0.16, 0.16] } as const; // where the pin can go, seen from the motor
const DOTS = 72, SAME = 0.026; // m between the pin and the place that draws the green path
const PATHS = 5, START = { x: HIP.x + 0.24, z: HIP.z + 0.1 };

/** Where the foot is for an angle of the crank and a place of the pin: three rods of the same length make a right angle at the pin. */
function footOf(turn: number, at: P2, out: { x: number; z: number }): void {
  const dx = at.x - HIP.x - CRANK * Math.cos(turn), dz = at.z - HIP.z - CRANK * Math.sin(turn), d2 = dx * dx + dz * dz, k = Math.sqrt((4 * ROD * ROD) / d2 - 1);
  out.x = at.x + dz * k;
  out.z = at.z - dx * k;
}

const A = { x: HIP.x + CRANK, z: HIP.z }, B = elbow(A, START, ROD, ROD), AB = minus(B, A);
const FOOT = { x: 2 * AB.x, z: 2 * AB.z };

export default defineChallenge({
  hook: 'One motor turns. One pin decides how the robot steps.',
  goal: 'Drag the yellow pin until the foot walks along the green path. Match five.',
  why: 'Knees, grippers and walking toys use four bars: the lengths set the path, so one motor is enough.',
  hints: ['Drag the pin slowly and watch the blue path. It gets another shape, and it tips.', 'Pin close to the motor: long and flat. Pin far away: short and tall.', 'The path tips the same way as the line from the motor to the pin.'],
  camera: { from: [0, -1.75, 0.78], look: [0, 0, 0.42] },
  mat: { size: [1, 0.7] },
  controls: {
    pin: { type: 'handle', label: 'Pin', at: [START.x, -0.075, START.z], x: [HIP.x + REACH.x[0], HIP.x + REACH.x[1]], z: [HIP.z + REACH.z[0], HIP.z + REACH.z[1]], geoms: ['pin'] },
  },
  mjcf: bench(`${GHOST}
    <worldbody>
      <body name="robot" pos="${HIP.x} .13 ${HIP.z}">
        <geom type="box" size=".1 .06 .09" pos="0 0 .02" material="shell"/>
        <geom type="box" size=".085 .055 .055" pos="0 0 .18" material="sky"/>
        <geom type="cylinder" size=".045 .03" pos="0 -.08 0" euler="90 0 0" material="graphite"/>
      </body>
      <geom type="box" size=".145 .012 .185" pos="${HIP.x + 0.24} .1 ${HIP.z}" material="glass"/>
      <geom type="box" size=".025 .02 .28" pos="${HIP.x} .15 .28" material="iron"/>
      <geom type="box" size=".16 .1 .012" pos="${HIP.x} .17 .012" material="iron"/>
      <body name="crank" pos="${HIP.x} 0 ${HIP.z}">
        <joint name="crank" axis="0 -1 0" damping=".02" armature=".01"/>
        ${rod(ZERO, { x: CRANK, z: 0 }, 0.02, 'brass', 0.05, 0.014)}${pin(ZERO, 0.01, 0.045)}
        <body name="coupler" pos="${CRANK} 0 0">
          <joint axis="0 -1 0" damping=".002"/>
          ${rod(ZERO, FOOT, 0, 'steel', 0.1)}${pin(ZERO, 0.005, 0.03)}
          <geom type="sphere" size=".026" pos="${FOOT.x} 0 ${FOOT.z}" mass=".04" material="rubber"/>
          <site name="mid" pos="${AB.x} 0 ${AB.z}"/><site name="foot" pos="${FOOT.x} 0 ${FOOT.z}"/>
        </body>
      </body>
      <body name="pin" pos="${START.x} 0 ${START.z}" gravcomp="1">
        <joint name="pin_x" type="slide" axis="1 0 0"/><joint name="pin_z" type="slide" axis="0 0 1"/>
        <geom name="pin" type="cylinder" size=".024 .03" pos="0 -.03 0" euler="90 0 0" mass="1" material="player"/>
        ${pin(ZERO, 0.04, 0.05)}
        <body name="rocker">
          <joint axis="0 -1 0" damping=".002"/>
          ${rod(ZERO, minus(B, START), -0.024, 'mint')}${pin(minus(B, START), -0.012, 0.03)}
          <site name="tip" pos="${minus(B, START).x} 0 ${minus(B, START).z}"/>
        </body>
      </body>
    </worldbody>
    <equality><connect site1="mid" site2="tip" solref=".004 1"/></equality>
    <actuator>
      <velocity name="motor" joint="crank" kv="5" forcerange="-12 12"/>
      <position name="pin_x" joint="pin_x" kp="30000" dampratio="1"/>
      <position name="pin_z" joint="pin_z" kp="30000" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const crank = sim.joint('crank'), foot = sim.site('foot'), crankPin = sim.body('coupler'), pin = sim.body('pin');
    const servoX = sim.actuator('pin_x'), servoZ = sim.actuator('pin_z');
    const face = viz.face(sim.body('robot'), v(0, -0.058, 0.18), 0.055);
    const strip = (color: number, size: number) => {
      const mesh = new InstancedMesh(new SphereGeometry(size, 8, 6), new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3 }), DOTS);
      mesh.frustumCulled = false;
      return viz.add(mesh);
    };
    const wanted = strip(QUANTITY.goal, 0.0085), own = strip(QUANTITY.velocity, 0.0055), m = new Matrix4();
    const base = viz.line('signal'), hip = v(HIP.x, -0.09, HIP.z), knob = v(START.x, -0.09, START.z);
    const distance = hud.gauge({ label: 'Motor to pin', unit: 'cm', min: 0, max: 40, color: 'signal' });
    const gaps = [0, 0, 0, 0, 0], tips = [0, 0, 0, 0, 0], want = { x: 0, z: 0 }, spot = { x: 0, z: 0 }; // where the pin was for each path; where the next one needs it
    let matched = 0, since = 0, near = false;
    sim.actuator('motor').ctrl = SPEED;

    /** Lays the whole path of the foot for a place of the pin. */
    const lay = (mesh: InstancedMesh, at: P2, y: number) => {
      for (let i = 0; i < DOTS; i++) {
        footOf((i * TURN) / DOTS, at, spot);
        mesh.setMatrixAt(i, m.makeTranslation(spot.x, y, spot.z));
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    /** Another path, for a pin that stands clearly somewhere else. */
    const deal = () => {
      do {
        const gap = rng.range(0.16, 0.34), tip = rng.range(-26, 26) * DEG;
        want.x = HIP.x + gap * Math.cos(tip);
        want.z = HIP.z + gap * Math.sin(tip);
      } while (Math.hypot(want.x - knob.x, want.z - knob.z) < 0.11);
      lay(wanted, want, 0.045);
    };
    deal();

    return {
      want: () => want,
      matched: () => matched,
      step(dt) {
        const { x, z } = controls.pin.value, reach = 0.4 * dt;
        servoX.ctrl += Math.max(-reach, Math.min(reach, x - START.x - servoX.ctrl));
        servoZ.ctrl += Math.max(-reach, Math.min(reach, z - START.z - servoZ.ctrl));
        knob.x = START.x + servoX.ctrl;
        knob.z = START.z + servoZ.ctrl;
        if (matched === PATHS) return;
        near = Math.hypot(pin.pos.x - want.x, pin.pos.z - want.z) < SAME;
        if (!near) since = crank.pos;
        if (crank.pos - since < TURN) return; // the foot goes round once on the green path
        gaps[matched] = hip.distanceTo(knob);
        tips[matched] = Math.atan2(knob.z - hip.z, knob.x - hip.x);
        matched++;
        sfx('ding');
        viz.pop('Same path!', foot.pos, 'goal');
        since = crank.pos;
        if (matched === PATHS) return;
        deal();
        if (matched === 1) tell('Same motor, same rods. Now the foot needs another path.');
      },
      progress: () => matched === PATHS ? 1 : (matched + 0.95 * Math.max(0, Math.min(1, (crank.pos - since) / TURN))) / PATHS,
      live(n) {
        n.a = crankPin.pos.distanceTo(pin.pos);
        n.b = foot.pos.distanceTo(pin.pos);
        n.c = 2 * ROD;
        n.gap = hip.distanceTo(knob);
        n.tip = Math.atan2(knob.z - hip.z, knob.x - hip.x);
        n.short = Math.min(...gaps);
        n.long = Math.max(...gaps);
        n.low = Math.min(...tips);
        n.high = Math.max(...tips);
      },
      frame() {
        lay(own, knob, 0.03);
        face.mood = near || matched === PATHS ? 'happy' : 'calm';
        base.set(hip, knob);
        distance.set(100 * hip.distanceTo(knob));
      },
    };
  },

  *solution(s) {
    const why = ['Pin further away: a short, tall path. Closer: long and flat.', 'Pin up: the path tips up on the right.', 'First the shape, then the tip.', 'Shape from the distance, tip from the direction.', 'One pin is enough for all of them.'];
    yield s.wait(1.5);
    for (let i = 0; i < PATHS; i++) {
      s.say(why[i]);
      const { x, z } = s.run.want();
      yield s.set('pin', [x, 0, z], 1.8);
      yield s.until(() => s.run.matched() === i + 1);
      yield s.wait(0.6);
    }
  },
});
