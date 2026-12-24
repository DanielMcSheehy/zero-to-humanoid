import { bench, defineChallenge, heat, v } from '@kit';
import { battery, Flow, wire } from './l4-drive-circuit.ts';

const CELL = 12, OHMS = 0.5, OPEN_OHMS = 0.01; // volts, motor winding, MOSFET fully open
/**
 * Three MOSFETs. From `start` volts at the gate they begin to open, from `full` on they carry everything that this motor can ask for,
 * and above `most` the glass under the gate breaks. The last number is how fast they open, in amps per volt squared.
 */
const PARTS = {
  low: { start: 1, full: 2.5, most: 5, gain: 11 },
  middle: { start: 2.7, full: 4.5, most: 10, gain: 7.5 },
  high: { start: 5.5, full: 12, most: 20, gain: 0.6 },
} as const;
/** Pin voltages, and the only MOSFET that suits each. */
const PINS = { low: [2.8, 3, 3.3], middle: [6, 7, 8], high: [13, 15, 18] } as const;
type Part = keyof typeof PARTS;
const KT = 0.15, DRAG = 0.81 / 3600, LIFT = 18.8 / 3600; // N m per amp, N m and N per (rad/s)^2
const HOT = 150, AIR = 25, WARMS = 8; // degrees C, degrees per joule
const X = 0.42, BACK = 0.06; // x of the pole, y of the circuit
const HOME = 0.1, TOP = 0.67, REACH = 0.655; // height of the robot at rest, how far it can rise, and where it takes the egg
const TRAY = 0.2, HOOK = 0.842, SOFT = 0.4; // x of the tray next to the robot, height of the hook, m/s that an egg survives
const EGGS = [{ r: 0.026, tall: 0.034, kg: 0.1 }, { r: 0.03, tall: 0.038, kg: 0.15 }, { r: 0.026, tall: 0.034, kg: 0.1 }, { r: 0.034, tall: 0.044, kg: 0.2 }] as const;
const waits = (i: number) => [X + 0.1 + 0.1 * i, 0.22] as const, nest = (i: number) => [X + 0.02 + 0.09 * i, -0.2] as const; // where the eggs wait, and where they end
// An N-channel MOSFET sits behind the motor, on the minus side: there the pin works against 0 V.
const POWER = [[-0.55, 0.24], [-0.55, 0.1], [0.2, 0.1], [0.2, 0.42], [-0.55, 0.42], [-0.55, 0.24]] as const;
const CHIP = 0.64;
const GATE = [[-0.45, CHIP], [-0.17, CHIP], [-0.17, 0.52]] as const;

export default defineChallenge({
  hook: 'Every chip has another pin voltage. Which MOSFET does it open?',
  goal: 'Fit the MOSFET that suits the pin. Then fly up and land 4 eggs softly.',
  why: 'Robots switch motors with MOSFETs thousands of times a second: fully on or fully off stays cool, halfway burns.',
  hints: ['The battery does not matter for the gate. Look at the volts of the pin.', 'Left number: fully open from here. Right number: above it, the gate breaks.', 'Fully on to fly up. On the way down, tap quickly to sink slowly.'],
  simplified: 'Circuit, heat and air push are a small model, and heat comes fast. The little door is a picture: a real gate opens with an electric field.',
  camera: { from: [-0.1, -2.05, 0.8], look: [-0.1, 0, 0.5] },
  mat: { size: [1.6, 0.8] },
  controls: {
    gate: { type: 'hold', label: 'Pin on', key: 'Space' },
    part: { type: 'choice', label: 'MOSFET for a gate of', options: { low: '2.5 to 5 V', middle: '4.5 to 10 V', high: '12 to 20 V' }, value: 'low' },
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
      <geom type="capsule" size=".007" fromto="${X} .07 .95 ${X + TRAY} 0 .95" material="steel"/>
      <geom type="capsule" size=".005" fromto="${X + TRAY} 0 .95 ${X + TRAY} 0 ${HOOK + 0.012}" material="steel"/>
      <geom type="cylinder" size=".016 .006" pos="${X + TRAY} 0 ${HOOK + 0.006}" material="rubber"/>
      <geom type="box" size=".18 .055 .006" pos="${X + 0.155} -.2 .006" material="wood"/>
      ${EGGS.map(({ r, tall, kg }, i) => `<body name="egg${i}" pos="${i ? `${waits(i).join(' ')} ${tall}` : `${X + TRAY} 0 ${HOOK - tall}`}"><freejoint/>
        <geom type="ellipsoid" size="${r} ${r} ${tall}" mass="${kg}" material="card"/></body>`).join('')}
      <body name="robot" pos="${X} 0 ${HOME}">
        <joint name="rise" type="slide" axis="0 0 1" range="0 ${TOP}" damping="20"/>
        <geom type="box" size=".07 .05 .045" mass=".6" material="shell"/>
        <geom type="box" size=".02 .02 .02" pos="0 .06 0" mass=".05" material="graphite"/>
        <geom type="cylinder" size=".016 .025" pos="0 0 .065" mass=".05" material="graphite"/>
        <geom type="capsule" size=".006" fromto=".06 0 -.02 ${TRAY} 0 -.02" mass=".01" material="steel"/>
        <geom type="cylinder" size=".034 .004" pos="${TRAY} 0 -.014" mass=".01" material="mint"/>
        <body name="fan" pos="0 0 .095"><joint name="fan" axis="0 0 1" armature=".0096"/>
          <geom type="box" size=".13 .014 .003" euler="10 0 0" mass=".04" material="sky"/>
          <geom type="box" size=".014 .13 .003" euler="0 10 0" mass=".04" material="sky"/>
          <geom type="cylinder" size=".02 .008" mass=".02" material="graphite"/></body>
      </body>
    </worldbody>
    <equality>${EGGS.map((_, i) => `<weld name="rest${i}" body1="world" body2="egg${i}"/><weld name="hold${i}" body1="robot" body2="egg${i}" active="false"/>`).join('')}</equality>
    <actuator><motor name="fan" joint="fan"/><position name="door" joint="door" kp="60" dampratio="1"/></actuator>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    // Every kind of pin once, and one of them twice.
    const kinds: Part[] = ['low', 'middle', 'high', rng.pick(['low', 'middle', 'high'] as const)];
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    const pins = kinds.map((kind) => rng.pick(PINS[kind]));
    const robot = sim.body('robot'), rise = sim.joint('rise'), fan = sim.joint('fan'), motor = sim.actuator('fan'), door = sim.actuator('door');
    const face = viz.face(robot, v(0, -0.052, 0), 0.05), zone = viz.zone('box', v(0.05, 0.05, 0.06), v(X + TRAY, 0, 0));
    const eggs = EGGS.map(({ tall }, i) => ({ tall, body: sim.body(`egg${i}`), rest: sim.equality(`rest${i}`), hold: sim.equality(`hold${i}`) })), spot = v(0, 0, 0);
    const lift = viz.arrow('force', { scale: 0.012, unit: 'N' }), power = new Flow(viz, POWER, BACK - 0.012), up = v(0, 0, 0), from = v(0, 0, 0);
    viz.label('12 V', 'electric').at(v(-0.55, BACK, 0.25), -0.13).visible = true;
    const cables = [0.22, 0.3].map((z) => ({ line: viz.line('electric', { width: 0.004 }), plug: v(0.2, BACK, z) })), end = v(0, 0, 0);
    const heating = hud.gauge({ label: 'MOSFET', unit: '°C', min: 0, max: 160, color: 'danger', goal: [0, 100] });
    const sinking = hud.gauge({ label: 'Speed down', unit: 'm/s', min: 0, max: 0.7, digits: 2, color: 'velocity', goal: [0, SOFT] });
    const pin = viz.label('', 'signal'), pinAt = v(-0.55, BACK, CHIP), degrees = viz.label('', 'danger'), window = viz.label('', 'signal'), caseAt = v(-0.17, BACK, 0.42);
    let turn = 0, carrying = false, cracked = 0, down = 0, current = 0, across: number = CELL, warmth: number = AIR, shut = 0, pause = 0;
    const top = { I: 0, V: 0, least: 0, most: 0 }; // for the line after a win: the most current through an open MOSFET, the lowest and the highest pin
    /** Puts an egg somewhere and keeps it there. */
    const put = ({ body, rest, hold }: (typeof eggs)[number], x: number, y: number, z: number) => {
      rest.active = hold.active = false;
      body.place(spot.set(x, y, z));
      rest.active = true;
    };
    return {
      height: () => rise.pos,
      down: () => down,
      carrying: () => carrying,
      turn: () => turn,
      kind: () => kinds[Math.min(turn, kinds.length - 1)],
      pin: () => pins[Math.min(turn, pins.length - 1)],
      step(dt) {
        // After a landing the pin rests until the player has let go of it: the last tap must not reach the next MOSFET.
        if (pause > 0) pause = Math.max(controls.gate.value ? 0.3 : 0, pause - dt);
        const part = PARTS[controls.part.value], volts = pins[Math.min(turn, pins.length - 1)], live = controls.gate.value && pause <= 0, gate = live ? volts : 0, emf = KT * fan.vel;
        // The motor takes what it wants, unless the MOSFET is not open enough to let it through.
        const wish = Math.max(0, (CELL - emf) / (OHMS + OPEN_OHMS)), most = part.gain * Math.max(0, gate - part.start) ** 2;
        current = Math.min(wish, most);
        across = wish <= most ? current * OPEN_OHMS : Math.max(0, CELL - emf - current * OHMS);
        warmth += (across * current * WARMS - (warmth - AIR) / 6) * dt;
        if (wish <= most && current > top.I) Object.assign(top, { I: current, V: across });
        motor.ctrl = KT * current - DRAG * fan.vel * Math.abs(fan.vel);
        up.z = LIFT * fan.vel * fan.vel;
        robot.push(up);
        door.ctrl = 0.055 * Math.min(1, most / 20);
        down = Math.max(0, -rise.vel);
        cracked = Math.max(0, cracked - dt);
        if (turn === eggs.length) return;
        controls.part.enabled = !live && !carrying && rise.pos < 0.02;
        if (gate > part.most) {
          viz.puff(caseAt, undefined, { count: 20, spread: 0.5 });
          sfx('pop');
          return fail(`${volts} V broke the glass under the gate. It stands ${part.most} V at most.`);
        }
        shut = gate > 0 && most < 1 ? shut + dt : 0;
        if (shut > 0.8) return fail(`${volts} V hardly opens this gate: it wants ${part.full} V. The battery cannot help.`);
        if (warmth > HOT) return fail(`Burnt: ${volts} V opened it only halfway. This gate wants ${part.full} V.`);
        const egg = eggs[turn], { pos } = robot;
        if (!carrying) {
          if (rise.pos < REACH) return;
          carrying = true;
          egg.rest.active = false;
          egg.body.place(spot.set(X + TRAY, 0, pos.z - 0.01 + egg.tall));
          egg.hold.active = true;
          sfx('pop');
          if (turn === 0) tell('Got it. Now down, but softly: tap, tap.');
        } else if (rise.pos < 0.006) {
          carrying = false;
          if (down > SOFT) {
            cracked = 1.5;
            viz.puff(egg.body.pos, undefined, { count: 14, size: 0.03, spread: 0.5 });
            viz.pop('Crack!', egg.body.pos, 'danger');
            sfx('thud');
            tell(`It hit the ground at ${down.toFixed(2)} m/s. Tap on the way down to slow the fall.`);
            put(egg, X + TRAY, 0, HOOK - egg.tall);
            return;
          }
          viz.pop('Safe!', egg.body.pos, 'goal');
          sfx('ding');
          put(egg, ...nest(turn), 0.012 + egg.tall);
          top.least = Math.min(top.least || volts, volts);
          top.most = Math.max(top.most, volts);
          if (++turn === eggs.length) return;
          pause = 1;
          tell('Another chip. Look at its pin.');
          put(eggs[turn], X + TRAY, 0, HOOK - eggs[turn].tall);
        }
      },
      progress: () => (turn + (carrying ? 0.5 : 0)) / eggs.length,
      live(n) {
        n.G = controls.gate.value && pause <= 0 ? 1 : 0;
        n.pin = pins[Math.min(turn, pins.length - 1)];
        n.over = turn === eggs.length ? 1 : 0;
        n.I = current;
        n.V = across;
        n.P = across * current;
        n.I_top = top.I;
        n.V_top = top.V;
        n.P_top = top.V * top.I;
        n.least = top.least;
        n.most = top.most;
      },
      frame() {
        const { pos } = robot;
        zone.pos.z = carrying ? HOME + 0.03 : HOOK - 0.04;
        zone.visible = turn < eggs.length;
        sinking.set(down);
        from.x = pos.x; from.y = -0.02; from.z = pos.z + 0.11;
        lift.set(from, up);
        end.x = pos.x - 0.07; end.y = 0.02; end.z = pos.z - 0.02;
        for (const { line, plug } of cables) { line.set(plug, end); end.z += 0.04; }
        power.run(current * 0.09, sim.time);
        heating.set(warmth);
        const volts = pins[Math.min(turn, pins.length - 1)], { full, most } = PARTS[controls.part.value];
        pin.text = `Pin ${volts} V${controls.gate.value && pause <= 0 ? ', almost 0 A' : ''}`;
        window.text = `Gate ${full} to ${most} V`;
        window.at(caseAt, 0.15);
        pin.at(pinAt, 0.12);
        degrees.number(warmth, '°C').at(caseAt, -0.15);
        viz.tint('tab', heat((warmth - AIR) / (HOT - AIR)), warmth > 80 ? 0.5 : 0);
        viz.tint('chip', controls.gate.value && pause <= 0 ? 0x1fae63 : 0x8d93a3, controls.gate.value && pause <= 0 ? 0.6 : 0);
        face.mood = cracked > 0 ? 'dizzy' : warmth > 90 ? 'worried' : carrying || turn === eggs.length ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { height, down, carrying, turn } = s.run;
    for (let i = 0; i < EGGS.length; i++) {
      const { full, most } = PARTS[s.run.kind()];
      s.say(`The pin gives ${s.run.pin()} V. This gate opens fully from ${full} V and stands ${most} V.`);
      yield s.wait(0.6);
      yield s.set('part', s.run.kind());
      yield s.wait(0.8);
      yield s.hold('gate', carrying);
      if (i === 0) s.say('Fully on is cool, fully off too. Quick pulses in between make it sink slowly.');
      yield s.until(() => height() < 0.3);
      while (carrying()) {
        yield s.until(() => down() > 0.18 || !carrying());
        if (carrying()) yield s.hold('gate', () => down() < 0.08 || !carrying());
      }
      yield s.until(() => turn() > i, 1);
      yield s.wait(0.8);
    }
  },
});
