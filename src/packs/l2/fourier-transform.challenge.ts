import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Path } from './l2-signals-path.ts';

/** Turns per second of each fan, and how far its hidden weight sits off the middle in metres. 0 runs true. */
const FANS = [
  { hz: 4.5, off: 0 }, { hz: 3.3, off: 0.075 }, { hz: 7, off: 0.045 }, { hz: 2.3, off: 0 }, { hz: 5.7, off: 0.065 },
];
const LOW = 1, HIGH = 8, STEP = 0.1, BINS = Math.round((HIGH - LOW) / STEP) + 1;
const RATE = 120, KEEP = 360; // samples per second, and how many the robot listens to: 3 s
const NEAR = 0.21; // Hz: close enough to know which fan it is
const DECK = 0.26, HUB = 0.44; // heights
const BOARD = 0.06, ROUND = v(-0.4, BOARD, 0.86), RING = 0.09; // the winding picture
const LEFT = -0.12, WIDE = 0.68, BASE = 0.71; // the spectrum
const xOf = (hz: number) => LEFT + ((hz - LOW) / (HIGH - LOW)) * WIDE;

export default defineChallenge({
  hook: 'Five fans hum, the deck shakes. Which ones are to blame?',
  goal: 'Find the three rhythms hidden in the shaking and balance those fans.',
  why: 'Robots listen to their motors like this: a worn bearing shows up as a new peak long before it breaks.',
  hints: [
    'Move the slider slowly. It winds the shaking around a circle, faster and faster.',
    'At a rhythm that is in the shaking, the picture leans to one side and the bar grows.',
    'Stop on top of a tall bar and press Balance. The first two are near 3.3 and 5.7 Hz.',
  ],
  camera: { from: [-0.08, -2.5, 0.95], look: [-0.08, 0, 0.55] },
  mat: { size: [1.7, 0.9] },
  controls: {
    listen: { type: 'slider', label: 'Listen for', min: LOW, max: HIGH, value: LOW, step: STEP, unit: 'Hz', keys: ['ArrowLeft', 'ArrowRight'] },
    balance: { type: 'tap', label: 'Balance that fan', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="box" size=".66 .012 .2" pos="0 .08 .86" material="shell"/>
      <geom type="capsule" size=".012" fromto="-.6 .1 0 -.6 .1 .7" material="steel"/><geom type="capsule" size=".012" fromto=".6 .1 0 .6 .1 .7" material="steel"/>
      <geom type="box" size=".7 .15 .015" pos="0 0 .015" material="graphite"/>
      ${[-0.5, 0.5].map((x, i) => `<site name="low_${i}" pos="${x - 0.12} 0 .1"/><geom type="box" size=".012 .1 .05" pos="${x - 0.13} 0 .08" material="steel"/>`).join('')}
      <body name="deck" pos="0 0 ${DECK}">
        <joint name="deck" type="slide" axis="1 0 0" stiffness="70" damping="7"/>
        <geom type="box" size=".6 .1 .045" mass="1.2" material="sky"/>
        ${[-0.5, 0.5].map((x, i) => `<site name="up_${i}" pos="${x + 0.1} 0 -.16"/><geom type="box" size=".012 .08 .07" pos="${x + 0.11} 0 -.11" mass=".02" material="steel"/>`).join('')}
        ${FANS.map((_, i) => `<geom type="box" size=".014 .012 .07" pos="${(i - 2) * 0.24} .035 .11" mass=".02" material="graphite"/>
          <geom name="back_${i}" type="cylinder" size=".1 .006" pos="${(i - 2) * 0.24} .03 ${HUB - DECK}" euler="90 0 0" mass=".03" material="shell"/>
          <body name="fan_${i}" pos="${(i - 2) * 0.24} -.01 ${HUB - DECK}">
            <joint name="fan_${i}" axis="0 1 0" armature=".002"/>
            <geom type="cylinder" size=".024 .02" euler="90 0 0" mass=".03" material="graphite"/>
            ${[0, 120, 240].map((a) => `<geom type="box" size=".03 .003 .017" pos="${0.054 * Math.cos(a / 57.2958)} 0 ${-0.054 * Math.sin(a / 57.2958)}" euler="20 ${a} 0" mass=".005" material="steel"/>`).join('')}
            <body name="weight_${i}"><joint name="weight_${i}" type="slide" axis="1 0 0"/><geom type="sphere" size=".01" mass=".2" group="3"/></body>
          </body>`).join('')}
      </body>
    </worldbody>
    <actuator>${FANS.map((_, i) => `<velocity name="fan_${i}" joint="fan_${i}" kv="2"/><position name="weight_${i}" joint="weight_${i}" kp="2000" dampratio="1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, rng, fail, tell, sfx }) {
    const deck = sim.joint('deck');
    const fans = FANS.map(({ hz, off }, i) => {
      const spin = sim.joint(`fan_${i}`), weight = sim.actuator(`weight_${i}`);
      sim.actuator(`fan_${i}`).ctrl = spin.vel = hz * 2 * Math.PI;
      spin.pos = i * 1.3;
      sim.joint(`weight_${i}`).pos = weight.ctrl = off;
      return { hz, weight, body: sim.body(`fan_${i}`), loose: off > 0 };
    });
    const face = viz.face(sim.body('deck'), v(0, -0.103, 0), 0.055);
    const springs = [0, 1].map((i) => ({ line: viz.spring('steel', { radius: 0.03, turns: 6 }), a: sim.site(`low_${i}`), b: sim.site(`up_${i}`) }));
    const plot = hud.plot({ label: 'Shaking of the deck', unit: 'mm', min: -20, max: 20, seconds: 3, lines: [{ label: 'Deck', color: 'signal' }] });
    const curve = viz.add(new Path(KEEP, 0.0016, 0x8d93a3)), lean = viz.arrow('signal', { scale: 1, width: 0.008 });
    const bars = viz.add(new InstancedMesh(new BoxGeometry(0.0072, 0.004, 1), new MeshBasicMaterial({ color: 0xffffff }), BINS));
    bars.frustumCulled = false;
    bars.position.set(0, BOARD, BASE);
    const axis = viz.add(new Path(1, 0.002, QUANTITY.signal)), cursor = viz.line('player', { width: 0.007, shadow: false });
    axis.piece(v(LEFT - 0.01, BOARD, BASE), v(LEFT + WIDE + 0.01, BOARD, BASE));
    const now = viz.label('', 'signal');

    const samples = new Float32Array(KEEP), times = new Float64Array(KEEP), heard = new Float32Array(BINS);
    const m = new Matrix4(), dark = new Color(QUANTITY.signal), good = new Color(QUANTITY.goal), dir = new Vector3(), a = v(0, 0, 0), b = v(0, 0, 0), spot = new Vector3();
    let head = 0, count = 0, wait = 0, fixed = 0, wrong = 0, bin = 0, fresh = KEEP / RATE;
    const sum = { x: 0, z: 0 }, found = [0, 0, 0]; // found: rhythms of the balanced fans, for the lesson
    let last = 0; // bar of the last one, mm
    const paint = (i: number) => {
      const tall = Math.max(0.002, Math.min(0.28, heard[i] * 0.033));
      bars.setMatrixAt(i, m.makeScale(1, 1, tall).setPosition(xOf(LOW + i * STEP), 0, tall / 2));
      bars.setColorAt(i, heard[i] > 2 ? good : dark);
    };
    for (let i = 0; i < BINS; i++) paint(i);
    /** The Fourier sum for one frequency: wind the samples around a circle and take the mean. Millimetres. */
    const transform = (hz: number) => {
      sum.x = sum.z = 0;
      for (let i = 0; i < count; i++) {
        const angle = 2 * Math.PI * hz * times[i];
        sum.x += samples[i] * Math.cos(angle);
        sum.z += samples[i] * Math.sin(angle);
      }
      sum.x *= 2 / Math.max(1, count);
      sum.z *= 2 / Math.max(1, count);
      return Math.hypot(sum.x, sum.z);
    };
    return {
      fixed: () => fixed,
      /** False until three seconds are heard, all of them without the shaking of a fan that was just balanced. */
      fresh: () => fresh <= 0,
      step(dt) {
        fresh -= dt;
        const mm = deck.pos * 1000 + rng.gauss(0, 0.05);
        plot.push(mm);
        if ((wait -= dt) <= 0) {
          wait += 1 / RATE;
          samples[head] = mm;
          times[head] = sim.time;
          head = (head + 1) % KEEP;
          count = Math.min(KEEP, count + 1);
        }
        controls.balance.enabled = fresh <= 0 && fixed < 3;
        if (!controls.balance.value || fresh > 0 || fixed === 3) return;
        const hz = controls.listen.value;
        for (let i = 0; i < fans.length; i++) {
          const fan = fans[i];
          if (!fan.loose || Math.abs(fan.hz - hz) > NEAR) continue;
          fan.loose = false;
          found[fixed] = fan.hz;
          last = heard[bin];
          fan.weight.ctrl = 0;
          fixed++;
          fresh = 3.6;
          sfx('ding');
          viz.pop('Balanced!', spot.copy(fan.body.pos).setZ(HUB + 0.13), 'goal');
          viz.tint(`back_${i}`, QUANTITY.goal, 0.15);
          if (fixed < 3) tell(fixed === 1 ? 'One rhythm less. Listening again...' : 'Only a faint one is left. Listening again...');
          return;
        }
        sfx('thud');
        face.mood = 'dizzy';
        if (++wrong === 2) fail('Opened a good fan again. Only a tall bar means a loose fan.');
        else tell('No loose fan turns at that speed. Look for a tall bar. One more mistake ends it.');
      },
      live(n) {
        n.f = controls.listen.value;
        n.A = heard[bin] / 1000;
        n.m = n.A / 2;
        n.first = found[0];
        n.second = found[1];
        n.third = found[2];
        n.last = last;
      },
      progress: () => fixed / 3,
      frame() {
        const hz = controls.listen.value, goal = Math.round((hz - LOW) / STEP);
        // Paint every bar that the slider passed on its way.
        while (bin !== goal) {
          heard[bin] = fresh > 0 ? 0 : transform(LOW + bin * STEP);
          paint(bin);
          bin += Math.sign(goal - bin);
        }
        // A short piece of any shake leans a little: no bar before the three seconds are full.
        const lopsided = transform(hz);
        heard[bin] = fresh > 0 ? 0 : lopsided;
        paint(bin);
        if (fresh > 0) for (let i = 0; i < BINS; i++) if (i !== bin) { heard[i] *= 0.95; paint(i); }
        bars.instanceMatrix.needsUpdate = true;
        bars.instanceColor!.needsUpdate = true;

        curve.empty();
        for (let k = 0; k < count; k++) {
          const i = (head - count + k + KEEP) % KEEP, r = RING + samples[i] * 0.0045, angle = 2 * Math.PI * hz * times[i];
          b.x = ROUND.x + r * Math.cos(angle);
          b.y = ROUND.y;
          b.z = ROUND.z + r * Math.sin(angle);
          if (k > 0) curve.piece(a, b);
          a.x = b.x;
          a.y = b.y;
          a.z = b.z;
        }
        lean.set(a.y ? spot.set(ROUND.x, ROUND.y - 0.01, ROUND.z) : ROUND, dir.set(sum.x, 0, sum.z).multiplyScalar(0.018));
        lean.visible = fresh <= 0;
        a.x = b.x = xOf(hz);
        a.y = b.y = BOARD - 0.005;
        a.z = BASE - 0.025;
        b.z = BASE;
        cursor.set(a, b);
        now.number(heard[bin], 'mm', 1).at(b, 0.27);
        for (let i = 0; i < springs.length; i++) springs[i].line.set(springs[i].a.pos, springs[i].b.pos);
        if (fixed === 3) face.mood = 'happy';
        else if (wrong === 0) face.mood = fixed === 0 ? 'dizzy' : 'worried';
      },
    };
  },

  *solution(s) {
    s.say('First listen for three seconds.');
    yield s.until(() => s.run.fresh());
    s.say('A messy shake. Sweep through all rhythms and see which ones answer.');
    yield s.set('listen', 8, 4);
    s.say('Three tall bars: three loose fans. Go back to the tallest.');
    yield s.set('listen', 3.3, 1.5);
    yield s.wait(0.7);
    yield s.tap('balance');
    for (const [hz, text] of [[5.7, 'One is gone. The next peak is at 5.7 turns per second.'], [7, 'The faint one was hard to see before. Now it stands alone.']] as const) {
      yield s.wait(0.5);
      yield s.until(() => s.run.fresh());
      s.say(text);
      yield s.set('listen', hz === 7 ? 8 : 6.4, 1.2);
      yield s.set('listen', hz, 0.8);
      yield s.wait(0.6);
      yield s.tap('balance');
    }
    yield s.wait(0.5);
  },
});
