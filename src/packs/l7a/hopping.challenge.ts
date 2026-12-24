import { bench, defineChallenge, QUANTITY, v } from '@kit';

const LEG = 0.36, FOOT = 0.022; // hip to foot with a relaxed spring, radius of the foot
const K = 1300; // N/m
const TRAVEL = 0.2; // of the spring
const PUSH = 0.08, STRONGEST = 130; // the motor moves the upper end of the spring this far, with at most this many newtons
const HEAD = 0.27; // top of the head above the hip
/** Where the bells hang, how high the foot must leave the floor to reach them, and the joules of spring and push together that do it (measured). */
const BELLS = [{ x: -0.72, hop: 0.32, need: 22 }, { x: 0.72, hop: 0.34, need: 23 }] as const;
const ORDER = [0, 1, 0] as const; // the bells one after the other
const LAMPS = { x: 0, half: 0.2, hop: 0.16 }; // a low ceiling between the bells, and the highest hop that fits below it
const EDGE = 1.15;
const HALF = 0.085; // m, the head to its side
const THROWN = 0.4; // s that a robot which hit the lamps still flies back when it is out again
const NEAR = 0.18; // m to the side of a bell that still hits it
const FASTEST = 0.45; // m/s
const STANCE = 0.45; // s: a landing takes less, so after this it stands
const RELOAD = 0.4; // m/s: the motor winds back slowly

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
  goal: 'Ring the left bell, the right one, then the left one again. Mind the lamps!',
  why: 'A running robot stores each landing in springs, so that its motors only replace what one bounce loses.',
  hints: ['One push is not enough. Tap once for every landing.', 'Each landing without a push loses a third of the energy. Use that before the lamps.', 'Stop pushing well before the lamps, slip through, then push at every landing again.'],
  simplified: 'A rail keeps the body upright. The foot feels the floor, so each push waits for the next landing.',
  camera: { from: [0, -3.2, 1.1], look: [0, 0, 0.46] },
  mat: { size: [2 * EDGE, 0.9] },
  controls: {
    push: { type: 'tap', label: 'Push', key: 'Space' },
    go: { type: 'slider', label: 'Move', min: -1, max: 1, value: 0, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="robot" pos="${BELLS[0].x} 0 ${LEG + FOOT}" childclass="ghost">
        <joint name="x" type="slide" axis="1 0 0" range="${-EDGE + 0.1 - BELLS[0].x} ${EDGE - 0.1 - BELLS[0].x}"/>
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
            <geom name="plate" type="cylinder" size=".034 .007" mass=".05" material="player"/>
            <body name="foot" pos="0 0 ${0.13 - LEG}">
              <joint name="spring" type="slide" axis="0 0 1" range="0 ${TRAVEL}" stiffness="${K}" damping="14"/>
              <geom type="cylinder" size=".009 .1" pos="0 0 .1" mass=".03" material="steel"/>
              <geom type="cylinder" size=".03 .005" pos="0 0 .035" mass=".02" material="graphite"/>
              <geom name="foot" type="sphere" size="${FOOT}" mass=".05" conaffinity="1" friction="1.2" priority="1" material="rubber"/>
            </body>
          </body>
        </body>
      </body>
      ${[-1, 1].map((side) => `<geom type="box" size=".012 .12 .05" pos="${side * (EDGE - 0.02)} 0 .05" material="rubber"/>`).join('')}
      ${BELLS.map(bell).join('')}
      <geom type="box" size=".014 .014 .52" pos="0 .3 .52" material="wood"/>
      <geom type="box" size=".012 .16 .012" pos="0 .155 1.03" material="wood"/>
      <geom type="box" size="${LAMPS.half} .03 .008" pos="0 0 1.02" material="wood"/>
      ${[-1.5, -0.5, 0.5, 1.5].map((i) => `<geom type="cylinder" size=".002 ${(1.01 - bellAt(LAMPS.hop) - 0.1) / 2}" pos="${i * 0.09} 0 ${(1.01 + bellAt(LAMPS.hop) + 0.1) / 2}" material="graphite" contype="0" conaffinity="0"/>
      <geom type="cylinder" size=".014 .012" pos="${i * 0.09} 0 ${bellAt(LAMPS.hop) + 0.09}" material="graphite" contype="0" conaffinity="0"/>
      <geom name="lamp_${i}" type="sphere" size=".04" pos="${i * 0.09} 0 ${bellAt(LAMPS.hop) + 0.042}" material="rose" contype="0" conaffinity="0"/>`).join('')}
    </worldbody>
    <actuator>
      <position name="seat" joint="seat" kp="20000" kv="40" forcerange="${-STRONGEST} ${STRONGEST}"/>
      <motor name="hip" joint="hip" ctrlrange="-12 12" ctrllimited="true"/>
    </actuator>`),
  start({ sim, controls, viz, hud, tell, sfx }) {
    const robot = sim.body('robot'), x = sim.joint('x'), z = sim.joint('z'), hip = sim.joint('hip'), seat = sim.joint('seat'), spring = sim.joint('spring');
    const motor = sim.actuator('seat'), swing = sim.actuator('hip'), sole = sim.geom('foot'), floor = sim.geom('floor');
    const plate = sim.body('seat'), foot = sim.body('foot'), bells = BELLS.map((_, i) => sim.joint(`bell_${i}`));
    const { push, go } = controls;
    const weight = robot.mass * 9.81;
    const face = viz.face(robot, v(0, -0.057, HEAD - 0.055), 0.058);
    const coil = viz.spring('energy', { radius: 0.024, turns: 7 }), shove = viz.arrow('force', { scale: 0.001, unit: 'N' });
    const zones = BELLS.map(({ x: at, hop }) => viz.zone('box', v(NEAR, 0.07, 0.012), v(at, 0, bellAt(hop) - 0.006)));
    const edge = bellAt(LAMPS.hop) - 0.004, limit = viz.line('danger', { width: 0.007 });
    limit.set(v(LAMPS.x - LAMPS.half, 0, edge), v(LAMPS.x + LAMPS.half, 0, edge));
    const plot = hud.plot({ label: 'Where the energy is', unit: 'J', min: 0, max: 20, lines: [{ label: 'Spring', color: 'energy' }, { label: 'Hop', color: 'signal' }], seconds: 4 });
    const gauge = hud.gauge({ label: 'Best hop', unit: 'cm', min: 0, max: 45, color: 'signal' });
    const a = v(0, 0, 0), b = v(0, 0, 0), f = v(0, 0, 0);
    let turn = 0, ground = true, pushing = false, waiting = false, since = 0, apex = 0, best = 0, thrown = 0, side = 1, deepest = 0, work = 0, stored = 0, pushed = 0;
    const next = () => BELLS[ORDER[Math.min(turn, ORDER.length - 1)]];
    zones[1].visible = false;

    return {
      turn: () => turn,
      ground: () => ground,
      x: () => x.pos + BELLS[0].x,
      hop: () => apex,
      /** Height of the hop before the last landing. */
      last: () => best,
      /** The hops have died down. */
      rests: () => ground && since > STANCE,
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

        // In the air there is nothing to push against. So the motor waits for the lowest point of a landing, and pushes the whole way up.
        waiting ||= push.value;
        if (waiting && ground && z.vel > -0.03 && motor.ctrl < 0.02) {
          waiting = false;
          pushing = true;
          since = 0;
        } else if (pushing && motor.ctrl === PUSH && (!ground || z.vel <= 0)) pushing = false;
        motor.ctrl += Math.max(-RELOAD * dt, Math.min(3 * dt, (pushing ? PUSH : 0) - motor.ctrl));
        // In the air the leg points to where it must land. The first number keeps the speed (measured), the second corrects it.
        const place = Math.max(-0.12, Math.min(0.12, 0.068 * x.vel + 0.022 * (x.vel - (thrown > 0 ? side * FASTEST : FASTEST * go.value))));
        const aim = -Math.asin(place / LEG);
        // A robot whose hops have died down pulls itself upright above its foot.
        swing.ctrl = !ground ? 60 * (aim - hip.pos) - 2 * hip.vel : since > STANCE ? -60 * hip.pos - 6 * hip.vel : 0;

        plot.push(0.5 * K * spring.pos ** 2, Math.max(0, weight * (z.pos + seat.pos) + 0.5 * robot.mass * z.vel ** 2));
        if (turn === ORDER.length) return;
        // The lamps are made of rubber: they throw the robot back to the side that it came from.
        if (Math.abs(robot.pos.x - LAMPS.x) > LAMPS.half + HALF) {
          side = Math.sign(robot.pos.x - LAMPS.x);
          thrown = Math.max(0, thrown - dt);
        }
        if (thrown === 0 && Math.abs(robot.pos.x - LAMPS.x) < LAMPS.half + HALF && robot.pos.z + HEAD > bellAt(LAMPS.hop)) {
          thrown = THROWN;
          x.vel = side;
          z.vel = -Math.abs(z.vel);
          sfx('thud', 0.6);
          tell('Too high for the lamps! A landing without a push loses a third of the energy.');
          viz.pop('Bonk!', robot.pos, 'danger');
        }
        const now = ORDER[turn];
        if (robot.pos.z + HEAD < bellAt(BELLS[now].hop) || Math.abs(robot.pos.x - BELLS[now].x) > NEAR) return;
        bells[now].vel = 7;
        sfx('ding');
        viz.pop('Ding!', robot.pos, 'goal');
        zones[now].visible = false;
        if (++turn === ORDER.length) return;
        zones[ORDER[turn]].visible = true;
        tell(turn === 1 ? 'Now the right bell. The lamps hang low!' : 'And back to the left bell.');
      },
      progress: () => (turn + (turn < ORDER.length ? 0.9 * Math.min(1, apex / next().hop) : 0)) / ORDER.length,
      live(n) { // whole joules, so that the sum on the strip is right as well
        n.E = Math.round(stored);
        n.W = Math.round(pushed);
        n.A = n.E + n.W;
        n.left = ORDER.length - turn;
        n.need = next().need;
        n.high = 100 * apex;
        return { note: 'Last hop' };
      },
      frame() {
        viz.tint('plate', waiting || (pushing && ground) ? QUANTITY.force : QUANTITY.player, waiting ? 0.5 : 0);
        coil.set(plate.pos, a.copy(foot.pos).sub(plate.pos).multiplyScalar(0.84).add(plate.pos));
        gauge.set(100 * Math.max(best, apex));
        shove.visible = pushing && ground && motor.force > 5;
        if (shove.visible) shove.set(b.copy(plate.pos).setX(plate.pos.x + 0.08), f.set(0, 0, -motor.force));
        face.mood = turn === ORDER.length ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { run } = s;
    s.say('One push at every landing: the spring keeps it, and the next adds more.');
    yield s.wait(0.6);
    for (let i = 0; run.turn() < ORDER.length && i < 80; i++) {
      const way = BELLS[ORDER[run.turn()]].x - run.x(), to = Math.sign(way), lamps = (LAMPS.x - run.x()) * to;
      const coming = run.turn() > 0 && lamps > -0.26, low = run.last() < 0.14;
      if (coming) s.say(low ? 'Now it fits below the lamps.' : 'Too high for the lamps: let some landings go by.');
      else if (run.turn() > 0) s.say('Push at every landing again.');
      yield s.set('go', coming ? (low || lamps > 0.6 ? 0.9 * to : lamps < 0.36 ? -0.3 * to : 0) : Math.max(-0.9, Math.min(0.9, 4 * way)), 0.1);
      yield s.until(() => run.ground());
      if (!coming || run.last() < 0.03 || run.rests()) yield s.tap('push');
      yield s.wait(0.33);
    }
  },
});
