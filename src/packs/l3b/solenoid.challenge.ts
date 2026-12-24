import { MathUtils, Quaternion } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** What each robot in the row orders. */
const ORDERS = [1, 2, 2, 2] as const;
/** Metres between rod and coil: for the first robot, and for the others in any order. From 11.9 cm the coil can hardly start the rod. */
const FIRST = 0.087, GAPS = [0.087, 0.114, 0.119];
const SHUT = 0.037; // metres of gap that stay when the rod is in
const COIL = 14 * SHUT ** 2; // N·m²: the pull is this over the gap squared
const BALLS = 9, R = 0.026;
const TILT = 3, SLOPE = (TILT * Math.PI) / 180;
const GATE = 0.06; // x of the bolt
const FLOOR = 0.52; // height of the chute under the bolt
const CART = 0.36, AWAY = 1.7; // x where a robot waits, and where it goes afterwards
const chute = (x: number) => FLOOR - (x - GATE) * Math.tan(SLOPE);

export default defineChallenge({
  hook: 'A coil has only two moods: on, and off.',
  goal: 'Pulse the coil to give each robot exactly the balls it orders. Mind the gap.',
  why: 'Solenoids run door locks, valves and pinball kickers: simple parts that need one wire and good timing.',
  hints: [
    'Power pulls the iron rod up into the coil. Without power, the spring pushes it down.',
    'Look at the gap above the rod. From further away the coil pulls less: a lazy start.',
    'Let go when the first ball rolls. Across a wide gap you have to hold on for longer.',
  ],
  simplified: 'The coil pull is a formula: strong when the rod is close, weak when it is far. The rod is damped, so that you can watch it.',
  camera: { from: [-0.03, -1.7, 0.8], look: [-0.03, 0, 0.43] },
  mat: { size: [1.4, 0.9] },
  controls: { power: { type: 'hold', label: 'Power', key: 'Space' } },
  mjcf: bench(`<default><default class="ball"><geom type="sphere" size="${R}" mass=".04" condim="3" friction=".6 .002 .0001" priority="1" solref=".006 1"/></default></default>
  <worldbody>
    <body name="chute" pos="${GATE} 0 ${FLOOR}" euler="0 ${TILT} 0">
      <geom type="box" size=".34 .036 .006" pos="-.18 0 -.006" material="wood"/>
      <geom type="box" size=".34 .005 .022" pos="-.18 .035 .016" material="wood"/>
      <geom type="box" size=".34 .005 .022" pos="-.18 -.035 .016" material="glass"/>
      <geom type="box" size=".005 .04 .03" pos="-.525 0 .024" material="wood"/>
    </body>
    <geom type="cylinder" size=".014 .29" pos="${GATE - 0.39} .06 .29" material="steel"/>
    <geom type="cylinder" size=".014 .44" pos="${GATE} .09 .44" material="steel"/>
    <geom type="cylinder" size=".05 .008" pos="${GATE - 0.39} .06 .008" material="graphite"/>
    <geom type="cylinder" size=".05 .008" pos="${GATE} .09 .008" material="graphite"/>
    <body name="coil" mocap="true" pos="${GATE} 0 0"><geom type="box" size=".016 .05 .012" pos="0 .05 .826" material="steel"/>
      <geom type="cylinder" size=".04 .006" pos="0 0 .688" material="graphite" contype="0" conaffinity="0"/><geom type="cylinder" size=".04 .006" pos="0 0 .798" material="graphite" contype="0" conaffinity="0"/>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<geom name="coil_${i}" type="cylinder" size=".034 .0068" pos="0 0 ${0.702 + i * 0.0164}" material="brass" contype="0" conaffinity="0"/>`).join('')}
    </body>
    <body name="rod" pos="${GATE} 0 ${FLOOR + 0.008}">
      <joint name="rod" type="slide" axis="0 0 1" range="0 ${FIRST - SHUT}" limited="true" stiffness="8" springref="-.03" damping="7" solreflimit=".006 1"/>
      <geom type="capsule" size=".008" fromto="0 0 .008 0 0 .15" mass=".09" material="iron" friction=".05" priority="2"/>
      <geom type="cylinder" size=".016 .005" pos="0 0 .062" mass=".01" material="player" contype="0" conaffinity="0"/>
      <site name="seat" pos="0 0 .062"/><site name="top" pos="0 0 .15"/>
    </body>
    ${ORDERS.map((_, i) => `<body name="robot_${i}" mocap="true" pos="${CART - i * 0.29} ${i ? -0.02 : 0} 0">
      <geom type="box" size=".09 .07 .07" pos="0 0 .09" material="${['sky', 'mint', 'rose', 'sky'][i]}"/>
      <geom type="box" size=".09 .07 .005" pos="0 0 .165" material="rubber" friction="1"/>
      <geom type="box" size=".005 .07 .045" pos="-.088 0 .21" material="shell"/><geom type="box" size=".005 .07 .045" pos=".088 0 .21" material="shell"/>
      <geom type="box" size=".09 .005 .045" pos="0 .068 .21" material="shell"/><geom type="box" size=".09 .005 .045" pos="0 -.068 .21" material="glass"/>
      <geom type="cylinder" size=".025 .072" pos="-.055 0 .025" euler="90 0 0" material="rubber"/><geom type="cylinder" size=".025 .072" pos=".055 0 .025" euler="90 0 0" material="rubber"/>
    </body>`).join('')}
    ${Array.from({ length: BALLS }, (_, i) => {
      const x = GATE - 0.036 - i * 0.053;
      return `<body name="ball_${i}" pos="${x} 0 ${chute(x) + R / Math.cos(SLOPE) + 0.001}"><freejoint/><geom class="ball" material="brass"/></body>`;
    }).join('')}
  </worldbody>`),

  start({ sim, controls, viz, hud, rng, tell, sfx, hold }) {
    const rod = sim.joint('rod'), seat = sim.site('seat'), top = sim.site('top'), coil = sim.body('coil'), spring = viz.spring('steel', { radius: 0.02, turns: 5 });
    const robots = ORDERS.map((_, i) => sim.body(`robot_${i}`)), balls = Array.from({ length: BALLS }, (_, i) => sim.body(`ball_${i}`));
    const faces = robots.map((r) => viz.face(r, v(0, -0.074, 0.095), 0.045)), at = robots.map((r) => r.pos.clone());
    const left = [...GAPS], gaps = ORDERS.map((_, i) => (i === 0 ? FIRST : left.splice(rng.int(left.length), 1)[0]));
    const pull = viz.arrow('force', { scale: 0.012, unit: 'N', digits: 1 }), order = viz.label('', 'goal'), line = viz.line('signal', { width: 0.004 }), gapLabel = viz.label('', 'signal');
    const zone = viz.zone('box', v(0.09, 0.07, 0.05), v(CART, 0, 0.215));
    const plot = hud.plot({ label: 'Coil', min: 0, max: 14, seconds: 4, lines: [{ label: 'Pull, N', color: 'force' }, { label: 'Gap, cm', color: 'signal' }] });
    const under = v(GATE, 0, 0.636), from = v(GATE + 0.05, -0.05, 0), up = v(0, 0, 0), full = hold(1.3), post = coil.pos.clone(), spot = v(0, 0, 0), still = new Quaternion(), back = v(-2, 0, 0);
    let turn = 0, served = 0, inside = 0, loose = 0, wasOn = false, spilled = 0;
    let gap = FIRST, rest = FIRST; // between rod and coil: now, and with the rod down
    let passed = 0, before = -1; // balls past the rod: now, and when this pulse began (-1: no pulse)
    const start = { from: 0, near: 9, far: 0 }; // seconds from "Power" to the end of the jump, over the narrow and the widest gap: to tell after a win

    /** Everything that left the chute for this robot goes back up behind the others. */
    const refill = () => {
      let queue = balls.reduce((n, { pos }) => n + (pos.x < GATE + 0.01 ? 1 : 0), 0);
      for (const ball of balls) {
        const { x, z } = ball.pos;
        if (x < GATE + 0.01 || x > CART + 0.16 && z > 0.12) continue; // in the chute, or gone with a full robot
        const to = GATE - 0.036 - queue++ * 0.053;
        ball.place(spot.set(to, 0, chute(to) + R / Math.cos(SLOPE) + 0.002), still);
      }
    };
    return {
      turn: () => turn,
      inside: () => inside,
      gone: () => loose,
      step(dt) {
        const here = turn === ORDERS.length || at[turn].x === CART;
        rest += MathUtils.clamp(gaps[Math.min(turn, ORDERS.length - 1)] - rest, -0.05 * dt, 0.05 * dt);
        post.z = rest - FIRST;
        coil.place(post);
        sim.model.jnt_range[2 * rod.id + 1] = rest - SHUT;
        gap = rest - rod.pos;
        const on = controls.power.value && spilled <= 0;
        up.z = on ? COIL / Math.max(gap, 0.03) ** 2 : 0;
        rod.push(up.z);
        if (on !== wasOn) sfx('tap', on ? 1 : 0.5);
        if (on && !wasOn) {
          before = passed;
          if (rod.pos < 0.01) start.from = sim.time; // pressed again on its way: still the same jump
        } else if (!on && before >= 0 && rod.pos < 0.01) {
          if (passed === before) tell(rest > 0.1 ? 'Too short: across this wide gap the rod starts lazily.' : 'Too short: the rod came down before a ball could roll past.');
          before = -1;
        }
        if (on && start.from > 0 && rod.pos > FIRST - SHUT - 0.004) {
          const took = sim.time - start.from;
          if (rest < 0.09) start.near = Math.min(start.near, took);
          else if (rest > 0.117) start.far = Math.max(start.far, took);
          start.from = 0;
          sfx('pop', 0.5);
        }
        // A rod that comes down in front of a ball pushes it back, so that no ball stays wedged under it.
        if (!on) for (const ball of balls) if (ball.pos.x > GATE - 0.031 && ball.pos.x < GATE + 0.006 && ball.pos.z > FLOOR - 0.05 && ball.vel.x > -0.3) ball.push(back);
        wasOn = on;
        plot.push(up.z, gap * 100);
        // Full robots drive off to the right, the next ones move up.
        for (let i = 0; i < robots.length; i++) {
          const goal = i < turn ? AWAY + (turn - i) * 0.3 : CART - (i - turn) * 0.29, p = at[i];
          p.x = Math.min(goal, p.x + 0.5 * dt);
          robots[i].place(p);
        }
        inside = loose = passed = 0;
        if (turn === ORDERS.length) return;
        let lost = false;
        for (const { pos } of balls) {
          if (pos.x > GATE + 0.01) passed++;
          if (pos.x > GATE + 0.01 && pos.x < CART + 0.12) loose++;
          if (pos.x < GATE + 0.1) continue;
          if (here && zone.contains(pos)) inside++;
          else if (pos.z < 0.12 && pos.x < CART + 0.3) lost = true;
        }
        if (spilled > 0) {
          // First the balls go back, then they come to rest. Until then the coil stays off.
          const was = spilled;
          spilled -= dt;
          if (was > 1 && spilled <= 1) refill();
        } else if (lost || inside > ORDERS[turn]) {
          spilled = 2;
          sfx('thud', 0.6);
          tell(lost ? 'A ball fell down. Once more, when the robot is there.' : `Too many: this robot ordered ${ORDERS[turn]}. Once more, with a shorter pulse.`);
        }
      },
      progress() {
        if (turn === ORDERS.length) return 1;
        zone.fill = Math.min(1, inside / ORDERS[turn]);
        // Only with the power off for a while: a hammered button does not stop at the right count.
        served = full(!wasOn && spilled <= 0 && inside === ORDERS[turn] && loose === inside && at[turn].x === CART);
        if (served === 1) {
          sfx('ding');
          viz.pop('Thanks!', zone.pos, 'goal');
          inside = 0;
          if (++turn < ORDERS.length && Math.abs(gaps[turn] - gaps[turn - 1]) > 0.005) tell(gaps[turn] > gaps[turn - 1] ? 'The coil moves up: a wider gap to pull across.' : 'The coil comes down: a narrower gap.');
        }
        return turn / ORDERS.length;
      },
      live(n) {
        n.g = gap;
        n.C = COIL;
        n.F = n.C / n.g ** 2; // what the coil gives here, once it is on
        n.on = wasOn ? 1 : 0;
        n.near = start.near;
        n.far = start.far;
      },
      frame() {
        from.z = seat.pos.z;
        pull.set(from, up);
        spring.set(seat.pos, under);
        line.set(spot.set(GATE - 0.055, -0.04, top.pos.z), post.setY(-0.04).setX(GATE - 0.055).setZ(top.pos.z + gap));
        post.set(GATE, 0, rest - FIRST);
        gapLabel.number(gap * 100, 'cm', 1).at(spot.set(GATE - 0.13, -0.04, top.pos.z + gap / 2));
        const glow = up.z / 14;
        for (let i = 0; i < 6; i++) viz.tint(`coil_${i}`, controls.power.value ? 0x00a896 : 0xc9a86a, controls.power.value ? 0.3 + 0.4 * glow : 0);
        const busy = turn < ORDERS.length;
        zone.visible = order.visible = busy;
        if (busy) {
          const more = ORDERS[turn] - inside;
          order.text = more > 0 ? `${more} more` : more < 0 ? 'Too many' : 'Full!';
          order.at(at[turn], 0.02);
          order.pos.y = -0.12;
        }
        for (let i = 0; i < faces.length; i++) faces[i].mood = i < turn ? 'happy' : i === turn && spilled > 0 ? 'worried' : i === turn && inside > 0 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('A short pulse: the rod snaps in, one ball slips out.');
    for (let i = 0; i < ORDERS.length; i++) {
      if (i === 1) s.say('Look at the gap: the wider it is, the longer the rod takes to start.');
      if (i === 3) s.say('Hold until it has jumped, then let go.');
      for (let n = 1; n <= ORDERS[i]; n++) {
        yield s.hold('power', () => s.run.gone() >= n);
        yield s.wait(0.8);
      }
      yield s.until(() => s.run.turn() > i);
      yield s.wait(1.2);
    }
  },
});
