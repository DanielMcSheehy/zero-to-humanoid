import { defineChallenge, v } from '@kit';
import { battery, Flow, scenery, wire } from './l4-drive-circuit.ts';

const CELL = 12, OHMS = 0.6, KE = 20; // volts, motor winding, volts per (m/s) of the lift (also newtons per amp)
const SHUNTS = { tiny: 0.002, small: 0.02, big: 0.2 } as const; // ohms
const NOISE = 0.03, MOST = 0.15; // volts: hiss on the wires, the most the chip can read
/**
 * Two sizes of crates: kg when empty, half size in metres, and the motor current of a full one. A small one needs ten times
 * less current than a big one, so it needs another shunt to fill the same green band.
 */
const SIZES = { little: { kg: 0.08, box: 0.036, amps: 0.5 }, large: { kg: 0.3, box: 0.055, amps: 5 } } as const;
const CLOSE = 0.2, TEARS = 1.5; // how far a full crate may be off, and how much too much breaks it
const TRAY = 0.15; // kg of the hoist with its tray
const N = 5, UP = 0.3, FLOOR = 0.045; // crates, travel, height of the tray when down
const BACK = 0.17, TOP = 0.98, LOW = 0.74, CELL_X = -0.42, LEG = 0.36;
const LOOP = [[CELL_X, LOW], [CELL_X, TOP], [LEG, TOP], [LEG, LOW], [CELL_X, LOW]] as const;
const each = (part: (i: number) => string) => Array.from({ length: N }, (_, i) => part(i)).join('');
const queue = (i: number) => ({ x: -0.4 + i * 0.16, y: 0.34 });

export default defineChallenge({
  hook: 'Nobody can see into these crates. But the motor feels the sand.',
  goal: 'Pour sand until the voltage is in the green band. Fill 5 crates.',
  why: 'A shunt tells a robot how hard each motor works, so it can feel a load, a jam or a collision.',
  hints: ['Only hiss? More ohms make the signal bigger. Stuck at the top? Take fewer ohms.', 'A small crate needs little current, so it needs a shunt with more ohms.', 'The sand does not run evenly. Watch the voltage climb, and let go in the green.'],
  simplified: 'Motor current and noise come from a small model. The sand is a force that grows on the hoist.',
  camera: { from: [0, -2.45, 1], look: [-0.02, 0, 0.47] },
  mat: { size: [1.8, 1] },
  controls: {
    pour: { type: 'hold', label: 'Pour', key: 'Space' },
    done: { type: 'tap', label: 'Full', key: 'Enter' },
    shunt: { type: 'choice', label: 'Shunt', options: { tiny: '2 mΩ', small: '20 mΩ', big: '200 mΩ' }, value: 'tiny' },
  },
  mjcf: (_controls, rng) => {
    // Small and big ones in any order, at least two of each.
    const sizes: (keyof typeof SIZES)[] = ['little', 'large', 'little', 'large', rng.next() < 0.5 ? 'little' : 'large'];
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [sizes[i], sizes[j]] = [sizes[j], sizes[i]]; }
    return scenery('friction=".25" priority="1" solref=".006 1"', `
    <worldbody>
      ${battery(CELL_X, BACK, (TOP + LOW) / 2)}
      ${wire([...LOOP.slice(0, 2), [-0.12, TOP]], BACK)}${wire([[0.12, TOP], ...LOOP.slice(2)], BACK)}
      <geom name="shunt" type="box" size=".12 .012 .022" pos="0 ${BACK} ${TOP}" material="steel"/>
      ${[-0.12, 0.12].map((x) => `<geom type="box" size=".025 .022 .032" pos="${x} ${BACK} ${TOP}" material="brass"/>`).join('')}
      <geom type="cylinder" size=".055 .05" pos="0 ${BACK - 0.03} ${LOW}" euler="90 0 0" material="graphite"/>
      <body name="drum" pos="0 .06 ${LOW}"><joint name="drum" axis="0 1 0" armature=".0005"/>
        <geom type="cylinder" size=".04 .035" euler="90 0 0" mass=".05" material="wood"/>
        <geom type="box" size=".034 .004 .006" pos="0 -.037 0" mass=".01" material="graphite"/></body>
      ${[-1, 1].map((s) => `<geom type="box" size=".012 .012 .35" pos="${s * 0.1} .09 .35" material="shell"/>
        <geom class="solid" type="box" size=".14 .075 .006" pos="${s * 0.235} 0 .2" euler="0 ${s * 30} 0" material="stone"/>
        <geom type="box" size=".008 .06 .07" pos="${s * 0.33} 0 .07" material="stone"/>
        <geom type="box" size=".26 .14 .004" pos="${s * 0.62} 0 .004" material="${s < 0 ? 'sky' : 'rose'}"/>
        <geom class="solid" type="box" size=".008 .14 .05" pos="${s * 0.88} 0 .05" material="stone"/>`).join('')}
      <body name="lift" pos="0 0 ${FLOOR}"><joint name="lift" type="slide" axis="0 0 1" range="-.01 .4" armature="1.8"/>
        <geom type="box" size=".03 .012 .02" pos="0 .08 -.01" mass="${TRAY / 2}" material="graphite"/>
        <site name="hook" pos="0 .075 .02"/>
        <body name="tray"><joint name="tray" axis="0 1 0" range="-40 40" armature=".02"/>
          <geom name="tray" class="solid" type="box" size=".08 .07 .008" mass="${TRAY / 2}" material="shell"/></body></body>
      <geom type="box" size=".05 .04 .04" pos=".34 -.01 .62" material="wood"/>
      <geom type="capsule" size=".014" fromto=".3 -.01 .6 .05 -.01 .52" material="brass"/>
      <site name="drum" pos="0 .075 ${LOW}"/>
      ${each((i) => {
        const { x, y } = queue(i), { box, kg } = SIZES[sizes[i]];
        return `<body name="crate${i}" pos="${x} ${y} ${box + 0.001}"><freejoint/><geom class="solid" type="box" size="${box} ${box} ${box}" mass="${kg}" material="card"/>
          <geom type="box" size="${box * 0.22} ${box + 0.001} ${box + 0.001}" mass="0" material="wood"/></body>`;
      })}
    </worldbody>
    <tendon><spatial width=".004" material="graphite"><site site="drum"/><site site="hook"/></spatial></tendon>
    <equality><joint joint1="drum" joint2="lift" polycoef="0 25 0 0 0"/></equality>
    <actuator><motor name="winch" joint="lift"/><position name="tray" joint="tray" kp="60" dampratio="1"/></actuator>`);
  },
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const lift = sim.joint('lift'), winch = sim.actuator('winch'), tray = sim.actuator('tray'), trayGeom = sim.geom('tray');
    const crates = Array.from({ length: N }, (_, i) => { const body = sim.body(`crate${i}`), little = body.mass < 0.2; return { body, little, ...(little ? SIZES.little : SIZES.large) }; });
    const flow = new Flow(viz, LOOP, BACK - 0.03), meter = viz.label('', 'electric'), over = v(0, BACK, TOP), mark = viz.label('?', 'signal');
    const plot = hud.plot({ label: 'Shunt', unit: 'mV', min: -40, max: 150, seconds: 6, lines: [{ label: 'Reading', color: 'electric' }], goal: [80, 120] });
    const face = viz.face(sim.body('lift'), v(0, -0.074, 0.001), 0.022);
    const wrong = viz.label('Back', 'signal').at(v(-0.62, -0.1, 0.02)), right = viz.label('Full', 'signal').at(v(0.62, -0.1, 0.02));
    const seat = v(0, 0, 0), spout = v(0.05, -0.02, 0.5), fall = v(-0.1, 0, -0.9);
    let turn = 0, state: 'load' | 'ride' | 'send' = 'load', side = 0, sand = 0, pace = 1, phase = 0, drip = 0, amps = 0, reading = 0, shown = 0, wait = 0, timer = 0, calm = 0;
    const sent = { little: [0, 0], large: [0, 0] }; // measured amps and shunt of the last full crate of each size, for the line after a win
    wrong.visible = right.visible = true;
    return {
      turn: () => turn,
      state: () => state,
      reading: () => shown,
      little: () => crates[Math.min(turn, N - 1)].little,
      open: () => controls.pour.enabled,
      /** How full the crate really is: 1 is full. */
      full: () => (((sand + crates[Math.min(turn, N - 1)].kg + TRAY) * 9.81) / KE) / crates[Math.min(turn, N - 1)].amps,
      still: () => lift.pos > UP - 0.03 && Math.abs(lift.vel) < 0.005,
      step(dt) {
        const ohms = SHUNTS[controls.shunt.value];
        const high = lift.pos > UP - 0.03;
        const drive = state !== 'load' ? Math.min(CELL, Math.max(0, 300 * (UP - lift.pos))) : Math.max(-8, -300 * lift.pos);
        amps = (drive - KE * lift.vel) / (OHMS + ohms);
        winch.ctrl = KE * amps - sand * 9.81;
        // The chip looks 50 times a second and always hears some noise.
        if ((timer += dt) >= 0.02) {
          timer = 0;
          reading = Math.max(-MOST, Math.min(MOST, amps * ohms + rng.range(-NOISE, NOISE))) * 1000;
          shown += (reading - shown) * 0.12;
        }
        plot.push(reading);
        calm = state === 'ride' && high && Math.abs(lift.vel) < 0.02 ? calm + dt : 0;
        controls.pour.enabled = state === 'ride' && (calm > 0.2 || sand > 0);
        controls.done.enabled = state === 'ride' && sand > 0 && !controls.pour.value;
        if (turn === N) return;
        const crate = crates[turn];
        if (state === 'load') {
          if (lift.pos > 0.004 || (wait += dt) < 0.3) return;
          seat.z = FLOOR + lift.pos + 0.01 + crates[turn].box;
          crates[turn].body.place(seat);
          sfx('pop');
          state = 'ride';
          sand = 0;
          pace = rng.next() < 0.5 ? rng.range(0.14, 0.19) : rng.range(0.32, 0.42);
          phase = rng.range(0, 6);
        } else if (state === 'ride') {
          const full = (crate.amps * KE) / 9.81, load = (sand + crate.kg + TRAY) / full;
          if (controls.pour.value && controls.pour.enabled) {
            // The sand runs unevenly, and differently for every crate: counting seconds does not help.
            sand += full * pace * (1 + 0.5 * Math.sin(phase + sim.time * 2.4)) * dt;
            if ((drip += dt) > 0.07) { drip = 0; viz.puff(spout, fall, { count: 2, size: 0.007, spread: 0.05 }); }
          }
          if (load > TEARS) {
            viz.puff(crate.body.pos, undefined, { count: 24, spread: 0.5 });
            sfx('thud');
            tell(shown > 130 ? 'Too heavy! The reading was stuck at the top. Take fewer ohms.' : shown < 60 ? 'Too heavy! This shunt hardly showed it. Take more ohms.' : 'Too heavy! Let go when the line is in the green.');
          } else if (!controls.done.value) return;
          side = Math.abs(load - 1) < CLOSE ? 1 : -1;
          if (side > 0) sent[crate.little ? 'little' : 'large'] = [Math.max(0, shown / 1000 / ohms), ohms];
          else if (load < 1) tell(shown > 130 ? 'Nearly empty. This shunt runs off the scale too early.' : 'Not full yet. Watch the green band.');
          sand = 0;
          state = 'send';
          wait = 0;
          sfx('whoosh');
        } else {
          tray.ctrl = side * 0.55;
          wait += dt;
          if (wait < 0.3 || sim.touching(crate.body, trayGeom) || Math.abs(crate.body.pos.x) < 0.36) return;
          tray.ctrl = 0;
          wait = 0;
          state = 'load';
          if (side < 0) {
            turn = Math.max(0, turn - 1); // a wrong one comes back, and brings the last right one with it
            return;
          }
          viz.pop('Full!', crate.body.pos, 'goal');
          sfx('ding');
          turn++;
        }
      },
      progress: () => turn / N,
      live(n) {
        n.V = shown / 1000;
        n.R = SHUNTS[controls.shunt.value];
        n.I = n.V / n.R;
        n.hangs = state === 'ride' && lift.pos > 0.01 ? 1 : 0;
        n.full = shown > 1000 * MOST - 20 ? 1 : 0;
        n.wild = shown < 25 ? 1 : 0;
        [n.I_small, n.R_small] = sent.little;
        [n.I_big, n.R_big] = sent.large;
      },
      frame() {
        flow.run(amps * 0.06, sim.time);
        meter.number(shown, 'mV').at(over, 0.09);
        mark.visible = turn < N && state !== 'load';
        if (turn < N) mark.at(crates[turn].body.pos, 0);
        face.mood = turn === N ? 'happy' : shown > 130 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < N; i++) {
      yield s.until(() => s.run.state() === 'ride');
      const little = s.run.little();
      if (i < 3) s.say(little ? 'Small crate, small current: it takes 200 mΩ to see it.' : 'Big crate, big current: 20 mΩ are enough. More would run off the scale.');
      yield s.set('shunt', little ? 'big' : 'small');
      yield s.until(() => s.run.open());
      yield s.hold('pour', () => s.run.reading() > 94);
      if (i === 0) s.say('The voltage climbs with the load. In the green: let go.');
      yield s.wait(0.5);
      yield s.tap('done');
      yield s.until(() => s.run.turn() > i);
    }
  },
});
