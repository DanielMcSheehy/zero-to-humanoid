import { bench, defineChallenge, v } from '@kit';
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { HAND_SETUP, hoist, Hoist } from './l8b-fingers-hands.ts';
import { AIR, SOFT, softHand } from './l8b-soft-hands.ts';

/** Pufferfish in the order they come: radius, mass, swimming speed (m/s), and the lane they get in the clean tank. */
const FISH = [
  { name: 'small', r: 0.028, kg: 0.07, speed: 0.03, lane: -0.035, material: 'brass' },
  { name: 'big', r: 0.048, kg: 0.2, speed: 0.03, lane: 0.05, material: 'mint' },
  { name: 'quick', r: 0.032, kg: 0.09, speed: 0.036, lane: 0, material: 'sky' },
] as const;
const OLD = -0.175, CLEAN = 0.175, HALF = 0.15, DEEP = 0.105; // m: the tanks
const WATER = 0.15, SWIM = 0.075; // m: water level, and the height where fish swim
const HURT = 3.4, POKE = 4.2; // N on one spot: with all fingers around it, and when a single one meets its side
const HOME = [OLD, 0.37] as const;
const X = [OLD - 0.09, CLEAN + 0.09] as const, Z = [0.182, 0.38] as const;
const DOWN = 0.186; // m: hand height with the fingers around a fish

const tank = (x: number, y: number, half: number, deep: number) => `
  <geom type="box" size="${half} ${deep} .004" pos="${x} ${y} .004" material="stone"/>
  ${[-1, 1].map((s) => `
  <geom type="box" size=".003 ${deep} .08" pos="${x + s * half} ${y} .08" material="glass"/>
  <geom type="box" size="${half} .003 .08" pos="${x} ${y + s * deep} .08" material="glass"/>`).join('')}`;

export default defineChallenge({
  hook: 'Rubber fingers full of air: soft enough to carry a live fish.',
  goal: 'Move three pufferfish to the clean tank. Hurt one, and one comes back.',
  why: 'Soft fingers follow a shape by themselves, so one hand can lift fish, fruit and bread without damage.',
  simplified: 'Each finger is a chain of joints with rubber springs; water only carries and slows a fish. Over 3.4 N on a spot hurts it.',
  hints: [
    'Air makes the fingers curl. Suction bends them outwards.',
    'Lower the open hand around the fish, blow in some air, then lift.',
    'The big fish needs -15 kPa on the way down. Hold each fish with about 40 kPa.',
  ],
  camera: { from: [0, -0.98, 0.5], look: [0, 0, 0.19] },
  mat: { size: [0.84, 0.44] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [HOME[0], -0.04, HOME[1]], x: X, z: Z, knob: false, geoms: ['wrist', 'stem'] },
    air: { type: 'slider', label: 'Air pressure', min: -20, max: 90, value: 0, step: 1, unit: 'kPa', keys: ['KeyZ', 'KeyX'] },
  },
  mjcf: () => {
    const crane = hoist(softHand(), { x: X, z: Z, at: HOME, beam: 0.47, posts: [-0.36, 0.36] });
    return bench(`${HAND_SETUP}
      <worldbody>${crane.body}
        ${tank(OLD, 0, HALF, DEEP)}${tank(CLEAN, 0, HALF, DEEP)}
        ${FISH.map(({ name, r, kg, material }, i) => `
        <body name="${name}" pos="${i ? 0.1 * i - 0.15 : OLD} ${i ? 0.3 : 0} ${SWIM}"><freejoint/>
          <geom name="${name}" type="ellipsoid" size="${r * 1.08} ${r} ${r}" mass="${kg}" friction=".5 .01 .001" priority="1" condim="4" solref=".006 1" material="${material}"/>
          ${[-1, 1].map((s) => `
          <geom class="look" mass=".0004" type="sphere" size="${r * 0.2}" pos="${r * 0.78} ${s * r * 0.62} ${r * 0.42}" material="shell"/>
          <geom class="look" mass=".0004" type="sphere" size="${r * 0.11}" pos="${r * 0.88} ${s * r * 0.72} ${r * 0.46}" material="rubber"/>
          <geom class="look" mass=".0004" type="ellipsoid" size="${r * 0.3} ${r * 0.08} ${r * 0.2}" pos="${-r * 0.1} ${s * r * 1.05} 0" euler="0 0 ${s * -25}" material="${material}"/>`).join('')}
          <geom class="look" mass=".0004" type="sphere" size="${r * 0.13}" pos="${r * 1.1} 0 ${-r * 0.05}" material="rose"/>
          <body name="tail_${name}" pos="${-r * 1.02} 0 0"><joint name="tail_${name}" axis="0 0 1" stiffness=".01" damping=".0004" armature=".00002"/>
            <geom class="look" mass=".0004" type="ellipsoid" size="${r * 0.42} ${r * 0.07} ${r * 0.42}" pos="${-r * 0.35} 0 0" material="${material}"/></body>
        </body>`).join('')}
        ${tank(-0.0, 0.3, 0.13, 0.055)}
      </worldbody>${crane.sections}
      <actuator>${FISH.map(({ name }) => `<motor name="tail_${name}" joint="tail_${name}"/>`).join('')}</actuator>`);
  },

  start({ sim, controls, viz, hud, tell, sfx }) {
    const crane = new Hoist(sim, HOME, 0.4), motor = sim.actuator('air');
    const fish = FISH.map((f, i) => ({
      ...f, body: sim.body(f.name), tail: sim.actuator(`tail_${f.name}`), mid: i ? 0.1 * i - 0.15 : OLD, y: i ? 0.3 : 0, way: 1, press: 0, sore: 0,
    }));
    const tips = SOFT.angles.map((_, i) => sim.geom(`soft_${i}_${SOFT.parts - 1}`));
    const palm = sim.body('hand'), face = viz.face(palm, v(0, -0.032, 0.026), 0.032);
    const spot = hud.gauge({ label: 'Hardest spot', unit: 'N', min: 0, max: 6, color: 'force', digits: 1, goal: [0, HURT] });
    const kPa = hud.gauge({ label: 'Air in the fingers', unit: 'kPa', min: -20, max: 90, color: 'signal' });
    viz.contacts({ scale: 0.012, bodies: fish.map((f) => f.body), max: 14 });
    const zone = viz.zone('box', v(HALF - 0.004, DEEP - 0.004, WATER / 2), v(CLEAN, 0, WATER / 2));
    for (const [x, y, half, deep] of [[OLD, 0, HALF, DEEP], [CLEAN, 0, HALF, DEEP], [0, 0.3, 0.13, 0.055]] as const) {
      const water = new Mesh(new BoxGeometry(2 * half - 0.008, 2 * deep - 0.008, WATER - 0.008),
        new MeshStandardMaterial({ color: x === OLD ? 0x8aa17e : 0x7fb6d6, transparent: true, opacity: 0.32, depthWrite: false, roughness: 0.1 }));
      water.position.set(x, y, WATER / 2 + 0.004);
      viz.add(water);
    }
    const push = v(0, 0, 0), turn = v(0, 0, 0), nose = v(0, 0, 0), up = v(0, 0, 0), at = v(0, 0, 0);
    let open = 0, wide = 0, hold = 0, felt = 0, peak = 0, most = 0, now = 0, air = 0, back = 0, sad = 0, free = 0, high = HOME[1] as number, dipped = false;
    return {
      now: () => now,
      hardest: () => (now < fish.length ? fish[now].press : 0),
      step(dt) {
        const goal = controls.hand.value;
        crane.to(goal.x, goal.z, dt);
        air += (controls.air.value - air) * Math.min(1, 7 * dt); // the hose is thin: air takes time
        motor.ctrl = air * AIR.torque;
        sad -= dt;
        for (let i = 0; i < fish.length; i++) {
          const f = fish[i], { body, r } = f, { pos, vel, spin, mass: kg } = body;
          const wet = Math.max(0, Math.min(1, (WATER - pos.z + r) / (2 * r)));
          if (pos.x > f.mid + 0.05) f.way = -1;
          else if (pos.x < f.mid - 0.05) f.way = 1;
          const held = i === now && sim.touching(body, palm), swim = held ? 0 : f.speed * f.way;
          push.set(3 * kg * (swim - vel.x) * 3, 4 * kg * (12 * (f.y - pos.y) * (held ? 0 : 1) - 2 * vel.y), kg * (9.81 + (held ? 0 : 8 * (SWIM - pos.z)) - 5 * vel.z));
          body.push(push.multiplyScalar(wet));
          nose.set(1, 0, 0).applyQuaternion(body.quat);
          up.set(0, 0, 1).applyQuaternion(body.quat);
          const inertia = 0.4 * kg * r * r;
          turn.set(up.y, -up.x, 0).multiplyScalar(60);
          if (!held) turn.z = 25 * (f.way > 0 ? -nose.y : nose.y + (nose.x > 0.9 ? 0.4 : 0));
          turn.addScaledVector(spin, -9);
          body.twist(turn.multiplyScalar(inertia * wet));
          f.tail.ctrl = (wet > 0.5 && !held ? 0.0015 : 0.004) * Math.sin((held ? 30 : 11) * sim.time + i);
        }
        if (now === fish.length) return;
        const f = fish[now], { body } = f, held = sim.touching(body, palm);
        free = held ? 0 : free + dt;
        let press = 0, scared = false;
        const lowering = crane.z < high - 0.02 * dt;
        if (lowering && crane.x < 0 && !held) {
          open = air;
          hold = 0;
        } else if (held) hold = Math.max(hold, air);
        high = crane.z;
        const { contacts } = sim;
        for (let k = 0; k < contacts.length; k++) {
          const c = contacts[k], other = body.owns(c.geom1) ? c.geom2 : body.owns(c.geom2) ? c.geom1 : -1;
          if (other < 0 || !palm.owns(other)) continue;
          press = Math.max(press, c.normalForce);
          if (!lowering || air > 10 || c.pos.z < body.pos.z + 0.65 * f.r) continue;
          for (let i = 0; i < tips.length; i++) scared ||= tips[i].owns(other);
        }
        f.press += (press - f.press) * Math.min(1, 12 * dt);
        felt += (f.press - felt) * Math.min(1, 5 * dt); // a bump of a moment does not count, as for `sore`
        if (back === 0) peak = Math.max(peak, felt);
        const beside = Math.abs(body.pos.x - crane.x) > 0.015;
        f.sore = f.press > (beside ? POKE : HURT) ? f.sore + dt : 0;
        if (back === 0 && (scared || f.sore > 0.2)) {
          back = 0.001;
          sad = 2;
          sfx('thud', 0.6);
          viz.pop(scared ? 'Eek!' : 'Ouch!', body.pos, 'danger');
          tell((scared ? 'Fingertips on its back scare it. Suck them wide open first.' : beside ? 'One finger pokes its side. Wait until the fish is right below the hand.' : 'Too much air: the fish stops the curl, so the rest presses. Use less.') + (now > 0 ? ' One comes back.' : ''));
        } else if (back === 0 && free > 0.25 && body.vel.length() < 0.2 && body.pos.z < 0.2) {
          if (zone.contains(body.pos)) {
            sfx('ding');
            viz.pop(`${now + 1} of 3`, zone.pos, 'goal');
            f.mid = CLEAN;
            f.y = f.lane;
            if (now === 1) wide = open;
            most = Math.max(most, peak);
            peak = 0;
            now++;
            if (now < fish.length) {
              const next = fish[now];
              next.mid = OLD;
              next.y = 0;
              next.body.place(at.set(OLD, 0, SWIM));
              viz.puff(at, undefined, { count: 6 });
              tell(now === 1 ? 'A big one! Do the open fingers fit around it?' : 'This one is quick.');
            }
          } else if (Math.abs(body.pos.x - OLD) > HALF || Math.abs(body.pos.y) > DEEP) {
            back = 0.001;
            sad = 2;
            tell(`It slipped out. Blow in more air before you lift.${now > 0 ? ' One comes back.' : ''}`);
          }
        }
        // A sore or lost fish goes home once the hand has let go.
        if (back > 0) back = held ? 0.001 : back + dt;
        if (back > 0.8) {
          if (now > 0) { // it waits, and the one before comes back: guessing gets nowhere
            f.mid = 0.1 * now - 0.15;
            f.y = 0.3;
            body.place(at.set(f.mid, f.y, SWIM));
            now--;
          }
          const next = fish[now];
          next.mid = OLD;
          next.y = 0;
          next.body.place(at.set(OLD, 0, SWIM));
          viz.puff(at, undefined, { count: 6 });
          back = f.press = f.sore = peak = 0;
        }
        // Down among the fish and up again with nothing.
        if (held || back > 0 || goal.x > 0) dipped = false;
        else if (crane.z < DOWN + 0.02) dipped = true;
        else if (dipped && crane.z > DOWN + 0.09) { dipped = false; tell('The hand is empty. Get the fish between the fingers, then blow in more air.'); }
        zone.fill = now / 3;
      },
      progress: () => now / 3,
      live(n) {
        n.c = (SOFT.parts * AIR.torque) / AIR.stiffness; // rad for every kPa
        n.p = air;
        n.a = n.c * air;
        n.F = now < fish.length ? fish[now].press : 0;
        n.open = wide;
        n.hold = hold;
        n.most = most;
      },
      frame() {
        spot.set(now < fish.length ? fish[now].press : 0);
        kPa.set(air);
        face.mood = now === 3 ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    for (const [i, { name, r }] of FISH.entries()) {
      const body = s.sim.body(name), open = r > 0.03 ? -14 : 0;
      yield s.set('hand', [OLD, 0, 0.37], 0.9);
      s.say(open ? 'A wide fish: suck the air out, and the fingers open.' : 'Wait until it swims below the hand.');
      yield s.set('air', open, 0.6);
      yield s.until(() => Math.abs(body.pos.x - OLD) < 0.02);
      yield s.set('hand', [OLD, 0, DOWN], 0.8);
      if (i === 0) s.say('Blow in air: the fingers curl under it.');
      yield s.set('air', 38, 0.8);
      yield s.wait(0.6);
      yield s.set('hand', [OLD, 0, 0.37], 1);
      yield s.set('hand', [CLEAN, 0, 0.37], 1.4);
      yield s.set('hand', [CLEAN, 0, 0.22], 0.7);
      yield s.set('air', open, 0.5);
      yield s.wait(0.4);
      yield s.set('hand', [CLEAN, 0, 0.37], 0.8);
    }
    yield s.wait(1);
  },
});
