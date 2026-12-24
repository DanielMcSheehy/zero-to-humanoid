import { defineChallenge, heat, v } from '@kit';
import { battery, Flow, scenery, wire } from './l4-drive-circuit.ts';

const CELL = 12, OHMS = 0.6, KE = 20; // volts, motor winding, volts per (m/s) of the lift (also newtons per amp)
const SHUNTS = { tiny: 0.001, small: 0.02, big: 2 } as const; // ohms
const NOISE = 0.015, MOST = 0.15; // volts: hiss on the wires, the most the chip can read
const LIGHT = [3.4, 4.4] as const, HEAVY = [7.4, 8.4] as const; // kg
const N = 5, BOX = 0.055, UP = 0.3, FLOOR = 0.045; // crates, half size, travel, height of the tray when down
const BACK = 0.17, TOP = 0.98, LOW = 0.74, CELL_X = -0.42, LEG = 0.36;
const LOOP = [[CELL_X, LOW], [CELL_X, TOP], [LEG, TOP], [LEG, LOW], [CELL_X, LOW]] as const;
const each = (part: (i: number) => string) => Array.from({ length: N }, (_, i) => part(i)).join('');
const queue = (i: number) => ({ x: -0.32 + i * 0.16, y: 0.34, z: BOX + 0.001 });

export default defineChallenge({
  hook: 'Five sealed crates look the same. Only the motor feels the weight.',
  goal: 'Lift each crate, read the current, send heavy right and light left.',
  why: 'A shunt tells a robot how hard each motor works, so it can feel a load, a jam or a collision.',
  hints: ['A bigger shunt gives a bigger signal, but it also takes voltage from the motor.', 'Fit 20 mΩ, lift, and wait until the crate hangs still.', 'In the green band at the top: heavy. Around 60 mV: light.'],
  simplified: 'Motor current, noise and heat come from a small model. MuJoCo weighs the crates.',
  camera: { from: [0, -2.45, 1], look: [-0.02, 0, 0.47] },
  mat: { size: [1.8, 1] },
  controls: {
    lift: { type: 'toggle', label: 'Lift', key: 'Space' },
    left: { type: 'tap', label: 'Light', key: 'ArrowLeft' },
    right: { type: 'tap', label: 'Heavy', key: 'ArrowRight' },
    shunt: { type: 'choice', label: 'Shunt', options: { tiny: '1 mΩ', small: '20 mΩ', big: '2 Ω' }, value: 'tiny' },
  },
  mjcf: (_controls, rng) => {
    // Two or three heavy ones, in any order.
    const heavy = Array.from({ length: N }, (_, i) => i < 2 || (i === 2 && rng.next() < 0.5));
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [heavy[i], heavy[j]] = [heavy[j], heavy[i]]; }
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
      <body name="lift" pos="0 0 ${FLOOR}"><joint name="lift" type="slide" axis="0 0 1" range="-.01 .4"/>
        <geom type="box" size=".03 .012 .02" pos="0 .08 -.01" mass="1" material="graphite"/>
        <site name="hook" pos="0 .075 .02"/>
        <body name="tray"><joint name="tray" axis="0 1 0" range="-40 40" armature=".02"/>
          <geom name="tray" class="solid" type="box" size=".08 .07 .008" mass="1" material="shell"/></body></body>
      <site name="drum" pos="0 .075 ${LOW}"/>
      ${each((i) => {
        const { x, y, z } = queue(i), [least, most] = heavy[i] ? HEAVY : LIGHT, kg = rng.range(least, most);
        return `<body name="crate${i}" pos="${x} ${y} ${z}"><freejoint/><geom class="solid" type="box" size="${BOX} ${BOX} ${BOX}" mass="${kg}" material="card"/>
          <geom type="box" size=".012 ${BOX + 0.001} ${BOX + 0.001}" mass="0" material="wood"/></body>`;
      })}
    </worldbody>
    <tendon><spatial width=".004" material="graphite"><site site="drum"/><site site="hook"/></spatial></tendon>
    <equality><joint joint1="drum" joint2="lift" polycoef="0 25 0 0 0"/></equality>
    <actuator><motor name="winch" joint="lift"/><position name="tray" joint="tray" kp="60" dampratio="1"/></actuator>`);
  },
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const lift = sim.joint('lift'), winch = sim.actuator('winch'), tray = sim.actuator('tray'), trayGeom = sim.geom('tray');
    const crates = Array.from({ length: N }, (_, i) => sim.body(`crate${i}`));
    const flow = new Flow(viz, LOOP, BACK - 0.03), meter = viz.label('', 'electric'), over = v(0, BACK, TOP), mark = viz.label('?', 'signal');
    const plot = hud.plot({ label: 'Shunt', unit: 'mV', min: -40, max: 150, seconds: 6, lines: [{ label: 'Reading', color: 'electric' }], goal: [80, 120] });
    const face = viz.face(sim.body('lift'), v(0, -0.074, 0.001), 0.022);
    const light = viz.label('Light', 'signal').at(v(-0.62, -0.1, 0.02)), heavy = viz.label('Heavy', 'signal').at(v(0.62, -0.1, 0.02));
    const seat = v(0, 0, 0);
    let turn = 0, state: 'load' | 'ride' | 'send' = 'load', side = 0, amps = 0, reading = 0, shown = 0, wait = 0, warmth = 0, timer = 0, slow = 0, told = '';
    const sent = { light: 0, heavy: 0 }; // the measured amps of the last crate of each kind, for the line after a win
    light.visible = heavy.visible = true;
    return {
      turn: () => turn,
      state: () => state,
      reading: () => shown,
      still: () => lift.pos > UP - 0.03 && Math.abs(lift.vel) < 0.005,
      step(dt) {
        const ohms = SHUNTS[controls.shunt.value], up = controls.lift.value && state === 'ride';
        // Released, the driver joins the motor's two wires: it brakes, and the load sinks slowly.
        const high = lift.pos > UP - 0.03;
        const drive = up || state === 'send' ? Math.min(CELL, Math.max(0, 300 * (UP - lift.pos)))
          : state === 'load' ? Math.max(-8, -300 * lift.pos) : 0; // the empty tray is driven down
        amps = (drive - KE * lift.vel) / (OHMS + ohms);
        winch.ctrl = KE * amps;
        warmth += (amps * amps * ohms - warmth / 5) * dt;
        if (warmth > 90 && state !== 'load' && turn < N) return fail('Too many ohms: the shunt eats the power and burns.');
        // The chip looks 50 times a second and always hears some noise.
        if ((timer += dt) >= 0.02) {
          timer = 0;
          reading = Math.min(MOST, amps * ohms + rng.range(-NOISE, NOISE)) * 1000;
          shown += (reading - shown) * 0.12;
        }
        plot.push(reading);
        slow = up && !high && Math.abs(lift.vel) < 0.02 ? slow + dt : 0;
        if (slow > 0.7) { slow = -4; tell('Stalled: a big shunt takes the voltage the motor needs.'); }
        controls.left.enabled = controls.right.enabled = state === 'ride' && high;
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
          seat.z = FLOOR + lift.pos + 0.01 + BOX;
          crates[turn].place(seat);
          sfx('pop');
          state = 'ride';
        } else if (state === 'ride') {
          if (high && controls.shunt.value !== 'small' && told !== controls.shunt.value) {
            told = controls.shunt.value;
            tell(told === 'tiny' ? '1 mΩ gives a tiny signal. It drowns in the noise.' : '2 Ω gives far more than the 150 mV this chip can read.');
          }
          if (!controls.left.value && !controls.right.value) return;
          side = controls.right.value ? 1 : -1;
          sent[side > 0 ? 'heavy' : 'light'] = shown / 1000 / ohms;
          state = 'send';
          wait = 0;
          sfx('whoosh');
        } else {
          tray.ctrl = side * 0.55;
          wait += dt;
          if (wait < 0.3 || sim.touching(crate, trayGeom) || Math.abs(crate.pos.x) < 0.36) return;
          const kg = crate.mass;
          if ((kg > 6 ? 1 : -1) !== side) return fail(`That one weighs ${kg.toFixed(1)} kg: ${kg > 6 ? 'heavy' : 'light'}. Look at the shunt first.`);
          viz.pop(`${kg.toFixed(1)} kg`, crate.pos, 'goal');
          sfx('ding');
          tray.ctrl = 0;
          wait = 0;
          state = 'load';
          turn++;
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
        n.wild = controls.shunt.value === 'tiny' ? 1 : 0;
        n.light = sent.light;
        n.heavy = sent.heavy;
      },
      frame() {
        flow.run(amps * 0.06, sim.time);
        meter.number(shown, 'mV').at(over, 0.09);
        mark.visible = turn < N && state !== 'load';
        if (turn < N) mark.at(crates[turn].pos, 0.0);
        viz.tint('shunt', heat(warmth / 90), warmth > 20 ? 0.5 : 0);
        face.mood = turn === N ? 'happy' : slow > 0.2 || warmth > 40 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('1 mΩ is too small to read, 2 Ω starves the motor. 20 mΩ fits.');
    yield s.set('shunt', 'small');
    for (let i = 0; i < N; i++) {
      yield s.until(() => s.run.state() === 'ride');
      yield s.set('lift', true);
      if (i === 1) s.say('Speeding up costs extra current. Wait until it hangs still.');
      yield s.until(() => s.run.still());
      yield s.wait(1);
      const heavy = s.run.reading() > 80;
      if (i === 0) s.say(heavy ? 'High voltage, high current: this one is heavy.' : 'Low voltage, low current: this one is light.');
      yield s.tap(heavy ? 'right' : 'left');
      yield s.until(() => s.run.turn() > i);
    }
  },
});
