import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { TURN, around, lightCoil } from './l3b-electric-parts.ts';

const STEP = TURN / 8; // radians: this simple motor has 8 coils, one is on at a time
const PULLEY = 0.028; // metres: one step moves the belt 22 mm
const TORQUE = .4; // N m that holds the rotor on its coil
const MX = -0.6, MZ = 0.42; // the motor
const HOME = -0.26, RAIL = MZ + PULLEY; // the trolley
const CUPS = [12, 23, 34] as const; // in steps from home
const ORDER = [0, 2, 1] as const; // which cup gets the first, second and third ball
const LIMIT = 4; // seconds for a round
const PAUSE = 0.45; // seconds to stand still and drop
const DROP = 0.15; // the last part of the pause: the ball is out
const SLOW = 8, GENTLE = 42; // steps/s to start with and steps/s² to gain, when ramping
const BALL = 0.017;
const cupX = (cup: number) => HOME + CUPS[cup] * STEP * PULLEY;

export default defineChallenge({
  hook: 'This motor counts its steps. Nobody checks if it really made them.',
  goal: 'Fill the three cups within 4 seconds. Then again with a heavy block on top.',
  why: '3D printers count steps and never look. Push them too fast and every layer after it is shifted.',
  hints: [
    'Too fast and the rotor misses a coil. The count goes on, the trolley does not.',
    'Without the block, 20 steps per second is quick enough and still safe.',
    'The block needs a gentle start: switch the ramp on, then go for 28 steps per second.',
  ],
  simplified: 'It makes 8 steps per turn, a real one 200. The pull between coil and rotor is a formula.',
  camera: { from: [0, -2.05, 0.85], look: [-0.03, 0, 0.3] },
  mat: { size: [1.7, 0.9] },
  controls: {
    rate: { type: 'slider', label: 'Speed', min: 4, max: 36, value: 30, step: 1, unit: 'steps/s', keys: ['ArrowLeft', 'ArrowRight'] },
    ramp: { type: 'toggle', label: 'Gentle ramp', key: 'KeyF' },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".17 .05 .02" pos="${MX} .04 .02" material="graphite"/>
      <geom class="ghost" type="box" size=".05 .03 .14" pos="${MX} .06 .16" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".155 .03" pos="${MX} .05 ${MZ}" euler="90 0 0" material="graphite"/>
      ${around(8, (i, a) => `<geom class="ghost" name="coil_${i}" type="box" size=".026 .024 .024" pos="${MX + 0.127 * Math.sin(a)} 0 ${MZ + 0.127 * Math.cos(a)}" euler="0 ${45 * i} 0"/>`)}
      <body name="rotor" pos="${MX} 0 ${MZ}">
        <joint name="rotor" axis="0 1 0" armature=".0009" damping=".012"/>
        <geom class="ghost" type="box" size=".024 .018 .045" pos="0 0 .046" mass=".05" material="rose"/>
        <geom class="ghost" type="box" size=".024 .018 .045" pos="0 0 -.046" mass=".05" material="sky"/>
        <geom class="ghost" type="cylinder" size="${PULLEY - 0.003} .014" pos="0 -.035 0" euler="90 0 0" mass=".03" material="brass"/>
        <geom class="ghost" type="box" size=".003 .015 ${PULLEY / 2 - 0.002}" pos="0 -.036 ${PULLEY / 2}" mass=".001" material="graphite"/>
      </body>
      <geom class="ghost" type="cylinder" size="${PULLEY - 0.003} .014" pos=".68 -.035 ${MZ}" euler="90 0 0" material="brass"/>
      <geom class="ghost" type="box" size=".03 .02 ${MZ / 2 + 0.02}" pos=".68 .05 ${MZ / 2 + 0.02}" material="graphite"/>
      <geom class="ghost" type="capsule" size=".009" fromto="${MX + 0.15} .04 ${MZ} .68 .04 ${MZ}" material="steel"/>
      <body name="trolley" pos="${HOME} -.035 ${RAIL}">
        <joint name="trolley" type="slide" axis="1 0 0" damping=".3"/>
        <geom class="ghost" type="box" size=".062 .035 .045" pos="0 0 .035" mass=".25" material="shell"/>
        <geom class="ghost" type="box" size=".05 .03 .012" pos="0 0 -.022" mass=".02" material="graphite"/>
        <geom class="ghost" type="cylinder" size=".022 .024" pos="0 0 -.056" mass=".02" material="glass"/>
      </body>
      <geom class="ghost" type="capsule" size=".007" fromto="${HOME} .09 .01 ${HOME} .09 ${RAIL + 0.2}" material="steel"/>
      <geom class="ghost" type="capsule" size=".007" fromto="${HOME} .09 ${RAIL + 0.2} ${HOME} -.035 ${RAIL + 0.2}" material="steel"/>
      <body name="block" pos="${HOME} -.035 ${RAIL + 0.15}">
        <joint name="block" type="slide" axis="1 0 0"/><joint name="drop" type="slide" axis="0 0 1" range="-.035 .01" damping="20"/>
        <geom class="ghost" type="box" size=".055 .035 .035" mass="2.7" material="iron"/>
      </body>
      ${CUPS.map((_, i) => `<body pos="${cupX(i)} -.035 0">
        <geom type="cylinder" size=".05 .006" pos="0 0 .006" material="wood"/>
        ${around(10, (k, a) => `<geom type="box" size=".003 .0155 .04" pos="${0.045 * Math.cos(a)} ${0.045 * Math.sin(a)} .046" euler="0 0 ${36 * k}" material="wood"/>`)}
      </body>`).join('')}
      ${around(6, (i) => `<body name="ball_${i}" pos="${HOME - 0.1 + 0.04 * (i % 3)} .25 ${BALL}"><joint type="free" damping=".0006"/>
        <geom type="sphere" size="${BALL}" mass=".02" friction=".6" condim="6" material="${i < 3 ? 'brass' : 'steel'}"/></body>`)}
    </worldbody>
    <equality>
      <joint joint1="trolley" joint2="rotor" polycoef="0 ${PULLEY} 0 0 0" solref=".004 1"/>
      <joint name="loaded" joint1="block" joint2="trolley" polycoef="0 1 0 0 0" solref=".004 1" active="false"/>
      <joint name="hang" joint1="drop" polycoef="0 0 0 0 0" solref=".01 1"/>
    </equality>`),
  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const rotor = sim.joint('rotor'), trolley = sim.body('trolley');
    const loaded = sim.equality('loaded'), hang = sim.equality('hang');
    const balls = Array.from({ length: 6 }, (_, i) => sim.body(`ball_${i}`));
    const face = viz.face(trolley, v(0, -0.036, 0.038), 0.045);
    const zones = CUPS.map((_, i) => viz.zone('disc', v(0.055, 0, 0.004), v(cupX(i), -0.035, 0.09)));
    const target = viz.arrow('electric', { scale: 1 }), belt = [viz.line('signal', { width: 0.005 }), viz.line('signal', { width: 0.005 })];
    const tag = viz.label('Count 0, real 0', 'signal').at(v(MX + 0.02, -0.2, 0.02));
    const clock = hud.gauge({ label: 'Time', unit: 's', min: 0, max: 8, digits: 1, color: 'signal', goal: [0, LIMIT] });
    const plot = hud.plot({ label: 'Steps', min: 0, max: 40, seconds: 7, lines: [{ label: 'Count', color: 'electric' }, { label: 'Real', color: 'signal' }] });
    const nozzle = new Vector3(), at = new Vector3(), dir = new Vector3(), hub = v(MX, -0.045, MZ);
    let round = 0, playing = 0, leg = -1; // -1 waits for Go, 0..2 goes to a cup, 3 goes home, 4 has finished
    let count = 0, rate = 0, phase = 0, rest = 0, clockTime = 0, slipped = false, real = 0, shownCount = 0, shownReal = 0;
    const rates = [0, 0]; // of the rounds that were won
    return {
      ready: () => controls.go.enabled && leg === -1,
      round: () => round,
      step(dt) {
        const idle = leg === -1;
        controls.rate.enabled = controls.ramp.enabled = controls.go.enabled = idle;
        if (idle && controls.go.value) {
          leg = 0; playing = round; clockTime = 0; rest = 0; rate = 0;
          sfx('pop');
        }
        // The program: so many steps to a cup, drop, next cup. It only counts what it sends.
        if (leg >= 0 && leg < 4) {
          const goal = leg < 3 ? CUPS[ORDER[leg]] : 0, left = Math.abs(goal - count);
          if (leg < 3) clockTime += dt;
          if (rest > 0) {
            rest -= dt;
            if (rest <= 0) leg++;
          } else if (left === 0) {
            if (leg < 3) { rest = PAUSE; phase = 0; rate = 0; } else if (round === 2) leg = 4;
            else { leg = -1; hang.active = false; loaded.active = true; sfx('thud'); }
          } else {
            const top = leg < 3 ? controls.rate.value : 7;
            if (controls.ramp.value) rate = Math.min(top, Math.max(SLOW, rate) + GENTLE * dt, Math.sqrt(SLOW * SLOW + 2 * GENTLE * (left - phase)));
            else rate = top;
            phase += Math.max(rate, 1) * dt;
            if (phase >= 1) { phase -= 1; count += Math.sign(goal - count); }
          }
          if (rest > 0 && rest <= DROP && rest + dt > DROP) sfx('tap');
        }
        // The lit coil pulls the magnet, hardest when it is a quarter turn away. Fast steps leave the current less time to rise.
        const error = count * STEP - rotor.pos;
        rotor.push((TORQUE / (1 + (rate / 60) ** 2)) * Math.sin(error));
        real = Math.round(rotor.pos / STEP);
        if (!slipped && Math.abs(error) > 1.3 * Math.PI) {
          slipped = true;
          sfx('thud');
          viz.pop('Missed!', hub, 'danger');
          tell('The rotor missed steps. The count is wrong now, and nobody notices.');
        }
        plot.push(count, real);
        // The balls ride in the trolley until it is their turn.
        nozzle.copy(trolley.pos).z -= 0.05;
        const gone = leg === -1 ? 0 : Math.min(3, leg + (rest > 0 && rest < DROP ? 1 : 0));
        if (leg <= 3) for (let i = gone; i < 3; i++) { at.copy(nozzle).z += 2.2 * BALL * (i - Math.max(0, leg)); if (round < 2) balls[3 * round + i].place(at); }
        if (leg === 3 && round === playing) judge();
      },
      progress: () => (round === 2 ? 1 : (round + 0.3 * Math.max(0, Math.min(3, leg))) / 2),
      live(n) {
        n.N = count;
        n.s = STEP * PULLEY;
        n.x = n.N * n.s;
        n.lost = slipped ? Math.abs(count - real) : 0;
        n.first = rates[0];
        n.heavy = rates[1];
        n.ramp = controls.ramp.value ? 1 : 0;
      },
      frame() {
        if (count !== shownCount || real !== shownReal) {
          shownCount = count; shownReal = real;
          tag.text = `Count ${count}, real ${real}`;
        }
        const coil = ((count % 8) + 8) % 8;
        for (let i = 0; i < 8; i++) lightCoil(viz, `coil_${i}`, i === coil ? 1 : 0);
        target.set(hub, dir.set(0.1 * Math.sin(count * STEP), 0, 0.1 * Math.cos(count * STEP)));
        for (let i = 0; i < 2; i++) {
          const z = MZ + (i === 0 ? PULLEY : -PULLEY);
          at.set(MX, -0.035, z); dir.set(0.68, -0.035, z);
          belt[i].set(at, dir);
        }
        clock.set(clockTime);
        face.mood = slipped ? 'dizzy' : round === 2 || (leg > 0 && leg < 4) ? 'happy' : 'calm';
      },
    };

    /** After the last drop: are all three balls in their cups, and was it quick enough? */
    function judge(): void {
      let landed = 0;
      for (let i = 0; i < 3; i++) {
        const { x, z } = balls[3 * round + i].pos, inside = Math.abs(x - cupX(ORDER[i])) < 0.045 && z < 0.09;
        if (inside) landed++;
        else if (z < 0.03) return fail('Wrong place: the motor missed steps, but it counted them.');
      }
      if (landed < 3) return;
      if (clockTime > LIMIT) return fail(`Too slow: ${clockTime.toFixed(2)} s. The limit is ${LIMIT} s.`);
      if (slipped) return fail('The motor missed steps, but it counted them.');
      rates[round] = controls.rate.value;
      for (const zone of zones) zone.fill = round === 0 ? 0 : 1;
      viz.pop(round === 0 ? 'All in!' : 'Heavy and exact!', trolley.pos, 'goal');
      sfx('ding');
      if (++round === 1) tell('Now with a heavy block on top, in the same time.');
    }
  },
  *solution(s) {
    s.say('Fast is good, but the rotor must keep up with the coils.');
    yield s.set('rate', 20, 1);
    yield s.wait(0.5);
    yield s.tap('go');
    yield s.until(() => s.run.round() === 1);
    s.say('The block is slow to get going. Ramp up the speed gently.');
    yield s.until(() => s.run.ready());
    yield s.wait(0.4); // a hand is never faster than the controls unlock
    yield s.set('ramp', true);
    yield s.set('rate', 28, 0.7);
    yield s.wait(0.5);
    yield s.tap('go');
    yield s.until(() => s.run.round() === 2);
  },
});
