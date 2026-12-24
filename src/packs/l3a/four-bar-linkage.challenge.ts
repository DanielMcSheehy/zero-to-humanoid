import { bench, defineChallenge } from '@kit';
import { elbow, GHOST, minus, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';

const HIP = { x: -0.2, z: 0.55 }; // the motor
const CRANK = 0.1, ROD = 0.25; // metres; the coupler goes on for another ROD, down to the foot
const START = { x: 0.11, z: 0.66 }; // the pin that the player moves
const TURN = 2 * Math.PI, SPEED = 5; // rad/s
const RING = 0.036;
/** Points of the foot's curve with the pin 0.20 m right of the motor: level with it, then 0.11 m higher. No pin fits both. */
const STEPS = [
  { text: 'A flat step!', rings: [[-0.139, 0.149], [0, 0.06], [0.139, 0.149]] },
  { text: 'A high step!', rings: [[0.022, 0.205], [0.197, 0.219], [0.377, 0.387]] },
] as const;

const A = { x: HIP.x + CRANK, z: HIP.z }, B = elbow(A, START, ROD, ROD), AB = minus(B, A);
const FOOT = { x: 2 * AB.x, z: 2 * AB.z };

export default defineChallenge({
  hook: 'One motor turns. One pin decides how the robot steps.',
  goal: 'Move the yellow pin until the foot hits all three rings on every turn.',
  why: 'Knees, grippers and walking toys use four bars: the lengths set the path, so one motor is enough.',
  hints: ['Drag the pin slowly and watch the blue curve change.', 'Pin level with the motor: a flat step. Pin higher: the right side kicks up.', 'First 20 cm right of the motor, same height. Then straight up by 11 cm.'],
  camera: { from: [0, -1.75, 0.75], look: [0, 0, 0.38] },
  mat: { size: [1.3, 0.9] },
  controls: {
    pin: { type: 'handle', label: 'Pin', at: [START.x, -0.075, START.z], x: [-0.07, 0.14], z: [0.43, 0.68], geoms: ['pin'] },
  },
  mjcf: bench(`${GHOST}
    <worldbody>
      <body name="robot" pos="${HIP.x} .13 ${HIP.z}">
        <geom type="box" size=".1 .06 .09" pos="0 0 .02" material="shell"/>
        <geom type="box" size=".085 .055 .055" pos="0 0 .18" material="sky"/>
        <geom type="cylinder" size=".045 .03" pos="0 -.08 0" euler="90 0 0" material="graphite"/>
      </body>
      <geom type="box" size=".2 .012 .15" pos="${HIP.x + 0.235} .1 ${HIP.z}" material="glass"/>
      <geom type="box" size=".025 .02 .24" pos="${HIP.x} .15 .23" material="iron"/>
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
      <position name="pin_x" joint="pin_x" kp="8000" dampratio="1"/>
      <position name="pin_z" joint="pin_z" kp="8000" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const crank = sim.joint('crank'), foot = sim.site('foot'), crankPin = sim.body('coupler'), pin = sim.body('pin');
    const servoX = sim.actuator('pin_x'), servoZ = sim.actuator('pin_z');
    const face = viz.face(sim.body('robot'), v(0, -0.058, 0.18), 0.055);
    const trail = viz.trail('velocity', { beads: 62, every: 0.02, size: 0.007 });
    const rings = STEPS[0].rings.map(([x, z]) => viz.zone('ball', v(RING, 0, 0), v(x, 0, z)));
    const base = viz.line('signal'), hip = v(HIP.x, -0.09, HIP.z), knob = v(0, -0.09, 0);
    const distance = hud.gauge({ label: 'Motor to pin', unit: 'cm', min: 0, max: 40, color: 'signal', digits: 1 });
    const last = [-99, -99, -99]; // the crank angle at which the foot was last in each ring
    sim.actuator('motor').ctrl = SPEED;
    const gaps = [0, 0], tips = [0, 0]; // from the motor to the pin when each step was right: metres, and radians above level
    let round = 0, since = 0;

    return {
      round: () => round,
      step(dt) {
        const { x, z } = controls.pin.value, reach = 0.4 * dt;
        servoX.ctrl += Math.max(-reach, Math.min(reach, x - START.x - servoX.ctrl));
        servoZ.ctrl += Math.max(-reach, Math.min(reach, z - START.z - servoZ.ctrl));
        trail.add(foot.pos, dt);
        if (round === STEPS.length) return;
        const angle = crank.pos;
        let all = true;
        for (let i = 0; i < rings.length; i++) {
          if (rings[i].contains(foot.pos)) {
            if (angle - last[i] > 1) sfx('tap', 0.5);
            last[i] = angle;
          }
          if (angle - last[i] > TURN + 0.3) all = false;
        }
        if (!all) since = angle;
        if (angle - since < TURN) return; // every ring, and then all of them once more
        viz.pop(STEPS[round].text, rings[1].pos, 'goal');
        sfx('ding');
        gaps[round] = hip.distanceTo(knob);
        tips[round] = Math.atan2(knob.z - hip.z, knob.x - hip.x);
        round++;
        since = angle;
        last.fill(-99);
        if (round === STEPS.length) return;
        STEPS[round].rings.forEach(([x, z], i) => { rings[i].pos.x = x; rings[i].pos.z = z; });
        tell('Same motor, same rods. Now find the pin for a high step.');
      },
      progress: () => round === STEPS.length ? 1 : (round + 0.95 * Math.max(0, Math.min(1, (crank.pos - since) / TURN))) / STEPS.length,
      live(n) {
        n.a = crankPin.pos.distanceTo(pin.pos);
        n.b = foot.pos.distanceTo(pin.pos);
        n.c = 2 * ROD;
        n.gap = hip.distanceTo(knob);
        n.gap1 = gaps[0];
        n.gap2 = gaps[1];
        n.tip = tips[1] - tips[0];
      },
      frame() {
        let hits = 0;
        for (let i = 0; i < rings.length; i++) {
          const hit = round === STEPS.length || crank.pos - last[i] < TURN + 0.3;
          rings[i].fill = hit ? 1 : 0;
          if (hit) hits++;
        }
        face.mood = hits === 3 ? 'happy' : hits === 0 ? 'worried' : 'calm';
        knob.x = START.x + servoX.ctrl;
        knob.z = START.z + servoZ.ctrl;
        base.set(hip, knob);
        distance.set(100 * hip.distanceTo(knob));
      },
    };
  },

  *solution(s) {
    s.say('The foot traces a curve, but it misses the rings.');
    yield s.wait(2.5);
    s.say('Move one pin, and the whole curve changes shape.');
    yield s.set('pin', [0, 0, 0.55], 2);
    yield s.until(() => s.run.round() === 1);
    s.say('Pin straight up: the same motor now kicks the foot up.');
    yield s.wait(1);
    yield s.set('pin', [0, 0, 0.66], 2);
    yield s.until(() => s.run.round() === 2);
  },
});
