import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const TOP = 0.17, THICK = 0.01, CELL = 0.005, NEAR = 0.0065;
const FAST = 0.16; // m/s of each motor
const SPOIL = 0.08; // metres of wrong cut that ruin the plate
type Corner = readonly [x: number, y: number];
/** The outlines of the two parts, corner by corner, in metres. */
const PARTS: readonly (readonly Corner[])[] = [
  [[-0.2, -0.08], [-0.08, -0.08], [-0.08, 0.08], [-0.2, 0.08]],
  [[0, -0.08], [0.2, -0.08], [0.2, 0], [0.08, 0], [0.08, 0.08], [0, 0.08]],
];
const CELLS = PARTS.flatMap((corners, part) => corners.flatMap(([x, y], i) => {
  const [toX, toY] = corners[(i + 1) % corners.length], n = Math.round(Math.hypot(toX - x, toY - y) / CELL);
  return Array.from({ length: n }, (_, k) => ({ x: x + ((toX - x) * k) / n, y: y + ((toY - y) * k) / n, part, alongX: toY === y }));
}));
const START = { x: -230, y: -120, z: 60 };
const mm = (n: number) => (n > 0 ? `+${Math.round(n * 1000)}` : `${Math.round(n * 1000)}`);

/** A flat piece of the plate between two corners. */
const sheet = (x0: number, x1: number, y0: number, y1: number, look: string, more = '') =>
  `<geom type="box" size="${((x1 - x0) / 2).toFixed(4)} ${((y1 - y0) / 2).toFixed(4)} ${THICK / 2}" pos="${((x0 + x1) / 2).toFixed(4)} ${((y0 + y1) / 2).toFixed(4)} 0" material="${look}" ${more}/>`;

export default defineChallenge({
  hook: 'Three motors, three straight rails. No angles anywhere.',
  goal: 'Cut along both green outlines, so that the parts drop out.',
  why: 'On rails, hand position = motor positions. Simple and exact, so 3D printers and big cutters use it.',
  hints: [
    'One slider is one rail, and one straight line. Lower z to cut, then move only x or only y.',
    'Finish one side before you move the other slider: both at once cut a slanted line.',
    'Lift z above 30 to cross the clamp. Left part: x from -200 to -80, y from -80 to 80.',
  ],
  simplified: 'The bit cuts without resistance. The rails, the clamp and the falling parts are simulated.',
  camera: { from: [0.48, -0.86, 0.98], look: [0, -0.01, 0.15] },
  mat: { size: [0.9, 0.65] },
  controls: {
    x: { type: 'slider', label: 'x: left - right', min: -240, max: 240, value: START.x, step: 5, unit: 'mm', keys: ['ArrowLeft', 'ArrowRight'] },
    y: { type: 'slider', label: 'y: near - far', min: -130, max: 130, value: START.y, step: 5, unit: 'mm', keys: ['ArrowDown', 'ArrowUp'] },
    z: { type: 'slider', label: 'z: height', min: -10, max: 60, value: START.z, step: 5, unit: 'mm', keys: ['KeyQ', 'KeyE'] },
  },
  mjcf: bench(`<default><default class="machine"><geom contype="2" conaffinity="2"/></default><default class="skin"><geom contype="0" conaffinity="0"/></default></default>
  <worldbody>
    <body pos="0 0 ${TOP - THICK / 2}">
      ${sheet(-0.26, 0.26, -0.15, -0.083, 'steel')}${sheet(-0.26, 0.26, 0.083, 0.15, 'steel')}${sheet(-0.26, -0.203, -0.083, 0.083, 'steel')}
      ${sheet(-0.077, -0.003, -0.083, 0.083, 'steel')}${sheet(0.203, 0.26, -0.083, 0.083, 'steel')}${sheet(0.083, 0.203, 0.003, 0.083, 'steel')}
    </body>
    ${[-0.25, 0.25].flatMap((x) => [-0.14, 0.14].map((y) => `<geom type="box" size=".008 .008 ${(TOP - THICK) / 2}" pos="${x} ${y} ${(TOP - THICK) / 2}" material="graphite"/>`)).join('')}
    <body name="clamp" pos="-.04 0 ${TOP}"><geom class="machine" type="box" size=".014 .06 .011" pos="0 0 .011" material="rose"/><geom class="machine" type="cylinder" size=".01 .004" pos="0 0 .026" material="steel"/></body>
    <body name="part0" pos="0 0 ${TOP - THICK / 2}"><freejoint/>${sheet(-0.197, -0.083, -0.077, 0.077, 'sky', 'mass=".25"')}</body>
    <body name="part1" pos="0 0 ${TOP - THICK / 2}"><freejoint/>${sheet(0.003, 0.197, -0.077, -0.003, 'sky', 'mass=".2"')}${sheet(0.003, 0.077, -0.003, 0.077, 'sky', 'mass=".1"')}</body>
    ${[-0.2, 0.2].map((y) => `<geom type="box" size=".32 .014 .02" pos="0 ${y} .02" material="graphite"/><geom type="cylinder" size=".008 .32" pos="0 ${y} .045" euler="0 90 0" material="steel"/>`).join('')}
    <body name="bridge" pos="0 0 0"><joint name="x" type="slide" axis="1 0 0" range="-.25 .25" limited="true"/>
      <geom class="skin" type="box" size=".017 .02 .16" pos="0 -.2 .21" material="mint" mass="1.5"/><geom class="skin" type="box" size=".026 .02 .16" pos="0 .2 .21" material="mint" mass="1.5"/>
      <geom class="skin" type="box" size=".018 .2 .022" pos="0 0 .36" material="mint" mass="2"/><geom class="skin" type="cylinder" size=".006 .19" pos=".02 0 .37" euler="90 0 0" material="steel" mass=".2"/>
      <body name="carriage"><joint name="y" type="slide" axis="0 1 0" range="-.14 .14" limited="true"/>
        <geom class="skin" type="box" size=".034 .032 .034" pos="0 0 .36" material="shell" mass=".8"/>
        <body name="spindle" gravcomp="1" pos="0 0 ${TOP}"><joint name="z" type="slide" axis="0 0 1" range="-.012 .065" limited="true"/>
          <geom class="skin" type="cylinder" size=".018 .05" pos="0 0 .1" material="graphite" mass=".5"/>
          <geom class="machine" type="cylinder" size=".007 .012" pos="0 0 .04" material="brass" mass=".05"/><geom class="machine" type="cylinder" size=".0028 .015" pos="0 0 .015" material="steel" mass=".02"/><site name="bit"/>
        </body>
      </body>
    </body>
  </worldbody>
  <equality><weld name="hold0" body1="part0"/><weld name="hold1" body1="part1"/></equality>
  <actuator><position name="x" joint="x" kp="9000" kv="450" forcerange="-60 60"/><position name="y" joint="y" kp="6000" kv="220" forcerange="-50 50"/><position name="z" joint="z" kp="6000" kv="140" forcerange="-60 60"/></actuator>`),
  start({ sim, viz, hud, controls, tell, sfx, fail }) {
    const axes = (['x', 'y', 'z'] as const).map((name, i) => ({ control: controls[name], motor: sim.actuator(name), joint: sim.joint(name), start: Object.values(START)[i] / 1000 }));
    for (const { motor, joint, start } of axes) motor.ctrl = joint.pos = start;
    const bit = sim.site('bit'), clamp = sim.body('clamp'), spindle = sim.body('spindle');
    const face = viz.face(sim.body('bridge'), v(0, -0.222, 0.3), 0.028), label = viz.label('', 'signal');
    const parts = PARTS.map((_, i) => ({ body: sim.body(`part${i}`), hold: sim.equality(`hold${i}`), left: CELLS.filter((c) => c.part === i).length, out: false }));
    const wrong = hud.gauge({ label: 'Wrong cut', unit: 'cm', min: 0, max: SPOIL * 100, color: 'danger', digits: 1 }), scratch = viz.trail('danger', { beads: 60, every: 0.03, size: 0.004 });
    // The outline: one small tile per 5 mm, green until it is cut.
    const tiles = viz.add(new InstancedMesh(new BoxGeometry(CELL, CELL, 0.0015), new MeshBasicMaterial(), CELLS.length)), place = new Matrix4();
    const green = new Color(QUANTITY.goal), dark = new Color(0x23283a), cut = CELLS.map(() => false);
    CELLS.forEach(({ x, y }, i) => {
      tiles.setMatrixAt(i, place.makeTranslation(x, y, TOP + 0.0008));
      tiles.setColorAt(i, green);
    });
    tiles.instanceMatrix.needsUpdate = true;
    const at = v(0, 0, 0);
    let done = 0, bad = 0, chips = 0, bumped = -10, text = '', lastX = START.x / 1000, lastY = START.y / 1000, told = -10;
    return {
      step(dt) {
        for (let i = 0; i < 3; i++) {
          const { control, motor } = axes[i], go = control.value / 1000 - motor.ctrl;
          motor.ctrl += Math.max(-FAST * dt, Math.min(FAST * dt, go));
        }
        const { x, y, z } = bit.pos, moved = Math.hypot(x - lastX, y - lastY);
        lastX = x;
        lastY = y;
        if (sim.time - bumped > 5 && sim.touching(spindle, clamp)) {
          bumped = sim.time;
          sfx('thud');
          tell('The clamp is in the way. Lift z above 30 first.');
        }
        if (z > TOP - 0.002 || done === CELLS.length || bad > SPOIL) return;
        let near = 1, fresh = false;
        for (let i = 0; i < CELLS.length; i++) {
          const c = CELLS[i], d = Math.abs(x - c.x) + Math.abs(y - c.y);
          near = Math.min(near, d);
          if (d > NEAR || cut[i]) continue;
          cut[i] = fresh = true;
          done++;
          tiles.setColorAt(i, dark);
          tiles.instanceColor!.needsUpdate = true;
          const part = parts[c.part];
          if (--part.left > 0) continue;
          part.out = true;
          part.hold.active = false;
          sfx('ding');
          viz.pop('It drops!', at.set(x, y, TOP + 0.05), 'goal');
          if (done < CELLS.length) tell('Now the other part. Lift the bit to cross over.');
        }
        if (fresh && ++chips % 6 === 0) viz.puff(at.set(x, y, TOP + 0.004), undefined, { size: 0.007, spread: 0.12 });
        if (near < 0.011 || moved === 0) return;
        // Where a part has dropped out there is nothing left to spoil.
        if (parts[0].out && x > -0.2 && x < -0.08 && Math.abs(y) < 0.08) return;
        if (parts[1].out && x > 0 && x < 0.2 && Math.abs(y) < 0.08 && (x < 0.08 || y < 0)) return;
        bad += moved;
        scratch.add(at.set(x, y, TOP + 0.002), dt);
        if (sim.time - told > 6) {
          told = sim.time;
          tell('Off the line! Lift z, or move one slider at a time.');
        }
        if (bad > SPOIL) fail('Too much wrong cut. Go above a corner first, then lower z and move one slider at a time.');
      },
      progress: () => done / CELLS.length,
      live(n) {
        n.x = axes[0].joint.pos;
        n.y = axes[1].joint.pos;
        n.down = axes[2].joint.pos < -0.002 ? 1 : 0;
        n.runs = (Math.abs(axes[0].joint.vel) > 0.02 ? 1 : 0) + (Math.abs(axes[1].joint.vel) > 0.02 ? 2 : 0);
        n.bad = bad;
      },
      frame() {
        const { pos } = bit, next = `x ${mm(axes[0].joint.pos)}  y ${mm(axes[1].joint.pos)}  z ${mm(axes[2].joint.pos)}`;
        if (next !== text) label.text = text = next;
        label.at(at.set(pos.x, pos.y, 0.4), 0.05);
        wrong.set(bad * 100);
        face.mood = sim.time - bumped < 2 ? 'dizzy' : done === CELLS.length ? 'happy' : pos.z < TOP && bad > 0.02 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const joint = { x: s.sim.joint('x'), y: s.sim.joint('y'), z: s.sim.joint('z') };
    const go = function* (axis: 'x' | 'y' | 'z', value: number) {
      const to = Math.round(value * 1000);
      yield s.set(axis, to, (Math.abs(to - joint[axis].pos * 1000) / 1000 / FAST) * 1.05);
      yield s.until(() => Math.abs(joint[axis].pos - to / 1000) < 0.0012);
    };
    for (const [i, corners] of PARTS.entries()) {
      s.say(i === 0 ? 'First above a corner: x, then y. Then z goes down.' : 'Lift over the clamp to the next corner.');
      yield* go('z', 0.045);
      yield* go('x', corners[0][0]);
      yield* go('y', corners[0][1]);
      yield* go('z', -0.01);
      s.say(i === 0 ? 'One motor, one straight line.' : 'Six sides, still only x and y in turn.');
      for (let k = 1; k <= corners.length; k++) {
        const [x, y] = corners[k % corners.length], [fromX] = corners[k - 1];
        yield* x === fromX ? go('y', y) : go('x', x);
      }
    }
    yield s.wait(0.5);
  },
});
