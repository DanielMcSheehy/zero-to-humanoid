import { BoxGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

const EMPTY = 2; // kg, cart and passenger
/** What the cart weighs on each ride, one after the other (kg). `rng` picks one of each kind. */
const RIDES = [[[3, 9], [3, 10], [4, 11]], [[9, 3], [10, 3], [11, 4]], [[3, 9, 4], [4, 11, 3], [3, 10, 5]]] as const;
const HOLD = 1.1; // seconds in the green before the next sand comes, or the ride is over
const POUR = 1; // seconds that the sand takes
const LONG = 18, START = -LONG / 2; // m, the track, and x of the cart when it starts
const THIN = 0.03, TALL = 0.15; // half sizes of the passenger: it tips above 9.81 x THIN / TALL = 2 m/s²
const SLOW = 0.6, FAST = 1.5; // m/s², the green band
const DECK = 0.15, SEAT = -0.13, TUB = 0.07; // height of the deck, x of the passenger and of the sand on the cart

export default defineChallenge({
  hook: 'A tall passenger, and a cart that changes weight on the way.',
  goal: 'Hold the acceleration in the green while the sand comes and goes. Tip nobody!',
  why: 'An empty robot and a loaded one need different motor force for the same motion.',
  hints: ['Sand coming in? The same push does less and less. Push harder with it.', 'Sand running out? Ease off with it, or the passenger tips over.', 'Three times the mass needs three times the push.'],
  simplified: 'The sand joins and leaves the cart at the speed of the cart, so only the mass changes.',
  camera: { from: [START + 0.35, -2.4, 0.95], look: [START + 0.35, 0, 0.3], follow: 'cart' },
  mat: { size: [LONG + 1, 1] },
  controls: {
    push: { type: 'slider', label: 'Push (hold)', min: 0, max: 16, value: 0, unit: 'N', step: 0.1, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  // The wheels weigh next to nothing. Spinning them up would take a push of its own, and the cart would feel heavier than its label.
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${[-0.09, 0.09].map((y) => `<geom class="ghost" type="box" size="${LONG / 2 + 0.35} .012 .01" pos="0 ${y} .01" material="steel"/>`).join('')}
      <geom class="ghost" type="box" size=".03 .2 .14" pos="${-START + 0.35} 0 .14" material="rose"/>
      <body name="cart" pos="${START} 0 0">
        <joint name="cart" type="slide" axis="1 0 0"/>
        <geom type="box" size=".22 .085 .02" pos="0 0 ${DECK - 0.02}" mass="1.18" friction="1 .005 .0001" material="shell"/>
        <geom type="box" size=".008 .075 .1" pos="${SEAT + THIN + 0.012} 0 ${DECK + 0.1}" mass=".1" friction=".2" material="sky"/>
        <geom type="box" size=".006 .085 .06" pos=".214 0 ${DECK + 0.06}" mass=".1" material="sky"/>
        <geom type="box" size=".145 .004 .02" pos="${TUB} -.081 ${DECK + 0.02}" mass=".05" material="sky"/>
        <geom type="box" size=".145 .004 .06" pos="${TUB} .081 ${DECK + 0.06}" mass=".05" material="sky"/>
        <geom class="ghost" type="cylinder" size=".035 .03" pos="-.25 0 ${DECK - 0.03}" euler="0 90 0" mass=".1" material="player"/>
        <site name="nozzle" pos="-.29 0 ${DECK - 0.03}"/>
        <body name="sand" pos="${TUB} 0 ${DECK + 0.05}"><inertial pos="0 0 0" mass="1" diaginertia=".001 .001 .001"/></body>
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
    </worldbody>
    <equality>${[0, 1].map((i) => `<joint joint1="axle_${i}" joint2="cart" polycoef="0 22.2 0 0 0"/>`).join('')}</equality>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const cart = sim.joint('cart'), body = sim.body('cart'), nozzle = sim.site('nozzle'), sand = sim.body('sand');
    const axles = [sim.joint('axle_0'), sim.joint('axle_1')], passenger = sim.body('passenger'), level = passenger.quat.clone();
    const face = viz.face(passenger, v(0, -0.057, 0.08), 0.03);
    const force = viz.arrow('force', { scale: 0.04, unit: 'N', digits: 1, labelAt: 'tail' });
    const accel = viz.arrow('acceleration', { scale: 0.2, unit: 'm/s²', digits: 1, labelAt: 'tail' });
    const mass = viz.label('', 'signal'), news = viz.label('', 'signal');
    const pile = viz.add(new Mesh(new BoxGeometry(0.27, 0.15, 1).translate(0, 0, 0.5), new MeshStandardMaterial({ color: 0xe0b872, roughness: 0.95 })));
    const gauge = hud.gauge({ label: 'Acceleration', unit: 'm/s²', min: 0, max: 3, digits: 1, color: 'acceleration', goal: [SLOW, FAST] });
    const green = hud.gauge({ label: 'Time in the green', unit: 's', min: 0, max: 3 * HOLD, digits: 1, color: 'goal' });
    const at = new Vector3(), push = new Vector3(), shown = new Vector3(), jet = new Vector3();
    let ride = 0, state: 'ready' | 'run' | 'there' | 'lost' = 'ready', t = 0, a = 0, before = 0, puff = 0, grain = 0;
    let loads: readonly number[] = [], part = 0, held = 0, kg = EMPTY, f = 0;
    const light = { F: 0, m: 0, a: 0 }, heavy = { F: 0, m: 0, a: 0 }; // the lightest and the heaviest that rode in the green

    const load = () => {
      cart.pos = cart.vel = 0;
      for (const axle of axles) axle.pos = axle.vel = 0;
      passenger.place(at.set(START + SEAT, 0, DECK + TALL + 0.001), level);
      loads = rng.pick<readonly number[]>(RIDES[ride]);
      kg = loads[0];
      part = held = t = a = before = 0;
      state = 'ready';
    };
    load();
    const lose = (why: string) => {
      state = 'lost';
      t = 0;
      sfx('thud');
      tell(why);
    };

    return {
      ride: () => ride,
      ready: () => state === 'ready',
      kg: () => kg,
      step(dt) {
        t += dt;
        const riding = state === 'ready' || state === 'run';
        controls.push.enabled = riding;
        f = riding ? controls.push.value : 0;
        // The mass follows the plan of this ride, as fast as sand runs.
        const goal = loads[part], flow = part > 0 ? Math.abs(goal - loads[part - 1]) / POUR : 0;
        const next = kg + Math.max(-flow * dt, Math.min(flow * dt, goal - kg));
        if (next !== kg && (grain -= dt) < 0) {
          grain = 0.03;
          const fills = goal > kg;
          viz.puff(at.set(body.pos.x + TUB + (rng.next() - 0.5) * 0.12, fills ? 0 : -0.1, fills ? 0.75 : DECK - 0.02), jet.set(cart.vel, 0, fills ? -3 : -1), { size: 0.016, spread: 0.1 });
        }
        kg = next;
        sim.model.body_mass[sand.id] = kg - EMPTY;
        a += ((cart.vel - before) / dt - a) * Math.min(1, dt / 0.06);
        before = cart.vel;

        if (riding) {
          body.push(push.set(f, 0, 0));
          if (f > 0 && (puff -= dt) < 0) {
            puff = 0.05;
            viz.puff(nozzle.pos, jet.set(cart.vel - 1 - f / 4, 0, 0), { size: 0.012 + f / 500, spread: 0.1 });
          }
          if (state === 'ready') {
            if (f === 0) body.push(push.set(-1000 * cart.pos - 200 * cart.vel, 0, 0)); // the brake
            if (cart.pos < 0.003) return;
            state = 'run';
            t = 0;
            sfx('whoosh', 0.5);
          }
          const { x, y } = passenger.quat;
          if (1 - 2 * (x * x + y * y) < 0.75) return lose(goal < kg || part > 0 && goal < loads[part - 1] ? 'Tipped over! Less mass needs less push. Ease off while the sand runs out.' : 'Tipped over: too much acceleration for a tall passenger. Push more gently.');
          if (cart.pos > LONG) {
            const why = a > FAST ? 'Push more gently, into the green.' : part === 0 ? 'Push harder, into the green.' : goal > loads[part - 1] ? 'A heavier cart needs more push: keep up with the sand.' : 'You eased off too far: a light cart still needs some push.';
            return lose(`End of the track. ${why}`);
          }
          if (a < SLOW || a > FAST) return;
          held += dt;
          if (kg === goal) {
            const best = light.m === 0 || kg < light.m ? light : kg > heavy.m ? heavy : undefined;
            if (best && held > HOLD * (part + 0.6)) Object.assign(best, { F: f, m: kg, a: f / kg });
          }
          if (held < HOLD * (part + 1)) return;
          if (++part < loads.length) {
            sfx('pop');
            return;
          }
          part--;
          state = 'there';
          t = 0;
          ride++;
          viz.pop('Smooth ride!', at.set(body.pos.x, 0, 0.6), 'goal');
          sfx('ding');
          return;
        }
        // Brakes. The passenger leans on the board in front of it.
        body.push(push.set(Math.max(-7, Math.min(7, -14 * cart.vel)) * kg, 0, 0));
        if (t < 1.5 || ride === RIDES.length) return;
        const fine = state === 'there';
        load();
        viz.puff(body.pos, undefined, { count: 8 });
        if (fine) tell(ride === 1 ? 'Next ride: this time the sand runs out on the way.' : 'Last ride: sand in, and sand out again.');
      },
      progress: () => (ride + (state === 'run' ? Math.min(0.99, held / (HOLD * loads.length)) : 0)) / RIDES.length,
      live(n) {
        n.m = kg;
        n.F = f;
        n.a = f / kg;
        n.filling = state !== 'run' || kg === loads[part] ? 0 : loads[part] > kg ? 1 : -1;
        n.F_light = light.F;
        n.m_light = light.m;
        n.a_light = light.a;
        n.F_heavy = heavy.F;
        n.m_heavy = heavy.m;
        n.a_heavy = heavy.a;
      },
      frame() {
        const { x } = body.pos, running = state === 'run';
        force.set(at.set(x - 0.31 - f * 0.04, -0.12, DECK - 0.03), shown.set(f, 0, 0));
        accel.set(at.set(x - 0.05, -0.12, 0.56), shown.set(running ? Math.max(0, a) : 0, 0, 0));
        gauge.set(state === 'there' || state === 'lost' ? 0 : Math.max(0, a));
        green.set(held);
        pile.position.set(x + TUB, 0, DECK);
        pile.scale.z = Math.max(0.002, (kg - EMPTY) * 0.016);
        mass.number(kg, 'kg', 1).at(at.set(x + 0.12, -0.1, DECK + 0.2));
        news.visible = running && kg !== loads[part];
        if (news.visible) news.at(at.set(x + 0.4, 0, 0.62)).text = loads[part] > kg ? 'sand in' : 'sand out';
        face.mood = state === 'there' ? 'happy' : Math.abs(passenger.quat.y) > 0.04 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    for (const [ride, text] of ['Sand comes in, so I push harder and harder.', 'Sand runs out: I ease off with it.', 'More mass, more push. Less mass, less push.'].entries()) {
      yield s.until(() => s.run.ready());
      s.say(text);
      yield s.wait(0.6);
      while (s.run.ride() === ride) yield s.set('push', s.run.kg(), 0.08);
      yield s.set('push', 0);
    }
  },
});
