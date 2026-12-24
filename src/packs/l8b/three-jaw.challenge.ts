import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { chuckJaws, HAND_SETUP } from './l8b-fingers-hands.ts';

/** Wheels: radius, mass, and how badly each lies on the tray, across the player's view. */
const WHEELS = [
  { name: 'middle', r: 0.044, kg: 0.42, error: 0.009, material: 'brass' },
  { name: 'small', r: 0.033, kg: 0.3, error: -0.011, material: 'rose' },
  { name: 'large', r: 0.054, kg: 0.6, error: 0.008, material: 'mint' },
] as const;
const TRAY = -0.24, RACK = 0.25, FACE = 0.16; // x of the tray and the rack; height of the hand's face
const waitX = (i: number) => -0.22 + 0.14 * ((i + 2) % 3), WAIT_Y = -0.17; // where the other wheels wait
const HALF = 0.012; // half a wheel's thickness
const FAST = 27; // rad/s

export default defineChallenge({
  hook: 'Spin a wheel 1 cm off its centre, and the whole robot shakes.',
  goal: 'Clamp and spin three wheels at full speed without shaking.',
  why: 'Three jaws moving together push any round part to the middle, so lathes and robots need no aiming.',
  hints: ['Drag the wheel between the open jaws, then close them.', 'Two jaws centre it left to right only. What about front to back?', 'Use three jaws. Close them, then hold Spin.'],
  camera: { from: [0, -0.72, 0.6], look: [0, -0.02, 0.12] },
  mat: { size: [0.66, 0.46] },
  controls: {
    wheel: { type: 'grab', label: 'Wheel', bodies: { middle: 'Brass', small: 'Red', large: 'Green' }, maxForce: 14 },
    jaws: { type: 'choice', label: 'Jaws', options: { two: 'Two', three: 'Three' }, value: 'two', rebuild: true },
    grip: { type: 'toggle', label: 'Close', key: 'KeyC' },
    spin: { type: 'hold', label: 'Spin', key: 'Space' },
  },
  mjcf: ({ jaws }) => {
    const hand = chuckJaws(jaws.value === 'two' ? { angles: [0, 180], wide: 0.02 } : {});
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
        <geom type="box" size=".07 .07 ${FACE / 2}" pos="${TRAY} 0 ${FACE / 2}" material="stone"/>
        <geom type="box" size=".07 .07 .01" pos="${RACK} 0 .01" material="stone"/>
        ${WHEELS.map(({ name, r, kg, error, material }, i) => `<body name="${name}" pos="${i ? waitX(i) : TRAY} ${i ? WAIT_Y : error} ${i ? HALF : FACE + HALF + 0.001}"><freejoint/>
          <geom type="cylinder" size="${r} ${HALF}" mass="${kg}" friction=".2" solref=".004 1" material="${material}"/>
          <geom class="look" type="cylinder" size="${r * 0.35} ${HALF + 0.001}" mass=".001" material="graphite"/>
          <geom class="look" type="cylinder" size=".005 ${HALF + 0.0015}" pos="${r * 0.7} 0 0" mass=".0001" material="shell"/></body>`).join('')}
      </worldbody>${hand.sections}
      <actuator><velocity name="spin" joint="spin" kv=".12" forcerange="-1.2 1.2"/></actuator>`);
  },
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const hand = controls.wheel.value, motor = sim.actuator('grip'), servo = sim.actuator('spin'), spin = sim.joint('spin');
    const robot = sim.body('robot'), sx = sim.joint('shake_x'), sy = sim.joint('shake_y');
    const wheels = WHEELS.map((wheel) => ({ ...wheel, body: sim.body(wheel.name) }));
    const face = viz.face(robot, v(0, -0.049, 0.005), 0.042), turning = viz.twist('velocity', { full: FAST, radius: 0.12 });
    const shaking = hud.plot({ label: 'Shake', unit: 'mm', min: -4, max: 4, seconds: 4, lines: [{ label: 'left-right', color: 'velocity' }, { label: 'front-back', color: 'signal' }] });
    const off = hud.gauge({ label: 'Off centre', unit: 'mm', min: 0, max: 15, color: 'danger', digits: 1, goal: [0, 1] });
    const speed = hud.gauge({ label: 'Speed', unit: 'turns/s', min: 0, max: 5, color: 'velocity', digits: 1, goal: [4, 5] });
    const axis = v(0, 0, 0), seat = v(0, 0, 0), over = v(0, 0, 0), aside = v(0, 0, 0), up = v(0, 0, 0), level = robot.quat.clone().identity();
    const middle = viz.line('signal', { width: 0.002 }), low = v(0, 0, 0), high = v(0, 0, 0);
    const jawBodies = controls.jaws.value === 'two' ? [0, 1] : [0, 1, 2];
    const jaws = jawBodies.map((i) => sim.geom(`pad_${i}`));
    const ring = viz.zone('disc', v(0.065, 0, 0.0015), v(0, 0, FACE + 0.001));
    const steady = hold(2.5);
    const done = [-1, -1, -1]; // place in the rack of every finished wheel
    let turn = 0, now = 0, lane = false, shake = 0, wrong = 0, share = 0, error = 0, worst = 0, mass: number = WHEELS[0].kg;
    const away = (p: Vector3) => Math.hypot(p.x - robot.pos.x, p.y - robot.pos.y);
    const rack = (i: number) => wheels[i].body.place(seat.set(RACK, 0, 0.022 + HALF + done[i] * (2 * HALF + 0.002)), level);
    const show = (i: number) => {
      const { body, error: y } = wheels[i];
      body.place(seat.set(TRAY, y, FACE + HALF + 0.002), level);
      viz.puff(seat, undefined, { count: 6 });
      sfx('pop');
    };
    return {
      turn: () => turn,
      step(dt) {
        if (hand.body === null) lane = false;
        else {
          // Any wheel that still has to run may be next. The one it replaces goes to the front, out of the way.
          for (let i = 0; i < wheels.length; i++) {
            if (wheels[i].name !== hand.body || i === now || done[i] >= 0 || turn === wheels.length) continue;
            wheels[now].body.place(seat.set(waitX(now), WAIT_Y, HALF + 0.002), level);
            now = i;
          }
          // The front-to-back place is not up to the player: a lifted wheel always comes in a little beside the middle.
          hand.target.setY(hand.point.y);
          const { name, body: { pos, vel, quat, spin: turns }, error: y } = wheels[now];
          if (hand.body === name) {
            // Held by its rim it would hang down and land on its edge: keep it level.
            up.set(0, 0, 1).applyQuaternion(quat);
            wheels[now].body.twist(up.set(2 * up.y - 0.02 * turns.x, -2 * up.x - 0.02 * turns.y, 0));
            lane ||= pos.z > FACE + 0.03;
            if (lane) wheels[now].body.push(aside.set(0, Math.max(-6, Math.min(6, 80 * (y - pos.y))) - 8 * vel.y, 0));
          }
        }
        motor.ctrl += Math.max(-150 * dt, Math.min(150 * dt, (controls.grip.value ? 30 : -15) - motor.ctrl));
        servo.ctrl += Math.max(-30 * dt, Math.min(22 * dt, (controls.spin.value ? FAST : 0) - servo.ctrl));
        const reach = Math.hypot(sx.pos, sy.pos) * 1000;
        shake = Math.max(reach, shake * (1 - 2 * dt));
        shaking.push(sx.pos * 1000, sy.pos * 1000);
        if (turn === wheels.length) return;
        // A finished wheel stays in the rack.
        for (let i = 0; i < wheels.length; i++) {
          const { name, body: { pos } } = wheels[i];
          if (done[i] >= 0 && hand.body !== name && Math.hypot(pos.x - RACK, pos.y) > 0.02) rack(i);
        }
        const { body } = wheels[now];
        error = away(body.pos) * 1000;
        let held = 0;
        for (let i = 0; i < jaws.length; i++) if (sim.touching(body, jaws[i])) held++;
        const clamped = held === jaws.length && hand.body === null, fast = spin.vel > 0.93 * FAST;
        const meter = steady(clamped && fast && shake < 0.8);
        ring.fill = meter;
        if (meter > 0) worst = Math.max(worst, error);
        share = (turn + meter) / wheels.length;
        if (meter === 1) {
          done[now] = turn++;
          viz.pop('Runs true', body.pos, 'goal');
          sfx('ding');
          rack(now);
          steady(false);
          share = turn / wheels.length;
          if (turn < wheels.length) { show(now = done.indexOf(-1)); tell('Stop, open the jaws, and take another wheel.'); }
          return;
        }
        wrong = spin.vel > 8 && (shake > 1.2 || (error < 100 && !clamped)) ? wrong + dt : Math.min(0, wrong + dt);
        if (wrong > 0.5) { wrong = -5; tell(clamped ? `The wheel sits ${error.toFixed(0)} mm off centre: it pulls the robot around.` : controls.grip.value ? 'Not every jaw reaches the wheel. Open them and lay it in the middle.' : 'Close the jaws before you spin.'); }
        // Flung off or dropped: back to the tray.
        if (hand.body === null && body.pos.z < FACE - 0.03) show(now);
      },
      progress: () => share,
      frame() {
        off.set(turn < wheels.length && error < 60 ? error : 0);
        speed.set(spin.vel / (2 * Math.PI));
        middle.visible = false;
        if (error < 60 && turn < wheels.length) middle.set(low.copy(robot.pos).setZ(FACE + 2 * HALF), high.copy(robot.pos).setZ(FACE + 0.09));
        turning.set(over.copy(robot.pos).setZ(FACE + 0.055), axis.set(0, 0, spin.vel));
        ring.visible = turn < wheels.length && hand.body !== null;
        face.mood = shake > 1 ? 'dizzy' : turn === wheels.length ? 'happy' : 'calm';
      },
      live(n) {
        const on = error < 60 && turn < wheels.length;
        if (on) mass = wheels[now].kg;
        n.m = mass;
        n.e = on ? error / 1000 : 0;
        n.w = Math.max(0, spin.vel);
        n.F = n.m * n.e * n.w * n.w;
        n.jaws = jaws.length;
        n.worst = worst / 1000;
        return on ? undefined : { unknown: ['e', 'F'] };
      },
    };
  },
  *solution(s) {
    const lay = function* (name: 'middle' | 'small' | 'large') {
      const { y } = s.sim.body(name).pos; // the drag goes left, right, up and down
      yield s.drag('wheel', name, [TRAY, y, FACE + 0.135], 0.7);
      yield s.drag('wheel', name, [0, y, FACE + 0.135], 1);
      yield s.wait(0.5);
      yield s.drag('wheel', name, [0, y, FACE + 0.03], 0.6);
      yield s.wait(0.3);
      yield s.drop('wheel');
      yield s.wait(0.2);
      yield s.set('grip', true, 0.8);
    };
    s.say('Two jaws centre it left to right only.');
    yield* lay('middle');
    yield s.hold('spin', 2.6);
    s.say('Three jaws push from all around.');
    yield s.wait(0.6);
    yield s.set('jaws', 'three', 0.6);
    yield s.set('grip', false, 0.3);
    for (const { name } of WHEELS) {
      const before = s.run.turn();
      if (before === 1) s.say('Another size, the same middle.');
      yield* lay(name);
      yield s.hold('spin', () => s.run.turn() > before);
      yield s.wait(0.9);
      yield s.set('grip', false, 0.4);
    }
  },
});
