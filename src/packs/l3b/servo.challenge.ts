import { MathUtils, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { around } from './l3b-electric-parts.ts';

const PIVOT = 0.66; // height of the servo shaft
const LONG = 0.24, BORE = 0.036; // the pipe
const BALL = 0.018;
const SWING = 45; // degrees to each side for 1 ms and 2 ms
const GEAR = 4; // turns of the little motor gear for one turn of the shaft
const PACE = MathUtils.degToRad(260); // rad/s, the fastest the servo turns
const EVERY = 2.6; // seconds between two balls
const CUPS = [-0.35, -0.17, 0, 0.17, 0.35] as const;
const ASIDE = [0, 1, 3, 4]; // the cups that a straight pipe misses
const HITS = 6, LOADED = 3; // the weight is hung on the pipe after the third hit
const SPARE = 8; // balls in the scene, used in turn

const teeth = (n: number, r: number, size: number) => around(n, (i, a) =>
  `<geom class="ghost" type="box" size="${size} .009 ${size}" pos="${r * Math.sin(a)} 0 ${r * Math.cos(a)}" euler="0 ${(360 * i) / n} 0" mass=".0005" material="brass"/>`);

export default defineChallenge({
  hook: 'You do not steer this motor. You send it an angle.',
  goal: 'Aim the pipe so that six balls drop into the green cups.',
  why: 'A servo measures its own angle and corrects it all the time. Hobby arms use one in every joint.',
  hints: [
    'Short pulse: left. Long pulse: right. 1.50 ms is the middle.',
    'Set the pulse before the ball drops, and leave it alone. The servo does the rest.',
    'Near cups: about 1.25 and 1.75 ms. Far cups: about 1.05 and 1.95 ms.',
  ],
  camera: { from: [0, -2.05, 0.85], look: [0, 0, 0.39] },
  mat: { size: [1.4, 0.9] },
  controls: {
    pulse: { type: 'slider', label: 'Pulse', min: 1, max: 2, value: 1.5, step: 0.01, unit: 'ms', keys: ['ArrowLeft', 'ArrowRight'] },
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
      ${CUPS.map((x) => `<body pos="${x} 0 0">
        <geom type="box" size=".073 .07 .006" pos="0 0 .006" material="wood"/>
        <geom type="box" size=".004 .07 .05" pos="-.073 0 .05" material="wood"/><geom type="box" size=".004 .07 .05" pos=".073 0 .05" material="wood"/>
        <geom type="box" size=".073 .004 .05" pos="0 .07 .05" material="wood"/><geom type="box" size=".073 .004 .05" pos="0 -.07 .05" material="glass"/>
      </body>`).join('')}
      ${around(SPARE, (i) => `<body name="ball_${i}" pos="${-0.62} ${0.3 - 0.045 * i} ${BALL}"><joint type="free" damping=".0008"/>
        <geom type="sphere" size="${BALL}" mass=".03" contype="3" conaffinity="2" condim="4" friction=".4" solref=".008 .7" material="steel"/></body>`)}
    </worldbody>
    <equality>
      <joint joint1="pinion" joint2="shaft" polycoef="0 ${GEAR} 0 0 0"/>
      <connect name="hung" site1="eye" site2="arm" active="false"/>
    </equality>
    <actuator><position name="servo" joint="shaft" kp="110" kv="4" forcerange="-4 4"/></actuator>`),
  start({ sim, controls, rng, viz, hud, tell, sfx }) {
    // The cup each ball must go to: always another one.
    const order: number[] = [];
    while (order.length < HITS) { const cup = rng.pick(ASIDE); if (cup !== order.at(-1)) order.push(cup); }
    const shaft = sim.joint('shaft'), servo = sim.actuator('servo');
    const weight = sim.body('weight'), hung = sim.equality('hung'), arm = sim.site('arm');
    const balls = Array.from({ length: SPARE }, (_, i) => sim.body(`ball_${i}`));
    const face = viz.face(sim.body('robot'), v(0, -0.046, 0), 0.05);
    const zone = viz.zone('box', v(0.068, 0.065, 0.045), v(CUPS[order[0]], 0, 0.055));
    const wanted = viz.line('player', { width: 0.007 }), twist = viz.twist('torque', { full: 1.5, radius: 0.13 });
    const plot = hud.plot({ label: 'Angle', unit: '°', min: -50, max: 50, seconds: 6, lines: [{ label: 'Sent', color: 'player' }, { label: 'Measured', color: 'signal' }] });
    const effort = hud.gauge({ label: 'Motor torque', unit: 'N m', min: -1.5, max: 1.5, digits: 1, color: 'torque' });
    const feed = v(0, 0, PIVOT + 0.17), hub = v(0, -0.045, PIVOT), tip = new Vector3(), axis = v(0, 0, 0);
    let hits = 0, next = 0, flying = -1, wait = EVERY + 0.6, sad = 0, hardest = 0;
    return {
      hits: () => hits,
      cup: () => CUPS[order[hits]],
      waiting: () => wait > 0.3 && flying < 0,
      step(dt) {
        const angle = MathUtils.degToRad((controls.pulse.value - 1.5) * 2 * SWING);
        servo.ctrl += Math.max(-PACE * dt, Math.min(PACE * dt, angle - servo.ctrl));
        plot.push(MathUtils.radToDeg(angle), MathUtils.radToDeg(shaft.pos));
        sad -= dt;
        if (hits === HITS) return;
        const ball = balls[next % SPARE];
        wait -= dt;
        if (flying < 0 && wait > 0) {
          if (wait < EVERY - 0.8) ball.place(feed);
        } else if (flying < 0) {
          flying = 0;
          sfx('tap');
        } else {
          flying += dt;
          const { x, z } = ball.pos;
          if (z > 0.05 && flying < 1.8) return;
          const cup = CUPS[order[hits]];
          if (z < 0.05 && Math.abs(x - cup) < 0.073) {
            if (hits >= LOADED) hardest = Math.max(hardest, Math.abs(servo.force));
            viz.pop(`${hits + 1} of ${HITS}`, ball.pos, 'goal');
            sfx('ding');
            if (++hits === LOADED) {
              weight.place(arm.pos);
              hung.active = true;
              sfx('thud');
              tell('A weight pulls on the pipe now. Same pulses: the servo pushes back.');
            }
            if (hits < HITS) zone.pos.x = CUPS[order[hits]];
          } else {
            hits = Math.max(0, hits - 1);
            zone.pos.x = CUPS[order[hits]];
            sad = 1.5;
            tell(x < cup ? 'Too far left. A longer pulse turns it right.' : 'Too far right. A shorter pulse turns it left.');
          }
          next++;
          flying = -1;
          wait = EVERY;
        }
      },
      progress: () => hits / HITS,
      live(n) {
        n.k = 2 * SWING;
        n.p_mid = 1.5;
        n.p = controls.pulse.value;
        n.a = n.k * (n.p - n.p_mid);
        n.measured = MathUtils.radToDeg(shaft.pos);
        n.T = hardest;
      },
      frame() {
        const a = MathUtils.degToRad((controls.pulse.value - 1.5) * 2 * SWING);
        tip.set(0.3 * Math.sin(a), -0.045, PIVOT - 0.3 * Math.cos(a));
        wanted.set(hub, tip);
        axis.y = -servo.force;
        twist.set(hub, axis);
        effort.set(servo.force);
        zone.visible = hits < HITS;
        face.mood = hits === HITS ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Pulse length means angle. Turning there is the servo\'s own job.');
    for (let i = 0; i < HITS; i++) {
      if (i === LOADED) s.say('More load, more torque. The same pulse still gives the same angle.');
      const x = s.run.cup();
      yield s.set('pulse', 1.5 + Math.sign(x) * (Math.abs(x) > 0.3 ? 0.45 : 0.25), 0.5);
      yield s.until(() => s.run.hits() > i, 9);
    }
  },
});
