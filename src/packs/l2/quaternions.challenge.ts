import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Digits } from './l2-signals-digits.ts';

const MIDDLE = 0.46, DOME = 0.42, KNOB = 0.24; // height of the eye, how far away the fireflies are, where the axle is held
const EYE = [0.5, -1.72, 1.1] as const, LOOK = [0, 0, 0.43] as const;
const SWARMS = 4, FLIES = 3;
const NEAR = Math.cos((11 * Math.PI) / 180); // the beam catches a firefly this close
const RATE = 1.9; // rad/s at a full pull of the slider
const STIFF = 3, DAMP = 0.22; // the motors: N·m per rad and per rad/s
const RAD = Math.PI / 180;
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const;
const COLORS = ['.85 .52 .55 1', '.45 .74 .61 1', '.48 .66 .86 1'] as const, TONES = [0xd9858c, 0x74bd9b, 0x7ba9dc] as const; // x, y, z as in the arm kit
/** Strokes of w, x, y and z in half letter sizes. */
const STROKES = [
  ['-1 1 -.5 -1', '-.5 -1 0 .3', '0 .3 .5 -1', '.5 -1 1 1'], ['-1 1 1 -1', '-1 -1 1 1'], ['-1 1 0 -.1', '1 1 0 -.1', '0 -.1 0 -1'], ['-1 1 1 1', '1 1 -1 -1', '-1 -1 1 -1'],
];
const letter = (i: number, x: number, y: number, z: number, size: number) => STROKES[i].map((stroke) => {
  const [a, b, c, d] = stroke.split(' ').map((n) => Number(n) * size);
  return `<geom type="capsule" size="${size * 0.25}" fromto="${x + a * 0.75} ${y} ${z + b} ${x + c * 0.75} ${y} ${z + d}" rgba="${i ? COLORS[i - 1] : '.15 .19 .31 1'}"/>`;
}).join('');
const CELLS = [-0.375, -0.125, 0.125, 0.375];

export default defineChallenge({
  hook: 'Any turn is one turn around one axle. If you find the axle.',
  goal: 'Drag the axle, then turn: sweep up all 3 fireflies in one turn. Four swarms.',
  why: 'Drones, phones and humanoids store their tilt as a quaternion, so no direction makes them lose their way.',
  hints: [
    'The blue ring is the way that the beam will take around this axle.',
    'Lay the ring over all three fireflies. Then hold Turn, to either side.',
    'The axle belongs in the middle of the ring: as far from the beam as from every firefly.',
  ],
  camera: { from: EYE, look: LOOK },
  mat: { size: [1.2, 0.95] },
  controls: {
    axle: { type: 'handle', label: 'Axle', at: [KNOB * 0.7, -0.1, MIDDLE + KNOB * 0.5], x: [-KNOB, KNOB], z: [MIDDLE - KNOB, MIDDLE + KNOB], geoms: ['tip'], knob: false },
    turn: { type: 'slider', label: 'Turn (hold)', min: -1, max: 1, value: 0, step: 0.05, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="cylinder" size=".1 .012" pos="0 0 .012" material="graphite"/>
      <geom type="cylinder" size=".02 .15" pos="0 0 .17" material="steel"/>
      <geom type="box" size=".5 .012 .055" pos="0 -.42 .062" material="shell"/>
      ${CELLS.map((x, i) => letter(i, x, -0.42, 0.155, 0.026)).join('')}
      ${letter(1, 0.2, 0, MIDDLE, 0.013)}${letter(2, 0, 0.2, MIDDLE, 0.013)}${letter(3, 0, 0, MIDDLE + 0.2, 0.013)}
      <body name="robot" pos="0 0 ${MIDDLE}">
        <joint name="ball" type="ball" damping=".002"/>
        <geom type="sphere" size=".085" mass="1" material="sky"/>
        <geom type="cylinder" size=".028 .028" pos="0 -.09 0" euler="90 0 0" mass=".05" material="graphite"/>
        <geom type="cylinder" size=".028 .028" pos="0 .09 0" euler="90 0 0" mass=".05" material="graphite"/>
        <geom type="cylinder" size=".015 .013" pos="0 0 .09" mass=".02" material="rose"/><geom type="cylinder" size=".015 .013" pos="0 0 -.09" mass=".02" material="graphite"/>
        <site name="lens" pos="0 -.118 0"/>
      </body>
      <body name="tip" mocap="true" pos="0 0 ${MIDDLE + KNOB}"><geom name="tip" type="sphere" size=".03" material="player"/></body>
    </worldbody>
    <actuator>${['x', 'y', 'z'].map((a, i) => `<motor name="${a}" joint="ball" gear="${[0, 1, 2].map((k) => (k === i ? 1 : 0)).join(' ')} 0 0 0" ctrlrange="-3 3"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, tell, sfx, rng }) {
    const robot = sim.body('robot'), lens = sim.site('lens'), tip = sim.body('tip'), motors = ['x', 'y', 'z'].map((name) => sim.actuator(name));
    const center = new Vector3(0, 0, MIDDLE), face = viz.face(robot, v(0, -0.074, 0.042), 0.042);
    const beam = viz.line('energy', { width: 0.008, shadow: false }), rod = viz.line('player', { width: 0.007 }), way = viz.twist('signal', { full: 2 * Math.PI, radius: 0.13 });
    const digits = viz.add(new Digits(CELLS.map((x) => ({ x: x + 0.012, z: 0.062 })), -0.434, 0.064));
    AXES.forEach((axis, i) => {
      const group = viz.add(new Group());
      group.position.copy(center);
      group.quaternion.setFromUnitVectors(AXES[1], axis);
      group.add(new Mesh(new CylinderGeometry(0.003, 0.003, 0.17, 8).translate(0, 0.085, 0), new MeshBasicMaterial({ color: TONES[i] })));
    });
    const ring = viz.add(new Mesh(new TorusGeometry(1, 0.008, 6, 120), new MeshBasicMaterial({ color: QUANTITY.velocity, transparent: true, opacity: 0.75 })));
    const flies = Array.from({ length: FLIES }, () => ({ dir: new Vector3(), zone: viz.zone('ball', v(0.04, 0, 0), v(0, 0, 0)), lit: false }));

    const axle = new Vector3(), held = new Vector3(), about = new Quaternion(), start = new Quaternion(), want = new Quaternion(), turn = new Quaternion();
    const now = new Quaternion(), error = new Quaternion(), spin = new Vector3(), at = new Vector3(), dir = new Vector3(), from = new Vector3(), hidden = new Vector3();
    const front = new Vector3(0, -1, 0), won = { a: 0, axle: new Vector3(0, 0, 1) };
    let angle = 0, swarm = 0, rest = 0, told = 0;

    /** The knob slides over the front half of a ball, as a finger sees it. */
    const read = () => {
      const { x, z } = controls.axle.value, up = z - MIDDLE, long = Math.hypot(x, up);
      return axle.set(x, -Math.sqrt(Math.max(0, KNOB * KNOB - long * long)), up).normalize();
    };
    /** Three fireflies on one ring that starts at the beam. Never on the ring that is there already. */
    const deal = () => {
      from.copy(front).applyQuaternion(want);
      for (let tries = 0; tries < 4000; tries++) {
        const a = rng.range(0, 2 * Math.PI), r = Math.sqrt(rng.range(0, 1));
        if (swarm === 0) hidden.set(0, 0, 1); // the first ring lies level
        else hidden.set(r * Math.cos(a), -Math.sqrt(1 - r * r), r * Math.sin(a));
        if (Math.abs(hidden.dot(from)) > 0.6 || Math.abs(hidden.dot(axle)) > 0.88) continue;
        const sign = rng.pick([-1, 1]), first = rng.range(40, 60);
        let fine = true;
        for (let i = 0; i < FLIES; i++) {
          flies[i].dir.copy(from).applyAxisAngle(hidden, sign * (first + i * rng.range(42, 55)) * RAD);
          fine &&= flies[i].dir.z > -0.3 && flies.every((other, k) => k >= i || other.dir.angleTo(flies[i].dir) > 24 * RAD);
        }
        if (fine) break;
      }
      for (const fly of flies) {
        fly.lit = false;
        fly.zone.pos.copy(fly.dir).multiplyScalar(DOME).add(center);
      }
      sfx('pop', 0.6);
    };
    /** A new axle starts a new turn, from where the eye looked when the swarm came: only from there one ring meets all three. */
    const restart = () => {
      angle = 0;
      held.copy(axle);
      if (flies.some((fly) => fly.lit)) {
        for (const fly of flies) fly.lit = false;
        sfx('whoosh', 0.3);
        if (told < 2) {
          told++;
          tell('Another axle, so back to the start. Get all three with one turn.');
        }
      }
    };
    read();
    held.copy(axle);
    deal();

    return {
      swarm: () => swarm,
      ready: () => rest <= 0 && swarm < SWARMS,
      /** The axle of the ring with the fireflies, for the solution. */
      hidden,
      /** Which way round is shorter. */
      side: () => Math.sign(at.crossVectors(from, flies[0].dir).dot(hidden)),
      step(dt) {
        read();
        tip.place(at.copy(axle).multiplyScalar(KNOB).add(center));
        if (rest > 0 && (rest -= dt) <= 0) {
          for (const fly of flies) fly.lit = false;
          start.copy(want);
          restart();
          if (swarm < SWARMS) deal();
        }
        if (held.dot(axle) < 0.99995 && rest <= 0 && swarm < SWARMS) restart();
        if (rest <= 0) angle += controls.turn.value * RATE * dt;
        want.copy(about.setFromAxisAngle(held, angle)).multiply(start);
        // The shortest single turn from here to there, in the eye's own frame, drives the motors.
        now.copy(robot.quat);
        error.copy(now).invert();
        spin.copy(robot.spin).applyQuaternion(error);
        error.multiply(want);
        const sign = error.w < 0 ? -2 : 2;
        motors[0].ctrl = STIFF * sign * error.x - DAMP * spin.x;
        motors[1].ctrl = STIFF * sign * error.y - DAMP * spin.y;
        motors[2].ctrl = STIFF * sign * error.z - DAMP * spin.z;
        // Fireflies count only while the eye follows the turn, not on its way back to the start.
        if (rest > 0 || swarm === SWARMS || angle === 0 || Math.abs(error.w) < 0.96) return;
        dir.copy(front).applyQuaternion(now);
        for (const fly of flies) {
          if (fly.lit || fly.dir.dot(dir) < NEAR) continue;
          fly.lit = true;
          sfx('ding', 0.5);
          if (flies.every((other) => other.lit)) {
            swarm++;
            rest = 1.2;
            won.a = angle;
            won.axle.copy(held);
            viz.pop('All three!', fly.zone.pos, 'goal');
            if (swarm < SWARMS) tell(swarm === 1 ? 'Now a ring that is not level. Tip the axle over.' : 'One turn, three fireflies. Here is another ring.');
          }
        }
      },
      progress: () => swarm / SWARMS,
      live(n) {
        n.a = Math.abs(angle);
        n.w = Math.cos(angle / 2);
        const s = Math.sin(angle / 2);
        n.x = held.x * s;
        n.y = held.y * s;
        n.z = held.z * s;
        n.a1 = Math.abs(won.a) / RAD;
        n.w1 = Math.cos(won.a / 2);
      },
      frame() {
        now.copy(robot.quat);
        dir.copy(front).applyQuaternion(now);
        beam.set(lens.pos, at.copy(dir).multiplyScalar(DOME).add(center));
        rod.set(spin.copy(axle).multiplyScalar(-KNOB).add(center), tip.pos);
        way.visible = Math.abs(angle) > 0.15;
        way.set(center, spin.copy(held).multiplyScalar(Math.max(-6.2, Math.min(6.2, angle))));
        // The ring: every place that the beam meets around this axle.
        const high = axle.dot(at.copy(front).applyQuaternion(start));
        ring.position.copy(axle).multiplyScalar(high * DOME).add(center);
        ring.quaternion.setFromUnitVectors(AXES[2], axle);
        ring.scale.setScalar(Math.max(0.01, DOME * Math.sqrt(Math.max(0, 1 - high * high))));
        ring.visible = swarm < SWARMS;
        for (const fly of flies) fly.zone.fill = fly.lit ? 1 : 0;
        turn.setFromAxisAngle(held, angle);
        digits.show(0, turn.w);
        digits.show(1, turn.x);
        digits.show(2, turn.y);
        digits.show(3, turn.z);
        face.mood = rest > 0 || swarm === SWARMS ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const says = ['Three fireflies on a level ring: the axle stands upright.', 'Tip the axle until the ring lies on all three.', 'One axle and one turn, wherever they are.', 'The four numbers keep the axle, and how far.'];
    for (let n = 0; n < SWARMS; n++) {
      yield s.until(() => s.run.swarm() === n && s.run.ready());
      s.say(says[n]);
      yield s.wait(0.4);
      const { x, z } = s.run.hidden;
      yield s.set('axle', [x * KNOB, 0, MIDDLE + z * KNOB], 1.3);
      yield s.wait(0.4);
      const side = s.run.side();
      while (s.run.swarm() === n) yield s.all(s.set('turn', side), s.wait(0.05));
      yield s.set('turn', 0);
    }
  },
});
