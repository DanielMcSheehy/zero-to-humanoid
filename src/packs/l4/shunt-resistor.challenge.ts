import { defineChallenge, v } from '@kit';
import { battery, Flow, scenery, wire } from './l4-drive-circuit.ts';

const CELL = 12, OHMS = 0.6, KE = 20; // volts, motor winding, volts per (m/s) of the lift (also newtons per amp)
const SHUNTS = { tiny: 0.002, small: 0.02, big: 0.2 } as const; // ohms
const NOISE = 0.03, MOST = 0.15; // volts: hiss on the wires, the most the chip can read
/** Two sizes of crates, in kg and metres. A small one needs ten times less current than a big one, so it needs another shunt. */
const SIZES = { little: { light: 0.35, heavy: 1.05, box: 0.036 }, large: { light: 4.65, heavy: 11.3, box: 0.055 } } as const;
const TRAY = 0.15; // kg of the hoist with its tray
const N = 6, UP = 0.3, FLOOR = 0.045; // crates, travel, height of the tray when down
const BACK = 0.17, TOP = 0.98, LOW = 0.74, CELL_X = -0.42, LEG = 0.36;
const LOOP = [[CELL_X, LOW], [CELL_X, TOP], [LEG, TOP], [LEG, LOW], [CELL_X, LOW]] as const;
const each = (part: (i: number) => string) => Array.from({ length: N }, (_, i) => part(i)).join('');
const queue = (i: number) => ({ x: -0.4 + i * 0.16, y: 0.34 });

export default defineChallenge({
  hook: 'Some crates are heavier than they look. Only the motor feels it.',
  goal: 'Fit a shunt that shows the load. Tip heavy ones right, light ones left.',
  why: 'A shunt tells a robot how hard each motor works, so it can feel a load, a jam or a collision.',
  hints: ['Only hiss? More ohms make the signal bigger. Stuck at the top? Take fewer ohms.', 'A small crate needs little current, so it needs a shunt with more ohms.', 'When the line is clear: in the green band is heavy, around 50 mV is light.'],
  simplified: 'Motor current and noise come from a small model. MuJoCo weighs the crates.',
  camera: { from: [0, -2.45, 1], look: [-0.02, 0, 0.47] },
  mat: { size: [1.8, 1] },
  controls: {
    left: { type: 'tap', label: 'Light', key: 'ArrowLeft' },
    right: { type: 'tap', label: 'Heavy', key: 'ArrowRight' },
    shunt: { type: 'choice', label: 'Shunt', options: { tiny: '2 mΩ', small: '20 mΩ', big: '200 mΩ' }, value: 'tiny' },
  },
  mjcf: (_controls, rng) => {
    // Three small and three big ones in any order, light and heavy in both sizes.
    const sorts = (['little', 'large'] as const).flatMap((size) => { const two = rng.next() < 0.5; return [{ size, heavy: true }, { size, heavy: false }, { size, heavy: two }]; });
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [sorts[i], sorts[j]] = [sorts[j], sorts[i]]; }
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
      <site name="drum" pos="0 .075 ${LOW}"/>
      ${each((i) => {
        const { x, y } = queue(i), { size, heavy } = sorts[i], { box, light, heavy: most } = SIZES[size], kg = (heavy ? most : light) * rng.range(0.95, 1.05);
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
    const crates = Array.from({ length: N }, (_, i) => { const body = sim.body(`crate${i}`), kg = body.mass, size = kg < 2 ? SIZES.little : SIZES.large; return { body, kg, box: size.box, heavy: kg > (size.light + size.heavy) / 2, little: kg < 2 }; });
    const flow = new Flow(viz, LOOP, BACK - 0.03), meter = viz.label('', 'electric'), over = v(0, BACK, TOP), mark = viz.label('?', 'signal');
    const plot = hud.plot({ label: 'Shunt', unit: 'mV', min: -40, max: 150, seconds: 6, lines: [{ label: 'Reading', color: 'electric' }], goal: [80, 120] });
    const face = viz.face(sim.body('lift'), v(0, -0.074, 0.001), 0.022);
    const light = viz.label('Light', 'signal').at(v(-0.62, -0.1, 0.02)), heavy = viz.label('Heavy', 'signal').at(v(0.62, -0.1, 0.02));
    const seat = v(0, 0, 0);
    let turn = 0, state: 'load' | 'ride' | 'send' = 'load', side = 0, amps = 0, reading = 0, shown = 0, wait = 0, timer = 0, calm = 0;
    const sent = { little: [0, 0], large: [0, 0] }; // measured amps and shunt of the last heavy crate of each size, for the line after a win
    light.visible = heavy.visible = true;
    return {
      turn: () => turn,
      state: () => state,
      reading: () => shown,
      little: () => crates[Math.min(turn, N - 1)].little,
      open: () => controls.left.enabled,
      still: () => lift.pos > UP - 0.03 && Math.abs(lift.vel) < 0.005,
      step(dt) {
        const ohms = SHUNTS[controls.shunt.value];
        const high = lift.pos > UP - 0.03;
        const drive = state !== 'load' ? Math.min(CELL, Math.max(0, 300 * (UP - lift.pos))) : Math.max(-8, -300 * lift.pos);
        amps = (drive - KE * lift.vel) / (OHMS + ohms);
        winch.ctrl = KE * amps;
        // The chip looks 50 times a second and always hears some noise.
        if ((timer += dt) >= 0.02) {
          timer = 0;
          reading = Math.max(-MOST, Math.min(MOST, amps * ohms + rng.range(-NOISE, NOISE))) * 1000;
          shown += (reading - shown) * 0.12;
        }
        plot.push(reading);
        calm = state === 'ride' && high && Math.abs(lift.vel) < 0.02 ? calm + dt : 0;
        controls.left.enabled = controls.right.enabled = calm > 0.7;
        if (turn === N) return;
        const crate = crates[turn];
        if (state === 'load') {
          if (lift.pos > 0.004 || (wait += dt) < 0.3) return;
          // Which one comes next depends on the player's timing: nobody can learn the order by failing.
          if (turn > 0) {
            const other = turn + (Math.round(sim.time / dt) % (N - turn));
            crates[turn] = crates[other];
            crates[other] = crate;
          }
          seat.z = FLOOR + lift.pos + 0.01 + crates[turn].box;
          crates[turn].body.place(seat);
          sfx('pop');
          state = 'ride';
        } else if (state === 'ride') {
          if (!controls.left.value && !controls.right.value) return;
          side = controls.right.value ? 1 : -1;
          if (side > 0) sent[crate.little ? 'little' : 'large'] = [Math.max(0, shown / 1000 / ohms), ohms];
          state = 'send';
          wait = 0;
          sfx('whoosh');
        } else {
          tray.ctrl = side * 0.55;
          wait += dt;
          if (wait < 0.3 || sim.touching(crate.body, trayGeom) || Math.abs(crate.body.pos.x) < 0.36) return;
          const { kg, heavy } = crate, text = `${kg.toFixed(1)} kg`;
          tray.ctrl = 0;
          wait = 0;
          state = 'load';
          if (heavy === side > 0) {
            viz.pop(text, crate.body.pos, 'goal');
            sfx('ding');
            turn++;
            return;
          }
          // A wrong one comes back, and brings the last two right ones with it.
          viz.pop(text, crate.body.pos, 'danger');
          sfx('thud');
          tell(`${text} is ${heavy ? 'heavy' : 'light'} for this size. ${shown > 130 ? 'The reading was stuck at the top.' : shown < 30 ? 'The reading was mostly hiss.' : 'Look at the green band.'}`);
          turn = Math.max(0, turn - 2);
        }
      },
      progress: () => turn / N,
      live(n) {
        n.V = shown / 1000;
        n.R = SHUNTS[controls.shunt.value];
        n.I = n.V / n.R;
        n.hangs = state === 'ride' && lift.pos > 0.01 ? 1 : 0;
        n.still = Math.abs(lift.vel) < 0.01 ? 1 : 0;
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
      yield s.until(() => s.run.still() && s.run.open());
      yield s.wait(1);
      yield s.tap(s.run.reading() > 80 ? 'right' : 'left');
      yield s.until(() => s.run.turn() > i);
    }
  },
});
