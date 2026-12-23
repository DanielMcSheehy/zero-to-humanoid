import { bench, defineChallenge, v } from '@kit';
import { fishBody, Water } from './l7a-body-fish.ts';
import { Dots, towards } from './l7a-wheels-parts.ts';

const START = -0.35, RING = 0.2, NEAR = 0.16; // metres along the river: the fish, the ring and its radius
const LAG = 1.2, DEG = 180 / Math.PI; // rad that the second tail joint is behind the first
const LOW = 175, STAY = 3; // mW that the low battery gives, seconds in the ring
const HEAT = 1e5; // mW that the motors lose as heat, for 1 (N·m)² of torque

/** Speed of the river in m/s, the power limit in mW, and in m/s how fast the fish may drift through the ring. */
const ROUNDS = [
  { river: 0.14, limit: Infinity, still: 0.07, text: '' },
  { river: 0.5, limit: Infinity, still: 0.07, text: 'Rain! Now the river runs more than three times as fast.' },
  { river: 0.2, limit: LOW, still: 0.04, text: `Calmer again, but the battery is low: stay below ${LOW} mW.` },
] as const;
const LONG = 2.1, WIDE = 0.74, BITS = 90; // the river and the bits that drift on it

export default defineChallenge({
  hook: 'The river never stops. Beat your tail, or be carried away.',
  goal: 'Stay in the green ring for 3 s in a calm, a fast and a low-battery river.',
  why: 'Pushing a lot of water slowly wastes less than pushing a little water fast. Fish robots use wide, calm beats.',
  simplified: 'Water is a small drag model on five plates of the body, not a real flow. The fish steers itself straight.',
  hints: ['Every beat throws water back, and that pushes the fish forward. Match the river.', 'Fast river: more beats and a wide swing. Ease off when the nose passes the ring.', 'Low battery: about 1.2 beats a second with a wide swing, about 33°.'],
  camera: { from: [0, -1.2, 1.15], look: [0, -0.03, 0.05] },
  mat: { size: [2.2, 1.1] },
  controls: {
    beat: { type: 'slider', label: 'Beats per second', min: 0, max: 4, step: 0.1, value: 0, keys: ['KeyA', 'KeyD'] },
    swing: { type: 'slider', label: 'Tail swing', min: 0, max: 45, step: 1, value: 15, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`<worldbody>
    <geom type="box" size="${LONG / 2} ${WIDE / 2} .004" pos="0 0 .004" contype="0" conaffinity="0" material="sky"/>
    ${[1, -1].map((s) => `<geom type="box" size="${LONG / 2} .02 .03" pos="0 ${s * (WIDE / 2 + 0.02)} .03" contype="0" conaffinity="0" material="stone"/>`).join('')}
    ${[1, -1].map((s) => Array.from({ length: 12 }, (_, i) => `<geom type="capsule" size=".004" fromto="${s * 0.95} ${-0.33 + i * 0.06} .01 ${s * 0.95} ${-0.33 + i * 0.06} .15" contype="0" conaffinity="0" material="steel"/>`).join('')).join('')}
  </worldbody>${fishBody(START, 0.05)}`),
  start({ sim, controls, viz, hud, rng, tell, sfx, hold }) {
    const fish = sim.body('fish'), x = sim.joint('x'), y = sim.joint('y'), yaw = sim.joint('yaw');
    const mid = { motor: sim.actuator('mid'), joint: sim.joint('mid') }, stem = { motor: sim.actuator('stem'), joint: sim.joint('stem') };
    const water = new Water(sim), face = viz.face(fish, v(0.07, -0.034, 0.012), 0.034);
    const ring = viz.zone('disc', v(NEAR, 0, 0.012), v(RING, 0, 0.022)), stay = hold(STAY);
    const push = viz.arrow('force', { scale: 0.12, width: 0.009 });
    const power = hud.gauge({ label: 'Motor power', unit: 'mW', min: 0, max: 500, digits: 0, color: 'energy', goal: [0, LOW] });
    const speed = hud.plot({ label: 'Speed', unit: 'cm/s', min: 0, max: 60, seconds: 6, lines: [{ label: 'Swims', color: 'velocity' }, { label: 'River', color: 'signal' }] });
    const bits = new Dots(BITS, 0xffffff, 0.006), drift = Array.from({ length: BITS }, () => ({ x: rng.range(-LONG / 2, LONG / 2), y: rng.range(-WIDE / 2 + 0.02, WIDE / 2 - 0.02), z: rng.range(0.01, 0.03) }));
    viz.add(bits.mesh);
    const wake = v(0, 0, 0), along = v(0, 0, 0);
    let river = 0, phase = 0, size = 0, used = 0, turned = 0, swims = 0, turn = 0, held = 0, told = 0, puff = 0, wasted = 0, drifts = 0, passing = 0;
    return {
      turn: () => turn,
      used: () => used,
      step(dt) {
        const round = ROUNDS[Math.min(turn, ROUNDS.length - 1)];
        // The river starts to flow with the first beat.
        if (controls.beat.value > 0 || river > 0) river = towards(river, round.river, 0.12 * dt);
        water.current = -river;
        phase += 2 * Math.PI * controls.beat.value * dt;
        size = towards(size, controls.beat.value > 0 ? controls.swing.value / DEG : 0, 2 * dt);
        // The fish bends its tail a little to one side to keep straight and in the middle.
        turned += (yaw.pos + 1.5 * y.pos - turned) * Math.min(1, dt / 0.5);
        const steer = Math.max(-0.25, Math.min(0.25, 0.7 * turned));
        mid.motor.ctrl = steer + 0.5 * size * Math.sin(phase);
        stem.motor.ctrl = steer + size * Math.sin(phase - LAG);
        water.push();
        // Nets at both ends of the channel.
        if (Math.abs(x.pos + START) > 0.8) x.push(-60 * (x.pos + START - Math.sign(x.pos + START) * 0.8) - 6 * x.vel);

        const now = 1000 * (Math.max(0, mid.motor.force * mid.joint.vel) + Math.max(0, stem.motor.force * stem.joint.vel)) + HEAT * (mid.motor.force ** 2 + stem.motor.force ** 2);
        used += (now - used) * Math.min(1, dt / 1.2);
        swims += (100 * (fish.vel.x + river) - swims) * Math.min(1, dt / 0.4);
        drifts += (fish.vel.x - drifts) * Math.min(1, dt / 0.8);
        speed.push(Math.max(0, swims), river * 100);
        for (const b of drift) if ((b.x -= river * dt) < -LONG / 2) b.x += LONG;
        // The wake: water leaves against the force that it puts on the fin.
        if ((puff -= dt) <= 0 && water.onFin.length() > 0.12) {
          puff = 0.06;
          viz.puff(water.fin, wake.copy(water.onFin).multiplyScalar(-0.7).setX(-0.7 * Math.abs(water.onFin.x) - river * 4), { size: 0.014, spread: 0.03 });
        }

        if (turn === ROUNDS.length) return;
        const inside = river === round.river && Math.abs(fish.pos.x - RING) < NEAR;
        const still = inside && Math.abs(drifts) < round.still;
        wasted = inside && used > round.limit ? wasted + dt : 0;
        passing = inside && !still ? passing + dt : 0;
        if (told < 1 && fish.pos.x < -0.75) {
          told = 1;
          tell('Carried into the net. Beat faster or wider than the river pulls.');
        } else if (told < 2 && fish.pos.x > 0.75) {
          told = 2;
          tell('Too much push. Ease off and let the river carry you back.');
        } else if (told < 3 && passing > 2 && used < round.limit) {
          told = 3;
          tell('It only drifts through the ring. Swim exactly as fast as the river.');
        } else if (told < 4 && wasted > 3) {
          told = 4;
          tell(controls.beat.value > 2 ? 'Too much power. Try slower beats with a wider swing.' : 'A little too much power. Swing a little less.');
        }
        held = stay(still && used < round.limit);
        if (held < 1) return;
        held = 0;
        stay(false);
        turn++;
        told = 0;
        sfx('ding');
        viz.pop('Held it!', ring.pos, 'goal');
        if (turn < ROUNDS.length) tell(ROUNDS[turn].text);
      },
      progress: () => Math.min(1, (turn + held) / ROUNDS.length),
      frame() {
        for (let i = 0; i < BITS; i++) bits.set(i, drift[i].x, drift[i].y, drift[i].z);
        push.visible = water.onFin.length() > 0.05;
        push.set(water.fin, along.copy(water.onFin));
        power.set(used);
        ring.visible = turn < ROUNDS.length;
        ring.fill = held;
        face.mood = held > 0 || turn === ROUNDS.length ? 'happy' : wasted > 0 ? 'worried' : fish.pos.x < -0.7 ? 'dizzy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { run } = s, fish = s.sim.body('fish');
    // How many degrees of swing swim at the speed of the river, for each round.
    const rounds = [
      { beat: 1.2, swing: 24, text: 'Each beat throws water back. Beat just enough to match the river.' },
      { beat: 3, swing: 35, text: 'A fast river needs a lot of water thrown back: quick and wide.' },
      { beat: 1.2, swing: 33, text: 'Low battery: few, wide beats. The same speed costs less power.' },
    ];
    for (const [i, { beat, swing, text }] of rounds.entries()) {
      s.say(text);
      yield s.set('beat', beat, 0.4);
      while (run.turn() === i) {
        const behind = RING - fish.pos.x, most = i === 2 && behind < 0.12 ? 1 : 20; // in the ring it must save power
        yield s.set('swing', Math.max(0, Math.min(45, swing + Math.max(-20, Math.min(most, 60 * behind - 70 * fish.vel.x)))), 0.15);
      }
    }
  },
});
