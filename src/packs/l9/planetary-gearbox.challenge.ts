import { bench, defineChallenge, v } from '@kit';
import { DEG, gear, ringGear } from './l9-gears-parts.ts';

const X = -0.42, Z = 0.56; // the knee
/** Teeth. Sun plus ring must divide by three, or three evenly spaced planets would not fit in. */
const SUN = 18, PLANET = 18, RING = 54;
const M = 0.1 / RING; // metres of radius per tooth
const STALL = 5, FREE = 16; // the motor: N·m at standstill, rad/s without a load
const LEG = 0.36, BAG = 3.2; // knee to foot in metres, the sandbag in kg
const LIFT = 80; // degrees, where the bag must stay
const JOBS = 7, COST = 3; // to do, and what a miss takes away: more than a coin flip can win back
const LOST = ['', 'One job less.', 'Two jobs less.', 'Three jobs less.'];
type Job = 'bag' | 'ball';
const TEE = 42; // degrees of the knee when the foot meets the ball
const BALL = 0.055, GOAL = 0.53, BAR = 0.46; // radius of the ball, x of the goal and height of its bar
const at = (deg: number, r: number) => ({ x: X + r * Math.sin(deg * DEG), z: Z - r * Math.cos(deg * DEG) });
const tee = at(TEE, LEG - 0.01);
tee.x += (BALL + 0.034) * Math.cos(TEE * DEG);
tee.z += (BALL + 0.034) * Math.sin(TEE * DEG);

export default defineChallenge({
  hook: 'Three gears orbit a fourth, inside a ring. Who may turn?',
  goal: 'Lift bags into the green, kick balls into the goal. 7 jobs, a miss costs three.',
  why: 'Three planets share the load, so a gearbox as small as a cup can carry a knee. In most joints the ring is bolted down.',
  hints: [
    'The motor turns the small gear in the middle. The leg hangs on the three planets.',
    'A free ring spins and the leg rests. Hold the ring: slow, but four times as strong.',
    'For the kick, lock the ring to the motor: everything turns together, weak but fast.',
  ],
  simplified: 'Teeth are drawn. The physics joins sun, planets and ring by the exact planetary equation, without friction in the teeth.',
  camera: { from: [-0.15, -2.05, 0.82], look: [-0.15, 0, 0.42] },
  mat: { size: [1.7, 0.8] },
  controls: {
    ring: { type: 'choice', label: 'Outer ring', options: { free: 'Free', held: 'Held still', locked: 'Locked to motor' }, value: 'free' },
    motor: { type: 'hold', label: 'Motor', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="robot" pos="${X - 0.29} .16 0">
        <geom class="ghost" type="box" size=".12 .08 .22" pos="0 .02 .22" material="graphite"/>
        <geom class="ghost" type="box" size=".09 .065 .13" pos="0 0 .64" material="shell"/>
        <geom class="ghost" type="cylinder" size=".03 .03" pos="0 0 .79" material="graphite"/>
        <geom class="ghost" type="box" size=".085 .06 .065" pos="0 0 .87" material="shell"/>
        <geom class="ghost" type="capsule" size=".045" fromto="0 -.07 .56 .24 -.07 .56" material="sky"/>
        <geom class="ghost" type="sphere" size=".058" pos="0 -.06 .56" material="graphite"/>
      </body>
      <geom class="ghost" type="cylinder" size=".128 .012" pos="${X} .05 ${Z}" euler="90 0 0" material="graphite"/>
      <body name="sun" pos="${X} 0 ${Z}"><joint name="sun" axis="0 -1 0" armature=".0015"/><geom class="ghost" type="sphere" size=".01" mass=".01" group="3"/></body>
      <body name="ring" pos="${X} 0 ${Z}"><joint name="ring" axis="0 -1 0" armature=".008" damping=".01" frictionloss=".02" solimpfriction=".99 .99 .001"/><geom class="ghost" type="sphere" size=".01" mass=".01" group="3"/></body>
      <body name="shin" pos="${X} 0 ${Z}">
        <joint name="knee" axis="0 -1 0" range="-25 82" damping=".04" armature=".004" solreflimit=".01 1"/>
        <geom class="ghost" type="capsule" size=".024" fromto="0 -.06 -.13 0 -.06 ${-LEG + 0.05}" mass=".45" material="sky"/>
        <geom class="ghost" type="capsule" size=".014" fromto="0 -.045 0 0 -.06 -.13" mass=".05" material="steel"/>
        <geom name="foot" type="box" size=".055 .05 .024" pos=".02 -.05 ${-LEG}" mass=".25" material="graphite" solref=".01 .35" priority="2"/>
        <body name="bag" pos=".02 -.05 ${-LEG - 0.09}">
          <geom name="bag" class="ghost" type="ellipsoid" size=".075 .055 .065" mass="${BAG}" material="card"/>
          <geom name="strap" class="ghost" type="box" size=".02 .057 .07" pos="0 0 .012" mass="0" material="rubber"/>
        </body>
      </body>
      <geom name="tee" class="ghost" type="cylinder" size=".022 ${(tee.z - BALL) / 2}" pos="${tee.x} -.05 ${(tee.z - BALL) / 2}" material="steel"/>
      <body name="ball" pos=".35 .3 ${BALL}"><freejoint/><geom name="ball" type="sphere" size="${BALL}" mass=".2" condim="4" friction=".8 .01 .004" solref=".01 .5" material="rose"/></body>
      ${[-1, 1].map((s) => `<geom type="capsule" size=".012" fromto="${GOAL} ${-0.05 + s * 0.17} 0 ${GOAL} ${-0.05 + s * 0.17} ${BAR}" material="shell"/>
        <geom type="box" size=".1 .004 ${BAR / 2}" pos="${GOAL + 0.1} ${-0.05 + s * 0.17} ${BAR / 2}" material="glass"/>`).join('')}
      <geom type="capsule" size=".012" fromto="${GOAL} -.22 ${BAR} ${GOAL} .12 ${BAR}" material="shell"/>
      <geom type="box" size=".005 .17 ${BAR / 2}" pos="${GOAL + 0.2} -.05 ${BAR / 2}" material="glass"/>
    </worldbody>
    <tendon><fixed name="mesh"><joint joint="sun" coef="${SUN / (SUN + RING)}"/><joint joint="ring" coef="${RING / (SUN + RING)}"/><joint joint="knee" coef="-1"/></fixed></tendon>
    <equality>
      <tendon tendon1="mesh" solref=".004 1" solimp=".99 .999 .001"/>
      <joint name="lock" joint1="ring" joint2="sun" active="false" solref=".004 1" solimp=".99 .999 .001"/>
      <joint name="hold" joint1="ring" active="false" solref=".004 1" solimp=".99 .999 .001"/>
    </equality>
    <actuator><general name="motor" joint="sun" ctrlrange="0 1" gainprm="${STALL}" biastype="affine" biasprm="0 0 ${-STALL / FREE}"/></actuator>`),

  start({ sim, controls, viz, hud, rng, hold, tell, sfx }) {
    const sun = sim.joint('sun'), ring = sim.joint('ring'), knee = sim.joint('knee'), motor = sim.actuator('motor');
    const shin = sim.body('shin'), bag = sim.body('bag'), ball = sim.body('ball'), foot = sim.geom('foot'), floor = sim.geom('floor');
    const lock = sim.equality('lock'), grip = sim.equality('hold');
    const bagMeshes = ['bag', 'strap'].map((n) => viz.scene.meshes[sim.geom(n).id]!), post = viz.scene.meshes[sim.geom('tee').id]!, shown = viz.scene.meshes[sim.geom('ball').id]!;
    const face = viz.face(sim.body('robot'), v(0, -0.062, 0.87), 0.07);

    const drawnSun = viz.add(gear(SUN, SUN * M, 0.03, 'player', 0)), drawnRing = viz.add(ringGear(RING, RING * M, 0.124, 0.03, 'steel'));
    const planets = [0, 1, 2].map(() => viz.add(gear(PLANET, PLANET * M, 0.03, 'brass', 4)));
    const hub = v(X, 0, Z), marks = [0, 1, 2].map(() => viz.line('player', { width: 0.007 }));
    drawnSun.position.copy(hub);
    drawnRing.position.copy(hub);

    const high = at(LIFT, LEG + 0.09), basket = v(GOAL + 0.1, -0.05, BAR / 2);
    const zone = viz.zone('ball', v(0.105, 0, 0), v(high.x, -0.05, high.z)), net = viz.zone('box', v(0.09, 0.16, BAR / 2 - 0.01), basket);
    const twist = viz.twist('torque', { full: 22, radius: 0.16 }), speed = viz.arrow('velocity', { scale: 0.07 });
    const status = viz.label('', 'signal');
    const strength = hud.gauge({ label: 'Knee torque', unit: 'N·m', min: 0, max: 20, digits: 0, color: 'torque' });
    const fast = hud.gauge({ label: 'Knee speed', unit: 'rad/s', min: 0, max: 14, digits: 0, color: 'velocity' });
    const axis = v(0, 0, 0), front = v(X, -0.08, Z), a = v(0, 0, 0), b = v(0, 0, 0), place = v(tee.x, -0.05, tee.z + 0.001), away = v(0.35, 0.3, BALL);
    const held = hold(1.2);
    let turn = 0, filled = 0, mode: string = 'free', push = 0, stuck = 0, top = 0, kicked = 0, happy = 0, best = 0, kick = 0;
    // Nobody knows what comes next, but never four of a kind. The other job is a little rarer than not, or switching each time would win.
    let job: Job | 'rest' = 'bag', last: Job = 'bag', same = 1;

    /** Joins the ring to its new partner where both are now. */
    function join(next: string): void {
      mode = next;
      grip.active = lock.active = false;
      if (next === 'held') sim.model.eq_data[grip.address] = ring.pos;
      if (next === 'locked') sim.model.eq_data[lock.address] = ring.pos - sun.pos;
      grip.active = next === 'held';
      lock.active = next === 'locked';
    }
    const { body_mass: mass, body_inertia: inertia, actuator_biasprm: bias } = sim.model;
    const turning = [0, 1, 2].map((k) => inertia[3 * bag.id + k]);
    /** Hangs the sandbag on the foot, or takes it off and puts the ball away. */
    function hang(on: boolean): void {
      mass[bag.id] = on ? BAG : 0.001;
      for (let k = 0; k < 3; k++) inertia[3 * bag.id + k] = on ? turning[k] : 1e-6;
      viz.puff(bag.pos, undefined, { count: 6 });
      if (on) ball.place(away);
    }
    /** The next job, once the leg hangs down again. */
    function deal(): void {
      const next: Job = same < 3 && rng.next() < 0.55 ? last : last === 'bag' ? 'ball' : 'bag';
      same = next === last ? same + 1 : 1;
      job = last = next;
      stuck = kicked = 0;
      hang(job === 'bag');
      sfx('pop', 0.5);
    }
    function done(word: string, where: typeof zone.pos): void {
      turn++;
      filled = 0;
      held(false);
      happy = 1.5;
      viz.pop(word, where, 'goal');
      sfx('ding');
      if (turn === JOBS) return;
      if (job === 'bag') hang(false);
      job = 'rest';
    }
    function miss(why: string): void {
      const lost = Math.min(turn, COST);
      tell(lost > 0 ? `${why} ${LOST[lost]}` : why);
      turn -= lost;
      filled = 0;
      held(false);
      sfx('fail', 0.4);
      if (job === 'bag') hang(false);
      job = 'rest';
    }

    /** The motor pulls, but the leg does not come. */
    function stalls(useless: boolean, dt: number): boolean {
      stuck = controls.motor.value && useless ? stuck + dt : 0;
      if (stuck < 0.9) return false;
      miss(mode === 'free' ? 'The ring spins and the leg stays: gears always move the easy part.' : `Fast but weak: ${STALL} N·m cannot lift a bag.`);
      return true;
    }

    return {
      turn: () => turn,
      job: () => job,
      step(dt) {
        if (controls.ring.value !== mode) {
          join(controls.ring.value);
          sfx('tap');
        }
        motor.ctrl = controls.motor.value ? 1 : 0;
        // Switched off, the motor brakes a hanging bag. The empty leg may swing back for the next kick.
        bias[10 * motor.id + 2] = -STALL / FREE / (job !== 'bag' && mode === 'held' && !controls.motor.value ? 8 : 1);
        push = controls.motor.value ? motor.force * (mode === 'held' ? (SUN + RING) / SUN : mode === 'locked' ? 1 : 0) : 0;
        happy -= dt;
        if (turn === JOBS) return;
        if (job === 'rest') {
          if (controls.motor.value) return;
          knee.push(-0.7 * knee.vel); // a hand calms the empty leg
          if (Math.abs(knee.pos) < 0.15 && Math.abs(knee.vel) < 0.5) deal();
          return;
        }
        if (job === 'bag') {
          const inside = zone.contains(bag.pos);
          filled = held(inside);
          zone.fill = filled;
          // A weak leg swings below the bag's place. Only a new highest point counts as lifting.
          const higher = !controls.motor.value || knee.pos > top + DEG;
          if (higher) top = knee.pos;
          if (stalls(!inside && !higher && knee.pos / DEG < LIFT - 15, dt)) return;
          if (filled >= 1) done('Strong!', zone.pos);
          return;
        }
        const { pos } = ball;
        if (kicked === 0) {
          if (stalls(mode === 'free', dt)) return;
          // On its tee the ball waits for the foot. It starts to fall only when it is hit.
          if (sim.touching(ball, foot)) {
            kicked = 0.02;
            best = tee.x;
            kick = LEG * Math.abs(knee.vel);
            sfx('thud', 0.6);
          } else ball.place(place);
          return;
        }
        kicked += dt;
        best = Math.max(best, pos.x);
        if (net.contains(pos)) done('Goal!', pos);
        else if ((best > tee.x && sim.touching(ball, floor)) || kicked > 2) miss(mode === 'held' ? 'Strong but slow: the ball only rolls. It must fly in.' : 'Too short. Swing all the way through.');
      },
      progress: () => (turn + filled) / JOBS,
      live(n) {
        n.mode = mode === 'free' ? 0 : mode === 'held' ? 1 : 2;
        n.N_sun = SUN;
        n.N_ring = RING;
        n.T_motor = controls.motor.value ? motor.force : 0;
        n.T_leg = n.T_motor * (n.mode === 1 ? (SUN + RING) / SUN : n.mode === 2 ? 1 : 0);
        n.kick = kick;
        n.lift = (STALL * (SUN + RING)) / SUN;
        return { formula: mode };
      },
      frame() {
        for (const m of bagMeshes) m.visible = job === 'bag';
        post.visible = last === 'ball';
        shown.visible = job === 'ball' || (job === 'rest' && last === 'ball');
        zone.visible = last === 'bag';
        net.visible = last === 'ball';
        drawnSun.rotation.y = -sun.pos;
        drawnRing.rotation.y = -(ring.pos + Math.PI / RING);
        for (let i = 0; i < 3; i++) {
          const orbit = knee.pos + ((i / 3) * 2 + 0.5) * Math.PI, r = (SUN + PLANET) * M, planet = planets[i];
          planet.position.set(X + r * Math.cos(orbit), 0, Z + r * Math.sin(orbit));
          // Rolling between sun and ring. Half a tooth of offset lets a tooth meet a gap.
          planet.rotation.y = -(orbit + ((orbit - sun.pos) * SUN) / PLANET + Math.PI + Math.PI / PLANET);
          a.set(X, -0.03, Z);
          b.copy(planet.position).setY(-0.03);
          marks[i].set(a, b);
        }
        twist.set(front, axis.set(0, -push, 0));
        a.copy(foot.pos).setY(-0.12);
        speed.set(a, shin.vel.set(knee.vel * LEG * Math.cos(knee.pos), 0, knee.vel * LEG * Math.sin(knee.pos)));
        status.text = mode === 'free' ? 'Ring is free' : mode === 'held' ? '4 motor turns = 1 leg turn' : 'All turn as one';
        status.at(a.copy(hub).setX(X + 0.2), 0.2); // beside the face
        strength.set(Math.abs(push));
        fast.set(Math.abs(knee.vel));
        face.mood = happy > 0 || turn === JOBS ? 'happy' : stuck > 0.3 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('The ring is free, so the motor only spins the ring.');
    yield s.hold('motor', 1.4);
    const { run } = s;
    for (let jobs = 1; jobs <= JOBS; jobs++) {
      yield s.until(() => run.job() !== 'rest');
      if (run.job() === 'bag') {
        s.say('Heavy: hold the ring. The planets must walk around it and take the leg along.');
        yield s.set('ring', 'held');
        yield s.hold('motor', () => run.turn() >= jobs);
      } else {
        s.say('A kick needs speed: lock the ring to the motor, and all turn as one.');
        yield s.set('ring', 'locked');
        yield s.hold('motor', 0.35);
        yield s.until(() => run.turn() >= jobs, 5);
      }
    }
  },
});
