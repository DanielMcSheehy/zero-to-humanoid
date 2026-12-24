import { Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { ART, Tank } from './l4-power-parts.ts';

const SUPPLY = 3.3, RESET = 2.6; // volts: a chip that sees less forgets everything
const OHM = 4, FARAD = 1.2, INSIDE = 0.05; // per metre of thin wire, the tank, and the tank's own resistance
const BEAT = 1.1, BURST = 0.15, BEATS = 3; // seconds, seconds, and how many a dance has
const START = -0.36, ROWS = [0.41, 0.25, 0.09], FRONT = -0.12; // x where the wires leave the battery, their heights, and y in front of the board
const NEAR = 0.03; // metres between a chip and a tank that touches it
const SHOULDER = 0.7, REACH = 0.3, BALL = 0.045;
const NAMES = ['top', 'middle', 'bottom'] as const, HANDS = [{ name: 'left', side: -1 }, { name: 'right', side: 1 }] as const;
const TANKS = ['first', 'second'] as const, HOME = 0.42, SHELF = [0.27, 0.05] as const; // where the tanks wait
const DEG = Math.PI / 180;

/** Three chips: amperes of a gulp, and metres of wire. The first can do without a tank, although its wire is long or its gulp is big. */
type Deal = readonly (readonly [gulp: number, wire: number])[];
const LONG_WIRE: readonly Deal[] = [
  [[0.2, 0.5], [1, 0.3], [0.8, 0.35]], [[0.3, 0.45], [1.2, 0.25], [0.9, 0.35]], [[0.2, 0.45], [0.7, 0.4], [1.2, 0.2]], [[0.3, 0.4], [1, 0.25], [0.7, 0.35]],
];
const BIG_GULP: readonly Deal[] = [
  [[1.4, 0.1], [0.6, 0.4], [0.5, 0.5]], [[1.3, 0.1], [0.5, 0.5], [0.8, 0.35]], [[1.2, 0.1], [0.7, 0.35], [0.6, 0.45]], [[1, 0.1], [0.9, 0.3], [0.5, 0.45]],
];
const ROUNDS = 4;

export default defineChallenge({
  hook: 'Three chips drink in gulps. There are only two tanks left.',
  goal: 'Put the tanks at the chips that would reset, then press Dance. Four rounds.',
  why: 'Every chip on a robot has small capacitors right beside its power pins. Without them it resets at random.',
  hints: ['The label shows how big a gulp is, the wire how far it has to come. Both count.', 'Lost volts = gulp × 4 × metres of bare wire. A chip can spare 0.7 V.', 'Push a tank right up to its chip: the wire behind the tank still loses volts.'],
  simplified: 'The wire and the tanks are a small model, slowed down about a million times. Arms, balls and gravity are MuJoCo.',
  camera: { from: [0, -1.75, 0.72], look: [0, 0, 0.45] },
  mat: { size: [1.14, 0.5] },
  controls: {
    first: { type: 'handle', label: 'Tank 1', at: [HOME, FRONT, SHELF[0] + 0.07], x: [START + 0.03, 0.5], z: [0.1, 0.56], geoms: ['cap_first', 'rim_first'], knob: false },
    second: { type: 'handle', label: 'Tank 2', at: [HOME, FRONT, SHELF[1] + 0.07], x: [START + 0.03, 0.5], z: [0.1, 0.56], geoms: ['cap_second', 'rim_second'], knob: false },
    dance: { type: 'tap', label: 'Dance', key: 'Space' },
  },
  mjcf: bench(`${ART}
    <worldbody>
      <geom class="art" type="box" size=".54 .012 .27" pos="0 -.06 .28" material="mint"/>
      <geom class="art" type="box" size=".045 .035 .22" pos="${START - 0.05} -.1 .25" material="graphite"/><geom class="art" type="box" size=".046 .036 .015" pos="${START - 0.05} -.1 .46" material="brass"/>
      ${SHELF.map((z) => `<geom class="art" type="box" size=".05 .04 .005" pos="${HOME} -.11 ${z - 0.007}" material="graphite"/>`).join('')}
      ${NAMES.map((name, i) => `<body name="chip_${name}" mocap="true" pos="0 ${FRONT + 0.03} ${ROWS[i]}">
        <geom name="chip_${name}" class="art" type="box" size=".04 .016 .04" material="graphite"/>
        ${[-0.025, 0, 0.025].map((z) => `<geom class="art" type="box" size=".05 .004 .005" pos="0 .01 ${z}" material="steel"/>`).join('')}
      </body>`).join('')}
      ${TANKS.map((name, i) => `<body name="tank_${name}" mocap="true" pos="${HOME} ${FRONT} ${SHELF[i]}">
        <geom name="cap_${name}" class="art" type="cylinder" size=".034 .042" pos="0 0 .062" material="glass"/>
        <geom name="rim_${name}" class="art" type="cylinder" size=".038 .01" pos="0 0 .11" material="player"/>
        <geom class="art" type="cylinder" size=".038 .006" pos="0 0 .014" material="player"/>
        <geom class="art" type="cylinder" size=".006 .008" pos="0 0 .004" material="brass"/>
      </body>`).join('')}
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

  start({ sim, controls, viz, tell, fail, sfx, rng }) {
    // Harmless long wires and harmless big gulps, at least one of each, in an order that nobody knows.
    const long = [...LONG_WIRE], big = [...BIG_GULP], draw = (from: Deal[]) => from.splice(rng.int(from.length), 1)[0], rounds: Deal[] = [];
    for (const from of [long, big, rng.pick([long, big]), rng.pick([long, big])]) rounds.splice(rng.int(rounds.length + 1), 0, draw(from));
    const deals = rounds.map((deal) => {
      const order = [0, 1, 2];
      for (let i = 2; i > 0; i--) {
        const k = rng.int(i + 1);
        [order[i], order[k]] = [order[k], order[i]];
      }
      const chips = order.map((k) => ({ gulp: deal[k][0], wire: deal[k][1] })), safe = order.indexOf(0);
      return { chips, safe, shown: (safe + 1 + rng.int(2)) % 3 }; // `shown` is worked out in the strip: a chip that needs a tank
    });

    const robot = sim.body('robot'), sway = sim.joint('sway');
    const hands = HANDS.map(({ name, side }) => ({ side, servo: sim.actuator(`arm_${name}`), grip: sim.equality(`grip_${name}`) }));
    const chips = NAMES.map((name, i) => ({
      name: `chip_${name}`, row: ROWS[i], body: sim.body(`chip_${name}`), least: SUPPLY, charge: SUPPLY, tank: -1, gulp: 0, wire: 0,
      line: viz.line('electric', { width: 0.009 }), label: viz.label('', 'electric'), ruler: viz.label('', 'signal'), pos: v(0, FRONT + 0.03, ROWS[i]), from: v(START, FRONT, ROWS[i]), to: v(0, FRONT, ROWS[i]), text: '',
    }));
    const tanks = TANKS.map((name, i) => ({ knob: controls[name].value, body: sim.body(`tank_${name}`), at: v(HOME, FRONT, SHELF[i]), goal: v(HOME, FRONT, SHELF[i]), last: v(0, 0, 0), rest: 0, fill: new Tank(viz, HOME, FRONT, 0, 0.029, 0.08), level: 1 }));
    const face = viz.face(robot, v(0, -0.057, 0.23), 0.06);
    const spot = new Vector3();
    let round = 0, clock = -1, beats = 0, broken = -1, pause = 0;
    const deal = () => {
      TANKS.forEach((_, i) => tanks[i].knob.set(HOME, FRONT, SHELF[i] + 0.07)); // back on the shelf: every round is a new choice
      deals[round].chips.forEach(({ gulp, wire }, i) => {
        const chip = chips[i], end = START + wire;
        chip.gulp = gulp;
        chip.wire = wire;
        chip.least = chip.charge = SUPPLY;
        chip.text = `${gulp.toFixed(1)} A`;
        chip.body.place(chip.pos.setX(end + 0.05));
        chip.line.set(chip.from, chip.to.setX(end));
        chip.ruler.at(spot.set(Math.min(START + wire / 2, end - 0.13), FRONT, chip.row)).text = `${Math.round(wire * 100)} cm`;
      });
    };
    deal();
    return {
      round: () => round,
      ready: () => clock < 0 && pause <= 0,
      /** Where a tank belongs, worked out from what the labels say. */
      places: () => chips.filter(({ gulp, wire }) => gulp * OHM * wire > SUPPLY - RESET).map(({ wire, row }) => [START + wire, FRONT, row + 0.07] as const),
      step(dt) {
        const ready = clock < 0 && pause <= 0 && broken < 0 && round < ROUNDS;
        controls.first.enabled = controls.second.enabled = controls.dance.enabled = ready;
        if (pause > 0 && (pause -= dt) <= 0 && round < ROUNDS) {
          deal();
          sfx('tap');
          tell('Other chips, other wires. Which two need a tank now?');
        }
        if (ready && controls.dance.value) clock = beats = 0;

        // A tank that is dropped on a wire stands on it, between the battery and the chip.
        for (const chip of chips) chip.tank = -1;
        for (let i = 0; i < tanks.length; i++) {
          const { knob, goal, at, body } = tanks[i], chip = chips.find((c) => Math.abs(knob.z - 0.07 - c.row) < 0.08 && knob.x < START + c.wire + 0.14 && c.tank < 0);
          goal.set(knob.x, FRONT, knob.z - 0.07);
          if (chip) {
            chip.tank = i;
            goal.set(Math.max(START + NEAR, Math.min(START + chip.wire - NEAR, knob.x)), FRONT, chip.row);
          }
          at.x += Math.max(-1.6 * dt, Math.min(1.6 * dt, goal.x - at.x));
          at.z += Math.max(-1.6 * dt, Math.min(1.6 * dt, goal.z - at.z));
          body.place(at);
          // A tank that has been let go is held where it stands, so that the next drag starts there.
          tanks[i].rest = tanks[i].last.equals(knob) ? tanks[i].rest + dt : 0;
          tanks[i].last.copy(knob);
          if (chip && tanks[i].rest > 0.3) knob.set(goal.x, FRONT, goal.z + 0.07);
          tanks[i].level = 1;
        }

        let gulping = false;
        if (clock >= 0 && broken < 0) {
          clock += dt;
          gulping = clock > 0.35 && clock < 0.35 + BURST;
          if (clock >= BEAT) {
            clock = 0;
            sfx('tap', 0.5);
            if (++beats === BEATS) {
              clock = -1;
              beats = 0;
              round++;
              pause = 1;
              sfx('ding');
              viz.pop(`${round} of ${ROUNDS}!`, robot.pos, 'goal');
            }
          }
        }
        const up = clock >= 0 && broken < 0 ? (beats % 2 ? 1 : -1) : 0;
        sway.push(up * 1.2);
        for (let i = 0; i < chips.length; i++) {
          const chip = chips[i], amps = gulping ? chip.gulp : 0;
          let bare = chip.wire, node = SUPPLY;
          if (chip.tank >= 0) {
            // Battery, wire, tank, wire, chip. What the tank gives does not have to come down the first wire.
            const x = tanks[chip.tank].at.x - START, first = OHM * Math.max(0.01, x);
            bare = Math.max(0, chip.wire - x);
            node = (SUPPLY / first + chip.charge / INSIDE - amps) / (1 / first + 1 / INSIDE);
            chip.charge += ((node - chip.charge) / INSIDE / FARAD) * dt;
            tanks[chip.tank].level = (chip.charge - 1.5) / (SUPPLY - 1.5);
          }
          const volts = node - amps * OHM * bare;
          chip.least = clock < 0 ? SUPPLY : Math.min(chip.least, volts);
          if (broken < 0 && volts < RESET) {
            broken = i;
            viz.pop('Reset!', chip.pos, 'danger');
            sfx('pop');
            for (const { grip } of hands) grip.active = false;
            fail(`The ${NAMES[i]} chip reset. ${chip.gulp.toFixed(1)} A through ${Math.round(bare * 100)} cm of bare wire lost ${(chip.gulp * OHM * bare).toFixed(1)} V, and it can spare 0.7 V.`);
          }
        }
        for (const { side, servo } of hands) {
          const angle = (up === 0 ? 0 : side * up > 0 ? 38 : -12) * DEG;
          servo.ctrl += Math.max(-3 * dt, Math.min(3 * dt, angle - servo.ctrl));
        }
      },
      live(n) {
        const now = deals[Math.min(round, ROUNDS - 1)], { gulp, wire } = now.chips[now.shown], bare = now.chips[now.safe];
        n.I = gulp;
        n.r = OHM;
        n.d = wire;
        n.V_lost = gulp * OHM * wire;
        n.shown = now.shown;
        n.left = ROUNDS - round;
        n.gulp = bare.gulp;
        n.wire = bare.wire;
        n.spare = bare.gulp * OHM * bare.wire;
      },
      progress: () => Math.min(1, (round + beats / BEATS) / ROUNDS),
      frame() {
        for (const { fill, level, at } of tanks) {
          fill.mesh.position.x = at.x;
          fill.mesh.position.z = at.z + 0.021;
          fill.set(level);
        }
        for (let i = 0; i < chips.length; i++) {
          const { label, name, least, pos, text, ruler } = chips[i], low = i === broken;
          viz.tint(name, low ? QUANTITY.danger : 0x343b52, low ? 0.8 : 0);
          label.color = low ? 'danger' : 'electric';
          if (clock < 0) label.text = text;
          else label.number(least, 'V', 1);
          label.at(spot.set(pos.x + 0.11, FRONT, pos.z));
          ruler.visible = clock < 0;
        }
        face.mood = broken >= 0 ? 'dizzy' : clock >= 0 || round === ROUNDS ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { ready, places, round } = s.run;
    for (const text of ['Gulp times wire: two of the three would lose more than 0.7 V.', 'A long wire is harmless when the gulp is tiny.', 'A big gulp is harmless on a very short wire.', 'Every deal is a new sum.']) {
      const now = round(), [first, second] = places();
      s.say(text);
      yield s.set('first', first, 0.8);
      yield s.set('second', second, 0.8);
      yield s.wait(0.5);
      yield s.tap('dance');
      yield s.until(() => round() > now);
      if (now < ROUNDS - 1) yield s.until(ready);
    }
  },
});
