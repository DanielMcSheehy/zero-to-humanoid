import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { FUTURES, Futures, POINTS } from './l6-models-futures.ts';
import { Lines } from './l6-models-lines.ts';

const PAD = 0.75, HOVER = 0.35; // the two places it flies between, and how high it waits there
const HALF = 0.2, GAP = 0.3; // half the wall's thickness, half its gap: a short tunnel
const MASS = 0.5, ARM = 0.075, INERTIA = 0.0012, G = 9.81;
/** The gap: height of its middle, how far it moves up and down, and how long that takes. */
const STILL = { gap: 1, move: 0, seconds: 1 }, MOVES = { gap: 0.65, move: 0.3, seconds: 2.4 };
const NEED = 6, COST = 2; // flights through the wall, and how many of them a crash or an empty battery takes back
const BATTERY = 6; // seconds for one flight
const REST = 1.5; // seconds to look at the next wall
const TOP = 1.55; // height of the posts
const SHOWN = 128; // futures that are drawn
/** Seconds for one plan. Longer futures have more steps, and more ways to go: the work grows much faster than the look.
 * A plan is never followed for more than two thirds of its length. */
const thinking = (ahead: number) => Math.min(0.02 + 0.6 * ahead ** 4, 0.65 * ahead);

export default defineChallenge({
  hook: 'Before each move, this drone tries 512 futures in its head.',
  goal: 'While it flies, set how far ahead it looks. Get it through the wall 6 times.',
  why: 'Walking robots and self-driving cars plan like this many times a second, and use only the first step.',
  hints: ['The thin lines are some of its futures. Red ones crash, the green one is the best.', 'Too short: it cannot see a way over. Too long: it thinks slowly, and the gap has moved.', 'High gap that stands still: about 1.5 s. Moving gap: about 0.5 s, before it flies in.'],
  simplified: 'The planner uses a simple model: a point that can be pushed. The thinking time is set by a rule, not measured.',
  camera: { from: [-0.95, -2.45, 1.1], look: [0, 0, 0.55] },
  mat: { size: [2, 1] },
  controls: {
    ahead: { type: 'slider', label: 'Look ahead', min: 0.2, max: 4, step: 0.1, value: 0.5, unit: 's', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom type="cylinder" size=".13 .02" pos="${-PAD} 0 .02" contype="2" conaffinity="2" material="graphite"/>
      <geom type="cylinder" size=".13 .02" pos="${PAD} 0 .02" contype="2" conaffinity="2" material="graphite"/>
      <geom class="ghost" type="box" size=".014 .014 .75" pos="0 .14 .75" material="steel"/>
      <geom class="ghost" type="box" size=".014 .014 .75" pos="0 -.14 .75" material="steel"/>
      <body name="wall" mocap="true" pos="0 0 ${STILL.gap}">
        <geom name="low" type="box" size="${HALF} .12 .6" pos="0 0 ${-GAP - 0.6}" group="3"/>
        <geom name="high" type="box" size="${HALF} .12 .4" pos="0 0 ${GAP + 0.4}" group="3"/>
        <geom class="ghost" type="box" size="${HALF + 0.004} .125 .012" pos="0 0 ${-GAP - 0.012}" material="wood"/>
        <geom class="ghost" type="box" size="${HALF + 0.004} .125 .012" pos="0 0 ${GAP + 0.012}" material="wood"/>
      </body>
      <body name="drone" pos="${-PAD} 0 .12">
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

  start({ sim, controls, viz, hud, rng, tell, sfx, hold }) {
    const { ahead } = controls;
    const drone = sim.body('drone'), wall = sim.body('wall'), low = sim.geom('low'), high = sim.geom('high');
    const jx = sim.joint('x'), jz = sim.joint('z'), tilt = sim.joint('tilt');
    const left = sim.actuator('left'), right = sim.actuator('right');
    const brain = new Futures(rng), gate = { x: 0, half: HALF, low: 0, high: 0 };
    const face = viz.face(drone, v(0, -0.048, 0), 0.04);
    const zone = viz.zone('ball', v(0.2, 0, 0), v(-PAD, 0, HOVER));
    const fan = viz.add(new Lines(SHOWN * 12));
    const trail = viz.trail('velocity', { beads: 80, every: 0.05, size: 0.007 });
    const rate = hud.gauge({ label: 'New plans', unit: 'per s', min: 0, max: 20, digits: 1, color: 'signal' });
    const battery = hud.gauge({ label: 'Battery', unit: 's', min: 0, max: BATTERY, digits: 0, color: 'electric' });
    const plot = hud.plot({ label: 'Height', unit: 'm', min: 0, max: 1.4, seconds: 7, lines: [{ label: 'Drone', color: 'velocity' }, { label: 'Gap', color: 'goal' }] });
    // The wall is drawn here, from the floor to the gap and from the gap to the top, because its lower part would show under the mat.
    const slab = () => {
      const mesh = viz.add(new Mesh(new BoxGeometry(2 * HALF, 0.24, 1).translate(0, 0, 0.5), new MeshStandardMaterial({ color: 0xa8c8e8, roughness: 0.45 })));
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };
    const below = slab(), above = slab();
    const arrived = hold(0.12), at = v(0, 0, STILL.gap), a = v(0, 0, 0), b = v(0, 0, 0);
    const looks = [0, 0]; // seconds ahead at the last good flight, for the wall that stands still and the one that moves
    let done = 0, clock = 0, age = 0, wait = 0, ax = 0, az = 0, drawn = false, inside = 0, drift = 0;
    let kind: typeof STILL = STILL, more = 0, side = -1, rest = 1, crashed = 0, flying = 0;
    let phase: 'rest' | 'fly' | 'crash' = 'rest';
    /** Down it goes, for this reason. */
    const crash = (why: string) => {
      const lost = Math.min(done, COST);
      tell(`${why}${lost === 0 ? '' : lost === 1 ? ' One flight back.' : ' Two flights back.'}`);
      done -= lost;
      phase = 'crash';
      crashed = 0.7;
    };

    const think = () => {
      const p = drone.pos, look = ahead.value as number;
      gate.low = at.z - GAP;
      gate.high = at.z + GAP;
      // While it rests it still looks at the way across, so that the player sees what it will do.
      const goal = phase === 'rest' ? -side * PAD : zone.pos.x;
      brain.think(p.x, p.z, jx.vel, jz.vel, G * Math.tan(tilt.pos), goal, HOVER, gate, look, age);
      age = 0;
      wait = phase === 'rest' ? 0.15 : thinking(look); // the preview is quicker
      drawn = false;
    };
    /** Stands still over its pad while the wall changes. */
    const settle = () => {
      phase = 'rest';
      rest = REST;
      zone.pos.x = side * PAD;
      brain.forget();
      wait = 0;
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
      flights: () => done,
      moving: () => kind === MOVES,
      step(dt) {
        const over = done === NEED;
        clock += dt;
        const goal = kind.gap + kind.move * Math.sin((2 * Math.PI * clock) / kind.seconds);
        drift = Math.max(-1.2, Math.min(1.2, (goal - at.z) / dt)); // m/s
        at.z += drift * dt;
        wall.place(at);
        plot.push(drone.pos.z, at.z);
        age += dt;
        if (phase === 'crash') {
          left.ctrl = right.ctrl = 0;
          if ((crashed -= dt) > 0) return;
          jx.pos = (side + 1) * PAD;
          jz.pos = HOVER - 0.12;
          tilt.pos = jx.vel = jz.vel = tilt.vel = 0;
          trail.clear();
          sfx('pop', 0.5);
          settle();
        }
        if ((wait -= dt) <= 0) {
          if (phase === 'rest') brain.forget(); // only a preview
          think();
        }
        if (phase === 'rest') {
          // A simple hold over the pad.
          ax = Math.max(-2, Math.min(2, 9 * (side * PAD - drone.pos.x) - 5 * jx.vel));
          az = Math.max(-3, Math.min(3, 14 * (HOVER - drone.pos.z) - 7 * jz.vel));
          inside = arrived(false);
          if (!over && (rest -= dt) <= 0) {
            phase = 'fly';
            flying = 0;
            zone.pos.x = -side * PAD;
            think();
            sfx('whoosh', 0.5);
          }
        } else {
          ax = brain.push(0, age);
          az = brain.push(1, age);
          inside = arrived(zone.contains(drone.pos));
        }
        steer();
        trail.add(drone.pos, dt);
        if (phase === 'rest') return;
        flying += dt;
        if (flying > BATTERY) {
          sfx('thud', 0.6);
          crash((ahead.value as number) < 1.2 ? 'Battery empty: it saw no way through in so short a look.' : 'Battery empty: it thought too long.');
        } else if (sim.touching(drone, low) || sim.touching(drone, high)) {
          sfx('thud');
          viz.pop('Crash!', drone.pos, 'danger');
          crash(thinking(ahead.value as number) < 0.15 ? 'It looked too short a way ahead, and saw the wall too late.'
            : kind === MOVES ? 'While it was still thinking, the gap moved on.' : 'It flew on by an old plan, because the next one took so long.');
        } else if (inside >= 1) {
          viz.pop('Through!', drone.pos, 'goal');
          sfx('ding');
          looks[kind === MOVES ? 1 : 0] = ahead.value as number;
          done++;
          side = -side;
          // One high wall, then two or three that move.
          if (kind === STILL) more = 2 + rng.int(2);
          kind = more-- > 0 ? MOVES : STILL;
          clock = rng.range(0, 3);
          settle();
          if (done < NEED) tell(kind === MOVES ? 'This gap moves up and down.' : 'This gap stands still, but high up.');
        }
      },
      progress: () => done / NEED,
      live(n) {
        n.v = Math.abs(drift);
        n.t_plan = thinking(ahead.value as number);
        n.d = n.v * n.t_plan;
        [n.far, n.near] = looks;
        n.most = (2 * Math.PI * MOVES.move * thinking(looks[1])) / MOVES.seconds;
      },
      frame() {
        below.scale.z = Math.max(0.001, at.z - GAP);
        above.position.z = at.z + GAP;
        above.scale.z = Math.max(0.001, TOP - above.position.z);
        rate.set(1 / thinking(ahead.value as number));
        zone.fill = inside;
        zone.visible = done < NEED;
        fan.visible = done < NEED && phase !== 'crash';
        battery.set(phase === 'fly' ? BATTERY - flying : phase === 'rest' ? BATTERY : 0);
        face.mood = phase === 'crash' ? 'dizzy' : phase === 'fly' ? 'calm' : 'happy';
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
    yield s.wait(3);
    const said = [false, false];
    while (s.run.flights() < NEED) {
      const moving = s.run.moving(), now = s.run.flights();
      if (!said[+moving]) s.say(moving ? 'A moving gap: look less far, so that it plans more often.' : 'Look further ahead: a future over the wall appears.');
      else s.say(moving ? 'It moves: short looks, quick plans.' : 'High and still: time to think, so look far.');
      said[+moving] = true;
      yield s.set('ahead', moving ? 0.5 : 1.6, 0.6);
      yield s.until(() => s.run.flights() !== now, 20);
    }
  },
});
