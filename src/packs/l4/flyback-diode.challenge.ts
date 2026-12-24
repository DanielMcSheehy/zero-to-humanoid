import { defineChallenge, v } from '@kit';
import { battery, Flow, scenery, wire } from './l4-drive-circuit.ts';

const CELL = 12, OHMS = 4, FADE = 0.45; // volts, coil winding, L / R in seconds
const KG = 0.4, PULL = 4 * 9.81 * KG, NEAR = 0.01; // the magnet holds 4 times the weight, and fades over 1 cm of air
const HANG = 0.36, START = -0.55, END = 0.6, PUCK = 0.02; // height of the magnet's face, trolley travel, half height of the puck
const BACK = 0.16, WIRE = 0.92, LOW = 0.72, LOOP = 1.06, CELL_X = -0.5, SWITCH_X = 0.42, COIL = [-0.2, 0.16] as const;
/** Where the cup stands and how fast the trolley runs, in m and m/s. */
const ROUNDS = [{ cup: 0.36, speed: 0.35 }, { cup: 0.22, speed: 0.6 }, { cup: 0.42, speed: 0.8 }] as const;
const MAIN = [[CELL_X, LOW], [CELL_X, WIRE], [SWITCH_X, WIRE], [SWITCH_X, LOW], [CELL_X, LOW]] as const;
const AROUND = [[COIL[0] - 0.06, WIRE], [COIL[1] + 0.06, WIRE], [COIL[1] + 0.06, LOOP], [COIL[0] - 0.06, LOOP], [COIL[0] - 0.06, WIRE]] as const;
const MIDDLE = (COIL[0] + COIL[1]) / 2;

export default defineChallenge({
  hook: 'Switching a magnet off can kill the switch.',
  goal: 'Fit the diode, then drop a puck into the green cup 3 times.',
  why: 'Relays, brakes and motors are coils. Without a flyback diode, each switch-off fires a high-voltage spike.',
  hints: ['A coil keeps its current going. With no way round, the voltage jumps.', 'The stripe of the diode points to plus: to the left here.', 'With the diode the current fades slowly. Let go well before the cup.'],
  simplified: 'Coil current and magnet pull come from a small model. The big current loop you see is the real rule of the circuit.',
  camera: { from: [0, -2.4, 0.95], look: [-0.02, 0, 0.56] },
  mat: { size: [1.6, 0.8] },
  controls: {
    magnet: { type: 'toggle', label: 'Magnet', key: 'Space' },
    diode: { type: 'choice', label: 'Diode', options: { none: 'None', right: 'Stripe right', left: 'Stripe left' }, value: 'none' },
  },
  mjcf: scenery('friction=".8" solref=".006 1"', `
    <worldbody>
      ${battery(CELL_X, BACK, (WIRE + LOW) / 2)}
      ${wire(MAIN.slice(0, 3), BACK)}${wire([MAIN[3], MAIN[4]], BACK)}
      ${wire([AROUND[1], AROUND[2], [MIDDLE + 0.08, LOOP]], BACK, 'iron', 0.004)}${wire([[MIDDLE - 0.08, LOOP], AROUND[3], AROUND[4]], BACK, 'iron', 0.004)}
      <geom type="cylinder" size=".03 ${(COIL[1] - COIL[0]) / 2}" pos="${MIDDLE} ${BACK} ${WIRE}" euler="0 90 0" material="iron"/>
      ${Array.from({ length: 12 }, (_, i) => `<geom type="cylinder" size=".042 .011" pos="${COIL[0] + 0.015 + i * 0.03} ${BACK} ${WIRE}" euler="0 90 0" material="brass"/>`).join('')}
      <geom name="switch" type="box" size=".035 .02 .045" pos="${SWITCH_X} ${BACK} ${(WIRE + LOW) / 2}" material="graphite"/>
      <geom type="box" size=".035 .006 .06" pos="${SWITCH_X} ${BACK + 0.02} ${(WIRE + LOW) / 2 + 0.015}" material="steel"/>
      <body name="diode" pos="${MIDDLE} ${BACK} ${LOOP}">
        <joint name="fit" type="slide" axis="0 0 1" range="0 .3" armature=".1"/><joint name="flip" axis="0 1 0" armature=".001"/>
        <geom type="capsule" size=".005" fromto="-.085 0 0 .085 0 0" mass=".01" material="steel"/>
        <geom name="diode" type="cylinder" size=".026 .05" euler="0 90 0" mass=".05" material="graphite"/>
        <geom type="cylinder" size=".0275 .009" pos="-.03 0 0" euler="0 90 0" mass=".01" material="shell"/></body>
      <geom type="box" size=".68 .02 .012" pos="0 0 .58" material="steel"/>
      ${[-0.68, 0.68].map((x) => `<geom type="box" size=".014 .02 .29" pos="${x} 0 .29" material="shell"/>`).join('')}
      <body name="trolley" pos="0 0 .55"><joint name="trolley" type="slide" axis="1 0 0" range="-.6 .62"/>
        <geom type="box" size=".065 .045 .035" mass="2" material="shell"/>
        <geom type="cylinder" size=".01 .055" pos="0 0 -.085" mass=".1" material="steel"/>
        <geom name="magnet" class="solid" type="cylinder" size=".05 .03" pos="0 0 ${HANG + 0.03 - 0.55}" mass=".5" material="iron"/></body>
      <geom name="stand" class="solid" type="cylinder" size=".04 ${(HANG - 2 * PUCK - 0.005) / 2}" pos="${START} 0 ${(HANG - 2 * PUCK - 0.005) / 2}" material="stone"/>
      <body name="puck" pos="${START} 0 ${HANG - PUCK - 0.005}"><freejoint/>
        <geom class="solid" type="cylinder" size=".038 ${PUCK}" mass="${KG}" material="steel"/></body>
      <body name="cup" mocap="true" pos="${ROUNDS[0].cup} 0 0">
        <geom class="solid" type="box" size=".08 .08 .006" pos="0 0 .006" material="mint"/>
        ${[-1, 1].map((s) => `<geom class="solid" type="box" size=".006 .08 .045" pos="${s * 0.082} 0 .045" material="mint"/><geom class="solid" type="box" size=".08 .006 .045" pos="0 ${s * 0.082} .045" material="mint"/>`).join('')}</body>
    </worldbody>
    <contact><exclude body1="trolley" body2="cup"/></contact>
    <actuator><position name="trolley" joint="trolley" kp="4000" dampratio="1"/>
      <position name="fit" joint="fit" kp="40" dampratio="1"/><position name="flip" joint="flip" kp=".4" dampratio="1"/></actuator>`),
  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const trolley = sim.body('trolley'), slide = sim.joint('trolley'), servo = sim.actuator('trolley'), puck = sim.body('puck'), cup = sim.body('cup');
    const fit = sim.actuator('fit'), flip = sim.actuator('flip'), magnetFace = sim.geom('magnet'), floor = sim.geom('floor'), stand = sim.geom('stand');
    const face = viz.face(trolley, v(0, -0.047, 0), 0.05), zone = viz.zone('box', v(0.075, 0.075, 0.045), v(ROUNDS[0].cup, 0, 0.05));
    const grip = viz.arrow('force', { scale: 0.006, unit: 'N', labelAt: 'tail' }), main = new Flow(viz, MAIN, BACK - 0.045), around = new Flow(viz, AROUND, BACK - 0.045), spark = new Flow(viz, MAIN, BACK - 0.045, 'danger', 0.018);
    const plot = hud.plot({ label: 'Coil current', unit: 'A', min: 0, max: 3.5, seconds: 5, lines: [{ label: 'Current', color: 'electric' }] });
    const gauge = hud.gauge({ label: 'Switch voltage', unit: 'V', min: 0, max: 60, color: 'danger' });
    const seat = v(START, 0, HANG - PUCK - 0.005), at = v(ROUNDS[0].cup, 0, 0), pull = v(0, 0, 0), top = v(0, 0, 0), hot = v(SWITCH_X, BACK - 0.03, (WIRE + LOW) / 2);
    let turn = 0, amps = 0, volts: number = CELL, target: number = START, state: 'load' | 'run' | 'back' = 'load', held = 0, rest = 0, dead = false;
    const last = { amps: 0, hold: 0, was: false }; // the current at the last switch-off, and how long the magnet still held
    servo.ctrl = slide.pos = START;
    return {
      turn: () => turn,
      step(dt) {
        const on = controls.magnet.value && !dead, way = controls.diode.value, { cup: goal, speed } = ROUNDS[Math.min(turn, 2)];
        controls.diode.enabled = !controls.magnet.value && amps < 0.05;
        fit.ctrl = way === 'none' ? 0.12 : 0;
        flip.ctrl = way === 'right' ? Math.PI : 0;
        if (last.was && !on) Object.assign(last, { amps, hold: 0 });
        last.was = on;
        // On, the current climbs towards V / R. Off, it can only fade through the diode.
        if (on) amps += (CELL / OHMS - amps) * dt / FADE;
        else if (way === 'left') amps -= amps * dt / FADE;
        volts = on ? 0 : way === 'left' && amps > 0.02 ? CELL + 0.7 : CELL;
        if (turn < 3 && !dead) {
          if (on && way === 'right') { dead = true; fail('Backwards, the diode is a short circuit across the battery. It burned.'); }
          else if (!on && way === 'none' && amps > 0.1) { dead = true; volts = 400; fail('No way round for the coil current: a 400 V spike killed the switch.'); }
          if (dead) { viz.puff(hot, undefined, { count: 24, spread: 0.6 }); sfx('pop'); }
        }
        if (dead) { amps = 0; volts = 400; }
        plot.push(amps);
        // Magnet pull: with the square of the current, and weaker with every millimetre of air.
        const { pos } = puck, gap = Math.max(0, HANG - pos.z - PUCK), aside = Math.hypot(pos.x - trolley.pos.x, pos.y);
        pull.z = aside < 0.05 && pos.z < HANG ? PULL * (amps * OHMS / CELL) ** 2 * (NEAR / (NEAR + gap)) ** 2 : 0;
        if (pull.z > 0.01) puck.push(pull);
        const caught = sim.touching(puck, magnetFace);
        // The trolley waits for a puck, carries it to the far end and comes back.
        held = caught ? held + dt : 0;
        if (caught && !on) last.hold += dt;
        if (state === 'load' && held > 0.4) state = 'run';
        if (state === 'run' && target >= END) state = 'back';
        if (state === 'back' && target <= START) {
          state = 'load';
          if (!caught) { if (!sim.touching(puck, stand)) { puck.place(seat); viz.puff(seat, undefined, { count: 8 }); } at.x = goal; cup.place(at); }
        }
        if (turn < 3) target = Math.min(END, Math.max(START, target + (state === 'run' ? speed : state === 'back' ? -0.9 : 0) * dt));
        servo.ctrl += Math.max(-1.2 * dt, Math.min(1.2 * dt, target - servo.ctrl));
        if (turn === 3 || caught || state === 'load') { rest = 0; return; }
        const landed = sim.touching(puck, cup), missed = sim.touching(puck, floor);
        rest = landed || missed ? rest + dt : 0;
        if (rest < 0.25 || rest - dt >= 0.25) return;
        if (landed && zone.contains(pos)) {
          turn++;
          viz.pop('In!', at, 'goal');
          sfx('ding');
          if (turn < 3) tell('The trolley runs faster now, and the cup moves.');
        } else tell(pos.x > goal ? 'Too late: the current fades slowly. Switch off earlier.' : 'Too early this time.');
      },
      progress: () => turn / 3,
      live(n) {
        const way = controls.diode.value;
        n.L = OHMS * FADE;
        n.I = dead ? last.amps : amps;
        // Through the diode the coil's own resistance stops the current. Without one, the spark does it at 400 V.
        n.t = way === 'left' || n.I < 0.01 ? FADE : (n.L * n.I) / 400;
        n.V = (n.L * n.I) / n.t;
        n.on = controls.magnet.value ? 1 : 0;
        n.path = way === 'left' ? 1 : way === 'right' ? 2 : 0;
        n.amps = last.amps;
        n.hold = last.hold;
      },
      frame() {
        zone.pos.x = at.x;
        zone.fill = turn > 0 && at.x === ROUNDS[turn - 1].cup ? 1 : 0;
        const on = controls.magnet.value && !dead;
        main.run(on ? amps * 0.12 : 0, sim.time);
        around.run(!on && controls.diode.value === 'left' ? amps * 0.12 : 0, sim.time);
        spark.run(dead ? 1.2 : 0, sim.time);
        top.x = puck.pos.x; top.y = -0.05; top.z = puck.pos.z;
        grip.set(top, pull);
        gauge.set(volts);
        viz.tint('switch', dead ? 0xd81f45 : on ? 0x00a896 : 0x343b52, dead || on ? 0.5 : 0);
        viz.tint('magnet', on || amps > 0.3 ? 0x00a896 : 0x565d70, amps / 6);
        face.mood = dead ? 'dizzy' : turn === 3 ? 'happy' : held > 0 && !on ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const trolley = s.sim.joint('trolley');
    s.say('First the diode, stripe to plus. Now the coil current has a way round.');
    yield s.set('diode', 'left');
    yield s.wait(1.2);
    for (let i = 0; i < ROUNDS.length; i++) {
      const { cup, speed } = ROUNDS[i];
      yield s.set('magnet', true);
      yield s.until(() => trolley.vel > 0.1);
      if (i === 0) s.say('The current will fade, not stop. So let go early.');
      if (i === 1) s.say('Faster trolley: let go even earlier.');
      // It holds for about 0.3 s after the switch, then falls for 0.25 s.
      yield s.until(() => trolley.pos > cup - speed * 0.55);
      yield s.set('magnet', false);
      yield s.until(() => s.run.turn() > i);
      if (i < 2) yield s.until(() => trolley.pos < START + 0.01 && Math.abs(trolley.vel) < 0.02);
    }
  },
});
