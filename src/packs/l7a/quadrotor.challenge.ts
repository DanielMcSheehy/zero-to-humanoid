import { bench, defineChallenge, v } from '@kit';
import { SHOW } from './l7a-wheels-parts.ts';

const KG = 1, PARCEL = 0.06, G = 9.81;
const ARM = 0.15, DEEP = 0.1; // metres from the middle to a rotor, along x and y
const IDLE = 0.92, BOOST = 1; // share of its own weight that it carries by itself, N more from a boosted pair
const LEVEL = 0.9, STEADY = 0.25; // flight computer: N·m per rad of tilt, N·m·s. One faster side holds a lean of 10 degrees: calm enough for one mouse and a reaction of 0.3 s
const DOWN = 0.9; // seconds on the ground after a crash
const DRAG = 3.2, LAG = 0.05; // air: N per m/s; seconds until a rotor follows
const LEG = 0.1; // from the middle to the ground when it stands
const RING = v(-0.35, 0, 0.72), PICK = 0.72, DROP = -0.78, WALL = 0.42;

export default defineChallenge({
  hook: 'No wings, no rudder. Just four propellers. So how does it go sideways?',
  goal: 'Hover 1 s in the green ball, fetch the parcel, bring it to the pad.',
  why: 'A drone steers with rotor speed alone: tilt to move, tilt back to stop, and add thrust, because tilting costs lift.',
  simplified: 'Rotor thrust and air drag are a small force model. The drone can only fly in one plane, left, right, up and down.',
  hints: ['Left rotors faster, right ones slower: that side rises, and it slides to the right.', 'To stop, tap the other side. All four faster climb over the wall.', 'Leaning costs lift. Climb high first, then lean, and climb again when it sinks.'],
  camera: { from: [0, -2.75, 1.0], look: [0, 0, 0.42] },
  mat: { size: [2.4, 0.8] },
  controls: {
    left: { type: 'hold', label: 'Left faster', key: 'ArrowLeft' },
    right: { type: 'hold', label: 'Right faster', key: 'ArrowRight' },
    all: { type: 'hold', label: 'All four faster', key: 'ArrowUp' },
  },
  mjcf: bench(`${SHOW}<default><default class="part"><geom contype="1" conaffinity="0"/></default></default>
  <worldbody>
    <geom name="wall" type="box" size=".025 .22 ${WALL / 2}" pos="0.2 0 ${WALL / 2}" material="wood"/>
    <geom class="show" type="cylinder" size=".17 .004" pos="${PICK} 0 .004" material="stone"/>
    <body name="drone" pos="${DROP} 0 ${LEG}">
      <joint name="x" type="slide" axis="1 0 0"/><joint name="z" type="slide" axis="0 0 1"/><joint name="tilt" axis="0 1 0"/>
      <inertial pos="0 0 0" mass="${KG}" diaginertia=".012 .012 .02"/>
      <geom class="show" type="box" size=".06 .045 .028" material="shell"/>
      <geom class="show" type="box" size=".02 .02 .012" pos="0 0 -.036" material="iron"/>
      ${[1, -1].map((sy) => `<geom class="show" type="capsule" size=".008" fromto="${-ARM} ${-sy * DEEP} .01 ${ARM} ${sy * DEEP} .01" material="graphite"/>`).join('')}
      ${[1, -1].map((sx) => [1, -1].map((sy) => `
        <geom class="part" type="capsule" size=".006" fromto="${sx * 0.05} ${sy * 0.04} -.01 ${sx * 0.12} ${sy * 0.07} ${-LEG + 0.006}" material="steel"/>
        <geom class="show" type="cylinder" size=".016 .018" pos="${sx * ARM} ${sy * DEEP} .02" material="steel"/>
        <geom name="disc${sx}${sy}" class="part" type="cylinder" size=".075 .003" pos="${sx * ARM} ${sy * DEEP} .045" material="glass"/>
        <body name="blade${sx}${sy}" pos="${sx * ARM} ${sy * DEEP} .045"><joint name="blade${sx}${sy}" axis="0 0 1" armature=".00001"/>
          <geom class="show" type="box" size=".07 .007 .002" material="graphite"/></body>`).join('')).join('')}
    </body>
    <body name="parcel" pos="${PICK} 0 .036"><freejoint/>
      <geom class="part" type="box" size=".04 .04 .035" mass="${PARCEL}" material="wood"/>
      <geom class="show" type="box" size=".041 .01 .036" material="rose"/></body>
  </worldbody>
  <equality><weld name="hook" body1="drone" body2="parcel" active="false" solref=".06 1"/></equality>`),
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const drone = sim.body('drone'), right = sim.joint('x'), high = sim.joint('z'), tilt = sim.joint('tilt'), parcel = sim.body('parcel'), hook = sim.equality('hook'), floor = sim.geom('floor'), wall = sim.geom('wall');
    const rotors = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => ({
      sx, sy, disc: sim.geom(`disc${sx}${sy}`), blade: sim.joint(`blade${sx}${sy}`), thrust: 0, at: v(0, 0, 0), arrow: viz.arrow('force', { scale: 0.055, width: 0.008 }),
    })));
    const face = viz.face(drone, v(0, -0.046, 0), 0.05);
    const total = viz.arrow('force', { scale: 0.035 }), speed = viz.arrow('velocity', { scale: 0.3 });
    const ball = viz.zone('ball', v(0.17, 0, 0), RING), pad = viz.zone('disc', v(0.17, 0, 0.03), v(DROP, 0, 0.03));
    const hover = hold(1), down = hold(0.5);
    const plot = hud.plot({ label: 'Upwards', unit: 'N', min: 8, max: 12, seconds: 5, lines: [{ label: 'Lift', color: 'force' }, { label: 'Weight', color: 'signal' }] });
    const level = parcel.quat.clone(), up = v(0, 0, 0), f = v(0, 0, 0), at = v(0, 0, 0), air = v(0, 0, 0);
    let phase = 0, held = 0, sum = 0, over = 0, low = 0, told = false, most = 0; // the largest tilt
    /** Back to the last thing that was done: the pad, the ball, or above the stone with the parcel. */
    const again = () => {
      const x = [DROP, RING.x, PICK][phase], z = [LEG, RING.z, 0.45][phase];
      right.pos = x - DROP;
      high.pos = z - LEG;
      right.vel = high.vel = tilt.pos = tilt.vel = 0;
      for (const r of rotors) r.thrust = (IDLE * KG * G) / 4;
      if (phase === 2) parcel.place(at.set(x, 0, z - 0.082), level);
      sim.forward();
    };
    return {
      phase: () => phase,
      step(dt) {
        if (over > 0 && (over -= dt) <= 0) again();
        const flying = over > 0 ? 0 : 1, a = tilt.pos;
        // The flight computer levels the drone, also with nothing but rotor speed.
        const fix = -(LEVEL * a + STEADY * tilt.vel) / (4 * ARM);
        up.set(Math.sin(a), 0, Math.cos(a));
        sum = 0;
        // All together climb. One side alone only tilts it: the other side slows down as much.
        const l = Number(controls.left.value), lean = l - Number(controls.right.value), rise = controls.all.value || (l && !lean) ? 0.6 : 0;
        for (const r of rotors) {
          const boost = BOOST * (rise - 0.25 * r.sx * lean);
          const want = flying * Math.max(0, (IDLE * KG * G) / 4 + boost - r.sx * fix);
          r.thrust += (want - r.thrust) * Math.min(1, dt / LAG);
          sum += r.thrust;
          r.at.copy(r.disc.pos);
          drone.push(f.copy(up).multiplyScalar(r.thrust), r.at);
          r.blade.vel = r.sx * r.sy * 14 * r.thrust; // neighbours turn in opposite directions
        }
        plot.push(sum * up.z, (KG + (hook.active ? PARCEL : 0)) * G);
        drone.push(air.copy(drone.vel).multiplyScalar(-DRAG));
        const { x, z } = drone.pos;
        if (over > 0 || phase === 3) return;
        most = Math.max(most, Math.abs(a));
        const why = sim.touching(drone, wall) ? 'It hit the wall. Speed up all four to climb over it.'
          : z > 1.4 ? 'Too high. Let go, and it sinks.'
            : Math.abs(x) > 1.35 ? 'It flew away. Tap the other side earlier to stop.'
              : Math.abs(a) > 1.2 ? 'It turned over.' : '';
        if (why) {
          over = DOWN;
          held = 0;
          sfx('thud');
          tell(why);
          return;
        }
        if (phase === 0) {
          held = hover(ball.contains(drone.pos));
          if (held === 1) {
            phase = 1;
            viz.pop('Hover!', ball.pos, 'goal');
            sfx('ding');
            tell('Now over the wall. Come down on the parcel, the magnet grabs it.');
          }
        } else if (phase === 1) {
          const p = parcel.pos;
          if (Math.abs(x - p.x) < 0.09 && z - p.z < 0.12) {
            hook.active = true;
            held = 0;
            // The magnet pulls it to the middle, with its top against the drone.
            sim.model.eq_data.set([0, 0, -0.082, 1, 0, 0, 0], hook.address + 3);
            phase = 2;
            viz.pop('Got it!', drone.pos, 'goal');
            sfx('pop');
            tell('Heavier now: it needs more lift, most of all when it tilts.');
          }
        } else {
          low = sim.touching(parcel, floor) && Math.abs(x - PICK) > 0.25 ? low + dt : 0;
          const home = Math.abs(parcel.pos.x - DROP) < 0.17;
          if (low > 1 && !home && !told) {
            told = true;
            tell('Not on the pad yet. Speed up all four to lift off again.');
          }
          held = down(home && low > 0);
          if (held === 1) {
            phase = 3;
            hook.active = false;
            viz.pop('Delivered!', drone.pos, 'goal');
          }
        }
      },
      live(n) {
        n.T = sum;
        n.a = Math.abs(tilt.pos);
        n.L = sum * Math.cos(tilt.pos);
        n.weight = (KG + (hook.active ? PARCEL : 0)) * G;
        n.most = most;
        n.spare = Math.cos(most);
        n.heavy = (KG + PARCEL) * G;
      },
      progress: () => (phase === 3 ? 1 : (phase + (phase === 1 ? 0 : 0.95 * held)) / 3),
      frame() {
        for (const r of rotors) r.arrow.set(r.at, f.copy(up).multiplyScalar(r.thrust));
        at.copy(drone.pos);
        total.set(at.addScaledVector(up, 0.05), f.copy(up).multiplyScalar(sum));
        at.copy(drone.pos);
        at.y = -0.07;
        at.z -= 0.05;
        speed.set(at, f.copy(drone.vel));
        ball.visible = phase === 0;
        ball.fill = held;
        pad.visible = phase >= 2;
        pad.fill = phase === 3 ? 1 : held;
        face.mood = over > 0 ? 'dizzy' : phase === 3 || held > 0 ? 'happy' : Math.abs(tilt.pos) > 0.35 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const drone = s.sim.body('drone'), { run } = s;
    const flyTo = function* (x: number, z: number, there: () => boolean) {
      for (let i = 0; i < 400 && !there(); i++) {
        const { pos, vel } = drone;
        const side = Math.max(-0.7, Math.min(0.7, 2 * (x - pos.x))) - vel.x, climb = Math.max(-0.35, Math.min(0.5, 2.5 * (z - pos.z))) - vel.z;
        // Height first; sideways whenever there is height to spare, and at least every third moment.
        const both = climb > 0.05 && (i % 3 !== 0 || Math.abs(side) < 0.1);
        yield s.all(s.set('all', both), s.set('left', !both && side > 0.12), s.set('right', !both && side < -0.12), s.wait(0.07));
      }
      yield s.all(s.set('all', false), s.set('left', false), s.set('right', false));
    };
    s.say('All four faster: it climbs. Left side faster: it tilts and slides to the right.');
    yield* flyTo(RING.x, RING.z, () => run.phase() > 0);
    s.say('Climb first, then tilt over the wall. Tilt back to stop.');
    yield* flyTo(RING.x, 0.8, () => drone.pos.z > 0.74);
    yield* flyTo(PICK, 0.75, () => Math.abs(drone.pos.x - PICK) < 0.05 && Math.abs(drone.vel.x) < 0.15);
    yield* flyTo(PICK, 0.1, () => run.phase() > 1);
    s.say('The parcel is extra weight: more thrust, all the way back.');
    yield* flyTo(PICK, 0.9, () => drone.pos.z > 0.78);
    yield* flyTo(DROP, 0.85, () => Math.abs(drone.pos.x - DROP) < 0.06 && Math.abs(drone.vel.x) < 0.15);
    yield* flyTo(DROP, 0.1, () => drone.pos.z < 0.4);
    s.say('Let go: level again, and it sinks onto the pad.');
    yield s.until(() => run.phase() > 2);
    yield s.wait(0.5);
  },
});
