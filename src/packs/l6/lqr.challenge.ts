import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { CartPoleLqr } from './l6-models-lqr.ts';

const DECK = 0.13; // height of the hinge
const CART = 1, TIP = 0.25; // kg
const GUST = 0.4, BLOW = 0.2, EVERY = 1.7; // newtons, seconds, seconds
const HOLD = 7; // seconds in the green
/** What each round asks for: how far off place at most, the newtons on average that the battery gives, and how long the pole is. */
const ROUNDS = [
  { place: 0.155, force: Infinity, pole: 0.6, text: 'Stay in the green box.' },
  { place: Infinity, force: 1.2, pole: 0.6, text: 'Low battery now: use little force. The place is not important.' },
  { place: 0.235, force: 2, pole: 0.8, text: 'Longer pole. Stay in the box and save force: find the middle.' },
] as const;
const RAIL = 0.95;
const NAMES = ['Place', 'Lean', 'Speed', 'Sway'] as const;
const TICK = 0.01, SHAKE = 0.06; // the controller runs 100 times a second; noise of its lean-speed sensor, rad/s

export default defineChallenge({
  hook: 'You say what matters. The computer works out how to balance.',
  goal: 'Balance in the wind: stay in place, then save force, then do both. 7 s each.',
  why: 'From a model and your wishes, LQR computes the best gains at once. Balancing robots use it.',
  hints: ['Place: it hurries back. Save force: it moves lazily. You cannot have it all.', 'Stay in place? Place up, save force down. Low battery? The other way round.', 'About 9 and 1, then 1 and 9. For both at once: 5 and 7.'],
  camera: { from: [0, -2.6, 1], look: [0, 0, 0.5] },
  mat: { size: [2.2, 1] },
  controls: {
    place: { type: 'slider', label: 'Place matters', min: 0, max: 10, step: 0.5, value: 3, keys: ['KeyA', 'KeyD'] },
    save: { type: 'slider', label: 'Saving force matters', min: 0, max: 10, step: 0.5, value: 6, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="box" size="${RAIL + 0.1} .014 .014" pos="0 0 .03" material="steel"/>
      <geom type="box" size=".02 .05 .04" pos="${-RAIL - 0.1} 0 .04" material="graphite"/>
      <geom type="box" size=".02 .05 .04" pos="${RAIL + 0.1} 0 .04" material="graphite"/>
      <geom type="box" size=".95 .006 .16" pos="0 .4 .3" material="shell"/>
      <geom type="cylinder" size=".012 .08" pos="-.5 .4 .07" material="steel"/>
      <geom type="cylinder" size=".012 .08" pos=".5 .4 .07" material="steel"/>
      <body name="cart" pos="0 0 0">
        <joint name="cart" type="slide" axis="1 0 0" range="${-RAIL} ${RAIL}" limited="true"/>
        <geom type="box" size=".1 .06 .035" pos="0 0 .085" mass="${CART}" material="shell"/>
        <geom type="cylinder" size=".025 .065" pos="-.06 0 .045" euler="90 0 0" mass="0" material="rubber"/>
        <geom type="cylinder" size=".025 .065" pos=".06 0 .045" euler="90 0 0" mass="0" material="rubber"/>
        <geom type="cylinder" size=".022 .03" pos="0 0 ${DECK}" euler="90 0 0" mass="0" material="graphite"/>
        <body name="pole" pos="0 0 ${DECK}">
          <inertial pos="0 0 .1" mass=".002" diaginertia="1e-6 1e-6 1e-6"/>
          <joint name="pole" axis="0 1 0"/>
          <geom type="capsule" size=".013" fromto="0 0 0 0 0 .45" material="steel"/>
          <body name="tip" pos="0 0 ${ROUNDS[0].pole}">
            <inertial pos="0 0 0" mass="${TIP}" diaginertia="1e-5 1e-5 1e-5"/>
            <joint name="reach" type="slide" axis="0 0 1"/>
            <geom type="capsule" size=".009" fromto="0 0 -.4 0 0 -.03" material="brass"/>
            <geom type="cylinder" size=".045 .035" pos="0 0 0" material="sky"/>
            <geom type="cylinder" size=".04 .003" pos="0 0 .035" material="mint"/>
          </body>
        </body>
      </body>
    </worldbody>
    <actuator>
      <motor name="drive" joint="cart" ctrlrange="-40 40"/>
      <position name="reach" joint="reach" kp="4000" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, hud, rng, tell, fail, sfx, hold }) {
    const { place, save } = controls;
    const cart = sim.joint('cart'), pole = sim.joint('pole'), reach = sim.joint('reach'), tip = sim.body('tip'), base = sim.body('cart');
    const drive = sim.actuator('drive'), stretch = sim.actuator('reach');
    const lqr = new CartPoleLqr(), model = { cart: CART, tip: TIP, length: ROUNDS[0].pole as number };
    const wishes = { place: 1, lean: 100, speed: 1, spin: 1, force: 1 };
    const face = viz.face(base, v(0, -0.063, 0.085), 0.05);
    const push = viz.arrow('force', { scale: 0.04 }), wind = viz.arrow('force', { scale: 0.2 });
    const spot = viz.zone('box', v(1, 0.09, 0.045), v(0, 0, 0.08));
    const plot = hud.plot({ label: 'Off place', unit: 'cm', min: -40, max: 40, seconds: 8, lines: [{ label: 'Cart', color: 'signal' }] });
    const effort = hud.gauge({ label: 'Battery load', unit: '%', min: 0, max: 250, color: 'force', goal: [0, 100] });
    // The four gains that LQR computes, as bars on the board.
    const bars = NAMES.map((name, i) => {
      const bar = viz.add(new Mesh(new BoxGeometry(0.1, 0.02, 1).translate(0, 0, 0.5), new MeshStandardMaterial({ color: QUANTITY.signal, roughness: 0.5 })));
      bar.position.set(-0.75 + 0.5 * i, 0.385, 0.17);
      return { bar, label: viz.label(name, 'signal').at(bar.position, -0.05) };
    });
    viz.label('Gains from LQR', 'signal').at(v(-0.62, 0.385, 0.46), 0.05);
    const steady = hold(HOLD), at = v(0, 0, 0), force = v(0, 0, 0), gust = v(0, 0, 0), breeze = v(0, 0, 0);
    let turn = 0, asked = NaN, solved = 0, next = 1, blow = 0, used = 2, held = 0, puffIn = 0, rest = 0, tick = 0, gusts = 0, quiet = 5;
    let offs = 0, pushes = 0, widest = 0; // mean squares of place and force for the bill, and the furthest place of this hold
    const furthest = [0, 0, 0], forces = [0, 0, 0]; // of each round that was won

    const solve = () => {
      model.length = ROUNDS[0].pole + reach.pos;
      wishes.place = 4 * 2 ** (0.9 * (place.value as number)); // each notch counts almost double
      wishes.force = 0.02 * 2 ** (0.6 * (save.value as number));
      lqr.solve(model, wishes);
      solved = model.length;
      asked = (place.value as number) * 100 + (save.value as number);
    };
    solve();

    return {
      turn: () => turn,
      step(dt) {
        if ((place.value as number) * 100 + (save.value as number) !== asked || Math.abs(ROUNDS[0].pole + reach.pos - solved) > 0.01) solve();
        if ((tick -= dt) <= 0) {
          tick += TICK;
          // Real sensors shake a little, and big gains turn that into force.
          const { gains } = lqr, sway = pole.vel + SHAKE * (rng.next() + rng.next() + rng.next() - 1.5) * 2;
          drive.ctrl = Math.max(-40, Math.min(40, -(gains[0] * cart.pos + gains[1] * pole.pos + gains[2] * cart.vel + gains[3] * sway)));
        }
        used += (Math.abs(drive.ctrl) - used) * (dt / 1.5);
        offs += (cart.pos ** 2 - offs) * (dt / 1.5);
        pushes += (drive.ctrl ** 2 - pushes) * (dt / 1.5);
        plot.push(cart.pos * 100);
        const round = ROUNDS[Math.min(turn, ROUNDS.length - 1)];
        stretch.ctrl += Math.max(-0.12 * dt, Math.min(0.12 * dt, round.pole - ROUNDS[0].pole - stretch.ctrl));
        // The wind blows from either side.
        if ((next -= dt) <= 0) {
          next = EVERY;
          blow = BLOW;
          gust.set(gusts++ % 4 < 2 ? GUST : -GUST, 0, 0); // two from each side: a hold always meets all four
          sfx('whoosh', 0.25);
        }
        if (blow > 0) {
          blow -= dt;
          tip.push(gust);
          if ((puffIn -= dt) <= 0) {
            puffIn = 0.05;
            viz.puff(at.copy(tip.pos).addScaledVector(gust, -0.25 / GUST), breeze.copy(gust).multiplyScalar(1.4 / GUST), { count: 2, size: 0.03 });
          }
        }
        if (Math.abs(pole.pos) > 0.9) fail('The pole fell over.');
        if (turn === ROUNDS.length) return;
        if (rest > 0) { rest -= dt; held = steady(false); return; }
        held = steady(Math.abs(cart.pos) < round.place && used < round.force);
        if ((quiet -= dt) <= 0 && held === 0) {
          quiet = 8;
          tell(used >= round.force ? 'Too much force: place matters too much, or saving force too little.' : 'Out of the green box: place matters too little, or saving force too much.');
        }
        widest = held > 0 ? Math.max(widest, Math.abs(cart.pos)) : 0;
        if (held < 1) return;
        furthest[turn] = widest;
        forces[turn] = used;
        held = 0;
        turn++;
        rest = 1.5;
        quiet = 6;
        sfx('ding');
        viz.pop('Well done!', at.copy(tip.pos).setZ(tip.pos.z + 0.12), 'goal');
        if (turn < ROUNDS.length) tell(ROUNDS[turn].text);
      },
      progress: () => Math.min(1, (turn + held) / ROUNDS.length),
      live(n) {
        n.q = wishes.place;
        n.r = wishes.force;
        n.x = Math.sqrt(offs);
        n.F = Math.sqrt(pushes);
        n.J = n.q * offs + n.r * pushes;
        [n.near, n.far] = furthest;
        [n.strong, n.weak] = forces;
      },
      frame() {
        const box = turn < ROUNDS.length ? ROUNDS[turn].place : Infinity;
        spot.visible = box < Infinity;
        spot.object.scale.x = box < Infinity ? box + 0.1 : 1; // the whole cart stays inside
        spot.fill = held;
        effort.set((100 * used) / Math.min(2, ROUNDS[Math.min(turn, ROUNDS.length - 1)].force)); // round one only shows it
        for (let i = 0; i < 4; i++) bars[i].bar.scale.z = Math.min(0.27, 0.027 * Math.log2(1 + Math.abs(lqr.gains[i])));
        push.set(at.copy(base.pos).setY(-0.09).setZ(0.085), force.set(drive.ctrl, 0, 0));
        wind.set(at.copy(tip.pos).addScaledVector(gust, -0.3 / GUST), gust);
        wind.visible = blow > 0;
        face.mood = held > 0.3 || turn === ROUNDS.length ? 'happy' : Math.abs(pole.pos) > 0.15 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const round = (n: number) => s.until(() => s.run.turn() >= n, 25);
    s.say('Stay in place: place matters a lot, force is cheap.');
    yield s.wait(1);
    yield s.all(s.set('place', 9.5, 1), s.set('save', 1, 1));
    yield round(1);
    s.say('Low battery: saving force matters, the place does not.');
    yield s.all(s.set('place', 1, 1), s.set('save', 9, 1));
    yield round(2);
    s.say('Both wishes: find the middle. LQR does the rest.');
    yield s.all(s.set('place', 5, 1), s.set('save', 7, 1));
    yield round(3);
  },
});
