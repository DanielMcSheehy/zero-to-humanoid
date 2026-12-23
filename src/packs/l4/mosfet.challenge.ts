import { bench, defineChallenge, heat, v } from '@kit';
import { battery, Flow, wire } from './l4-drive-circuit.ts';

const CELL = 12, OHMS = 0.5, OPEN_OHMS = 0.01; // volts, motor winding, MOSFET fully open
const THRESHOLD = 1.4, GAIN = 10; // gate volts where it starts to open, amps per volt squared
const KT = 0.15, DRAG = 0.81 / 3600, LIFT = 18.8 / 3600; // N m per amp, N m and N per (rad/s)^2
const HOT = 150, AIR = 25; // degrees C
const X = 0.42, BACK = 0.06; // x of the rail, y of the circuit
const BANDS = [{ z: 0.72, half: 0.1 }, { z: 0.42, half: 0.075 }] as const;
// An N-channel MOSFET sits behind the motor, on the minus side: there 3.3 V is enough to open it.
const POWER = [[-0.55, 0.24], [-0.55, 0.1], [0.2, 0.1], [0.2, 0.42], [-0.55, 0.42], [-0.55, 0.24]] as const;
const CHIP = 0.64;
const GATE = [[-0.45, CHIP], [-0.17, CHIP], [-0.17, 0.52]] as const;

export default defineChallenge({
  hook: 'A chip pin gives 3.3 V and almost no current. The fan wants 5 A.',
  goal: 'Keep the fan robot in each green band for 4 s. Do not cook the MOSFET.',
  why: 'Robots switch motors with MOSFETs thousands of times a second: fully on or fully off stays cool, halfway burns.',
  hints: ['A half-open MOSFET carries current and voltage at once. That makes heat.', 'Set the pin to 3.3 V, then press and let go, again and again.', 'Press when the robot sinks to the middle, let go when it rises above.'],
  simplified: 'Circuit, heat and air push are a small model. The little door is a picture: a real gate opens with an electric field.',
  camera: { from: [-0.1, -2.05, 0.8], look: [-0.1, 0, 0.5] },
  mat: { size: [1.6, 0.8] },
  controls: {
    gate: { type: 'hold', label: 'Pin on', key: 'Space' },
    volts: { type: 'slider', label: 'Pin voltage', min: 0, max: 3.3, value: 1.9, step: 0.05, unit: 'V', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      ${wire([...POWER.slice(0, 3), [0.2, 0.22]], BACK)}${wire([[0.2, 0.3], ...POWER.slice(3)], BACK)}${wire(GATE, BACK, 'brass', 0.003)}
      ${battery(-0.55, BACK, 0.25, -1)}
      <geom type="box" size=".1 .012 .075" pos="-.55 ${BACK} ${CHIP}" material="graphite"/>
      ${[-0.05, 0, 0.05].map((z) => `<geom type="box" size=".125 .006 .008" pos="-.55 ${BACK} ${CHIP + z}" material="steel"/>`).join('')}
      <geom name="chip" type="box" size=".03 .014 .03" pos="-.55 ${BACK - 0.004} ${CHIP}" material="sky"/>
      <geom name="case" type="box" size=".13 .03 .1" pos="-.17 ${BACK} .42" material="glass"/>
      <geom name="tab" type="box" size=".13 .008 .1" pos="-.17 ${BACK + 0.04} .42" material="steel"/>
      <geom type="box" size=".02 .025 .028" pos="-.17 ${BACK} .348" material="graphite"/>
      <body name="door" pos="-.17 ${BACK} .425"><joint name="door" type="slide" axis="0 0 1" range="0 .06" armature=".02"/>
        <geom type="box" size=".014 .022 .045" mass=".05" material="player"/></body>
      <geom type="cylinder" size=".012 .5" pos="${X} .07 .5" material="steel"/>
      <geom type="box" size=".13 .1 .012" pos="${X} 0 .012" material="stone"/>
      <body name="robot" pos="${X} 0 .1">
        <joint name="rise" type="slide" axis="0 0 1" range="0 .85" damping="25"/>
        <geom type="box" size=".07 .05 .045" mass=".6" material="shell"/>
        <geom type="box" size=".02 .02 .02" pos="0 .06 0" mass=".05" material="graphite"/>
        <geom type="cylinder" size=".016 .025" pos="0 0 .065" mass=".05" material="graphite"/>
        <body name="fan" pos="0 0 .095"><joint name="fan" axis="0 0 1" armature=".0016"/>
          <geom type="box" size=".13 .014 .003" euler="10 0 0" mass=".04" material="sky"/>
          <geom type="box" size=".014 .13 .003" euler="0 10 0" mass=".04" material="sky"/>
          <geom type="cylinder" size=".02 .008" mass=".02" material="graphite"/></body>
      </body>
    </worldbody>
    <actuator><motor name="fan" joint="fan"/><position name="door" joint="door" kp="60" dampratio="1"/></actuator>`),
  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const robot = sim.body('robot'), fan = sim.joint('fan'), motor = sim.actuator('fan'), door = sim.actuator('door');
    const face = viz.face(robot, v(0, -0.052, 0), 0.05), zone = viz.zone('box', v(0.17, 0.1, BANDS[0].half), v(X, 0, BANDS[0].z));
    const lift = viz.arrow('force', { scale: 0.012, unit: 'N' }), power = new Flow(viz, POWER, BACK - 0.012), up = v(0, 0, 0), from = v(0, 0, 0);
    const cables = [0.22, 0.3].map((z) => ({ line: viz.line('electric', { width: 0.004 }), plug: v(0.2, BACK, z) })), end = v(0, 0, 0);
    const heatPlot = hud.plot({ label: 'MOSFET', unit: '°C', min: 0, max: 160, seconds: 10, lines: [{ label: 'Heat', color: 'danger' }], goal: [0, 100] });
    const amps = hud.gauge({ label: 'Motor current', unit: 'A', min: 0, max: 8, digits: 1, color: 'electric' });
    const pin = viz.label('', 'signal'), pinAt = v(-0.55, BACK, CHIP), degrees = viz.label('', 'danger'), caseAt = v(-0.17, BACK, 0.42);
    let held = hold(4), band = 0, current = 0, warmth: number = AIR, warned = false, share = 0;
    return {
      height: () => robot.pos.z,
      band: () => band,
      step(dt) {
        const gate = controls.gate.value ? controls.volts.value : 0, emf = KT * fan.vel;
        // The motor takes what it wants, unless the MOSFET is not open enough to let it through.
        const wish = Math.max(0, (CELL - emf) / (OHMS + OPEN_OHMS)), most = GAIN * Math.max(0, gate - THRESHOLD) ** 2;
        current = Math.min(wish, most);
        const across = wish <= most ? current * OPEN_OHMS : Math.max(0, CELL - emf - current * OHMS);
        warmth += (across * current * 4.3 - (warmth - AIR) / 6) * dt;
        motor.ctrl = KT * current - DRAG * fan.vel * Math.abs(fan.vel);
        up.z = LIFT * fan.vel * fan.vel;
        robot.push(up);
        door.ctrl = 0.055 * Math.min(1, most / 20);
        heatPlot.push(warmth);
        if (band === 2) return;
        if (warmth > 90 && !warned) { warned = true; tell('Half open: the MOSFET itself is turning power into heat!'); }
        if (warmth < 60) warned = false;
        if (warmth > HOT) fail('The MOSFET burned out. Half open, it works like a heater.');
      },
      progress() {
        if (band === 2) return 1;
        const { z, half } = BANDS[band];
        zone.fill = share = held(Math.abs(robot.pos.z - z) < half);
        if (share < 1) return (band + share * 0.95) / 2;
        viz.pop('Cool!', robot.pos, 'goal');
        sfx('ding');
        band++;
        held = hold(4);
        share = 0;
        if (band === 1) tell('Now lower, in a smaller band.');
        return band / 2;
      },
      frame() {
        const { pos } = robot, at = BANDS[Math.min(band, 1)];
        zone.pos.z = at.z;
        zone.object.scale.z = at.half / BANDS[0].half;
        zone.visible = band < 2;
        from.x = pos.x; from.y = -0.02; from.z = pos.z + 0.11;
        lift.set(from, up);
        end.x = pos.x - 0.07; end.y = 0.02; end.z = pos.z - 0.02;
        for (const { line, plug } of cables) { line.set(plug, end); end.z += 0.04; }
        power.run(current * 0.09, sim.time);
        amps.set(current);
        pin.text = controls.gate.value ? `Pin ${controls.volts.value.toFixed(1)} V, almost 0 A` : 'Pin 0 V';
        pin.at(pinAt, -0.12);
        degrees.number(warmth, '°C').at(caseAt, -0.15);
        viz.tint('tab', heat((warmth - AIR) / (HOT - AIR)), warmth > 80 ? 0.5 : 0);
        viz.tint('chip', controls.gate.value ? 0x1fae63 : 0x8d93a3, controls.gate.value ? 0.6 : 0);
        face.mood = band === 2 || share > 0.1 ? 'happy' : warmth > 90 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Half open, it glows. Let us open it fully.');
    yield s.hold('gate', 0.8);
    yield s.set('volts', 3.3, 0.8);
    s.say('Fully on is cool, fully off is cool. So: pulses.');
    for (let i = 0; i < BANDS.length; i++) {
      const { z } = BANDS[i], done = () => s.run.band() !== i;
      if (i === 1) s.say('Lower now, with the same trick.');
      while (!done()) {
        yield s.until(() => s.run.height() < z - 0.015 || done());
        yield s.hold('gate', () => s.run.height() > z + 0.02 || done());
      }
    }
  },
});
