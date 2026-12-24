import { bench, defineChallenge, heat, v } from '@kit';
import { battery, Flow, wire } from './l4-drive-circuit.ts';

const CELL = 12, OHMS = 0.5, OPEN_OHMS = 0.01; // volts, motor winding, MOSFET fully open
const THRESHOLD = 1.4, GAIN = 8; // gate volts where it starts to open, amps per volt squared
const KT = 0.15, DRAG = 0.81 / 3600, LIFT = 18.8 / 3600; // N m per amp, N m and N per (rad/s)^2
const HOT = 150, AIR = 25, WARMS = 8, SWAP = 2.5; // degrees C, degrees per joule, seconds to fit a new MOSFET
const X = 0.42, BACK = 0.06; // x of the pole, y of the circuit
const HOME = 0.1, TOP = 0.67, REACH = 0.655; // height of the robot at rest, how far it can rise, and where it takes the egg
const TRAY = 0.2, HOOK = 0.842, SOFT = 0.27; // x of the tray next to the robot, height of the hook, m/s that an egg survives
const EGGS = [{ r: 0.028, tall: 0.036, kg: 0.08 }, { r: 0.036, tall: 0.046, kg: 0.8 }, { r: 0.031, tall: 0.04, kg: 0.25 }] as const;
const waits = (i: number) => [X + 0.18 + 0.1 * i, 0.2] as const, nest = (i: number) => [X + 0.04 + 0.11 * i, -0.2] as const; // where the eggs wait, and where they end
// An N-channel MOSFET sits behind the motor, on the minus side: there 3.3 V is enough to open it.
const POWER = [[-0.55, 0.24], [-0.55, 0.1], [0.2, 0.1], [0.2, 0.42], [-0.55, 0.42], [-0.55, 0.24]] as const;
const CHIP = 0.64;
const GATE = [[-0.45, CHIP], [-0.17, CHIP], [-0.17, 0.52]] as const;

export default defineChallenge({
  hook: 'A chip pin gives 3.3 V and almost no current. The fan wants 5 A.',
  goal: 'Fly up for 3 eggs and land each one softly. Do not cook the MOSFET.',
  why: 'Robots switch motors with MOSFETs thousands of times a second: fully on or fully off stays cool, halfway burns.',
  hints: ['A half-open MOSFET carries current and voltage at once. That makes heat.', 'Set the pin to 3.3 V: fully open, it stays cool even at 5 A.', 'On the way down, tap quickly to sink slowly. The big egg needs longer taps.'],
  simplified: 'Circuit, heat and air push are a small model. The little door is a picture: a real gate opens with an electric field.',
  camera: { from: [-0.1, -2.05, 0.8], look: [-0.1, 0, 0.5] },
  mat: { size: [1.6, 0.8] },
  controls: {
    gate: { type: 'hold', label: 'Pin on', key: 'Space' },
    volts: { type: 'slider', label: 'Pin voltage', min: 0, max: 3.3, value: 2, step: 0.05, unit: 'V', keys: ['ArrowLeft', 'ArrowRight'] },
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
      <geom type="box" size=".17 .055 .006" pos="${X + 0.15} -.2 .006" material="wood"/>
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
  start({ sim, controls, viz, hud, tell, sfx }) {
    const robot = sim.body('robot'), rise = sim.joint('rise'), fan = sim.joint('fan'), motor = sim.actuator('fan'), door = sim.actuator('door');
    const face = viz.face(robot, v(0, -0.052, 0), 0.05), zone = viz.zone('box', v(0.05, 0.05, 0.06), v(X + TRAY, 0, 0));
    const eggs = EGGS.map(({ tall }, i) => ({ tall, body: sim.body(`egg${i}`), rest: sim.equality(`rest${i}`), hold: sim.equality(`hold${i}`) })), spot = v(0, 0, 0);
    const lift = viz.arrow('force', { scale: 0.012, unit: 'N' }), power = new Flow(viz, POWER, BACK - 0.012), up = v(0, 0, 0), from = v(0, 0, 0);
    const cables = [0.22, 0.3].map((z) => ({ line: viz.line('electric', { width: 0.004 }), plug: v(0.2, BACK, z) })), end = v(0, 0, 0);
    const heating = hud.gauge({ label: 'MOSFET', unit: '°C', min: 0, max: 160, color: 'danger', goal: [0, 100] });
    const sinking = hud.gauge({ label: 'Speed down', unit: 'm/s', min: 0, max: 0.7, digits: 2, color: 'velocity', goal: [0, SOFT] });
    const pin = viz.label('', 'signal'), pinAt = v(-0.55, BACK, CHIP), degrees = viz.label('', 'danger'), caseAt = v(-0.17, BACK, 0.42);
    let turn = 0, carrying = false, cracked = 0, down = 0, current = 0, across: number = CELL, warmth: number = AIR, warned = false, swap = 0;
    const climb = { I: 0, V: 0, warmest: AIR as number }; // through the open MOSFET at the end of a climb, for the line after a win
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
      step(dt) {
        swap = Math.max(0, swap - dt);
        const gate = controls.gate.value && swap === 0 ? controls.volts.value : 0, emf = KT * fan.vel;
        // The motor takes what it wants, unless the MOSFET is not open enough to let it through.
        const wish = Math.max(0, (CELL - emf) / (OHMS + OPEN_OHMS)), most = GAIN * Math.max(0, gate - THRESHOLD) ** 2;
        current = Math.min(wish, most);
        across = wish <= most ? current * OPEN_OHMS : Math.max(0, CELL - emf - current * OHMS);
        warmth += (across * current * WARMS - (warmth - AIR) / 6) * dt;
        // Not the start: a fan that stands still draws several times its normal current.
        if (!carrying && rise.pos > REACH / 2 && current > 0 && wish <= most) Object.assign(climb, { I: current, V: across });
        climb.warmest = Math.max(climb.warmest, warmth);
        motor.ctrl = KT * current - DRAG * fan.vel * Math.abs(fan.vel);
        up.z = LIFT * fan.vel * fan.vel;
        robot.push(up);
        door.ctrl = 0.055 * Math.min(1, most / 20);
        down = Math.max(0, -rise.vel);
        cracked = Math.max(0, cracked - dt);
        if (turn === eggs.length) return;
        if (warmth > 90 && !warned) { warned = true; tell('Half open: the MOSFET itself is turning power into heat!'); }
        if (warmth < 60) warned = false, swap = 0;
        const egg = eggs[turn], { pos } = robot;
        if (warmth > HOT) {
          // A burnt MOSFET costs a few seconds, and the egg that was on the way.
          swap = SWAP;
          warmth = AIR;
          viz.puff(caseAt, undefined, { count: 24, spread: 0.6 });
          sfx('pop');
          tell('Burnt! Half open, it works like a heater. Here is a new one.');
          if (carrying) put(egg, X + TRAY, 0, HOOK - egg.tall);
          carrying = false;
        }
        if (!carrying) {
          if (rise.pos < REACH) return;
          carrying = true;
          egg.rest.active = false;
          egg.body.place(spot.set(X + TRAY, 0, pos.z - 0.01 + egg.tall));
          egg.hold.active = true;
          sfx('pop');
          tell(['Got it. Now down, but softly.', 'This one is heavy: it wants to fall faster.', 'Another weight, another rhythm.'][turn]);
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
          if (++turn < eggs.length) put(eggs[turn], X + TRAY, 0, HOOK - eggs[turn].tall);
        }
      },
      progress: () => (turn + (carrying ? 0.5 : 0)) / eggs.length,
      live(n) {
        n.G = controls.gate.value && swap === 0 ? controls.volts.value : 0;
        n.I = current;
        n.V = across;
        n.P = across * current;
        n.I_climb = climb.I;
        n.V_climb = climb.V;
        n.P_climb = climb.V * climb.I;
        n.warmest = climb.warmest;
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
        pin.text = controls.gate.value ? `Pin ${controls.volts.value.toFixed(1)} V, almost 0 A` : 'Pin 0 V';
        pin.at(pinAt, 0.12);
        degrees.number(warmth, '°C').at(caseAt, -0.15);
        viz.tint('tab', heat((warmth - AIR) / (HOT - AIR)), warmth > 80 ? 0.5 : 0);
        viz.tint('chip', controls.gate.value ? 0x1fae63 : 0x8d93a3, controls.gate.value ? 0.6 : 0);
        face.mood = cracked > 0 || swap > 0 ? 'dizzy' : warmth > 90 ? 'worried' : carrying || turn === eggs.length ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { height, down, carrying, turn } = s.run;
    s.say('Half open, it glows. Let us open it fully.');
    yield s.hold('gate', 0.8);
    yield s.set('volts', 3.3, 0.8);
    for (let i = 0; i < EGGS.length; i++) {
      s.say(i === 0 ? 'Fully on is cool, even with 5 A.' : i === 1 ? 'The big egg pulls harder: longer pulses.' : 'A lighter one again: shorter pulses.');
      yield s.hold('gate', carrying);
      if (i === 0) s.say('Fully off is cool too. Quick pulses in between make it sink slowly.');
      yield s.until(() => height() < 0.3);
      while (carrying()) {
        yield s.until(() => down() > 0.18 || !carrying());
        if (carrying()) yield s.hold('gate', () => down() < 0.08 || !carrying());
      }
      yield s.until(() => turn() > i, 1);
      yield s.wait(0.5);
    }
  },
});
