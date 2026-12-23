import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** Bags in the order they come, with the place where the hand must float. */
const BAGS = [
  { kg: 3, at: v(0.16, 0, 0.8), look: 'rose' },
  { kg: 6, at: v(-0.05, 0, 1.06), look: 'iron' },
  { kg: 1.4, at: v(0.12, 0, 0.6), look: 'mint' },
] as const;
const SHOULDER = { x: -0.42, z: 0.78 };
const UPPER = 0.4, FORE = 0.36;
const G = 9.81, HAND = 12; // N, the most the player can pull
const DEG = 180 / Math.PI;

export default defineChallenge({
  hook: 'This arm can make heavy things float.',
  goal: 'Set the motors so each bag floats, park it in the green ball and let go.',
  why: 'Arms that people guide by hand cancel gravity all the time. The motors work hard just to stand still.',
  hints: ['Sinks: more motor torque. Rises: less.', 'Change the setting until the arm stays where you leave it.', 'The bags weigh 3 kg, 6 kg and 1.4 kg.'],
  camera: { from: [0, -2.5, 1.1], look: [-0.12, 0, 0.66] },
  mat: { size: [1.6, 1] },
  controls: {
    carry: { type: 'slider', label: 'Motors carry', min: 0, max: 8, value: 0, unit: 'kg', step: 0.1, keys: ['ArrowLeft', 'ArrowRight'] },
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
              <geom type="capsule" size=".007" fromto="0 0 -.03 0 0 -.07" mass=".02" material="steel"/>
              <site name="hook" pos="0 0 -.07"/>
            </body>
          </body>
        </body>
      </body>
      ${BAGS.map(({ kg, look }, i) => `<body name="bag_${i}" pos="${0.35 + 0.17 * i} .38 .13">
        <freejoint/>
        <geom type="box" size=".062 .05 .06" pos="0 0 -.07" mass="${kg * 0.97}" contype="1" conaffinity="1" material="${look}"/>
        <geom type="capsule" size=".006" fromto="-.045 0 -.012 0 0 0" mass="${kg * 0.015}" material="graphite"/>
        <geom type="capsule" size=".006" fromto=".045 0 -.012 0 0 0" mass="${kg * 0.015}" material="graphite"/>
        <site name="loop_${i}"/>
      </body>`).join('')}
    </worldbody>
    <equality>${BAGS.map((_, i) => `<connect name="hook_${i}" site1="hook" site2="loop_${i}" active="false"/>`).join('')}</equality>`),

  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const guide = controls.hand.value;
    const shoulder = sim.joint('shoulder'), elbow = sim.joint('elbow');
    const upper = sim.body('upper'), fore = sim.body('fore'), hand = sim.body('hand'), hook = sim.site('hook');
    const bags = BAGS.map((b, i) => ({ ...b, body: sim.body(`bag_${i}`), hook: sim.equality(`hook_${i}`) }));

    const face = viz.face(sim.body('robot'), v(0, -0.003, 0.19), 0.066);
    const zone = viz.zone('ball', v(0.1, 0, 0), BAGS[0].at);
    const twists = [viz.twist('torque', { full: 60, radius: 0.12 }), viz.twist('torque', { full: 60, radius: 0.085 })];
    const weight = viz.arrow('force', { scale: 0.0035 });
    const gauge = hud.gauge({ label: 'Shoulder torque', unit: 'N·m', min: 0, max: 60, color: 'torque' });
    const at = new Vector3(), down = new Vector3(), axis = new Vector3(), aside = new Vector3();
    const steady = hold(2);
    let turn = 0, loaded = false, wait = 0.4, t1 = 0, t2 = 0, held = 0, hint = 0;
    const settings = [0, 0, 0]; // kg, when each bag floated
    shoulder.pos = -18 / DEG;
    elbow.pos = -60 / DEG;

    return {
      turn: () => turn,
      step(dt) {
        guide.target.setY(guide.point.y);
        // Each motor cancels the weight of the arm itself, plus the load it was told about, times its sideways distance.
        const load = controls.carry.value, x = hook.pos.x;
        t1 = G * (upper.mass * (upper.com.x - upper.pos.x) + load * (x - upper.pos.x));
        t2 = G * (fore.mass * (fore.com.x - fore.pos.x) + load * (x - fore.pos.x));
        shoulder.push(t1);
        elbow.push(t2);

        held = 0;
        if (turn === bags.length) return;
        const bag = bags[turn];
        zone.pos.copy(bag.at);
        if (!loaded) {
          if ((wait -= dt) > 0) return;
          bag.body.place(hook.pos);
          bag.hook.active = true;
          viz.puff(hook.pos, undefined, { count: 8 });
          sfx('pop');
          loaded = true;
          if (turn > 0) tell('A new bag. The old setting is wrong now.');
          return;
        }
        const inside = zone.contains(hand.pos);
        held = steady(inside && !guide.body && hand.vel.length() < 0.06);
        hint = guide.body && guide.force.length() > 0.95 * HAND && hand.vel.length() < 0.03 ? hint + dt : Math.min(0, hint + dt);
        if (hint > 1) {
          hint = -5;
          tell(load < bag.kg ? 'Too heavy for your hand. Let the motors carry more.' : 'The motors push up too hard. Let them carry less.');
        }
        if (held < 1) return;
        settings[turn] = load;
        viz.pop(`${bag.kg} kg floats!`, hand.pos, 'goal');
        sfx('ding');
        bag.hook.active = false;
        bag.body.place(aside.set(0.35 + 0.17 * turn, 0.38, 0.14));
        loaded = false;
        wait = 1.6;
        turn++;
        if (turn < bags.length) tell('Bag gone, torque still on: watch the arm rise.');
      },
      progress: () => (turn + 0.99 * held) / bags.length,
      live(n) {
        n.m = controls.carry.value;
        n.g = G;
        n.x = hook.pos.x - upper.pos.x;
        n.T = n.m * G * n.x; // the bag's share of the shoulder torque; the arm itself comes on top
        n.lift = guide.body ? guide.force.z : 0;
        n.speed = hand.vel.z;
        n.wrong = Math.abs(n.m - (loaded ? bags[turn].kg : 0));
        [n.set1, n.set2, n.set3] = settings;
      },
      frame() {
        zone.visible = turn < bags.length;
        zone.fill = held;
        face.mood = held > 0 || turn === bags.length ? 'happy' : hand.vel.length() > 0.25 ? 'dizzy' : 'calm';
        gauge.set(Math.abs(t1));
        twists[0].set(at.copy(upper.pos).setY(-0.07), axis.set(0, -t1, 0));
        twists[1].set(at.copy(fore.pos).setY(-0.07), axis.set(0, -t2, 0));
        weight.visible = loaded;
        if (loaded) weight.set(at.copy(bags[turn].body.pos).setZ(at.z - 0.13), down.set(0, 0, -bags[turn].kg * G));
      },
    };
  },

  *solution(s) {
    s.say('The bag is too heavy for your hand.');
    yield s.wait(0.6);
    yield s.drag('hand', 'hand', [0.16, 0, 0.8], 1);
    yield s.wait(1);
    for (const [kg, text] of [
      [3, 'Motors carry the 3 kg: now it floats.'],
      [6, 'A heavier bag needs twice the torque.'],
      [1.4, 'A light one: too much torque throws it up.'],
    ] as const) {
      const now = s.run.turn(), { at } = BAGS[now];
      s.say(text);
      yield s.set('carry', kg, 1.2);
      yield s.drag('hand', 'hand', at, 1.8);
      yield s.wait(1.2);
      yield s.drop('hand');
      yield s.until(() => s.run.turn() > now, 6);
      yield s.wait(1.8);
    }
  },
});
