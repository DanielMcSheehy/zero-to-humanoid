import { bench, defineChallenge, v } from '@kit';

/**
 * The rounds. `k` is the stiffness of one spring (N/m), `cm` where the robot may stop: every load is drawn
 * anew, also after a miss, so that only working it out helps. Weights come out in whole newtons.
 */
const ROUNDS = [
  { springs: 1, k: 100, cm: [16, 36], why: 'This spring gives way 1 cm for every newton.' },
  { springs: 2, k: 100, cm: [8, 26], why: 'Two springs share the weight, so each stretches for half of it.' },
  { springs: 1, k: 50, cm: [18, 40], why: 'A soft spring stretches further to pull just as hard.' },
  { springs: 2, k: 200, cm: [8, 22], why: 'Two stiff springs: add up what both pull for each centimetre.' },
] as const;
const APART = 6; // cm between two answers in a row, so that the last one never helps
const NEAR = 0.022; // m, how far off the ring may be
const BEAM = 1.24, ZERO = 0.93; // heights of the beam, and of the robot's belt on a relaxed spring
const DEEPEST = 0.44, HIGHEST = 0.04; // m below that, for the ring
const SPRING = 0.2; // length of a relaxed spring
const G = 9.81;

const RING = Array.from({ length: 16 }, (_, i) => {
  const at = (k: number) => `${(0.15 * Math.cos((k * Math.PI) / 8)).toFixed(4)} ${(0.15 * Math.sin((k * Math.PI) / 8)).toFixed(4)} 0`;
  return `<geom name="ring_${i}" type="capsule" size=".009" fromto="${at(i)} ${at(i + 1)}" material="player"/>`;
});
const inCm = (k: number) => `${k / 100} N/cm`;

export default defineChallenge({
  hook: 'Let go, and the spring decides where the robot stops. Can you tell?',
  goal: 'Set the yellow ring where the robot will stop. Four loads!',
  why: 'Many robot joints hide a spring: its stretch tells the robot how hard it is pushing.',
  hints: ['It stops where the springs pull up as hard as the weight pulls down.', '1 N/cm means: 1 newton for every centimetre. Two springs pull together.', 'Stretch = weight ÷ stiffness. Two springs of 1 N/cm make 2 N/cm.'],
  camera: { from: [0, -2.15, 0.95], look: [0, 0, 0.7] },
  mat: { size: [1.6, 1] },
  controls: {
    ring: { type: 'handle', label: 'Ring', at: [0.24, 0, ZERO - 0.06], z: [ZERO - DEEPEST, ZERO - HIGHEST], geoms: Array.from({ length: 16 }, (_, i) => `ring_${i}`) },
    drop: { type: 'tap', label: 'Let go', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="capsule" size=".02" fromto="-.5 0.06 ${BEAM} .5 0.06 ${BEAM}" material="graphite"/>
      ${[-0.5, 0.5].map((x) => `<geom type="capsule" size=".018" fromto="${x} .06 ${BEAM} ${x} .06 .02" material="steel"/><geom type="box" size=".05 .2 .012" pos="${x} .06 .012" material="graphite"/>`).join('')}
      <geom type="box" size=".034 .006 ${(DEEPEST + 0.08) / 2}" pos="-.27 .02 ${ZERO - DEEPEST / 2}" material="shell"/>
      ${Array.from({ length: 10 }, (_, i) => `<geom type="box" size="${i % 2 ? 0.009 : 0.018} .002 .0018" pos="${i % 2 ? -0.254 : -0.262} .012 ${(ZERO - i * 0.05).toFixed(3)}" material="graphite"/>`).join('')}
      <body name="robot" pos="0 0 ${ZERO}">
        <joint name="robot" type="slide" axis="0 0 -1" stiffness="100"/>
        <inertial pos="0 0 0" mass="2" diaginertia=".01 .01 .01"/>
        <geom type="box" size=".07 .05 .052" pos="0 0 .05" material="shell"/>
        <geom type="box" size=".074 .054 .006" material="graphite"/>
        <geom type="box" size=".06 .045 .035" pos="0 0 -.042" material="sky"/>
        <geom type="capsule" size=".013" fromto="-.03 0 -.08 -.03 0 -.115" material="graphite"/>
        <geom type="capsule" size=".013" fromto=".03 0 -.08 .03 0 -.115" material="graphite"/>
        <geom type="box" size=".062 .012 .008" pos="0 0 ${BEAM - SPRING - ZERO}" material="graphite"/>
      </body>
      <body name="shelf" mocap="true" pos="0 .03 ${ZERO - 0.14}"><geom type="box" size=".09 .07 .01" material="wood"/></body>
      <body name="ring" mocap="true" pos="0 0 ${ZERO - 0.06}">${RING.join('')}
        <geom type="capsule" size=".007" fromto=".15 0 0 .24 0 0" material="player"/>
        <geom type="capsule" size=".005" fromto="-.15 0 0 -.235 0 0" material="player"/>
      </body>
    </worldbody>`),
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const load = sim.joint('robot'), robot = sim.body('robot'), ring = sim.body('ring'), shelf = sim.body('shelf');
    const { ring: knob, drop } = controls, dof = sim.model.jnt_dofadr[load.id];
    const face = viz.face(robot, v(0, -0.052, 0.055), 0.055);
    const zone = viz.zone('disc', v(0.135, 0, NEAR), v(0, 0, ZERO - 0.06));
    // One pair of coils for every stiffness: the stiffer, the thicker.
    const coils = [50, 100, 200].map((k) => ({ k, pair: [-1, 1].map((side) => ({ side, coil: viz.spring('steel', { radius: 0.012 + k * 0.00007, turns: 13 - k / 40 }) })) }));
    const pull = viz.arrow('force', { scale: 0.0035, unit: 'N' });
    const weight = viz.label('', 'force'), each = [viz.label(''), viz.label('')], chosen = viz.label('', 'signal');
    const gauge = hud.gauge({ label: 'Spring force', unit: 'N', min: 0, max: 100, color: 'force' });
    const a = v(0, 0, 0), b = v(0, 0, 0), f = v(0, 0, 0), ringAt = v(0, 0, ZERO - 0.06), shelfAt = v(0, 0.03, ZERO - 0.14);
    const set = [0, 0, 0, 0]; // m, where the ring was in every round that was won
    let hung = ROUNDS[0] as (typeof ROUNDS)[number]; // the springs that hang there: they change after the round is won
    let round = 0, missed = false, newtons = 0, answer = 0, t = 0, rest = 0, aim = 0;
    let phase: 'aim' | 'fall' | 'after' | 'lift' = 'aim';

    /** A new load for this round. The spring and the weight change; the weight is what the player reads. */
    const deal = () => {
      hung = ROUNDS[round];
      const { springs, k, cm: [from, to] } = hung, last = answer;
      // The place where the ring hangs now never fits, and if possible the last answer was another one.
      const open = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((cm) => (cm * k * springs) % 100 === 0 && Math.abs(cm - 100 * aim) >= APART);
      const other = open.filter((cm) => Math.abs(cm - last) >= APART);
      answer = rng.pick(other.length > 0 ? other : open);
      newtons = (answer * k * springs) / 100;
      const mass = newtons / G;
      sim.model.body_mass[robot.id] = mass;
      sim.model.jnt_stiffness[load.id] = k * springs;
      sim.model.dof_damping[dof] = 0.9 * Math.sqrt(k * springs * mass); // it swings past once or twice, then hangs still
      weight.text = `${newtons} N`;
      each[0].text = each[1].text = inCm(k);
      phase = 'aim';
      face.mood = 'calm';
      t = 0;
    };
    deal();

    return {
      round: () => round,
      ready: () => phase === 'aim' && t > 0.3,
      /** What the labels say, for the solution: newtons, and newtons per centimetre of one spring. */
      load: () => newtons,
      step(dt) {
        t += dt;
        const over = round === ROUNDS.length;
        knob.enabled = phase === 'aim' && !over;
        if (phase === 'aim') ringAt.z = knob.value.z;
        ring.place(ringAt);
        zone.pos.z = ringAt.z;
        shelfAt.y += Math.max(-1.2 * dt, Math.min(1.2 * dt, (phase === 'aim' || phase === 'lift' ? 0.03 : 0.3) - shelfAt.y));
        shelf.place(shelfAt);
        drop.enabled = phase === 'aim' && t > 0.3 && !over;
        if (over) return;
        if (phase === 'aim') {
          load.pos = load.vel = 0;
          if (!drop.value || t <= 0.3) return;
          phase = 'fall';
          aim = ZERO - ringAt.z;
          t = rest = 0;
          sfx('whoosh', 0.5);
        } else if (phase === 'fall') {
          rest = Math.abs(load.vel) < 0.012 ? rest + dt : 0;
          if (rest < 0.3 && t < 5) return;
          phase = 'after';
          t = 0;
          if (Math.abs(load.pos - aim) < NEAR) {
            viz.pop('Right there!', ringAt, 'goal');
            sfx('ding');
            face.mood = 'happy';
            set[round] = aim;
            round++;
            missed = false;
            return;
          }
          sfx('thud', 0.6);
          face.mood = 'worried';
          const high = load.pos < aim;
          viz.pop(high ? 'Stopped above' : 'Sank past it', ringAt, 'danger');
          // A lone miss is free. Two in a row cost a round, so guessing leads nowhere.
          const back = missed && round > 0;
          missed = !missed;
          if (back) round--;
          tell(`${high ? 'It stopped above the ring.' : 'It sank past the ring.'} ${back ? 'Second miss in a row: one load more to go.' : hung.why}`);
        } else if (phase === 'after') {
          if (t > 1.3) phase = 'lift';
        } else {
          load.vel = 0;
          load.pos = Math.max(0, load.pos - 0.9 * dt);
          if (load.pos === 0) deal();
        }
      },
      progress: () => round / ROUNDS.length,
      live(n) {
        const { springs, k } = hung;
        n.n = springs;
        n.k = k;
        n.x = Math.max(0, load.pos);
        n.F = n.n * n.k * n.x;
        n.weight = newtons;
        n.left = ROUNDS.length - round;
        n.set = set[ROUNDS.length - 1];
      },
      frame() {
        const { springs, k } = hung, z = robot.pos.z, top = z + BEAM - SPRING - ZERO;
        for (const { k: own, pair } of coils) for (const { side, coil } of pair) {
          coil.visible = own === k && (springs === 2 || side > 0);
          if (!coil.visible) continue;
          a.set(springs === 2 ? side * 0.045 : 0, 0.0, BEAM - 0.01);
          b.set(a.x, 0, top);
          coil.set(a, b);
        }
        for (const [i, label] of each.entries()) {
          label.visible = springs === 2 || i === 1;
          label.at(a.set(i ? 0.15 : -0.15, 0, BEAM - 0.1));
        }
        const force = Math.max(0, load.pos) * k * springs;
        gauge.set(force);
        f.z = phase === 'aim' ? 0 : force;
        pull.set(a.set(0.1, -0.03, z), f);
        weight.at(a.set(-0.15, -0.03, z + 0.07));
        chosen.number((ZERO - ringAt.z) * 100, 'cm').at(a.set(-0.36, 0, ringAt.z));
      },
    };
  },
  *solution(s) {
    s.say('One spring, 1 N/cm: as many centimetres as newtons.');
    const ring = (cm: number, seconds = 1.2) => s.set('ring', [0.24, 0, ZERO - cm / 100], seconds);
    yield ring(s.run.load());
    yield s.wait(0.4);
    yield s.tap('drop');
    yield s.until(() => s.run.round() === 1);
    yield s.until(() => s.run.ready());
    s.say('Two springs, and the ring as if there were one: a miss.');
    yield ring(Math.min(42, s.run.load()));
    yield s.wait(0.4);
    yield s.tap('drop');
    yield s.wait(1);
    yield s.until(() => s.run.ready());
    for (const [round, perCm, text] of [
      [1, 2, 'Together 2 N for every centimetre: half as many centimetres.'],
      [2, 0.5, 'A soft spring: 2 cm for every newton.'],
      [3, 4, 'Two of 2 N/cm make 4 N/cm: a quarter of the newtons.'],
    ] as const) {
      yield s.until(() => s.run.round() === round && s.run.ready());
      s.say(text);
      yield ring(s.run.load() / perCm);
      yield s.wait(0.4);
      yield s.tap('drop');
      yield s.until(() => s.run.round() > round);
    }
  },
});
