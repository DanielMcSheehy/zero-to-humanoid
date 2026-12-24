import { bench, defineChallenge, v } from '@kit';
import { HAND_SETUP, hoist, Hoist } from './l8b-fingers-hands.ts';

/** Discs in the order they come. */
const DISCS = [
  { name: 'wafer', label: 'silicon wafer', kg: 0.03, thick: 0.002, material: 'iron' },
  { name: 'glass', label: 'glass disc, 3 times as heavy', kg: 0.09, thick: 0.005, material: 'sky' },
  { name: 'cell', label: 'solar cell, light as a leaf', kg: 0.014, thick: 0.0015, material: 'graphite' },
] as const;
const WIDE = 0.07; // m: radius of every disc
const FROM = -0.15, TO = 0.15, STAND = 0.07, BACK = 0.13; // m
const PLATE = 0.05; // m: from the flange to the bottom of the plate
/**
 * The air, two effects in one curve. Fast air between plate and disc has a low pressure, so the room
 * lifts the disc. Closer than FLOAT the jet pushes it away. The pull is strongest at a gap of BEST.
 */
const PULL = 2, FLOAT = 0.003, BEST = 0.009; // N at full air, m, m
/** Ns/m: a thin film of air is thick as syrup. But with more than CALM times the lift a disc needs, it starts to flutter. */
const FILM = 2, CALM = 2.9;
const lift = (gap: number): number => { const x = (gap - FLOAT) / (BEST - FLOAT); return x * Math.exp(1 - x); };
const X = [-0.17, 0.17] as const, Z = [STAND + 0.005 + PLATE + 0.01, 0.3] as const, HOME = [FROM, 0.25] as const;

/** No disc under the plate: the strip has no lift to show. */
const NOTHING = { unknown: ['L', 'v'] };

export default defineChallenge({
  hook: 'Blow down on a disc, and it jumps up to you. Really.',
  goal: 'Carry three discs to the green stand. Never touch one.',
  why: 'Chip and solar factories lift wafers on fast air: nothing touches the surface, so nothing scratches it.',
  simplified: 'The air is one formula for pull, push and a weak hold sideways. The gap is ten times larger than a real one.',
  hints: [
    'Lower the plate over the disc, then turn the air up slowly.',
    'Too much air makes a light disc flutter. A heavy disc needs more.',
    'Try 50%, then 80%, then 35%. Air barely holds sideways, so move gently.',
  ],
  camera: { from: [0, -0.8, 0.32], look: [0, 0, 0.145] },
  mat: { size: [0.64, 0.4] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [HOME[0], -0.05, HOME[1]], x: X, z: Z, knob: false, geoms: ['wrist', 'stem', 'plate'] },
    air: { type: 'slider', label: 'Air flow', min: 0, max: 100, value: 0, step: 1, unit: '%', keys: ['KeyZ', 'KeyX'] },
  },
  mjcf: () => {
    const crane = hoist({
      body: `
        <geom class="look" type="cylinder" size=".026 .018" pos="0 0 -.018" material="graphite"/>
        <geom name="plate" type="cylinder" size=".062 .006" pos="0 0 ${0.006 - PLATE}" mass=".1" material="shell" friction=".3" priority="1" solref=".006 1"/>
        <geom class="look" type="cylinder" size=".03 .004" pos="0 0 -.036" material="steel"/>`,
      sections: '',
    }, { x: X, z: Z, at: HOME, beam: 0.38, posts: [-0.27, 0.27] });
    return bench(`${HAND_SETUP}
      <worldbody>${crane.body}
        ${[['from', FROM, 'wood'], ['to', TO, 'goal']].map(([name, x, material]) => `
        <geom name="${name}" type="cylinder" size=".045 ${STAND / 2}" pos="${x} 0 ${STAND / 2}" material="${material}"/>`).join('')}
        ${DISCS.map(({ name, kg, thick, material }, i) => `
        <geom type="cylinder" size=".03 ${0.01 + 0.01 * i}" pos="${0.15 * (i - 1)} ${BACK} ${0.01 + 0.01 * i}" material="stone"/>
        <body name="${name}" pos="${i ? 0.15 * (i - 1) : FROM} ${i ? BACK : 0} ${(i ? 0.02 + 0.02 * i : STAND) + thick / 2 + 0.0003}"><freejoint/>
          <geom name="${name}" type="cylinder" size="${WIDE} ${thick / 2}" mass="${kg}" material="${material}" friction=".5 .005 .0001" condim="4" solref=".006 1"/>
          <geom class="look" type="cylinder" size="${WIDE - 0.012} ${thick / 2 + 0.0003}" mass=".00001" material="${i === 1 ? 'glass' : 'steel'}"/></body>`).join('')}
      </worldbody>${crane.sections}`);
  },

  start({ sim, controls, viz, hud, tell, sfx }) {
    const crane = new Hoist(sim, HOME, 3), hand = sim.body('hand'), plate = sim.geom('plate');
    const discs = DISCS.map((d, i) => ({ ...d, body: sim.body(d.name), rack: v(0.15 * (i - 1), BACK, 0.02 + 0.02 * i + d.thick / 2 + 0.0005) }));
    const face = viz.face(hand, v(0, -0.032, 0.026), 0.032);
    const gapGauge = hud.gauge({ label: 'Gap', unit: 'mm', min: 0, max: 12, digits: 1, color: 'signal', goal: [1, 10] });
    const liftGauge = hud.gauge({ label: 'Air lifts with', unit: 'N', min: 0, max: 2, digits: 2, color: 'force' });
    const up = viz.arrow('force', { scale: 0.12, width: 0.004 }), down = viz.arrow('force', { scale: 0.12, width: 0.004 });
    const zone = viz.zone('disc', v(WIDE + 0.008, 0, 0.02), v(TO, 0, STAND + 0.018));
    const at = v(0, 0, 0), force = v(0, 0, 0), turn = v(0, 0, 0), normal = v(0, 0, 0), wind = v(0, 0, 0), flat = hand.quat.clone().identity();
    // The crane follows the handle softly: a calm drag is a calm ride, a flick is a jerk.
    const place = { x: HOME[0] as number, z: HOME[1] as number, vx: 0, vz: 0 };
    const used = [0, 0, 0]; // % of air that carried each disc
    let near = false, now = 0, air = 0, lifts = 0, gap = 0.012, rest = 0, away = 0, sad = 0, puff = 0, flying = false, weak = false;
    const next = (): void => {
      discs[now].body.place(at.set(FROM, 0, STAND + discs[now].thick / 2 + 0.001), flat);
      viz.puff(at, undefined, { count: 6 });
      sfx('pop');
      away = rest = 0;
      flying = false;
    };
    const lose = (pop: string, why: string): void => {
      viz.pop(pop, discs[now].body.pos, 'danger');
      sfx('thud', 0.7);
      tell(why);
      viz.tint(discs[now].name, 0xd81f45);
      sad = 2;
      away = 0.001;
      weak = false;
    };
    return {
      now: () => now,
      gap: () => gap,
      step(dt) {
        const goal = controls.hand.value;
        place.vx += (49 * (goal.x - place.x) - 14 * place.vx) * dt;
        place.vz += (49 * (goal.z - place.z) - 14 * place.vz) * dt;
        place.x += place.vx * dt;
        place.z += place.vz * dt;
        crane.to(place.x, place.z, dt);
        air += Math.max(-3 * dt, Math.min(3 * dt, controls.air.value / 100 - air));
        sad -= dt;
        lifts = 0;
        gap = 0.012;
        near = false;
        if ((puff -= dt) < 0 && air > 0.05) {
          // Air leaves the edge of the plate on all sides.
          puff = 0.05;
          const a = 2.4 * Math.round(sim.time / 0.05);
          at.set(hand.pos.x + 0.066 * Math.cos(a), 0.066 * Math.sin(a), hand.pos.z - PLATE - 0.002);
          viz.puff(at, wind.set(Math.cos(a), Math.sin(a), -0.1).multiplyScalar(0.8 * air), { size: 0.005, spread: 0.02 });
        }
        if (now === discs.length) return;
        const { body, thick, kg, name } = discs[now], { pos, vel, spin, quat } = body;
        const dx = pos.x - hand.pos.x, dy = pos.y - hand.pos.y, off = Math.hypot(dx, dy);
        // Positions are one step old; without this the stiff cushion would swing up by itself.
        const space = hand.pos.z - PLATE - pos.z - thick / 2 + 1.5 * dt * (hand.vel.z - vel.z);
        if (away === 0 && off < 0.045 && space > -0.004 && space < 0.05) {
          near = true;
          gap = Math.max(0, space);
          const power = PULL * air * air * (1 - (off / 0.045) ** 2);
          lifts = power * lift(gap);
          const film = FILM * (1 - (power / (9.81 * kg * CALM)) ** 2) * Math.exp(-gap / 0.004);
          const side = Math.min(1, off / 0.008) * 0.1 * power * Math.exp(-gap / 0.02) / Math.max(off, 1e-6);
          const drag = 0.25 * air;
          force.set(-side * dx + drag * (hand.vel.x - vel.x) * 0.3, -side * dy - drag * vel.y * 0.3, lifts + film * (hand.vel.z - vel.z));
          body.push(force);
          normal.set(0, 0, 1).applyQuaternion(quat);
          const inertia = kg * WIDE * WIDE / 4;
          turn.set(normal.y, -normal.x, 0).multiplyScalar(3000).addScaledVector(spin, -60);
          body.twist(turn.multiplyScalar(inertia * Math.min(1, power / 0.1)));
        }
        if (away === 0) {
          if (pos.z > STAND + 0.03) {
            flying = true;
            used[now] = 100 * air;
          }
          // The plate was close, the air was on, and the disc stayed where it was.
          if (flying || air < 0.05) weak = false;
          else if (off < 0.02 && space < 0.02) weak = true;
          else if (weak && space > 0.045) { weak = false; tell('Too little air: it lifts less than the disc weighs.'); }
          if (sim.touching(body, plate)) lose('Touched!', air > 0.3 ? 'Too much air: it fluttered into the plate. A scratch!' : 'The plate touched it: a scratch.');
          else if (pos.z < STAND - 0.003) lose('Dropped', off > 0.02 ? 'It slid off sideways. Air barely holds there: move gently.' : 'It fell. More air for this one, or move more gently.');
          else if (flying && gap > 0.0119 && zone.contains(pos) && vel.length() < 0.02) rest += dt;
          else if (flying && lifts < 0.5 * 9.81 * kg && zone.contains(pos) && vel.length() < 0.02) rest += dt;
          else rest = 0;
          if (rest > 0.4) {
            sfx('ding');
            viz.pop(`${now + 1} of 3`, zone.pos, 'goal');
            body.place(discs[now].rack, flat);
            now++;
            if (now < discs.length) {
              next();
              tell(`Next: a ${discs[now].label}.`);
            }
          }
        } else if ((away += dt) > 1 && crane.z > Z[0] + 0.05) {
          viz.tint(name, 0xb9c1cf);
          next();
        }
        zone.fill = now / 3;
      },
      progress: () => now / 3,
      live(n) {
        n.r = 1.2;
        n.A = Math.PI * WIDE * WIDE;
        n.L = Math.max(0, lifts);
        n.v = Math.sqrt((2 * n.L) / (n.r * n.A));
        n.near = near ? 1 : 0;
        n.W = discs[Math.min(now, 2)].kg * 9.81;
        [n.a0, n.a1, n.a2] = used;
        return near ? undefined : NOTHING;
      },
      frame() {
        gapGauge.set(1000 * gap);
        liftGauge.set(Math.max(0, lifts));
        up.visible = down.visible = now < 3;
        if (now < 3) {
          const { body, kg } = discs[now];
          up.set(at.set(body.pos.x - 0.02, body.pos.y - WIDE - 0.004, body.pos.z), wind.set(0, 0, Math.max(0, lifts)));
          down.set(at.setX(body.pos.x + 0.02), wind.set(0, 0, -9.81 * kg));
        }
        face.mood = now === 3 ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const low = Z[0];
    s.say('Full air on a light wafer: it flutters into the plate.');
    yield s.set('hand', [FROM, 0, low], 0.9);
    yield s.wait(0.5);
    yield s.set('air', 100);
    yield s.wait(0.8);
    yield s.set('air', 0, 0.3);
    yield s.set('hand', [FROM, 0, 0.24], 0.8);
    for (const [i, [flow, text]] of ([[50, 'Half the air: it jumps up and floats below the plate.'], [80, 'Heavy glass needs more air.'], [35, 'A light cell needs less again.']] as const).entries()) {
      yield s.until(() => s.run.now() === i && s.sim.body(DISCS[i].name).pos.x < FROM + 0.02);
      s.say(text);
      yield s.set('hand', [FROM, 0, low], 0.9);
      yield s.wait(0.6);
      yield s.set('air', flow, 0.6);
      yield s.wait(0.6);
      yield s.set('hand', [FROM, 0, 0.2], 1.2);
      if (i === 0) s.say('Air holds up, but barely sideways: go gently.');
      yield s.set('hand', [TO, 0, 0.2], 2.6);
      yield s.wait(0.4);
      yield s.set('hand', [TO, 0, low], 1.2);
      yield s.wait(0.7);
      yield s.set('air', 0, 0.4);
      yield s.wait(0.7);
      yield s.set('hand', [TO, 0, 0.24], 0.7);
      if (i < 2) yield s.set('hand', [FROM, 0, 0.24], 1);
    }
    yield s.wait(0.5);
  },
});
