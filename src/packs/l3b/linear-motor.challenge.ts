import { bench, defineChallenge, v } from '@kit';
import { MathUtils, Quaternion } from 'three';
import { draw } from './play-l3b-push.ts';

/** How fast a trip starts, in m/s². 8 N then pull 2, 3, 4, 5 or 6 kg, cart included, and never one more. */
const STARTS = [3.3, 2.4, 1.8, 1.5, 1.3];
const TRIPS = 3, CRATES = 7;
const POLES = 0.2; // metres of track per north-south pair of the travelling field
const PULL = 8; // N, the most that the field can pull
const REACH = 0.7, COILS = 43, GAP = (2 * REACH) / (COILS - 1);
const END = 0.42, DECK = 0.175; // x of the bays; height of the loading deck
const SOFT = 0.12; // seconds for the start to grow, and to fade
const TURN = 2 * Math.PI;
const { clamp } = MathUtils;

/** Colour of a coil: teal at +1, dark without current, white at -1. */
function current(k: number): number {
  const to = k > 0 ? 0x00a896 : 0xf5f6fa, a = Math.abs(k), dark = 0x343b52;
  const mix = (shift: number) => Math.round(((dark >> shift) & 255) * (1 - a) + ((to >> shift) & 255) * a) << shift;
  return mix(16) | mix(8) | mix(0);
}

export default defineChallenge({
  hook: 'A spinning motor, cut open and rolled out flat. No gears, no belt.',
  goal: 'Load as many crates as the wave can still pull along, then go. Three trips.',
  why: 'Linear motors have no gears to wear or wobble: they drive chip machines, fast pickers and maglev trains.',
  hints: [
    'Pull = mass × start, and the wave has 8 N. A faster start leaves less for the load.',
    '8 N at a start of 4 m/s² would move 2 kg: the cart, 1 kg, and one crate.',
  ],
  simplified: 'The pull between coils and magnets is a formula: it grows with the lag, up to 8 N, then the wave slips.',
  camera: { from: [0, -1.75, 0.85], look: [0, 0.05, 0.14] },
  mat: { size: [1.7, 1] },
  controls: {
    crates: { type: 'slider', label: 'Crates of 1 kg', min: 0, max: CRATES, value: 0, step: 1, keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  mjcf: bench(`<worldbody>
      <geom type="box" size="${REACH + 0.06} .1 .03" pos="0 0 .03" material="shell"/>
      <geom type="box" size=".01 .1 .03" pos="${-REACH - 0.05} 0 .09" material="rubber"/><geom type="box" size=".01 .1 .03" pos="${REACH + 0.05} 0 .09" material="rubber"/>
      ${Array.from({ length: COILS }, (_, i) => `<geom name="coil_${i}" type="box" size=".0135 .085 .008" pos="${(i * GAP - REACH).toFixed(4)} 0 .066" material="graphite" contype="0" conaffinity="0"/>`).join('')}
      <body name="cart" pos="${-END} 0 .1"><joint name="cart" type="slide" axis="1 0 0" range="${-REACH + END + 0.14} ${REACH + END - 0.14}" limited="true" solreflimit=".01 1"/>
        <geom type="box" size=".15 .08 .025" pos="0 0 .05" mass=".81" material="sky" friction="1.2"/>
        ${[-1, 0, 1].map((i) => `<geom name="magnet_${i + 1}" type="box" size=".046 .082 .009" pos="${i * 0.1} 0 .013" mass=".05" material="shell" contype="0" conaffinity="0"/>`).join('')}
        <geom type="box" size=".006 .08 .02" pos="-.144 0 .09" mass=".02" material="sky"/><geom type="box" size=".006 .08 .02" pos=".144 0 .09" mass=".02" material="sky"/>
      </body>
      <geom type="box" size=".45 .06 .02" pos="0 .32 .02" material="stone"/>
      ${Array.from({ length: CRATES }, (_, i) => `<body name="crate_${i}" pos="${((i - (CRATES - 1) / 2) * 0.12).toFixed(2)} .32 .071"><freejoint/><geom type="box" size=".03 .03 .03" mass="1" friction="1.2" material="wood"/></body>`).join('')}
    </worldbody>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const cart = sim.body('cart'), joint = sim.joint('cart'), starts = draw(rng, STARTS, TRIPS);
    const coils = Array.from({ length: COILS }, (_, i) => ({ name: `coil_${i}`, x: i * GAP - REACH }));
    const crates = Array.from({ length: CRATES }, (_, i) => sim.body(`crate_${i}`)), homes = crates.map((c) => c.pos.clone());
    viz.tint('magnet_0', 0x00a896);
    viz.tint('magnet_2', 0x00a896);
    const face = viz.face(cart, v(0, -0.085, 0.052), 0.055), bay = viz.zone('box', v(0.17, 0.12, 0.09), v(END, 0, 0.17));
    const pull = viz.arrow('force', { scale: 0.03, unit: 'N', digits: 1 }), need = viz.arrow('acceleration', { scale: 0.09, unit: 'm/s²', digits: 1 }), mass = viz.label('', 'signal');
    const gauge = hud.gauge({ label: 'Pull of the wave', unit: 'N', min: 0, max: 10, digits: 1, color: 'force', goal: [0, PULL] });
    const force = v(0, 0, 0), at = v(0, 0, 0), seat = v(0, 0, 0), shown = v(0, 0, 0), level = new Quaternion();
    let trip = 0, state: 'ready' | 'run' | 'there' | 'lost' = 'ready', t = 0, loaded = 0, kg = 1, a = 0;
    let wave = cart.pos.x, ref = wave, speed = 0, way = 1, hold = 0; // the ride that the wave is asked for, and how long it pulls evenly
    const best = { m: 0, F: 0, a: 0 }; // the heaviest trip so far, to tell after a win

    const load = (n: number) => {
      crates.forEach((crate, i) => {
        if (i < n) crate.place(seat.set(cart.pos.x + ((i % 4) - 1.5) * 0.066, i < 4 ? -0.036 : 0.036, DECK + 0.031), level);
        else if (i < loaded) crate.place(homes[i], level);
      });
      loaded = n;
      kg = 1 + n;
    };
    /** The start wanted `s` seconds after "Go": up, even, down to braking, even, and out. */
    const wanted = (s: number) => {
      const full = 2 * hold + 4 * SOFT;
      const half = s < full / 2 ? s : full - s, k = clamp(Math.min(half / SOFT, (full / 2 - half) / SOFT), 0, 1);
      return s < full ? a * k * (s < full / 2 ? 1 : -1) : 0;
    };
    return {
      ready: () => state === 'ready' && t > 0.4,
      trips: () => trip,
      start: () => starts[Math.min(trip, TRIPS - 1)],
      step(dt) {
        t += dt;
        if (state === 'ready') {
          if (controls.crates.value !== loaded) {
            load(controls.crates.value);
            sfx('tap', 0.5);
          }
          joint.push(-900 * (cart.pos.x - ref) - 120 * joint.vel); // the brake
          if (!controls.go.value) return;
          state = 'run';
          t = 0;
          a = starts[trip];
          hold = (Math.sqrt(SOFT * SOFT + (8 * END) / a) - 3 * SOFT) / 2;
          controls.crates.enabled = controls.go.enabled = false;
          sfx('whoosh', 0.5);
        }
        // A drive knows its load: it sends the wave just as far ahead as that pull takes, a quarter of a pole pair at most.
        const now = state === 'run' || state === 'lost' ? wanted(t) * way : 0;
        speed += now * dt;
        ref += speed * dt;
        wave = ref + (POLES / TURN) * Math.asin(clamp((kg * now) / PULL, -1, 1));
        const lag = wave - cart.pos.x;
        force.x = clamp(PULL * Math.sin((TURN * lag) / POLES) + 8 * clamp(speed - joint.vel, -0.05, 0.05), -PULL, PULL);
        joint.push(force.x);
        if (state === 'run' && Math.abs(lag) > 0.6 * POLES) {
          state = 'lost';
          sfx('thud');
          fail(`It slipped: ${kg} kg at ${a.toFixed(1)} m/s² need ${(kg * a).toFixed(1)} N. The wave has ${PULL} N.`);
        } else if (state === 'run' && t > 2 * hold + 4 * SOFT + 0.35) {
          if (kg < Math.floor(PULL / a)) {
            state = 'lost';
            fail(`It arrived, but it only took ${(kg * a).toFixed(1)} of ${PULL} N. There was room for more.`);
            return;
          }
          if (kg > best.m) Object.assign(best, { m: kg, F: kg * a, a });
          state = 'there';
          t = 0;
          trip++;
          sfx('ding');
          viz.pop('Delivered!', cart.pos, 'goal');
        } else if (state === 'there' && t > 0.9 && trip < TRIPS) {
          viz.puff(cart.pos, undefined, { count: 8 });
          way = -way;
          speed = 0;
          ref = -END * way;
          load(0);
          state = 'ready';
          t = 0;
          controls.crates.enabled = controls.go.enabled = true;
          bay.pos.x = END * way;
          tell(`Back again, with a start of ${starts[trip].toFixed(1)} m/s². What fits now?`);
        }
      },
      progress: () => trip / TRIPS,
      live(n) {
        n.m = kg;
        n.a = state === 'run' ? Math.abs(force.x) / kg : 0; // nothing pulls before "Go"
        n.F = n.m * n.a;
        n.start = starts[Math.min(trip, TRIPS - 1)];
        n.best_m = best.m;
        n.best_F = best.F;
        n.best_a = best.a;
      },
      frame() {
        for (let i = 0; i < coils.length; i++) viz.tint(coils[i].name, current(Math.cos((TURN * (coils[i].x - wave)) / POLES)), 0.25);
        const { x } = cart.pos;
        pull.set(at.set(x, -0.2, 0.09), state === 'ready' ? shown.set(0, 0, 0) : force);
        need.set(at.set(x + 0.17 * way, -0.1, 0.24), shown.set(state === 'ready' ? starts[trip] * way : 0, 0, 0));
        gauge.set(state === 'ready' ? 0 : Math.abs(force.x));
        mass.number(kg, 'kg').at(at.set(x, 0, DECK + 0.12));
        bay.visible = trip < TRIPS;
        face.mood = state === 'lost' ? 'dizzy' : state === 'there' ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    for (const [i, text] of ['8 N must do it', 'Another start, another load', 'The same 8 N again'].entries()) {
      yield s.until(() => s.run.ready());
      const start = s.run.start(), kg = Math.floor(PULL / start);
      s.say(`${text}: ${kg} kg × ${start.toFixed(1)} = ${(kg * start).toFixed(1)} N. One more kilogram is too much.`);
      yield s.wait(0.6);
      yield s.set('crates', kg - 1, 0.8);
      yield s.wait(0.6);
      yield s.tap('go');
      yield s.until(() => s.run.trips() > i);
    }
  },
});
