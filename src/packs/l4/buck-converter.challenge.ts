import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { ART, Flow, Tank, wire } from './l4-power-parts.ts';
import type { Path } from './l4-power-parts.ts';

const COIL = 3.5, CAP = 0.16, PERIOD = 0.6; // henries, farads, seconds: about 100,000 times slower than a real one
const LOAD = 4; // ohms
const GRIP = 10, SPRING = 150; // the lift motor in N/A, and the spring that it pulls against in N/m
/** What the lift may want from each battery, in volts: a small, a middle and a big share. Every battery and every share comes once. */
const ORDERS = [
  { battery: 48, wants: [[10, 12, 15], [22, 24, 26], [34, 36, 38]] },
  { battery: 36, wants: [[8, 9, 12], [17, 18, 20], [25, 27, 28]] },
  { battery: 24, wants: [[5, 6, 7], [11, 12, 13], [17, 18, 19]] },
] as const;
const SLACK = 3, SETTLE = 4.5, PATIENCE = 9; // volts, and seconds: until the lift has calmed down, and until it is too late
const LIFT_X = 0.52, LOW = 0.13, METRES = GRIP / LOAD / SPRING; // platform per volt
const OPEN = 35 * Math.PI / 180;
// The circuit stands behind the bench: battery, switch, coil, tank, lift.
const Y = 0.1, RAIL = 0.52, GND = 0.06, BAT = -0.68, SWITCH = -0.5, NODE = -0.32, TANK = 0.1;
const feed: Path = [[BAT, Y, 0.34], [BAT, Y, RAIL], [SWITCH, Y, RAIL]];
const coilPath: Path = [[NODE, Y, RAIL], [TANK, Y, RAIL]];
const diodePath: Path = [[NODE, Y, GND], [NODE, Y, RAIL]];
const out: Path = [[TANK, Y, RAIL], [0.28, Y, RAIL], [0.28, Y, 0.92], [LIFT_X, Y, 0.92]];
const back: Path = [[LIFT_X, Y, GND], [TANK, Y, GND], [NODE, Y, GND]];
const home: Path = [[NODE, Y, GND], [BAT, Y, GND]];

export default defineChallenge({
  hook: 'Three batteries, and a lift that wants fewer volts than they have.',
  goal: 'Set how much of the time the switch is on, then run. Hit the zone three times.',
  why: 'A buck converter does this 100,000 times a second. 48 V becomes 12 V, and almost nothing turns into heat.',
  hints: ['Read two numbers: what the battery has, and what the lift wants.', 'On half of the time gives half of the volts.', 'Share = what the lift wants, divided by what the battery has.'],
  simplified: 'The circuit is a small model, slowed down about 100,000 times. The switch, the lift and its spring are MuJoCo.',
  camera: { from: [0, -2.35, 0.95], look: [0, 0, 0.47] },
  mat: { size: [1.7, 0.9] },
  controls: {
    share: { type: 'slider', label: 'Switch is on', min: 5, max: 95, value: 5, step: 1, unit: '%', keys: ['ArrowLeft', 'ArrowRight'] },
    run: { type: 'tap', label: 'Run', key: 'Space' },
  },
  mjcf: bench(`${ART}
    <worldbody>
      ${[feed, coilPath, diodePath, out, back, home].map((path) => wire(path)).join('')}
      <geom class="art" type="box" size=".07 .06 .13" pos="${BAT} ${Y} .2" material="graphite"/><geom class="art" type="box" size=".072 .062 .03" pos="${BAT} ${Y} .3" material="brass"/>
      <geom class="art" type="cylinder" size=".018 .02" pos="${SWITCH} ${Y} ${RAIL}" euler="90 0 0" material="brass"/>
      <geom class="art" type="cylinder" size=".018 .02" pos="${NODE} ${Y} ${RAIL}" euler="90 0 0" material="brass"/>
      <body name="lever" pos="${SWITCH} ${Y - 0.03} ${RAIL}">
        <joint name="lever" axis="0 -1 0" range="0 60" limited="true" armature=".002"/>
        <geom class="art" type="box" size="${(NODE - SWITCH) / 2} .012 .01" pos="${(NODE - SWITCH) / 2} 0 0" mass=".05" material="player"/>
        <geom class="art" type="sphere" size=".022" pos="${NODE - SWITCH} -.02 .01" material="player"/>
      </body>
      <geom class="art" type="cylinder" size=".035 .03" pos="${NODE} ${Y} .28" material="graphite"/><geom class="art" type="cylinder" size=".036 .006" pos="${NODE} ${Y} .3" material="shell"/>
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
    <actuator><position name="lever" joint="lever" kp="6" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold, rng }) {
    const { share, run } = controls;
    const shuffled = <T>(list: readonly T[]) => list.map((item) => ({ item, key: rng.next() })).sort((a, b) => a.key - b.key).map(({ item }) => item);
    const sizes = shuffled([0, 1, 2]);
    if (sizes[0] === 1) sizes.push(sizes.shift()!); // the strip starts with half of the time as an example, so that is not the first answer
    const orders = shuffled(ORDERS).map(({ battery, wants }, i) => ({ battery, want: rng.pick<number>(wants[sizes[i]]) }));
    const lever = sim.joint('lever'), arm = sim.actuator('lever'), height = sim.joint('height'), robot = sim.body('robot');
    const base = sim.site('base'), under = sim.site('under');
    lever.pos = arm.ctrl = OPEN;
    const face = viz.face(robot, v(0, -0.052, 0.005), 0.05), tank = new Tank(viz, TANK, Y, 0.2, 0.042, 0.2);
    const zone = viz.zone('box', v(0.12, 0.08, SLACK * METRES + 0.035), v(LIFT_X, 0, LOW + orders[0].want * METRES));
    const target = viz.label('', 'goal'), has = viz.label('', 'electric'), top = v(BAT, Y - 0.06, 0.2), sign = new Vector3(), coil = viz.spring('steel', { radius: 0.045, turns: 9 }), spring = viz.spring('steel', { radius: 0.04, turns: 7 });
    coil.set(v(-0.22, Y, RAIL), v(0, Y, RAIL));
    const flows = { feed: new Flow(viz, feed), coil: new Flow(viz, coilPath), diode: new Flow(viz, diodePath), out: new Flow(viz, out), back: new Flow(viz, back), home: new Flow(viz, home) };
    const all = Object.values(flows);
    const plot = hud.plot({ label: 'Volts', unit: 'V', min: 0, max: 52, seconds: 6, lines: [{ label: 'After the switch', color: 'player' }, { label: 'At the lift', color: 'electric' }] });
    const steady = hold(1);
    const last = orders.length - 1;
    let turn = 0, clock = -1, kept = 0, volts = 0, amps = 0, over = false, closed = false, lost = 0, heat = 0;
    let shown = { share: 0.5, battery: 48 }; // the last run, for the strip. Before the first one: an example
    return {
      turn: () => turn,
      order: () => orders[Math.min(turn, last)],
      ready: () => clock < 0,
      step(dt) {
        share.enabled = run.enabled = clock < 0 && !over && turn < orders.length;
        const { battery, want } = orders[Math.min(turn, last)];
        if (run.enabled && run.value) {
          clock = 0;
          shown = { share: share.value / 100, battery };
        }
        if (clock >= 0) clock += dt;
        const before = closed;
        closed = clock >= 0 && clock % PERIOD < shown.share * PERIOD;
        if (closed && !before) sfx('tap', 0.3);
        arm.ctrl = closed ? 0 : OPEN;
        // The coil: its current cannot jump. With the switch open it comes through the diode instead.
        const node = closed ? battery : amps > 0 ? 0 : volts;
        amps = Math.max(0, amps + ((node - volts) / COIL) * dt);
        const motor = (volts - GRIP * height.vel) / LOAD;
        volts = Math.max(0, volts + ((amps - motor) / CAP) * dt);
        height.push(GRIP * motor);
        lost += ((closed ? 0.02 * amps * amps : 0.5 * amps) - lost) * dt;
        plot.push(node, volts);

        const speed = 0.045 * dt, through = closed ? amps : 0;
        flows.feed.move(through * speed);
        flows.coil.move(amps * speed);
        flows.diode.move((amps - through) * speed);
        flows.out.move(motor * speed);
        flows.back.move(motor * speed);
        flows.home.move(through * speed);

        if (clock < 0 || over) return;
        if (kept >= 1) {
          turn++;
          heat = lost;
          clock = -1;
          kept = 0;
          sfx('ding');
          viz.pop(`${want} V!`, robot.pos, 'goal');
          if (turn < orders.length) tell(`Now a battery with ${orders[turn].battery} V, and the lift wants ${orders[turn].want} V.`);
        } else if (clock > SETTLE && kept === 0 && (Math.abs(shown.share * battery - want) > SLACK || clock > PATIENCE)) {
          over = true;
          fail(`On for ${Math.round(shown.share * 100)} % of the time, ${battery} V came out as ${Math.round(shown.share * battery)} V. The lift wanted ${want} V.`);
        }
      },
      live(n) {
        const { battery, want } = orders[Math.min(turn, last)];
        n.D = shown.share;
        n.V_in = shown.battery;
        n.V_out = shown.share * shown.battery;
        n.battery = battery;
        n.want = want;
        n.left = orders.length - turn;
        n.running = clock < 0 ? 0 : 1;
        n.heat = heat;
      },
      progress() {
        if (turn === orders.length) return 1;
        zone.fill = kept = steady(clock > SETTLE && !over && Math.abs(volts - orders[turn].want) < SLACK);
        return (turn + 0.99 * kept) / orders.length;
      },
      frame() {
        for (const flow of all) flow.draw();
        const { battery, want } = orders[Math.min(turn, last)];
        tank.set(volts / 48);
        spring.set(base.pos, under.pos);
        zone.pos.z = LOW + want * METRES;
        target.text = `wants ${want} V`;
        target.at(sign.set(LIFT_X, -0.06, zone.pos.z), -0.13);
        target.visible = turn < orders.length;
        has.text = `${battery} V`;
        has.at(top);
        face.mood = over ? 'worried' : turn === orders.length || kept > 0 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { turn, order, ready } = s.run;
    for (const text of ['What part of the battery does the lift want? That part of the time.', 'Another battery, another part.', 'The coil and the tank smooth the taps into calm volts.']) {
      const now = turn(), { battery, want } = order();
      s.say(text);
      yield s.set('share', (100 * want) / battery, 1);
      yield s.wait(0.4);
      yield s.tap('run');
      yield s.until(() => turn() > now && ready());
      yield s.wait(0.6);
    }
  },
});
