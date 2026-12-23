import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** What the cart weighs in each round, all together. The passenger stays the same. */
const EMPTY = 2; // kg, cart and passenger
const ROUNDS = [
  { block: '', kg: EMPTY },
  { block: 'big', kg: EMPTY + 6 },
  { block: 'small', kg: EMPTY + 2 },
] as const;
const START = -0.78, GATE = 0.42; // x of the cart when it starts, and when it is through
const CLOSE = 1.55; // seconds until the gate is shut
const THIN = 0.033, TALL = 0.15; // half sizes of the passenger: it tips above g x THIN / TALL
const TIP = (9.81 * THIN) / TALL;
const SLOW = (2 * (GATE - START)) / CLOSE ** 2;
const DECK = 0.15, SEAT = -0.13;

export default defineChallenge({
  hook: 'A tall passenger, a closing gate, and a cart that changes weight.',
  goal: 'Push each cart through the gate in time. Do not tip the passenger over.',
  why: 'An empty robot and a loaded one need different motor force for the same motion.',
  hints: ['Watch the cyan arrow: it is the acceleration, and it must stay in the green.', 'Four times the mass needs four times the force.', 'Hold about 3.5 N, then 14 N, then 7 N.'],
  camera: { from: [0, -2.5, 0.95], look: [0, 0, 0.3] },
  mat: { size: [2.2, 1] },
  controls: {
    push: { type: 'slider', label: 'Push (hold)', min: 0, max: 24, value: 0, unit: 'N', step: 0.5, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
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
        <geom type="box" size=".22 .085 .02" pos="0 0 ${DECK - 0.02}" mass=".7" friction="1 .005 .0001" material="shell"/>
        <geom type="box" size=".008 .075 .1" pos="${SEAT + THIN + 0.012} 0 ${DECK + 0.1}" mass=".1" friction=".2" material="sky"/>
        <geom type="box" size=".006 .085 .04" pos=".214 0 ${DECK + 0.04}" mass=".1" material="sky"/>
        <geom type="box" size=".11 .004 .02" pos=".1 -.081 ${DECK + 0.02}" mass=".05" material="sky"/>
        <geom type="box" size=".11 .004 .02" pos=".1 .081 ${DECK + 0.02}" mass=".05" material="sky"/>
        <geom class="ghost" type="cylinder" size=".035 .03" pos="-.25 0 ${DECK - 0.03}" euler="0 90 0" mass=".1" material="player"/>
        <site name="nozzle" pos="-.29 0 ${DECK - 0.03}"/>
        ${[-0.14, 0.14].map((x, i) => `<body name="axle_${i}" pos="${x} 0 .065">
          <joint name="axle_${i}" axis="0 1 0" armature=".0001"/>
          ${[-1, 1].map((y) => `<geom class="ghost" type="cylinder" size=".045 .012" pos="0 ${0.09 * y} 0" euler="90 0 0" mass=".12" material="rubber"/>
          <geom class="ghost" type="box" size=".032 .013 .005" pos="0 ${0.09 * y} 0" mass=".005" material="steel"/>`).join('')}
        </body>`).join('')}
      </body>
      <body name="passenger" pos="${START + SEAT} 0 ${DECK + TALL}">
        <freejoint/>
        <geom name="passenger" type="box" size="${THIN} .055 ${TALL}" mass=".4" condim="4" friction="1 .005 .0001" priority="1" material="mint"/>
      </body>
      <body name="big" pos="-.25 .38 .06"><freejoint/><geom type="box" size=".08 .06 .06" mass="6" material="iron"/></body>
      <body name="small" pos=".05 .38 .035"><freejoint/><geom type="box" size=".05 .045 .035" mass="2" material="iron"/></body>
    </worldbody>
    <equality>${[0, 1].map((i) => `<joint joint1="axle_${i}" joint2="cart" polycoef="0 22.2 0 0 0"/>`).join('')}</equality>`),

  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const cart = sim.joint('cart'), body = sim.body('cart'), nozzle = sim.site('nozzle'), gate = sim.body('gate');
    const axles = [sim.joint('axle_0'), sim.joint('axle_1')];
    const passenger = sim.body('passenger'), blocks = [sim.body('big'), sim.body('small')];
    const face = viz.face(passenger, v(0, -0.057, 0.08), 0.03);
    const force = viz.arrow('force', { scale: 0.02, unit: 'N', digits: 1, labelAt: 'tail' });
    const accel = viz.arrow('acceleration', { scale: 0.12, unit: 'm/s²', digits: 1, labelAt: 'tail' });
    const mass = viz.label('', 'signal'), gauge = hud.gauge({ label: 'Acceleration', unit: 'm/s²', min: 0, max: 5, digits: 1, color: 'acceleration', goal: [SLOW + 0.1, TIP - 0.1] });
    const speed = hud.gauge({ label: 'Speed', unit: 'm/s', min: 0, max: 3, digits: 1, color: 'velocity' });
    const at = new Vector3(), push = new Vector3(), shown = new Vector3(), jet = new Vector3();
    let round = 0, state: 'ready' | 'run' | 'through' | 'late' = 'ready', t = 0, a = 0, before = 0, puff = 0, kg = EMPTY;
    let pushed = 0, first = 0; // N·s in this run, and the speed when its clock started
    const pushes = [0, 0, 0], accels = [0, 0, 0]; // the average of each cart that got through

    /** Puts the cart back at the start with the load of this round. */
    const load = () => {
      cart.pos = cart.vel = 0;
      for (const axle of axles) axle.pos = axle.vel = 0;
      state = 'ready';
      t = a = before = 0;
      passenger.place(at.set(START + SEAT, 0, DECK + TALL + 0.001), level);
      for (const b of blocks) if (b.pos.z > 0.1) b.place(at.set(b.name === 'big' ? -0.25 : 0.05, 0.38, 0.065), level);
      const block = blocks.find((b) => b.name === ROUNDS[round].block);
      block?.place(at.set(START + 0.09, 0, DECK + (round === 1 ? 0.065 : 0.04)), level);
      kg = ROUNDS[round].kg;
      mass.number(kg, 'kg');
      gate.place(at.set(GATE + 0.24, 0, 0.7));
    };
    const level = passenger.quat.clone();
    load();

    return {
      round: () => round,
      ready: () => state === 'ready' && t > 0.5,
      step(dt) {
        t += dt;
        a += (((cart.vel - before) / dt) - a) * Math.min(1, dt / 0.04);
        before = cart.vel;
        const f = state === 'ready' || state === 'run' ? controls.push.value : 0;
        if (f > 0) body.push(push.set(f, 0, 0));
        if (f > 0 && (puff -= dt) < 0) {
          puff = 0.05;
          viz.puff(nozzle.pos, jet.set(-1 - f / 8, 0, 0), { size: 0.012 + f / 900, spread: 0.1 });
        }

        const { x, y } = passenger.quat, upright = 1 - 2 * (x * x + y * y);
        if (upright < 0.75) return fail('Tipped over: too much acceleration. A lighter cart needs less push.');

        if (state === 'ready') {
          if (cart.pos < 0.003) return;
          state = 'run';
          t = pushed = 0;
          first = cart.vel;
          sfx('whoosh', 0.5);
        }
        if (state === 'run') {
          pushed += f * dt;
          gate.place(at.set(GATE + 0.24, 0, 0.7 - 0.55 * Math.min(1, t / CLOSE)));
          if (body.pos.x > GATE) {
            state = 'through';
            pushes[round] = pushed / t;
            accels[round] = (cart.vel - first) / t;
            t = 0;
            viz.pop('Through!', at.set(GATE, 0, 0.55), 'goal');
            sfx('ding');
            round++;
          } else if (t > CLOSE) {
            state = 'late';
            t = 0;
            sfx('thud');
            tell('The gate is shut: too little acceleration for this mass. Push harder.');
          }
          return;
        }
        // Brakes. The passenger leans on the board in front of it.
        body.push(push.set(Math.max(-7, Math.min(7, -14 * cart.vel)) * kg, 0, 0));
        if (t > 1.3 && round < ROUNDS.length) {
          const next = state === 'through';
          load();
          viz.puff(body.pos, undefined, { count: 8 });
          if (next) tell(round === 1 ? 'Four times the mass. The same push will be too slow now.' : 'Lighter again: half of that. Careful!');
        }
      },
      progress: () => round / ROUNDS.length,
      live(n) {
        const pushing = state === 'ready' || state === 'run';
        n.F = pushing ? controls.push.value : 0;
        n.m = kg;
        n.a = pushing ? Math.max(0, a) : 0;
        n.F_light = pushes[0];
        n.a_light = accels[0];
        n.F_heavy = pushes[1];
        n.a_heavy = accels[1];
      },
      frame() {
        const pushing = state === 'ready' || state === 'run';
        const f = pushing ? controls.push.value : 0;
        force.set(at.set(body.pos.x - 0.31 - f * 0.02, -0.12, DECK - 0.03), shown.set(f, 0, 0));
        accel.set(at.set(body.pos.x - 0.05, -0.12, 0.56), shown.set(pushing ? a : 0, 0, 0));
        gauge.set(pushing ? Math.max(0, a) : 0);
        speed.set(Math.max(0, cart.vel));
        mass.at(at.set(body.pos.x + 0.1, -0.1, DECK + 0.17));
        const { y } = passenger.quat;
        face.mood = state === 'through' ? 'happy' : Math.abs(y) > 0.04 ? 'dizzy' : state === 'late' ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    for (const [f, text] of [
      [3.5, 'A light cart: a gentle, steady push.'],
      [3.5, 'The same push on four times the mass: too slow.'],
      [14, 'Four times the mass, four times the push.'],
      [7, 'Half the mass again, half the push.'],
    ] as const) {
      yield s.until(() => s.run.ready());
      s.say(text);
      yield s.wait(0.5);
      yield s.set('push', f, 0.1);
      yield s.until(() => !s.run.ready() && s.sim.joint('cart').pos > 0.01);
      yield s.until(() => s.sim.joint('cart').vel < 0.05 || s.sim.body('cart').pos.x > GATE + 0.02);
      yield s.set('push', 0);
      yield s.wait(0.2);
    }
  },
});
