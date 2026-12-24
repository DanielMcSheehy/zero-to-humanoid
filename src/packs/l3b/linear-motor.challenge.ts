import { bench, defineChallenge, v } from '@kit';
import { MathUtils } from 'three';

/** Each trip ends at `x`, with a crate of `kg` on board (0: none). */
const TRIPS = [{ x: 0.42, kg: 0 }, { x: -0.42, kg: 3 }, { x: 0.42, kg: 8 }] as const;
const POLES = 0.2; // metres of track per north-south pair of the travelling field
const PULL = 8; // N, the most that the field can pull
const REACH = 0.7, COILS = 43, GAP = (2 * REACH) / (COILS - 1);
const DECK = 0.176; // height of the loading deck
const LIMIT = 6; // seconds for a trip, or creeping along would never feel the slip
const TURN = 2 * Math.PI;
const { clamp } = MathUtils;
const size = (kg: number) => 0.03 + kg * 0.0045; // half the height of a crate

/** Colour of a coil: teal at +1, dark without current, white at -1. */
function current(k: number): number {
  const to = k > 0 ? 0x00a896 : 0xf5f6fa, a = Math.abs(k), dark = 0x343b52;
  const mix = (shift: number) => Math.round(((dark >> shift) & 255) * (1 - a) + ((to >> shift) & 255) * a) << shift;
  return mix(16) | mix(8) | mix(0);
}

export default defineChallenge({
  hook: 'A spinning motor, cut open and rolled out flat. No gears, no belt.',
  goal: 'Ride the magnetic wave: stop in the green bay three times, 6 s per trip.',
  why: 'Linear motors have no gears to wear or wobble: they drive chip machines, fast pickers and maglev trains.',
  hints: [
    'The cart follows the coloured wave. If the wave runs too fast, it slips underneath.',
    'Speed up gently, and slow down gently.',
    'Heavy crate: start at 0.2 m/s and take two seconds to reach 0.5 m/s.',
  ],
  simplified: 'The pull between coils and magnets is a formula: it grows with the lag, up to 8 N, then the wave slips.',
  camera: { from: [0, -1.75, 0.85], look: [0, 0.05, 0.12] },
  mat: { size: [1.7, 1] },
  controls: {
    wave: { type: 'slider', label: 'Wave speed', min: -1.4, max: 1.4, value: 0, unit: 'm/s', step: 0.02, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`<worldbody>
    <geom type="box" size="${REACH + 0.06} .1 .03" pos="0 0 .03" material="shell"/>
    <geom type="box" size=".01 .1 .03" pos="${-REACH - 0.05} 0 .09" material="rubber"/>
    <geom type="box" size=".01 .1 .03" pos="${REACH + 0.05} 0 .09" material="rubber"/>
    ${Array.from({ length: COILS }, (_, i) => `<geom name="coil_${i}" type="box" size=".0135 .085 .008" pos="${(i * GAP - REACH).toFixed(4)} 0 .066" material="graphite" contype="0" conaffinity="0"/>`).join('')}
    <body name="cart" pos="-.42 0 .1">
      <joint name="cart" type="slide" axis="1 0 0" range="${-REACH + 0.42 + 0.14} ${REACH + 0.42 - 0.14}" limited="true" damping="1" solreflimit=".01 1"/>
      <geom type="box" size=".15 .08 .025" pos="0 0 .05" mass=".8" material="sky"/>
      ${[-1, 0, 1].map((i) => `<geom name="magnet_${i + 1}" type="box" size=".046 .082 .009" pos="${i * 0.1} 0 .013" mass=".05" material="shell" contype="0" conaffinity="0"/>`).join('')}
      <geom type="box" size=".006 .08 .02" pos="-.144 0 .09" mass=".02" material="sky"/>
      <geom type="box" size=".006 .08 .02" pos=".144 0 .09" mass=".02" material="sky"/>
    </body>
    <geom type="box" size=".45 .09 .02" pos="0 .4 .02" material="stone"/>
    ${TRIPS.slice(1).map(({ kg }, i) => `<body name="crate_${i}" pos="${i ? 0.2 : -0.2} .4 ${0.041 + size(kg)}"><freejoint/>
      <geom type="box" size=".11 .06 ${size(kg)}" mass="${kg}" material="${i ? 'iron' : 'wood'}"/></body>`).join('')}
  </worldbody>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const cart = sim.body('cart'), joint = sim.joint('cart');
    const coils = Array.from({ length: COILS }, (_, i) => ({ name: `coil_${i}`, x: i * GAP - REACH }));
    const crates = TRIPS.slice(1).map((_, i) => sim.body(`crate_${i}`)), homes = crates.map((c) => c.pos.clone());
    viz.tint('magnet_0', 0x00a896);
    viz.tint('magnet_2', 0x00a896);
    const face = viz.face(cart, v(0, -0.085, 0.052), 0.055), bay = viz.zone('box', v(0.17, 0.12, 0.09), v(TRIPS[0].x, 0, 0.17));
    const pull = viz.arrow('force', { scale: 0.03, unit: 'N' }), tag = viz.label('', 'force');
    const plot = hud.plot({ label: 'Speed', unit: 'm/s', min: -1.4, max: 1.4, seconds: 6, lines: [{ label: 'Wave', color: 'electric' }, { label: 'Cart', color: 'velocity' }] });
    const clock = hud.gauge({ label: 'Trip time', unit: 's', min: 0, max: 8, digits: 1, color: 'signal', goal: [0, LIMIT] });
    const force = v(0, 0, 0), at = v(0, 0, 0), seat = v(0, 0, 0), parked = hold(1);
    let wave = cart.pos.x, slipped = 0, trip = 0, quiet = 0, stopped = false, time = 0, slips = 0, allSlips = 0;
    return {
      trip: () => trip,
      step(dt) {
        const { x } = cart.pos, speed = controls.wave.value, slip = speed - joint.vel;
        wave += speed * dt;
        const lag = (wave - x) / POLES;
        // Locked to the wave, the field also calms the swing of the cart. A slipping field does not.
        force.x = PULL * Math.sin(TURN * lag) + (Math.abs(slip) < 0.35 ? 20 * clamp(slip, -0.1, 0.1) : 0);
        joint.push(force.x);
        plot.push(speed, joint.vel);
        quiet -= dt;
        if (Math.round(lag) !== slipped) {
          slipped = Math.round(lag);
          slips++;
          allSlips++;
          plot.mark('danger');
          sfx('tap', 0.6);
          if (quiet <= 0) tell('It slipped: the wave ran away from the cart.');
          quiet = 3;
        }
        if (trip === TRIPS.length) return;
        stopped = bay.contains(cart.pos) && Math.abs(x - TRIPS[trip].x) < 0.05 && Math.abs(joint.vel) < 0.05 && Math.abs(speed) < 0.05;
        // The clock starts with the first move of a trip and stands still in the bay.
        if (!stopped && (time > 0 || Math.abs(speed) > 0.05)) time += dt;
        if (time > LIMIT) fail(slips > 0 ? 'Time is up: slipping cost too much. Speed up more gently.' : 'Time is up. Ride a faster wave.');
      },
      progress() {
        if (trip === TRIPS.length) return 1;
        const full = parked(stopped);
        bay.fill = full;
        if (full === 1) {
          sfx('ding');
          viz.pop('Docked!', cart.pos, 'goal');
          if (trip > 0) crates[trip - 1].place(homes[trip - 1]);
          if (++trip < TRIPS.length) {
            const { kg, x } = TRIPS[trip];
            seat.x = cart.pos.x;
            seat.z = DECK + size(kg) + 0.003;
            crates[trip - 1].place(seat);
            viz.puff(seat, undefined, { count: 8 });
            bay.pos.x = x;
            stopped = false;
            time = slips = 0;
            tell(`${kg} kg on board. The same pull must now move more.`);
          }
        }
        return (trip + (trip < TRIPS.length ? 0.99 * full : 0)) / TRIPS.length;
      },
      live(n) {
        n.F = force.x;
        n.F_max = PULL;
        n.m = 1 + TRIPS[Math.min(trip, TRIPS.length - 1)].kg; // the empty cart weighs 1 kg
        n.a = n.F_max / n.m;
        n.took = time;
        n.slips = allSlips;
      },
      frame() {
        for (let i = 0; i < coils.length; i++) viz.tint(coils[i].name, current(Math.cos((TURN * (coils[i].x - wave)) / POLES)), 0.25);
        at.x = cart.pos.x;
        at.y = -0.2;
        at.z = 0.09;
        pull.set(at, force);
        clock.set(time);
        const kg = trip > 0 && trip < TRIPS.length ? TRIPS[trip].kg : 0;
        tag.visible = kg > 0;
        if (kg > 0) tag.number(kg, 'kg').at(crates[trip - 1].pos, size(kg) + 0.05);
        face.mood = quiet > 1.5 ? 'dizzy' : stopped || trip === TRIPS.length ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const cart = s.sim.body('cart');
    s.say('Too fast at once: the wave slips away under the cart.');
    yield s.set('wave', 1.4);
    yield s.wait(1);
    yield s.set('wave', 0);
    yield s.wait(1);
    const captions = ['Start gently, and the cart holds on to the wave.', 'Heavier: speed up and slow down more slowly.', '8 kg: very gently. The orange arrow must stay below 8 N.'];
    for (let i = 0; i < TRIPS.length; i++) {
      const { x } = TRIPS[i], way = Math.sign(x), ramp = [0.6, 1, 1.4][i], top = [0.7, 0.5, 0.44][i];
      s.say(captions[i]);
      yield s.set('wave', way * top, ramp);
      yield s.until(() => way * (x - cart.pos.x) < (top * ramp) / 2 + 0.01);
      yield s.set('wave', way * 0.06, ramp);
      yield s.until(() => way * (x - cart.pos.x) < 0.02);
      yield s.set('wave', 0, 0.1);
      yield s.until(() => s.run.trip() > i);
      yield s.wait(0.5);
    }
  },
});
