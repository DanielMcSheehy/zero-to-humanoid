import { bench, defineChallenge, v } from '@kit';
import { finRayJaw, HAND_SETUP, hoist, Hoist, parallelJaw } from './l8b-fingers-hands.ts';

/** Mushrooms: cap radius, mass, place in the bed, and the pull that breaks each one loose. */
const CAPS = [
  { name: 'middle', r: 0.034, kg: 0.09, x: -0.26, root: 5 },
  { name: 'small', r: 0.027, kg: 0.06, x: -0.07, root: 4.5 },
  { name: 'large', r: 0.038, kg: 0.11, x: 0.12, root: 5 },
] as const;
const BRUISE = 6.5; // N on one spot
const SOIL = 0.03, STALK = 0.045, ROOT = 2500; // m, m, N/m: the springy hold of the roots; sideways the stalk sways easily
const BASKET = 0.35, LONG = 0.105; // x of the basket, half its length
const HOME = [-0.165, 0.3] as const, X = [-0.29, 0.42] as const, Z = [0.186, 0.33] as const;
const SPOTS = 8;

export default defineChallenge({
  hook: 'Push these fingers in the middle, and their tips bend towards you.',
  goal: 'Pick three mushrooms and drop them in the basket. Bruise none.',
  why: 'Fin ray fingers wrap around food by their shape alone: no motor inside, no sensor, no bruise.',
  simplified: 'A mushroom counts as bruised when one spot carries more than 6.5 N. Real ones bruise bit by bit.',
  hints: ['A stiff plate touches a round cap in one spot. All the force goes there.', 'Fin rays bend around the cap and share the force over many spots.', 'Fin rays: go low over the mushroom, squeeze about 5 N, then pull up.'],
  camera: { from: [0.05, -1, 0.5], look: [0.05, 0, 0.17] },
  mat: { size: [1, 0.36] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [HOME[0], -0.04, HOME[1]], x: X, z: Z, knob: false, geoms: ['wrist', 'stem'] },
    squeeze: { type: 'slider', label: 'Squeeze', min: 0, max: 20, value: 0, step: 1, unit: 'N', keys: ['KeyZ', 'KeyX'] },
    fingers: { type: 'choice', label: 'Fingers', options: { flat: 'Stiff plates', fin: 'Fin rays' }, value: 'flat', rebuild: true },
  },
  mjcf: ({ fingers }) => {
    const crane = hoist(fingers.value === 'fin' ? finRayJaw() : parallelJaw({ width: 0.13 }), { x: X, z: Z, at: HOME, beam: 0.42 });
    return bench(`${HAND_SETUP}
      <worldbody>${crane.body}
        <geom type="box" size=".235 .06 ${SOIL / 2}" pos="-.065 0 ${SOIL / 2}" material="wood"/>
        <geom class="look" type="box" size=".228 .053 .001" pos="-.065 0 ${SOIL}" material="graphite"/>
        ${CAPS.map(({ name, r, kg, x }) => `
        <body name="root_${name}" pos="${x} 0 ${SOIL + 0.004}" gravcomp="1"><joint name="root_${name}" type="slide" axis="0 0 1" stiffness="${ROOT}" damping="8" armature=".02"/><joint type="slide" axis="1 0 0" stiffness="150" damping="8" armature=".02"/>
          <geom class="look" type="sphere" size=".006" mass=".01" material="card"/></body>
        <body name="${name}" pos="${x} 0 ${SOIL + STALK}"><freejoint/>
          <geom name="${name}" type="ellipsoid" size="${r} ${r} ${0.8 * r}" mass="${kg}" friction=".35 .01 .001" condim="4" priority="1" solref=".006 1" material="shell"/>
          <geom name="stalk_${name}" type="capsule" size="${0.36 * r}" fromto="0 0 ${-0.4 * r} 0 0 ${0.36 * r - STALK + 0.004}" mass=".01" friction=".35 .01 .001" priority="1" material="card"/></body>`).join('')}
        <body name="basket" pos="${BASKET} 0 0">
          <geom type="box" size="${LONG} .07 .004" pos="0 0 .004" material="card"/>
          ${[-1, 1].map((s) => `<geom type="box" size=".004 .07 .025" pos="${s * LONG} 0 .029" material="card"/><geom type="box" size="${LONG} .004 .025" pos="0 ${s * 0.07} .029" material="card"/>`).join('')}
        </body>
      </worldbody>
      <equality>${CAPS.map(({ name }) => `<weld name="${name}" body1="root_${name}" body2="${name}" solref=".004 1"/>`).join('')}</equality>${crane.sections}`);
  },
  start({ sim, controls, viz, hud, tell, sfx }) {
    const flat = controls.fingers.value === 'flat', crane = new Hoist(sim, HOME, 0.4), motor = sim.actuator('grip');
    // Lean of each part of the fin rays, for the lesson: how far do the tips bend back?
    const fins = flat ? [] : ([['left', 1], ['right', -1]] as const).map(([side, away]) => ({ away, parts: [1, 2, 3, 4, 5].map((k) => sim.joint(`fin_${side}_${k}`)) }));
    const caps = CAPS.map((cap) => ({ ...cap, body: sim.body(cap.name), weld: sim.equality(cap.name), spring: sim.joint(`root_${cap.name}`), peak: 0, worst: 0, bruise: 0, done: false, away: 0 }));
    const face = viz.face(sim.body('hand'), v(0, -0.032, 0.026), 0.032);
    const spot = hud.gauge({ label: 'Hardest spot', unit: 'N', min: 0, max: 12, color: 'force', digits: 1, goal: [0, BRUISE] });
    const spread = hud.gauge({ label: 'Spots touching', min: 0, max: SPOTS, color: 'signal' });
    const pull = hud.gauge({ label: 'Pull on the roots', unit: 'N', min: 0, max: 8, color: 'force', digits: 1 });
    viz.contacts({ scale: 0.006, bodies: caps.map((c) => c.body), max: 14 });
    const zone = viz.zone('box', v(LONG - 0.006, 0.064, 0.055), v(BASKET, 0, 0.06)), at = v(0, 0, 0), jaws = [sim.body('jaw_left'), sim.body('jaw_right')];
    let hardest = 0, bend = 0, falling = 0, lastZ = HOME[1] as number, gripped = -1, count = 0, worst = 0, spots = 0, tug = 0, sad = 0;
    const bentBack = (): number => {
      let back = 0;
      for (let i = 0; i < fins.length; i++) {
        const { away, parts } = fins[i];
        let lean = 0, furthest = 0;
        for (let k = 0; k < parts.length; k++) {
          lean += away * parts[k].pos;
          furthest = Math.max(furthest, lean);
        }
        back = Math.max(back, furthest - lean);
      }
      return back;
    };
    return {
      count: () => count,
      worst: () => worst,
      spots: () => spots,
      step(dt) {
        const goal = controls.hand.value;
        crane.to(goal.x, goal.z, dt);
        const wanted = controls.squeeze.value || -6;
        motor.ctrl += Math.max(-40 * dt, Math.min(40 * dt, wanted - motor.ctrl));
        const { contacts } = sim;
        worst = spots = tug = 0;
        sad -= dt;
        // The hand was on its way down with fingers that are not open.
        falling = controls.squeeze.value > 0 && crane.z < lastZ - 0.02 * dt ? 0.3 : falling - dt;
        lastZ = crane.z;
        for (let i = 0; i < caps.length; i++) {
          const cap = caps[i], { body } = cap;
          let most = 0, held = false;
          for (let k = 0; k < contacts.length; k++) {
            const c = contacts[k];
            const other = body.owns(c.geom1) ? c.geom2 : body.owns(c.geom2) ? c.geom1 : -1;
            if (other < 0 || !(jaws[0].owns(other) || jaws[1].owns(other))) continue;
            held = true;
            if (c.normalForce > 0.05) spots++;
            most = Math.max(most, c.normalForce);
          }
          if (held && crane.z < Z[0] + 0.04) gripped = cap.weld.active && cap.away === 0 ? i : -1;
          cap.worst += (most - cap.worst) * Math.min(1, 15 * dt);
          worst = Math.max(worst, cap.worst);
          if (crane.x < BASKET - LONG - 0.06) cap.peak = Math.max(cap.peak, cap.worst);
          if (held && !cap.weld.active) bend = Math.max(bend, bentBack());
          if (cap.weld.active) {
            const force = ROOT * cap.spring.pos;
            tug = Math.max(tug, force);
            if (force > cap.root) { cap.weld.active = false; sfx('pop'); viz.puff(body.pos, undefined, { count: 6, size: 0.014 }); }
          }
          // Over the basket the fingers may brush its wall: that is not the squeeze.
          cap.bruise = cap.worst > BRUISE && crane.x < BASKET - LONG - 0.06 ? cap.bruise + dt : 0;
          if (cap.bruise > 0.1 && cap.away === 0 && !cap.done) {
            cap.away = 0.001;
            viz.tint(cap.name, 0x8a5a3a);
            viz.pop('Bruised', body.pos, 'danger');
            sfx('thud', 0.6);
            sad = 2;
            tell(falling > 0 ? 'Bruised from above: open the fingers (0 N) before you go down.' : flat ? 'One spot carries all the force: bruised. Let go for a new one.' : 'Too hard, even for fin rays. Let go for a new one.');
          }
          const lost = !cap.weld.active && !cap.done && !zone.contains(body.pos) && body.vel.length() < 0.02 && !held;
          // A bruised or dropped one is replaced once the hand has let go.
          if (cap.away > 0 || lost) cap.away = held ? 0.001 : cap.away + dt;
          if (cap.away > 1) {
            body.place(at.set(cap.x, 0, SOIL + STALK));
            cap.weld.active = true;
            viz.tint(cap.name, 0xf5f6fa);
            viz.puff(at, undefined, { count: 6 });
            cap.away = cap.worst = cap.peak = cap.bruise = 0;
          }
          if (!cap.done && cap.away === 0 && !held && zone.contains(body.pos) && body.vel.length() < 0.05) {
            cap.done = true;
            count++;
            hardest = Math.max(hardest, cap.peak);
            sfx('ding');
            viz.pop(`${count} of 3`, zone.pos, 'goal');
          }
        }
        // Up again, and the mushroom still stands: the squeeze was too light.
        if (gripped >= 0 && crane.z > Z[0] + 0.06) {
          if (controls.squeeze.value > 0) tell(flat ? 'It slipped off: each flat plate holds the round cap at one spot only.' : 'It slipped off. Squeeze a little harder.');
          gripped = -1;
        }
        zone.fill = count / 3;
      },
      progress: () => count / 3,
      live(n) {
        n.fins = flat ? 0 : 1;
        n.n = spots;
        n.b = bentBack();
        n.most = hardest;
        n.bend = bend;
      },
      frame() {
        spot.set(worst);
        spread.set(spots);
        pull.set(Math.max(0, tug));
        face.mood = count === 3 ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Stiff plates touch a round cap in one spot each.');
    yield s.set('hand', [CAPS[0].x, 0, 0.32], 0.4);
    yield s.set('hand', [CAPS[0].x, 0, 0.2], 0.8);
    yield s.wait(0.3);
    yield s.set('squeeze', 9, 1);
    yield s.wait(1);
    s.say('Fin rays bend around it and share the force.');
    yield s.set('squeeze', 0, 0.3);
    yield s.set('fingers', 'fin', 0.5);
    for (const [i, { x }] of CAPS.entries()) {
      yield s.set('hand', [x, 0, 0.32], 1);
      yield s.wait(0.2);
      yield s.set('hand', [x, 0, 0.19], 0.7);
      yield s.wait(0.2);
      yield s.set('squeeze', 5, 0.8);
      yield s.wait(0.6);
      if (i === 1) s.say('Smaller cap: the same fingers fit again.');
      yield s.set('hand', [x, 0, 0.32], 1.2);
      yield s.set('hand', [BASKET - 0.062 + 0.062 * i, 0, 0.32], 1.2);
      yield s.wait(0.5);
      yield s.set('hand', [BASKET - 0.062 + 0.062 * i, 0, 0.24], 0.5);
      yield s.set('squeeze', 0, 0.3);
      yield s.wait(0.5);
      yield s.set('hand', [BASKET, 0, 0.32], 0.4);
    }
    yield s.wait(1);
  },
});
