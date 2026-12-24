import { Vector3 } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { ART, Flow, Tank, wire } from './l4-power-parts.ts';
import type { Path } from './l4-power-parts.ts';

const BATTERY = 48, COIL = 3.5, CAP = 0.16; // volts, henries, farads: about 100,000 times slower than a real one
const LOAD = 4, RESISTOR = 12, MELT = 2.6; // ohms, ohms, seconds that the resistor survives
const GRIP = 10, SPRING = 150; // the lift motor in N/A, and the spring that it pulls against in N/m
const FLOORS = [12, 30], SLACK = 3; // volts
const LIFT_X = 0.52, LOW = 0.13, METRES = GRIP / LOAD / SPRING; // platform per volt
const OPEN = 35 * Math.PI / 180;
// The circuit stands behind the bench: battery, switch, coil, tank, lift.
const Y = 0.1, RAIL = 0.52, GND = 0.06, BAT = -0.68, SWITCH = -0.5, NODE = -0.32, TANK = 0.1, ARCH = 0.76;
const feed: Path = [[BAT, Y, 0.34], [BAT, Y, RAIL], [SWITCH, Y, RAIL]];
const coilPath: Path = [[NODE, Y, RAIL], [TANK, Y, RAIL]];
const diodePath: Path = [[NODE, Y, GND], [NODE, Y, RAIL]];
const out: Path = [[TANK, Y, RAIL], [0.28, Y, RAIL], [0.28, Y, 0.92], [LIFT_X, Y, 0.92]];
const back: Path = [[LIFT_X, Y, GND], [TANK, Y, GND], [NODE, Y, GND]];
const home: Path = [[NODE, Y, GND], [BAT, Y, GND]];
const lazy: Path = [[BAT, Y, RAIL], [BAT, Y, ARCH], [TANK, Y, ARCH], [TANK, Y, RAIL]];

export default defineChallenge({
  hook: 'The battery has 48 volts. The robot wants 12.',
  goal: 'Tap the switch in a rhythm that keeps the robot in the green zone, twice.',
  why: 'A buck converter does this 100,000 times a second. 48 V becomes 12 V, and almost nothing turns into heat.',
  hints: ['The resistor looks easy. Watch it get hot.', 'Switch on: the coil fills. Off: the coil keeps the current going.', 'For 12 V be on a quarter of the time: short taps. For 30 V hold longer.'],
  simplified: 'The circuit is a small model, slowed down about 100,000 times. The switch, the lift and its spring are MuJoCo.',
  camera: { from: [0, -2.35, 0.95], look: [0, 0, 0.47] },
  mat: { size: [1.7, 0.9] },
  controls: {
    resistor: { type: 'hold', label: 'Resistor', key: 'KeyF' },
    on: { type: 'hold', label: 'Switch', key: 'Space' },
  },
  mjcf: bench(`${ART}
    <worldbody>
      ${[feed, coilPath, diodePath, out, back, home, lazy].map((path) => wire(path)).join('')}
      <geom class="art" type="box" size=".07 .06 .13" pos="${BAT} ${Y} .2" material="graphite"/><geom class="art" type="box" size=".072 .062 .03" pos="${BAT} ${Y} .3" material="brass"/>
      <geom class="art" type="cylinder" size=".018 .02" pos="${SWITCH} ${Y} ${RAIL}" euler="90 0 0" material="brass"/>
      <geom class="art" type="cylinder" size=".018 .02" pos="${NODE} ${Y} ${RAIL}" euler="90 0 0" material="brass"/>
      <body name="lever" pos="${SWITCH} ${Y - 0.03} ${RAIL}">
        <joint name="lever" axis="0 -1 0" range="0 60" limited="true" armature=".002"/>
        <geom class="art" type="box" size="${(NODE - SWITCH) / 2} .012 .01" pos="${(NODE - SWITCH) / 2} 0 0" mass=".05" material="player"/>
        <geom class="art" type="sphere" size=".022" pos="${NODE - SWITCH} -.02 .01" material="player"/>
      </body>
      <geom class="art" type="cylinder" size=".035 .03" pos="${NODE} ${Y} .28" material="graphite"/><geom class="art" type="cylinder" size=".036 .006" pos="${NODE} ${Y} .3" material="shell"/>
      <geom name="resistor" class="art" type="capsule" size=".035 .1" pos="-.28 ${Y} ${ARCH}" euler="0 90 0" material="stone"/>
      <geom class="art" type="cylinder" size=".05 .11" pos="${TANK} ${Y} .3" material="glass"/>
      <geom class="art" type="cylinder" size=".006 .06" pos="${TANK} ${Y} .46" material="brass"/><geom class="art" type="cylinder" size=".006 .06" pos="${TANK} ${Y} .13" material="brass"/>
      <geom class="art" type="box" size=".012 .02 .49" pos="${LIFT_X - 0.15} ${Y + 0.05} .49" material="shell"/><geom class="art" type="box" size=".012 .02 .49" pos="${LIFT_X + 0.15} ${Y + 0.05} .49" material="shell"/>
      <geom class="art" type="cylinder" size=".05 .05" pos="${LIFT_X} ${Y} .94" euler="90 0 0" material="steel"/>
      <geom class="art" type="box" size=".17 .07 .015" pos="${LIFT_X} ${Y} .015" material="graphite"/>
      <site name="reel" pos="${LIFT_X} 0 .94"/><site name="base" pos="${LIFT_X} .02 .03"/>
      <body name="robot" pos="${LIFT_X} 0 ${LOW}" gravcomp="1">
        <joint name="height" type="slide" axis="0 0 1" stiffness="${SPRING}" damping="12" range="0 .75" limited="true"/>
        <geom class="art" type="box" size=".13 .06 .01" pos="0 0 -.055" mass=".5" material="wood"/>
        <geom class="art" type="box" size=".06 .05 .045" mass="1.2" material="shell"/>
        <geom class="art" type="capsule" size=".014 .03" pos="-.075 0 -.005" material="sky"/><geom class="art" type="capsule" size=".014 .03" pos=".075 0 -.005" material="sky"/>
        <site name="hook" pos="0 0 .045"/><site name="under" pos="0 .02 -.06"/>
      </body>
    </worldbody>
    <tendon><spatial width=".004" material="graphite"><site site="reel"/><site site="hook"/></spatial></tendon>
    <actuator><position name="lever" joint="lever" kp="40" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const { resistor, on } = controls;
    const lever = sim.joint('lever'), arm = sim.actuator('lever'), height = sim.joint('height'), robot = sim.body('robot');
    const base = sim.site('base'), under = sim.site('under');
    lever.pos = arm.ctrl = OPEN;
    const face = viz.face(robot, v(0, -0.052, 0.005), 0.05), tank = new Tank(viz, TANK, Y, 0.2, 0.042, 0.2);
    const zone = viz.zone('box', v(0.12, 0.08, SLACK * METRES + 0.035), v(LIFT_X, 0, LOW + FLOORS[0] * METRES));
    const target = viz.label('12 V', 'goal'), sign = new Vector3(), coil = viz.spring('steel', { radius: 0.045, turns: 9 }), spring = viz.spring('steel', { radius: 0.04, turns: 7 });
    coil.set(v(-0.22, Y, RAIL), v(0, Y, RAIL));
    const flows = { feed: new Flow(viz, feed), coil: new Flow(viz, coilPath), diode: new Flow(viz, diodePath), out: new Flow(viz, out), back: new Flow(viz, back), home: new Flow(viz, home), lazy: new Flow(viz, lazy) };
    const all = Object.values(flows);
    const plot = hud.plot({ label: 'Volts', unit: 'V', min: 0, max: 52, seconds: 6, lines: [{ label: 'After the switch', color: 'player' }, { label: 'At the robot', color: 'electric' }] });
    const waste = hud.gauge({ label: 'Lost as heat', unit: 'W', min: 0, max: 120, color: 'danger' }), share = hud.gauge({ label: 'Switch is on', unit: '%', min: 0, max: 100, color: 'player' });
    const steady = hold(4), burnt = v(-0.28, Y - 0.05, ARCH + 0.02), up = v(0, 0, 0.6), smoke = { count: 10, size: 0.045, spread: 0.3 };
    let told = 0, kept = 0, volts = 0, amps = 0, warm = 0, melted = false, floor = 0, duty = 0, lost = 0, closed = false;
    // For the lesson: the share of one tap and the pause after it, and what the switch did while each floor was held.
    let tap = 0, pause = 0, rhythm = 0, wasted = 0;
    const held = { on: 0, time: 0, heat: 0 }, floors = [0, 0];
    return {
      volts: () => volts,
      amps: () => amps,
      floor: () => floor,
      melted: () => melted,
      step(dt) {
        arm.ctrl = on.value ? 0 : OPEN;
        const before = closed;
        closed = lever.pos < OPEN / 2; // halfway, so that it closes and opens equally late: the share of time is the one of the finger
        if (closed && !before) {
          sfx('tap', 0.4);
          if (tap > 0) rhythm = tap / (tap + pause);
          tap = pause = 0;
        }
        if (closed) tap += dt;
        else pause += dt;
        // The coil: its current cannot jump. With the switch open it comes through the diode instead.
        const node = closed ? BATTERY : amps > 0 ? 0 : volts;
        amps = Math.max(0, amps + ((node - volts) / COIL) * dt);
        const extra = resistor.value && !melted ? (BATTERY - volts) / RESISTOR : 0;
        const motor = (volts - GRIP * height.vel) / LOAD;
        volts = Math.max(0, volts + ((amps + extra - motor) / CAP) * dt);
        height.push(GRIP * motor);

        const watts = extra * extra * RESISTOR;
        lost += (watts + (closed ? 0.02 * amps * amps : 0.5 * amps) - lost) * 5 * dt;
        warm = Math.max(0, warm + (watts / 108 / MELT - 0.12 * warm) * dt);
        if (warm > 0.8 && !melted) {
          melted = true;
          resistor.enabled = false;
          viz.puff(burnt, up, smoke);
          sfx('pop');
          tell('Melted: it turned 108 W into heat to give the robot 36 W.');
        }
        told = Math.max(0, told - dt);
        if (told === 0 && floor < FLOORS.length && volts > FLOORS[floor] + 2 * SLACK) {
          told = 6;
          tell('Too long: the coil is full and pushes on after you let go. Tap short and often.');
        }
        duty += ((closed ? 1 : 0) - duty) * 0.7 * dt;
        plot.push(node, volts);
        if (kept === 0) held.on = held.time = held.heat = 0;
        held.on += closed ? dt : 0;
        held.time += dt;
        held.heat += lost * dt;
        const speed = 0.045 * dt, through = closed ? amps : 0;
        flows.feed.move(through * speed);
        flows.coil.move(amps * speed);
        flows.diode.move((amps - through) * speed);
        flows.out.move(motor * speed);
        flows.back.move(motor * speed);
        flows.home.move((through + extra) * speed);
        flows.lazy.move(extra * speed);
        if (kept >= 1 && floor < FLOORS.length) {
          floors[floor] = held.on / held.time;
          wasted = held.heat / held.time;
          floor++;
          sfx('ding');
          viz.pop(`${FLOORS[floor - 1]} V!`, robot.pos, 'goal');
          kept = 0;
          if (floor < FLOORS.length) {
            zone.pos.z = LOW + FLOORS[floor] * METRES;
            target.text = `${FLOORS[floor]} V`;
            tell('Same battery, other voltage: only the rhythm changes.');
          }
        }
      },
      live(n) {
        // A tap or a pause that already lasts longer than the last round counts at once.
        const now = tap + pause, share = now > 1.5 ? tap / now : rhythm;
        n.D = share;
        n.V_in = BATTERY;
        n.V_mix = share * BATTERY;
        n.volts = volts;
        n.next = FLOORS[floor] ?? 0;
        n.first = floors[0];
        n.second = floors[1];
        n.heat = wasted;
      },
      progress() {
        if (floor === FLOORS.length) return 1;
        // The resistor may hold the zone for a moment, but it does not count.
        zone.fill = kept = steady(!resistor.value && Math.abs(volts - FLOORS[floor]) < SLACK && duty > 0.05);
        return (floor + 0.99 * kept) / FLOORS.length;
      },
      frame() {
        for (const flow of all) flow.draw();
        tank.set(volts / BATTERY);
        spring.set(base.pos, under.pos);
        target.at(sign.set(LIFT_X, -0.06, zone.pos.z), -0.13);
        target.visible = floor < FLOORS.length;
        viz.tint('resistor', melted ? 0x23283a : warm > 0.03 ? heat(0.4 + 0.7 * warm) : 0x8d93a3, melted ? 0 : Math.min(1, 1.2 * warm));
        waste.set(lost);
        share.set(duty * 100);
        face.mood = floor === FLOORS.length || kept > 0 ? 'happy' : volts > 40 ? 'dizzy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { volts, amps, floor, melted } = s.run;
    s.say('A resistor gives 12 V too, but it wastes most of the power.');
    yield s.hold('resistor', melted);
    yield s.wait(1.5);
    for (const [turn, text] of ['Short taps: the coil smooths them into 12 V.', 'Longer taps, more volts. The switch stays cool.'].entries()) {
      s.say(text);
      const goal = FLOORS[turn];
      while (floor() === turn) {
        // Close when the coil runs low, open when it carries enough for the robot.
        yield s.until(() => floor() > turn || amps() + (volts() - goal) * 0.4 < goal / LOAD - 0.6);
        if (floor() === turn) yield s.hold('on', () => amps() + (volts() - goal) * 0.4 > goal / LOAD + 0.6);
      }
    }
    yield s.wait(0.5);
  },
});
