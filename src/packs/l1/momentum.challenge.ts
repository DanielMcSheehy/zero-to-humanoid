import { bench, defineChallenge, v } from '@kit';

/**
 * Runaway carts and the mass of yours: a slow heavy one, then in either order a light fast one and one that is heavier still.
 * No two masses are equal, so copying the speed never stops one. The momenta differ so much that no steady push fits all three. A miss brings another of its kind.
 */
const SLOW = [{ kg: 4, speed: 0.25, own: 2 }, { kg: 6, speed: 0.2, own: 3 }, { kg: 4, speed: 0.2, own: 2 }];
const FAST = [{ kg: 1, speed: 0.45, own: 3 }, { kg: 1, speed: 0.4, own: 2 }, { kg: 1, speed: 0.5, own: 3 }];
const STRONG = [{ kg: 8, speed: 0.2, own: 2 }, { kg: 6, speed: 0.25, own: 2 }, { kg: 7, speed: 0.2, own: 2 }];
const ROUNDS = 3;
const HALF = 0.17; // half the length of a cart
const CART = -0.98, RAM = 0.9; // where the bumpers wait, x in metres
const JET = 1.2; // N, your thruster at full power
const ACCEL = 8; // m/s²: the motor of the runaway only works for a moment, then it coasts
const NEAR = 0.18; // how much more or less momentum than the runaway still counts as the same
const SCALE = 0.25; // m per kg·m/s, the same for both arrows
const DECK = 0.115, BLOCK = 0.036; // top of a cart, half the height of a 1 kg block

const cart = (name: string, side: number, look: string, extra: string) => `
  <body name="${name}" pos="${side * HALF} 0 0">
    <joint name="${name}" type="slide" axis="1 0 0"/>
    <inertial pos="0 0 .1" mass="1" diaginertia=".01 .01 .01"/>
    <geom type="box" size="${HALF - 0.02} .1 .018" pos="0 0 ${DECK - 0.018}" material="${look}"/>
    <geom type="cylinder" size=".035 .06" pos="${-side * (HALF - 0.01)} 0 ${DECK - 0.018}" zaxis="0 1 0" material="iron"/>
    ${[-0.09, 0.09].map((x) => [-0.085, 0.085].map((y) => `<geom type="cylinder" size=".04 .01" pos="${x} ${y} .062" zaxis="0 1 0" material="rubber"/>`).join('')).join('')}
    ${(side < 0 ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 3]).map((i) => `<geom name="${name}_${i}" type="box" size="${side < 0 ? 0.042 : 0.07} .075 ${BLOCK - 0.002}" pos="${side < 0 ? 0.09 * (i % 3) - 0.1 : -side * 0.06} 0 ${DECK + BLOCK * (2 * (side < 0 ? Math.floor(i / 3) : i) + 1)}" material="${side < 0 ? 'stone' : 'brass'}"/>`).join('')}
    ${extra}
  </body>`;

export default defineChallenge({
  hook: 'A runaway cart is coming. You have no brakes, only a cart of your own.',
  goal: 'Push your cart to the left, let it roll, and bump three runaways to a stop.',
  why: 'A fast or heavy arm keeps going after its motor stops. Something must take all of its momentum.',
  hints: ['After the bump, the bigger momentum wins. Make both the same.', 'Count the blocks. Half its mass? Then you must be twice as fast.', 'Too fast? Push the other way for a moment before you meet.'],
  simplified: 'The rails have no friction, so only your thruster and the bump change the speed of a cart.',
  camera: { from: [0, -2.65, 1.1], look: [0, 0, 0.24] },
  mat: { size: [2.8, 1] },
  controls: {
    jet: { type: 'slider', label: 'Thruster (hold)', min: -JET, max: JET, step: 0.1, value: 0, unit: 'N', spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  // Both joints read 0 when their bumper is at x = 0, so "touching" and "coupled" mean equal joint positions.
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0" mass="0"/></default>
    <worldbody>
      ${[-0.085, 0.085].map((y) => `<geom type="box" size="1.35 .012 .011" pos="0 ${y} .011" material="steel"/>`).join('')}
      ${cart('cart', -1, 'rose', '')}
      ${cart('ram', 1, 'player', `
        <geom type="box" size=".045 .06 .07" pos=".085 0 ${DECK + 0.07}" material="shell"/>
        <geom type="cylinder" size=".02 .015" pos=".085 0 ${DECK + 0.15}" material="graphite"/>
        <geom name="head" type="box" size=".07 .055 .05" pos=".085 0 ${DECK + 0.21}" material="shell"/>
        <geom type="cylinder" size=".032 .03" pos=".17 0 ${DECK}" zaxis="1 0 0" material="graphite"/>`)}
    </worldbody>
    <equality><joint name="coupler" joint1="cart" joint2="ram" polycoef="0 1 0 0 0" active="false" solref=".02 1"/></equality>`),
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const cart = sim.joint('cart'), ram = sim.joint('ram'), coupler = sim.equality('coupler');
    const cartBody = sim.body('cart'), ramBody = sim.body('ram');
    const face = viz.face(ramBody, v(0.085, -0.057, DECK + 0.21), 0.052);
    // On the way only the speeds are seen. The momentum of both shows at the bump, as they met.
    const speeds = [0, 1].map(() => viz.arrow('velocity', { scale: 0.8, unit: 'm/s', digits: 2, labelAt: 'tail' }));
    const moments = [0, 1].map(() => viz.arrow('signal', { scale: SCALE, unit: 'kg·m/s', digits: 1, width: 0.014, labelAt: 'tail' }));
    const thrust = viz.arrow('force', { scale: 0.18 });
    const tags = [viz.label(''), viz.label('')];
    const pace = hud.gauge({ label: 'Your speed', unit: 'm/s', min: 0, max: 1, digits: 2, color: 'velocity' });
    const from = v(0, -0.1, 0), p = v(0, 0, 0), bump = v(0, -0.1, 0.15), jet = v(0, 0, 0);
    const blocks = (name: string, n: number) => Array.from({ length: n }, (_, i) => viz.scene.meshes[sim.geom(`${name}_${i}`).id]!);
    const cartBlocks = blocks('cart', 8), ramBlocks = blocks('ram', 4);
    const rounds = rng.next() < 0.5 ? [SLOW, FAST, STRONG] : [SLOW, STRONG, FAST];
    const tries = rounds.map((kind) => rng.int(kind.length)); // which of each kind is next, so that a miss brings another one
    let round = 0, missed = false, t = 0, runaway = rounds[0][tries[0]], puff = 0, met = 0; // met: your speed at the bump
    let phase: 'ready' | 'rolling' | 'coupled' = 'ready', motor = false;

    const ready = () => {
      phase = 'ready';
      coupler.active = false;
      cart.pos = CART;
      ram.pos = RAM;
      cart.vel = ram.vel = 0;
      const { kg, speed, own } = (runaway = rounds[round][tries[round]++ % rounds[round].length]);
      sim.model.body_mass[cartBody.id] = kg;
      sim.model.body_mass[ramBody.id] = own;
      tags[0].text = `${kg} kg, ${speed.toFixed(2)} m/s`;
      tags[1].text = `${own} kg`;
      for (let i = 0; i < 8; i++) cartBlocks[i].visible = i < kg;
      for (let i = 0; i < 4; i++) ramBlocks[i].visible = i < own;
      face.mood = 'calm';
    };
    ready();

    return {
      round: () => round,
      ready: () => phase === 'ready' && round < ROUNDS,
      runaway: () => runaway,
      step(dt) {
        controls.jet.enabled = phase !== 'coupled';
        if (round === ROUNDS) return;
        const { kg, speed, own } = runaway, push = phase === 'coupled' ? 0 : -controls.jet.value; // to the left, towards the runaway
        if (phase === 'ready') {
          if (push <= 0) return;
          phase = 'rolling'; // it comes as soon as you set off
          motor = true;
          sfx('whoosh', 0.4);
        }
        if (phase === 'rolling') {
          if (motor) cart.push(kg * Math.min(ACCEL, (speed - cart.vel) / dt));
          if (cart.vel > speed - 1e-6) motor = false;
          ram.push(-push);
          if (ram.pos > RAM && ram.vel > 0) ram.vel = 0; // the end of the rails
          if (Math.abs(push) > 0.05 && (puff -= dt) < 0) {
            puff = 0.05;
            from.set(ramBody.pos.x + 0.21, 0, DECK);
            viz.puff(from, jet.set(Math.sign(push) * (0.5 + Math.abs(push)), 0, 0), { size: 0.012 + Math.abs(push) * 0.008, spread: 0.1 });
          }
          if (cart.pos < ram.pos) return;
          met = Math.max(0, -ram.vel);
          coupler.active = true; // magnets in the bumpers: from now on the carts share one speed
          phase = 'coupled';
          t = 0;
          bump.x = cart.pos;
          viz.puff(bump, undefined, { count: 10, spread: 0.7 });
          sfx('thud', 0.8);
          return;
        }
        t += dt;
        const drift = ram.vel, stopped = Math.abs(drift) * (kg + own) < NEAR * kg * speed;
        if (t < 0.3) return;
        face.mood = stopped ? 'happy' : 'dizzy';
        if (t < 1.4) return;
        if (stopped) {
          viz.pop('Stopped!', bump, 'goal');
          sfx('ding');
          missed = false;
          if (++round < ROUNDS) ready();
          return;
        }
        // A lone miss is free. Two in a row cost a round, so guessing leads nowhere.
        const slower = drift > 0, back = missed && round > 0;
        missed = !missed;
        if (back) round--;
        tell(`${slower ? 'Too little' : 'Too much'} momentum. ${back ? 'Second miss in a row: one more to stop.'
          : kg > own ? `It has more mass than you: be faster than it${slower ? '' : ', but not that much'}.`
            : `It has less mass than you: be slower than it${slower ? ', but not that slow' : ''}.`}`);
        ready();
      },
      progress: () => round / ROUNDS,
      live(n) {
        const { kg, speed, own } = runaway;
        n.m = own;
        n.v = phase === 'coupled' || round === ROUNDS ? met : Math.max(0, -ram.vel);
        n.p = n.m * n.v;
        n.kg = kg;
        n.speed = speed;
        n.need = kg * speed;
      },
      frame() {
        const { kg, speed, own } = runaway, apart = phase !== 'coupled' && round < ROUNDS, x = [cartBody.pos.x - 0.1, ramBody.pos.x + 0.1];
        for (let i = 0; i < 2; i++) {
          from.set(x[i], -0.1, i ? 0.62 : 0.5);
          p.x = apart ? (i ? Math.min(0, ram.vel) : cart.vel) : 0;
          speeds[i].set(from, p);
          p.x = apart ? 0 : i ? -own * met : kg * speed;
          moments[i].set(from, p);
          tags[i].visible = apart;
          tags[i].at(from.set(i ? ramBody.pos.x : cartBody.pos.x, -0.2, 0.03));
        }
        p.x = phase === 'coupled' ? 0 : controls.jet.value;
        thrust.set(from.set(ramBody.pos.x + 0.24, -0.1, DECK), p);
        pace.set(phase === 'coupled' ? met : Math.max(0, -ram.vel));
      },
    };
  },
  *solution(s) {
    const ram = s.sim.joint('ram');
    s.say('As fast as the runaway? Let me see.');
    yield s.wait(0.6);
    yield s.set('jet', -JET, 0.1);
    yield s.until(() => -ram.vel > s.run.runaway().speed);
    yield s.set('jet', 0);
    yield s.wait(0.5);
    yield s.until(() => s.run.ready());
    for (let i = 0; i < ROUNDS; i++) {
      const before = s.run.round(), { kg, speed, own } = s.run.runaway(), goal = (kg * speed) / own;
      s.say(kg > own ? `It has ${kg} kg, I have ${own}: so I must be faster.` : `It has ${kg} kg, I have ${own}: slow is enough.`);
      yield s.wait(1);
      yield s.set('jet', -JET / 2, 0.1);
      yield s.until(() => -ram.vel > goal - 0.01);
      yield s.set('jet', 0);
      yield s.until(() => s.run.round() > before);
    }
  },
});
