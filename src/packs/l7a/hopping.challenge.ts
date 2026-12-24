import { bench, defineChallenge, v } from '@kit';

const LEG = 0.36, FOOT = 0.022; // hip to foot with a relaxed spring, radius of the foot
const K = 1300; // N/m
const TRAVEL = 0.2; // of the spring
const PUSH = 0.08, STRONGEST = 130; // the motor moves the upper end of the spring this far, with at most this many newtons
const HEAD = 0.27; // top of the head above the hip
/** Where the bells hang, how high the foot must leave the floor to reach them, and the joules of spring and push together that do it (measured). */
const BELLS = [{ x: -0.45, hop: 0.25, need: 18 }, { x: 0.45, hop: 0.34, need: 23 }] as const;
const EDGE = 0.95;
const NEAR = 0.16; // m to the side of a bell that still hits it
const FASTEST = 0.45; // m/s
const RELOAD = 0.4; // m/s: the motor winds back slowly
const GRACE = 0.15; // s before the landing that a push may come

const bellAt = (hop: number) => LEG + FOOT + HEAD + hop;
const bell = ({ x, hop }: (typeof BELLS)[number], i: number) => `
  <geom type="box" size=".014 .014 ${(bellAt(hop) + 0.16) / 2}" pos="${x} .3 ${(bellAt(hop) + 0.16) / 2}" material="wood"/>
  <geom type="box" size=".012 .16 .012" pos="${x} .155 ${bellAt(hop) + 0.17}" material="wood"/>
  <body name="bell_${i}" pos="${x} 0 ${bellAt(hop) + 0.16}">
    <joint name="bell_${i}" axis="0 1 0" damping=".0015"/>
    <geom type="cylinder" size=".006 .025" pos="0 0 -.025" mass=".02" material="steel"/>
    <geom type="sphere" size=".045" pos="0 0 -.085" mass=".2" material="brass"/>
    <geom type="cylinder" size=".058 .03" pos="0 0 -.115" mass=".2" material="brass"/>
    <geom type="cylinder" size=".068 .006" pos="0 0 -.15" mass=".05" material="brass"/>
  </body>`;

/** One leg with a spring. A weak motor tops the bounce up, if it pushes while the foot is on the floor. */
export default defineChallenge({
  hook: 'This motor is far too weak for a high jump. Its spring is not.',
  goal: 'Ring both bells with the head. The second one hangs higher.',
  why: 'A running robot stores each landing in springs, so that its motors only replace what one bounce loses.',
  hints: ['One push is not enough. Push once at every landing.', 'A push high in the air is lost, and the next landing is wasted too.', 'Higher hops take longer, so slow down your rhythm. Then steer below the second bell.'],
  simplified: 'A rail keeps the body upright, so the robot can only move up, down, left and right.',
  camera: { from: [0, -2.8, 1.05], look: [0, 0, 0.48] },
  mat: { size: [2 * EDGE, 0.9] },
  controls: {
    push: { type: 'tap', label: 'Push', key: 'Space' },
    go: { type: 'slider', label: 'Move', min: -1, max: 1, value: 0, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="robot" pos="${BELLS[0].x} 0 ${LEG + FOOT}" childclass="ghost">
        <joint name="x" type="slide" axis="1 0 0"/>
        <joint name="z" type="slide" axis="0 0 1"/>
        <geom type="box" size=".085 .065 .045" pos="0 0 .065" mass="2.6" material="shell"/>
        <geom type="cylinder" size=".04 .05" euler="90 0 0" mass=".5" material="graphite"/>
        <geom type="cylinder" size=".03 .02" pos="0 0 .125" mass=".1" material="graphite"/>
        <geom type="box" size=".07 .055 .06" pos="0 0 ${HEAD - 0.06}" mass=".6" material="shell"/>
        <body name="leg">
          <joint name="hip" axis="0 1 0" armature=".01" range="-35 35"/>
          <geom type="cylinder" size=".02 .07" pos="0 0 -.09" mass=".15" material="shell"/>
          <body name="seat" pos="0 0 -.13">
            <joint name="seat" type="slide" axis="0 0 -1" range="0 ${PUSH}" armature=".05" damping="3"/>
            <geom type="cylinder" size=".034 .007" mass=".05" material="player"/>
            <body name="foot" pos="0 0 ${0.13 - LEG}">
              <joint name="spring" type="slide" axis="0 0 1" range="0 ${TRAVEL}" stiffness="${K}" damping="14"/>
              <geom type="cylinder" size=".009 .1" pos="0 0 .1" mass=".03" material="steel"/>
              <geom type="cylinder" size=".03 .005" pos="0 0 .035" mass=".02" material="graphite"/>
              <geom name="foot" type="sphere" size="${FOOT}" mass=".05" conaffinity="1" friction="1.2" priority="1" material="rubber"/>
            </body>
          </body>
        </body>
      </body>
      ${BELLS.map(bell).join('')}
    </worldbody>
    <actuator>
      <position name="seat" joint="seat" kp="20000" kv="40" forcerange="${-STRONGEST} ${STRONGEST}"/>
      <motor name="hip" joint="hip" ctrlrange="-12 12" ctrllimited="true"/>
    </actuator>`),
  start({ sim, controls, viz, hud, fail, tell, sfx }) {
    const robot = sim.body('robot'), x = sim.joint('x'), z = sim.joint('z'), hip = sim.joint('hip'), seat = sim.joint('seat'), spring = sim.joint('spring');
    const motor = sim.actuator('seat'), swing = sim.actuator('hip'), sole = sim.geom('foot'), floor = sim.geom('floor');
    const plate = sim.body('seat'), foot = sim.body('foot'), bells = BELLS.map((_, i) => sim.joint(`bell_${i}`));
    const { push, go } = controls;
    const weight = robot.mass * 9.81;
    const face = viz.face(robot, v(0, -0.057, HEAD - 0.055), 0.058);
    const coil = viz.spring('energy', { radius: 0.024, turns: 7 }), shove = viz.arrow('force', { scale: 0.001, unit: 'N' });
    const zones = BELLS.map(({ x: at, hop }) => viz.zone('box', v(NEAR, 0.07, 0.012), v(at, 0, bellAt(hop) - 0.006)));
    const plot = hud.plot({ label: 'Where the energy is', unit: 'J', min: 0, max: 20, lines: [{ label: 'Spring', color: 'energy' }, { label: 'Hop', color: 'signal' }], seconds: 4 });
    const gauge = hud.gauge({ label: 'Best hop', unit: 'cm', min: 0, max: 45, color: 'signal' });
    const a = v(0, 0, 0), b = v(0, 0, 0), f = v(0, 0, 0);
    let turn = 0, ground = true, pushing = false, waiting = false, lost = false, since = 0, apex = 0, best = 0, over = false, deepest = 0, work = 0, stored = 0, pushed = 0;
    zones[1].visible = false;

    return {
      turn: () => turn,
      ground: () => ground,
      x: () => x.pos + BELLS[0].x,
      hop: () => apex,
      step(dt) {
        const touch = sim.touching(sole, floor);
        since += dt;
        if (touch !== ground && since > 0.03) {
          ground = touch;
          if (ground) {
            sfx('tap', 0.5);
            best = apex;
            deepest = work = 0;
          } else {
            apex = 0;
            stored = 0.5 * K * deepest ** 2;
            pushed = Math.max(0, work);
          }
          since = 0;
        }
        if (ground) {
          deepest = Math.max(deepest, spring.pos);
          work += motor.force * seat.vel * dt;
        }
        const up = Math.max(0, foot.pos.z - FOOT);
        if (!ground) apex = Math.max(apex, up);

        // Pressed at a landing or just before it, the motor waits for the lowest point and pushes the whole way up.
        // Pressed high in the air, it pushes against nothing, and the landing pushes it back.
        const soon = (z.vel + Math.sqrt(z.vel ** 2 + 2 * 9.81 * up)) / 9.81 < GRACE;
        if (push.value) {
          if (ground || soon) waiting = true;
          else if (!lost) {
            pushing = lost = true;
            viz.pop('Pushed only air', foot.pos, 'danger');
          }
        }
        if (waiting && !lost && ground && z.vel > -0.03 && motor.ctrl < 0.02) {
          waiting = false;
          pushing = true;
          since = 0;
        } else if (pushing && motor.ctrl === PUSH && (lost ? ground && z.vel > 0 : !ground || z.vel <= 0)) pushing = lost = false;
        motor.ctrl += Math.max(-RELOAD * dt, Math.min(3 * dt, (pushing ? PUSH : 0) - motor.ctrl));
        // In the air the leg points to where it must land. The first number keeps the speed (measured), the second corrects it.
        const place = Math.max(-0.12, Math.min(0.12, 0.068 * x.vel + 0.022 * (x.vel - FASTEST * go.value)));
        const aim = -Math.asin(place / LEG);
        swing.ctrl = ground ? 0 : 60 * (aim - hip.pos) - 2 * hip.vel;

        plot.push(0.5 * K * spring.pos ** 2, Math.max(0, weight * (z.pos + seat.pos) + 0.5 * robot.mass * z.vel ** 2));
        if (over || turn === BELLS.length) return;
        if (Math.abs(robot.pos.x) > EDGE - 0.05) {
          over = true;
          fail('It hopped off the mat.');
          return;
        }
        if (robot.pos.z + HEAD < bellAt(BELLS[turn].hop) || Math.abs(robot.pos.x - BELLS[turn].x) > NEAR) return;
        bells[turn].vel = 7;
        zones[turn].fill = 1;
        sfx('ding');
        viz.pop('Ding!', robot.pos, 'goal');
        if (++turn === BELLS.length) return;
        zones[1].visible = true;
        tell('Now the higher bell.');
      },
      progress: () => (turn + (turn < BELLS.length ? 0.9 * Math.min(1, apex / BELLS[turn].hop) : 0)) / BELLS.length,
      live(n) {
        n.E = stored;
        n.W = pushed;
        n.A = stored + pushed;
        n.left = BELLS.length - turn;
        n.need = BELLS[Math.min(turn, BELLS.length - 1)].need;
        n.high = 100 * apex;
        return { note: 'Last hop' };
      },
      frame() {
        coil.set(plate.pos, a.copy(foot.pos).sub(plate.pos).multiplyScalar(0.84).add(plate.pos));
        gauge.set(100 * Math.max(best, apex));
        shove.visible = pushing && ground && motor.force > 5;
        if (shove.visible) shove.set(b.copy(plate.pos).setX(plate.pos.x + 0.08), f.set(0, 0, -motor.force));
        face.mood = turn === BELLS.length ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { run } = s;
    s.say('One push at every landing: the spring keeps it, and the next adds more.');
    yield s.wait(0.6);
    for (let i = 0; run.turn() < 2 && i < 60; i++) {
      if (run.turn() === 1 && run.x() < BELLS[1].x - 0.24) {
        s.say('Keep pushing on the way.');
        yield s.set('go', 0.8, 0.1);
      } else yield s.set('go', 0, 0.1);
      yield s.until(() => run.ground());
      yield s.tap('push');
      yield s.wait(0.35);
    }
  },
});
