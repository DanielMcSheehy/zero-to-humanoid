import { bench, defineChallenge, v } from '@kit';
import { chuckJaws, HAND_SETUP } from './l8b-fingers-hands.ts';

const HALF = 0.012, FACE = 0.16; // m: half a wheel's thickness; height of the chuck
const NUT = 0.036, SIDE = NUT * Math.tan(Math.PI / 6); // m: from the middle of the nut to a flat side, and half as long as one
const DEG = Math.PI / 180;
/** Three of these make a nut. */
const plate = (half: string, turn: number, material: string) => `<geom type="box" size="${half} ${HALF}" euler="0 0 ${turn}" mass=".13" material="${material}"/>`;
const WHEELS = [
  { kg: 0.42, material: 'brass', geoms: () => `<geom type="cylinder" size=".044 ${HALF}" mass=".42" material="brass"/>` },
  { kg: 0.36, material: 'rose', geoms: () => `<geom type="cylinder" size=".036 ${HALF}" mass=".34" material="rose"/>
    ${[1, 2].map((i) => `<body name="handle_${i}"><joint name="handle_${i}" axis="0 0 1" armature=".0001" damping=".02"/><geom name="handle_${i}" type="box" size=".008 .004 ${HALF - 0.002}" pos=".043 0 0" mass=".01" material="shell"/></body>`).join('')}` },
  { kg: 0.39, material: 'steel', geoms: () => [0, 60, 120].map((turn) => plate(`${NUT} ${SIDE}`, turn, 'steel')).join('') },
] as const;
const RACK = 0.2, WAIT = -0.2, OFF = 0.01; // m: x of the rack, and of the wheels that wait; how far beside the middle a wheel comes down
const FAST = 27; // rad/s
const RING = 0.088; // m, where the player holds a jaw
const NEAR = 38 * DEG; // two jaws cannot stand closer

export default defineChallenge({
  hook: 'Spin a wheel 1 cm off its centre, and the whole robot shakes.',
  goal: 'Place the jaws so that they push three wheels to the middle. A miss costs one.',
  why: 'Three jaws moving together push any round part to the middle, so lathes and robots need no aiming.',
  hints: ['Watch where the wheel goes when the jaws close. No jaw there?', 'Spread them all around: no gap between two jaws may reach half a circle.', 'The nut has six flat sides. Put a jaw on every second one.'],
  camera: { from: [0, -0.42, 0.54], look: [0, -0.005, 0.12] },
  mat: { size: [0.56, 0.4] },
  controls: {
    jaw: { type: 'grab', label: 'Move', bodies: { jaw_1: 'Jaw 2', jaw_2: 'Jaw 3' }, maxForce: 0.4, plane: 'level', arrowScale: 0.05 },
    spin: { type: 'hold', label: 'Close and spin', key: 'Space' },
  },
  mjcf: () => {
    const hand = chuckJaws();
    return bench(`${HAND_SETUP}
      <worldbody>
        <geom class="look" type="box" size=".07 .07 .01" pos="0 0 .01" material="graphite"/>
        <body name="robot" pos="0 0 .07">
          <joint name="shake_x" type="slide" axis="1 0 0" stiffness="3700" damping="9"/>
          <joint name="shake_y" type="slide" axis="0 1 0" stiffness="3700" damping="9"/>
          <geom class="look" type="box" size=".05 .045 .04" mass="1.4" material="shell"/>
          ${[-1, 1].flatMap((x) => [-1, 1].map((y) => `<geom class="look" type="capsule" size=".006" fromto="${x * 0.045} ${y * 0.04} -.03 ${x * 0.055} ${y * 0.052} -.052" material="steel"/>`)).join('')}
          <body name="wrist" pos="0 0 ${FACE - 0.1}" euler="180 0 0">
            <joint name="spin" axis="0 0 -1" armature=".004" damping=".001"/>
            ${hand.body}
          </body>
        </body>
        <geom type="box" size=".06 .06 .01" pos="${RACK} 0 .01" material="stone"/>
        ${WHEELS.map(({ geoms }, i) => `<body name="wheel_${i}" pos="${WAIT} ${0.1 - 0.11 * i} ${HALF}"><freejoint/>
          ${geoms().replaceAll('<geom ', '<geom friction=".06" priority="1" solref=".004 1" ')}
          <geom class="look" type="cylinder" size=".015 ${HALF + 0.001}" mass=".001" material="graphite"/>
          <geom class="look" type="cylinder" size=".005 ${HALF + 0.0015}" pos=".026 0 0" mass=".0001" material="shell"/></body>`).join('')}
      </worldbody>${hand.sections}
      <actuator><velocity name="spin" joint="spin" kv=".12" forcerange="-1.2 1.2"/></actuator>`);
  },
  start({ sim, controls, viz, hud, rng, tell, sfx, hold }) {
    const motor = sim.actuator('grip'), servo = sim.actuator('spin'), spin = sim.joint('spin'), slide = sim.joint('jaw_0'), seats = [0, 1, 2].map((i) => sim.actuator(`seat_${i}`));
    const robot = sim.body('robot'), sx = sim.joint('shake_x'), sy = sim.joint('shake_y');
    const wheels = WHEELS.map(({ kg }, i) => ({ kg, body: sim.body(`wheel_${i}`) })), pads = [0, 1, 2].map((i) => sim.geom(`pad_${i}`)), stubs = [1, 2].map((i) => sim.joint(`handle_${i}`)), stubGeoms = [1, 2].map((i) => sim.geom(`handle_${i}`));
    const face = viz.face(robot, v(0, -0.049, 0.005), 0.042), turning = viz.twist('velocity', { full: FAST, radius: 0.12 });
    const off = hud.gauge({ label: 'Off centre', unit: 'mm', min: 0, max: 15, color: 'danger', digits: 1, goal: [0, 1] });
    const shaking = hud.gauge({ label: 'Shake', unit: 'mm', min: 0, max: 4, color: 'danger', digits: 1, goal: [0, 0.8] });
    const middle = viz.line('signal', { width: 0.002 }), low = v(0, 0, 0), high = v(0, 0, 0), axis = v(0, 0, 0), over = v(0, 0, 0), seat = v(0, 0, 0), up = v(0, 0, 1), quat = robot.quat.clone();
    const steady = hold(1.6), hand = controls.jaw.value;
    /** Where the jaws stand on the chuck, counter-clockwise from the first one, which stays. */
    const at = [0, 180 * DEG, 232 * DEG], first = seats[0];
    let state: 'place' | 'close' | 'spin' | 'stop' = 'place', t = 0, turn = 0, shake = 0, wrong = 0, meter = 0, error = 0, worst = 0, widest = 0, blocked = false, missed = false, armed = true, gripped = NaN; // gripped: angle between the hand and the jaw it holds
    const enter = (next: typeof state) => { state = next; t = 0; };
    const world = (i: number) => spin.pos + first.ctrl + at[i];
    /** Lays the wheel on the chuck, about a centimetre beside the middle. */
    const lay = () => {
      if (turn === wheels.length) return;
      const way = 2 * Math.PI * rng.next(), facing = world(0);
      wheels[turn].body.place(seat.set(OFF * Math.cos(way), OFF * Math.sin(way), FACE + HALF + 0.001), quat.setFromAxisAngle(up, facing));
      if (turn === 1) { // its handles are in the way of the jaws as they stand now
        stubs[0].pos = stubAt[0];
        stubs[1].pos = stubAt[1];
      }
      viz.puff(seat, undefined, { count: 4, size: 0.01 });
      sfx('pop');
    };
    const stubAt = [120 * DEG, 240 * DEG];
    first.ctrl = 90 * DEG;
    seats.forEach((s, i) => { s.ctrl = first.ctrl + at[i]; sim.joint(`seat_${i}`).pos = s.ctrl; });
    stubs.forEach((s, i) => { s.pos = stubAt[i]; });
    sim.forward();
    lay();
    const gap = () => Math.max(at[1], at[2] - at[1], 2 * Math.PI - at[2]);
    return {
      turn: () => turn,
      ready: () => state === 'place',
      /** World angle of the first jaw. */
      facing: () => world(0),
      step(dt) {
        t += dt;
        const placing = state === 'place' && turn < wheels.length;
        controls.jaw.enabled = placing;
        controls.spin.enabled = turn < wheels.length;
        if (placing) {
          if (hand.body === null) gripped = NaN;
          else {
            // It follows the hand around the chuck from wherever it was taken, the shortest way, up to its neighbours.
            const i = hand.body === 'jaw_1' ? 1 : 2, pointed = Math.atan2(hand.target.y, hand.target.x);
            if (Number.isNaN(gripped)) gripped = pointed - world(i);
            let by = (pointed - gripped - world(i)) % (2 * Math.PI);
            if (by > Math.PI) by -= 2 * Math.PI;
            else if (by < -Math.PI) by += 2 * Math.PI;
            at[i] = i === 1 ? Math.max(NEAR, Math.min(at[2] - NEAR, at[1] + by)) : Math.max(at[1] + NEAR, Math.min(2 * Math.PI - NEAR, at[2] + by));
          }
          if (!controls.spin.value) armed = true;
          else if (armed) { widest = gap(); blocked = armed = false; enter('close'); }
        }
        for (let i = 1; i < 3; i++) seats[i].ctrl += Math.max(-9 * dt, Math.min(9 * dt, first.ctrl + at[i] - seats[i].ctrl));
        if ((state === 'close' || state === 'spin') && !controls.spin.value) enter('stop');
        const { body } = wheels[Math.min(turn, wheels.length - 1)];
        let held = 0;
        for (const pad of pads) if (sim.touching(body, pad)) held++;
        if (turn === 1 && t > 0.3) for (const stub of stubGeoms) for (const pad of pads) if (sim.touching(stub, pad)) blocked = true;
        error = Math.hypot(body.pos.x - robot.pos.x, body.pos.y - robot.pos.y) * 1000;
        shake = Math.max(Math.hypot(sx.pos, sy.pos) * 1000, shake * (1 - 2 * dt));
        if (state === 'close' && t > 0.8) { enter('spin'); wrong = 0; }
        if (state === 'spin') {
          wrong = spin.vel > 7 && (shake > 1.2 || held < 3 || error > 2.5) ? wrong + dt : 0;
          if (wrong > 0.3) {
            missed = true;
            sfx('thud');
            tell((blocked ? 'A jaw closed on a handle of the wheel. Go around the handles.'
              : widest > 168 * DEG ? `No jaw on ${Math.round(widest / DEG)}° of the circle: there the wheel slipped away.`
                : turn === 2 ? 'The jaws met corners. Put each one on a flat side of the nut.' : `It sits ${error.toFixed(0)} mm off centre and pulls the robot around.`) + (turn > 0 ? ' One wheel comes back.' : ''));
            enter('stop');
          }
        }
        meter = steady(state === 'spin' && held === 3 && spin.vel > 0.93 * FAST && shake < 0.8);
        if (meter > 0) worst = Math.max(worst, error);
        if (meter === 1) {
          viz.pop('Runs true', body.pos, 'goal');
          sfx('ding');
          body.place(seat.set(RACK, 0, 0.022 + HALF + turn * (2 * HALF + 0.002)), quat.identity());
          turn++;
          meter = 0;
          steady(false);
          if (turn < wheels.length) tell(turn === 1 ? 'Next: two handles stick out of this wheel. The jaws must miss them.' : 'Next: a nut. It has six flat sides and six corners.');
          enter('stop');
        }
        if (state === 'stop' && Math.abs(spin.vel) < 0.4 && t > 0.3 && slide.pos < 0.002) {
          if (missed && turn > 0) { // one step back, so that guessing gets nowhere
            body.place(seat.set(WAIT, 0.1 - 0.11 * turn, HALF + 0.001), quat.identity());
            turn--;
          }
          missed = false;
          // The jaws stay where they are; the next wheel comes with its handles right there.
          if (turn === 1) for (let i = 0; i < 2; i++) stubAt[i] = at[i + 1];
          lay();
          enter('place');
        }
        const gripping = state === 'close' || state === 'spin' || (state === 'stop' && Math.abs(spin.vel) > 3);
        motor.ctrl += Math.max(-150 * dt, Math.min(150 * dt, (gripping ? 30 : -15) - motor.ctrl));
        servo.ctrl += Math.max(-40 * dt, Math.min(24 * dt, (state === 'spin' ? FAST : 0) - servo.ctrl));
      },
      progress: () => (turn + meter) / wheels.length,
      frame() {
        const on = turn < wheels.length && error < 60;
        off.set(on ? error : 0);
        shaking.set(shake);
        middle.visible = on;
        middle.set(low.copy(robot.pos).setZ(FACE + 2 * HALF), high.copy(robot.pos).setZ(FACE + 0.07));
        turning.set(over.copy(robot.pos).setZ(FACE + 0.055), axis.set(0, 0, spin.vel));
        face.mood = shake > 1 ? 'dizzy' : turn === wheels.length ? 'happy' : 'calm';
      },
      live(n) {
        const on = error < 60 && turn < wheels.length;
        n.m = wheels[Math.min(turn, wheels.length - 1)].kg;
        n.e = on ? error / 1000 : 0;
        n.w = Math.max(0, spin.vel);
        n.F = n.m * n.e * n.w * n.w;
        n.gap = gap();
        n.worst = worst / 1000;
        return on ? undefined : { unknown: ['e', 'F'] };
      },
    };
  },
  *solution(s) {
    const place = function* (left: number, right: number) {
      const a = s.run.facing(), on = (deg: number) => [RING * Math.cos(a + deg * DEG), RING * Math.sin(a + deg * DEG), FACE] as const, grip = [RING, 0, 0] as const;
      yield s.drag('jaw', 'jaw_1', on(left), 0.7, grip);
      yield s.drop('jaw');
      yield s.drag('jaw', 'jaw_2', on(right), 0.7, grip);
      yield s.drop('jaw');
      yield s.wait(0.3);
    };
    s.say('Half of the circle has no jaw. See where the wheel goes.');
    yield s.wait(0.6);
    yield s.hold('spin', 2.2);
    s.say('Spread them all around: now every push has an answer.');
    yield s.until(() => s.run.ready());
    yield* place(120, 240);
    yield s.hold('spin', () => s.run.turn() > 0);
    yield s.until(() => s.run.ready());
    s.say('Around the handles, but still no gap of half a circle.');
    yield* place(85, 205);
    yield s.hold('spin', () => s.run.turn() > 1);
    yield s.until(() => s.run.ready());
    s.say('The nut: a jaw on every second flat side.');
    yield* place(120, 240);
    yield s.hold('spin', () => s.run.turn() > 2);
  },
});
