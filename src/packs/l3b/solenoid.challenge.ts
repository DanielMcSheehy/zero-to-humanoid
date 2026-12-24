import { bench, defineChallenge, v } from '@kit';

/** What each robot in the row orders. */
const ORDERS = [1, 2, 1, 3] as const;
const BALLS = 9, R = 0.026;
const TILT = 8, SLOPE = (TILT * Math.PI) / 180;
const GATE = 0.06; // x of the bolt
const FLOOR = 0.52; // height of the chute under the bolt
const STROKE = 0.05; // metres between "out" and "in"
const REST = 0.075; // metres of air left between rod and coil centre when it is out
const CART = 0.36, AWAY = 1.7; // x where a robot waits, and where it goes afterwards
const chute = (x: number) => FLOOR - (x - GATE) * Math.tan(SLOPE);

export default defineChallenge({
  hook: 'A coil has only two moods: on, and off.',
  goal: 'Pulse the coil to give each robot exactly the balls it orders.',
  why: 'Solenoids run door locks, valves and pinball kickers: simple parts that need one wire and good timing.',
  hints: [
    'Power pulls the iron rod up into the coil. Without power, the spring pushes it down.',
    'The rod starts slowly and snaps in at the end: the pull grows as the gap closes.',
    'Hold for about a third of a second: one ball. For more, do it again.',
  ],
  simplified: 'The coil pull is a formula: strong when the rod is close, weak when it is far. Heating is left out.',
  camera: { from: [-0.03, -1.6, 0.75], look: [-0.03, 0, 0.39] },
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
    <geom type="cylinder" size=".014 .4" pos="${GATE} .09 .4" material="steel"/>
    <geom type="cylinder" size=".05 .008" pos="${GATE - 0.39} .06 .008" material="graphite"/>
    <geom type="cylinder" size=".05 .008" pos="${GATE} .09 .008" material="graphite"/>
    <geom type="box" size=".016 .05 .012" pos="${GATE} .05 .78" material="steel"/>
    <geom type="cylinder" size=".04 .006" pos="${GATE} 0 .642" material="graphite" contype="0" conaffinity="0"/>
    <geom type="cylinder" size=".04 .006" pos="${GATE} 0 .752" material="graphite" contype="0" conaffinity="0"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => `<geom name="coil_${i}" type="cylinder" size=".034 .0068" pos="${GATE} 0 ${0.656 + i * 0.0164}" material="brass" contype="0" conaffinity="0"/>`).join('')}
    <body name="rod" pos="${GATE} 0 ${FLOOR + 0.008}">
      <joint name="rod" type="slide" axis="0 0 1" range="0 ${STROKE}" limited="true" stiffness="22" springref="-.025" damping=".5" solreflimit=".006 1"/>
      <geom type="capsule" size=".008" fromto="0 0 .008 0 0 .15" mass=".05" material="iron" friction=".05" priority="2"/>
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

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const rod = sim.joint('rod'), seat = sim.site('seat'), spring = viz.spring('steel', { radius: 0.02, turns: 5 });
    const robots = ORDERS.map((_, i) => sim.body(`robot_${i}`)), balls = Array.from({ length: BALLS }, (_, i) => sim.body(`ball_${i}`));
    const faces = robots.map((r) => viz.face(r, v(0, -0.074, 0.095), 0.045)), at = robots.map((r) => r.pos.clone());
    const pull = viz.arrow('force', { scale: 0.012, unit: 'N' }), order = viz.label('', 'goal');
    const zone = viz.zone('box', v(0.09, 0.07, 0.05), v(CART, 0, 0.215));
    const plot = hud.plot({ label: 'Coil', min: 0, max: 14, seconds: 4, lines: [{ label: 'Pull, N', color: 'force' }, { label: 'Rod, cm', color: 'signal' }] });
    const under = v(GATE, 0, 0.636), from = v(GATE + 0.05, -0.05, 0), up = v(0, 0, 0), full = hold(0.7);
    let turn = 0, served = 0, inside = 0, loose = 0, wasOn = false;
    let passed = 0, before = -1; // balls past the rod: now, and when this pulse began (-1: no pulse)
    let pulses = 0, pulse = 0, longest = 0; // seconds; to tell after a win
    return {
      turn: () => turn,
      inside: () => inside,
      gone: () => loose,
      step(dt) {
        const on = controls.power.value, gap = REST - rod.pos;
        up.z = on ? 14 * (0.037 / (gap + 0.012)) ** 2 : 0;
        rod.push(up.z);
        if (on && !wasOn) {
          pulses++;
          pulse = 0;
        }
        if (on) longest = Math.max(longest, (pulse += dt));
        if (on !== wasOn) sfx('tap', on ? 1 : 0.5);
        if (on && !wasOn) before = passed;
        else if (!on && before >= 0 && rod.pos < 0.01) {
          if (passed === before) tell('Too short: the rod came down before a ball could roll past.');
          before = -1;
        }
        wasOn = on;
        plot.push(up.z, rod.pos * 100);
        // Full robots drive off to the right, the next ones move up.
        for (let i = 0; i < robots.length; i++) {
          const goal = i < turn ? AWAY + (turn - i) * 0.3 : CART - (i - turn) * 0.29, p = at[i];
          p.x = Math.min(goal, p.x + 0.5 * dt);
          robots[i].place(p);
        }
        inside = loose = passed = 0;
        if (turn === ORDERS.length) return;
        const here = at[turn].x === CART;
        for (const { pos } of balls) {
          if (pos.x > GATE + 0.01) passed++;
          if (pos.x > GATE + 0.01 && pos.x < CART + 0.12) loose++;
          if (pos.x < GATE + 0.1) continue;
          if (here && zone.contains(pos)) inside++;
          else if (pos.z < 0.12 && pos.x < CART + 0.3) return fail('A ball fell on the floor. Wait for the next robot.');
        }
        if (inside > ORDERS[turn]) fail(`Too many: this robot ordered ${ORDERS[turn]}. Use a shorter pulse.`);
      },
      progress() {
        if (turn === ORDERS.length) return 1;
        zone.fill = inside / ORDERS[turn];
        served = full(inside === ORDERS[turn] && loose === inside && at[turn].x === CART);
        if (served === 1) {
          sfx('ding');
          viz.pop('Thanks!', zone.pos, 'goal');
          inside = 0;
          turn++;
        }
        return turn / ORDERS.length;
      },
      live(n) {
        n.g = REST + 0.012 - rod.pos;
        n.C = 14 * 0.037 ** 2;
        n.F = n.C / n.g ** 2; // what the coil gives here, once it is on
        n.on = wasOn ? 1 : 0;
        n.pulses = pulses;
        n.longest = longest;
      },
      frame() {
        from.z = seat.pos.z;
        pull.set(from, up);
        spring.set(seat.pos, under);
        const glow = up.z / 14;
        for (let i = 0; i < 6; i++) viz.tint(`coil_${i}`, controls.power.value ? 0x00a896 : 0xc9a86a, controls.power.value ? 0.3 + 0.4 * glow : 0);
        const busy = turn < ORDERS.length;
        zone.visible = order.visible = busy;
        if (busy) {
          const left = ORDERS[turn] - inside;
          order.text = left > 0 ? `${left} more` : 'Full!';
          order.at(at[turn], 0.02);
          order.pos.y = -0.12;
        }
        for (let i = 0; i < faces.length; i++) faces[i].mood = i < turn ? 'happy' : i === turn && inside > 0 ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('A short pulse: the rod snaps in, one ball slips out.');
    for (let i = 0; i < ORDERS.length; i++) {
      if (i === 1) s.say('Two balls: two pulses.');
      if (i === 3) s.say('Three more, and the last robot is happy.');
      for (let n = 1; n <= ORDERS[i]; n++) {
        yield s.hold('power', () => s.run.gone() >= n);
        yield s.wait(0.8);
      }
      yield s.until(() => s.run.turn() > i);
      yield s.wait(0.9);
    }
  },
});
