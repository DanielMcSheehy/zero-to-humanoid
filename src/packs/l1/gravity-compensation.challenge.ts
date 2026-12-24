import { Vector3 } from 'three';
import { bench, defineChallenge, Quaternion, v } from '@kit';

const SHOULDER = { x: -0.42, z: 0.78 };
const UPPER = 0.4, FORE = 0.36, HOOK = 0.07; // m, the two parts of the arm, and how far the hook hangs below the hand
const G = 9.81, HAND = 12; // N, the most the player can pull
const SLACK = 0.12; // the share of the load that dry friction in the joints forgives when the brake opens
const MISSES = 3; // this many end the attempt

interface Job { kg: number; x: number }
/** How high the hook waits, and where the hand must go afterwards. */
const PLACES = [
  { z: 0.66, goal: v(0.02, 0, 1.02), look: 'rose' },
  { z: 0.8, goal: v(0.12, 0, 0.6), look: 'rose' },
  { z: 0.66, goal: v(-0.05, 0, 1.06), look: 'iron' },
] as const;
/** Every bag at every distance (x, sideways, is what counts) that the hand can still guide. */
const JOBS: readonly Job[] = [3, 4, 5, 6].flatMap((kg) => [0.3, 0.4, 0.5, 0.6].map((x) => ({ kg, x }))).filter(({ kg, x }) => kg * x < 2.45);

/** The torque of a job, and whether two torques are so far apart that one never holds the load of the other. */
const need = ({ kg, x }: Job) => kg * G * x;
const apart = (a: number, b: number) => Math.max(a, b) > 1.3 * Math.min(a, b);

/** Angles of shoulder and elbow that bring the hook to a place, seen from the shoulder. */
function reach(x: number, z: number): [number, number] {
  const fore = Math.hypot(FORE, HOOK), bend = -Math.acos((x * x + z * z - UPPER * UPPER - fore * fore) / (2 * UPPER * fore));
  return [Math.atan2(z, x) - Math.atan2(fore * Math.sin(bend), UPPER + fore * Math.cos(bend)), bend + Math.atan2(HOOK, FORE)];
}

export default defineChallenge({
  hook: 'This arm can make heavy things float.',
  goal: 'Make three bags float and guide them to the green. Two misses at most.',
  why: 'Arms that people guide by hand cancel gravity all the time. The motors work hard just to stand still.',
  hints: ['The same bag needs more torque when it hangs further out.', 'Torque = mass × 9.8 × distance. Count 9.8 as 10.', 'A bag of 1 kg at 0.50 m would need 1 × 10 × 0.5 = 5 N·m.'],
  simplified: 'Dry friction in the joints forgives an error of about a tenth. Once the bag floats, the robot trims the rest and works out the torque for every other place.',
  camera: { from: [0, -2.5, 1.1], look: [-0.12, 0, 0.66] },
  mat: { size: [1.6, 1] },
  controls: {
    torque: { type: 'slider', label: 'Motor torque', min: 0, max: 30, value: 0, unit: 'N·m', step: 0.5, keys: ['ArrowLeft', 'ArrowRight'] },
    open: { type: 'tap', label: 'Open the brake', key: 'Space' },
    hand: { type: 'grab', label: 'Guide', bodies: { hand: 'Robot hand' }, maxForce: HAND, arrowScale: 0.008 },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="robot" childclass="ghost" pos="${SHOULDER.x} 0 ${SHOULDER.z}">
        <geom type="cylinder" size=".15 .03" pos="0 .05 ${0.03 - SHOULDER.z}" material="graphite"/>
        <geom type="cylinder" size=".045 .26" pos="0 .05 ${0.3 - SHOULDER.z}" material="steel"/>
        <geom type="box" size=".1 .06 .15" pos="0 .08 -.08" material="shell"/>
        <geom type="box" size=".09 .07 .07" pos="0 .07 .19" material="shell"/>
        <geom type="cylinder" size=".03 .03" pos="0 .07 .1" material="graphite"/>
        <body name="upper">
          <joint name="shoulder" axis="0 -1 0" range="-20 100" damping="4" frictionloss=".35" armature=".05"/>
          <geom type="cylinder" size=".06 .035" euler="90 0 0" mass=".3" material="graphite"/>
          <geom type="capsule" size=".032" fromto="0 -.01 0 ${UPPER} -.01 0" mass=".9" material="shell"/>
          <body name="fore" pos="${UPPER} 0 0">
            <joint name="elbow" axis="0 -1 0" range="-130 -45" damping="2.5" frictionloss=".2" armature=".05"/>
            <geom type="cylinder" size=".045 .04" euler="90 0 0" mass=".3" material="graphite"/>
            <geom type="capsule" size=".025" fromto="0 -.01 0 ${FORE} -.01 0" mass=".5" material="sky"/>
            <body name="hand" pos="${FORE} 0 0">
              <geom type="sphere" size=".042" pos="0 -.01 0" mass=".15" material="player"/>
              <geom type="capsule" size=".007" fromto="0 0 -.03 0 0 ${-HOOK}" mass=".02" material="steel"/>
              <site name="hook" pos="0 0 ${-HOOK}"/>
            </body>
          </body>
        </body>
      </body>
      ${PLACES.map(({ look }, i) => `<body name="bag_${i}" pos="${0.35 + 0.17 * i} .38 .13">
        <freejoint/>
        <geom type="box" size=".062 .05 .06" pos="0 0 -.07" mass="4.5" contype="1" conaffinity="1" material="${look}"/>
        <geom type="capsule" size=".006" fromto="-.045 0 -.012 0 0 0" mass=".07" material="graphite"/>
        <geom type="capsule" size=".006" fromto=".045 0 -.012 0 0 0" mass=".07" material="graphite"/>
        <site name="loop_${i}"/>
      </body>`).join('')}
    </worldbody>
    <equality>${PLACES.map((_, i) => `<connect name="hook_${i}" site1="hook" site2="loop_${i}" active="false"/>`).join('')}</equality>`),

  start({ sim, controls, viz, hud, rng, tell, fail, sfx, hold }) {
    const guide = controls.hand.value;
    const shoulder = sim.joint('shoulder'), elbow = sim.joint('elbow'), { dof_frictionloss: friction, jnt_dofadr: dof } = sim.model;
    const upper = sim.body('upper'), fore = sim.body('fore'), hand = sim.body('hand'), hook = sim.site('hook');
    const bags = PLACES.map(({ goal, z }, i) => ({ goal, z, body: sim.body(`bag_${i}`), kg: 0, pose: [0, 0], hook: sim.equality(`hook_${i}`) }));
    const seen: Job[] = [];
    /** Loads the bag of this turn with one of these jobs, if it can with a torque that was not asked for yet. */
    const deal = (turn: number, jobs: readonly Job[]) => {
      const fresh = jobs.filter((job) => !seen.some((one) => Math.abs(need(one) - need(job)) < 0.1)), job = rng.pick(fresh.length > 0 ? fresh : jobs), bag = bags[turn];
      seen.push(job);
      bag.kg = sim.model.body_mass[bag.body.id] = job.kg;
      bag.pose = reach(job.x, bag.z - SHOULDER.z);
    };
    deal(0, JOBS);

    const face = viz.face(sim.body('robot'), v(0, -0.003, 0.19), 0.066);
    const zone = viz.zone('ball', v(0.1, 0, 0), bags[0].goal);
    const twists = [viz.twist('torque', { full: 40, radius: 0.12 }), viz.twist('torque', { full: 40, radius: 0.085 })];
    const weight = viz.arrow('force', { scale: 0.0035 }), tag = viz.label('', 'force'), side = viz.line('signal', { measure: true });
    const gauge = hud.gauge({ label: 'Motor torque', unit: 'N·m', min: 0, max: 30, digits: 1, color: 'torque' });
    const missed = hud.gauge({ label: 'Misses', min: 0, max: MISSES, digits: 0, color: 'danger' });
    const at = new Vector3(), end = new Vector3(), axis = new Vector3(), aside = new Vector3(), from = new Vector3(), level = new Quaternion();
    const steady = hold(1);
    const ref = [...bags[0].pose]; // where the brake holds the two joints
    // `load` is what the motors carry, in kg: from the torque that the player set, at the place where it was set.
    let turn = 0, state: 'move' | 'brake' | 'test' | 'lost' | 'guide' = 'move', t = 0, load = 0, t1 = 0, t2 = 0, held = 0, x0 = 0;
    let misses = 0, again = false; // again: this bag comes after a miss
    const done = PLACES.map(() => ({ T: 0, m: 0, x: 0 }));
    [shoulder.pos, elbow.pos] = ref;
    controls.open.enabled = controls.hand.enabled = false;
    /** The bag goes back to the others, and the arm to the next one. */
    const stow = () => {
      bags[turn].hook.active = false;
      bags[turn].body.place(aside.set(0.35 + 0.17 * turn, 0.38, 0.14), level);
      controls.hand.enabled = false;
      [ref[0], ref[1]] = [shoulder.pos, elbow.pos];
      load = t = 0;
      state = 'move';
    };

    return {
      turn: () => turn,
      waiting: () => state === 'brake',
      floats: () => state === 'guide',
      job: () => ({ kg: bags[Math.min(turn, bags.length - 1)].kg, x: hook.pos.x - upper.pos.x }),
      step(dt) {
        t += dt;
        guide.target.setY(guide.point.y);
        const bag = bags[Math.min(turn, bags.length - 1)], x1 = hook.pos.x - upper.pos.x, x2 = hook.pos.x - fore.pos.x, free = state !== 'move' && state !== 'brake';
        if (state === 'brake' && controls.open.value) {
          x0 = x1;
          load = controls.torque.value / (G * x0);
          from.copy(hand.pos);
          controls.torque.enabled = controls.open.enabled = false;
          state = 'test';
          t = 0;
          sfx('tap');
        }
        // The motors always carry the arm itself. The bag hangs on the brake, or on what the player has set.
        t1 = G * load * x1;
        t2 = G * load * x2;
        const hung = free ? load : state === 'brake' ? bag.kg : 0;
        shoulder.push(G * (upper.mass * (upper.com.x - upper.pos.x) + hung * x1));
        elbow.push(G * (fore.mass * (fore.com.x - fore.pos.x) + hung * x2));
        const slack = state === 'test' || state === 'lost' ? SLACK * bag.kg * G : 0;
        friction[dof[shoulder.id]] = 0.35 + slack * Math.abs(x1);
        friction[dof[elbow.id]] = 0.2 + slack * Math.abs(x2);
        held = steady(state === 'guide' && zone.contains(hand.pos) && !guide.body && hand.vel.length() < 0.06);
        if (turn === bags.length) return;

        if (!free) {
          for (const i of [0, 1]) ref[i] += Math.max(-0.9 * dt, Math.min(0.9 * dt, bag.pose[i] - ref[i]));
          shoulder.push(400 * (ref[0] - shoulder.pos) - 25 * shoulder.vel);
          elbow.push(150 * (ref[1] - elbow.pos) - 8 * elbow.vel);
          if (state === 'brake' || t < 0.4 || Math.hypot(ref[0] - bag.pose[0], ref[1] - bag.pose[1]) > 1e-6 || hand.vel.length() > 0.02) return;
          bag.body.place(hook.pos, level); // after a miss it may be upside down
          bag.hook.active = true;
          viz.puff(hook.pos, undefined, { count: 8 });
          sfx('pop');
          state = 'brake';
          controls.torque.enabled = controls.open.enabled = true;
          if (turn > 0 && !again) tell(turn === 1 ? 'The same bag at another distance.' : 'Another bag, another distance.');
          return;
        }
        if (state === 'lost') {
          if (t < 1.4 || misses === MISSES) return;
          stow();
          // Neither the torque that was needed nor the one that was set holds the next load, so no step towards the answer helps.
          const last = seen[seen.length - 1];
          deal(turn, JOBS.filter((job) => apart(need(job), need(last)) && apart(need(job), controls.torque.value)));
          return;
        }
        if (state === 'test') {
          const drift = hand.pos.z - from.z;
          if (hand.pos.distanceTo(from) > 0.03) {
            const why = `It ${drift < 0 ? 'sank' : 'rose'}: ${bag.kg} kg at ${x0.toFixed(2)} m needs ${(bag.kg * G * x0).toFixed(1)} N·m, not ${controls.torque.value}.`;
            state = 'lost';
            t = 0;
            again = true;
            sfx('thud', 0.6);
            if (++misses === MISSES) return fail(why);
            return tell(`${why} Now another bag.`);
          }
          if (t < 1.5) return;
          state = 'guide';
          load = bag.kg; // trimmed
          controls.hand.enabled = true;
          Object.assign(done[turn], { T: controls.torque.value, m: bag.kg, x: x0 });
          viz.pop(`${bag.kg} kg floats!`, hand.pos, 'goal');
          sfx('ding');
          tell('It floats, everywhere. Guide it to the green and let go.');
        }
        if (held < 1) return;
        sfx('ding');
        stow();
        again = false;
        if (++turn === bags.length) return;
        zone.pos.copy(bags[turn].goal);
        // The same bag at another distance, then another bag.
        const last = seen[seen.length - 1];
        deal(turn, JOBS.filter((job) => (job.kg === last.kg) === (turn === 1) && apart(need(job), need(last))));
      },
      progress: () => (turn + (state === 'guide' ? 0.6 + 0.39 * held : 0)) / bags.length,
      live(n) {
        const bag = bags[Math.min(turn, bags.length - 1)];
        n.m = load; // nothing while the brake holds
        n.g = G;
        n.x = hook.pos.x - upper.pos.x;
        n.T = load * G * n.x;
        n.kg = bag.kg;
        n.brake = state === 'brake' ? 1 : 0;
        n.guide = state === 'guide' ? 1 : 0;
        n.empty = state === 'move' ? 1 : 0;
        n.drift = state === 'test' || state === 'lost' ? hand.pos.z - from.z : 0;
        const near = done[0].x < done[1].x ? done[0] : done[1], far = near === done[0] ? done[1] : done[0];
        n.kg_near = near.m;
        n.x_near = near.x;
        n.T_near = near.T;
        n.kg_far = far.m;
        n.x_far = far.x;
        n.T_far = far.T;
        n.kg_last = done[2].m;
        n.x_last = done[2].x;
        n.T_last = done[2].T;
      },
      frame() {
        const bag = bags[Math.min(turn, bags.length - 1)], loaded = turn < bags.length && state !== 'move';
        zone.visible = turn < bags.length;
        zone.fill = held;
        face.mood = state === 'guide' || turn === bags.length ? 'happy' : (state === 'test' || state === 'lost') && hand.pos.distanceTo(from) > 0.01 ? 'dizzy' : 'calm';
        gauge.set(Math.abs(t1));
        missed.set(misses);
        twists[0].set(at.copy(upper.pos).setY(-0.07), axis.set(0, -t1, 0));
        twists[1].set(at.copy(fore.pos).setY(-0.07), axis.set(0, -t2, 0));
        weight.visible = tag.visible = side.visible = loaded;
        if (!loaded) return;
        weight.set(at.copy(bag.body.pos).setZ(at.z - 0.13), end.set(0, 0, -bag.kg * G));
        tag.number(bag.kg, 'kg').at(at.set(bag.body.pos.x + 0.13, -0.06, bag.body.pos.z - 0.07));
        const low = Math.min(0.42, bag.body.pos.z - 0.2);
        side.set(at.set(SHOULDER.x, -0.08, low), end.set(hook.pos.x, -0.08, low));
      },
    };
  },

  *solution(s) {
    for (const [turn, text] of ['Weight and distance', 'The same bag, another distance', 'Another bag'].entries()) {
      yield s.until(() => s.run.waiting());
      const { kg, x } = s.run.job(), torque = Math.round(kg * G * x * 2) / 2;
      s.say(`${text}: ${kg} × 9.8 × ${x.toFixed(1)} is about ${torque} N·m.`);
      yield s.wait(0.8);
      yield s.set('torque', torque, 1);
      yield s.wait(0.5);
      yield s.tap('open');
      yield s.until(() => s.run.floats());
      s.say('It floats. A light touch is enough now.');
      yield s.drag('hand', 'hand', PLACES[turn].goal, 1.6);
      yield s.wait(0.5);
      yield s.drop('hand');
      yield s.until(() => s.run.turn() > turn, 6);
    }
  },
});
