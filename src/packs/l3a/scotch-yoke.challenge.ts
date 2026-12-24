import { InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, QUANTITY } from '@kit';
import { GHOST, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';

const AXLE = { x: -0.36, z: 0.36 };
const PEN = AXLE.x + 0.24; // x of the pen
const PAPER = 0.26, SEEN = 2.2; // paper speed in m/s, and the seconds that stay on it
const EVERY = 0.02, DOTS = Math.round(SEEN / EVERY);
const PIN = 0.012, SLOT = 0.0124; // radius of the pin, half height of the slot
const START = 40; // mm
const RPM = 60 / (2 * Math.PI);
const CLOSE = 0.024, FIT = Math.round(1.5 / EVERY); // m between ink and green wave, and the dots behind the pen that must lie on it
const WAVES = 5;
const PINS = [40, 60, 80, 100, 120], SPEEDS = [40, 60, 80, 100]; // mm and rpm: every step can be seen

export default defineChallenge({
  hook: 'A pin in a slot turns a wheel into a perfect wave.',
  goal: 'Keep the pen on the green wave. It changes five times.',
  why: 'A pin in a slot moves with no jerks, so shake tables and valve drives use it. Side load wears the slot.',
  hints: ['Look what is wrong: the height of your wave, or its length?', 'Pin further out: taller wave. Wheel faster: shorter wave.', 'Get the height right first. Then change only the speed until the waves are equally long.'],
  camera: { from: [0.02, -1.85, 0.6], look: [0.02, 0, 0.33] },
  mat: { size: [1.4, 0.8] },
  controls: {
    radius: { type: 'slider', label: 'Pin from centre', min: 20, max: 130, value: START, step: 10, unit: 'mm', keys: ['ArrowDown', 'ArrowUp'] },
    speed: { type: 'slider', label: 'Wheel speed', min: 10, max: 110, value: 30, step: 10, unit: 'rpm', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  // The pin really pushes on the two walls of the slot: there is no other link between wheel and yoke.
  mjcf: bench(`${GHOST}
    <worldbody>
      <geom type="box" size=".3 .012 .2" pos="${PEN + 0.29} .05 ${AXLE.z}" material="shell"/>
      <geom type="cylinder" size=".018 .21" pos="${PEN + 0.59} .05 ${AXLE.z}" material="wood"/>
      <geom type="box" size=".02 .02 .1" pos="${PEN + 0.3} .07 .08" material="iron"/>
      <geom type="box" size=".52 .09 .01" pos=".03 .05 .01" material="iron"/>
      <geom type="box" size=".025 .02 ${AXLE.z / 2}" pos="${AXLE.x} .12 ${AXLE.z / 2}" material="iron"/>
      <geom type="cylinder" size=".007 .28" pos="${AXLE.x - 0.165} 0 .29" material="steel"/>
      <geom type="cylinder" size=".007 .28" pos="${AXLE.x + 0.165} 0 .29" material="steel"/>
      <body name="wheel" pos="${AXLE.x} 0 ${AXLE.z}">
        <joint name="wheel" axis="0 -1 0" armature=".02"/>
        <geom type="cylinder" size=".148 .012" pos="0 .062 0" euler="90 0 0" mass="1" material="sky"/>
        <geom type="box" size=".07 .002 .008" pos=".07 .049 0" mass=".01" material="graphite"/>
        ${pin(ZERO, 0.075, 0.035, 'iron', 0.018)}
        <body name="pin" pos="${START / 1000} 0 0" gravcomp="1">
          <joint name="pin" type="slide" axis="1 0 0"/>
          <geom name="pin" type="sphere" size="${PIN}" mass=".05" material="player" contype="1" conaffinity="1" condim="1" solref=".004 1"/>
          <geom type="cylinder" size="${PIN} .037" pos="0 .013 0" euler="90 0 0" mass=".02" material="player"/>
        </body>
      </body>
      <body name="yoke" pos="${AXLE.x} 0 ${AXLE.z}">
        <joint name="yoke" type="slide" axis="0 0 1" damping=".5"/>
        <geom type="box" size=".15 .01 .008" pos="0 0 ${SLOT + 0.008}" mass=".12" material="brass" contype="1" conaffinity="1" condim="1" solref=".004 1"/>
        <geom type="box" size=".15 .01 .008" pos="0 0 ${-SLOT - 0.008}" mass=".12" material="brass" contype="1" conaffinity="1" condim="1" solref=".004 1"/>
        <geom type="box" size=".014 .016 .032" pos="-.162 0 0" mass=".05" material="brass"/>
        <geom type="box" size=".014 .016 .032" pos=".162 0 0" mass=".05" material="brass"/>
        ${rod({ x: 0.17, z: 0 }, { x: PEN - AXLE.x, z: 0 }, 0, 'steel', 0.03, 0.008)}
        <geom type="cylinder" size=".012 .02" pos="${PEN - AXLE.x} .005 0" euler="90 0 0" mass=".02" material="graphite"/>
        <site name="pen" pos="${PEN - AXLE.x} 0 0"/>
      </body>
      <body name="robot" pos="${AXLE.x} .12 ${AXLE.z + 0.24}">
        <geom type="box" size=".08 .05 .05" material="shell"/>
      </body>
    </worldbody>
    <actuator>
      <velocity name="motor" joint="wheel" kv="8" forcerange="-15 15"/>
      <position name="pin" joint="pin" kp="4000" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, rng, tell, sfx, hold }) {
    const wheel = sim.joint('wheel'), motor = sim.actuator('motor'), servo = sim.actuator('pin'), pen = sim.site('pen');
    const face = viz.face(sim.body('robot'), v(0, -0.052, 0), 0.055);
    const strip = (color: number, size: number) => {
      const mesh = new InstancedMesh(new SphereGeometry(size, 8, 6), new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3 }), DOTS);
      mesh.frustumCulled = false;
      return viz.add(mesh);
    };
    const ink = strip(QUANTITY.signal, 0.0055), ghost = strip(QUANTITY.goal, 0.009);
    const m = new Matrix4(), inkZ = new Float64Array(DOTS).fill(NaN);
    const held = hold(0.7);
    let mm = 80, rpm = 30, first = rng.int(2); // the green wave, and whether its height or its length changes first
    let tallest = 0, fastest = 0;
    let head = 0, wait = 0, round = 0, match = 0, kept = 0;
    const other = (list: readonly number[], now: number, far: number) => rng.pick(list.filter((x) => Math.abs(x - now) >= far));
    const wave = (age: number) => {
      return AXLE.z + (mm / 1000) * Math.sin(wheel.pos - (rpm / RPM) * age);
    };

    return {
      round: () => round,
      wave: () => ({ mm, rpm }),
      step(dt) {
        const want = controls.speed.value / RPM, more = 6 * dt;
        motor.ctrl += Math.max(-more, Math.min(more, want - motor.ctrl));
        const goal = (controls.radius.value - START) / 1000;
        servo.ctrl += Math.max(-0.08 * dt, Math.min(0.08 * dt, goal - servo.ctrl));
        if ((wait -= dt) <= 0) {
          wait += EVERY;
          head = (head + 1) % DOTS;
          inkZ[head] = pen.pos.z;
          // How much of the strip, from the pen backwards, lies on the green wave?
          let good = 0;
          while (good < FIT && Math.abs(inkZ[(head - good + DOTS) % DOTS] - wave(good * EVERY)) < CLOSE) good++;
          match = good / FIT;
        }
        if (round === WAVES) return;
        kept = held(match === 1 && wheel.vel > 1);
        if (kept < 1) return;
        tallest = Math.max(tallest, mm);
        fastest = Math.max(fastest, rpm);
        round++;
        kept = match = 0;
        held(false);
        sfx('ding');
        viz.pop('Match!', pen.pos, 'goal');
        if (round === WAVES) return;
        // One thing changes at a time, so the wave shows which of the two sliders it asks for. The last change is both.
        const taller = mm, longer = rpm, both = round === WAVES - 1, height = both || (round + first) % 2 === 1;
        if (height) mm = other(PINS, mm, 40);
        if (both || !height) rpm = other(SPEEDS, rpm, 20);
        const high = mm > taller ? 'taller' : 'flatter', long = rpm > longer ? 'shorter' : 'longer';
        tell(both ? `Now a ${high} and ${long} wave.` : height ? `Now a ${high} wave. Just as long.` : `Now a ${long} wave. Just as tall.`);
      },
      progress: () => round === WAVES ? 1 : (round + 0.6 * match + 0.35 * kept) / WAVES,
      live(n) {
        n.r = START / 1000 + servo.ctrl;
        n.a = wheel.pos % (2 * Math.PI);
        n.y = n.r * Math.sin(n.a);
        n.n = motor.ctrl * RPM;
        n.T = n.n > 1 ? 60 / n.n : 0;
        n.tallest = tallest;
        n.fastest = fastest;
      },
      frame() {
        for (let i = 0; i < DOTS; i++) {
          const age = i * EVERY + EVERY - wait, x = PEN + age * PAPER, z = inkZ[(head - i + DOTS) % DOTS];
          ink.setMatrixAt(i, z === z ? m.makeTranslation(x, 0.03, z) : m.makeScale(0, 0, 0));
          ghost.setMatrixAt(i, m.makeTranslation(x, 0.04, wave(age)));
        }
        ink.instanceMatrix.needsUpdate = ghost.instanceMatrix.needsUpdate = true;
        face.mood = match === 1 ? 'happy' : match < 0.3 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const why = ['Too flat. The pin sets the height...', '...and only the wheel speed sets the length.', 'Look first: height or length?', 'One slider for each.', 'Now both at once.'];
    yield s.wait(1);
    for (let i = 0; i < WAVES; i++) {
      s.say(why[i]);
      const { mm, rpm } = s.run.wave();
      yield s.all(s.set('radius', mm, 1), s.set('speed', rpm, 1));
      yield s.until(() => s.run.round() === i + 1);
      yield s.wait(0.6);
    }
  },
});
