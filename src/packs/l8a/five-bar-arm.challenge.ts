import { bench, defineChallenge, v } from '@kit';
import { bar, DEG, GHOST, pin, ramp, text } from './l8a-parallel-parts.ts';
import type { Triple } from './l8a-parallel-parts.ts';

const HALF = 0.07, BASE = 0.17; // m: the motors sit at x = -HALF and x = HALF, this high
const CRANK = 0.2, BAR = 0.28;
const START = 65; // degrees that both cranks lean outwards at the start
const NEAR = 0.016; // m, how close the pen must come to each point
const PACE = 1.4, FAST = 5; // rad/s of a crank: by hand, and when the robot repeats the drawing

/** Cranks lean `l` and `r` radians to the right. The hand is where the two long bars meet. */
const elbow = (side: number, lean: number) => ({ x: side * HALF + CRANK * Math.sin(lean), z: BASE + CRANK * Math.cos(lean) });
function hand(l: number, r: number) {
  const a = elbow(-1, l), b = elbow(1, r), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  const up = Math.sqrt(BAR * BAR - (d * d) / 4) / d;
  return { x: (a.x + b.x) / 2 - dz * up, z: (a.z + b.z) / 2 + dx * up };
}
/** Corners as crank angles. Every side of the leaf is one motor turning alone; the line needs both. */
const CORNERS = [[[-START, START], [-START, 5], [-5, 5], [-5, START], [-START, START]], [[-START, START], [-12, 12]]] as const;
const STEPS = [8, 12];
const SHAPES = CORNERS.map((corners, s) => {
  const points = [hand(corners[0][0] * DEG, corners[0][1] * DEG)];
  for (let i = 1; i < corners.length; i++) for (let k = 1; k <= STEPS[s]; k++) {
    const mix = (n: 0 | 1) => (corners[i - 1][n] + ((corners[i][n] - corners[i - 1][n]) * k) / STEPS[s]) * DEG;
    points.push(hand(mix(0), mix(1)));
  }
  return points;
});

const A = elbow(-1, -START * DEG), B = elbow(1, START * DEG), H = hand(-START * DEG, START * DEG);
const ZERO: Triple = [0, 0, 0];
const side = (name: string, s: number, e: { x: number; z: number }, y: number) => `
  <geom class="ghost" type="cylinder" size=".042 .035" pos="${s * HALF} .045 ${BASE}" euler="90 0 0" material="graphite"/>
  <body name="${name}_crank" pos="${s * HALF} 0 ${BASE}" gravcomp="1">
    <joint name="${name}" axis="0 1 0" armature=".004"/>
    ${bar(ZERO, [e.x - s * HALF, 0, e.z - BASE], 0.013, s < 0 ? 'sky' : 'mint', 0.03)}${pin(ZERO, 0.022, 0.018)}
    <body name="${name}_bar" pos="${text([e.x - s * HALF, 0, e.z - BASE])}" gravcomp="1">
      <joint axis="0 1 0" armature=".0004" damping=".001"/>
      ${bar([0, y, 0], [H.x - e.x, y, H.z - e.z], 0.008, 'steel', 0.02)}${pin([0, y / 2, 0], 0.014, 0.024)}
      <site name="${name}_tip" pos="${text([H.x - e.x, 0, H.z - e.z])}"/>
      ${s < 0 ? pin([H.x - e.x, -0.02, H.z - e.z], 0.013, 0.032, 'brass') : ''}
    </body>
  </body>`;

export default defineChallenge({
  hook: 'Two motors, one hand, no motor on the arm itself.',
  goal: 'Turn the two motors to draw the leaf. Then draw the straight line.',
  why: 'Both motors stay on the base, so only thin bars move. That makes a five-bar arm light, stiff and very fast.',
  hints: ['Turn one motor and hold the other: the hand swings around the elbow of the one that rests.', 'Each side of the leaf needs one motor only. Begin with the right motor, to the left.', 'For the line, turn both inwards, equally far. Small steps in turn work too.'],
  simplified: 'The bars are balanced, so they do not sag. The pen does not rub on the board.',
  camera: { from: [0, -1.32, 0.66], look: [0, 0, 0.37] },
  mat: { size: [0.8, 0.5] },
  controls: {
    left: { type: 'slider', label: 'Left motor', min: -80, max: 5, value: -START, step: 0.5, unit: '°', keys: ['KeyA', 'KeyD'] },
    right: { type: 'slider', label: 'Right motor', min: -5, max: 80, value: START, step: 0.5, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`${GHOST}
    <worldbody>
      <geom class="ghost" type="box" size=".3 .01 .19" pos="0 .1 .52" material="shell"/>
      <geom class="ghost" type="box" size=".02 .02 .17" pos="-.2 .125 .17" material="iron"/><geom class="ghost" type="box" size=".02 .02 .17" pos=".2 .125 .17" material="iron"/>
      <body name="robot" pos="0 .06 0">
        <geom class="ghost" type="box" size=".14 .06 .055" pos="0 0 .055" material="shell"/>
        <geom class="ghost" type="box" size=".125 .03 .04" pos="0 .01 .14" material="iron"/>
      </body>
      ${side('left', -1, A, -0.016)}${side('right', 1, B, -0.034)}
    </worldbody>
    <equality><connect site1="left_tip" site2="right_tip" solref=".004 1"/></equality>
    <actuator>
      <position name="left" joint="left" kp="60" dampratio="1" forcerange="-15 15"/>
      <position name="right" joint="right" kp="60" dampratio="1" forcerange="-15 15"/>
    </actuator>`),

  start({ sim, controls, viz, tell, sfx }) {
    const motors = [sim.actuator('left'), sim.actuator('right')], joints = [sim.joint('left'), sim.joint('right')], tip = sim.site('left_tip');
    const base = [sim.body('left_crank'), sim.body('right_crank')];
    const face = viz.face(sim.body('robot'), v(0, -0.062, 0.055), 0.05);
    const trail = viz.trail('velocity', { beads: 110, every: 0.012, size: 0.007 });
    const plan = SHAPES.map((shape) => shape.slice(1).map((p, i) => {
      const line = viz.line('signal', { width: 0.0018, shadow: false });
      line.set(v(shape[i].x, 0.085, shape[i].z), v(p.x, 0.085, p.z));
      return line;
    }));
    const ink = SHAPES.map((shape) => shape.slice(1).map((p, i) => {
      const line = viz.line('goal', { width: 0.005, shadow: false });
      line.set(v(shape[i].x, 0.08, shape[i].z), v(p.x, 0.08, p.z));
      line.visible = false;
      return line;
    }));
    const next = viz.zone('ball', v(NEAR, 0, 0), v(H.x, 0, H.z));
    const angles = [viz.label('', 'signal'), viz.label('', 'signal')], speed = viz.label('', 'velocity'), at = v(0, 0, 0);
    // What the cranks did by hand, as pairs of angles, to repeat it at speed.
    const tape = new Float32Array(2 * 6000);
    let taped = 0, seconds = 0;
    const want = [0, 0]; // radians from the start pose
    let shape = 0, point = 1, play = 0, runs = 0, astray = 0, faster = 1;

    const record = () => {
      if (taped === tape.length || (taped > 0 && Math.abs(want[0] - tape[taped - 2]) + Math.abs(want[1] - tape[taped - 1]) < 0.01)) return;
      tape[taped++] = want[0];
      tape[taped++] = want[1];
    };
    /** Follows the tape at a fixed crank speed. True at its end. */
    const replay = (dt: number): boolean => {
      let left = FAST * dt;
      while (play < taped) {
        const l = tape[play], r = tape[play + 1], far = Math.max(Math.abs(l - want[0]), Math.abs(r - want[1]));
        const k = far > left ? left / far : 1;
        want[0] += (l - want[0]) * k;
        want[1] += (r - want[1]) * k;
        if (far > left) return false;
        left -= far;
        play += 2;
      }
      return true;
    };
    return {
      shape: () => shape,
      step(dt) {
        const hands = shape < SHAPES.length;
        controls.left.enabled = controls.right.enabled = hands;
        if (hands) {
          want[0] = ramp(want[0], (controls.left.value + START) * DEG, PACE * dt);
          want[1] = ramp(want[1], (controls.right.value - START) * DEG, PACE * dt);
          if (taped > 0 || want[0] !== 0 || want[1] !== 0) {
            record();
            seconds += dt;
          }
        } else if (runs < 2) {
          if (replay(dt)) {
            play = 0;
            runs++;
          }
        }
        motors[0].ctrl = want[0];
        motors[1].ctrl = want[1];
        trail.add(tip.pos, dt);
        if (!hands) return;
        const last = SHAPES[shape][point - 1], side = Math.hypot(last.x - next.pos.x, last.z - next.pos.z);
        astray = Math.hypot(tip.pos.x - next.pos.x, tip.pos.z - next.pos.z) > side + 0.03 ? astray + dt : 0;
        if (astray > 0.7) {
          astray = -6;
          sfx('thud', 0.4);
          const right = Math.floor((point - 1) / STEPS[0]) % 2 === 0;
          tell(shape === 0 ? `Off the leaf. Go back to the green ball. This side needs only the ${right ? 'right' : 'left'} motor.` : 'Off the line. Go back to the green ball, then turn both motors a little each.');
        }
        if (!next.contains(tip.pos)) return;
        ink[shape][point - 1].visible = true;
        if (++point === SHAPES[shape].length) {
          sfx('ding');
          viz.pop(shape === 0 ? 'A leaf!' : 'Straight!', tip.pos, 'goal');
          shape++;
          point = 1;
          if (shape === 1) tell('Now a straight line. No single motor can draw that.');
          else {
            faster = (seconds * FAST) / (tapeLength(tape, taped) || 1);
            speed.text = `${Math.round(faster)}x faster`;
            tell('Now the robot repeats your drawing at full speed.');
            sfx('whoosh');
          }
        } else sfx('tap', 0.5);
        if (shape < SHAPES.length) {
          next.pos.x = SHAPES[shape][point].x;
          next.pos.z = SHAPES[shape][point].z;
        }
      },
      progress: () => runs === 2 ? 1 : Math.min(shape, 2) * 0.45 + (shape < 2 ? (0.44 * (point - 1)) / SHAPES[shape].length : 0),
      live(n) {
        n.turns = (Math.abs(joints[1].vel) > 0.05 ? 1 : 0) + (Math.abs(joints[0].vel) > 0.05 ? 2 : 0);
        n.by = seconds;
        n.faster = faster;
        n.kg = base[0].mass + base[1].mass;
      },
      frame() {
        next.visible = shape < SHAPES.length;
        for (let s = 0; s < plan.length; s++) for (const line of plan[s]) line.visible = s === Math.min(shape, 1);
        for (let i = 0; i < 2; i++) {
          at.copy(base[i].pos);
          at.x += i ? 0.12 : -0.12;
          angles[i].number((joints[i].pos / DEG) + (i ? START : -START), '°').at(at);
        }
        speed.visible = shape === SHAPES.length;
        speed.at(at.set(0, 0, 0.75));
        face.mood = shape === SHAPES.length ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Only the right motor: the hand swings around the left elbow.');
    yield s.set('right', 5, 2.5);
    yield s.wait(0.4);
    s.say('Now only the left one: it swings around the right elbow.');
    yield s.set('left', -5, 2.5);
    yield s.wait(0.4);
    yield s.set('right', START, 2.5);
    yield s.wait(0.4);
    yield s.set('left', -START, 2.5);
    yield s.until(() => s.run.shape() === 1);
    yield s.wait(0.8);
    s.say('Both at once, in opposite ways: a straight line.');
    yield s.all(s.set('left', -11, 3), s.set('right', 11, 3));
    yield s.until(() => s.run.shape() === 2);
    s.say('Only thin bars move, so the arm can be very quick.');
    yield s.wait(8);
  },
});

/** Radians that the busier crank turns, over the whole tape. */
function tapeLength(tape: Float32Array, n: number): number {
  let sum = 0;
  for (let i = 2; i < n; i += 2) sum += Math.max(Math.abs(tape[i] - tape[i - 2]), Math.abs(tape[i + 1] - tape[i - 1]));
  return sum;
}
