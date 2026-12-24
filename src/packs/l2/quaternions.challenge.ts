import { CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { Digits } from './l2-signals-digits.ts';

const MIDDLE = 0.44, DOME = 0.42; // height of the eye, how far away the lamps are
const EYE = [0.5, -1.72, 1.1] as const, LOOK = [0, 0, 0.42] as const;
const ROUNDS = 4; // right ones in a row
const RATE = 1.7; // rad/s of the one big turn
const STIFF = 3, DAMP = 0.22; // the motors: N·m per rad and per rad/s
const RAD = Math.PI / 180;
const LAMPS = ['A', 'B', 'C', 'D', 'E'] as const;
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const;
const COLORS = ['.85 .52 .55 1', '.45 .74 .61 1', '.48 .66 .86 1'] as const, TONES = [0xd9858c, 0x74bd9b, 0x7ba9dc] as const; // x, y, z as in the arm kit

/** Turns to read, per round, and the rods for them: upright, lying, and then turns that are no quarter and no half. */
const TURNS = [[90, -90], [90, -90, 180, -180], [60, -60, 120, -120], [60, -60, 120, -120]] as const;
const RODS = [[2], [0, 1], [0, 1], [2]] as const;

/** Strokes of w, x, y and z in half letter sizes. */
const STROKES = [
  ['-1 1 -.5 -1', '-.5 -1 0 .3', '0 .3 .5 -1', '.5 -1 1 1'], ['-1 1 1 -1', '-1 -1 1 1'], ['-1 1 0 -.1', '1 1 0 -.1', '0 -.1 0 -1'], ['-1 1 1 1', '1 1 -1 -1', '-1 -1 1 -1'],
];
const letter = (i: number, x: number, y: number, z: number, size: number) => STROKES[i].map((stroke) => {
  const [a, b, c, d] = stroke.split(' ').map((n) => Number(n) * size);
  return `<geom type="capsule" size="${size * 0.25}" fromto="${x + a * 0.75} ${y} ${z + b} ${x + c * 0.75} ${y} ${z + d}" rgba="${i ? COLORS[i - 1] : '.15 .19 .31 1'}"/>`;
}).join('');
const CELLS = [-0.375, -0.125, 0.125, 0.375];

/** What to say when a lamp was wrong, by the mistake that leads to it. The first is for lamps that no mistake explains. */
const WHY = [
  'Not there. First find the rod that turns, then how far it turns.',
  'Too short. w is the cosine of HALF the turn: 0.71 is 90°, 0.5 is 120°, 0 is 180°.',
  'The other way round. Look at the sign, and at the curved arrow of that rod.',
  'Another rod. The number that is not 0 says which one turns: x red, y green, z blue.',
  'The right rod, another angle. w = 0.87 is 60°, 0.71 is 90°, 0.5 is 120°, 0 is 180°.',
];

export default defineChallenge({
  hook: 'Four numbers hold one whole turn. Where will the eye look?',
  goal: 'Read the four numbers. Tap the lamp that the beam will hit. Four in a row.',
  why: 'Drones, phones and humanoids store their tilt as a quaternion, so no direction makes them lose their way.',
  hints: [
    'x red, y green, z blue: the number that is not 0 names the rod that turns.',
    'w tells how far: 0.87 is 60°, 0.71 is 90°, 0.5 is 120° and 0 is 180°.',
    'Curved arrows show the way round. With a minus sign it goes against them.',
  ],
  camera: { from: EYE, look: LOOK },
  mat: { size: [1.2, 0.95] },
  controls: {
    lamp: { type: 'grab', label: 'Tap', bodies: Object.fromEntries(LAMPS.map((name) => [name, `Lamp ${name}`])), tap: true, maxForce: 0.02, arrowScale: 0.001 },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="cylinder" size=".1 .012" pos="0 0 .012" material="graphite"/>
      <geom type="cylinder" size=".02 .15" pos="0 0 .17" material="steel"/>
      <geom type="box" size=".5 .012 .055" pos="0 -.42 .062" material="shell"/>
      ${CELLS.map((x, i) => letter(i, x, -0.42, 0.155, 0.026)).join('')}
      ${letter(1, 0.3, 0, MIDDLE, 0.016)}${letter(2, 0, 0.3, MIDDLE, 0.016)}${letter(3, 0, 0, MIDDLE + 0.3, 0.016)}
      <body name="robot" pos="0 0 ${MIDDLE}">
        <joint name="ball" type="ball" damping=".002"/>
        <geom type="sphere" size=".085" mass="1" material="sky"/>
        <geom type="cylinder" size=".028 .028" pos="0 -.09 0" euler="90 0 0" mass=".05" material="graphite"/>
        <geom type="cylinder" size=".028 .028" pos="0 .09 0" euler="90 0 0" mass=".05" material="graphite"/>
        <geom type="cylinder" size=".015 .013" pos="0 0 .09" mass=".02" material="rose"/><geom type="cylinder" size=".015 .013" pos="0 0 -.09" mass=".02" material="graphite"/>
        <site name="lens" pos="0 -.118 0"/>
      </body>
      ${LAMPS.map((name, i) => `<body name="${name}" mocap="true" pos="${0.1 * i - 0.2} .3 .5"><geom name="${name}" type="sphere" size=".03" material="player"/></body>`).join('')}
    </worldbody>
    <actuator>${['x', 'y', 'z'].map((a, i) => `<motor name="${a}" joint="ball" gear="${[0, 1, 2].map((k) => (k === i ? 1 : 0)).join(' ')} 0 0 0" ctrlrange="-3 3"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, tell, sfx, rng }) {
    const robot = sim.body('robot'), lens = sim.site('lens'), motors = ['x', 'y', 'z'].map((name) => sim.actuator(name)), lamps = LAMPS.map((name) => sim.body(name));
    const center = new Vector3(0, 0, MIDDLE), face = viz.face(robot, v(0, -0.074, 0.042), 0.042), names = LAMPS.map((name) => viz.label(name));
    const beam = viz.line('energy', { width: 0.008, shadow: false }), hit = viz.zone('ball', v(0.05, 0, 0), v(0, 0, 0));
    const digits = viz.add(new Digits(CELLS.map((x) => ({ x: x + 0.012, z: 0.062 })), -0.434, 0.064));
    // Rods for x, y and z, each with a circle that the beam follows when that rod turns.
    AXES.forEach((axis, i) => {
      const paint = new MeshBasicMaterial({ color: TONES[i] }), pale = new MeshBasicMaterial({ color: TONES[i], transparent: true, opacity: 0.5 }), group = viz.add(new Group());
      group.position.copy(center);
      group.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis);
      group.add(new Mesh(new CylinderGeometry(0.005, 0.005, 0.5, 10), paint), new Mesh(new CylinderGeometry(0, 0.014, 0.035, 14).translate(0, 0.262, 0), paint));
      const ring = viz.add(new Mesh(new TorusGeometry(DOME, 0.0022, 6, 96, i === 2 ? 2 * Math.PI : Math.PI), pale));
      ring.position.copy(center);
      if (i < 2) ring.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(AXES[1 - i], AXES[2], axis.clone().multiplyScalar(i ? -1 : 1)));
      const way = viz.twist('signal', { full: 2 * Math.PI, radius: 0.045 });
      way.set(axis.clone().multiplyScalar(0.21).add(center), axis.clone().multiplyScalar(1.5 * Math.PI));
    });
    const about = new Quaternion(), start = new Quaternion(), want = new Quaternion(), now = new Quaternion(), from = new Quaternion(), error = new Quaternion(), turn = new Quaternion();
    const spin = new Vector3(), at = new Vector3(), dir = new Vector3(), front = new Vector3(0, -1, 0), view = new Vector3(...EYE).sub(new Vector3(...LOOK)).normalize();
    const spots = LAMPS.map(() => ({ dir: new Vector3(), lamp: 0, why: 0 })); // the right one first
    const set = LAMPS.map(() => false); // which of them have a place already
    const task = { axis: 2, a: 90 }, won = { axis: 2, a: 90 };
    let good = 0, phase: 'home' | 'ask' | 'turn' | 'show' = 'home', clock = 0, gone = 0, chosen = 0, homing = 1, sense = 1;

    const swing = (axis: number, a: number, out: Vector3) => out.copy(front).applyQuaternion(start).applyQuaternion(about.setFromAxisAngle(AXES[axis], a * RAD));
    /** A new start, a new turn, and lamps where it leads and where the usual mistakes lead. */
    const deal = () => {
      const level = Math.min(good, ROUNDS - 1);
      for (let tries = 0; tries < 4000; tries++) {
        const axis = rng.pick<number>(RODS[level]), a = rng.pick(TURNS[level]), yaw = axis === 2 ? rng.pick([0, 90, -90]) : axis === 0 ? 0 : rng.pick([90, -90]);
        if (level === ROUNDS - 1 && Math.sign(a) === sense) continue; // the upright rod turned that way in the first round
        start.setFromAxisAngle(AXES[2], yaw * RAD);
        // The beam must not pass through the stand on its way.
        if (axis !== 2 && swing(axis, a / 2, dir).z < 0.2) continue;
        // Half the turn, the other way, another rod, and a quarter whatever w says. From a quarter that is a half.
        const slips = [a, a / 2, -a, a, (Math.abs(a) === 90 ? 180 : 90) * Math.sign(a)];
        let fine = true;
        set.fill(false);
        for (const i of [0, 4, 1, 2, 3]) {
          if (!fine) break;
          const place = spots[i].dir;
          swing(i === 3 ? (axis + 1) % 3 : axis, slips[i], place);
          // Far enough apart for a finger, as seen by the camera.
          const clear = () => place.z > -0.1 && spots.every((other, k) => k === i || !set[k] || (spin.copy(other.dir).sub(place).projectOnPlane(view).length() * DOME > 0.15 && other.dir.angleTo(place) > 27 * RAD));
          spots[i].why = clear() ? i : 0;
          if (i === 4 && level > 1 && spots[4].why === 0) fine = false; // w must matter
          // A mistake that leads nowhere: some other place on one of the circles.
          for (let k = 0; k < 60 && i > 0 && !clear(); k++) swing(rng.int(3), 30 * rng.int(12), place);
          fine &&= clear();
          set[i] = true;
        }
        if (!fine) continue;
        task.axis = axis;
        task.a = a;
        if (level === 0) sense = Math.sign(a);
        break;
      }
      const letters = [0, 1, 2, 3, 4], right = letters.splice((spots[0].lamp + 1 + rng.int(4)) % 5, 1)[0]; // never the same letter twice in a row
      spots.forEach((spot, i) => { spot.lamp = i === 0 ? right : letters.splice(rng.int(letters.length), 1)[0]; });
      from.copy(want);
      homing = Math.max(0.3, from.angleTo(start) / 4);
      hit.visible = false;
    };
    const go = (to: typeof phase) => {
      phase = to;
      clock = 0;
    };
    deal();

    return {
      good: () => good,
      asks: () => phase === 'ask' && good < ROUNDS,
      /** The lamp that the turn leads to, for the solution. */
      right: () => LAMPS[spots[0].lamp],
      task,
      spots,
      step(dt) {
        clock += dt;
        controls.lamp.enabled = phase === 'ask' && good < ROUNDS;
        gone = 0;
        if (phase === 'home') {
          want.slerpQuaternions(from, start, Math.min(1, clock / homing));
          if (clock > homing + 0.25) {
            for (const spot of spots) lamps[spot.lamp].place(at.copy(spot.dir).multiplyScalar(DOME).add(center));
            face.mood = 'calm';
            sfx('pop');
            go('ask');
          }
        } else if (phase === 'ask') {
          const { body } = controls.lamp.value;
          if (controls.lamp.enabled && body) {
            chosen = spots.findIndex((spot) => LAMPS[spot.lamp] === body);
            sfx('whoosh', 0.4);
            go('turn');
          }
        } else if (phase === 'turn') {
          const all = Math.abs(task.a) * RAD, k = Math.min(1, (clock * RATE) / all), soft = k * k * (3 - 2 * k);
          gone = task.a * RAD * soft;
          want.copy(about.setFromAxisAngle(AXES[task.axis], gone)).multiply(start);
          if (k === 1 && clock > all / RATE + 0.35) {
            face.mood = chosen === 0 ? 'happy' : 'dizzy';
            hit.pos.copy(at.copy(spots[0].dir).multiplyScalar(DOME).add(center));
            hit.visible = true;
            if (chosen === 0) {
              good++;
              Object.assign(won, task);
              sfx('ding');
              viz.pop('Right!', at, 'goal');
              if (good < ROUNDS) tell(['', 'Now a rod that lies down: straight over the top, without a stop.', 'Now a turn that is no quarter and no half.', 'The upright rod again. Mind the sign.'][good]);
            } else {
              good = 0;
              sfx('fail', 0.4);
              tell(WHY[spots[chosen].why]);
            }
            go('show');
          }
        } else {
          gone = task.a * RAD;
          if (clock > 1.3 && good < ROUNDS) {
            deal();
            go('home');
          }
        }
        // The shortest single turn from here to there, in the robot's own frame, drives the motors.
        now.copy(robot.quat);
        error.copy(now).invert();
        spin.copy(robot.spin).applyQuaternion(error);
        error.multiply(want);
        const sign = error.w < 0 ? -2 : 2;
        motors[0].ctrl = STIFF * sign * error.x - DAMP * spin.x;
        motors[1].ctrl = STIFF * sign * error.y - DAMP * spin.y;
        motors[2].ctrl = STIFF * sign * error.z - DAMP * spin.z;
      },
      progress: () => good / ROUNDS,
      live(n) {
        n.a = Math.abs(gone);
        n.w = Math.cos(gone / 2);
        n.asks = phase === 'ask' ? 1 : 0;
        n.a1 = won.a;
        n.axis = won.axis;
        turn.setFromAxisAngle(AXES[task.axis], task.a * RAD);
        n.w1 = turn.w;
        n.x1 = turn.x;
        n.y1 = turn.y;
        n.z1 = turn.z;
      },
      frame() {
        const wait = phase === 'home';
        beam.set(lens.pos, at.copy(front).multiplyScalar(phase === 'show' ? DOME : 0.3).applyQuaternion(now.copy(robot.quat)).add(center));
        turn.setFromAxisAngle(AXES[task.axis], task.a * RAD);
        const numbers = [turn.w, turn.x, turn.y, turn.z];
        for (let i = 0; i < 4; i++) digits.show(i, wait ? NaN : numbers[i]);
        for (let i = 0; i < 5; i++) {
          names[i].visible = !wait;
          names[i].at(lamps[i].pos, 0.045);
        }
      },
    };
  },

  *solution(s) {
    const says = ['Only z is not 0: the blue rod turns. w tells how far.', 'A lying rod: the beam goes over the top.', 'w is the cosine of half the turn.', 'First the rod, then how far.'];
    for (let n = 1; n <= ROUNDS; n++) {
      yield s.until(() => s.run.asks());
      s.say(says[n - 1]);
      yield s.wait(1.4);
      const name = s.run.right();
      yield s.drag('lamp', name, s.sim.body(name).pos.clone(), 0.1);
      yield s.drop('lamp');
      yield s.until(() => s.run.good() === n);
    }
  },
});
