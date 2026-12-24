import { MathUtils, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { around } from './l3b-electric-parts.ts';

const PIVOT = 0.66; // height of the servo shaft
const LONG = 0.24, BORE = 0.036; // the pipe
const BALL = 0.018, CUP = 0.055; // radius of a ball, half the width of the cup
const MIDDLE = 1.5, EACH = 90; // 1.5 ms is straight down, and every ms more is 90 degrees
const GEAR = 4; // turns of the little motor gear for one turn of the shaft
const PACE = MathUtils.degToRad(260); // rad/s, the fastest the servo turns
const ANGLES = [9, 18, 27, 36, 45]; // degrees to either side, 0.1 ms apart
const LANDS = [0, 0.093, 0.155, 0.222, 0.34, 0.402]; // metres beside the shaft where a ball lands, for each 9 degrees
const HITS = 4, LOADED = 2; // the weight is hung on the pipe after the second hit
const SPARE = 8; // balls in the scene, used in turn

const teeth = (n: number, r: number, size: number) => around(n, (i, a) =>
  `<geom class="ghost" type="box" size="${size} .009 ${size}" pos="${r * Math.sin(a)} 0 ${r * Math.cos(a)}" euler="0 ${(360 * i) / n} 0" mass=".0005" material="brass"/>`);

export default defineChallenge({
  hook: 'You do not steer this motor. You send it an angle.',
  goal: 'Send the pulse for each green angle, so that the ball drops into the cup.',
  why: 'A servo measures its own angle and corrects it all the time. Hobby arms use one in every joint.',
  hints: [
    '1.50 ms is straight down. Shorter turns left, longer turns right.',
    'Every 0.10 ms from the middle turns the pipe by 9 degrees.',
    'For +18 degrees: 18 / 90 = 0.20, so send 1.70 ms. A weight changes nothing.',
  ],
  camera: { from: [0, -2.05, 0.85], look: [0, 0, 0.39] },
  mat: { size: [1.4, 0.9] },
  controls: {
    pulse: { type: 'slider', label: 'Pulse', min: 1, max: 2, value: 1.5, step: 0.01, unit: 'ms', keys: ['ArrowLeft', 'ArrowRight'] },
    send: { type: 'tap', label: 'Send', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default>
      <default class="slick"><geom friction=".1" priority="1" solref=".006 1"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".03 .03 .42" pos="0 .16 .42" material="graphite"/>
      <geom class="ghost" type="box" size=".13 .1 .015" pos="0 .16 .015" material="graphite"/>
      <geom class="ghost" type="box" size=".14 .03 .1" pos="-.03 .1 ${PIVOT + 0.02}" material="sky"/>
      <geom class="ghost" type="cylinder" size=".045 .014" pos="-.11 .06 ${PIVOT + 0.055}" euler="90 0 0" material="steel"/>
      <!-- the feeder, with the robot's head on top -->
      <geom class="slick" type="box" size=".006 .03 .04" pos="-.03 0 ${PIVOT + 0.17}" material="steel"/>
      <geom class="slick" type="box" size=".006 .03 .04" pos=".03 0 ${PIVOT + 0.17}" material="steel"/>
      <geom class="slick" type="box" size=".036 .006 .04" pos="0 .03 ${PIVOT + 0.17}" material="steel"/>
      <geom class="slick" type="box" size=".036 .004 .04" pos="0 -.03 ${PIVOT + 0.17}" material="glass"/>
      <geom class="ghost" type="box" size=".008 .05 .008" pos=".06 .09 ${PIVOT + 0.17}" material="graphite"/>
      <geom class="ghost" type="box" size=".03 .008 .008" pos=".05 .045 ${PIVOT + 0.17}" material="graphite"/>
      <body name="robot" pos=".15 .1 ${PIVOT + 0.19}">
        <geom class="ghost" type="box" size=".07 .045 .05" material="shell"/>
        <geom class="ghost" type="cylinder" size=".02 .06" pos="-.03 0 -.08" material="graphite"/>
        <geom class="ghost" type="box" size=".05 .03 .012" pos="-.03 0 -.07" material="graphite"/>
        <geom class="ghost" type="capsule" size=".004" fromto=".03 0 .05 .045 0 .1" material="graphite"/>
        <geom class="ghost" type="sphere" size=".011" pos=".046 0 .104" material="rose"/>
      </body>
      <body name="pinion" pos="-.11 .037 ${PIVOT + 0.055}">
        <joint name="pinion" axis="0 1 0" damping=".0002"/>
        <geom class="ghost" type="cylinder" size=".02 .009" euler="90 0 0" mass=".01" material="brass"/>${teeth(8, 0.022, 0.0045)}
        <geom class="ghost" type="sphere" size=".006" pos="0 -.01 .012" mass=".001" material="graphite"/>
      </body>
      <body name="pipe" pos="0 0 ${PIVOT}">
        <joint name="shaft" axis="0 -1 0" armature=".01" damping=".05" range="-60 60"/>
        <geom class="ghost" type="cylinder" size=".092 .009" pos="0 .037 0" euler="90 0 0" mass=".05" material="brass"/>
        <body pos="0 .037 0">${teeth(32, 0.094, 0.005)}</body>
        <geom class="slick" type="box" size=".005 .034 ${LONG / 2}" pos="${-BORE} 0 ${-LONG / 2}" mass=".05" material="shell"/>
        <geom class="slick" type="box" size=".005 .034 ${LONG / 2}" pos="${BORE} 0 ${-LONG / 2}" mass=".05" material="shell"/>
        <geom class="slick" type="box" size=".036 .005 ${LONG / 2}" pos="0 .029 ${-LONG / 2}" mass=".03" material="shell"/>
        <geom class="slick" type="box" size=".036 .003 ${LONG / 2}" pos="0 -.032 ${-LONG / 2}" mass=".03" material="glass"/>
        <geom class="slick" type="box" size=".024 .034 .004" pos="-.06 0 .005" euler="0 12 0" mass=".01" material="shell"/>
        <geom class="slick" type="box" size=".024 .034 .004" pos=".06 0 .005" euler="0 -12 0" mass=".01" material="shell"/>
        <geom class="ghost" type="capsule" size=".007" fromto="0 -.04 ${0.03 - LONG} .16 -.04 ${0.03 - LONG}" mass=".02" material="steel"/>
        <site name="arm" pos=".155 -.04 ${0.03 - LONG}"/>
      </body>
      <body name="weight" pos=".58 -.18 .05"><joint type="free" damping=".02"/>
        <geom class="ghost" type="box" size=".04 .035 .035" pos="0 0 -.06" mass=".45" material="iron"/>
        <geom class="ghost" type="cylinder" size=".004 .028" pos="0 0 -.015" mass=".01" material="steel"/>
        <geom type="box" size=".036 .032 .006" conaffinity="0" pos="0 0 -.044" mass=".01" material="iron"/>
        <site name="eye" pos="0 0 .01"/>
      </body>
      <body name="cup" mocap="true" pos=".3 0 0">
        <geom type="box" size="${CUP} .07 .006" pos="0 0 .006" material="wood"/>
        <geom type="box" size=".004 .07 .05" pos="${-CUP} 0 .05" material="wood"/><geom type="box" size=".004 .07 .05" pos="${CUP} 0 .05" material="wood"/>
        <geom type="box" size="${CUP} .004 .05" pos="0 .07 .05" material="wood"/><geom type="box" size="${CUP} .004 .05" pos="0 -.07 .05" material="glass"/>
      </body>
      ${around(SPARE, (i) => `<body name="ball_${i}" pos="${-0.62} ${0.3 - 0.045 * i} ${BALL}"><joint type="free" damping=".0008"/>
        <geom type="sphere" size="${BALL}" mass=".03" contype="3" conaffinity="2" condim="4" friction=".4" solref=".008 .7" material="steel"/></body>`)}
    </worldbody>
    <equality>
      <joint joint1="pinion" joint2="shaft" polycoef="0 ${GEAR} 0 0 0"/>
      <connect name="hung" site1="eye" site2="arm" active="false"/>
    </equality>
    <actuator><position name="servo" joint="shaft" kp="110" kv="4" forcerange="-4 4"/></actuator>`),
  start({ sim, controls, rng, viz, hud, tell, sfx }) {
    const shaft = sim.joint('shaft'), servo = sim.actuator('servo'), cup = sim.body('cup');
    const weight = sim.body('weight'), hung = sim.equality('hung'), arm = sim.site('arm');
    const balls = Array.from({ length: SPARE }, (_, i) => sim.body(`ball_${i}`));
    const face = viz.face(sim.body('robot'), v(0, -0.046, 0), 0.05);
    const zone = viz.zone('box', v(CUP - 0.005, 0.065, 0.045), v(0, 0, 0.055));
    const asked = viz.line('electric', { width: 0.007 }), mark = viz.line('goal', { width: 0.01 }), down = viz.line('signal', { width: 0.004 });
    const wanted = viz.label('', 'goal'), twist = viz.twist('torque', { full: 1.5, radius: 0.13 });
    const plot = hud.plot({ label: 'Angle', unit: '°', min: -50, max: 50, seconds: 6, lines: [{ label: 'Asked', color: 'electric' }, { label: 'Measured', color: 'signal' }] });
    const effort = hud.gauge({ label: 'Motor torque', unit: 'N m', min: -1.5, max: 1.5, digits: 1, color: 'torque' });
    const feed = v(0, 0, PIVOT + 0.17), hub = v(0, -0.045, PIVOT), tip = new Vector3(), end = new Vector3(), axis = v(0, 0, 0);
    let hits = 0, tries = 0, goal = 0, state: 'ready' | 'turn' | 'fall' | 'rest' = 'ready', t = 0, sent = MIDDLE, angle = 0, sad = 0, hardest = 0;

    /** A new cup, much nearer or further than the last one. */
    const place = () => {
      const old = goal;
      while (Math.abs(Math.abs(goal) - Math.abs(old)) < 15) goal = rng.pick(ANGLES) * (rng.next() < 0.5 ? -1 : 1);
      const x = Math.sign(goal) * LANDS[Math.abs(goal) / 9];
      cup.place(tip.set(x, 0, 0));
      zone.pos.x = x;
      wanted.text = `${goal > 0 ? '+' : '\u2212'}${Math.abs(goal)}°`;
      state = 'ready';
      t = 0;
      controls.pulse.enabled = controls.send.enabled = true;
    };
    place();
    return {
      ready: () => state === 'ready' && t > 0.5,
      goal: () => goal,
      step(dt) {
        t += dt;
        sad -= dt;
        if (state === 'ready' && controls.send.value && hits < HITS) {
          sent = controls.pulse.value;
          angle = EACH * (sent - MIDDLE);
          state = 'turn';
          t = 0;
          controls.pulse.enabled = controls.send.enabled = false;
          sfx('tap');
        }
        const want = MathUtils.degToRad(angle), ball = balls[tries % SPARE];
        servo.ctrl += Math.max(-PACE * dt, Math.min(PACE * dt, want - servo.ctrl));
        plot.push(angle, MathUtils.radToDeg(shaft.pos));
        if (state === 'ready' || state === 'turn') {
          ball.place(feed);
          if (state === 'turn' && t > 0.8) { state = 'fall'; t = 0; }
        } else if (state === 'fall') {
          const { x, z } = ball.pos;
          if (z > 0.05 && t < 1.8) return;
          if (z < 0.05 && Math.abs(x - zone.pos.x) < CUP) hit();
          else miss();
          tries++;
          state = 'rest';
          t = 0;
        } else if (t > 0.9 && hits < HITS) place();
      },
      progress: () => hits / HITS,
      live(n) {
        n.k = EACH;
        n.p_mid = MIDDLE;
        n.p = sent;
        n.a = angle;
        n.measured = MathUtils.radToDeg(shaft.pos);
        n.T = hardest;
      },
      frame() {
        const a = MathUtils.degToRad(angle), g = MathUtils.degToRad(goal);
        asked.set(hub, tip.set(0.3 * Math.sin(a), -0.045, PIVOT - 0.3 * Math.cos(a)));
        mark.set(tip.set(0.27 * Math.sin(g), -0.05, PIVOT - 0.27 * Math.cos(g)), end.set(0.37 * Math.sin(g), -0.05, PIVOT - 0.37 * Math.cos(g)));
        wanted.at(tip.set(0.42 * Math.sin(g), -0.05, PIVOT - 0.42 * Math.cos(g)));
        down.set(tip.set(0, -0.05, PIVOT - 0.27), end.set(0, -0.05, PIVOT - 0.37));
        axis.y = -servo.force;
        twist.set(hub, axis);
        effort.set(servo.force);
        zone.fill = state === 'rest' && sad <= 0 ? 1 : 0;
        face.mood = hits === HITS ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
    };

    function hit(): void {
      hits++;
      if (hung.active) hardest = Math.max(hardest, Math.abs(servo.force));
      viz.pop(`${hits} of ${HITS}`, zone.pos, 'goal');
      sfx('ding');
      if (hits === LOADED && !hung.active) {
        weight.place(arm.pos);
        hung.active = true;
        sfx('thud');
        tell('A weight pulls on the pipe now. Does that change the pulse?');
      }
    }
    function miss(): void {
      hits = Math.max(0, hits - 1);
      sad = 1.5;
      sfx('fail', 0.5);
      tell(`${sent.toFixed(2)} ms asked for ${Math.round(angle)}°. The green angle was ${goal}°. Here is a new one.`);
    }
  },
  *solution(s) {
    for (let i = 0; i < HITS; i++) {
      yield s.until(() => s.run.ready());
      const goal = s.run.goal(), pulse = MIDDLE + goal / EACH;
      s.say(i === LOADED ? `The weight changes nothing: ${goal} / 90 + 1.5 = ${pulse.toFixed(2)} ms.` : `${goal} degrees / 90 = ${(goal / EACH).toFixed(2)} ms from the middle: ${pulse.toFixed(2)} ms.`);
      yield s.set('pulse', pulse, 0.8);
      yield s.wait(0.4);
      yield s.tap('send');
      yield s.until(() => !s.run.ready());
    }
    yield s.until(() => s.run.progress() === 1);
  },
});
