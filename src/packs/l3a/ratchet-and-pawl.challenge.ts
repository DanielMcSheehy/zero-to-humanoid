import { ExtrudeGeometry, Mesh, MeshStandardMaterial, Shape } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';
import { plate, polar } from './l3a-motion-shapes.ts';

const DEG = Math.PI / 180, TAU = 2 * Math.PI;
const LOW = 0.125, HIGH = 0.15; // radii of the wheel in metres: between the teeth, and at their tips
const ROPE = 48, DRUM = ROPE / 100 / TAU; // centimetres of rope for one turn of the drum, and its radius in metres
const WHEELS = [4, 6, 8, 12] as const; // teeth: clicks of 12, 8, 6 and 4 centimetres
const HUB = { x: -0.12, z: 0.36 }, PAWL = 60, NOSE = 0.007; // the pawl's place around the wheel in degrees, half its thickness in metres
const SEAT = PAWL + Math.asin(NOSE / (LOW + 0.008)) / DEG; // a tooth here leans on the pawl
const KG = 10, LOAD = 0.45, TOP = 0.74, BOX = 0.075, FLOOR = BOX + 0.004; // x of the load, height of the pulley, half the basket, its height on the floor
const LEAST = 10, MOST = 32; // centimetres that the motor lifts
const NEED = 3; // robots to bring over
/** Every wheel with every height that lies clearly between two of its clicks, and where the pawl then holds the basket. */
const CASES = WHEELS.flatMap((teeth) => Array.from({ length: MOST - LEAST + 1 }, (_, i) => {
  const click = ROPE / teeth, top = LEAST + i;
  return { teeth, top, hangs: Math.floor(top / click) * click, part: (top % click) / click };
})).filter(({ hangs, part }) => hangs > 0 && part > 0.24 && part < 0.76);

/** One tooth from its steep side to the foot of the next, `deg` degrees long. Its back is a gentle spiral. */
const tooth = (deg: number) => Array.from({ length: 10 }, (_, i) => polar(HIGH - ((HIGH - LOW) * i) / 9, (deg * i) / 9));

/** A pawl whose tip rests between two teeth. Its hinge lies a little outside the tangent, so the load pulls it in. */
function pawl(): string {
  const [nx, nz] = polar(1, PAWL), tip = LOW + 0.008, long = 0.11;
  const px = tip * nx + long * nz + 0.008 * nx, pz = tip * nz - long * nx + 0.008 * nz, dx = tip * nx - px, dz = tip * nz - pz;
  return `<body name="pawl" pos="${HUB.x + px} 0 ${HUB.z + pz}">
    <joint name="pawl" axis="0 -1 0" range="-55 6" armature=".0004" damping=".008"/>
    <geom class="ghost" type="capsule" size=".009" fromto="0 0 0 ${dx} 0 ${dz}" mass=".03" material="brass"/>
    <geom class="ghost" type="cylinder" size=".014 .02" euler="90 0 0" mass=".01" material="graphite"/>
    <geom type="capsule" group="3" size="${NOSE}" fromto="${dx} -.008 ${dz} ${dx} .008 ${dz}" mass=".01" contype="2" conaffinity="0" condim="1" solref=".004 1" solimp=".99 .999 .001"/>
  </body>`;
}

export default defineChallenge({
  hook: 'The power will fail, and the basket will fall. But how far?',
  goal: 'Set the bridge where the basket will hang, then cut the power. Three times.',
  why: 'A pawl holds a load with no power. Winches, jacks and robot brakes use it, so a power cut drops nothing.',
  hints: ['The pawl can only stop a tooth. Between two teeth, the wheel falls back.', 'One turn lifts 48 cm. Shared among the teeth, that is one click.', 'Count whole clicks from the floor, up to the basket. And does the pawl touch at all?'],
  simplified: 'The motor lifts and holds by itself. The basket falls a little more slowly than a real one.',
  camera: { from: [0.05, -1.65, 0.68], look: [0.12, 0, 0.4] },
  mat: { size: [1.3, 0.55] },
  seed: 4, // the solution then meets a pawl that does not touch
  controls: {
    bridge: { type: 'slider', label: 'Bridge', min: 0, max: MOST, value: 16, step: 2, unit: 'cm', keys: ['ArrowDown', 'ArrowUp'] },
    cut: { type: 'tap', label: 'Cut the power', key: 'Space' },
  },

  mjcf: bench(`
    <asset>${WHEELS.map((n) => plate(`tooth${n}`, [polar(0.1, 0), ...tooth(360 / n), polar(0.1, 360 / n)], 0.012, polar(0.115, 180 / n))).join('')}</asset>
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".5 .07 .012" pos="${HUB.x + 0.3} .07 .012" material="graphite"/>
      <geom class="ghost" type="box" size=".025 .015 .19" pos="${HUB.x} .1 .19" material="shell"/>
      <geom class="ghost" type="box" size=".05 .04 .05" pos="${HUB.x} .1 ${HUB.z}" material="graphite"/>
      <geom class="ghost" type="box" size=".015 .015 ${TOP / 2}" pos="${LOAD - 0.035} .1 ${TOP / 2}" material="shell"/>
      <geom class="ghost" type="cylinder" size=".032 .02" pos="${LOAD - 0.035} .05 ${TOP}" euler="90 0 0" material="steel"/>
      <geom class="ghost" type="capsule" size=".01" fromto="${HUB.x} .1 .3 ${HUB.x + 0.167} .03 ${HUB.z + 0.07}" material="shell"/>
      <geom class="ghost" type="box" size=".012 .012 .24" pos=".67 .06 .24" material="shell"/>
      <site name="drum" pos="${HUB.x - 0.02} .05 ${HUB.z + DRUM}"/><site name="over" pos="${LOAD - 0.05} .05 ${TOP + 0.034}"/><site name="edge" pos="${LOAD} .05 ${TOP}"/>
      <body name="wheel" pos="${HUB.x} 0 ${HUB.z}" euler="90 0 0">
        <joint name="wheel" axis="0 0 1" armature=".004"/>
        <geom class="ghost" type="cylinder" size="${DRUM} .03" pos="0 0 -.045" mass=".7" material="wood"/>
        <geom class="ghost" type="cylinder" size=".02 .05" pos="0 0 -.02" mass=".1" material="graphite"/>
        ${WHEELS.map((n) => Array.from({ length: n }, (_, i) => `<geom name="t${n}_${i}" type="mesh" mesh="tooth${n}" group="3" euler="0 0 ${SEAT + (i * 360) / n}" mass="0" contype="0" conaffinity="2" condim="1"/>`).join('')).join('')}
      </body>
      ${pawl()}
      <body name="load" pos="${LOAD} .05 ${FLOOR}">
        <joint name="load" type="slide" axis="0 0 1" range="0 .36" damping="160"/>
        <geom class="ghost" type="box" size="${BOX} .06 .03" pos="0 0 -.045" mass="${KG}" material="wood"/>
        <site name="hook" pos="0 0 .08"/>
      </body>
      <body name="robot" mocap="true" pos="${LOAD} .05 ${FLOOR + 0.035}"><geom class="ghost" type="box" size=".05 .045 .05" material="shell"/></body>
      <body name="bridge" mocap="true" pos=".605 .03 ${FLOOR}"><geom class="ghost" type="box" size=".07 .06 .008" pos="0 0 -.023" material="player"/></body>
    </worldbody>
    <tendon><spatial width=".004" material="graphite"><site site="drum"/><site site="over"/><site site="edge"/><site site="hook"/></spatial></tendon>
    <equality><joint joint1="load" joint2="wheel" polycoef="0 ${DRUM} 0 0 0" solref=".004 1" solimp=".995 .9995 .001"/></equality>
    <actuator><motor name="pawl" joint="pawl"/></actuator>`),

  start({ sim, controls, rng, viz, tell, sfx }) {
    const { bridge, cut } = controls, wheel = sim.joint('wheel'), hub = sim.body('wheel'), basket = sim.joint('load'), load = sim.body('load'), spring = sim.actuator('pawl');
    const robot = sim.body('robot'), deck = sim.body('bridge'), face = viz.face(robot, v(0, -0.047, 0.005), 0.04);
    const wheels = WHEELS.map((teeth) => {
      const outline = Array.from({ length: teeth }, (_, i) => tooth(360 / teeth).map(([x, y]) => {
        const [c, s] = polar(1, SEAT + (i * 360) / teeth);
        return [x * c - y * s, x * s + y * c] as const;
      })).flat(), shape = new Shape();
      outline.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
      const mesh = viz.add(new Mesh(new ExtrudeGeometry(shape, { depth: 0.024, bevelEnabled: false }).translate(0, 0, -0.012), new MeshStandardMaterial(MATERIALS.steel)));
      mesh.castShadow = mesh.receiveShadow = true;
      return { teeth, mesh, geoms: Array.from({ length: teeth }, (_, i) => sim.geom(`t${teeth}_${i}`).id) };
    });
    const high = viz.label('', 'signal'), level = viz.label('', 'player'), count = viz.label('', 'signal'), power = viz.label('', 'electric');
    const under = v(HUB.x, -0.05, HUB.z - 0.2), beside = v(HUB.x - 0.16, 0, HUB.z + 0.2), over = v(LOAD, 0, TOP - 0.1), at = v(0, 0, 0), stand = v(0, 0, 0);
    let teeth: number = 0, off = false; // the wheel of this round; the pawl is held off it
    let top = 0, answer = -1, aim = 0, clock = 0, clicks = 0, done = 0, across = 0;
    let phase: 'lift' | 'choose' | 'fall' | 'over' = 'lift';
    /** Another wheel, another height and sometimes a pawl that does not touch. The basket starts on the floor. */
    const next = () => {
      const last = teeth, before = answer, gap = top - bridge.value;
      off = done > 0 && before !== 0 && bridge.value !== 0 && rng.next() < 0.35;
      // Clearly between two clicks, and never the same place again: not that of the last round, nor where the bridge is now.
      const cases = CASES.filter((c) => c.teeth !== last && (off || (c.hangs !== before && c.hangs !== bridge.value)));
      // If possible, also not as far below the basket as the bridge was: "a little lower" is no answer.
      const other = cases.filter((c) => Math.abs((off ? c.top : c.top - c.hangs) - gap) > 2), pick = rng.pick(other.length > 0 ? other : cases);
      ({ teeth, top } = pick);
      answer = off ? 0 : pick.hangs;
      const meets = sim.rawModel.geom_conaffinity as Int32Array;
      for (const { teeth: n, mesh, geoms } of wheels) {
        mesh.visible = n === teeth;
        for (const id of geoms) meets[id] = n === teeth ? 2 : 0;
      }
      wheel.pos = wheel.vel = basket.pos = basket.vel = 0;
      count.text = `${teeth} teeth`;
      aim = clock = clicks = across = 0;
      phase = 'lift';
    };
    next();
    return {
      ready: () => phase === 'choose', done: () => done, top: () => top, teeth: () => teeth, touches: () => !off,
      step(dt) {
        clock += dt;
        bridge.enabled = cut.enabled = phase === 'choose' && done < NEED;
        spring.ctrl = off ? -0.6 : 0.1;
        const click = Math.floor((wheel.pos * teeth) / TAU + 0.02);
        if (click !== clicks && !off) sfx('tap', 0.6);
        clicks = click;
        if (phase === 'lift' || phase === 'choose') {
          // The motor carries the basket on the rope.
          aim = Math.min(top / 100 / DRUM, aim + 3 * dt);
          wheel.push(300 * (aim - wheel.pos) - 6 * wheel.vel + KG * 9.81 * DRUM);
          if (phase === 'lift' && aim * DRUM > top / 100 - 0.0001 && Math.abs(wheel.vel) < 0.05) phase = 'choose';
          if (phase === 'choose' && cut.value && done < NEED) {
            phase = 'fall';
            clock = 0;
            sfx('whoosh');
          }
        } else if (phase === 'fall' && clock > 1.2 && Math.abs(basket.vel) < 0.002) {
          phase = 'over';
          clock = 0;
          if (Math.abs(basket.pos * 100 - bridge.value) < 0.7) {
            viz.pop('Level!', over, 'goal');
            sfx('ding');
            across = 0.001;
            done++;
          } else {
            tell(off ? 'The pawl did not touch the teeth, so nothing held the basket.'
              : `One click is ${ROPE / teeth} cm. The basket hangs at ${Math.round(basket.pos * 100)} cm, not at ${bridge.value}.`);
            sfx('thud');
            done = Math.max(0, done - 1);
          }
        } else if (phase === 'over') {
          if (across > 0) across = Math.min(1, across + 1.4 * dt);
          if (clock > (across > 0 ? 1.6 : 3) && done < NEED) next();
        }
        deck.place(at.set(0.605, 0.03, FLOOR + bridge.value / 100));
        stand.copy(load.pos);
        stand.x += 0.15 * across;
        stand.z += 0.035;
        robot.place(stand);
      },
      progress: () => done / NEED,
      live(n) {
        n.r = DRUM;
        n.N = teeth;
        n.s = ROPE / 100 / teeth;
        n.top = top;
        n.off = Number(off);
        n.hangs = Math.round(basket.pos * 100);
      },
      frame() {
        for (const { mesh } of wheels) {
          mesh.position.copy(hub.pos);
          mesh.quaternion.copy(hub.quat);
        }
        high.number(Math.max(0, basket.pos * 100), 'cm').at(load.pos, 0.15);
        level.number(bridge.value, 'cm').at(deck.pos, -0.07);
        count.at(beside);
        power.text = phase === 'lift' || phase === 'choose' ? 'power on' : 'power off';
        power.at(under);
        face.mood = across > 0 ? 'happy' : phase === 'over' ? 'dizzy' : phase === 'fall' ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    for (const text of ['48 cm of rope, shared by the teeth: that is one click.', 'Another wheel, another click. Whole clicks only.', 'Count whole clicks from the floor again.']) {
      const before = s.run.done();
      yield s.until(() => s.run.ready());
      s.say(s.run.touches() ? text : 'This pawl does not touch the teeth. Nothing will hold the basket.');
      yield s.wait(1.2);
      const click = ROPE / s.run.teeth();
      yield s.set('bridge', s.run.touches() ? Math.floor(s.run.top() / click) * click : 0, 0.8);
      yield s.wait(0.5);
      yield s.tap('cut');
      yield s.until(() => s.run.done() > before);
    }
    yield s.wait(1);
  },
});
