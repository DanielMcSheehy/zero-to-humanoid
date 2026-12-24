import { bench, defineChallenge, QOS, QUANTITY, Quaternion, v } from '@kit';
import { Dots } from './l5-range-dots.ts';

const START = { x: -0.62, y: 0 }, NOSE = 0.05, EAR = 0.095; // where the robot starts; the sensor in front of its middle, and its height
/** How far it has to drive in the three rooms, metres. Further apart than the doors forgive, so that no number fits two rooms. */
const DRIVES = [0.14, 0.27, 0.4];
const STOP = 0.2, FORGIVE = 0.05; // metres in front of the glass where a door sees the robot
const RAYS = 25, CONE = 15; // rays per ping, half the opening angle in degrees
const STEP = (2 * CONE) / (RAYS - 1);
const SOUND = 343, SHOWN = 2.4; // m/s in air, and as drawn
const EVERY = 0.6, REACH = 0.68; // seconds between pings, metres
const NEARBY = 0.13; // metres around the sensor where a flying ping is drawn while the glass is unseen
const HALF = 0.21; // half the width of a door
const PACE = 0.3; // m/s
const RAD = Math.PI / 180;

export default defineChallenge({
  hook: 'Three glass doors, and nobody sees them. The robot can only listen.',
  goal: 'Use the echo time: stop 20 cm in front of each hidden glass door.',
  why: 'Ultrasonic sensors find glass and water for a few cents. They cannot tell where in the wide beam the echo came from.',
  hints: ['Sound flies 34 cm in 1 ms. But the echo flew there and back.', 'No echo? The glass is slanted. Turn the robot until it answers.', 'Halve the whole flight, then leave 20 cm in front of the glass.'],
  simplified: 'Sound is drawn about 140 times slower than real. It bounces like light off a mirror and is heard only when it comes straight back.',
  camera: { from: [0, -1.2, 1.3], look: [0, 0, 0] },
  mat: { size: [1.6, 1.1] },
  controls: {
    turn: { type: 'slider', label: 'Turn', min: -60, max: 60, value: 0, step: 1, unit: '°', keys: ['KeyA', 'KeyD'] },
    way: { type: 'slider', label: 'Drive forward', min: 0, max: 60, value: 0, step: 1, unit: 'cm', keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="turntable" pos="${START.x} ${START.y} 0">
        <joint name="turn" axis="0 0 1" damping=".01" armature=".01"/>
        <geom class="show" type="cylinder" size=".02 .004" pos="0 0 .004" mass=".05" material="graphite"/>
        <body name="robot"><joint name="x" type="slide" axis="1 0 0"/>
          <geom name="shell" type="box" size=".07 .055 .025" pos="0 0 .05" mass="1" material="shell"/>
          ${[-1, 1].flatMap((x) => [-1, 1].map((y) => `<geom class="show" type="cylinder" size=".022 .008" pos="${x * 0.045} ${y * 0.056} .03" euler="90 0 0" mass=".02" material="rubber"/>`)).join('')}
          <geom class="show" type="cylinder" size=".034 .02" pos=".014 0 ${EAR}" mass=".05" material="sky"/>
          ${[-1, 1].map((y) => `<geom class="show" type="cylinder" size=".013 .009" pos="${NOSE} ${y * 0.016} ${EAR}" euler="0 90 0" mass=".005" material="steel"/>`).join('')}
          ${Array.from({ length: RAYS }, (_, i) => { const a = (i * STEP - CONE) * RAD; return `<site name="ray${i}" pos="${NOSE} 0 ${EAR}" zaxis="${Math.cos(a)} ${Math.sin(a)} 0"/>`; }).join('')}
        </body>
      </body>
      <body name="door" mocap="true" pos="0 0 -.5">
        <geom name="glass" type="box" size=".005 ${HALF} .09" material="glass"/>
        <geom name="rail" class="show" type="box" size=".009 ${HALF} .006" pos="0 0 .092" material="graphite"/></body>
    </worldbody>
    <actuator>
      <position name="turn" joint="turn" kp="4" dampratio="1"/>
      <position name="x" joint="x" kp="120" dampratio="1" forcerange="-3 3"/>
    </actuator>
    <sensor>${Array.from({ length: RAYS }, (_, i) => `<rangefinder name="ray${i}" site="ray${i}" data="dist normal"/>`).join('')}</sensor>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail }) {
    const robot = sim.body('robot'), shell = sim.geom('shell'), glass = sim.geom('glass'), door = sim.body('door'), parts = [glass, sim.geom('rail')];
    const drive = sim.actuator('x'), turntable = sim.actuator('turn'), slide = sim.joint('x');
    const rays = Array.from({ length: RAYS }, (_, i) => sim.sensor(`ray${i}`));
    // The first glass stands straight. The next two lean, one to each side.
    const side = rng.next() < 0.5 ? -1 : 1, order = [0, 1, 2];
    for (let i = 2; i > 0; i--) {
      const k = Math.floor(rng.range(0, i + 1)), kept = order[i];
      order[i] = order[k];
      order[k] = kept;
    }
    const rooms = order.map((k, i) => ({ need: DRIVES[k] + rng.range(-0.02, 0.02), lean: i === 0 ? 0 : (i === 1 ? side : -side) * rng.range(28, 42) * RAD }));

    const node = ros.node('/ultrasonic'), range = node.publisher('/ultrasound', 'sensor_msgs/msg/Range', QOS.sensor);
    Object.assign(range.msg, { radiation_type: 0, field_of_view: 2 * CONE * RAD, min_range: 0.02, max_range: REACH, range: Infinity });
    range.msg.header.frame_id = 'ultrasonic_link';
    node.staticTransform('base_link', 'ultrasonic_link', v(NOSE, 0, EAR));

    const face = viz.face(robot, v(0, -0.057, 0.052), 0.034);
    const gauge = hud.gauge({ label: 'Echo time', unit: 'ms', min: 0, max: 4, digits: 1, color: 'goal' });
    const label = viz.label('Ping...', 'signal'), gap = viz.line('goal', { width: 0.004, measure: true, shadow: false });
    const dots = new Dots(RAYS, 0.0085);
    viz.add(dots.mesh);

    // One ping: where it began, and for each ray its way out, its length and its way after the bounce.
    const from = v(0, 0, 0), out = rays.map(() => v(1, 0, 0)), back = rays.map(() => v(1, 0, 0)), normal = v(0, 0, 0), to = v(0, 0, 0), foot = v(0, 0, 0);
    const length = rays.map(() => 0), heard = rays.map(() => false), home = v(0, 0, 0), lean = new Quaternion(), up = v(0, 0, 1);
    let state: 'listen' | 'drive' | 'check' | 'open' | 'return' | 'over' = 'return';
    let room = -1, age = Infinity, echo = Infinity, measured = Infinity, last = 0, wait = 0, silent = 0, told = false, sent = 0, stopped = 0, seen = false, lost = false;

    const ping = () => {
      age = 0;
      echo = Infinity;
      from.set(NOSE, 0, EAR).applyQuaternion(robot.quat).add(robot.pos);
      for (let i = 0; i < RAYS; i++) {
        const a = (i * STEP - CONE) * RAD, hit = rays[i].at(0);
        out[i].set(Math.cos(a), Math.sin(a), 0).applyQuaternion(robot.quat);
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
    /** The next room: a door that nobody sees. */
    const enter = () => {
      room++;
      const { need, lean: angle } = rooms[room], far = need + STOP + NOSE;
      home.set(START.x + far * Math.cos(angle), START.y + far * Math.sin(angle), 0.1);
      door.place(home, lean.setFromAxisAngle(up, angle));
      state = 'listen';
      seen = false;
      silent = 0;
      wait = 0.3;
      measured = Infinity;
      age = Infinity;
    };
    const judge = () => {
      stopped = measured;
      if (measured > STOP - FORGIVE && measured < STOP + FORGIVE) {
        state = 'open';
        wait = 1;
        viz.pop('Open!', home, 'goal');
        sfx('ding');
        return;
      }
      state = 'over';
      lost = true;
      if (measured === Infinity) fail('No echo from here: the glass is not in front of the robot.');
      else fail(`${Math.round(measured * 100)} cm away: too ${measured > STOP ? 'far, the door does not see you' : 'close, the door cannot open'}.`);
    };
    const receive = (distance: number) => {
      measured = distance;
      range.msg.range = distance;
      range.publish();
      if (distance < Infinity) sfx('tap', 0.4);
      if (state === 'check') return judge();
      if (distance < Infinity) last = distance;
      else if (++silent > 2 && !told) {
        told = true;
        tell('Silence does not mean a free road. This glass is slanted.');
      }
    };

    return {
      room: () => room,
      listening: () => state === 'listen' && measured < Infinity,
      measured: () => measured,
      lean: () => rooms[Math.min(room, 2)].lean / RAD,
      step(dt) {
        const free = state === 'listen';
        controls.turn.enabled = controls.way.enabled = controls.go.enabled = free;
        if (free) turntable.ctrl = -controls.turn.value * RAD;
        const before = age, due = Math.min(2 * echo, 2 * REACH) / SHOWN; // the number is known only when the echo is back
        age += dt;
        if (before < due && age >= due) receive(echo);
        wait -= dt;
        if (free) {
          if (wait < 0 && age > EVERY) ping();
          if (!controls.go.value) return;
          state = 'drive';
          seen = true;
          sent = controls.way.value / 100;
          age = Infinity;
          sfx('whoosh', 0.4);
        } else if (state === 'drive') {
          drive.ctrl = Math.min(sent, drive.ctrl + PACE * dt);
          if (sim.touching(shell, glass)) {
            state = 'over';
            lost = true;
            drive.ctrl = slide.pos;
            sfx('thud');
            fail('Bump! The echo time covers the way there and the way back.');
          } else if (drive.ctrl === sent && Math.abs(slide.vel) < 0.005 && Math.abs(slide.pos - sent) < 0.004) {
            state = 'check';
            ping();
          }
        } else if (state === 'open') {
          home.z = Math.max(-0.13, home.z - 0.4 * dt);
          door.place(home);
          if (wait < 0) state = room === 2 ? 'over' : 'return';
        } else if (state === 'return') {
          drive.ctrl = Math.max(0, drive.ctrl - 0.7 * dt);
          if (drive.ctrl === 0 && slide.pos < 0.01) enter();
        }
      },
      progress: () => (room + (state === 'open' || state === 'return' ? 1 : 0)) / 3,
      live(n) {
        n.v = SOUND;
        n.t = (2 * last) / SOUND;
        n.s = 2 * last;
        n.heard = Number(measured < Infinity);
        n.sent = sent;
        n.stopped = stopped;
      },
      frame() {
        const listening = state === 'listen';
        gauge.set(listening ? (measured * 2000) / SOUND : Infinity); // no echo: no number
        label.text = !listening ? '' : measured < Infinity ? `Echo after ${((measured * 2000) / SOUND).toFixed(1)} ms` : silent > 0 ? 'No echo' : 'Ping...';
        label.visible = listening;
        label.at(robot.pos, 0.19);
        for (const { id } of parts) viz.scene.meshes[id]!.visible = seen;
        gap.visible = lost ? measured < Infinity && age < Infinity : state === 'open';
        if (gap.visible) gap.set(from, foot);
        face.mood = lost ? 'dizzy' : state === 'open' || state === 'over' ? 'happy' : listening && measured === Infinity ? 'worried' : 'calm';
        const flown = age * SHOWN;
        for (let i = 0; i < RAYS; i++) {
          const there = length[i], after = flown - there;
          // Nobody sees sound: until the robot has gone, only its first and last bit is drawn.
          const hidden = !seen && (heard[i] ? Math.min(flown, 2 * there - flown) > NEARBY : flown > NEARBY);
          const gone = age === Infinity || hidden || (after < 0 ? flown > REACH : heard[i] ? after > there : after > 0.3);
          if (after < 0) to.copy(from).addScaledVector(out[i], Math.min(flown, 9));
          else to.copy(from).addScaledVector(out[i], there).addScaledVector(back[i], Math.min(after, 9));
          dots.set(i, to.x, to.y, to.z, gone ? 0 : heard[i] && after > 0 ? 1.7 : 1, after < 0 ? QUANTITY.signal : heard[i] ? QUANTITY.goal : QUANTITY.danger);
        }
      },
    };
  },

  *solution(s) {
    const { run } = s;
    for (let room = 0; room < 3; room++) {
      yield s.until(() => run.room() === room);
      if (room === 0) s.say('The echo time covers the way there and back. Half of the flight is the distance.');
      else {
        s.say(room === 1 ? 'No echo: this glass is slanted. Turn until it answers.' : 'The last one leans the other way.');
        yield s.wait(1);
        yield s.set('turn', -Math.round(run.lean()), 1.2);
      }
      yield s.wait(0.8);
      yield s.until(() => run.listening());
      const far = run.measured() * 100;
      s.say(`${((far * 20) / SOUND).toFixed(1)} ms: ${Math.round(2 * far)} cm of flight, glass at ${Math.round(far)} cm. Leave 20.`);
      yield s.set('way', Math.round(far - STOP * 100), 1);
      yield s.wait(0.4);
      yield s.tap('go');
    }
    yield s.until(() => run.room() === 2 && !run.listening());
    yield s.wait(5);
  },
});
