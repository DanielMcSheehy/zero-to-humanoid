import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

/**
 * The rounds: your weight and the partner's weights in kg, and cases as distances in cm: the partner's, then the match.
 * Every try draws another case, also after a miss, so that only working it out helps. Two answers in a row are
 * at least `apart` cm from each other, so that the last one never helps.
 */
const ROUNDS = [
  { mine: 1, theirs: [4], apart: 5, cases: [[12, 24], [13, 26], [14, 28], [15, 30], [16, 32], [17, 34], [18, 36], [19, 38]], say: '', why: 'More mass counts too, but distance counts squared.' },
  { mine: 1, theirs: [1, 1], apart: 5, cases: [[15, 20, 25], [18, 24, 30], [20, 21, 29], [21, 28, 35], [24, 32, 40], [23, 27, 35.5], [16, 18, 24]], say: 'Now two weights of 1 kg. Each one counts.', why: 'Square each distance, then add the squares.' },
  { mine: 4, theirs: [1], apart: 3, cases: [[30, 15], [32, 16], [34, 17], [36, 18], [38, 19], [40, 20], [42, 21]], say: 'Now you carry 4 kg, and the partner only 1 kg.', why: 'Your 4 kg count four times, distance counts squared.' },
] as const;
const SIDE = 0.5; // from the middle of the scene to each robot
const REACH = 0.48; // from the robot to its palm
const SWEEP = 150 / 57.3; // from the start to the high five
const TORQUE = 0.45; // N·m, the same for both motors
const ARM = 0.34; // height of the arms
const NEAR = 0.07, FAR = 0.42;
const CORNER = { x: 0.1, y: -0.5 }, GAP = 0.02; // where the squares on the mat begin, left and right of the middle
const OWN = 0.016; // kg·m², an arm without its weights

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
    <geom name="${name}_palm" type="box" size=".025 .022 .05" pos="${REACH} 0 .01" mass=".03" contype="1" conaffinity="1" material="${look}"/>
    ${weights.map((w) => `<body name="${w}"><joint name="${w}" type="slide" axis="1 0 0" range="0 .45"/>
      <inertial pos="0 0 0" mass="1" diaginertia=".0002 .0002 .0002"/>
      <geom name="${w}_1" type="cylinder" size=".045 .022" euler="0 90 0" material="${w === 'mine' ? 'player' : 'iron'}"/>
      <geom name="${w}_4" type="cylinder" size=".063 .045" euler="0 90 0" material="${w === 'mine' ? 'player' : 'iron'}"/></body>`).join('')}
  </body>`;

export default defineChallenge({
  hook: 'High five! Two equal motors, but one arm always comes late.',
  goal: 'Slide your weight so that both hands meet. Three high fives!',
  why: 'Weight far out makes an arm slow to start and stop, so robots keep heavy motors close to the body.',
  hints: ['Each square on the mat is one kilogram, as wide as its distance from the robot.', 'All your squares together must cover as much mat as all of the partner’s.', 'Four times the mass is like twice the distance. 15 and 20 cm together are like 25 cm.'],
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
    <actuator>${['mine', 'a', 'b'].map((w) => `<position name="${w}" joint="${w}" kp="20000" dampratio="1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const arms = [sim.joint('you'), sim.joint('partner')], palms = [sim.geom('you_palm'), sim.geom('partner_palm')];
    const mine = sim.actuator('mine'), a = sim.actuator('a'), b = sim.actuator('b');
    const slides = [sim.joint('mine'), sim.joint('a'), sim.joint('b')];
    const faces = [viz.face(sim.body('you_base'), v(0, -0.067, 0.44), 0.055), viz.face(sim.body('partner_base'), v(0, -0.067, 0.44), 0.055)];
    viz.zone('ball', v(0.1, 0, 0), v(0, 0, ARM + 0.01));
    const twists = [0, 1].map(() => viz.twist('torque', { full: 0.7, radius: 0.13 }));
    const trails = [0, 1].map(() => viz.trail('velocity', { beads: 40, every: 0.06 }));
    const bodies = ['mine', 'a', 'b'].map((name) => sim.body(name)), tags = bodies.map(() => viz.label('', 'signal'));
    const looks = ['mine', 'a', 'b'].map((name) => [1, 4].map((kg) => ({ kg, mesh: viz.scene.meshes[sim.geom(`${name}_${kg}`).id]! })));
    const plot = hud.plot({ label: 'Turning speed', unit: 'rad/s', min: 0, max: 6, seconds: 4, lines: [{ label: 'You', color: 'velocity' }, { label: 'Partner', color: 'signal' }] });
    const at = new Vector3(), axis = new Vector3(), centers = [v(-SIDE, 0, ARM - 0.05), v(SIDE, 0, ARM - 0.05)];
    const arrived = [0, 0];
    const goals = [0.12, 0, 0]; // m, where the three weights belong now
    const kg = [1, 4, 0]; // their masses; 0 is not there
    let round = 0, missed = false, state: 'ready' | 'swing' | 'back' = 'ready', t = 0, answer = 0, dealt = true, said = 0;

    /** The next case of this round. The place where the weight sits now never fits it, and if possible the last answer was another one. */
    const deal = () => {
      const { mine: own, theirs, cases, apart } = ROUNDS[round], last = answer;
      const far = (cm: number) => (one: readonly number[]) => Math.abs(one[one.length - 1] - cm) >= apart;
      const open = (cases as readonly (readonly number[])[]).filter(far(goals[0] * 100)), other = open.filter(far(last)), some = rng.pick(other.length > 0 ? other : open);
      answer = some[some.length - 1];
      kg[0] = own;
      kg[1] = theirs[0];
      kg[2] = theirs.length > 1 ? theirs[1]! : 0;
      goals[1] = some[0] / 100;
      goals[2] = kg[2] ? some[1] / 100 : 0;
      for (let i = 0; i < 3; i++) {
        sim.model.body_mass[bodies[i].id] = Math.max(kg[i], 0.001);
        for (const { kg: size, mesh } of looks[i]) mesh.visible = size === kg[i];
        tags[i].visible = kg[i] > 0;
        tags[i].text = i === 0 ? `${kg[i]} kg` : `${kg[i]} kg, ${some[i - 1]} cm`;
      }
      dealt = true;
    };
    deal();
    mine.ctrl = slides[0].pos = goals[0];
    a.ctrl = slides[1].pos = goals[1];
    b.ctrl = slides[2].pos = goals[2];

    // Every kilogram lies on the mat as a square, as wide as its distance: the tiles of the lesson. Equal areas are equal inertias.
    const flat = new PlaneGeometry(1, 1);
    const squares = (['player', 'signal'] as const).map((color) => Array.from({ length: 4 }, () =>
      viz.add(new Mesh(flat, new MeshBasicMaterial({ color: QUANTITY[color], transparent: true, opacity: 0.6, depthWrite: false })))));
    const put = (square: Mesh, x: number, y: number, wide: number) => {
      square.position.set(x + wide / 2, y + wide / 2, 0.003);
      square.scale.set(wide, wide, 1);
      square.visible = true;
    };
    /** Yours grow to the left, two by two. The partner's stand in a row. */
    const lay = () => {
      for (const side of squares) for (const square of side) square.visible = false;
      const wide = slides[0].pos;
      for (let k = 0; k < kg[0]; k++) put(squares[0][k], -CORNER.x - wide - (k % 2) * (wide + GAP), CORNER.y + (k >> 1) * (wide + GAP), wide);
      let x = CORNER.x, n = 0;
      for (let i = 1; i < 3; i++) for (let k = 0; k < kg[i]; k++) {
        put(squares[1][n++], x, CORNER.y, slides[i].pos);
        x += slides[i].pos + GAP;
      }
    };

    /** Moment of inertia around the middle: each kilogram counts with its distance squared. */
    const inertia = (i: number) => OWN + (i === 0 ? kg[0] * slides[0].pos ** 2 : kg[1] * slides[1].pos ** 2 + kg[2] * slides[2].pos ** 2);
    /** Weights and arms are at their places and at rest, so that the start is fair. */
    const settled = () => Math.abs(slides[0].pos - goals[0]) + Math.abs(slides[1].pos - goals[1]) + Math.abs(slides[2].pos - goals[2]) < 0.004
      && Math.abs(arms[0].pos) + Math.abs(arms[1].pos) < 0.01 && Math.abs(arms[0].vel) + Math.abs(arms[1].vel) < 0.02;
    const slide = (motor: { ctrl: number }, goal: number, dt: number) => { motor.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, goal - motor.ctrl)); };

    return {
      round: () => round,
      ready: () => state === 'ready',
      settled,
      /** What the labels say, for the solution: kg and metres. */
      yours: () => kg[0],
      partner: () => kg[1] * goals[1] ** 2 + kg[2] * goals[2] ** 2,
      step(dt) {
        t += dt;
        controls.weight.enabled = state === 'ready' && round < ROUNDS.length;
        controls.swing.enabled = controls.weight.enabled && settled(); // the weights are where the labels say
        if (state !== 'swing') {
          goals[0] = controls.weight.value / 100;
          slide(mine, goals[0], dt);
          slide(a, goals[1], dt);
          slide(b, goals[2], dt);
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
            round++;
            missed = false;
            dealt = false;
            state = 'back';
            t = 0;
          } else if (arrived[0] && arrived[1] && t > Math.max(arrived[0], arrived[1]) + 0.35) {
            const early = arrived[0] < arrived[1];
            faces[0].mood = faces[1].mood = 'worried';
            state = 'back';
            t = 0;
            // A lone miss is free. Two in a row cost a round, so guessing leads nowhere.
            const back = missed && round > 0;
            tell(`${early ? 'Too early: your arm has less inertia.' : 'Too late: your arm has more inertia.'} ${back ? 'Second miss in a row: one high five is gone.' : ROUNDS[round].why}`);
            missed = !missed;
            if (back) round--;
            dealt = false;
          }
          return;
        }

        if (!dealt && t > 0.9 && round < ROUNDS.length) deal();
        // Turn slowly back to the start and hold still there. The partner goes last, or the hands would block each other.
        for (let i = 0; i < 2; i++) {
          const speed = state === 'back' && (t < 0.5 || (i === 1 && arms[0].pos > SWEEP - 0.5)) ? 0 : Math.max(-2.6, Math.min(2.6, -5 * arms[i].pos));
          arms[i].push(8 * inertia(i) * (speed - arms[i].vel));
        }
        if (state === 'back' && dealt && t > 0.9 && Math.abs(arms[0].pos) + Math.abs(arms[1].pos) < 0.02) {
          state = 'ready';
          faces[0].mood = faces[1].mood = 'calm';
          if (round > said && round < ROUNDS.length) tell(ROUNDS[said = round].say);
        }
        if (state === 'ready' && controls.swing.value && settled() && round < ROUNDS.length) {
          state = 'swing';
          for (const arm of arms) arm.pos = arm.vel = 0;
          t = arrived[0] = arrived[1] = 0;
          for (const trail of trails) trail.clear();
          sfx('whoosh', 0.6);
        }
      },
      progress: () => round / ROUNDS.length,
      live(n) {
        n.m = kg[0];
        n.r = slides[0].pos;
        n.I_arm = OWN;
        n.I = inertia(0);
        n.left = ROUNDS.length - round;
        n.mine = goals[0];
        n.kg_a = kg[1];
        n.a = goals[1];
        n.kg_b = kg[2];
        n.b = goals[2];
      },
      frame() {
        for (let i = 0; i < 2; i++) twists[i].set(centers[i], axis.set(0, 0, state === 'swing' && arrived[i] === 0 ? TORQUE : 0));
        for (let i = 0; i < 3; i++) tags[i].at(bodies[i].pos, i === 2 ? 0.12 : -0.12);
        lay();
      },
    };
  },

  *solution(s) {
    s.say('My weight at the same place as the partner’s: too early, because mine is lighter.');
    yield s.set('weight', 16, 0.6);
    yield s.until(() => s.run.settled());
    yield s.tap('swing');
    yield s.wait(1);
    yield s.until(() => s.run.ready());
    for (const text of ['4 kg against 1 kg: mine goes twice as far out, because 2 × 2 = 4.', 'Two weights: square each distance, add the squares, take the root.', 'Now mine is the heavy one: half the distance will do.']) {
      const now = s.run.round();
      s.say(text);
      yield s.wait(0.2);
      yield s.set('weight', Math.round(100 * Math.sqrt(s.run.partner() / s.run.yours())), 1);
      yield s.wait(0.2);
      yield s.until(() => s.run.settled());
      yield s.tap('swing');
      yield s.until(() => s.run.round() > now, 5);
      yield s.until(() => s.run.ready() || s.run.round() === 3);
    }
  },
});
