import { bench, defineChallenge, QOS, QUANTITY, Quaternion, v } from '@kit';
import { Dots } from './l5-range-dots.ts';

const DOORS = 3, START = -0.8, EAR = 0.095; // glass doors, where the robot starts, height of the sensor
const RAYS = 25, CONE = 15; // rays per ping, half the opening angle in degrees
const STEP = (2 * CONE) / (RAYS - 1);
const SOUND = 343, SHOWN = 2.4; // m/s in air, and as drawn
const EVERY = 0.55, REACH = 0.72; // seconds between pings, metres
const NEAR = 0.155, FAR = 0.245; // metres: the gap that opens a door
const HALF = 0.21; // half the width of a door
const SWAY = 17, BEAT = 10; // the last door swings by so many degrees, once in so many seconds
const GLINT = 0.45; // seconds that the spots stay where sound met glass
const RAD = Math.PI / 180;

export default defineChallenge({
  hook: 'Glass doors that nobody sees. The robot has to hear them.',
  goal: 'Find each hidden glass by its echo and stop 20 cm in front of it. Three doors.',
  why: 'Ultrasonic sensors find glass and water for a few cents. They cannot tell where in the wide beam the echo came from.',
  hints: ['A ping flies out and back. The later the echo, the farther the glass. 20 cm: 1.2 ms.', 'No echo? The glass is slanted and throws the sound aside. The dots show where they hit.', 'Turn the ear until it faces the glass. The last door swings: follow it, and keep your gap.'],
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
      ${Array.from({ length: DOORS }, (_, i) => `<body name="door${i}" mocap="true" pos="${0.4 * i} 0 .1">
        <geom name="glass${i}" type="box" size=".005 ${HALF} .09" material="glass"/>
        <geom name="rail${i}" class="show" type="box" size=".009 ${HALF} .006" pos="0 0 .092" material="graphite"/></body>`).join('')}
    </worldbody>
    <actuator><velocity name="x" joint="x" kv="30" forcerange="-3 3"/><position name="ear" joint="ear" kp=".5" dampratio="1"/></actuator>
    <sensor>${Array.from({ length: RAYS }, (_, i) => `<rangefinder name="ray${i}" site="ray${i}" data="dist normal"/>`).join('')}</sensor>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, hold }) {
    const robot = sim.body('robot'), shell = sim.geom('shell'), head = sim.body('head'), drive = sim.actuator('x'), ear = sim.actuator('ear');
    const rays = Array.from({ length: RAYS }, (_, i) => sim.sensor(`ray${i}`));
    // The first door stands straight, the second leans to one side, the last one swings on the other side. All stand elsewhere in every try.
    const side = rng.next() < 0.5 ? -1 : 1, leans = [0, side * rng.range(28, 42), -side * rng.range(26, 32)], places = [rng.range(-0.22, -0.08), rng.range(0.28, 0.38), rng.range(0.78, 0.84)];
    const doors = places.map((x, i) => ({ x, lean: leans[i], z: 0.1, body: sim.body(`door${i}`), glass: sim.geom(`glass${i}`), meshes: [sim.geom(`glass${i}`).id, sim.geom(`rail${i}`).id] }));

    const node = ros.node('/ultrasonic'), range = node.publisher('/ultrasound', 'sensor_msgs/msg/Range', QOS.sensor);
    Object.assign(range.msg, { radiation_type: 0, field_of_view: 2 * CONE * RAD, min_range: 0.02, max_range: REACH, range: Infinity });
    range.msg.header.frame_id = 'ultrasonic_link';
    node.staticTransform('base_link', 'ultrasonic_link', v(0.02, 0, EAR));

    const face = viz.face(robot, v(0, -0.057, 0.052), 0.034);
    const gauge = hud.gauge({ label: 'Echo time', unit: 'ms', min: 0, max: 4, digits: 1, color: 'goal' });
    const label = viz.label('Ping...', 'signal'), square = viz.line('goal', { width: 0.003, shadow: false });
    const dots = new Dots(RAYS, 0.0085), glints = new Dots(RAYS, 0.0085);
    viz.add(dots.mesh);
    viz.add(glints.mesh);
    // One ping: where it began, and for each ray its way out, its length and its way after the bounce.
    const from = v(0, 0, 0), out = rays.map(() => v(1, 0, 0)), back = rays.map(() => v(1, 0, 0)), normal = v(0, 0, 0), to = v(0, 0, 0), foot = v(0, 0, 0);
    const length = rays.map(() => 0), heard = rays.map(() => false), turn = new Quaternion(), up = v(0, 0, 1), at = v(0, 0, 0);
    let age = Infinity, echo = Infinity, measured = Infinity, silent = 0, last = REACH, opened = 0, held = 0, bumped = 0, bumps = 0, told = false;
    const parked = hold(1);

    const ping = () => {
      age = 0;
      echo = Infinity;
      from.copy(head.pos);
      turn.copy(head.quat);
      for (let i = 0; i < RAYS; i++) {
        const a = (i * STEP - CONE) * RAD, hit = rays[i].at(0);
        out[i].set(Math.cos(a), Math.sin(a), 0).applyQuaternion(turn);
        length[i] = hit < 0 || hit > REACH ? Infinity : hit;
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
      range.msg.range = distance;
      range.publish();
      if (distance < Infinity) {
        last = distance;
        silent = 0;
        sfx('tap', 0.4);
        label.text = `Echo after ${((2000 * distance) / SOUND).toFixed(1)} ms`;
      } else {
        label.text = 'No echo';
        if (++silent > 3 && opened > 0 && !told) {
          told = true;
          tell('Silence does not mean a free road. Watch where the sound goes, and turn the ear.');
        }
      }
    };

    return {
      opened: () => opened,
      measured: () => measured,
      bumps: () => bumps,
      /** Where the ear has to point, in degrees of its slider. */
      facing: () => -doors[Math.min(opened, DOORS - 1)].lean,
      step(dt) {
        const over = opened === DOORS;
        bumped -= dt;
        drive.ctrl = over ? 0 : bumped > 0 ? -0.22 : controls.drive.value * 0.28;
        controls.drive.enabled = bumped <= 0;
        ear.ctrl = -controls.ear.value * RAD;
        for (let i = 0; i < DOORS; i++) {
          const door = doors[i];
          if (i < opened) door.z = Math.max(-0.13, door.z - 0.5 * dt);
          door.lean = leans[i] + (i === 2 ? SWAY * Math.sin((2 * Math.PI * sim.time) / BEAT) : 0);
          door.body.place(at.set(door.x, 0, door.z), turn.setFromAxisAngle(up, door.lean * RAD));
        }
        const before = age;
        age += dt;
        // The number is known only when the echo is back, not when the ping leaves.
        const due = Math.min(2 * echo, 2 * REACH) / SHOWN;
        if (before < due && age >= due) receive(echo);
        if (age > EVERY) ping();
        if (over) return;
        held = parked(bumped <= 0 && measured > NEAR && measured < FAR && Math.abs(robot.vel.x) < 0.01);
        if (held === 1) {
          opened++;
          viz.pop('Open!', robot.pos.setZ(0.2), 'goal');
          sfx('ding');
          held = silent = 0;
          measured = echo = Infinity;
          label.text = opened === DOORS ? '' : 'Ping...';
          if (opened === 2) tell('The last door swings to and fro. Follow it with the ear.');
          return;
        }
        if (bumped > 0 || !sim.touching(shell, doors[opened].glass)) return;
        bumped = 1.3;
        bumps++;
        measured = Infinity;
        sfx('thud');
        tell(silent > 0 ? 'Bump! No echo does not mean no glass.' : 'Bump! A short echo time means that the glass is close.');
      },
      progress: () => (opened + held * 0.95) / DOORS,
      live(n) {
        n.d = last;
        n.v = SOUND;
        n.t = (2 * last) / SOUND;
        n.heard = Number(measured < Infinity);
        n.bumps = bumps;
      },
      frame() {
        gauge.set((measured * 2000) / SOUND); // no echo: no number
        label.at(robot.pos, 0.2);
        const fresh = measured < Infinity && opened < DOORS;
        square.visible = fresh;
        if (fresh) square.set(head.pos, foot);
        face.mood = bumped > 0 ? 'dizzy' : held > 0 || opened === DOORS ? 'happy' : measured === Infinity ? 'worried' : 'calm';
        // Glass is seen only when it is open, or by a robot that has just run into it.
        for (let i = 0; i < DOORS; i++) for (const id of doors[i].meshes) viz.scene.meshes[id]!.visible = i < opened || (i === opened && bumped > 0);
        const flown = age * SHOWN;
        for (let i = 0; i < RAYS; i++) {
          const there = length[i], after = flown - there;
          const gone = age === Infinity || (after < 0 ? flown > REACH : heard[i] ? after > there : after > 0.3);
          if (after < 0) to.copy(from).addScaledVector(out[i], Math.min(flown, 9));
          else to.copy(from).addScaledVector(out[i], there).addScaledVector(back[i], Math.min(after, 9));
          dots.set(i, to.x, to.y, to.z, gone ? 0 : heard[i] && after > 0 ? 1.7 : 1, after < 0 ? QUANTITY.signal : heard[i] ? QUANTITY.goal : QUANTITY.danger);
          // The spots where the sound met the glass: they show how it stands.
          const since = after / SHOWN;
          if (since > 0 && since < GLINT) to.copy(from).addScaledVector(out[i], there);
          glints.set(i, to.x, to.y, to.z, since > 0 && since < GLINT ? 1 - since / GLINT : 0, heard[i] ? QUANTITY.goal : QUANTITY.danger);
        }
      },
    };
  },

  *solution(s) {
    const { run } = s;
    /** Follows the glass with the ear and drives towards it, slower when close, until the echo says 20 cm. */
    function* approach(door: number) {
      while (run.opened() === door) {
        const seen = run.measured(), off = seen === Infinity ? 0.12 : seen - 0.2;
        yield s.all(s.set('drive', Math.abs(off) < 0.02 ? 0 : Math.sign(off) * Math.min(0.55, 0.12 + 2 * Math.abs(off)), 0.05), s.set('ear', Math.round(run.facing()), 0.05));
        yield s.wait(0.05);
      }
      yield s.set('drive', 0, 0.05);
    }
    s.say('Ping, bounce, echo. Drive until the echo comes from 20 cm.');
    yield* approach(0);
    s.say('No echo, and the dots fly aside: this glass is slanted. Turn the ear to face it.');
    yield s.wait(1.5);
    yield s.set('ear', Math.round(run.facing()), 1);
    yield* approach(1);
    s.say('The last one leans the other way, and it swings. Follow it.');
    yield s.set('ear', Math.round(run.facing()), 1.4);
    yield* approach(2);
    yield s.wait(0.5);
  },
});
