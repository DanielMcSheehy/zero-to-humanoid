import { Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { ART, Flow, Tank, wire } from './l4-power-parts.ts';
import type { Path } from './l4-power-parts.ts';

const SUPPLY = 3.3, RESET = 2.6; // volts: a chip that sees less forgets everything
const OHM = 4, FARAD = 0.8, INSIDE = 0.05; // per metre of thin wire, the tank, and the tank's own resistance
const CHIP = 0.5; // metres from the battery to a chip
const BEAT = 1.3, BURST = 0.15, BEATS = 8; // seconds, seconds, and how many a dance has
const SMALL = 0.8, BIG = 1; // amperes that a chip gulps, first and second half
const Y = -0.26, WIRE = 0.05; // the wire in front of the robot
const SHOULDER = 0.62, REACH = 0.3, BALL = 0.045;
const SIDES = [-1, 1] as const, NAMES = ['left', 'right'] as const;
const path = (side: number): Path => [[side * 0.05, Y, WIRE], [side * CHIP, Y, WIRE]];
const DEG = Math.PI / 180;

export default defineChallenge({
  hook: 'Chips drink in gulps. The battery is a long thin wire away.',
  goal: 'Place both tanks so that no hand drops its ball for 8 beats.',
  why: 'Every chip on a robot has small capacitors right beside its power pins. Without them it resets at random.',
  hints: ['Hold Dance and watch the voltage at each chip when it gulps.', 'A tank next to the battery still leaves a long thin wire to the chip.', 'One tank per chip, pushed right up against it.'],
  simplified: 'The wire and the tanks are a small model, slowed down about a million times. Arms, balls and gravity are MuJoCo.',
  camera: { from: [0, -2.2, 0.95], look: [0, 0, 0.4] },
  mat: { size: [1.7, 1] },
  controls: {
    left: { type: 'handle', label: 'Left tank', at: [-0.1, Y, 0.22], x: [-CHIP + 0.03, -0.1], geoms: ['cap_left', 'rim_left'], knob: false },
    right: { type: 'handle', label: 'Right tank', at: [0.1, Y, 0.22], x: [0.1, CHIP - 0.03], geoms: ['cap_right', 'rim_right'], knob: false },
    dance: { type: 'hold', label: 'Dance', key: 'Space' },
  },
  mjcf: bench(`${ART}
    <worldbody>
      <geom class="art" type="box" size=".62 .09 .012" pos="0 ${Y} .012" material="mint"/>
      <geom class="art" type="box" size=".045 .05 .06" pos="0 ${Y} .08" material="graphite"/><geom class="art" type="box" size=".046 .051 .012" pos="0 ${Y} .13" material="brass"/>
      ${SIDES.map((side, i) => `
        ${wire(path(side), 'brass', 0.004)}
        <geom name="chip_${NAMES[i]}" class="art" type="box" size=".045 .045 .016" pos="${side * (CHIP + 0.05)} ${Y} .045" material="graphite"/>
        ${[-0.03, 0, 0.03].map((y) => `<geom class="art" type="box" size=".056 .006 .004" pos="${side * (CHIP + 0.05)} ${Y + y} .032" material="steel"/>`).join('')}
        <body name="tank_${NAMES[i]}" mocap="true" pos="${side * 0.1} ${Y} 0">
          <geom name="cap_${NAMES[i]}" class="art" type="cylinder" size=".038 .06" pos="0 0 .135" material="glass"/>
          <geom name="rim_${NAMES[i]}" class="art" type="cylinder" size=".041 .012" pos="0 0 .2" material="player"/>
          <geom class="art" type="cylinder" size=".041 .006" pos="0 0 .072" material="player"/>
          <geom class="art" type="cylinder" size=".006 .012" pos="0 0 .058" material="brass"/>
        </body>
        <body name="arm_${NAMES[i]}" pos="${side * 0.11} .1 ${SHOULDER}">
          <joint name="arm_${NAMES[i]}" axis="0 ${-side} 0" armature=".02" damping=".1"/>
          <geom class="art" type="sphere" size=".035" material="graphite" mass=".05"/>
          <geom class="art" type="capsule" size=".022" fromto="0 0 0 ${side * REACH} 0 0" mass=".25" material="sky"/>
          <geom class="art" type="box" size=".04 .03 .014" pos="${side * REACH} 0 -.022" mass=".05" material="graphite"/>
          <site name="hand_${NAMES[i]}" pos="${side * REACH} 0 -.036"/>
        </body>
        <body name="ball_${NAMES[i]}" pos="${side * (0.11 + REACH)} .1 ${SHOULDER - 0.036 - BALL}">
          <joint type="free" damping=".002"/><geom type="sphere" size="${BALL}" mass=".15" material="rose" solref=".02 .5"/><site name="top_${NAMES[i]}" pos="0 0 ${BALL}"/>
        </body>`).join('')}
      <geom class="art" type="cylinder" size=".09 .02" pos="0 .1 .02" material="graphite"/><geom class="art" type="cylinder" size=".025 .2" pos="0 .1 .24" material="steel"/>
      <body name="robot" pos="0 .1 .52">
        <joint name="sway" axis="0 1 0" stiffness="20" damping="1" armature=".05"/>
        <geom class="art" type="box" size=".08 .055 .12" pos="0 0 .03" mass="1" material="shell"/>
        <geom class="art" type="box" size=".08 .055 .06" pos="0 0 .23" mass=".3" material="shell"/>
      </body>
    </worldbody>
    <equality>${NAMES.map((name) => `<connect name="grip_${name}" site1="hand_${name}" site2="top_${name}"/>`).join('')}</equality>
    <actuator>${NAMES.map((name) => `<position name="arm_${name}" joint="arm_${name}" kp="30" dampratio="1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const robot = sim.body('robot'), sway = sim.joint('sway');
    const sides = NAMES.map((name, i) => ({
      name, chip: `chip_${name}`, knob: controls[name].value, volts: SUPPLY, charge: SUPPLY, off: 0, at: 0.1, side: SIDES[i],
      body: sim.body(`tank_${name}`), servo: sim.actuator(`arm_${name}`), grip: sim.equality(`grip_${name}`), hand: sim.site(`hand_${name}`), ball: sim.body(`ball_${name}`),
      tank: new Tank(viz, SIDES[i] * 0.1, Y, 0.078, 0.033, 0.11), flow: new Flow(viz, path(SIDES[i]), { gap: 0.045, size: 0.01 }),
      label: viz.label('', 'electric'), spot: v(SIDES[i] * (CHIP + 0.05), Y - 0.05, 0.06),
    }));
    const face = viz.face(robot, v(0, -0.057, 0.23), 0.06);
    const plot = hud.plot({ label: 'Volts at the chips', unit: 'V', min: 1, max: 3.6, seconds: 5, lines: [{ label: 'Left', color: 'electric' }, { label: 'Right', color: 'signal' }], goal: [RESET, 3.5] });
    const at = new Vector3(0, Y, 0), count = viz.label('', 'goal'), above = v(0, 0.1, 0.92);
    let beat = 0, clock = 0, clean = true, lowest = SUPPLY;
    return {
      beat: () => beat,
      step(dt) {
        const dancing = controls.dance.value && beat < BEATS && sides[0].off === 0 && sides[1].off === 0;
        if (dancing) {
          clock += dt;
          if (clock >= BEAT) {
            clock = 0;
            beat++;
            sfx('tap', 0.5);
            if (beat === BEATS / 2) tell('Faster thinking, bigger gulps!');
            if (beat === BEATS) sfx('ding');
          }
        } else if (!controls.dance.value && beat < BEATS) clock = beat = 0; // the dance starts over
        if (beat === 0) lowest = SUPPLY;
        const gulp = dancing && clock > 0.35 && clock < 0.35 + BURST ? (beat < BEATS / 2 ? SMALL : BIG) : 0;
        const up = (beat % 2 ? 1 : -1) * (dancing || beat === BEATS ? 1 : 0);
        sway.push(up * 1.2);
        clean = true;
        for (const s of sides) {
          s.at += Math.max(-1.5 * dt, Math.min(1.5 * dt, Math.abs(s.knob.x) - s.at));
          at.x = s.side * s.at;
          s.body.place(at);
          // Battery, wire, tank, wire, chip. What the tank gives does not have to come down the first wire.
          const first = OHM * s.at, node = (SUPPLY / first + s.charge / INSIDE - gulp) / (1 / first + 1 / INSIDE);
          s.charge += ((node - s.charge) / INSIDE / FARAD) * dt;
          s.volts = node - gulp * OHM * (CHIP - s.at);
          lowest = Math.min(lowest, s.volts);
          s.flow.move((((SUPPLY - node) / first) * 0.5 + 0.01) * dt);

          const angle = (s.side * up > 0 ? 38 : -12) * DEG;
          s.servo.ctrl += Math.max(-3 * dt, Math.min(3 * dt, angle - s.servo.ctrl));
          if (s.off === 0 && s.volts < RESET) {
            s.off = 1.8;
            beat = clock = 0;
            s.grip.active = false;
            plot.mark('danger');
            viz.pop('Reset!', s.spot, 'danger');
            sfx('pop');
            tell(`The ${s.name} chip got only ${s.volts.toFixed(1)} V, restarted, and let go.`);
          } else if (s.off > 0 && (s.off -= dt) <= 0) {
            s.off = 0;
            at.set(s.hand.pos.x, s.hand.pos.y, s.hand.pos.z - BALL);
            s.ball.place(at);
            at.set(0, Y, 0);
            s.grip.active = true;
          }
          if (s.off > 0) clean = false;
        }
        plot.push(sides[0].volts, sides[1].volts);
      },
      live(n) {
        const far = sides[0].at < sides[1].at ? sides[0] : sides[1]; // the chip with the longer bare wire
        n.I = beat < BEATS / 2 ? SMALL : BIG;
        n.r = OHM;
        n.d = CHIP - far.at;
        n.V_lost = n.I * n.r * n.d;
        n.side = far.side;
        n.lowest = lowest;
      },
      progress: () => beat / BEATS,
      frame() {
        for (const s of sides) {
          const low = s.off > 0;
          s.tank.mesh.position.x = s.side * s.at;
          s.tank.set((s.charge - 1.5) / (SUPPLY - 1.5));
          s.flow.draw();
          viz.tint(s.chip, low ? QUANTITY.danger : 0x343b52, low ? 0.8 : 0);
          s.label.color = low ? 'danger' : 'electric';
          s.label.number(s.volts, 'V', 1).at(s.spot, -0.06);
        }
        count.visible = beat > 0;
        count.number(beat, `/ ${BEATS}`).at(above);
        face.mood = !clean ? 'dizzy' : beat > 0 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { beat } = s.run, reach = CHIP - 0.03;
    s.say('The tanks sit by the battery: no help at the chips.');
    yield s.hold('dance', 1.5);
    yield s.wait(1.5);
    s.say('Put one right beside its chip.');
    yield s.set('left', [-reach, Y, 0], 0.8);
    yield s.hold('dance', 1.5);
    yield s.wait(1.5);
    s.say('Every chip needs its own.');
    yield s.set('right', [reach, Y, 0], 0.8);
    yield s.wait(0.5);
    yield s.hold('dance', () => beat() === BEATS);
  },
});
