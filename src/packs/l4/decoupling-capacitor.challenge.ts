import { Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { ART, Tank } from './l4-power-parts.ts';

const SUPPLY = 3.3, RESET = 2.6; // volts: a chip that sees less forgets everything
const OHM = 4, FARAD = 1.2, INSIDE = 0.05; // per metre of thin wire, the tank, and the tank's own resistance
const BEAT = 1.1, BURST = 0.15; // seconds from gulp to gulp, and how long one lasts
const START = -0.36, ROWS = [0.41, 0.25, 0.09], FRONT = -0.12; // x where the wires leave the battery, their heights, and y in front of the board
const NEAR = 0.03; // metres between a chip and a tank that touches it. Dropped up to 10 cm away, it slides there
const SHOULDER = 0.7, REACH = 0.3, BALL = 0.045;
const NAMES = ['top', 'middle', 'bottom'] as const, HANDS = [{ name: 'left', side: -1 }, { name: 'right', side: 1 }] as const;
const HOME = 0.42, SHELF = 0.17; // where the tank waits
const DEG = Math.PI / 180;

const WIRES = [0.2, 0.35, 0.5]; // metres
/** Volts that one chip after the other would lose on its wire, beat by beat: first a hint, then too much. The last one calms down. */
const RISE = [0.35, 0.5, 0.64, 1.1, 1.3], FALL = [0.4, 0.25, 0.2, 0.2, 0.2], ROUNDS = 5;
const LINE = 0.11, SAG = 0.06 / (SUPPLY - RESET); // height of the line of volts above a wire, and metres that it sinks for a volt

export default defineChallenge({
  hook: 'Three chips drink in gulps, and there is only one tank left.',
  goal: 'Start the dance. Keep moving the tank to the chip that needs it most.',
  why: 'Every chip on a robot has small capacitors right beside its power pins. Without them it resets at random.',
  hints: ['Watch the lines of volts: one of them sinks a little deeper with every gulp.', 'A big gulp through a short wire is harmless. A long wire sags sooner.', 'Push the tank right up to the chip. Wire behind the tank still sags.'],
  simplified: 'A small model, a million times slower. In a real gulp, the inductance of the wire costs even more volts than its ohms. Arms and balls are MuJoCo.',
  camera: { from: [0, -1.75, 0.72], look: [0, 0, 0.45] },
  mat: { size: [1.14, 0.5] },
  controls: {
    tank: { type: 'handle', label: 'Tank', at: [HOME, FRONT, SHELF + 0.07], x: [START + 0.03, 0.5], z: [0.1, 0.56], geoms: ['cap', 'rim'], knob: false },
    dance: { type: 'tap', label: 'Dance', key: 'Space' },
  },
  mjcf: bench(`${ART}
    <worldbody>
      <geom class="art" type="box" size=".54 .012 .27" pos="0 -.06 .28" material="mint"/>
      <geom class="art" type="box" size=".045 .035 .22" pos="${START - 0.05} -.1 .25" material="graphite"/><geom class="art" type="box" size=".046 .036 .015" pos="${START - 0.05} -.1 .46" material="brass"/>
      <geom class="art" type="box" size=".05 .04 .005" pos="${HOME} -.11 ${SHELF - 0.007}" material="graphite"/>
      ${NAMES.map((name, i) => `<body name="chip_${name}" mocap="true" pos="0 ${FRONT + 0.03} ${ROWS[i]}">
        <geom name="chip_${name}" class="art" type="box" size=".04 .016 .04" material="graphite"/>
        ${[-0.025, 0, 0.025].map((z) => `<geom class="art" type="box" size=".05 .004 .005" pos="0 .01 ${z}" material="steel"/>`).join('')}
      </body>`).join('')}
      <body name="tank" mocap="true" pos="${HOME} ${FRONT} ${SHELF}">
        <geom name="cap" class="art" type="cylinder" size=".034 .042" pos="0 0 .062" material="glass"/>
        <geom name="rim" class="art" type="cylinder" size=".038 .01" pos="0 0 .11" material="player"/>
        <geom class="art" type="cylinder" size=".038 .006" pos="0 0 .014" material="player"/>
        <geom class="art" type="cylinder" size=".006 .008" pos="0 0 .004" material="brass"/>
      </body>
      ${HANDS.map(({ name, side }) => `
        <body name="arm_${name}" pos="${side * 0.11} .1 ${SHOULDER}">
          <joint name="arm_${name}" axis="0 ${-side} 0" armature=".02" damping=".1"/>
          <geom class="art" type="sphere" size=".035" material="graphite" mass=".05"/>
          <geom class="art" type="capsule" size=".022" fromto="0 0 0 ${side * REACH} 0 0" mass=".25" material="sky"/>
          <geom class="art" type="box" size=".04 .03 .014" pos="${side * REACH} 0 -.022" mass=".05" material="graphite"/>
          <site name="hand_${name}" pos="${side * REACH} 0 -.036"/>
        </body>
        <body name="ball_${name}" pos="${side * (0.11 + REACH)} .1 ${SHOULDER - 0.036 - BALL}">
          <joint type="free" damping=".002"/><geom type="sphere" size="${BALL}" mass=".15" material="rose" solref=".02 .5"/><site name="top_${name}" pos="0 0 ${BALL}"/>
        </body>`).join('')}
      <geom class="art" type="cylinder" size=".09 .02" pos="0 .1 .02" material="graphite"/><geom class="art" type="cylinder" size=".025 .26" pos="0 .1 .3" material="steel"/>
      <body name="robot" pos="0 .1 .6">
        <joint name="sway" axis="0 1 0" stiffness="20" damping="1" armature=".05"/>
        <geom class="art" type="box" size=".08 .055 .12" pos="0 0 .03" mass="1" material="shell"/>
        <geom class="art" type="box" size=".08 .055 .06" pos="0 0 .23" mass=".3" material="shell"/>
      </body>
    </worldbody>
    <equality>${HANDS.map(({ name }) => `<connect name="grip_${name}" site1="hand_${name}" site2="top_${name}"/>`).join('')}</equality>
    <actuator>${HANDS.map(({ name }) => `<position name="arm_${name}" joint="arm_${name}" kp="30" dampratio="1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, tell, sfx, rng }) {
    const robot = sim.body('robot'), sway = sim.joint('sway'), knob = controls.tank.value;
    const hands = HANDS.map(({ name, side }) => ({ side, servo: sim.actuator(`arm_${name}`), grip: sim.equality(`grip_${name}`), hand: sim.site(`hand_${name}`), ball: sim.body(`ball_${name}`) }));
    const wires = [...WIRES];
    for (let i = 2; i > 0; i--) {
      const k = rng.int(i + 1);
      [wires[i], wires[k]] = [wires[k], wires[i]];
    }
    const chips = NAMES.map((name, i) => {
      const row = ROWS[i], wire = wires[i], end = START + wire, high = row + LINE, mark = viz.line('danger', { width: 0.005, shadow: false });
      viz.line('electric', { width: 0.009 }).set(v(START, FRONT, row), v(end, FRONT, row));
      mark.set(v(end - 0.045, -0.085, high - SAG * (SUPPLY - RESET)), v(end + 0.045, -0.085, high - SAG * (SUPPLY - RESET)));
      sim.body(`chip_${name}`).place(v(end + 0.05, FRONT + 0.03, row));
      return {
        name: `chip_${name}`, row, wire, pos: v(end + 0.05, FRONT, row), lost: 0, bare: wire, gulp: 0, quiet: rng.range(0.15, 0.3),
        flat: viz.line('electric', { width: 0.006, shadow: false }), slope: viz.line('electric', { width: 0.006, shadow: false }), label: viz.label('', 'electric').at(v(end + 0.16, FRONT, row)),
        from: v(START, -0.085, high), bend: v(START, -0.085, high), to: v(end, -0.085, high), high,
      };
    });
    // Who needs the tank, round after round. Never the same chip twice in a row.
    const needs = [rng.int(3)];
    while (needs.length < ROUNDS) needs.push((needs[needs.length - 1] + 1 + rng.int(2)) % 3);
    const fill = new Tank(viz, HOME, FRONT, 0, 0.029, 0.08), body = sim.body('tank'), at = v(HOME, FRONT, SHELF), goal = v(HOME, FRONT, SHELF), last = v(0, 0, 0), spot = new Vector3();
    const face = viz.face(robot, v(0, -0.057, 0.23), 0.06);
    let charge = SUPPLY, rest = 0, on = -1, round = 0, beat = 0, clock = -1, asleep = 0, broken = -1, saved = { gulp: 0, wire: 0, bare: 0 };
    /** Volts that the wire of a chip loses in this beat when no tank helps. */
    const hunger = (i: number) => (i === needs[Math.min(round, ROUNDS - 1)] ? RISE[beat] : round > 0 && i === needs[round - 1] ? FALL[beat] : chips[i].quiet);
    return {
      /** Where the tank should be: at the chip whose line sinks from gulp to gulp. */
      needy: () => [chips[needs[Math.min(round, ROUNDS - 1)]].pos.x - 0.08, FRONT, chips[needs[Math.min(round, ROUNDS - 1)]].row + 0.07] as const,
      round: () => round,
      lost: () => chips.map((c) => c.lost),
      step(dt) {
        controls.dance.enabled = clock < 0 && round < ROUNDS;
        if (controls.dance.enabled && controls.dance.value) clock = 0;

        // Dropped on a wire, the tank stands on it, between the battery and the chip.
        on = chips.findIndex((c) => Math.abs(knob.z - 0.07 - c.row) < 0.08 && knob.x < START + c.wire + 0.14);
        goal.set(knob.x, FRONT, knob.z - 0.07);
        if (on >= 0) goal.set(knob.x > START + chips[on].wire - 0.1 ? START + chips[on].wire - NEAR : Math.max(START + NEAR, knob.x), FRONT, chips[on].row);
        at.x += Math.max(-1.6 * dt, Math.min(1.6 * dt, goal.x - at.x));
        at.z += Math.max(-1.6 * dt, Math.min(1.6 * dt, goal.z - at.z));
        body.place(at);
        // Let go, it is held where it stands, so that the next drag starts there.
        rest = last.equals(knob) ? rest + dt : 0;
        last.copy(knob);
        if (on >= 0 && rest > 0.3) knob.set(goal.x, FRONT, goal.z + 0.07);
        if (on >= 0 && Math.abs(at.z - chips[on].row) > 0.02) on = -1; // not there yet

        const dancing = clock >= 0 && asleep <= 0 && round < ROUNDS, before = clock;
        if (dancing) clock += dt;
        const gulping = dancing && clock > 0.35 && clock < 0.35 + BURST;
        for (let i = 0; i < chips.length; i++) {
          const chip = chips[i], amps = gulping ? chip.gulp : 0;
          if (dancing && before <= 0.35 && clock > 0.35) {
            chip.gulp = hunger(i) / (OHM * chip.wire);
            chip.lost = 0;
          }
          let node = SUPPLY;
          chip.bare = chip.wire;
          if (i === on) {
            // Battery, wire, tank, wire, chip. What the tank gives does not have to come down the first wire.
            const x = at.x - START, first = OHM * Math.max(0.01, x);
            chip.bare = Math.max(0, chip.wire - x);
            node = (SUPPLY / first + charge / INSIDE - amps) / (1 / first + 1 / INSIDE);
            charge += ((node - charge) / INSIDE / FARAD) * dt;
          }
          if (!gulping) continue;
          chip.lost = Math.max(chip.lost, SUPPLY - node + amps * OHM * chip.bare);
          if (asleep <= 0 && chip.lost > SUPPLY - RESET) {
            broken = i;
            asleep = 1.6;
            viz.pop('Reset!', chip.pos, 'danger');
            sfx('pop');
            for (const { grip } of hands) grip.active = false;
            tell(`The ${NAMES[i]} chip lost ${chip.lost.toFixed(1)} V on its wire, and the robot forgot everything.`);
          }
        }
        if (on < 0) charge += (SUPPLY - charge) * 2 * dt;

        if (asleep > 0 && (asleep -= dt) <= 0) {
          if (round > 0) round--;
          broken = -1;
          clock = beat = 0;
          for (const { grip, ball, hand } of hands) {
            ball.place(spot.set(hand.pos.x, hand.pos.y, hand.pos.z - BALL));
            grip.active = true;
          }
        } else if (dancing && clock >= BEAT) {
          clock = 0;
          sfx('tap', 0.5);
          if (++beat === RISE.length) {
            const { gulp, wire, bare } = chips[needs[round]];
            saved = { gulp, wire, bare };
            beat = 0;
            round++;
            sfx('ding');
          }
        }
        const up = dancing ? (beat % 2 ? 1 : -1) : 0;
        sway.push(up * 1.2);
        for (const { side, servo } of hands) {
          const angle = (up === 0 ? 0 : side * up > 0 ? 38 : -12) * DEG;
          servo.ctrl += Math.max(-3 * dt, Math.min(3 * dt, angle - servo.ctrl));
        }
      },
      live(n) {
        const worst = chips.reduce((a, b) => (b.gulp * b.bare > a.gulp * a.bare ? b : a));
        n.I = worst.gulp;
        n.r = OHM;
        n.d = worst.bare;
        n.V_lost = worst.gulp * OHM * worst.bare;
        n.gulp = saved.gulp;
        n.wire = saved.wire;
        n.bare = saved.bare;
      },
      progress: () => Math.min(1, (round + beat / RISE.length) / ROUNDS),
      frame() {
        fill.mesh.position.x = at.x;
        fill.mesh.position.z = at.z + 0.021;
        fill.set((charge - 1.5) / (SUPPLY - 1.5));
        for (let i = 0; i < chips.length; i++) {
          const { name, label, lost, flat, slope, from, bend, to, high, bare, wire } = chips[i], low = i === broken;
          viz.tint(name, low ? QUANTITY.danger : 0x343b52, low ? 0.8 : 0);
          label.color = lost > 0.55 ? 'danger' : 'electric';
          label.number(SUPPLY - lost, 'V', 1);
          bend.x = START + wire - bare;
          to.z = high - SAG * Math.min(lost, 1.2);
          flat.set(from, bend);
          slope.set(bend, to);
        }
        face.mood = broken >= 0 ? 'dizzy' : clock >= 0 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { round, needy } = s.run;
    s.say('One line sinks deeper with every gulp. That chip gets the tank.');
    yield s.tap('dance');
    for (const text of ['', 'Now another one starts to sag: move on.', 'Right up to the chip, or the wire behind the tank still sags.', 'A big gulp through a short wire would do no harm.', 'Follow the sinking line.']) {
      const now = round();
      if (text) s.say(text);
      yield s.wait(1.2);
      yield s.set('tank', needy(), 0.7);
      yield s.until(() => round() > now);
    }
  },
});
