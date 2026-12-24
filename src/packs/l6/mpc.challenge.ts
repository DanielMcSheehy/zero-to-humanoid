import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { FUTURES, Futures, POINTS } from './l6-models-futures.ts';
import { Lines } from './l6-models-lines.ts';

const HOME = { x: -0.75, z: 0.12 }, GOAL = { x: 0.75, z: 0.35 };
const HALF = 0.04, GAP = 0.25; // half the wall's thickness, half its gap
const MASS = 0.5, ARM = 0.075, INERTIA = 0.0012, G = 9.81;
/** The gap of the wall in each round: height of its middle, how far it moves up and down, and how fast. */
const ROUNDS = [
  { gap: 0.95, move: 0, seconds: 1, back: false, text: '' },
  { gap: 0.55, move: 0.3, seconds: 2.8, back: true, text: 'Now the gap moves, and old plans go wrong quickly. Fly there and back.' },
  { gap: 0.97, move: 0, seconds: 1, back: false, text: 'It stands still again, but higher than before.' },
] as const;
const TOP = 1.5; // height of the posts
const SHOWN = 128; // futures that are drawn
const LIMIT = 7; // seconds for one flight
/** Seconds for one plan. Longer futures have more steps, and more ways to go: the work grows much faster than the look.
 * A plan is never followed for more than two thirds of its length. */
const thinking = (ahead: number) => Math.min(0.02 + 0.6 * ahead ** 4, 0.65 * ahead);

export default defineChallenge({
  hook: 'Before each move, this drone tries 512 futures in its head.',
  goal: 'Set how far ahead it looks, so that it flies through all three walls.',
  why: 'Walking robots and self-driving cars plan like this many times a second, and use only the first step.',
  hints: ['The thin lines are some of its futures. Red ones crash, the green one is the best.', 'Too short: it cannot see a way over. Too long: it thinks slowly, and the gap has moved.', 'High gap: about 1.5 s. Moving gap: about 0.5 s. Then far again.'],
  simplified: 'The planner uses a simple model: a point that can be pushed. The thinking time is set by a rule, not measured.',
  camera: { from: [-0.95, -2.45, 1.1], look: [0, 0, 0.55] },
  mat: { size: [2, 1] },
  controls: {
    ahead: { type: 'slider', label: 'Look ahead', min: 0.2, max: 4, step: 0.1, value: 0.5, unit: 's', keys: ['ArrowLeft', 'ArrowRight'] },
    fly: { type: 'tap', label: 'Fly', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom type="cylinder" size=".13 .02" pos="${HOME.x} 0 .02" contype="2" conaffinity="2" material="graphite"/>
      <geom class="ghost" type="box" size=".014 .014 .75" pos="0 .14 .75" material="steel"/>
      <geom class="ghost" type="box" size=".014 .014 .75" pos="0 -.14 .75" material="steel"/>
      <body name="wall" mocap="true" pos="0 0 ${ROUNDS[0].gap}">
        <geom name="low" type="box" size="${HALF} .12 .6" pos="0 0 ${-GAP - 0.6}" group="3"/>
        <geom name="high" type="box" size="${HALF} .12 .4" pos="0 0 ${GAP + 0.4}" group="3"/>
        <geom class="ghost" type="box" size="${HALF + 0.004} .125 .012" pos="0 0 ${-GAP - 0.012}" material="wood"/>
        <geom class="ghost" type="box" size="${HALF + 0.004} .125 .012" pos="0 0 ${GAP + 0.012}" material="wood"/>
      </body>
      <body name="drone" pos="${HOME.x} 0 ${HOME.z}">
        <inertial pos="0 0 0" mass="${MASS}" diaginertia="${INERTIA} ${INERTIA} ${INERTIA}"/>
        <joint name="x" type="slide" axis="1 0 0"/><joint name="z" type="slide" axis="0 0 1"/><joint name="tilt" axis="0 1 0" damping=".002"/>
        <geom type="box" size=".045 .045 .028" material="shell"/>
        <geom class="ghost" type="box" size=".095 .012 .006" pos="0 0 .012" material="graphite"/>
        ${[-1, 1].map((s) => `
        <geom class="ghost" type="cylinder" size=".012 .014" pos="${s * ARM} 0 .025" material="steel"/>
        <geom type="cylinder" size=".045 .003" pos="${s * ARM} 0 .042" material="glass"/>
        <geom class="ghost" type="capsule" size=".005" fromto="${s * 0.04} -.03 -.03 ${s * 0.05} -.03 -.075" material="graphite"/>
        <geom class="ghost" type="capsule" size=".005" fromto="${s * 0.04} .03 -.03 ${s * 0.05} .03 -.075" material="graphite"/>
        <geom type="sphere" size=".008" pos="${s * 0.05} 0 -.075" contype="2" conaffinity="2" material="rubber"/>
        <site name="${s < 0 ? 'left' : 'right'}" pos="${s * ARM} 0 .04"/>`).join('')}
      </body>
    </worldbody>
    <actuator>
      <motor name="left" site="left" gear="0 0 1 0 0 0" ctrlrange="0 8"/>
      <motor name="right" site="right" gear="0 0 1 0 0 0" ctrlrange="0 8"/>
    </actuator>`),

  start({ sim, controls, viz, hud, rng, tell, fail, sfx, hold }) {
    const { ahead, fly } = controls;
    const drone = sim.body('drone'), wall = sim.body('wall'), low = sim.geom('low'), high = sim.geom('high');
    const jx = sim.joint('x'), jz = sim.joint('z'), tilt = sim.joint('tilt');
    const left = sim.actuator('left'), right = sim.actuator('right');
    const brain = new Futures(rng), gate = { x: 0, half: HALF, low: 0, high: 0 };
    const face = viz.face(drone, v(0, -0.048, 0), 0.04);
    const zone = viz.zone('ball', v(0.2, 0, 0), v(GOAL.x, 0, GOAL.z));
    const fan = viz.add(new Lines(SHOWN * 12));
    const trail = viz.trail('velocity', { beads: 80, every: 0.05, size: 0.007 });
    const rate = hud.gauge({ label: 'New plans', unit: 'per s', min: 0, max: 20, digits: 1, color: 'signal' });
    const plot = hud.plot({ label: 'Height', unit: 'm', min: 0, max: 1.3, seconds: 7, lines: [{ label: 'Drone', color: 'velocity' }, { label: 'Gap', color: 'goal' }] });
    // The wall is drawn here, from the floor to the gap and from the gap to the top, because its lower part would show under the mat.
    const slab = () => {
      const mesh = viz.add(new Mesh(new BoxGeometry(2 * HALF, 0.24, 1).translate(0, 0, 0.5), new MeshStandardMaterial({ color: 0xa8c8e8, roughness: 0.45 })));
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };
    const below = slab(), above = slab();
    const arrived = hold(0.12), at = v(0, 0, ROUNDS[0].gap), a = v(0, 0, 0), b = v(0, 0, 0);
    let turn = 0, t = 0, clock = 0, age = 0, wait = 0, ax = 0, az = 0, drawn = false, inside = 0, drift = 0;
    const looks = [0, 0, 0]; // seconds ahead, for each wall that was passed
    let phase: 'ready' | 'fly' | 'after' = 'ready';

    const home = () => {
      jx.pos = jz.pos = tilt.pos = jx.vel = jz.vel = tilt.vel = 0;
      brain.forget();
      trail.clear();
      phase = 'ready';
      zone.pos.x = GOAL.x;
      age = wait = 0;
      sfx('pop', 0.5);
    };
    const think = () => {
      const p = drone.pos, look = ahead.value as number;
      gate.low = at.z - GAP;
      gate.high = at.z + GAP;
      brain.think(p.x, p.z, jx.vel, jz.vel, G * Math.tan(tilt.pos), zone.pos.x, GOAL.z, gate, look, age);
      age = 0;
      wait = phase === 'ready' ? 0.15 : thinking(look); // the preview on the ground is quicker
      drawn = false;
    };
    /** Tilts and lifts, so that the drone speeds up the way the plan wants. */
    const steer = () => {
      const lift = G + az, want = Math.max(-0.6, Math.min(0.6, Math.atan2(ax, lift)));
      const total = Math.max(0, MASS * lift / Math.max(0.6, Math.cos(tilt.pos)));
      const twist = INERTIA * (900 * (want - tilt.pos) - 55 * tilt.vel);
      left.ctrl = Math.max(0, Math.min(8, total / 2 + twist / (2 * ARM)));
      right.ctrl = Math.max(0, Math.min(8, total / 2 - twist / (2 * ARM)));
    };

    return {
      turn: () => turn,
      ready: () => phase === 'ready',
      step(dt) {
        const over = turn === ROUNDS.length, round = ROUNDS[Math.min(turn, ROUNDS.length - 1)];
        ahead.enabled = fly.enabled = phase === 'ready' && !over;
        clock += dt;
        const goal = round.gap + round.move * Math.sin((2 * Math.PI * clock) / round.seconds);
        drift = Math.max(-1.2, Math.min(1.2, (goal - at.z) / dt)); // m/s
        at.z += drift * dt;
        wall.place(at);
        plot.push(drone.pos.z, at.z);
        age += dt;
        t += dt;
        if ((wait -= dt) <= 0) {
          if (phase === 'ready') brain.forget(); // only a preview
          think();
        }
        if (phase === 'ready') {
          left.ctrl = right.ctrl = 0;
          inside = arrived(false);
          if (!fly.value || over) return;
          phase = 'fly';
          t = 0;
          think();
          sfx('whoosh', 0.5);
        }
        ax = brain.push(0, age);
        az = brain.push(1, age);
        steer();
        trail.add(drone.pos, dt);
        if (phase === 'after') {
          inside = arrived(false);
          if (t > 1.2 && !over) home();
          return;
        }
        inside = arrived(zone.contains(drone.pos));
        if (sim.touching(drone, low) || sim.touching(drone, high)) {
          sfx('thud');
          fail(thinking(ahead.value as number) < 0.2 ? 'Crash: it looked too short a way ahead and saw the wall too late.'
            : round.move > 0 ? 'Crash: it was still thinking while the gap moved.' : 'Crash: it flew on by an old plan, because the next one took so long.');
          phase = 'after';
          t = 0;
        } else if (inside >= 1 && round.back && zone.pos.x > 0) {
          viz.pop('Now back!', drone.pos, 'goal');
          sfx('ding');
          zone.pos.x = -GOAL.x;
          inside = arrived(false);
          t = 0;
        } else if (inside >= 1) {
          viz.pop('Through!', drone.pos, 'goal');
          sfx('ding');
          looks[turn] = ahead.value as number;
          turn++;
          if (turn < ROUNDS.length) tell(ROUNDS[turn].text);
          phase = 'after';
          t = 0;
        } else if (t > LIMIT) {
          tell((ahead.value as number) < 1.4 ? 'Stuck: it sees no way over the wall in so short a time.' : 'Stuck: a long look takes long to think, so its plans come too rarely.');
          home();
        }
      },
      progress: () => turn / ROUNDS.length,
      live(n) {
        n.v = Math.abs(drift);
        n.t_plan = thinking(ahead.value as number);
        n.d = n.v * n.t_plan;
        [n.far, n.near] = looks;
        n.most = (2 * Math.PI * ROUNDS[1].move * thinking(looks[1])) / ROUNDS[1].seconds;
      },
      frame() {
        below.scale.z = Math.max(0.001, at.z - GAP);
        above.position.z = at.z + GAP;
        above.scale.z = Math.max(0.001, TOP - above.position.z);
        rate.set(1 / thinking(ahead.value as number));
        zone.fill = inside;
        zone.visible = turn < ROUNDS.length;
        fan.visible = turn < ROUNDS.length;
        face.mood = phase === 'after' ? 'happy' : phase === 'fly' ? 'calm' : 'happy';
        if (drawn) return;
        drawn = true;
        fan.empty();
        const { paths, hits, best } = brain;
        for (let n = 1; n <= SHOWN; n++) {
          // The best one last and thick; of the others every second point is enough.
          const i = n === SHOWN ? best : Math.floor((n * FUTURES) / SHOWN), chosen = i === best;
          const color = chosen ? QUANTITY.goal : hits[i] ? QUANTITY.danger : 0xf5f6fa;
          a.set(drone.pos.x, 0, drone.pos.z);
          for (let k = 1; k < POINTS; k += 2) {
            const o = 2 * (i * POINTS + k);
            if (paths[o + 1] < 0.01 || paths[o + 1] > 1.4 || Math.abs(paths[o]) > 1.2) break;
            fan.piece(a, b.set(paths[o], 0, paths[o + 1]), chosen ? 0.008 : hits[i] ? 0.0013 : 0.0025, color);
            a.copy(b);
          }
        }
      },
    };
  },

  *solution(s) {
    s.say('Looking half a second ahead, it sees no way over the wall.');
    yield s.wait(0.5);
    yield s.tap('fly');
    yield s.wait(0.5);
    yield s.until(() => s.run.ready());
    for (const [ahead, text] of [
      [1.5, 'Look further ahead: a future over the wall appears.'],
      [0.5, 'A moving gap: look less far, so that it plans more often.'],
      [1.5, 'High and still: time to think, so look far again.'],
    ] as const) {
      s.say(text);
      yield s.wait(0.1);
      yield s.set('ahead', ahead, 0.8);
      yield s.wait(0.6);
      yield s.tap('fly');
      yield s.wait(0.5);
      yield s.until(() => s.run.ready() || s.run.turn() === ROUNDS.length);
    }
  },
});
