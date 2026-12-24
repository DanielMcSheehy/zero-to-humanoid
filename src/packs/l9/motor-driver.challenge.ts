import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Humanoid, humanoid, RobotFace } from '../../kits/legged/index.ts';
import { Cheer } from './l9-body-robot.ts';

const START = -1.55, WAYS = [1.15, 0.8, 0.8, 0.8] as const; // metres along x, and from pad to pad
const SPEED = 0.5; // m/s
/**
 * One winding, in shares of the motor's full current. R: volts that full current needs, L: how slowly the current
 * follows, E: volts that the spinning motor makes against the driver, per rad/s.
 */
const MOTORS = [{ R: 0.5, L: 0.4, E: 0.2 }, { R: 0.05, L: 0.0045, E: 0.03 }, { R: 1, L: 0.012, E: 0.3 }, { R: 0.05, L: 0.0045, E: 0.03 }] as const;
const SUPPLY = 20; // volts on the same scale
const SPARES = 2; // so often it may fall and go on from the same pad
const PULSE = 0.9; // seconds from one test pulse to the next
const BEHIND = 0.2; // the mean missing current at which a walking driver cuts out: whether a late current carries must not be luck

export default defineChallenge({
  hook: 'The brain asks for current. Somebody has to make it happen.',
  goal: 'Walk to four green pads. Tune the drivers so that the current follows.',
  why: 'Torque is current. A motor driver measures it and corrects it thousands of times a second, or the robot cannot balance.',
  hints: [
    'Compare the two lines. If the current comes late and weak, the driver must correct harder.',
    'If the current jumps up and down and the driver glows, it corrects too hard.',
    'About 16 for the first motors, 2 for the quick ones, 8 for the third. The last ones are quick again.',
  ],
  simplified: 'Motor and driver are a small circuit model for each leg joint, slower than real ones. MuJoCo gets the torque.',
  camera: { from: [START + 1.15, -2.4, 1.05], look: [START + 0.22, 0, 0.62], follow: 'pelvis' },
  mat: { size: [5, 1] },
  controls: {
    gain: { type: 'slider', label: 'Correction', min: 0, max: 30, value: 0, step: 0.5, unit: 'V/A', keys: ['ArrowLeft', 'ArrowRight'] },
    walk: { type: 'hold', label: 'Walk', key: 'Space' },
  },
  mjcf: bench(humanoid({ x: START })),

  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const robot = new Humanoid(sim), cheer = new Cheer(robot), face = new RobotFace(viz, robot);
    const { gain, walk } = controls;
    const drivers = robot.motors.filter((m) => /hip|knee|ankle/.test(m.name)).map((motor) => ({ motor, out: sim.actuator(motor.name), now: 0, volts: 0, drawn: sim.idOf('GEOM', motor.name) >= 0 }));
    const knee = drivers.find((d) => d.motor.name === 'right_knee')!;
    const pad = viz.zone('disc', v(0.26, 0, 0.02), v(START + WAYS[0], 0, 0.02));
    const plot = hud.plot({ label: 'Knee', unit: '%', min: -30, max: 100, seconds: 2, lines: [{ label: 'asked', color: 'signal' }, { label: 'current', color: 'electric' }] });
    const warm = hud.gauge({ label: 'Driver heat', unit: '%', min: 0, max: 100, digits: 0, color: 'danger' });
    const left = hud.gauge({ label: 'Spare drivers', min: 0, max: SPARES, digits: 0, color: 'electric' });
    const says = viz.label('', 'electric'), above = v(0, 0, 0);
    /** The brakes hold the joints, and the drivers send test pulses, until the player walks. */
    let brakes = true, released = true;
    let turn = 0, burn = 0, stop = 0, over = false, clock = 0, shaky = 0, hot = false, happy = 0, asked = 0;
    /** The correction that brought it to each pad. */
    const used = WAYS.map(() => 0);
    /** Seconds until a fallen robot is put back on its feet. Only the way to the next pad starts again. */
    let down = 0, spares = SPARES;
    const brake = () => { brakes = true; released = false; burn = stop = watched = 0; };
    /** Seconds of test pulses since the correction was last changed. Nobody walks before one whole pulse. */
    let watched = 0, tuned = gain.value;
    /** What the leg drivers miss while it walks, smoothed, as a share of full current. */
    let behind = 0;

    return {
      turn: () => turn,
      brakes: () => brakes,
      step(dt) {
        clock += dt;
        happy -= dt;
        if (over && (down -= dt) <= 0) {
          over = false;
          robot.reset();
          pad.pos.x = START + WAYS[turn];
          brake();
          sfx('pop', 0.4);
        }
        const there = robot.com.x > pad.pos.x - 0.12;
        if (!walk.value) released = true;
        watched = gain.value === tuned ? watched + dt : 0;
        tuned = gain.value;
        walk.enabled = !brakes || watched > PULSE;
        if (brakes && released && walk.value && turn < WAYS.length) {
          brakes = false;
          for (let i = 0; i < drivers.length; i++) drivers[i].now = drivers[i].out.ctrl / drivers[i].motor.fullLimit;
        }
        robot.command.forward = walk.value && !there && !brakes && !over ? SPEED : 0;
        if (turn === WAYS.length) cheer.step(dt);
        robot.step();

        const { R, L, E } = MOTORS[Math.min(turn, MOTORS.length - 1)], k = gain.value, pulse = clock % PULSE < PULSE / 2 ? 0.5 : 0;
        let swing = 0, missing = 0;
        for (let i = 0; i < drivers.length; i++) {
          const d = drivers[i], full = d.motor.fullLimit, want = brakes ? pulse : d.out.ctrl / full, before = d.now;
          // The voltage is one step old: measuring and computing take time.
          d.now = Math.max(-1, Math.min(1, d.now + (dt / L) * (d.volts - R * d.now - (brakes ? 0 : E * d.motor.vel))));
          d.volts = over ? 0 : Math.max(-SUPPLY, Math.min(SUPPLY, k * (want - d.now)));
          if (!brakes) {
            missing += Math.abs(want - d.now) / drivers.length;
            d.out.ctrl = d.now * full;
          }
          swing += Math.max(0, (d.now - before) ** 2 - 0.01); // jumps from one measurement to the next
          if (d === knee) asked = want;
        }
        plot.push(100 * asked, 100 * knee.now);
        behind = brakes || over ? 0 : behind + ((missing - behind) * dt) / 0.4;
        shaky += ((swing > 0 ? 1 : 0) - shaky) * Math.min(1, dt / 0.15);
        burn = Math.max(0, Math.min(1, burn + (shaky > 0.3 ? 0.5 : -0.3) * dt));
        if (burn > 0.6 && !hot) { hot = true; sfx('pop', 0.5); if (brakes) tell('It corrects too hard: the current overshoots, back and forth. Less correction.'); }
        if (burn < 0.2) hot = false;

        if (over || turn === WAYS.length) return;
        if (robot.fallen || behind > BEHIND || burn === 1 && !brakes) {
          over = true;
          down = 1.6;
          stop = 0;
          const shook = burn > 0.15, why = shook ? 'The current jumped back and forth, so the legs shook.' : 'The current came late and weak, so the legs did too.';
          if (shook) viz.puff(robot.trunk.pos, undefined, { count: 10, size: 0.03 });
          if (spares-- === 0) { down = Infinity; fail(`${why} And no spare driver is left.`); return; }
          viz.pop(shook ? 'Too hard' : 'Too weak', robot.head.pos, 'danger');
          tell(`${why} Look at the test pulses before you walk.`);
          sfx('thud', 0.6);
          return;
        }
        stop = there && robot.mode === 'stand' ? stop + dt : 0;
        if (stop < 1) return;
        viz.pop(turn < WAYS.length - 1 ? 'New motors!' : 'Smooth!', robot.head.pos, 'goal');
        sfx('ding');
        happy = 1.5;
        used[turn] = gain.value;
        stop = 0;
        if (++turn < WAYS.length) {
          brake();
          pad.pos.x += WAYS[turn];
          viz.puff(robot.trunk.pos, undefined, { count: 12, size: 0.03, spread: 0.5 });
          tell(turn === 1 ? 'It got quick new motors, and the brakes hold it. Look at the test pulses, then walk on.' : turn === 2 ? 'New motors again, neither slow nor quick. Look at the test pulses first.' : 'The last motors. Slow or quick? The test pulses show it.');
        }
      },
      progress: () => (turn + 0.9 * Math.min(1, stop)) / WAYS.length,
      live(n) {
        // Whole percent, so that the sum on the screen adds up.
        n.K = gain.value;
        n.w = Math.round(100 * asked) / 100;
        n.I = Math.round(100 * knee.now) / 100;
        n.U = n.K * (n.w - n.I);
        n.heat = burn;
        n.first = used[0];
        n.second = used[1];
        n.third = used[2];
        n.fourth = used[3];
      },
      frame() {
        warm.set(100 * burn);
        left.set(Math.max(0, spares));
        pad.visible = turn < WAYS.length;
        pad.fill = Math.min(1, stop);
        for (let i = 0; i < drivers.length; i++) {
          if (!drivers[i].drawn) continue;
          const share = Math.abs(drivers[i].now);
          viz.tint(drivers[i].motor.name, burn > 0.15 ? QUANTITY.danger : share > 0.08 ? QUANTITY.electric : 0x2b3350, burn > 0.15 ? 0.3 + 0.7 * burn : 0.8 * share);
        }
        says.visible = brakes && turn < WAYS.length;
        says.text = 'Brakes on, testing';
        above.copy(robot.head.pos).x += 0.3;
        says.at(above, 0.32);
        face.update();
        if (happy > 0 || turn === WAYS.length) face.face.mood = 'happy';
        else if (burn > 0.3) face.face.mood = 'dizzy';
      },
    };
  },

  *solution(s) {
    s.say('Test pulses: weak correction, and the current crawls after the order.');
    yield s.set('gain', 3, 0.6);
    yield s.wait(1.6);
    s.say('Correct harder until the current follows.');
    yield s.set('gain', 16, 1);
    yield s.wait(1.2);
    yield s.hold('walk', () => s.run.turn() === 1);
    s.say('Quick new motors: the same correction overshoots.');
    yield s.wait(1.6);
    yield s.set('gain', 2, 1);
    s.say('A gentle correction is enough for them.');
    yield s.wait(1.4);
    yield s.hold('walk', () => s.run.turn() === 2);
    s.say('Something in between: 2 is weak here, and 16 would overshoot.');
    yield s.wait(1.4);
    yield s.set('gain', 8, 1);
    yield s.wait(1);
    yield s.hold('walk', () => s.run.turn() === 3);
    s.say('It jumps up and down again: quick motors, so correct gently.');
    yield s.wait(1.4);
    yield s.set('gain', 2, 1);
    yield s.wait(1);
    yield s.hold('walk', () => s.run.turn() === 4);
  },
});
