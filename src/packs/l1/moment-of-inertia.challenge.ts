import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** Where the partner's two 1 kg weights sit in each round, in metres from its middle. */
const ROUNDS = [
  { a: 0.33, b: 0.07, say: '' },
  { a: 0.24, b: 0.17, say: 'Now the partner spreads two weights. Find the new match.' },
  { a: 0.4, b: 0.09, say: 'One weight is far out. Which one counts the most?' },
] as const;
const SIDE = 0.5; // from the middle of the scene to each robot
const REACH = 0.48; // from the robot to its palm
const SWEEP = 150 / 57.3; // from the start to the high five
const TORQUE = 0.45; // N·m, the same for both motors
const ARM = 0.34; // height of the arms
const NEAR = 0.07, FAR = 0.42;
const OWN = 0.012; // kg·m², an arm without its weights

const robot = (name: string, x: number, angle: number, look: string, weights: readonly string[]) => `
  <body name="${name}_base" pos="${x} 0 0">
    <geom type="cylinder" size=".11 .02" pos="0 0 .02" material="graphite"/>
    <geom type="cylinder" size=".05 .07" pos="0 0 .1" material="steel"/>
    <geom type="box" size=".075 .065 .06" pos="0 0 .44" material="shell"/>
    <geom type="cylinder" size=".02 .04" pos="0 0 .37" material="graphite"/>
  </body>
  <body name="${name}" pos="${x} 0 ${ARM}" euler="0 0 ${angle}">
    <joint name="${name}" axis="0 0 1" armature=".004" damping=".002"/>
    <geom type="cylinder" size=".07 .075" pos="0 0 -.09" mass=".5" material="${look}"/>
    <geom type="capsule" size=".01" fromto="0 0 0 ${REACH - 0.02} 0 0" mass=".05" material="steel"/>
    <geom name="${name}_palm" type="box" size=".025 .017 .05" pos="${REACH} 0 .01" mass=".03" contype="1" conaffinity="1" material="${look}"/>
    ${weights.map((w) => `<body name="${w}"><joint name="${w}" type="slide" axis="1 0 0" range="0 .45"/>
      <geom type="cylinder" size=".045 .022" euler="0 90 0" mass="1" material="${w === 'mine' ? 'player' : 'iron'}"/></body>`).join('')}
  </body>`;

export default defineChallenge({
  hook: 'High five! Two equal motors, but one arm always comes late.',
  goal: 'Slide your weight so that both hands meet in the middle. Three times.',
  why: 'Weight far out makes an arm slow to start and stop, so robots keep heavy motors close to the body.',
  hints: ['Weight close to the body: quick turn. Far out: slow turn.', 'Too early? Slide it out. Too late? Slide it in.', 'About 34 cm, then 29 cm, then 41 cm.'],
  camera: { from: [0, -1.75, 1.6], look: [0, -0.03, 0.24] },
  mat: { size: [2.2, 1.3] },
  controls: {
    weight: { type: 'slider', label: 'Your weight', min: NEAR * 100, max: FAR * 100, value: 12, unit: 'cm', step: 1, keys: ['ArrowLeft', 'ArrowRight'] },
    swing: { type: 'tap', label: 'Swing', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      ${robot('you', -SIDE, -150, 'sky', ['mine'])}
      ${robot('partner', SIDE, 30, 'rose', ['a', 'b'])}
    </worldbody>
    <actuator>${['mine', 'a', 'b'].map((w) => `<position name="${w}" joint="${w}" kp="3000" dampratio="1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const arms = [sim.joint('you'), sim.joint('partner')], palms = [sim.geom('you_palm'), sim.geom('partner_palm')];
    const mine = sim.actuator('mine'), a = sim.actuator('a'), b = sim.actuator('b');
    const slides = [sim.joint('mine'), sim.joint('a'), sim.joint('b')];
    const faces = [viz.face(sim.body('you_base'), v(0, -0.067, 0.44), 0.055), viz.face(sim.body('partner_base'), v(0, -0.067, 0.44), 0.055)];
    viz.zone('ball', v(0.1, 0, 0), v(0, 0, ARM + 0.01));
    const twists = [0, 1].map(() => viz.twist('torque', { full: 0.7, radius: 0.13 }));
    const trails = [0, 1].map(() => viz.trail('velocity', { beads: 40, every: 0.06 }));
    const labels = [0, 1].map(() => viz.label('', 'signal'));
    const plot = hud.plot({ label: 'Turning speed', unit: 'rad/s', min: 0, max: 6, seconds: 4, lines: [{ label: 'You', color: 'velocity' }, { label: 'Partner', color: 'signal' }] });
    const at = new Vector3(), axis = new Vector3(), centers = [v(-SIDE, 0, ARM - 0.05), v(SIDE, 0, ARM - 0.05)];
    const arrived = [0, 0];
    const matched = [0, 0, 0]; // m, where the player's weight sat at each high five
    let round = 0, state: 'ready' | 'swing' | 'back' = 'ready', t = 0, tried = false;
    mine.ctrl = slides[0].pos = 0.12;
    a.ctrl = slides[1].pos = ROUNDS[0].a;
    b.ctrl = slides[2].pos = ROUNDS[0].b;

    /** Moment of inertia around the middle: each kilogram counts with its distance squared. */
    const inertia = (i: number) => OWN + (i === 0 ? slides[0].pos ** 2 : slides[1].pos ** 2 + slides[2].pos ** 2);
    const slide = (motor: { ctrl: number }, goal: number, dt: number) => { motor.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, goal - motor.ctrl)); };

    return {
      round: () => round,
      ready: () => state === 'ready',
      step(dt) {
        t += dt;
        controls.weight.enabled = controls.swing.enabled = state === 'ready' && round < ROUNDS.length;
        if (state !== 'swing') slide(mine, controls.weight.value / 100, dt);
        if (round < ROUNDS.length && state !== 'swing') {
          slide(a, ROUNDS[round].a, dt);
          slide(b, ROUNDS[round].b, dt);
        }

        if (state === 'swing') {
          for (let i = 0; i < 2; i++) {
            // Full torque until the hands should meet, then brake.
            if (arrived[i] === 0 && arms[i].pos > SWEEP) arrived[i] = t;
            arms[i].push(arms[i].pos < SWEEP + 0.12 ? TORQUE : -1.2 * arms[i].vel);
            trails[i].add(palms[i].pos, dt);
          }
          plot.push(arms[0].vel, arms[1].vel);
          if (sim.touching(palms[0], palms[1])) {
            sfx('thud');
            sfx('ding');
            viz.pop('High five!', at.set(0, 0, ARM + 0.15), 'goal');
            viz.puff(at.set(0, 0, ARM), undefined, { count: 14, spread: 0.6 });
            faces[0].mood = faces[1].mood = 'happy';
            matched[round] = slides[0].pos;
            round++;
            tried = false;
            state = 'back';
            t = 0;
          } else if (arrived[0] && arrived[1] && t > Math.max(arrived[0], arrived[1]) + 0.35) {
            const early = arrived[0] < arrived[1];
            tell(early ? 'You came too early: your arm is too easy to spin up.' : 'You came too late: your arm is too hard to spin up.');
            faces[0].mood = faces[1].mood = 'worried';
            tried = true;
            state = 'back';
            t = 0;
          }
          return;
        }

        // Turn slowly back to the start and hold still there. The partner goes last, or the hands would block each other.
        for (let i = 0; i < 2; i++) {
          const speed = state === 'back' && (t < 0.5 || (i === 1 && arms[0].pos > SWEEP - 0.5)) ? 0 : Math.max(-2.6, Math.min(2.6, -5 * arms[i].pos));
          arms[i].push(8 * inertia(i) * (speed - arms[i].vel));
        }
        if (state === 'back' && t > 0.8 && Math.abs(arms[0].pos) + Math.abs(arms[1].pos) < 0.02) {
          state = 'ready';
          faces[0].mood = faces[1].mood = 'calm';
          if (!tried && round < ROUNDS.length) tell(ROUNDS[round].say);
        }
        if (state === 'ready' && controls.swing.value && round < ROUNDS.length) {
          state = 'swing';
          t = arrived[0] = arrived[1] = 0;
          for (const trail of trails) trail.clear();
          sfx('whoosh', 0.6);
        }
      },
      progress: () => round / ROUNDS.length,
      live(n) {
        n.m = 1;
        n.r = slides[0].pos;
        n.I_arm = OWN;
        n.I = inertia(0);
        n.partner = inertia(1);
        n.tried = Number(tried);
        n.left = ROUNDS.length - round;
        n.mine = Math.round(matched[1] * 100) / 100; // whole centimetres, as on the slider
        n.a = ROUNDS[1].a;
        n.b = ROUNDS[1].b;
      },
      frame() {
        for (let i = 0; i < 2; i++) {
          twists[i].set(centers[i], axis.set(0, 0, state === 'swing' && arrived[i] === 0 ? TORQUE : 0));
          labels[i].visible = tried; // the first try is a guess, then the measured values help
          labels[i].number(inertia(i), 'kg·m²', 3).at(centers[i], 0.27);
        }
      },
    };
  },

  *solution(s) {
    s.say('Weight close in: my arm comes far too early.');
    yield s.tap('swing');
    yield s.wait(1);
    yield s.until(() => s.run.ready());
    for (const [cm, text] of [
      [34, 'The same distance as the partner: the same turn.'],
      [29, 'Two weights halfway count like one a bit further out.'],
      [41, 'The far weight counts most. Match that one.'],
    ] as const) {
      const now = s.run.round();
      s.say(text);
      yield s.set('weight', cm, 1);
      yield s.wait(0.6);
      yield s.tap('swing');
      yield s.until(() => s.run.round() > now, 5);
      yield s.until(() => s.run.ready() || s.run.round() === 3);
    }
  },
});
