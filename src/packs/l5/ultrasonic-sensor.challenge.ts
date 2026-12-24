import { bench, defineChallenge, QOS, QUANTITY, Quaternion, v } from '@kit';
import { Dots } from './l5-range-dots.ts';

/** Glass doors: where they stand and how far they are turned from facing the robot, in degrees. */
const DOORS = [{ x: -0.12, turn: 0 }, { x: 0.36, turn: 36 }, { x: 0.8, turn: -42 }] as const;
const START = -0.78, EAR = 0.095; // where the robot starts, height of the sensor
const RAYS = 25, CONE = 15; // rays per ping, half the opening angle in degrees
const STEP = (2 * CONE) / (RAYS - 1);
const SOUND = 343, SHOWN = 2.4; // m/s in air, and as drawn
const EVERY = 0.55, REACH = 0.62; // seconds between pings, metres
const NEAR = 0.17, FAR = 0.23; // metres: the gap that opens a door
const HALF = 0.21; // half the width of a door
const RAD = Math.PI / 180;

export default defineChallenge({
  hook: 'Cameras and lasers look straight through glass. Sound does not.',
  goal: 'Stop with the echo at 20 cm to open each of the three glass doors.',
  why: 'Ultrasonic sensors find glass and water for a few cents. They cannot tell where in the wide beam the echo came from.',
  hints: ['A ping flies out and back. The later the echo, the farther the glass.', 'No echo? Slanted glass throws the sound aside. Turn the ear to face the glass.', 'Turn the ear left about 36° for the second door, and right about 42° for the third.'],
  simplified: 'Sound is drawn about 140 times slower than real. It bounces like light off a mirror and is heard only when it comes straight back.',
  camera: { from: [-0.05, -1.38, 1.4], look: [0, 0.02, 0] },
  mat: { size: [2, 0.95] },
  controls: {
    drive: { type: 'slider', label: 'Drive', min: -1, max: 1, value: 0, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
    ear: { type: 'slider', label: 'Turn the ear', min: -60, max: 60, value: 0, step: 1, unit: '°', keys: ['KeyA', 'KeyD'] },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${[-1, 1].map((s) => `<geom class="show" type="box" size=".98 .006 .004" pos="0 ${s * 0.05} .004" material="steel"/>`).join('')}
      <body name="robot" pos="${START} 0 0">
        <joint name="x" type="slide" axis="1 0 0"/>
        <geom name="shell" type="box" size=".07 .055 .025" pos="0 0 .05" mass="1" material="shell"/>
        ${[-1, 1].flatMap((x) => [-1, 1].map((y) => `<geom class="show" type="cylinder" size=".022 .008" pos="${x * 0.045} ${y * 0.056} .03" euler="90 0 0" mass=".02" material="rubber"/>`)).join('')}
        <body name="head" pos=".02 0 ${EAR}">
          <joint name="ear" axis="0 0 1" damping=".01" armature=".0005"/>
          <geom class="show" type="cylinder" size=".034 .02" mass=".05" material="sky"/>
          ${[-1, 1].map((y) => `<geom class="show" type="cylinder" size=".013 .009" pos=".036 ${y * 0.016} 0" euler="0 90 0" mass=".005" material="steel"/>`).join('')}
          ${Array.from({ length: RAYS }, (_, i) => { const a = (i * STEP - CONE) * RAD; return `<site name="ray${i}" zaxis="${Math.cos(a)} ${Math.sin(a)} 0"/>`; }).join('')}
        </body>
      </body>
      ${DOORS.map(({ x, turn }, i) => `<body name="door${i}" pos="${x} 0 .1"><joint name="door${i}" type="slide" axis="0 0 1" range="-.23 0" limited="true"/>
        <geom name="glass${i}" type="box" size=".005 ${HALF} .09" euler="0 0 ${turn}" mass=".5" material="glass"/>
        <geom class="show" type="box" size=".009 ${HALF} .006" pos="0 0 .092" euler="0 0 ${turn}" mass=".05" material="graphite"/></body>`).join('')}
    </worldbody>
    <contact>${DOORS.map((_, i) => `<exclude body1="world" body2="door${i}"/>`).join('')}</contact>
    <actuator>
      <velocity name="x" joint="x" kv="30" forcerange="-3 3"/><position name="ear" joint="ear" kp=".5" dampratio="1"/>
      ${DOORS.map((_, i) => `<position name="door${i}" joint="door${i}" kp="120" dampratio="1"/>`).join('')}
    </actuator>
    <sensor>${Array.from({ length: RAYS }, (_, i) => `<rangefinder name="ray${i}" site="ray${i}" data="dist normal"/>`).join('')}</sensor>`),

  start({ sim, controls, viz, hud, ros, sfx, tell, fail, hold }) {
    const robot = sim.body('robot'), shell = sim.geom('shell'), head = sim.body('head'), drive = sim.actuator('x'), ear = sim.actuator('ear');
    const panes = DOORS.map((_, i) => sim.geom(`glass${i}`)), doors = DOORS.map((_, i) => sim.actuator(`door${i}`));
    const rays = Array.from({ length: RAYS }, (_, i) => sim.sensor(`ray${i}`));

    const node = ros.node('/ultrasonic'), range = node.publisher('/ultrasound', 'sensor_msgs/msg/Range', QOS.sensor);
    Object.assign(range.msg, { radiation_type: 0, field_of_view: 2 * CONE * RAD, min_range: 0.02, max_range: REACH, range: Infinity });
    range.msg.header.frame_id = 'ultrasonic_link';
    node.staticTransform('base_link', 'ultrasonic_link', v(0.02, 0, EAR));

    const face = viz.face(robot, v(0, -0.057, 0.052), 0.034);
    const gauge = hud.gauge({ label: 'Echo distance', unit: 'cm', min: 0, max: 60, color: 'signal', goal: [NEAR * 100, FAR * 100] });
    const label = viz.label('Ping...', 'signal'), square = viz.line('goal', { width: 0.003, shadow: false });
    const dots = new Dots(RAYS, 0.0085);
    viz.add(dots.mesh);
    // One ping: where it began, and for each ray its way out, its length and its way after the bounce.
    const from = v(0, 0, 0), out = rays.map(() => v(1, 0, 0)), back = rays.map(() => v(1, 0, 0)), normal = v(0, 0, 0), to = v(0, 0, 0), foot = v(0, 0, 0);
    const length = rays.map(() => 0), heard = rays.map(() => false), turn = new Quaternion();
    let age = Infinity, echo = Infinity, measured = Infinity, silent = 0, last = REACH, opened = 0, held = 0, crashed = false, told = false;
    const parked = hold(1.3);

    const ping = () => {
      age = 0;
      echo = Infinity;
      from.copy(head.pos);
      turn.copy(head.quat);
      for (let i = 0; i < RAYS; i++) {
        const a = (i * STEP - CONE) * RAD, hit = rays[i].at(0);
        out[i].set(Math.cos(a), Math.sin(a), 0).applyQuaternion(turn);
        length[i] = hit < 0 ? Infinity : hit;
        normal.set(rays[i].at(1), rays[i].at(2), rays[i].at(3));
        const along = out[i].dot(normal);
        back[i].copy(out[i]).addScaledVector(normal, -2 * along);
        heard[i] = hit > 0 && hit < REACH && Math.abs(along) > Math.cos(STEP * 0.51 * RAD);
        if (heard[i] && hit < echo) {
          echo = hit;
          foot.copy(from).addScaledVector(out[i], hit);
        }
      }
    };
    const receive = (distance: number) => {
      measured = distance;
      if (distance < Infinity) last = distance;
      range.msg.range = distance;
      range.publish();
      if (distance < Infinity) {
        sfx('tap', 0.4);
        label.text = `${((2000 * distance) / SOUND).toFixed(1)} ms = ${Math.round(distance * 100)} cm`;
      } else {
        label.text = 'No echo';
        if (++silent > 3 && opened > 0 && !told) {
          told = true;
          tell('The glass is slanted: the sound bounces away. Turn the ear.');
        }
      }
    };

    return {
      opened: () => opened,
      measured: () => measured,
      step(dt) {
        const over = crashed || opened === DOORS.length;
        drive.ctrl = over ? 0 : controls.drive.value * 0.28;
        ear.ctrl = -controls.ear.value * RAD;
        const before = age;
        age += dt;
        // The number is known only when the echo is back, not when the ping leaves.
        const due = Math.min(2 * echo, 2 * REACH) / SHOWN;
        if (before < due && age >= due) receive(echo);
        if (age > EVERY) ping();

        if (over) return;
        held = parked(measured > NEAR && measured < FAR && Math.abs(robot.vel.x) < 0.01);
        if (held === 1) {
          doors[opened].ctrl = -0.225;
          viz.pop('Open!', robot.pos.setZ(0.2), 'goal');
          sfx('ding');
          held = silent = 0;
          measured = echo = Infinity;
          opened++;
        }
        for (let i = opened; i < panes.length; i++) {
          if (!sim.touching(shell, panes[i])) continue;
          crashed = true;
          sfx('thud');
          fail(measured === Infinity ? 'Bump! No echo does not mean no glass. Turn the ear to face it.' : 'Bump! Stop when the echo says 20 cm.');
        }
      },
      progress: () => (opened + held * 0.95) / DOORS.length,
      live(n) {
        n.d = last;
        n.v = SOUND;
        n.t = (2 * last) / SOUND;
        n.heard = Number(measured < Infinity);
      },
      frame() {
        gauge.set(measured * 100); // no echo: no number
        label.at(robot.pos, 0.2);
        const fresh = measured < Infinity && opened < DOORS.length;
        square.visible = fresh;
        if (fresh) square.set(head.pos, foot);
        face.mood = crashed ? 'dizzy' : held > 0 || opened === DOORS.length ? 'happy' : measured === Infinity ? 'worried' : 'calm';
        const flown = age * SHOWN;
        for (let i = 0; i < RAYS; i++) {
          const there = length[i], after = flown - there;
          const gone = age === Infinity || (after < 0 ? flown > REACH : heard[i] ? after > there : after > 0.3);
          if (after < 0) to.copy(from).addScaledVector(out[i], Math.min(flown, 9));
          else to.copy(from).addScaledVector(out[i], there).addScaledVector(back[i], Math.min(after, 9));
          dots.set(i, to.x, to.y, to.z, gone ? 0 : heard[i] && after > 0 ? 1.7 : 1, after < 0 ? QUANTITY.signal : heard[i] ? QUANTITY.goal : QUANTITY.danger);
        }
      },
    };
  },

  *solution(s) {
    const { run } = s;
    /** Drives towards the glass, slower when close, until the echo says 20 cm. */
    function* approach(door: number) {
      while (run.opened() === door) {
        const off = Math.min(0.3, run.measured() - 0.2);
        yield s.set('drive', Math.abs(off) < 0.015 ? 0 : Math.sign(off) * Math.min(0.55, 0.12 + 2 * Math.abs(off)), 0.05);
        yield s.wait(0.05);
      }
      yield s.set('drive', 0);
    }
    s.say('Ping, bounce, echo. Drive until the echo comes from 20 cm.');
    yield s.wait(0.8);
    yield* approach(0);
    s.say('This glass is slanted: the ping bounces aside. No echo.');
    yield s.wait(2);
    s.say('Turn the ear until it faces the glass.');
    yield s.set('ear', -36, 1);
    yield s.wait(1);
    yield* approach(1);
    s.say('The last one leans the other way.');
    yield s.set('ear', 42, 1.4);
    yield s.wait(1);
    yield* approach(2);
    yield s.wait(0.5);
  },
});
