import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { Digits } from './l2-signals-digits.ts';

const CX = -0.35, CZ = 0.52; // middle of the board
const ROBOT = 0.56; // x of the robot with the numbers
const UNIT = 0.3; // metres drawn for a column of length 1
const FACE = 0.14, DEEP = 0.04; // y of the board's face, depth of its holes
const HALF = 0.33, CELLS = 67; // the board
const REACH = UNIT * 1.35;
/** The key is a letter R made of pegs: x and z in metres from its middle. */
const PEGS = [[-0.12, -0.24], [-0.12, 0.24], [0.06, 0.24], [0.14, 0.13], [0.06, 0.02], [-0.12, 0.02], [0.14, -0.24]] as const;
const BARS = [[0, 5], [5, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6]] as const;
const TURNS = [35, -60, 150]; // degrees, one board angle per round
const RAD = Math.PI / 180;
const tip = (degrees: number) => [CX + UNIT * Math.cos(degrees * RAD), -0.1, CZ + UNIT * Math.sin(degrees * RAD)] as const;

/** Strokes of the letters above the columns, in half letter sizes. */
const LETTERS = [['-1 -1 1 1', '-1 1 1 -1'], ['-1 1 0 0', '1 1 -1 -1'], ['-1 1 1 1', '1 1 -1 -1', '-1 -1 1 -1']];
const letters = LETTERS.flatMap((strokes, i) => strokes.map((stroke) => {
  const [a, b, c, d] = stroke.split(' ').map((n) => Number(n) * 0.017);
  return `<geom type="capsule" size=".005" fromto="${a + (i - 1) * 0.195} -.046 ${b + 0.578} ${c + (i - 1) * 0.195} -.046 ${d + 0.578}" material="${i === 1 ? 'steel' : 'player'}"/>`;
})).join('');

const heights: number[] = [];
for (let row = CELLS - 1; row >= 0; row--) { // MJCF lists the top row first
  for (let col = 0; col < CELLS; col++) {
    const at = (i: number) => ((2 * i) / (CELLS - 1) - 1) * HALF;
    heights.push(PEGS.some(([x, z]) => Math.hypot(at(col) - x, at(row) - z) < 0.039) ? 0 : 1);
  }
}

export default defineChallenge({
  hook: 'Nine numbers can turn a robot. The wrong nine squash it.',
  goal: 'Drag the two yellow tips so that the key fits the board. Three times.',
  why: 'A robot turns every point it sees with such a grid: camera to head, head to body, body to world.',
  hints: [
    'Each yellow arrow is one column of the grid: where the x and z axes end up.',
    'A pure turn keeps both arrows at length 1, with 90° between them.',
    'Turn the arrow of column x as far as the board is turned. Column z is 90° ahead of it.',
  ],
  camera: { from: [0, -2.05, 0.8], look: [0, 0, 0.5] },
  mat: { size: [1.75, 0.9] },
  controls: {
    x: { type: 'handle', label: 'Column x', at: tip(0), x: [CX - REACH, CX + REACH], z: [CZ - REACH, CZ + REACH] },
    z: { type: 'handle', label: 'Column z', at: tip(90), x: [CX - REACH, CX + REACH], z: [CZ - REACH, CZ + REACH] },
    push: { type: 'tap', label: 'Push the key in', key: 'Space' },
  },
  mjcf: bench(`
    <asset><hfield name="board" nrow="${CELLS}" ncol="${CELLS}" size="${HALF} ${HALF} ${DEEP} .012" elevation="${heights.join(' ')}"/></asset>
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="cylinder" size=".035 .06" pos="${CX} ${FACE + DEEP + 0.07} ${CZ}" euler="90 0 0" material="graphite"/>
      <geom type="box" size=".04 .02 ${CZ / 2}" pos="${CX} ${FACE + DEEP + 0.13} ${CZ / 2}" material="steel"/>
      <geom type="box" size=".16 .09 .012" pos="${CX} ${FACE + DEEP + 0.1} .012" material="graphite"/>
      <body name="board" pos="${CX} ${FACE + DEEP} ${CZ}">
        <joint name="board" axis="0 -1 0" armature=".1"/>
        <geom name="board" type="hfield" hfield="board" euler="90 0 0" mass="1" contype="1" conaffinity="1" friction=".2" material="wood"/>
        ${PEGS.map(([x, z]) => `<geom type="cylinder" size=".038 .001" pos="${x} -.003 ${z}" euler="90 0 0" mass=".001" material="graphite"/>`).join('')}
        ${BARS.map(([a, b]) => `<geom type="capsule" size=".005" fromto="${PEGS[a][0]} ${-DEEP} ${PEGS[a][1]} ${PEGS[b][0]} ${-DEEP} ${PEGS[b][1]}" mass=".001" material="card"/>`).join('')}
      </body>
      <body name="key" pos="${CX} 0 ${CZ}" gravcomp="1">
        <joint name="key" type="slide" axis="0 1 0" armature=".3"/>
        <geom type="sphere" size=".014" mass=".1" material="graphite"/>
        ${PEGS.map(([x, z], i) => `<body name="peg_${i}" pos="${x} 0 ${z}" gravcomp="1">
          <joint name="x_${i}" type="slide" axis="1 0 0" armature=".1"/><joint name="z_${i}" type="slide" axis="0 0 1" armature=".1"/>
          <geom type="capsule" size=".018" fromto="0 -.01 0 0 .045 0" mass=".05" contype="1" conaffinity="1" friction=".1" material="sky"/>
        </body>`).join('')}
      </body>
      <body name="robot" pos="${ROBOT} .12 0">
        <geom type="box" size=".31 .045 .225" pos="0 0 .4" material="shell"/>
        ${letters}
        <geom type="box" size=".09 .055 .065" pos="0 0 .72" material="sky"/>
        <geom type="cylinder" size=".025 .03" pos="0 0 .64" material="graphite"/>
        <geom type="box" size=".06 .06 .09" pos="-.15 0 .09" material="graphite"/><geom type="box" size=".06 .06 .09" pos=".15 0 .09" material="graphite"/>
      </body>
    </worldbody>
    <actuator>
      <position name="board" joint="board" kp="60" dampratio="1"/>
      <position name="key" joint="key" kp="250" dampratio="1" forcerange="-15 15"/>
      ${PEGS.map((_, i) => `<position name="x_${i}" joint="x_${i}" kp="250" dampratio="1"/><position name="z_${i}" joint="z_${i}" kp="250" dampratio="1"/>`).join('')}
    </actuator>`),

  start({ sim, controls, viz, tell, sfx }) {
    const board = sim.actuator('board'), boardJoint = sim.joint('board'), key = sim.actuator('key'), keyJoint = sim.joint('key');
    const pegs = PEGS.map(([x, z], i) => ({ x, z, body: sim.body(`peg_${i}`), mx: sim.actuator(`x_${i}`), mz: sim.actuator(`z_${i}`) }));
    const bars = BARS.map(([a, b]) => ({ a: pegs[a].body, b: pegs[b].body, line: viz.line('signal', { width: 0.008 }) }));
    const face = viz.face(sim.body('robot'), v(0, -0.058, 0.72), 0.06);
    const arrows = [viz.arrow('player', { scale: 1 }), viz.arrow('player', { scale: 1 })];
    const tips = [viz.label('', 'goal'), viz.label('', 'goal')], corner = viz.label('', 'goal'), shown = [0, 0];
    const cells = Array.from({ length: 9 }, (_, i) => ({ x: ROBOT + ((i % 3) - 1) * 0.195, z: 0.485 - Math.floor(i / 3) * 0.105 }));
    const grid = viz.add(new Digits(cells, 0.07, 0.056));
    const middle = v(CX, -0.1, CZ), dir = new Vector3(), pop = v(CX, -0.1, CZ + 0.1);
    const m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; // the matrix, row by row
    const fitted = { turn: 0, angle: 90 }; // the columns of the last key that fitted
    let round = 0, pushing = 0, angle = 90, solved = false;

    /** Says what is wrong with the grid, in the order in which it shows. */
    const complain = (): string => {
      const a = Math.hypot(m[0], m[6]), b = Math.hypot(m[2], m[8]);
      if (Math.abs(a - 1) > 0.09 || Math.abs(b - 1) > 0.09) return 'A column that is not 1 long stretches or squeezes the key.';
      if (m[0] * m[8] - m[2] * m[6] < 0) return 'That is a mirror image. Column z must be 90° ahead of column x.';
      if (Math.abs(angle - 90) > 5) return 'Without 90° between the columns, the key leans over.';
      return 'A clean turn, but not as far as the board.';
    };
    return {
      round: () => round,
      ready: () => pushing === 0 && Math.abs(boardJoint.pos - TURNS[Math.min(round, 2)] * RAD) < 0.01 && keyJoint.pos < 0.01,
      step(dt) {
        const { x, z } = controls;
        m[0] = (x.value.x - CX) / UNIT;
        m[6] = (x.value.z - CZ) / UNIT;
        m[2] = (z.value.x - CX) / UNIT;
        m[8] = (z.value.z - CZ) / UNIT;
        angle = ((Math.atan2(m[8], m[2]) - Math.atan2(m[6], m[0])) / RAD + 720) % 360;
        if (angle > 180) angle -= 360;
        for (let i = 0; i < pegs.length; i++) {
          const p = pegs[i];
          p.mx.ctrl = m[0] * p.x + m[2] * p.z - p.x;
          p.mz.ctrl = m[6] * p.x + m[8] * p.z - p.z;
        }
        const goal = TURNS[Math.min(round, 2)] * RAD;
        if (keyJoint.pos < 0.05) board.ctrl += Math.max(-1.5 * dt, Math.min(1.5 * dt, goal - board.ctrl));

        controls.push.enabled = pushing === 0 && round < 3;
        if (controls.push.value && pushing === 0 && round < 3) {
          pushing = 1.1;
          solved = false;
          sfx('whoosh', 0.4);
        }
        if (pushing > 0) {
          pushing -= dt;
          key.ctrl = 0.13;
          if (!solved && keyJoint.pos > FACE - 0.063 + 0.028 && Math.abs(boardJoint.pos - goal) < 0.02) {
            solved = true;
            fitted.turn = Math.atan2(m[6], m[0]);
            fitted.angle = angle;
            pushing = 0.5;
            face.mood = 'happy';
            sfx('ding');
            viz.pop('It fits!', pop, 'goal');
          }
          if (pushing <= 0) {
            pushing = 0;
            if (solved) {
              round++;
              if (round < 3) tell(round === 1 ? 'Now the board turns the other way.' : 'Now almost upside down: some numbers go below zero.');
            } else {
              face.mood = 'dizzy';
              sfx('thud');
              tell(complain());
            }
          }
        } else key.ctrl = round === 3 ? 0.13 : 0;
      },
      progress: () => round / 3,
      live(n) {
        n.a = m[0];
        n.c = m[6];
        n.L = Math.hypot(m[0], m[6]);
        n.other = Math.hypot(m[2], m[8]);
        n.angle = angle;
        n.turn = fitted.turn;
        n.apart = fitted.angle;
      },
      frame() {
        for (let i = 0; i < bars.length; i++) bars[i].line.set(bars[i].a.pos, bars[i].b.pos);
        for (let i = 0; i < 9; i++) grid.show(i, m[i]);
        for (let i = 0; i < 2; i++) {
          const c = 2 * i, long = Math.hypot(m[c], m[c + 6]);
          arrows[i].set(middle, dir.set(m[c] * UNIT, 0, m[c + 6] * UNIT));
          tips[i].at(dir.multiplyScalar(1 + 0.085 / Math.max(0.05, long * UNIT)).add(middle as Vector3));
          tips[i].color = Math.abs(long - 1) < 0.07 ? 'goal' : 'danger';
          if (Math.round(long * 100) === shown[i]) continue;
          shown[i] = Math.round(long * 100);
          tips[i].text = `${i ? 'z' : 'x'}: ${long.toFixed(2)}`;
        }
        corner.number(angle, '°').at(middle, -0.045);
        corner.color = Math.abs(angle - 90) < 5 ? 'goal' : 'danger';
      },
    };
  },

  *solution(s) {
    s.say('Column x first: as far round as the board.');
    yield s.set('x', tip(TURNS[0]), 1.2);
    yield s.tap('push');
    yield s.wait(1.2);
    s.say('The key leans over. Column z must turn along, to keep 90°.');
    yield s.wait(1);
    yield s.set('z', tip(TURNS[0] + 90), 1.2);
    for (let i = 0; i < 3; i++) {
      if (i > 0) {
        s.say(i === 1 ? 'Both columns turn together and stay 1 long.' : 'A big turn: the same rule, now with negative numbers.');
        yield s.until(() => s.run.ready());
        // Along the circle in small moves, so that the key never collapses.
        for (let k = 1; k <= 6; k++) {
          const a = TURNS[i - 1] + ((TURNS[i] - TURNS[i - 1]) * k) / 6;
          yield s.all(s.set('x', tip(a), 0.3), s.set('z', tip(a + 90), 0.3));
        }
      }
      yield s.until(() => s.run.ready());
      yield s.wait(0.5);
      yield s.tap('push');
      yield s.until(() => s.run.round() > i, 4);
    }
  },
});
