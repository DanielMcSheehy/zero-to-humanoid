import { bench, defineChallenge, heat, v } from '@kit';
import { BoxGeometry, MathUtils, Mesh, MeshStandardMaterial, Quaternion } from 'three';

/** What rides along. Ice melts and hot iron cools down, so each has its own time in seconds. Half sizes in metres. */
const CARGO = [
  { name: 'ice', kg: 1, time: 5, size: [0.05, 0.05, 0.055] },
  { name: 'iron', kg: 6, time: 6, size: [0.06, 0.05, 0.032] },
  { name: 'iron', kg: 16, time: 5.6, size: [0.085, 0.06, 0.05] },
  { name: 'ice', kg: 1, time: 3.4, size: [0.05, 0.05, 0.055] },
] as const;
const POLES = 0.2; // metres of track per north-south pair of the travelling field
const PULL = 8; // N, the most that the field can pull
const END = 0.5; // x of the two bays
const REACH = 0.8, COILS = 49, GAP = (2 * REACH) / (COILS - 1);
const NEAR = 0.08; // metres that the cart may be off in a bay
const DECK = 0.176; // height of the loading deck
const TURN = 2 * Math.PI;
const { clamp } = MathUtils;
/** The first trip goes right, the next one back. */
const way = (trip: number) => (trip % 2 ? -1 : 1);

/** Colour of a coil: teal at +1, dark without current, white at -1. */
function current(k: number): number {
  const to = k > 0 ? 0x00a896 : 0xf5f6fa, a = Math.abs(k), dark = 0x343b52;
  const mix = (shift: number) => Math.round(((dark >> shift) & 255) * (1 - a) + ((to >> shift) & 255) * a) << shift;
  return mix(16) | mix(8) | mix(0);
}

export default defineChallenge({
  hook: 'A spinning motor, cut open and rolled out flat. No gears, no belt.',
  goal: 'Ride the magnetic wave to the green bay before the ice melts or the iron cools.',
  why: 'Linear motors have no gears to wear or wobble: they drive chip machines, fast pickers and maglev trains.',
  hints: [
    'The cart hangs behind the coloured wave. If the wave hurries off, it slips underneath.',
    'Light ice can take a quick start. Heavy iron needs a slow one: let the speed grow.',
    'Slow down as gently as you sped up, or the iron swings past the bay.',
  ],
  simplified: 'The pull between coils and magnets is a formula: it grows with the lag, up to 8 N, then the wave slips.',
  camera: { from: [0, -1.9, 0.9], look: [0, 0.05, 0.12] },
  mat: { size: [1.9, 1] },
  controls: {
    wave: { type: 'slider', label: 'Wave speed', min: -1.4, max: 1.4, value: 0, unit: 'm/s', step: 0.02, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`<worldbody>
      <geom type="box" size="${REACH + 0.06} .1 .03" pos="0 0 .03" material="shell"/>
      <geom type="box" size=".01 .1 .03" pos="${-REACH - 0.05} 0 .09" material="rubber"/><geom type="box" size=".01 .1 .03" pos="${REACH + 0.05} 0 .09" material="rubber"/>
      ${Array.from({ length: COILS }, (_, i) => `<geom name="coil_${i}" type="box" size=".0135 .085 .008" pos="${(i * GAP - REACH).toFixed(4)} 0 .066" material="graphite" contype="0" conaffinity="0"/>`).join('')}
      <body name="cart" pos="${-END} 0 .1"><joint name="cart" type="slide" axis="1 0 0" range="${-REACH + END + 0.14} ${REACH + END - 0.14}" limited="true" damping="1" solreflimit=".01 1"/>
        <geom type="box" size=".15 .08 .025" pos="0 0 .05" mass=".8" material="sky"/>
        ${[-1, 0, 1].map((i) => `<geom name="magnet_${i + 1}" type="box" size=".046 .082 .009" pos="${i * 0.1} 0 .013" mass=".05" material="shell" contype="0" conaffinity="0"/>`).join('')}
        <geom type="box" size=".006 .08 .02" pos="-.144 0 .09" mass=".02" material="sky"/><geom type="box" size=".006 .08 .02" pos=".144 0 .09" mass=".02" material="sky"/>
      </body>
      <geom type="box" size=".6 .09 .02" pos="0 .4 .02" material="stone"/>
      ${CARGO.map(({ name, kg, size }, i) => `<body name="cargo_${i}" pos="${-0.45 + i * 0.3} .4 ${0.041 + size[2]}"><freejoint/><geom name="${name}_${i}" type="box" size="${size.join(' ')}" mass="${kg}" ${name === 'ice' ? 'group="3"' : 'material="iron"'}/></body>`).join('')}
    </worldbody>`),
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const cart = sim.body('cart'), joint = sim.joint('cart');
    const coils = Array.from({ length: COILS }, (_, i) => ({ name: `coil_${i}`, x: i * GAP - REACH }));
    const cargo = CARGO.map((_, i) => sim.body(`cargo_${i}`)), homes = cargo.map((c) => c.pos.clone()), level = new Quaternion();
    const ice = CARGO.map(({ name, size: [x, y, z] }) => name === 'ice' && viz.add(new Mesh(new BoxGeometry(2 * x, 2 * y, 2 * z).translate(0, 0, z), new MeshStandardMaterial({ color: 0x9fd8f5, roughness: 0.05, transparent: true, opacity: 0.8 }))));
    viz.tint('magnet_0', 0x00a896);
    viz.tint('magnet_2', 0x00a896);
    const face = viz.face(cart, v(0, -0.085, 0.052), 0.055), bay = viz.zone('box', v(0.15 + NEAR, 0.12, 0.09), v(END, 0, 0.17));
    const pull = viz.arrow('force', { scale: 0.03, unit: 'N' }), tag = viz.label('', 'signal');
    const plot = hud.plot({ label: 'Speed', unit: 'm/s', min: -1.4, max: 1.4, seconds: 6, lines: [{ label: 'Wave', color: 'electric' }, { label: 'Cart', color: 'velocity' }] });
    const clock = hud.gauge({ label: 'Time left', unit: 's', min: 0, max: 7, digits: 1, color: 'signal' });
    const force = v(0, 0, 0), at = v(0, 0, 0), seat = v(0, 0, 0), parked = hold(0.6);
    let wave = cart.pos.x, slipped = 0, trip = 0, quiet = 0, stopped = false, time = 0, slips = 0, armed = true, idle = 0, lost = 0;
    const iron = { took: 0, slips: 0 }; // the heaviest trip, to tell after a win

    /** Puts the cargo of this trip on the cart, and the clock back. */
    const load = () => {
      const { size } = CARGO[trip];
      seat.set(cart.pos.x, 0, DECK + size[2] + 0.002);
      cargo[trip].place(seat, level);
      viz.puff(seat, undefined, { count: 8 });
      time = slips = 0;
      stopped = false;
    };
    seat.set(cart.pos.x, 0, DECK + CARGO[0].size[2] + 0.002);
    cargo[0].place(seat, level);
    return {
      trip: () => trip,
      step(dt) {
        const { x } = cart.pos;
        if (lost > 0 && (lost -= dt) <= 0) {
          joint.pos = END * (1 - way(trip)); // back to where this trip began
          joint.vel = 0;
          sim.forward();
          wave = cart.pos.x;
          slipped = 0;
          armed = false;
          load();
          return;
        }
        // After a new start the wave waits until the slider has been at rest.
        if (Math.abs(controls.wave.value) < 0.05) armed = true;
        idle = armed || lost > 0 ? 0 : idle + dt;
        if (idle > 1) { tell('Slider back to zero first. Then the wave starts again.'); idle = -4; }
        const speed = armed && lost <= 0 ? controls.wave.value : 0, slip = speed - joint.vel;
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
          plot.mark('danger');
          sfx('tap', 0.6);
          if (quiet <= 0) tell(CARGO[Math.min(trip, 3)].kg > 1 ? 'It slipped: too much of a hurry for this weight.' : 'It slipped: the wave ran away from the cart.');
          quiet = 3;
        }
        if (trip === CARGO.length || lost > 0) return;
        stopped = bay.contains(cart.pos) && Math.abs(x - END * way(trip)) < NEAR && Math.abs(joint.vel) < 0.05 && Math.abs(speed) < 0.05;
        // The clock starts with the first move of a trip and stands still in the bay.
        if (!stopped && (time > 0 || Math.abs(speed) > 0.05)) time += dt;
        if (time > CARGO[trip].time) {
          lost = 1.2;
          sfx('thud');
          const gone = CARGO[trip].name === 'ice' ? 'Melted' : 'Gone cold';
          tell(slips > 0 ? `${gone}, slipping took too long. Let the speed grow slowly.` : gone === 'Melted' ? 'Melted! A new block: light cargo can take a quicker start.' : 'Gone cold. Let the speed grow further, but slowly.');
        }
      },
      progress() {
        if (trip === CARGO.length) return 1;
        const full = parked(stopped);
        bay.fill = full;
        if (full === 1) {
          sfx('ding');
          viz.pop('Docked!', cart.pos, 'goal');
          cargo[trip].place(homes[trip], level);
          if (CARGO[trip].kg === 16) Object.assign(iron, { took: time, slips });
          if (++trip < CARGO.length) {
            bay.pos.x = END * way(trip);
            load();
            tell(CARGO[trip].name === 'ice' ? 'Ice again: only 1 kg, and this one melts faster.' : `Hot iron, ${CARGO[trip].kg} kg. The same pull must now move more.`);
            stopped = false;
          }
        }
        return (trip + (trip < CARGO.length ? 0.99 * full : 0)) / CARGO.length;
      },
      live(n) {
        n.F = force.x;
        n.F_max = PULL;
        n.m = 1 + CARGO[Math.min(trip, CARGO.length - 1)].kg; // the empty cart weighs 1 kg
        n.a = n.F_max / n.m;
        n.took = iron.took;
        n.slips = iron.slips;
      },
      frame() {
        for (let i = 0; i < coils.length; i++) viz.tint(coils[i].name, current(Math.cos((TURN * (coils[i].x - wave)) / POLES)), 0.25);
        for (let i = 0; i < CARGO.length; i++) {
          const left = i === trip ? clamp(1 - time / CARGO[i].time, 0, 1) : 1, block = ice[i];
          if (block) {
            block.position.copy(cargo[i].pos);
            block.position.z -= CARGO[i].size[2];
            block.scale.set(0.55 + 0.45 * left, 0.55 + 0.45 * left, 0.08 + 0.92 * left);
          } else viz.tint(`iron_${i}`, heat(left), 0.5 * left);
        }
        at.set(cart.pos.x, -0.2, 0.09);
        pull.set(at, force);
        const now = CARGO[Math.min(trip, CARGO.length - 1)];
        clock.set(Math.max(0, now.time - time));
        tag.visible = trip < CARGO.length;
        if (tag.visible) tag.number(now.kg, 'kg').at(cargo[trip].pos, now.size[2] + 0.05);
        face.mood = quiet > 1.5 || lost > 0 ? 'dizzy' : stopped || trip === CARGO.length ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const cart = s.sim.body('cart');
    const captions = ['Light ice: speed up quickly.', 'Iron is heavier: let the speed grow more slowly.', '16 kg: very gently. The orange arrow must stay below 8 N.', 'Ice again: quick.'];
    for (let i = 0; i < CARGO.length; i++) {
      const to = way(i), ramp = [0.8, 1.2, 1.7, 0.8][i], top = [0.7, 0.6, 0.45, 0.7][i];
      s.say(captions[i]);
      yield s.set('wave', to * top, ramp);
      yield s.until(() => to * (END * to - cart.pos.x) < (top * ramp) / 2 + 0.01);
      yield s.set('wave', to * 0.06, ramp);
      yield s.until(() => to * (END * to - cart.pos.x) < 0.02);
      yield s.set('wave', 0, 0.1);
      yield s.until(() => s.run.trip() > i);
      yield s.wait(0.4);
    }
  },
});
