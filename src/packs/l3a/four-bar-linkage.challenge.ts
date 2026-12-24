import { InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, QUANTITY } from '@kit';
import { elbow, GHOST, minus, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';
import type { P2 } from './l3a-linkages-rods.ts';

const HIP = { x: -0.31, z: 0.62 }; // the motor
const CRANK = 0.1, ROD = 0.25; // metres; the coupler goes on for another ROD, down to the foot
const TURN = 2 * Math.PI, SPEED = 3.6, DEG = Math.PI / 180; // rad/s
// The holes for the pin: three distances from the motor, three directions. The distance gives the path its shape, the direction tips it.
const GAPS = [0.16, 0.24, 0.34], TIPS = [-25, 0, 25];
const HOLES = TIPS.flatMap((tip) => GAPS.map((gap) => ({ gap, tip: tip * DEG, x: HIP.x + gap * Math.cos(tip * DEG), z: HIP.z + gap * Math.sin(tip * DEG) })));
const FIRST = 7, START = HOLES[FIRST]; // the middle gap, tipped up
const CARD = { x: 0.3, z: 0.76, scale: 0.62 }; // the wanted path, smaller
const DOTS = 72, SAME = 0.07; // m between the foot and the wanted path, at every angle
const PATHS = 4, LOOK = 1.7; // seconds to compare after a run

/** Where the foot is for an angle of the crank and a place of the pin. */
function footOf(turn: number, at: P2): P2 {
  const a = { x: HIP.x + CRANK * Math.cos(turn), z: HIP.z + CRANK * Math.sin(turn) }, b = elbow(a, at, ROD, ROD);
  return { x: 2 * b.x - a.x, z: 2 * b.z - a.z };
}
const CURVES = HOLES.map((hole) => Array.from({ length: DOTS }, (_, i) => footOf((i * TURN) / DOTS, hole)));

const A = { x: HIP.x + CRANK, z: HIP.z }, B = elbow(A, START, ROD, ROD), AB = minus(B, A);
const FOOT = { x: 2 * AB.x, z: 2 * AB.z };

export default defineChallenge({
  hook: 'One motor turns. One pin decides which path the foot takes.',
  goal: 'Pin a hole, then run: the foot must draw the path on the card. Match four.',
  why: 'Knees, grippers and walking toys use four bars: the lengths set the path, so one motor is enough.',
  hints: ['A path has a shape, and it is tipped or level. Look at both.', 'Pin close to the motor: long and flat. Pin far away: short and tall.', 'The path tips the same way as the line from the motor to the pin.'],
  camera: { from: [0, -1.8, 0.8], look: [0, 0, 0.45] },
  mat: { size: [1.1, 0.7] },
  controls: {
    pin: { type: 'handle', label: 'Pin', at: [START.x, -0.075, START.z], x: [HIP.x + 0.13, HIP.x + 0.35], z: [HIP.z - 0.15, HIP.z + 0.15], geoms: ['pin'], knob: false },
    run: { type: 'tap', label: 'Run', key: 'Space' },
  },
  mjcf: bench(`${GHOST}
    <worldbody>
      <body name="robot" pos="${HIP.x} .13 ${HIP.z}">
        <geom type="box" size=".1 .06 .09" pos="0 0 .02" material="shell"/>
        <geom type="box" size=".085 .055 .055" pos="0 0 .18" material="sky"/>
        <geom type="cylinder" size=".045 .03" pos="0 -.08 0" euler="90 0 0" material="graphite"/>
      </body>
      <geom type="box" size=".145 .012 .185" pos="${HIP.x + 0.24} .1 ${HIP.z}" material="glass"/>
      ${HOLES.map(({ x, z }) => `<geom type="cylinder" size=".017 .004" pos="${x} .085 ${z}" euler="90 0 0" material="iron"/>`).join('')}
      <geom type="box" size=".215 .008 .145" pos="${CARD.x} .06 ${CARD.z}" material="shell"/>
      <geom type="box" size=".012 .012 .32" pos="${CARD.x} .08 .32" material="iron"/>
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
    const motor = sim.actuator('motor'), servoX = sim.actuator('pin_x'), servoZ = sim.actuator('pin_z');
    const face = viz.face(sim.body('robot'), v(0, -0.058, 0.18), 0.055);
    const trail = viz.trail('velocity', { beads: 96, every: 0.02, size: 0.007 });
    const strip = (size: number) => {
      const mesh = new InstancedMesh(new SphereGeometry(size, 8, 6), new MeshStandardMaterial({ color: QUANTITY.goal, emissive: QUANTITY.goal, emissiveIntensity: 0.3 }), DOTS);
      mesh.frustumCulled = false;
      return viz.add(mesh);
    };
    const wanted = strip(0.0055), card = strip(0.0065), m = new Matrix4();
    viz.label('Wanted path', 'goal').at(v(CARD.x, 0, CARD.z + 0.16));
    const base = viz.line('signal'), hip = v(HIP.x, -0.09, HIP.z), knob = v(START.x, -0.09, START.z), middle = v(-0.07, 0, 0.3);
    const distance = hud.gauge({ label: 'Motor to pin', unit: 'cm', min: 0, max: 40, color: 'signal' });
    let hole = FIRST, want = FIRST, matched = 0, runs = 0, phase: 'set' | 'run' | 'look' = 'set';
    let rest = 0, worst = 0, pause = 0;

    /** A new path, never the one that the pin stands for right now. */
    const deal = () => {
      want = (hole + 1 + rng.int(HOLES.length - 1)) % HOLES.length;
      let x = 0, z = 0;
      for (const at of CURVES[want]) { x += at.x / DOTS; z += at.z / DOTS; }
      CURVES[want].forEach((at, i) => {
        wanted.setMatrixAt(i, m.makeTranslation(at.x, 0.04, at.z));
        card.setMatrixAt(i, m.makeTranslation(CARD.x + (at.x - x) * CARD.scale, 0.045, CARD.z + (at.z - z) * CARD.scale));
      });
      wanted.instanceMatrix.needsUpdate = card.instanceMatrix.needsUpdate = true;
    };
    deal();

    return {
      want: () => HOLES[want],
      ready: () => phase === 'set' && Math.hypot(knob.x - HOLES[hole].x, knob.z - HOLES[hole].z) < 0.002,
      matched: () => matched,
      step(dt) {
        // The pin goes to the nearest hole, so the machine is always one of nine.
        const { x, z } = controls.pin.value;
        for (let i = 0; i < HOLES.length && phase === 'set'; i++) if (Math.hypot(HOLES[i].x - x, HOLES[i].z - z) < Math.hypot(HOLES[hole].x - x, HOLES[hole].z - z) - 0.01) hole = i;
        const reach = 0.6 * dt;
        servoX.ctrl += Math.max(-reach, Math.min(reach, HOLES[hole].x - START.x - servoX.ctrl));
        servoZ.ctrl += Math.max(-reach, Math.min(reach, HOLES[hole].z - START.z - servoZ.ctrl));
        knob.x = START.x + servoX.ctrl;
        knob.z = START.z + servoZ.ctrl;
        controls.pin.enabled = controls.run.enabled = phase === 'set' && matched < PATHS;

        if (phase === 'set') {
          motor.ctrl = Math.max(-1, Math.min(1, 6 * (rest - crank.pos)));
          if (!controls.run.value || matched === PATHS || Math.hypot(knob.x - HOLES[hole].x, knob.z - HOLES[hole].z) > 0.002) return;
          phase = 'run';
          runs++;
          rest += TURN;
          worst = 0;
          trail.clear();
          sfx('whoosh', 0.5);
        } else if (phase === 'run') {
          motor.ctrl = Math.min(SPEED, Math.max(0.3, 6 * (rest - crank.pos)));
          trail.add(foot.pos, dt);
          const at = (((crank.pos / TURN) % 1) + 1) % 1 * DOTS, i = Math.floor(at) % DOTS, k = at % 1, a = CURVES[want][i], b = CURVES[want][(i + 1) % DOTS];
          worst = Math.max(worst, Math.hypot(foot.pos.x - a.x - (b.x - a.x) * k, foot.pos.z - a.z - (b.z - a.z) * k));
          if (crank.pos < rest - 0.03) return;
          phase = 'look';
          pause = LOOK;
          if (worst < SAME) {
            matched++;
            sfx('ding');
            viz.pop('Same path!', middle, 'goal');
            return;
          }
          matched = Math.max(0, matched - 1);
          sfx('thud');
          viz.pop('Not the same path', middle, 'danger');
          const shape = HOLES[hole].gap === HOLES[want].gap, tipped = HOLES[hole].tip === HOLES[want].tip;
          tell(shape ? 'Right shape, but tipped another way. Here comes a new card.' : tipped ? 'Tipped right, but another gap makes another shape. A new card.' : 'Another shape, and tipped another way. A new card.');
        } else {
          motor.ctrl = Math.max(-1, Math.min(1, 6 * (rest - crank.pos)));
          if (matched === PATHS || (pause -= dt) > 0) return;
          phase = 'set';
          trail.clear();
          deal();
        }
      },
      progress: () => matched / PATHS,
      live(n) {
        n.a = crankPin.pos.distanceTo(pin.pos);
        n.b = foot.pos.distanceTo(pin.pos);
        n.c = 2 * ROD;
        n.gap = hip.distanceTo(knob);
        n.tip = Math.atan2(knob.z - hip.z, knob.x - hip.x);
        n.runs = runs;
      },
      frame() {
        wanted.visible = phase !== 'set'; // to compare: on the card alone the place would give the hole away
        face.mood = phase === 'look' ? (worst < SAME ? 'happy' : 'worried') : 'calm';
        base.set(hip, knob);
        distance.set(100 * hip.distanceTo(knob));
      },
    };
  },

  *solution(s) {
    const why = ['Two things to read from the card: its shape, and how it is tipped.', 'Close to the motor: long and flat. Far away: short and tall.', 'And the path tips like the line from motor to pin.', 'Shape from the distance, tip from the direction.'];
    for (let i = 0; i < PATHS; i++) {
      s.say(why[i]);
      yield s.wait(1.5);
      const { x, z } = s.run.want();
      yield s.set('pin', [x, 0, z], 1);
      yield s.until(() => s.run.ready());
      yield s.wait(0.4);
      yield s.tap('run');
      yield s.until(() => s.run.matched() === i + 1);
      yield s.until(() => i === PATHS - 1 || s.run.ready());
    }
  },
});
