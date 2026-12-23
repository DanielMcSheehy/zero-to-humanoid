import { DoubleSide, Mesh, MeshStandardMaterial, Quaternion, TorusGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Digits } from './l2-signals-digits.ts';

const MIDDLE = 0.44, DOME = 0.48; // height of the robot, how far away the drone flies
const RATE = 0.9; // rad/s at full stick
const SPEED = 0.36; // rad/s of the drone
const WIDTH = 0.1; // how far the beam may miss the drone, in metres on the dome
const PATIENCE = 1.1; // seconds that the drone flies without power
const STIFF = 3, DAMP = 0.22; // the motors: N·m per rad and per rad/s
const RAD = Math.PI / 180;
const side = (elevation: number, sign: number) => new Vector3(sign * Math.cos(elevation * RAD), 0, Math.sin(elevation * RAD));
/** Directions the drone flies through: up the front, over the top to the back, round to the right, back over the top to the left. */
const ROUTE = [new Vector3(0, -Math.cos(0.45), Math.sin(0.45)), new Vector3(0, -0.02, 1).normalize(), new Vector3(0.15, 0.7, 0.75).normalize(), side(40, 1), new Vector3(0, 0, 1), side(35, -1)];
const LEGS = ROUTE.slice(1).map((to, i) => to.angleTo(ROUTE[i]));
const LENGTH = LEGS.reduce((a, b) => a + b);

export default defineChallenge({
  hook: 'Three angles can point anywhere. Until you look straight up.',
  goal: 'Keep the beam on the drone: over the top, round the back, and over again.',
  why: 'Drones, phones and humanoids store their tilt as a quaternion, so no direction makes them lose their way.',
  hints: [
    'The yellow arrows show where the stick can move the beam. Watch them at the top.',
    'Straight up, two rings turn around the same line: one direction is gone.',
    'Switch to the 4 numbers before the drone is at the top.',
  ],
  simplified: 'With 3 angles the robot tilts to straight up and no further, like a real pan and tilt head.',
  camera: { from: [0, -2.3, 1], look: [0, 0, 0.47] },
  mat: { size: [1.6, 1] },
  controls: {
    steer: { type: 'pad', label: 'Steer the beam', keys: 'arrows' },
    mode: { type: 'choice', label: 'The robot thinks in', options: { angles: '3 angles', quaternion: '4 numbers' }, value: 'angles' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="cylinder" size=".13 .012" pos="0 .05 .012" material="graphite"/>
      <geom type="cylinder" size=".022 .15" pos="0 0 .17" material="steel"/>
      <geom type="cylinder" size=".05 .012" pos="0 0 ${MIDDLE - 0.105}" material="graphite"/>
      <geom type="box" size=".42 .012 .06" pos="0 -.22 .075" material="shell"/>
      <body name="robot" pos="0 0 ${MIDDLE}">
        <joint name="ball" type="ball" damping=".002"/>
        <geom type="sphere" size=".095" mass="1" material="sky"/>
        <geom type="cylinder" size=".03 .03" pos="0 -.1 .0" euler="90 0 0" mass=".05" material="graphite"/>
        <geom type="cylinder" size=".03 .03" pos="0 .1 .0" euler="90 0 0" mass=".05" material="graphite"/>
        <geom type="cylinder" size=".016 .014" pos="0 0 .1" mass=".02" material="rose"/><geom type="cylinder" size=".016 .014" pos="0 0 -.1" mass=".02" material="graphite"/>
        <site name="lens" pos="0 -.13 0"/>
      </body>
      <body name="drone" mocap="true">
        <geom type="box" size=".035 .03 .014" material="shell"/>
        ${[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, y]) => `<geom type="capsule" size=".004" fromto="0 0 .005 ${x * 0.05} ${y * 0.05} .012" material="graphite"/>
          <geom type="cylinder" size=".03 .002" pos="${x * 0.05} ${y * 0.05} .018" material="glass"/>`).join('')}
      </body>
    </worldbody>
    <actuator>${['x', 'y', 'z'].map((a, i) => `<motor name="${a}" joint="ball" gear="${[0, 1, 2].map((k) => (k === i ? 1 : 0)).join(' ')} 0 0 0" ctrlrange="-3 3"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, fail, tell, sfx }) {
    const robot = sim.body('robot'), drone = sim.body('drone'), lens = sim.site('lens');
    const motors = ['x', 'y', 'z'].map((name) => sim.actuator(name));
    const center = new Vector3(0, 0, MIDDLE);
    const face = viz.face(robot, v(0, -0.082, 0.045), 0.045);
    const zone = viz.zone('ball', v(WIDTH, 0, 0), v(0, 0, 0));
    const beams = [viz.line('energy', { width: 0.008, shadow: false }), viz.line('signal', { width: 0.004, shadow: false })];
    const reach = [viz.arrow('player', { scale: 0.2, width: 0.01 }), viz.arrow('player', { scale: 0.2, width: 0.01 })];
    const axis = viz.arrow('signal', { scale: 0.23, width: 0.007 }), turn = viz.twist('signal', { full: 2 * Math.PI, radius: 0.15 });
    const cells = [-0.3, -0.1, 0.1, 0.3].map((x) => ({ x: x + 0.012, z: 0.075 }));
    const digits = viz.add(new Digits(cells, -0.235, 0.053));
    const title = viz.label('', 'signal').at(v(0, -0.22, 0.2));
    const power = hud.gauge({ label: 'Drone battery', unit: '%', min: 0, max: 100, color: 'energy', digits: 0 });
    // Three rings, one per angle: left-right, up-down and roll. Each hangs in the one before.
    const steel = new MeshStandardMaterial({ color: 0x8d93a3, metalness: 0.5, roughness: 0.35, side: DoubleSide });
    const rings = [0.205, 0.18, 0.155].map((r) => viz.add(new Mesh(new TorusGeometry(r, 0.0055, 10, 72), steel)));
    for (const ring of rings) ring.position.copy(center);

    const want = new Quaternion(), about = new Quaternion(), now = new Quaternion(), error = new Quaternion();
    const Z = new Vector3(0, 0, 1), X = new Vector3(1, 0, 0);
    const forward = new Vector3(), dir = new Vector3(), at = new Vector3(), spot = new Vector3(), arrow = new Vector3(), spin = new Vector3();
    let changed = 0; // how far up the beam was at the last change to four numbers
    let yaw = 0, pitch = 0.1, gone = 0, unlit = 0, lit = false, touched = false, before = 'angles', warned = false, power01 = 1;

    /** The route is a chain of arcs on the dome. */
    const locate = (s: number, out: Vector3) => {
      let i = 0;
      while (i < LEGS.length - 1 && s > LEGS[i]) s -= LEGS[i++];
      const k = Math.min(1, s / LEGS[i]) * LEGS[i], sin = Math.sin(LEGS[i]);
      return out.copy(ROUTE[i]).multiplyScalar(Math.sin(LEGS[i] - k) / sin).addScaledVector(ROUTE[i + 1], Math.sin(k) / sin);
    };
    const aim = { x: 0, y: 0 };
    return {
      gone: () => gone / LENGTH,
      /** Where the drone is, seen by the robot: what a player reads from the beam and the drone. */
      aim() {
        arrow.copy(dir).applyQuaternion(about.copy(robot.quat).invert());
        const k = 7;
        aim.x = arrow.x * k;
        aim.y = arrow.z * k;
        return aim;
      },
      step(dt) {
        const { steer, mode } = controls;
        if (mode.value !== before) {
          before = mode.value;
          if (before === 'quaternion') changed = pitch;
          sfx('pop');
          forward.set(0, -1, 0).applyQuaternion(want);
          yaw = Math.atan2(forward.x, -forward.y);
          pitch = Math.asin(Math.max(-1, Math.min(1, forward.z)));
        }
        const dx = steer.value.x * RATE * dt, dy = steer.value.y * RATE * dt;
        if (mode.value === 'angles') {
          yaw += dx;
          pitch = Math.max(-0.4, Math.min(Math.PI / 2, pitch + dy));
          want.setFromAxisAngle(Z, yaw).multiply(about.setFromAxisAngle(X, -pitch));
        } else {
          want.multiply(about.setFromAxisAngle(Z, dx)).multiply(about.setFromAxisAngle(X, -dy)).normalize();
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

        locate(gone, dir);
        drone.place(at.copy(dir).multiplyScalar(DOME).add(center));
        zone.pos.copy(at);
        spot.set(0, -DOME, 0).applyQuaternion(now).add(center);
        lit = zone.contains(spot);
        if (lit) {
          if (!touched) sfx('ding', 0.5);
          touched = true;
          unlit = 0;
          gone = Math.min(LENGTH, gone + SPEED * dt);
        } else if (touched) unlit += dt;
        power01 += Math.max(-dt / PATIENCE, Math.min(2 * dt, 1 - unlit / PATIENCE - power01));
        if (!warned && mode.value === 'angles' && pitch > 1.4) {
          warned = true;
          tell('Near the top, left and right hardly move the beam any more.');
        }
        if (unlit > PATIENCE && gone < LENGTH) {
          fail(mode.value === 'angles' && pitch > 1.1
            ? 'Stuck at the top: left and right only spin the robot on the spot.' : 'The drone lost its power. Follow it with the beam.');
        }
      },
      progress: () => gone / LENGTH,
      live(n) {
        now.copy(robot.quat);
        n.w = now.w;
        n.a = 2 * Math.atan2(Math.hypot(now.x, now.y, now.z), now.w);
        n.angles = controls.mode.value === 'angles' ? 1 : 0;
        n.up = (n.angles ? pitch : changed) / RAD;
      },
      frame() {
        const angles = controls.mode.value === 'angles';
        now.copy(robot.quat);
        zone.fill = gone / LENGTH;
        beams[0].visible = beams[1].visible = false;
        beams[lit ? 0 : 1].set(lens.pos, lit ? at : spot);
        // Where the stick can push the beam: the arrow for left-right dies at the top.
        for (let i = 0; i < 2; i++) {
          arrow.copy(i === 0 ? X : Z).applyQuaternion(now);
          if (i === 0 && angles) arrow.multiplyScalar(Math.cos(pitch));
          reach[i].set(spot, arrow);
        }
        const locked = angles && pitch > 1.35;
        steel.color.setHex(locked ? QUANTITY.danger : 0x8d93a3);
        for (let i = 0; i < 3; i++) rings[i].visible = angles;
        rings[1].quaternion.copy(now).multiply(about.setFromAxisAngle(spin.set(0, 1, 0), Math.PI / 2));
        rings[2].quaternion.copy(now).multiply(about.setFromAxisAngle(X, Math.PI / 2));
        axis.visible = turn.visible = false;
        if (angles) {
          title.text = '3 angles';
          digits.show(0, yaw / RAD, true);
          digits.show(1, pitch / RAD, true);
          digits.show(2, 0, true);
          digits.show(3, NaN);
        } else {
          title.text = 'w, x, y, z';
          digits.show(0, now.w);
          digits.show(1, now.x);
          digits.show(2, now.y);
          digits.show(3, now.z);
          const s = Math.hypot(now.x, now.y, now.z);
          if (s > 0.02) {
            arrow.set(now.x, now.y, now.z).divideScalar(s);
            axis.set(center, arrow);
            turn.set(center, arrow.multiplyScalar(2 * Math.atan2(s, now.w)));
          }
        }
        power.set(100 * Math.max(0, power01));
        face.mood = !touched ? 'calm' : lit ? 'happy' : locked ? 'dizzy' : 'worried';
      },
    };
  },

  *solution(s) {
    const zero = { x: 0, y: 0 };
    s.say('Up the front: three angles do fine.');
    while (s.run.gone() < 0.15) yield s.set('steer', s.run.aim());
    s.say('Near the top two rings line up. Switch to the 4 numbers now.');
    yield s.set('mode', 'quaternion');
    while (s.run.gone() < 0.4) yield s.set('steer', s.run.aim());
    s.say('One axis and one turn: every direction still works.');
    while (s.run.gone() < 0.7) yield s.set('steer', s.run.aim());
    s.say('Over the top again, without a stop.');
    while (s.run.gone() < 1) yield s.set('steer', s.run.aim());
    yield s.set('steer', zero);
  },
});
