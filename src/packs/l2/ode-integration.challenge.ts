import { InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Path } from './l2-signals-path.ts';

const TOP = 0.12; // height of the air table
const START = -0.62, GATE = 0.6; // x of the launcher and of the glove
const SPEED = 0.8; // m/s
const SOFT = 0.05; // metres: rounds off the pull right above a magnet
const MOST = 80; // slices that can be drawn
/** Where each puck starts (y), the magnets under the table (x, y, strength in m³/s²), and the seconds that one look at the force takes. */
const ROUNDS = [
  { y: -0.2, magnets: [[0, 0.06, 0.046]], look: 0.02, say: '' },
  { y: 0.26, magnets: [[0.09, 0.03, 0.08]], look: 0.02, say: 'A stronger magnet: a sharper bend.' },
  { y: -0.24, magnets: [[-0.05, 0.02, 0.05]], look: 0.055, say: 'A gentle bend, but the robot is busy: each look takes 55 ms.' },
] as const;
interface State { x: number; y: number; vx: number; vy: number }

export default defineChallenge({
  hook: 'To see the future, a robot walks there in small steps of time.',
  goal: 'Choose how the robot looks ahead. Catch three pucks in a row.',
  why: 'Every simulator works like this. This game steps its physics forward hundreds of times a second.',
  hints: [
    'Big slices cut the corners. Tiny slices are true, but take too long to think through.',
    'Slices near 30 ms catch the first puck, but not the second.',
    'Peek halfway is far more exact: 60 ms for the sharp bend, 150 ms when looks are slow.',
  ],
  simplified: 'The magnets pull with a simple distance law, and each look at the force takes the robot a fixed time.',
  camera: { from: [0, -1.45, 1.75], look: [0.02, -0.02, 0.1] },
  mat: { size: [1.9, 1.2] },
  controls: {
    slice: { type: 'slider', label: 'Time slice', min: 10, max: 300, value: 200, step: 5, unit: 'ms', keys: ['ArrowLeft', 'ArrowRight'] },
    method: { type: 'choice', label: 'Each slice', options: { euler: 'Straight step', midpoint: 'Peek halfway' }, value: 'euler' },
    launch: { type: 'tap', label: 'Launch', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/><default class="solid"><geom contype="1" conaffinity="1" solref=".01 1"/></default></default>
    <worldbody>
      <geom type="box" size=".78 .44 .05" pos="0 0 ${TOP - 0.05}" material="shell"/>
      <geom class="solid" type="box" size=".78 .012 .02" pos="0 .43 ${TOP + 0.02}" material="wood"/>
      <geom class="solid" type="box" size=".78 .012 .02" pos="0 -.43 ${TOP + 0.02}" material="wood"/>
      <geom class="solid" type="box" size=".012 .44 .02" pos=".77 0 ${TOP + 0.02}" material="wood"/>
      <geom type="box" size=".012 .44 .02" pos="-.77 0 ${TOP + 0.02}" material="wood"/>
      ${[0, 1].map((i) => `<body name="magnet_${i}" mocap="true" pos="0 0 ${TOP}">
        <geom type="cylinder" size=".05 .0015" material="iron"/><geom type="cylinder" size=".034 .002" material="rose"/></body>`).join('')}
      <body name="launcher" pos="${START - 0.075} 0 ${TOP + 0.03}">
        <joint name="launcher" type="slide" axis="0 1 0" armature=".1"/>
        <geom type="box" size=".035 .05 .03" mass=".2" material="graphite"/><geom type="cylinder" size=".018 .015" pos=".035 0 0" euler="0 90 0" mass=".05" material="steel"/>
      </body>
      <body name="puck" pos="${START} 0 ${TOP + 0.017}">
        <joint name="px" type="slide" axis="1 0 0"/><joint name="py" type="slide" axis="0 1 0"/>
        <geom name="puck" class="solid" type="cylinder" size=".032 .014" mass=".2" friction="0" material="brass"/>
      </body>
      <body name="glove" pos="${GATE} 0 ${TOP + 0.022}">
        <joint name="glove" type="slide" axis="0 1 0" range="-.34 .34"/>
        <geom name="pocket" class="solid" type="box" size=".012 .075 .018" pos=".055 0 0" mass=".1" material="sky"/>
        <geom class="solid" type="box" size=".045 .008 .018" pos=".02 .085 0" mass=".05" material="sky"/>
        <geom class="solid" type="box" size=".045 .008 .018" pos=".02 -.085 0" mass=".05" material="sky"/>
        <geom type="box" size=".035 .05 .045" pos=".105 0 .055" mass=".2" material="shell"/>
      </body>
    </worldbody>
    <actuator>
      <position name="glove" joint="glove" kp="150" dampratio="1" forcerange="-12 12"/>
      <position name="launcher" joint="launcher" kp="60" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const px = sim.joint('px'), py = sim.joint('py'), puck = sim.body('puck'), puckGeom = sim.geom('puck'), pocket = sim.geom('pocket');
    const glove = sim.actuator('glove'), gloveBody = sim.body('glove'), launcher = sim.actuator('launcher');
    const magnets = [sim.body('magnet_0'), sim.body('magnet_1')];
    const face = viz.face(gloveBody, v(0.105, -0.053, 0.06), 0.042);
    const trail = viz.trail('velocity', { beads: 60, every: 0.03, size: 0.008 });
    const force = viz.arrow('force', { scale: 0.3 }), price = hud.gauge({ label: 'One look takes', unit: 'ms', min: 0, max: 60, color: 'signal', digits: 0 }), looks = viz.label('', 'signal');
    const path = viz.add(new Path(MOST, 0.0035, QUANTITY.signal));
    const beads = viz.add(new InstancedMesh(new SphereGeometry(0.0095, 12, 8), new MeshStandardMaterial({ color: QUANTITY.signal, roughness: 0.4 }), MOST + 1));
    beads.count = 0;
    beads.frustumCulled = false;
    const m = new Matrix4(), a = v(0, 0, TOP + 0.02), b = v(0, 0, TOP + 0.02), pull = v(0, 0, 0), spot = new Vector3(), at = new Vector3(0, 0, TOP);
    const guess: State = { x: 0, y: 0, vx: 0, vy: 0 };
    let caught = 0, state: 'ready' | 'fly' | 'after' = 'ready', t = 0, thinking = false, used = 0, slices = 0, exit = NaN, slice = 0.1, peek = false, flight = 0;
    const worked = [0, 0, 0]; // slice that caught each puck, for the lesson

    /** Acceleration by the magnets at a place: the same rule for the real puck and for the forecast. */
    const field = (x: number, y: number) => {
      pull.x = pull.y = 0;
      const list = ROUNDS[Math.min(caught, 2)].magnets;
      for (let i = 0; i < list.length; i++) {
        const dx = list[i][0] - x, dy = list[i][1] - y, r2 = dx * dx + dy * dy + SOFT * SOFT, k = list[i][2] / (r2 * Math.sqrt(r2));
        pull.x += k * dx;
        pull.y += k * dy;
      }
    };
    const bead = () => {
      if (beads.count > MOST) return;
      beads.setMatrixAt(beads.count++, m.makeTranslation(guess.x, guess.y, TOP + 0.02));
      beads.instanceMatrix.needsUpdate = true;
    };
    /** One slice of the forecast. Straight: use the speed and the pull at its start. Peek: use those halfway through. */
    const advance = () => {
      a.x = guess.x;
      a.y = guess.y;
      field(guess.x, guess.y);
      let ux = guess.vx, uy = guess.vy;
      if (peek) {
        const h = slice / 2;
        ux += pull.x * h;
        uy += pull.y * h;
        field(guess.x + guess.vx * h, guess.y + guess.vy * h);
      }
      guess.x += ux * slice;
      guess.y += uy * slice;
      guess.vx += pull.x * slice;
      guess.vy += pull.y * slice;
      b.x = guess.x;
      b.y = guess.y;
      path.piece(a, b);
      bead();
      slices++;
      if (guess.x >= GATE) {
        exit = a.y + ((b.y - a.y) * (GATE - a.x)) / (b.x - a.x);
        thinking = false;
        sfx('tap', 0.5);
      } else if (Math.abs(guess.y) > 0.45 || guess.x < -0.8) thinking = false;
    };
    const setUp = () => {
      state = 'ready';
      t = 0;
      const round = ROUNDS[Math.min(caught, 2)];
      for (let i = 0; i < 2; i++) {
        const spec = i < round.magnets.length ? round.magnets[i] : undefined;
        at.x = spec ? spec[0] : 0;
        at.y = spec ? spec[1] : 0;
        at.z = spec ? TOP : TOP - 0.05; // hidden inside the table
        magnets[i].place(at);
      }
      px.pos = px.vel = py.vel = 0;
      py.pos = round.y;
      glove.ctrl = 0;
      // How long the real puck flies to the glove, from very fine slices.
      const h = 0.001, s = { x: START, y: round.y, vx: SPEED, vy: 0 };
      for (flight = 0; s.x < GATE && flight < 3; flight += h) {
        field(s.x, s.y);
        s.x += (s.vx += pull.x * h) * h;
        s.y += (s.vy += pull.y * h) * h;
      }
    };
    setUp();
    sim.joint('launcher').pos = launcher.ctrl = ROUNDS[0].y;
    const miss = () => {
      state = 'after';
      t = 0;
      face.mood = 'dizzy';
      sfx('thud');
      tell(thinking ? 'Too late: with so many looks the robot was still thinking. Bigger slices need fewer.'
        : 'Wrong place: the forecast cuts the corner. Compare the dark line with the blue one.');
      caught = 0;
    };
    return {
      caught: () => caught,
      ready: () => state === 'ready',
      step(dt) {
        t += dt;
        controls.launch.enabled = state === 'ready' && t > 0.4;
        if (state === 'ready') {
          px.pos = px.vel = py.vel = 0;
          py.pos = launcher.ctrl = ROUNDS[Math.min(caught, 2)].y;
          if (controls.launch.value && caught < 3) {
            state = 'fly';
            t = used = slices = 0;
            exit = NaN;
            thinking = true;
            slice = controls.slice.value / 1000;
            peek = controls.method.value === 'midpoint';
            guess.x = START;
            guess.y = py.pos;
            guess.vx = px.vel = SPEED;
            guess.vy = 0;
            path.empty();
            beads.count = 0;
            bead();
            trail.clear();
            face.mood = 'calm';
            sfx('whoosh', 0.6);
          }
        }
        if (state !== 'fly') {
          if (state === 'after' && t > 1.3 && caught < 3) {
            setUp();
            if (ROUNDS[caught].say) tell(ROUNDS[caught].say);
          }
          return;
        }
        const cost = peek ? 2 : 1, { look } = ROUNDS[Math.min(caught, 2)];
        while (thinking && (used + cost) * look <= t) {
          used += cost;
          advance();
        }
        if (!Number.isNaN(exit)) glove.ctrl = Math.max(-0.33, Math.min(0.33, exit));
        const { pos } = puck;
        field(pos.x, pos.y);
        px.push(0.2 * pull.x);
        py.push(0.2 * pull.y);
        trail.add(pos, dt);
        if (sim.touching(puckGeom, pocket)) {
          worked[caught] = slice;
          caught++;
          state = 'after';
          t = 0;
          face.mood = 'happy';
          sfx('ding');
          viz.pop(`Caught ${caught}!`, spot.copy(pos).setZ(0.3), 'goal');
        } else if (t > 2.4 || pos.x > GATE + 0.09 || px.vel < 0) miss();
      },
      live(n) {
        const plan = controls.slice.value / 1000, each = controls.method.value === 'midpoint' ? 2 : 1;
        n.n = state === 'ready' ? each * Math.ceil(flight / plan) : used;
        n.look = ROUNDS[Math.min(caught, 2)].look;
        n.think = n.n * n.look;
        n.flight = flight;
        n.sharp = worked[1];
        n.slow = worked[2];
      },
      progress: () => caught / 3,
      frame() {
        price.set(1000 * ROUNDS[Math.min(caught, 2)].look);
        looks.visible = state !== 'ready';
        looks.number(used, 'looks').at(gloveBody.pos, 0.17);
        const { pos } = puck;
        force.visible = false;
        if (state === 'fly') force.set(spot.copy(pos).setZ(TOP + 0.04), at.set(0.2 * pull.x, 0.2 * pull.y, 0));
      },
    };
  },

  *solution(s) {
    s.say('Big slices: quick, but the forecast cuts the corner.');
    yield s.wait(0.6);
    yield s.tap('launch');
    yield s.wait(1);
    yield s.until(() => s.run.ready());
    s.say('Finer slices follow the bend, and are ready just in time.');
    yield s.set('slice', 30, 0.8);
    yield s.tap('launch');
    yield s.until(() => s.run.caught() === 1, 4);
    s.say('Sharper bend. Even finer would be too slow, so peek halfway instead.');
    yield s.until(() => s.run.ready());
    yield s.set('method', 'midpoint');
    yield s.set('slice', 60, 0.8);
    yield s.tap('launch');
    yield s.until(() => s.run.caught() === 2, 4);
    s.say('Now every look is slow, but the bend is gentle: bigger slices.');
    yield s.until(() => s.run.ready());
    yield s.set('slice', 150, 0.8);
    yield s.wait(0.3);
    yield s.tap('launch');
    yield s.until(() => s.run.caught() === 3, 4);
  },
});
