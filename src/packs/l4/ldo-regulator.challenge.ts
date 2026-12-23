import { bench, defineChallenge, heat, v } from '@kit';
import { ART, Flow, wire } from './l4-power-parts.ts';
import type { Path } from './l4-power-parts.ts';

const BATTERY = 12, OUT = 5; // volts
const ROOM = 25, PER_WATT = 30, WARM_UP = 5, LIMIT = 150, AGAIN = 110; // degrees, degrees per watt, seconds, switches off, and on again
/** What hangs on each cable: amperes, and whether it starts on the quiet rail. */
const PLUGS = [
  { name: 'gyro', label: 'Gyro', x: -0.36, amps: 0.02, quiet: false },
  { name: 'eyes', label: 'Camera', x: 0.02, amps: 0.15, quiet: false },
  { name: 'hoist', label: 'Motor', x: 0.4, amps: 2, quiet: true },
] as const;
const Y = -0.24, QUIET = 0.31, STRONG = 0.09, SOURCE = -0.64; // the two rails in front of the table
const TABLE = 0.4, TRAY = TABLE + 0.2, RISE = 0.26;
const rail = (z: number): Path => [[SOURCE, Y + 0.03, z], [0.58, Y + 0.03, z]];

export default defineChallenge({
  hook: 'Two power rails: one is quiet but weak, one is strong but noisy.',
  goal: 'Drag the plugs so that ball and camera are steady while the crate is up.',
  why: 'Robots feed motors from switching converters, and give gyros, cameras and radios a small quiet LDO.',
  hints: ['See what shakes, and see which box gets hot.', 'An LDO burns off the extra 7 volts as heat. More current, more heat.', 'Motor on the strong rail below, gyro and camera on the quiet rail above.'],
  simplified: 'Volts, noise and heat are a small model, slowed down so that you can see it. Tray, ball, head and hoist are MuJoCo.',
  camera: { from: [0, -2.3, 1], look: [-0.06, 0, 0.43] },
  mat: { size: [1.6, 1] },
  controls: {
    hand: { type: 'grab', label: 'Move a plug', bodies: { gyro: 'Gyro plug', eyes: 'Camera plug', hoist: 'Motor plug' }, maxForce: 12, arrowScale: 0.008 },
  },
  mjcf: bench(`${ART}
    <worldbody>
      <geom type="box" size=".62 .16 .015" pos=".02 .12 ${TABLE - 0.015}" material="wood"/>
      <geom class="art" type="box" size=".6 .13 ${TABLE / 2 - 0.02}" pos=".02 .14 ${TABLE / 2 - 0.02}" material="shell"/>
      ${wire(rail(QUIET), 'brass', 0.009)}${wire(rail(STRONG), 'brass', 0.014)}
      <geom name="ldo" class="art" type="box" size=".05 .03 .04" pos="${SOURCE} ${Y} ${QUIET}" material="graphite"/>
      <geom class="art" type="box" size=".07 .05 .055" pos="${SOURCE} ${Y} ${STRONG}" material="iron"/>
      ${PLUGS.map(({ name, x, quiet }) => `
        <body name="${name}" pos="${x} ${Y} ${quiet ? QUIET : STRONG}" gravcomp="1">
          <joint name="${name}" type="slide" axis="0 0 1" range="${quiet ? STRONG - QUIET : 0} ${quiet ? 0 : QUIET - STRONG}" limited="true" damping="6" armature=".2"/>
          <geom class="art" type="box" size=".05 .024 .03" mass=".2" material="player"/>
          <geom class="art" type="box" size=".022 .04 .012" pos="0 .02 0" material="graphite"/>
          <site name="${name}_plug" pos="0 .02 .02"/>
        </body>
        <site name="${name}_edge" pos="${x} -.06 ${TABLE + 0.008}"/>`).join('')}

      <geom class="art" type="box" size=".018 .018 .1" pos="${PLUGS[0].x} .1 ${TABLE + 0.1}" material="graphite"/>
      <body name="tray" pos="${PLUGS[0].x} .1 ${TRAY}">
        <joint name="tray" axis="0 -1 0" armature=".02" range="-30 30" limited="true"/>
        <geom type="box" size=".15 .05 .006" mass=".15" material="sky"/>
        <geom type="box" size=".15 .004 .012" pos="0 -.05 .01" mass=".02" material="glass"/><geom type="box" size=".15 .004 .012" pos="0 .05 .01" mass=".02" material="glass"/>
      </body>
      <body name="ball" pos="${PLUGS[0].x} .1 ${TRAY + 0.04}"><freejoint/><geom type="sphere" size=".032" mass=".08" material="rose" condim="4" friction="1 .005 .0005"/></body>

      <geom class="art" type="box" size=".07 .05 .07" pos="${PLUGS[1].x} .1 ${TABLE + 0.07}" material="shell"/><geom class="art" type="cylinder" size=".02 .03" pos="${PLUGS[1].x} .1 ${TABLE + 0.16}" material="graphite"/>
      <body name="head" pos="${PLUGS[1].x} .1 ${TABLE + 0.25}">
        <joint name="head" axis="0 0 1" armature=".01"/>
        <geom class="art" type="box" size=".085 .06 .065" mass=".3" material="shell"/><geom class="art" type="cylinder" size=".02 .012" pos="0 -.03 .075" euler="90 0 0" material="graphite"/>
      </body>

      <geom class="art" type="box" size=".012 .02 .28" pos="${PLUGS[2].x - 0.13} .14 ${TABLE + 0.28}" material="shell"/><geom class="art" type="box" size=".012 .02 .28" pos="${PLUGS[2].x + 0.13} .14 ${TABLE + 0.28}" material="shell"/>
      <geom class="art" type="box" size=".142 .02 .012" pos="${PLUGS[2].x} .14 ${TABLE + 0.56}" material="shell"/><geom class="art" type="cylinder" size=".035 .05" pos="${PLUGS[2].x} .11 ${TABLE + 0.5}" euler="90 0 0" material="steel"/>
      <site name="reel" pos="${PLUGS[2].x} .05 ${TABLE + 0.5}"/>
      <body name="crate" pos="${PLUGS[2].x} .06 ${TABLE + 0.063}">
        <joint name="crate" type="slide" axis="0 0 1" range="0 ${RISE}" limited="true" damping="30"/>
        <geom class="art" type="box" size=".07 .06 .06" mass="1.5" material="card"/><site name="lug" pos="0 -.01 .06"/>
      </body>
    </worldbody>
    <tendon>
      <spatial width=".004" material="graphite"><site site="reel"/><site site="lug"/></spatial>
      ${PLUGS.map(({ name }) => `<spatial width=".006" material="rubber"><site site="${name}_plug"/><site site="${name}_edge"/></spatial>`).join('')}
    </tendon>
    <actuator>
      <position name="tray" joint="tray" kp="8" dampratio="1"/><position name="head" joint="head" kp="4" dampratio=".7"/>
      <motor name="crate" joint="crate" ctrlrange="0 40" ctrllimited="true"/>
    </actuator>`),

  start({ sim, controls, viz, hud, tell, sfx, hold, rng }) {
    const hand = controls.hand.value;
    const plugs = PLUGS.map((spec) => ({ ...spec, body: sim.body(spec.name), slide: sim.joint(spec.name), rail: 'none' as 'none' | 'quiet' | 'strong', live: false, sign: viz.label(spec.label, 'player') }));
    const [gyro, eyes, hoist] = plugs;
    const tray = sim.actuator('tray'), head = sim.actuator('head'), motor = sim.actuator('crate'), lift = sim.joint('crate'), ball = sim.body('ball');
    const face = viz.face(sim.body('head'), v(0, -0.062, 0), 0.06), goal = viz.zone('box', v(0.1, 0.08, 0.07), v(PLUGS[2].x, 0.06, TABLE + 0.063 + RISE));
    const flows = [new Flow(viz, rail(QUIET), { size: 0.013 }), new Flow(viz, rail(STRONG), { size: 0.019 })];
    const signs = [viz.label('LDO', 'electric'), viz.label('Buck', 'electric')];
    signs[0].at(v(SOURCE - 0.02, Y - 0.05, QUIET), 0.085);
    signs[1].at(v(SOURCE - 0.05, Y - 0.05, STRONG), 0);
    const plot = hud.plot({ label: 'Volts on each rail', unit: 'V', min: 3.5, max: 6, seconds: 4, lines: [{ label: 'Buck', color: 'danger' }, { label: 'LDO', color: 'electric' }] });
    const gauge = hud.gauge({ label: 'LDO heat', unit: '°C', min: 0, max: 200, color: 'danger', goal: [0, LIMIT] });
    const steady = hold(4), start = v(PLUGS[0].x, 0.1, TRAY + 0.04), hot = v(SOURCE, Y, QUIET + 0.04), up = v(0, 0, 0.5), smoke = { count: 8, size: 0.035, spread: 0.2 };
    let kept = 0, temp = ROOM, cooling = false, noise = 0, slow = 0, lost = 0, told = 0;
    return {
      step(dt) {
        // The switching rail: a ripple plus random spikes. The LDO holds its output flat.
        noise += -noise * 12 * dt + rng.range(-1, 1) * 9 * Math.sqrt(dt);
        slow = Math.sin(sim.time * 21) * 0.5 + Math.max(-1, Math.min(1, noise)) * 0.8;
        let load = 0, strong = 0;
        for (const plug of plugs) {
          const { z } = plug.body.pos, seat = z > (QUIET + STRONG) / 2 ? QUIET : STRONG;
          if (hand.body === plug.name) hand.target.setX(hand.point.x).setY(hand.point.y); // it only goes up and down
          else plug.slide.push(Math.max(-8, Math.min(8, 90 * (seat - z)))); // clicks into the nearest rail
          const now = Math.abs(z - seat) > 0.03 ? 'none' : seat === QUIET ? 'quiet' : 'strong';
          if (now !== plug.rail && now !== 'none' && sim.time > 0.1) sfx('tap');
          plug.rail = now;
          if (now === 'quiet') load += plug.amps;
          if (now === 'strong') strong += plug.amps;
        }
        const watts = cooling ? 0 : (BATTERY - OUT) * load;
        temp += ((ROOM + PER_WATT * watts - temp) / WARM_UP) * dt;
        if (temp > LIMIT && !cooling) {
          cooling = true;
          viz.puff(hot, up, smoke);
          sfx('pop');
          tell(`LDO too hot: ${watts.toFixed(0)} W of heat. It switched itself off.`);
        } else if (temp < AGAIN) cooling = false;
        flows[0].move(cooling ? 0 : (load > 0 ? 0.03 : 0) * dt + load * 0.12 * dt);
        flows[1].move((strong > 0 ? 0.03 : 0) * dt + strong * 0.12 * dt);
        plot.push(OUT + 0.6 * slow, cooling ? 3.5 : OUT);

        for (const plug of plugs) plug.live = plug.rail === 'strong' || (plug.rail === 'quiet' && !cooling);
        // The gyro tells the tray how it is tilted. Noise on its supply becomes a wrong tilt.
        const off = ball.pos.x - PLUGS[0].x, balance = Math.max(-0.2, Math.min(0.2, 1.6 * off + 0.7 * ball.vel.x));
        tray.ctrl = gyro.live ? balance + (gyro.rail === 'strong' ? 0.45 * slow : 0) : 0.3;
        if (ball.pos.z < TRAY - 0.06) {
          lost += dt;
          if (lost > dt && lost < 2.5 * dt && gyro.rail === 'strong') {
            told++;
            tell(told % 2 ? 'The gyro reads noise, so the tray shakes.' : 'Give the gyro a quiet supply.');
          }
          if (lost > 1.2 && gyro.live) {
            lost = 0;
            ball.place(start);
          }
        }
        head.ctrl = eyes.rail === 'strong' ? 0.55 * slow : 0;
        motor.ctrl = hoist.live ? 1.5 * 9.81 + 30 * 0.13 : 0;
      },
      progress() {
        const right = Number(gyro.rail === 'quiet') + Number(eyes.rail === 'quiet') + Number(hoist.rail === 'strong');
        const good = right === 3 && !cooling && lift.pos > RISE - 0.02 && ball.pos.z > TRAY - 0.02;
        goal.fill = kept = steady(good && hand.body === null);
        return right * 0.2 + 0.4 * kept;
      },
      frame() {
        for (const flow of flows) flow.draw();
        for (const plug of plugs) plug.sign.at(plug.body.pos, -0.055);
        viz.tint('ldo', heat((temp - ROOM) / (LIMIT - ROOM)), Math.max(0, Math.min(1, (temp - 60) / 90)));
        signs[0].text = cooling ? 'LDO: off' : 'LDO';
        signs[0].color = cooling ? 'danger' : 'electric';
        gauge.set(temp);
        face.mood = eyes.rail === 'strong' ? 'dizzy' : cooling ? 'worried' : kept > 0 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { sim } = s, lift = sim.joint('crate');
    s.say('The motor cooks the little LDO, and noise shakes the rest.');
    yield s.wait(3);
    const move = function* (name: 'gyro' | 'eyes' | 'hoist', z: number) {
      yield s.drag('hand', name, [sim.body(name).pos.x, Y, z], 0.8);
      yield s.until(() => Math.abs(sim.body(name).pos.z - z) < 0.02);
      yield s.drop('hand');
    };
    s.say('Two amperes belong on the strong rail.');
    yield* move('hoist', STRONG);
    s.say('Gyro and camera need little current, but a quiet one.');
    yield* move('gyro', QUIET);
    yield* move('eyes', QUIET);
    yield s.until(() => lift.pos > RISE - 0.02);
    s.say('Small loads: the LDO stays cool.');
    yield s.wait(8);
  },
});
