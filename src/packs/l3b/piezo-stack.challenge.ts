import { Color, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { softBox } from '../../viz/shapes.ts';

const UM = 0.005; // metres in the scene for one real micrometre: motion is drawn 5000 times larger
const STROKE = 15, VOLTS = 150; // micrometres of growth at full voltage
const TARGET = 52, WINDOW = 1.2, DEEP = 4; // micrometres
const REAR = -0.42, GAP = 0.2, NEEDLE = 0.29; // m: start of the rear block, distance to the front block, needle
const TIP = REAR + GAP + NEEDLE, RAIL = 0.2;
const CELL = TIP + TARGET * UM; // x of the middle of the cell
const PLATES = 14, GRIP = 200; // plates in the stack; N a closed clamp holds
const SLIDE = 0.4; // N of friction in an open clamp

const block = (name: string, x: number, inside: string) => `
  <body name="${name}" pos="${x} 0 ${RAIL}">
    <joint name="${name}" type="slide" axis="1 0 0" damping="14" frictionloss="${SLIDE}"/>
    <geom type="box" size=".034 .05 .012" pos="0 0 .062" mass=".3" material="graphite"/>
    <geom type="box" size=".034 .008 .036" pos="0 .046 .03" mass=".1" material="graphite"/>
    ${inside}
    <body name="${name}_jaw" pos="0 0 .038">
      <joint name="${name}_jaw" type="slide" axis="0 0 1" damping="1"/>
      <geom name="${name}_jaw" type="box" size=".026 .034 .008" mass=".02" material="steel"/>
    </body>
  </body>`;

export default defineChallenge({
  hook: 'This crystal grows by a fifth of a hair. The cell is much farther.',
  goal: 'Walk the needle into the green heart of the cell. Do not stab through it.',
  why: 'Piezo stacks focus microscopes and place chips: tiny steps, huge force, no wobble.',
  hints: ['Voltage makes the stack longer, by 15 micrometres at most.', 'Then clamp the front and drop the voltage: the back follows. Repeat.', 'After three full steps, clamp the back and add voltage slowly: about 100 V.'],
  simplified: 'Motion and the cell are drawn 5000 times larger than the machine, and growth simply follows voltage.',
  camera: { from: [0, -1.55, 0.72], look: [0, 0, 0.22] },
  mat: { size: [1.25, 0.7] },
  controls: {
    volts: { type: 'slider', label: 'Voltage', min: 0, max: VOLTS, value: 0, step: 1, unit: 'V', keys: ['ArrowLeft', 'ArrowRight'] },
    clamp: { type: 'toggle', label: 'Clamp front, free back', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="box" size=".36 .02 .014" pos="-.21 0 ${RAIL + 0.012}" material="steel"/>
      <geom type="box" size=".016 .03 .1" pos="-.55 0 .1" material="graphite"/>
      <geom type="box" size=".016 .03 .1" pos=".13 .03 .1" material="graphite"/>
      ${block('rear', REAR, '<geom type="box" size=".05 .045 .042" pos="0 .01 .118" mass=".1" material="shell"/>')}
      ${block('front', REAR + GAP, `<geom type="cylinder" size=".012 .05" pos=".08 0 .1" euler="0 90 0" mass=".02" material="brass"/>
        <geom type="box" size=".034 .02 .03" pos="0 0 .095" mass=".05" material="graphite"/>
        <geom type="capsule" size=".004" fromto=".12 0 .1 ${NEEDLE - 0.004} 0 .1" mass=".01" material="steel"/><site name="tip" pos="${NEEDLE} 0 .1"/>`)}
      <geom type="cylinder" size=".09 .006" pos="${CELL} 0 .2" material="glass"/>
      <geom type="cylinder" size=".012 .097" pos="${CELL} 0 .097" material="graphite"/>
      <geom type="ellipsoid" size=".075 .075 .07" pos="${CELL} 0 ${RAIL + 0.1}" rgba=".91 .71 .72 .4"/>
      <geom type="sphere" size=".027" pos="${CELL} .012 ${RAIL + 0.1}" rgba=".91 .55 .6 .45"/>
    </worldbody>
    <tendon><fixed name="stack"><joint joint="front" coef="1"/><joint joint="rear" coef="-1"/></fixed></tendon>
    <actuator>
      <position name="stack" tendon="stack" kp="9000" kv="90"/>
      <position name="rear_jaw" joint="rear_jaw" kp="60" kv="1"/><position name="front_jaw" joint="front_jaw" kp="60" kv="1"/>
    </actuator>`),
  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const { volts, clamp } = controls;
    const stack = sim.actuator('stack'), growth = sim.tendon('stack'), tip = sim.site('tip');
    const clamps = ['rear', 'front'].map((name) => ({ name, joint: sim.joint(name), body: sim.body(name), jaw: sim.actuator(`${name}_jaw`), closed: 0 }));
    const [rear, front] = clamps, dof = clamps.map((c) => sim.model.jnt_dofadr[c.joint.id]);
    const face = viz.face(rear.body, v(0, -0.037, 0.12), 0.036);
    const zone = viz.zone('box', v(WINDOW * UM, 0.02, 0.026), v(CELL, 0, RAIL + 0.1)), steady = hold(1.5);
    const place = hud.gauge({ label: 'Needle', unit: 'µm', min: 0, max: 60, digits: 1, color: 'signal', goal: [TARGET - WINDOW, TARGET + WINDOW] });
    const longer = hud.gauge({ label: 'Growth', unit: 'µm', min: 0, max: 20, digits: 1, color: 'signal' });
    const ruler = viz.line('signal', { width: 0.003 }), from = v(TIP, -0.03, RAIL + 0.17), to = v(TIP, -0.03, RAIL + 0.17);
    const moved = viz.label('', 'signal'), closed = viz.label('Clamped', 'electric');

    // The stack: thin ceramic plates between electrodes. Every plate grows a little.
    const plates = viz.add(new InstancedMesh(softBox(0.5, 0.5, 0.5), new MeshStandardMaterial({ roughness: 0.35 }), PLATES));
    const matrix = new Matrix4(), color = new Color(), calm = new Color(0xdfe6ee), dark = new Color(0xa8c8e8), live = new Color(QUANTITY.electric);
    plates.castShadow = true;
    plates.frustumCulled = false;
    let applied = 0, pinned = 0, strides = 0, before = false, start = 0, told = 0, held = 0, backwards = false, over = false;

    return {
      grown: () => growth.length / UM,
      moved: () => (tip.pos.x - TIP) / UM,
      step(dt) {
        applied += Math.max(-400 * dt, Math.min(400 * dt, volts.value - applied));
        stack.ctrl = (applied / VOLTS) * STROKE * UM;
        // One clamp closes before the other opens, so something always holds the rail.
        for (let i = 0; i < 2; i++) {
          const c = clamps[i], want = (i === 1) === clamp.value;
          c.closed = Math.min(1, Math.max(0, c.closed + (want ? dt / 0.04 : -dt / 0.08)));
          c.jaw.ctrl = c.closed > 0.3 ? -0.004 : 0.006;
          sim.model.dof_frictionloss[dof[i]] = c.closed > 0.3 ? GRIP : SLIDE;
        }
        if (clamp.value !== before) {
          before = clamp.value;
          sfx('tap');
          const now = rear.joint.pos / UM;
          if (!before) {
            if (now - start > 2 && ++strides === 1) tell('One step done. The back caught up, and the needle stayed ahead.');
            start = now;
          }
        }
        const x = (tip.pos.x - TIP) / UM;
        pinned = !clamp.value && applied > VOLTS - 1 ? pinned + dt : 0;
        if (pinned > 0.8 && x < TARGET - DEEP && told === 0) {
          told = 1;
          tell('That is all it grows: 15 micrometres. Clamp the front before you let go.');
        }
        if (!backwards && x < -5) {
          backwards = true;
          tell('Backwards! Clamp the front while the stack shrinks, not while it grows.');
        }
        if (rear.joint.pos / UM < -25) fail('It walked off the rail. Clamp the front only while the stack shrinks.');
        if (x > TARGET + DEEP && !over) {
          over = true;
          viz.pop('Pop!', tip.pos, 'danger');
          fail('Stabbed right through. Add the last voltage slowly.');
        }
      },
      progress() {
        held = steady(zone.contains(tip.pos));
        const x = (tip.pos.x - TIP) / UM;
        return held >= 1 ? 1 : Math.max(0, Math.min(1, x / TARGET)) * 0.7 + 0.29 * held;
      },
      live(n) {
        n.n = 200; // plates of 0.1 mm that grow by half a nanometre per volt: a common 15 µm stack
        n.d = (STROKE * 1e-6) / VOLTS / n.n;
        n.V = applied;
        n.x = n.n * n.d * n.V;
        n.grips = clamp.value ? 1 : 0;
        n.steps = strides;
        n.needle = (tip.pos.x - TIP) / UM;
      },
      frame() {
        const a = rear.body.pos.x + 0.05, width = front.body.pos.x - 0.034 - a, share = applied / VOLTS;
        for (let i = 0; i < PLATES; i++) {
          matrix.makeScale((0.98 * width) / PLATES, 0.052, 0.052).setPosition(a + ((i + 0.5) * width) / PLATES, 0, RAIL + 0.115);
          plates.setMatrixAt(i, matrix);
          plates.setColorAt(i, color.copy(i % 2 ? dark : calm).lerp(live, 0.75 * share));
        }
        plates.instanceMatrix.needsUpdate = plates.instanceColor!.needsUpdate = true;
        const x = (tip.pos.x - TIP) / UM;
        place.set(x);
        longer.set(growth.length / UM);
        to.x = tip.pos.x;
        ruler.set(from, to);
        moved.at(to, 0.045).number(x, 'µm', 1);
        closed.at((clamp.value ? front : rear).body.pos, -0.05);
        zone.fill = held;
        face.mood = held > 0 ? 'happy' : pinned > 0.8 ? 'worried' : 'calm';
        for (const c of clamps) viz.tint(`${c.name}_jaw`, c.closed > 0.3 ? QUANTITY.electric : 0xb9c1cf, c.closed > 0.3 ? 0.4 : 0);
      },
    };
  },
  *solution(s) {
    s.say('Voltage up: the stack grows, but only 15 micrometres.');
    yield s.set('volts', VOLTS, 1);
    yield s.wait(0.8);
    for (let i = 0; i < 3; i++) {
      s.say(i === 0 ? 'Hold the front, let the stack shrink: the back follows.' : 'Again, like an inchworm.');
      yield s.set('clamp', true, 0.3);
      yield s.set('volts', 0, 0.7);
      yield s.wait(0.2);
      yield s.set('clamp', false, 0.3);
      if (i < 2) {
        yield s.set('volts', VOLTS, 0.7);
        yield s.wait(0.2);
      }
    }
    s.say('The last bit: voltage sets the place, exactly.');
    yield s.set('volts', ((TARGET - s.run.moved()) / STROKE) * VOLTS, 2);
    yield s.wait(3);
  },
});
