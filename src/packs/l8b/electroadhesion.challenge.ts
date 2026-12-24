import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { CLASSES, Follow, planar } from './l8b-stick-parts.ts';

const STRIPS = 11, LONG = 0.034, THICK = 0.0014; // the cloth: strips, metres, half thickness
const AXIS = 0.14, DECK = 0.02; // height of the plate's hinge, and of its upper side above the hinge
const BED = AXIS - DECK - 4 * THICK - 0.01; // top of the table that the cloth is laid on
const EDGE = 0.028; // from the hinge to the cloth
/** `sparks` in kV, `volts` holds it well. A thin cloth weighs little, but sparks jump through it sooner. */
const CLOTHS = [
  { name: 'silk', kg: 0.005, sparks: 1.3, volts: 1.1, color: 0xf0dfa8, text: '' },
  { name: 'cotton', kg: 0.01, sparks: 2.1, volts: 1.8, color: 0xe8b4b8, text: 'Now cotton: twice as heavy. Swing the plate back.' },
  { name: 'denim', kg: 0.05, sparks: 4.1, volts: 3.6, color: 0x6f8fc4, text: 'Now denim: five times as heavy. Swing the plate back.' },
] as const;
const PULL = 0.07; // N per strip at 1 kV; grows with voltage squared
const FILL = 0.25, FADE = 2.5; // seconds: charging is quick, losing the charge is slow

export default defineChallenge({
  hook: 'Static electricity lifts a shirt. It does not let go at once.',
  goal: 'Turn all three cloths over and lay them flat on the green table.',
  why: 'Cloth leaks air and is not magnetic. Electric pads hold it with very little power, but only light things.',
  simplified: 'The cloth is a chain of strips. Pull, sparks and fading charge follow simple rules, no field is computed.',
  hints: ['Charge the plate before you swing it over.', 'Over the table, set 0 kV. Then wait until the charge has faded.', 'About 1.1 kV for silk, 1.8 kV for cotton, 3.6 kV for denim. Swing back when it lies flat.'],
  camera: { from: [0, -1.1, 0.64], look: [0, 0, 0.22] },
  mat: { size: [0.86, 0.36] },
  controls: {
    volts: { type: 'slider', label: 'Voltage', min: 0, max: 5, value: 0, step: 0.1, unit: 'kV', keys: ['ArrowDown', 'ArrowUp'] },
    swing: { type: 'slider', label: 'Swing plate', min: 0, max: 180, value: 0, step: 1, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`${CLASSES}<worldbody>
    <geom type="box" size=".19 .115 ${BED / 2}" pos=".22 0 ${BED / 2}" material="mint"/>
    <geom class="ghost" type="box" size=".014 .02 ${AXIS / 2}" pos="0 -.13 ${AXIS / 2}" material="graphite"/>
    <geom class="ghost" type="box" size=".014 .02 ${AXIS / 2}" pos="0 .13 ${AXIS / 2}" material="graphite"/>
    <geom class="ghost" type="cylinder" size=".012 .15" pos="0 0 ${AXIS}" euler="90 0 0" material="steel"/>
    <geom type="box" size=".05 .06 ${AXIS / 2 - 0.02}" pos="-.3 0 ${AXIS / 2 - 0.02}" material="graphite"/>
    <body name="plate" pos="0 0 ${AXIS}" gravcomp="1"><joint name="plate" axis="0 1 0" range="0 180" armature=".05"/>
      <geom class="tool" type="box" size=".197 .11 .006" pos="-.217 0 ${DECK - 0.006}" mass=".5" material="shell"/>
      ${Array.from({ length: 12 }, (_, i) => `<geom name="wire_${i}" class="ghost" type="box" size=".005 .108 .0004" pos="${-0.045 - i * 0.0315} 0 ${DECK}" material="steel"/>`).join('')}
      <geom name="front" class="ghost" type="box" size=".19 .001 .003" pos="-.217 -.1105 ${DECK - 0.006}" material="steel"/>
    </body>
    ${Array.from({ length: STRIPS }, (_, i) => `<body name="strip_${i}" pos="${i ? -LONG : -EDGE} 0 ${i ? 0 : AXIS + DECK + THICK}">
      ${i ? `<joint name="strip_${i}" axis="0 1 0" damping=".0003" armature=".000004"/>` : planar('strip_0')}
      <geom name="strip_${i}" type="box" size="${LONG / 2} .09 ${THICK}" pos="${-LONG / 2} 0 0" mass="${CLOTHS[0].kg}" friction="1" solref=".004 1" material="shell"/>`).join('')}${'</body>'.repeat(STRIPS)}
  </worldbody><actuator><position name="plate" joint="plate" kp="60" dampratio="1.2"/></actuator>`, { memory: '16M' }),

  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const plate = sim.body('plate'), hinge = sim.joint('plate'), motor = sim.actuator('plate'), arm = new Follow(0, 6, 1.8, 7);
    const strips = Array.from({ length: STRIPS }, (_, i) => ({
      body: sim.body(`strip_${i}`), geom: sim.geom(`strip_${i}`), joint: sim.joint(i ? `strip_${i}` : 'strip_0_turn'), pull: 0, arrow: viz.arrow('force', { scale: 0.09, width: 0.004 }),
    }));
    const rootX = sim.joint('strip_0_x'), rootZ = sim.joint('strip_0_z');
    const inertia = strips.map(({ body }) => Array.from(sim.model.body_inertia.slice(3 * body.id, 3 * body.id + 3)));
    const zone = viz.zone('box', v(0.19, 0.115, 0.012), v(0.22, 0, BED + 0.012));
    const left = hud.gauge({ label: 'Charge left', unit: 'kV', min: 0, max: 5, digits: 1, color: 'electric' });
    const grip = hud.gauge({ label: 'Hold', unit: '× weight', min: 0, max: 5, digits: 1, color: 'force', goal: [1.5, 5] });
    const force = v(0, 0, 0), shown = v(0, 0, 0), settled = hold(0.8);
    let turn = 0, charge = 0, blocked = 0, flat = 0, state: 'work' | 'done' | 'lost' = 'work', lost = 0, waiting = 0, release = 0, swungBack = false, over = false, fell = '';
    const used = CLOTHS.map(() => 0); // kV, while it hung on the plate
    const lay = () => {
      state = 'work';
      over = false;
      fell = '';
      const { kg, color } = CLOTHS[turn];
      rootX.pos = rootZ.pos = rootX.vel = rootZ.vel = 0;
      strips.forEach(({ body, joint, geom }, i) => {
        joint.pos = joint.vel = 0;
        sim.model.body_mass[body.id] = kg;
        for (let k = 0; k < 3; k++) sim.model.body_inertia[3 * body.id + k] = (inertia[i][k] * kg) / CLOTHS[0].kg;
        viz.tint(geom.name, color);
      });
    };
    lay();

    return {
      turn: () => turn,
      ready: () => state === 'work',
      charge: () => charge,
      step(dt) {
        const volts = controls.volts.value, angle = hinge.pos;
        motor.ctrl = arm.step((controls.swing.value * Math.PI) / 180, dt);
        blocked -= dt;
        if (turn < CLOTHS.length && volts > CLOTHS[turn].sparks && blocked < 0) {
          blocked = 1;
          charge = 0;
          viz.pop('Spark!', plate.com, 'danger');
          sfx('pop');
          tell(`Spark! Too much voltage for ${CLOTHS[turn].name}, and the charge is gone.`);
        }
        if (blocked < 0) charge += (volts - charge) * Math.min(1, dt / (volts > charge ? FILL : FADE));

        // Only the upper side of the plate is charged. Its direction, now:
        const c = Math.cos(angle), s = Math.sin(angle), full = PULL * charge * charge;
        let on = 0, low = 0, still = true, from = Infinity, to = -Infinity;
        for (const strip of strips) {
          const { pos } = strip.geom, h = pos.z - AXIS;
          const along = pos.x * c - h * s, gap = Math.max(0, pos.x * s + h * c - DECK - THICK);
          const above = along < -0.02 && along > -0.414 && pos.x * s + h * c > DECK - 0.004;
          strip.pull = above ? full / (1 + gap / 0.003) ** 2 : 0;
          if (above && gap < 0.004) on++;
          if (strip.pull > 0) {
            strip.body.push(force.set(-s * strip.pull, 0, -c * strip.pull));
            plate.push(force.negate(), pos);
          }
          if (pos.x > 0.02 && Math.abs(pos.z - BED - THICK) < 0.008) low++;
          if (Math.abs(strip.joint.vel) > 0.3) still = false;
          from = Math.min(from, pos.x);
          to = Math.max(to, pos.x);
        }
        if (turn === CLOTHS.length) return;
        if (state !== 'work') {
          // The next cloth needs the plate back at the start.
          waiting += dt;
          if (angle < 0.003 && Math.abs(hinge.vel) < 0.01 && waiting > 0.6) lay();
          return;
        }
        swungBack = angle < 1.5;
        if (on > STRIPS - 3) {
          fell = '';
          if (angle > 1.2 && angle < 1.9) used[turn] = charge;
          if (angle > 3) over = true;
          else if (over && swungBack) { over = false; tell('Still charged: the cloth came back with the plate. Over the table, set 0 kV and wait.'); }
        } else if (on < 3 && fell === '') {
          fell = over ? 'Crumpled: the charge still held it when the plate left. Wait longer.'
            : volts < 0.5 ? (charge < 1 && angle < 2 ? 'It slid off: nothing held it.' : 'Let go too early. Swing right over the table first.') : 'Too weak: it fell off on the way. More voltage.';
        }
        if (angle > 3) release = charge;
        const good = low === STRIPS && to - from > 0.93 * (STRIPS - 1) * LONG;
        flat = settled(good && swungBack);
        lost = still && on < 3 && !good && Math.abs(hinge.vel) < 0.05 ? lost + dt : 0;
        if (flat === 1) {
          viz.pop('Flat!', zone.pos, 'goal');
          sfx('ding');
          state = 'done';
          waiting = 0;
          if (++turn < CLOTHS.length) tell(CLOTHS[turn].text);
        } else if (lost > 1) {
          state = 'lost';
          waiting = -0.6;
          tell(`${fell} Swing back for a new one.`);
          sfx('thud', 0.4);
        }
      },
      live(n) {
        n.V = charge;
        n.c = PULL * STRIPS;
        n.F = n.c * n.V ** 2;
        n.cloth = turn;
        n.weight = turn < CLOTHS.length ? 9.81 * CLOTHS[turn].kg * STRIPS : 0;
        [n.silk, n.cotton, n.denim] = used;
        n.release = release;
      },
      progress: () => (turn + (turn < CLOTHS.length ? flat * 0.5 : 0)) / CLOTHS.length,
      frame() {
        const { kg } = CLOTHS[Math.min(turn, CLOTHS.length - 1)], glow = Math.min(1, charge / 4);
        for (let i = 0; i < 12; i++) viz.tint(`wire_${i}`, i % 2 ? QUANTITY.electric : 0xb9c1cf, i % 2 ? glow : 0);
        viz.tint('front', glow > 0.05 ? QUANTITY.electric : 0xb9c1cf, glow);
        left.set(charge);
        grip.set((PULL * charge * charge) / (9.81 * kg));
        zone.fill = flat;
        const c = Math.cos(hinge.pos), s = Math.sin(hinge.pos);
        for (const { geom, pull, arrow } of strips) {
          const long = pull; // from the free side of the cloth towards the plate
          shown.set(geom.pos.x + s * long * 0.09, -0.095, geom.pos.z + c * long * 0.09);
          arrow.set(shown, force.set(-s * long, 0, -c * long));
        }
      },
    };
  },

  *solution(s) {
    const flip = function* (kV: number) {
      const turn = s.run.turn();
      yield s.set('volts', kV, 0.4);
      yield s.wait(0.5);
      yield s.set('swing', 180, 2.6);
      yield s.wait(0.6);
      s.say('0 kV, but the charge fades slowly. Wait until the cloth drops.');
      yield s.set('volts', 0, 0.2);
      yield s.until(() => s.run.charge() < 0.8);
      s.say('It lies flat. Now the plate can go back.');
      yield s.set('swing', 0, 1.8);
      yield s.until(() => s.run.turn() > turn);
    };
    s.say('No voltage: the cloth just slides off.');
    yield s.set('swing', 80, 1.6);
    yield s.until(() => !s.run.ready());
    yield s.set('swing', 0, 1.2);
    yield s.until(() => s.run.ready());
    s.say('1.1 kV holds thin silk, even upside down.');
    yield* flip(CLOTHS[0].volts);
    yield s.until(() => s.run.ready());
    s.say('Cotton is heavier: 1.8 kV.');
    yield* flip(CLOTHS[1].volts);
    yield s.until(() => s.run.ready());
    s.say('Denim weighs five times as much. Twice the voltage pulls four times as hard.');
    yield* flip(CLOTHS[2].volts);
    yield s.wait(1);
  },
});
