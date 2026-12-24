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
// The waves of the cards: pin distance in mm and wheel speed in rpm that draw them. Each speed makes a round number of seconds.
const PINS = [40, 55, 70, 85, 100, 115], SPEEDS = [30, 40, 50, 60, 100];
const WAVES = 3, LOOK = 2; // seconds to compare after a drawing

export default defineChallenge({
  hook: 'A pin in a slot turns a wheel into a perfect wave.',
  goal: 'Set pin and speed to fit the green wave. Only then draw. Match three.',
  why: 'A pin in a slot moves with no jerks, so shake tables and valve drives use it. Side load wears the slot.',
  hints: ['Height and length of the wave are two different things: one slider for each.', 'The pin goes up AND down by its distance: a wave of 100 mm needs half of that.', 'One turn is one wave. Set the speed until one turn takes as long as the green wave.'],
  camera: { from: [0.02, -1.85, 0.6], look: [0.02, 0, 0.33] },
  mat: { size: [1.4, 0.8] },
  controls: {
    radius: { type: 'slider', label: 'Pin from centre', min: 20, max: 130, value: START, step: 5, unit: 'mm', keys: ['ArrowDown', 'ArrowUp'] },
    speed: { type: 'slider', label: 'Wheel speed', min: 10, max: 110, value: 20, step: 10, unit: 'rpm', keys: ['ArrowLeft', 'ArrowRight'] },
    draw: { type: 'tap', label: 'Draw', key: 'Space' },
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

  start({ sim, controls, viz, rng, tell, sfx }) {
    const wheel = sim.joint('wheel'), motor = sim.actuator('motor'), servo = sim.actuator('pin'), pen = sim.site('pen');
    const face = viz.face(sim.body('robot'), v(0, -0.052, 0), 0.055);
    const strip = (color: number, size: number) => {
      const mesh = new InstancedMesh(new SphereGeometry(size, 8, 6), new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3 }), DOTS);
      mesh.frustumCulled = false;
      return viz.add(mesh);
    };
    const ink = strip(QUANTITY.signal, 0.0055), ghost = strip(QUANTITY.goal, 0.0075);
    const m = new Matrix4(), inkZ = new Float64Array(DOTS).fill(NaN);
    const tall = viz.line('goal', { width: 0.005 }), long = viz.line('goal', { width: 0.005 }), tallText = viz.label('', 'goal'), longText = viz.label('', 'goal');
    const from = v(0, 0, 0), to = v(0, 0, 0), middle = v(PEN + 0.28, 0, AXLE.z);
    const r = [0, 0, 0], n = [0, 0, 0]; // what matched each wave, in m and rpm
    let mm = START, rpm = 30, matched = 0, draws = 0, phase: 'set' | 'wait' | 'draw' | 'look' = 'set';
    let drawn = 0, wait = 0, pause = 0, spin = 0, high = 0, good = false;

    /** The green wave, `x` metres to the right of the pen. While the paper runs it has moved on with it. */
    const wave = (x: number) => AXLE.z + (mm / 1000) * Math.sin((rpm / RPM) * (drawn * EVERY - x / PAPER));
    /** A new wave: taller or flatter, and longer or shorter, than what the machine draws now. */
    const deal = () => {
      const { radius, speed } = controls, pins = PINS.filter((x) => Math.abs(x - radius.value) > 12 && x !== mm), speeds = SPEEDS.filter((x) => Math.abs(x / speed.value - 1) > 0.15 && x !== rpm);
      mm = rng.pick(pins);
      rpm = rng.pick(speeds);
      const T = 60 / rpm, crest = (T / 4) * PAPER; // the first valley and the first crest behind the pen
      from.set(PEN + crest, -0.01, AXLE.z - mm / 1000);
      to.set(PEN + crest, -0.01, AXLE.z + mm / 1000);
      tall.set(from, to);
      tallText.text = `${2 * mm} mm tall`;
      tallText.at(to, 0.03);
      from.set(PEN, -0.01, AXLE.z - 0.165);
      to.set(PEN + T * PAPER, -0.01, AXLE.z - 0.165);
      long.set(from, to);
      longText.text = `${T.toFixed(1)} s long`;
      longText.at(from.lerp(to, 0.5), -0.03);
      drawn = 0;
      inkZ.fill(NaN);
    };
    deal();

    return {
      wave: () => ({ mm, rpm }),
      matched: () => matched,
      ready: () => phase === 'set',
      step(dt) {
        const want = controls.speed.value / RPM, more = 14 * dt, setting = phase === 'set' && matched < WAVES;
        motor.ctrl += Math.max(-more, Math.min(more, want - motor.ctrl));
        const goal = (controls.radius.value - START) / 1000;
        servo.ctrl += Math.max(-0.16 * dt, Math.min(0.16 * dt, goal - servo.ctrl));
        controls.radius.enabled = controls.speed.enabled = controls.draw.enabled = setting;

        if (phase === 'set') {
          if (!controls.draw.value || !setting) return;
          phase = 'wait';
          draws++;
        } else if (phase === 'wait') {
          // The pen comes down when the pin passes the middle on its way up, where every green wave starts.
          const angle = wheel.pos % (2 * Math.PI), calm = Math.abs(want - motor.ctrl) < 0.01 && Math.abs(goal - servo.ctrl) < 0.001;
          if (!calm || angle > 0.1 || angle < 0) return;
          phase = 'draw';
          wait = spin = high = 0;
          sfx('tap', 0.6);
        } else if (phase === 'draw') {
          spin += wheel.vel * dt;
          high = Math.max(high, Math.abs(pen.pos.z - AXLE.z));
          if ((wait -= dt) > 0) return;
          wait += EVERY;
          inkZ[drawn % DOTS] = pen.pos.z;
          if (++drawn < DOTS) return;
          const speed = (spin / SEEN) * RPM;
          good = Math.abs(1000 * high - mm) < 9 && Math.abs(speed / rpm - 1) < 0.045;
          phase = 'look';
          pause = LOOK;
          if (good) {
            r[matched] = START / 1000 + servo.ctrl;
            n[matched] = speed;
            matched++;
            sfx('ding');
            viz.pop('Match!', middle, 'goal');
            return;
          }
          sfx('thud');
          viz.pop('Not the same wave', middle, 'danger');
          tell(`You drew ${Math.round(200 * high) * 10} mm tall, ${(60 / speed).toFixed(1)} s long. Here comes another wave.`);
        } else {
          if (matched === WAVES || (pause -= dt) > 0) return;
          phase = 'set';
          deal();
        }
      },
      progress: () => matched / WAVES,
      live(l) {
        l.r = START / 1000 + servo.ctrl;
        l.n = controls.speed.value;
        l.T = 60 / l.n;
        l.draws = draws;
        l.r1 = r[0];
        l.r3 = r[2];
        l.n1 = n[0];
        l.n3 = n[2];
      },
      frame() {
        for (let i = 0; i < DOTS; i++) {
          const x = i * EVERY * PAPER, z = i < drawn ? inkZ[drawn - 1 - i] : NaN;
          ink.setMatrixAt(i, z === z ? m.makeTranslation(PEN + x, 0.026, z) : m.makeScale(0, 0, 0));
          ghost.setMatrixAt(i, m.makeTranslation(PEN + x, 0.034, wave(x)));
        }
        ink.instanceMatrix.needsUpdate = ghost.instanceMatrix.needsUpdate = true;
        tall.visible = long.visible = tallText.visible = longText.visible = phase === 'set' || phase === 'wait';
        face.mood = phase === 'look' ? (good ? 'happy' : 'worried') : 'calm';
      },
    };
  },

  *solution(s) {
    const why = ['Up and down together are the height: half of it is the pin distance.', 'One turn is one wave: 60 seconds, shared by the turns in a minute.', 'Tall or flat, long or short: one slider for each.'];
    for (let i = 0; i < WAVES; i++) {
      s.say(why[i]);
      yield s.wait(1);
      const { mm, rpm } = s.run.wave();
      yield s.set('radius', mm, 1);
      yield s.set('speed', rpm, 1);
      yield s.wait(0.3);
      yield s.tap('draw');
      yield s.until(() => s.run.matched() === i + 1);
      yield s.until(() => i === WAVES - 1 || s.run.ready());
    }
  },
});
