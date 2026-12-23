import { bench, defineChallenge, v } from '@kit';

/** Runaway carts in the order they come. */
const CARTS = [
  { kg: 2, speed: 0.5 },
  { kg: 4, speed: 0.8 },
  { kg: 1, speed: 1.6 },
] as const;
const HALF = 0.17; // half the length of a cart
const CART = -0.76, RAM = 0.66; // where the bumpers wait, x in metres
const ACCEL = 8; // m/s²: both motors only work for a moment, then the carts coast
const STILL = 0.03; // m/s: slower than this counts as stopped
const SCALE = 0.2; // m per kg·m/s, the same for both arrows
const DECK = 0.115, BLOCK = 0.036; // top of a cart, half the height of a 1 kg block

const cart = (name: string, side: number, look: string, extra: string) => `
  <body name="${name}" pos="${side * HALF} 0 0">
    <joint name="${name}" type="slide" axis="1 0 0"/>
    <inertial pos="0 0 .1" mass="1" diaginertia=".01 .01 .01"/>
    <geom type="box" size="${HALF - 0.02} .1 .018" pos="0 0 ${DECK - 0.018}" material="${look}"/>
    <geom type="cylinder" size=".035 .06" pos="${-side * (HALF - 0.01)} 0 ${DECK - 0.018}" zaxis="0 1 0" material="iron"/>
    ${[-0.09, 0.09].map((x) => [-0.085, 0.085].map((y) => `<geom type="cylinder" size=".04 .01" pos="${x} ${y} .062" zaxis="0 1 0" material="rubber"/>`).join('')).join('')}
    ${[0, 1, 2, 3].map((i) => `<geom name="${name}_${i}" type="box" size=".07 .075 ${BLOCK - 0.002}" pos="${-side * 0.06} 0 ${DECK + BLOCK * (2 * i + 1)}" material="${side < 0 ? 'stone' : 'brass'}"/>`).join('')}
    ${extra}
  </body>`;

export default defineChallenge({
  hook: 'A runaway cart is coming. You have no brakes, only a cart of your own.',
  goal: 'Bump each runaway so that both carts stop dead.',
  why: 'A fast or heavy arm keeps going after its motor stops. Something must take all of its momentum.',
  hints: ['After the bump, the bigger momentum wins. Make both the same.', 'Momentum is mass times speed. Compare the two arrows.', 'A light cart cannot stop 4 kg. Load 4 kg and match its speed.'],
  simplified: 'The rails have no friction, so only the bump changes the speed of a coasting cart.',
  camera: { from: [0, -2.35, 1.05], look: [0, 0, 0.24] },
  mat: { size: [2.3, 1] },
  controls: {
    load: { type: 'slider', label: 'Your mass', min: 1, max: 4, step: 1, value: 1, unit: 'kg', keys: ['KeyA', 'KeyD'] },
    speed: { type: 'slider', label: 'Your speed', min: 0.2, max: 1.2, step: 0.05, value: 0.5, unit: 'm/s', keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  // Both joints read 0 when their bumper is at x = 0, so "touching" and "coupled" mean equal joint positions.
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0" mass="0"/></default>
    <worldbody>
      ${[-0.085, 0.085].map((y) => `<geom type="box" size="1.1 .012 .011" pos="0 ${y} .011" material="steel"/>`).join('')}
      ${cart('cart', -1, 'rose', '')}
      ${cart('ram', 1, 'player', `
        <geom type="box" size=".045 .06 .07" pos=".085 0 ${DECK + 0.07}" material="shell"/>
        <geom type="cylinder" size=".02 .015" pos=".085 0 ${DECK + 0.15}" material="graphite"/>
        <geom name="head" type="box" size=".07 .055 .05" pos=".085 0 ${DECK + 0.21}" material="shell"/>`)}
    </worldbody>
    <equality><joint name="coupler" joint1="cart" joint2="ram" polycoef="0 1 0 0 0" active="false" solref=".02 1"/></equality>`),
  start({ sim, controls, viz, hud, tell, sfx }) {
    const cart = sim.joint('cart'), ram = sim.joint('ram'), coupler = sim.equality('coupler');
    const cartBody = sim.body('cart'), ramBody = sim.body('ram');
    const face = viz.face(ramBody, v(0.085, -0.057, DECK + 0.21), 0.052);
    const cartArrow = viz.arrow('signal', { scale: SCALE, unit: 'kg·m/s', digits: 1, width: 0.014, labelAt: 'tail' });
    const ramArrow = viz.arrow('signal', { scale: SCALE, unit: 'kg·m/s', digits: 1, width: 0.014, labelAt: 'tail' });
    const tag = viz.label('');
    const total = hud.gauge({ label: 'Total momentum', unit: 'kg·m/s', min: -4, max: 4, digits: 1, color: 'signal', goal: [-0.2, 0.2] });
    const from = v(0, -0.1, 0), p = v(0, 0, 0), bump = v(0, -0.1, 0.15);
    const blocks = (name: string) => [0, 1, 2, 3].map((i) => viz.scene.meshes[sim.geom(`${name}_${i}`).id]!);
    const cartBlocks = blocks('cart'), ramBlocks = blocks('ram');
    let round = 0, t = 0, mass = 1;
    let phase: 'ready' | 'coasting' | 'coupled' = 'ready';
    let cartMotor = false, ramMotor = false;

    const ready = () => {
      phase = 'ready';
      coupler.active = false;
      cart.pos = CART;
      ram.pos = RAM;
      cart.vel = ram.vel = 0;
      const { kg, speed } = CARTS[round];
      sim.model.body_mass[cartBody.id] = kg;
      tag.text = `${kg} kg, ${speed} m/s`;
      for (let i = 0; i < 4; i++) cartBlocks[i].visible = i < kg;
      face.mood = 'calm';
    };
    ready();

    return {
      round: () => round,
      ready: () => phase === 'ready',
      step(dt) {
        if (round === CARTS.length) return;
        const { kg, speed } = CARTS[round], waiting = phase === 'ready';
        controls.load.enabled = controls.speed.enabled = controls.go.enabled = waiting;
        if (waiting) {
          mass = controls.load.value;
          sim.model.body_mass[ramBody.id] = mass;
          if (!controls.go.value) return;
          phase = 'coasting';
          cartMotor = ramMotor = true;
          sfx('whoosh', 0.4);
        }
        if (phase === 'coasting') {
          if (cartMotor) cart.push(kg * Math.min(ACCEL, (speed - cart.vel) / dt));
          if (ramMotor) ram.push(mass * Math.max(-ACCEL, (-controls.speed.value - ram.vel) / dt));
          if (cart.vel > speed - 1e-6) cartMotor = false;
          if (ram.vel < 1e-6 - controls.speed.value) ramMotor = false;
          if (cart.pos < ram.pos) return;
          coupler.active = true; // magnets in the bumpers: from now on the carts share one speed
          phase = 'coupled';
          t = 0;
          bump.x = cart.pos;
          viz.puff(bump, undefined, { count: 10, spread: 0.7 });
          sfx('thud', 0.8);
          return;
        }
        t += dt;
        const drift = ram.vel, stopped = Math.abs(drift) < STILL;
        if (t < 0.3) return;
        face.mood = stopped ? 'happy' : 'dizzy';
        if (t < 1.1 && Math.abs(ram.pos) < 0.7) return;
        if (stopped) {
          viz.pop('Stopped!', bump, 'goal');
          sfx('ding');
          if (++round < CARTS.length) ready();
          return;
        }
        const its = (kg * speed).toFixed(1), yours = (mass * controls.speed.value).toFixed(1);
        tell(drift > 0 ? `Too little: your ${yours} against its ${its} kg·m/s.` : `Too much: your ${yours} against its ${its} kg·m/s.`);
        ready();
      },
      progress: () => round / CARTS.length,
      live(n) {
        const { kg, speed } = CARTS[Math.min(round, CARTS.length - 1)];
        n.m = controls.load.value;
        n.v = controls.speed.value;
        n.p = n.m * n.v;
        n.kg = kg;
        n.speed = speed;
        n.need = kg * speed;
      },
      frame() {
        const last = Math.min(round, CARTS.length - 1), { kg, speed } = CARTS[last];
        for (let i = 0; i < 4; i++) ramBlocks[i].visible = i < controls.load.value;
        // Before the start the arrow shows the momentum that the runaway is going to have.
        const pCart = phase === 'ready' ? kg * speed : kg * cart.vel, pRam = phase === 'ready' ? 0 : mass * ram.vel;
        from.x = cartBody.pos.x - 0.1;
        from.z = 0.53;
        p.x = pCart;
        cartArrow.set(from, p);
        from.x = ramBody.pos.x + 0.1;
        from.z = 0.62;
        p.x = pRam;
        ramArrow.set(from, p);
        total.set(phase === 'ready' ? 0 : pCart + pRam);
        tag.visible = phase === 'ready';
        from.x = cartBody.pos.x;
        from.z = 0.03;
        from.y = -0.2;
        tag.at(from);
        from.y = -0.1;
      },
    };
  },
  *solution(s) {
    s.say('My 1 kg at 0.5 m/s is only half of its momentum.');
    yield s.tap('go');
    yield s.wait(0.5);
    yield s.until(() => s.run.ready());
    for (const [load, speed, text] of [
      [1, 1, '1 kg at 1 m/s has as much momentum as 2 kg at 0.5 m/s.'],
      [4, 0.8, 'Heavy and fast: I need all my mass.'],
      [2, 0.8, 'Light but very fast: twice its mass, half its speed.'],
    ] as const) {
      const before = s.run.round();
      s.say(text);
      yield s.all(s.set('load', load, 0.8), s.set('speed', speed, 0.8));
      yield s.wait(1);
      yield s.tap('go');
      yield s.until(() => s.run.round() > before);
    }
  },
});
