import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import type { Rng } from '../../core/rng.ts';

const EMPTY = 2; // kg, cart and passenger
const TOTALS = [3, 5, 8, 13, 21]; // kg, what a cart may weigh with its iron: far enough apart that no push is right for two of them
const ROUNDS = 3, MISSES = 3; // carts to bring through, and how many misses end the attempt
/**
 * Every mass once, in any order, one for each try: ROUNDS and the misses before the last one.
 * A miss brings another mass, so that no step towards the answer helps.
 */
function draw(rng: Rng): number[] {
  const left = [...TOTALS];
  return PARKED.map(() => left.splice(rng.int(left.length), 1)[0]);
}
/** Half the edge of an iron block. */
const half = (kg: number) => 0.028 * Math.cbrt(kg);
const START = -0.78, GATE = 0.42; // x of the cart when it starts, and when it is through
const CLOSE = 1.4; // seconds until the gate is shut
const THIN = 0.03, TALL = 0.15; // half sizes of the passenger: it tips above g x THIN / TALL
const TIP = (9.81 * THIN) / TALL;
const SLOW = (2 * (GATE - START)) / CLOSE ** 2;
const DECK = 0.15, SEAT = -0.13;
const PARKED = [-0.48, -0.28, -0.08, 0.12, 0.32]; // x of the blocks that wait behind the track

export default defineChallenge({
  hook: 'A tall passenger, a closing gate, and a cart that changes weight.',
  goal: 'Set a push that makes about 1.5 m/s², then go. Three carts, two misses at most.',
  why: 'An empty robot and a loaded one need different motor force for the same motion.',
  hints: ['Read the mass on the cart. Every kilogram needs its own share of the push.', 'Push = mass × acceleration, and every cart needs about 1.5 m/s².', 'A cart of 10 kg would need 10 × 1.5 = 15 N.'],
  camera: { from: [-0.14, -2.5, 0.95], look: [-0.14, 0, 0.3] },
  mat: { size: [2.2, 1] },
  controls: {
    push: { type: 'slider', label: 'Push', min: 0, max: 36, value: 0, unit: 'N', step: 0.5, keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  // The wheels weigh next to nothing. Spinning them up would take a push of its own, and the cart would feel heavier than its label.
  mjcf: (_, rng) => bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size="1.08 .012 .01" pos="0 -.09 .01" material="steel"/>
      <geom class="ghost" type="box" size="1.08 .012 .01" pos="0 .09 .01" material="steel"/>
      <geom class="ghost" type="box" size=".02 .02 .42" pos="${GATE + 0.24} .19 .42" material="graphite"/>
      <geom class="ghost" type="box" size=".02 .02 .42" pos="${GATE + 0.24} -.19 .42" material="graphite"/>
      <geom class="ghost" type="box" size=".025 .21 .02" pos="${GATE + 0.24} 0 .85" material="graphite"/>
      <body name="gate" mocap="true" pos="${GATE + 0.24} 0 .7"><geom class="ghost" type="box" size=".012 .17 .13" material="rose"/></body>
      <body name="cart" pos="${START} 0 0">
        <joint name="cart" type="slide" axis="1 0 0"/>
        <geom type="box" size=".22 .085 .02" pos="0 0 ${DECK - 0.02}" mass="1.18" friction="1 .005 .0001" material="shell"/>
        <geom type="box" size=".008 .075 .1" pos="${SEAT + THIN + 0.012} 0 ${DECK + 0.1}" mass=".1" friction=".2" material="sky"/>
        <geom type="box" size=".006 .085 .04" pos=".214 0 ${DECK + 0.04}" mass=".1" material="sky"/>
        <geom type="box" size=".11 .004 .02" pos=".1 -.081 ${DECK + 0.02}" mass=".05" material="sky"/>
        <geom type="box" size=".11 .004 .02" pos=".1 .081 ${DECK + 0.02}" mass=".05" material="sky"/>
        <geom class="ghost" type="cylinder" size=".035 .03" pos="-.25 0 ${DECK - 0.03}" euler="0 90 0" mass=".1" material="player"/>
        <site name="nozzle" pos="-.29 0 ${DECK - 0.03}"/>
        ${[-0.14, 0.14].map((x, i) => `<body name="axle_${i}" pos="${x} 0 .065">
          <joint name="axle_${i}" axis="0 1 0" armature="1e-7"/>
          ${[-1, 1].map((y) => `<geom class="ghost" type="cylinder" size=".045 .012" pos="0 ${0.09 * y} 0" euler="90 0 0" mass=".0004" material="rubber"/>
          <geom class="ghost" type="box" size=".032 .013 .005" pos="0 ${0.09 * y} 0" mass=".0001" material="steel"/>`).join('')}
        </body>`).join('')}
      </body>
      <body name="passenger" pos="${START + SEAT} 0 ${DECK + TALL}">
        <freejoint/>
        <geom name="passenger" type="box" size="${THIN} .055 ${TALL}" mass=".4" condim="4" friction="1 .005 .0001" priority="1" material="mint"/>
      </body>
      ${draw(rng).map((total, i) => {
        const kg = total - EMPTY, h = half(kg);
        return `<body name="block_${i}" pos="${PARKED[i]} .38 ${h}"><freejoint/><geom type="box" size="${h} ${h} ${h}" mass="${kg}" material="iron"/></body>`;
      }).join('')}
    </worldbody>
    <equality>${[0, 1].map((i) => `<joint joint1="axle_${i}" joint2="cart" polycoef="0 22.2 0 0 0"/>`).join('')}</equality>`),

  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const cart = sim.joint('cart'), body = sim.body('cart'), nozzle = sim.site('nozzle'), gate = sim.body('gate');
    const axles = [sim.joint('axle_0'), sim.joint('axle_1')];
    const passenger = sim.body('passenger'), blocks = PARKED.map((_, i) => sim.body(`block_${i}`));
    const face = viz.face(passenger, v(0, -0.057, 0.08), 0.03);
    const force = viz.arrow('force', { scale: 0.02, unit: 'N', digits: 1, labelAt: 'tail' });
    const accel = viz.arrow('acceleration', { scale: 0.12, unit: 'm/s²', digits: 1, labelAt: 'tail' });
    const mass = viz.label('', 'signal'), gauge = hud.gauge({ label: 'Acceleration', unit: 'm/s²', min: 0, max: 5, digits: 1, color: 'acceleration', goal: [SLOW + 0.1, TIP - 0.1] });
    const missed = hud.gauge({ label: 'Misses', min: 0, max: MISSES, digits: 0, color: 'danger' });
    const at = new Vector3(), push = new Vector3(), shown = new Vector3(), jet = new Vector3();
    let round = 0, misses = 0, tried = 0, state: 'ready' | 'run' | 'through' | 'lost' = 'ready', t = 0, f = 0, a = 0, puff = 0, kg = EMPTY;
    const rounds = Array.from({ length: ROUNDS }, () => ({ F: 0, m: 0, a: 0 })); // of each cart that got through

    /** Puts the cart back at the start with the load of this try. */
    const load = () => {
      cart.pos = cart.vel = 0;
      for (const axle of axles) axle.pos = axle.vel = 0;
      state = 'ready';
      t = f = a = 0;
      passenger.place(at.set(START + SEAT, 0, DECK + TALL + 0.001), level);
      blocks.forEach((block, i) => {
        const h = half(block.mass);
        if (i === tried) block.place(at.set(START + 0.07, 0, DECK + h + 0.001), level);
        else if (i === tried - 1) block.place(at.set(PARKED[i], 0.38, h + 0.001), level);
      });
      kg = Math.round(body.mass + passenger.mass + blocks[tried].mass);
      mass.number(kg, 'kg');
      gate.place(at.set(GATE + 0.24, 0, 0.7));
      controls.push.enabled = controls.go.enabled = true;
    };
    const level = passenger.quat.clone();
    load();
    const miss = (why: string) => {
      state = 'lost';
      t = 0;
      sfx('thud');
      if (++misses === MISSES) fail(why);
      else tell(`${why} Now another cart.`);
    };

    return {
      ready: () => state === 'ready' && t > 0.5,
      kg: () => kg,
      step(dt) {
        if (state === 'ready') {
          t += dt;
          body.push(push.set(-1000 * cart.pos - 200 * cart.vel, 0, 0)); // the brake
          if (!controls.go.value) return;
          state = 'run';
          t = 0;
          f = controls.push.value; // now it is too late to change it
          controls.push.enabled = controls.go.enabled = false;
          sfx('whoosh', 0.5);
        }
        if (state === 'run') {
          // Everything that rides along, not the cart alone: the passenger rocks a little. The speeds of bodies are one step old.
          const block = blocks[tried];
          if (t > 1.5 * dt) a = (body.mass * body.vel.x + passenger.mass * passenger.vel.x + block.mass * block.vel.x) / (kg * (t - dt));
          t += dt;
          body.push(push.set(f, 0, 0));
          if (f > 0 && (puff -= dt) < 0) {
            puff = 0.05;
            viz.puff(nozzle.pos, jet.set(-1 - f / 8, 0, 0), { size: 0.012 + f / 900, spread: 0.1 });
          }
          gate.place(at.set(GATE + 0.24, 0, 0.7 - 0.55 * Math.min(1, t / CLOSE)));
          const { x, y } = passenger.quat, upright = 1 - 2 * (x * x + y * y);
          if (upright < 0.75) return miss(`Tipped over: ${f} N on ${kg} kg makes ${(f / kg).toFixed(1)} m/s². That is too much.`);
          if (body.pos.x > GATE) {
            state = 'through';
            Object.assign(rounds[round], { F: f, m: kg, a });
            t = 0;
            viz.pop('Through!', at.set(GATE, 0, 0.55), 'goal');
            sfx('ding');
            round++;
          } else if (t > CLOSE) miss(`The gate is shut: ${f} N on ${kg} kg makes only ${(f / kg).toFixed(1)} m/s².`);
          return;
        }
        // Brakes. The passenger leans on the board in front of it.
        t += dt;
        body.push(push.set(Math.max(-7, Math.min(7, -14 * cart.vel)) * kg, 0, 0));
        if (t < 1.6 || round === ROUNDS || misses === MISSES) return;
        const passed = state === 'through';
        tried++;
        load();
        viz.puff(body.pos, undefined, { count: 8 });
        if (passed) tell(`Now ${kg} kg. The last push does not fit any more.`);
      },
      progress: () => round / ROUNDS,
      live(n) {
        n.F = a > 0 ? f : 0; // no push while the brake holds; after the run, the numbers of that run
        n.m = kg;
        n.a = a;
        n.waiting = state === 'ready' ? 1 : 0;
        let light = rounds[0], heavy = rounds[0];
        for (const run of rounds) {
          if (run.m < light.m) light = run;
          if (run.m > heavy.m) heavy = run;
        }
        n.F_light = light.F;
        n.m_light = light.m;
        n.a_light = light.a;
        n.F_heavy = heavy.F;
        n.m_heavy = heavy.m;
        n.a_heavy = heavy.a;
      },
      frame() {
        const on = state === 'run' ? f : 0;
        force.set(at.set(body.pos.x - 0.31 - on * 0.02, -0.12, DECK - 0.03), shown.set(on, 0, 0));
        accel.set(at.set(body.pos.x - 0.05, -0.12, 0.56), shown.set(state === 'run' ? a : 0, 0, 0));
        gauge.set(Math.max(0, a));
        missed.set(misses);
        mass.at(at.set(body.pos.x + 0.1, -0.1, DECK + 0.17));
        face.mood = state === 'through' ? 'happy' : Math.abs(passenger.quat.y) > 0.04 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    for (const text of ['Every kilogram needs its share', 'Another mass, another push', 'The same motion once more']) {
      yield s.until(() => s.run.ready());
      const kg = s.run.kg(), push = Math.round(kg * 1.5 * 2) / 2;
      s.say(`${text}: ${kg} × 1.5 is ${push} N.`);
      yield s.wait(0.6);
      yield s.set('push', push, 0.8);
      yield s.wait(0.5);
      yield s.tap('go');
      yield s.until(() => s.sim.joint('cart').pos > GATE - START);
      yield s.wait(0.3);
    }
  },
});
