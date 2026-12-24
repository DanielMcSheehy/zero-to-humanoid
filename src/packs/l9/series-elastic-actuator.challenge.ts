import { bench, defineChallenge, v } from '@kit';
import { SpiralSpring } from './l9-nerves-parts.ts';

const X = -0.24, Z = 0.62, L = 0.42; // the shoulder; shoulder to hand, metres
const DEG = Math.PI / 180;
const HAND = 0.045, DROP = 0.07; // radius of the hand, how far it hangs below the arm
const TOP = Z - DROP - HAND; // the back when it is half breathed in: then the arm is level
const BAND = 9; // N, more or less
const OUCH = 110; // N
const BREATH = 3.2; // seconds
const STIFF = 250; // N·m/rad, the hardest spring
/** Wanted force in newtons, and how far the back goes up and down with each breath, in metres. */
const ROUNDS = [{ want: 30, breath: 0.018 }, { want: 48, breath: 0.042 }] as const;

export default defineChallenge({
  hook: 'A strong motor with stiff gears gives a terrible massage.',
  goal: 'Press with the green force while the bear breathes. Then a deeper sleep.',
  why: 'A spring between motor and joint softens every bump, and its twist tells the robot how hard it pushes.',
  hints: [
    'Stiff: a tiny move of the back is a huge change in force. Make the spring softer.',
    'A softer spring needs more twist for the same force, so turn the motor further.',
    'First about 45 N·m/rad and 18°. Deep breaths: about 20 N·m/rad and 58°.',
  ],
  simplified: 'The spiral is drawn. The physics has a real spring joint between motor and arm, and gears that never slip.',
  camera: { from: [0.06, -1.95, 0.85], look: [0.06, 0, 0.43] },
  mat: { size: [1.4, 0.8] },
  controls: {
    motor: { type: 'slider', label: 'Motor angle', min: -20, max: 75, value: -20, step: 1, unit: '°', keys: ['ArrowUp', 'ArrowDown'] },
    spring: { type: 'slider', label: 'Spring', min: 10, max: STIFF, value: STIFF, step: 5, unit: 'N·m/rad', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="robot" pos="${X} .12 0">
        <geom class="ghost" type="box" size=".1 .07 .16" pos="0 .02 .16" material="graphite"/>
        <geom class="ghost" type="box" size=".115 .07 .16" pos="0 0 .52" material="shell"/>
        <geom class="ghost" type="cylinder" size=".03 .03" pos="0 0 .71" material="graphite"/>
        <geom class="ghost" type="box" size=".085 .065 .065" pos="0 0 .795" material="shell"/>
        <geom class="ghost" type="cylinder" size=".075 .03" pos="0 -.06 ${Z}" euler="90 0 0" material="graphite"/>
      </body>
      <body name="rotor" pos="${X} 0 ${Z}">
        <joint name="motor" axis="0 1 0" armature=".1"/>
        <geom class="ghost" type="cylinder" size=".028 .035" pos="0 0 0" euler="90 0 0" mass=".1" material="player"/>
        <geom class="ghost" type="box" size=".05 .005 .006" pos=".05 -.055 0" mass=".01" material="player"/>
        <body name="arm" gravcomp="1">
          <joint name="twist" axis="0 1 0" armature=".004" damping=".5"/>
          <geom class="ghost" type="capsule" size=".026" fromto=".13 0 0 ${L} 0 0" mass=".25" material="sky"/>
          <geom class="ghost" type="box" size=".012 .03 .022" pos=".112 -.01 0" mass=".02" material="steel"/>
          <geom class="ghost" type="capsule" size=".02" fromto="${L} 0 0 ${L} 0 ${-DROP}" mass=".05" material="graphite"/>
          <geom name="hand" type="sphere" size="${HAND}" pos="${L} 0 ${-DROP}" mass=".08" material="mint" friction=".1" priority="2" solref=".02 1.2"/>
        </body>
      </body>
      <geom class="ghost" type="box" size=".34 .17 .06" pos=".28 0 .06" material="wood"/>
      <body name="bear" pos="${X + L} 0 ${TOP - 0.15}">
        <joint name="breath" type="slide" axis="0 0 1"/>
        <geom name="back" type="ellipsoid" size=".25 .15 .15" mass="3" rgba=".62 .45 .33 1"/>
      </body>
      <body name="head" pos="${X + L + 0.28} -.02 .23">
        <geom class="ghost" type="sphere" size=".095" rgba=".62 .45 .33 1"/>
        <geom class="ghost" type="sphere" size=".034" pos="-.06 .02 .085" rgba=".5 .35 .26 1"/>
        <geom class="ghost" type="sphere" size=".034" pos=".06 .02 .085" rgba=".5 .35 .26 1"/>
        <geom class="ghost" type="ellipsoid" size=".045 .03 .032" pos="0 -.085 -.035" rgba=".85 .72 .58 1"/>
      </body>
      <geom class="ghost" type="ellipsoid" size=".27 .16 .11" pos="${X + L} 0 .22" rgba=".62 .45 .33 1"/>
      <geom class="ghost" type="capsule" size=".04" fromto="${X + L - 0.18} -.12 .17 ${X + L - 0.26} -.13 .15" rgba=".5 .35 .26 1"/>
      <geom class="ghost" type="capsule" size=".04" fromto="${X + L + 0.12} -.13 .17 ${X + L + 0.18} -.15 .15" rgba=".5 .35 .26 1"/>
    </worldbody>
    <actuator>
      <position name="motor" joint="motor" kp="3000" dampratio="1"/>
      <position name="breath" joint="breath" kp="30000" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const { motor, spring } = controls;
    const rotor = sim.joint('motor'), servo = sim.actuator('motor'), twist = sim.joint('twist'), lungs = sim.actuator('breath');
    const hand = sim.geom('hand'), back = sim.geom('back'), stiffness = sim.model.jnt_stiffness;
    const face = viz.face(sim.body('robot'), v(0, -0.067, 0.795), 0.06), bear = viz.face(sim.body('head'), v(0, -0.09, 0.015), 0.045);
    const coil = new SpiralSpring(0.03, 0.105, 2.25);
    viz.add(coil.object);
    const push = viz.arrow('force', { scale: 0.004, unit: 'N', labelAt: 'tail' });
    const plot = hud.plot({ label: 'Push', unit: 'N', min: 0, max: 100, seconds: 7, lines: [{ label: 'wanted', color: 'goal' }, { label: 'on the bear', color: 'force' }, { label: 'from the twist', color: 'signal' }] });
    const twisted = hud.gauge({ label: 'Spring twist', unit: '°', min: 0, max: 75, color: 'signal' });
    const wanted = viz.label('', 'goal'), at = v(0, 0, 0), down = v(0, 0, 0), sign = v(X + L + 0.3, 0, 0.45);
    const meters = [hold(5), hold(5)];
    rotor.pos = servo.ctrl = motor.value * DEG;
    let turn = 0, depth: number = ROUNDS[0].breath, share = 0, real = 0, clock = 0, low = 999, high = 0, still = 0, happy = 0, hurt = false, before = motor.value + spring.value;

    /** One whole breath without a change: say what is wrong. */
    const advise = () => {
      const { want } = ROUNDS[turn];
      if (high - low > 1.3 * BAND) tell('Each breath changes the force too much. A softer spring evens it out.');
      else if (high < want + BAND && motor.value > 72) tell('The motor is at its end and this spring still gives too little. A bit stiffer.');
      else if (low < want - BAND) tell(high < 1 ? 'Not touching yet. Turn the motor further down.' : 'Too light. Turn the motor further to twist the spring more.');
      else if (high > want + BAND) tell('Too hard. Turn the motor back a little.');
    };

    return {
      turn: () => turn,
      force: () => real,
      step(dt) {
        const k = (stiffness[twist.id] = spring.value);
        servo.ctrl += Math.max(-1.2 * dt, Math.min(1.2 * dt, motor.value * DEG - servo.ctrl));
        clock += dt;
        depth += Math.max(-0.02 * dt, Math.min(0.02 * dt, ROUNDS[Math.min(turn, 1)].breath - depth));
        lungs.ctrl = depth * Math.sin((2 * Math.PI * clock) / BREATH);
        real += (sim.contactForce(hand, back) - real) * Math.min(1, dt / 0.04); // skin and flesh smooth it
        plot.push(ROUNDS[Math.min(turn, 1)].want, real, Math.max(0, (-k * twist.pos) / L));
        happy -= dt;
        if (hurt || turn === ROUNDS.length) return;
        if (real > OUCH) {
          hurt = true;
          viz.pop('Ouch!', back.pos, 'danger');
          fail(k > 60 ? 'The gears do not give way, so the push shot up. Soften the spring.' : 'Far too hard. Turn the motor less.');
          return;
        }
        const { want } = ROUNDS[turn];
        share = meters[turn](Math.abs(real - want) < BAND);
        if (share >= 1) {
          turn++;
          share = 0;
          happy = 2;
          viz.pop('Aah...', back.pos, 'goal');
          sfx('ding');
          if (turn < ROUNDS.length) tell('Deep sleep: deeper breaths, and it wants a firmer push.');
          still = 0; low = 999; high = 0;
          return;
        }
        const now = motor.value + spring.value;
        if (now !== before || Math.abs(motor.value * DEG - servo.ctrl) > 0.02) { before = now; still = 0; low = 999; high = 0; }
        still += dt;
        if (still > 0.5) { // the jump of the change itself does not count
          low = Math.min(low, real);
          high = Math.max(high, real);
        }
        if (still > BREATH + 0.5 && share === 0 && motor.value > -20) { advise(); still = -2; low = 999; high = 0; }
      },
      progress: () => (turn + share) / ROUNDS.length,
      live(n) {
        n.k = spring.value;
        n.a = Math.max(0, -twist.pos);
        n.L = L;
        n.F = (n.k * n.a) / L;
        n.turned = motor.value;
        // How far one deep breath moves the push: with this spring, and with the hardest one.
        n.swing = (2 * ROUNDS[1].breath * n.k) / L ** 2;
        n.stiff = (2 * ROUNDS[1].breath * STIFF) / L ** 2;
      },
      frame() {
        const k = spring.value;
        coil.set(X, -0.045, Z, rotor.pos, rotor.pos + twist.pos, 0.0025 + 0.0085 * Math.sqrt(k / 250));
        at.copy(hand.pos);
        at.z += 0.14 + 0.004 * real;
        at.y = -0.06;
        push.set(at, down.set(0, 0, -real));
        twisted.set(Math.max(0, -twist.pos / DEG));
        wanted.text = turn < ROUNDS.length ? `Wants ${ROUNDS[turn].want} N` : 'Fast asleep';
        wanted.at(sign);
        face.mood = hurt ? 'dizzy' : happy > 0 || share > 0.15 || turn === ROUNDS.length ? 'happy' : 'calm';
        bear.mood = hurt ? 'dizzy' : real > 65 ? 'worried' : share > 0.05 || turn === ROUNDS.length ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Stiff gears first: every breath makes the force jump.');
    yield s.set('motor', 5, 1.2);
    yield s.wait(4);
    s.say('A softer spring gives way. Now the motor must turn further.');
    yield s.set('spring', 45, 0.8);
    yield s.set('motor', 17, 0.8);
    yield s.until(() => s.run.turn() > 0, 12);
    s.say('Deeper breaths: an even softer spring, twisted even more.');
    yield s.set('spring', 20, 0.8);
    yield s.set('motor', 58, 1.2);
    yield s.until(() => s.run.turn() > 1, 14);
  },
});
