import { bench, defineChallenge, defineMessage, QOS, v } from '@kit';
import { Eye, geomColors, Monitor, toward } from './l5-vision-eye.ts';

declare module '../../ros/messages.ts' {
  interface Messages {
    'event_camera_msgs/msg/EventPacket': {
      header: { stamp: { sec: number; nanosec: number }; frame_id: string };
      height: number; width: number; seq: number; time_base: number; encoding: string; is_bigendian: boolean; events: Uint8Array;
    };
  }
}
defineMessage('event_camera_msgs/msg/EventPacket', () => ({
  header: { stamp: { sec: 0, nanosec: 0 }, frame_id: '' }, height: 0, width: 0, seq: 0, time_base: 0, encoding: '', is_bigendian: false, events: new Uint8Array(0),
}));

const COLORS = ['mint', 'sky', 'rose', 'brass'] as const;
const MACHINES = Array.from({ length: 8 }, (_, i) => ({ x: -0.36 + 0.24 * (i % 4), z: i < 4 ? 0.42 : 0.17, material: COLORS[(i * 3 + Math.floor(i / 4)) % 4] }));
const LENS = -0.25, KNOB = 0.085; // y of the lens; the knob hangs this far below it
const SPIN = 2 * Math.PI * 30; // a loose part turns 30 times a second
const FAULTS = 3;
const STILL = 0.4; // seconds the camera must rest before the wrench goes out
const CHANGE = 0.12; // a pixel speaks up when its brightness changed by this share

export default defineChallenge({
  hook: 'One machine shakes so fast and so little that nobody can see it.',
  goal: 'Hold the event camera still to find the shaking machine. Fix three.',
  why: 'Each pixel reports a change at once, so event cameras catch fast motion that blurs or slips through normal pictures.',
  hints: ['A moving camera sees every edge change. Let it rest, then look again.', 'Still camera, quiet machine: a dark picture. A shaking machine keeps drawing its outline.', 'Check all eight, one by one. Press Fix only when the outline glows by itself.'],
  simplified: 'The event picture has 60 x 45 pixels, checked up to 125 times a second. A real one reports each change within microseconds.',
  camera: { from: [0.1, -2.1, 0.95], look: [0, 0.1, 0.5] },
  mat: { size: [1.35, 1] },
  controls: {
    eye: { type: 'handle', label: 'Move camera', at: [-0.24, LENS - 0.06, 0.2], x: [-0.42, 0.42], z: [0.06, 0.36] },
    fix: { type: 'tap', label: 'Fix this one', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${[0.035, 0.285].map((z) => `<geom type="box" size=".52 .07 .01" pos="0 .11 ${z}" material="wood"/>`).join('')}
      ${[-0.5, 0.5].map((x) => `<geom type="box" size=".012 .06 .27" pos="${x} .12 .27" material="wood"/>`).join('')}
      ${MACHINES.map(({ x, z, material }, i) => `
        <geom class="show" type="cylinder" group="${i < 4 ? 1 : 2}" size=".012 .04" pos="${x - 0.035} .11 ${z - 0.085}" material="rubber"/>
        <geom class="show" type="cylinder" group="${i < 4 ? 1 : 2}" size=".012 .04" pos="${x + 0.035} .11 ${z - 0.085}" material="rubber"/>
        <body name="machine${i}" pos="${x} .11 ${z}" gravcomp="1">
          <joint type="slide" axis="1 0 0" stiffness="900" damping="3"/><joint type="slide" axis="0 0 1" stiffness="900" damping="3"/>
          <geom type="box" group="${i < 4 ? 1 : 2}" size=".06 .04 .05" mass=".36" condim="1" priority="1" material="${material}"/>
          <geom class="show" type="cylinder" group="${i < 4 ? 1 : 2}" size=".03 .004" pos="0 -.041 -.004" euler="90 0 0" mass=".01" material="graphite"/>
          <geom class="show" type="cylinder" group="${i < 4 ? 1 : 2}" size=".011 .005" pos="0 -.043 -.004" euler="90 0 0" mass=".01" material="steel"/>
          <geom name="lamp${i}" class="show" type="sphere" group="${i < 4 ? 1 : 2}" size=".009" pos=".045 -.036 .038" mass=".001" material="graphite"/>
          <body gravcomp="1">
            <joint name="motor${i}" axis="0 1 0" armature=".00001"/>
            <geom class="show" type="sphere" size=".008" pos=".015 0 0" mass=".02" group="3"/>
          </body>
        </body>`).join('')}
      <body name="post" gravcomp="1">
        <joint name="x" type="slide" axis="1 0 0"/>
        <geom class="show" type="cylinder" size=".008 .29" pos="0 ${LENS - 0.05} .29" mass=".5" material="steel"/>
        <geom class="show" type="box" size=".05 .03 .01" pos="0 ${LENS - 0.05} .01" mass=".5" material="graphite"/>
        <body name="camera" pos="0 ${LENS} 0" gravcomp="1">
          <joint name="z" type="slide" axis="0 0 1"/>
          <geom class="show" type="box" size=".036 .032 .028" pos="0 -.05 0" mass=".3" material="shell"/>
          <geom class="show" type="cylinder" size=".018 .009" pos="0 -.01 0" euler="90 0 0" mass=".05" material="graphite"/>
          <site name="lens" xyaxes="1 0 0 0 0 1"/>
          <body name="wrench" gravcomp="1">
            <joint name="reach" type="slide" axis="0 1 0" range="0 .36" limited="true"/>
            <geom name="wrench" type="capsule" size=".006" fromto="0 -.06 -.036 0 -.012 -.036" mass=".05" condim="1" material="steel"/>
          </body>
        </body>
      </body>
    </worldbody>
    <actuator>
      <position name="x" joint="x" kp="6000" dampratio="1"/><position name="z" joint="z" kp="3000" dampratio="1"/>
      <position name="reach" joint="reach" kp="100" dampratio="1" forcerange="-3 3"/>
      ${MACHINES.map((_, i) => `<velocity name="motor${i}" joint="motor${i}" kv=".001"/>`).join('')}
    </actuator>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail }) {
    const eye = new Eye(sim, { width: 60, height: 45, fovy: 34, jitter: () => rng.next() }), lens = sim.site('lens');
    const { width, height, count } = eye;
    const colors = geomColors(sim, 0xa98aa6), paint = Float32Array.from({ length: colors.length / 3 }, (_, g) => 0.3 * colors[3 * g] + 0.59 * colors[3 * g + 1] + 0.11 * colors[3 * g + 2]);
    const photo = new Monitor(viz, width, height, { at: v(-0.33, 0.2, 0.83), width: 0.58 });
    const events = new Monitor(viz, width, height, { at: v(0.33, 0.2, 0.83), width: 0.58 });
    viz.label('Normal').at(v(-0.33, 0.2, 1.09));
    viz.label('Event').at(v(0.33, 0.2, 1.09));
    const rate = hud.gauge({ label: 'Pixels that report', unit: 'per s', min: 0, max: 40000, color: 'signal' });

    const machines = MACHINES.map((m, i) => ({ ...m, body: sim.body(`machine${i}`), motor: sim.actuator(`motor${i}`), lamp: `lamp${i}` })), rod = sim.joint('reach');

    const node = ros.node('/event_camera');
    const packet = node.publisher('/event_camera/events', 'event_camera_msgs/msg/EventPacket', QOS.sensor);
    // The "mono" encoding: 8 bytes per event, little end first: time in ns, then x, then y with the polarity on top.
    const bytes = new Uint8Array(8 * 4096), view = new DataView(bytes.buffer);
    Object.assign(packet.msg, { width, height, encoding: 'mono' });
    packet.msg.header.frame_id = 'event_camera';

    const rows = [1, 1, 1, 0, 0, 0]; // geom groups to look at: shelves, upper machines, lower machines
    const known = new Float32Array(count), bright = new Float32Array(count), glow = new Float32Array(count);
    let packed = 0, base = 0, reported = 0, perSecond = 0, brightest = 0, before = 0, light = 200, lightBefore = 200, quietTime = 0, quietCalls = 0, loud = 0, primed = false, placed = Infinity, rested = false;
    const report = (i: number, up: boolean) => {
      glow[i] = up ? 1 : -1;
      reported++;
      if (packed === 4096) return;
      view.setUint32(8 * packed, Math.round((sim.time - base) * 1e9), true);
      view.setUint32(8 * packed + 4, (((up ? 0x8000 : 0) | Math.floor(i / width)) * 65536 + (i % width)) >>> 0, true);
      packed++;
    };
    node.timer(1 / 125, () => {
      const { pos } = lens, steady = Math.abs(pos.x - eye.from.x) + Math.abs(pos.z - eye.from.z) < 1e-5;
      // A moving camera changes every edge anyway: half the pictures will do, and a phone keeps up.
      rested = steady || !rested;
      if (!rested) return;
      rows[1] = Number(pos.z > 0.25);
      rows[2] = Number(pos.z < 0.34);
      // Nothing in view moved: the same picture again, so no pixel has anything to say.
      let place = rod.pos;
      for (const { body, x } of machines) if (Math.abs(x - pos.x) < 0.26) place += body.pos.x + 3 * body.pos.z;
      const same = steady && Math.abs(place - placed) < 1e-5;
      if (!same) {
        placed = place;
        eye.look(pos, lens.quat, rows);
      }
      for (let i = 0; i < count && !same; i++) {
        const g = eye.geom[i], now = g < 0 ? 200 : paint[g] * eye.light(i), was = known[i];
        bright[i] = now;
        if (!primed || Math.abs(now - was) > CHANGE * was) {
          if (primed) {
            report(i, now > was);
            if (Math.abs(now - was) * before >= Math.abs(brightest - before) * was) { // the largest change since the last packet
              brightest = now;
              before = was;
            }
          }
          known[i] = now;
        }
      }
      primed = true;
      if (rng.next() < 0.25) report(rng.int(count), rng.next() < 0.5); // every real sensor sparkles a little
    });
    node.timer(1 / 30, () => {
      for (let i = 0; i < count; i++) {
        photo.set(i, bright[i], bright[i], bright[i]);
        const g = glow[i], a = Math.abs(g);
        if (g > 0) events.set(i, 24 + 231 * a, 30 + 225 * a, 54 + 201 * a);
        else events.set(i, 24 + 40 * a, 30 + 130 * a, 54 + 201 * a);
        glow[i] = a < 0.1 ? 0 : g * 0.6;
      }
      photo.show();
      events.show();
      packet.msg.events = bytes.subarray(0, 8 * packed);
      packet.msg.time_base = Math.round(base * 1e9);
      packet.msg.seq++;
      packet.publish();
      perSecond += (reported * 30 - perSecond) * 0.25;
      if (quiet()) {
        quietTime += 1 / 30;
        quietCalls += reported;
      }
      light = brightest || light;
      lightBefore = before || light;
      brightest = before = packed = reported = 0;
      base = sim.time;
    });

    const loose: number[] = [];
    while (loose.length < FAULTS) {
      const i = rng.int(machines.length);
      if (!loose.includes(i) && !(loose.length === 0 && i % 4 < 2)) loose.push(i); // the first one is not next to the camera
    }
    const camera = sim.body('camera'), wrench = sim.geom('wrench'), reach = sim.actuator('reach');
    const face = viz.face(camera, v(0, -0.084, 0.002), 0.03);
    const joints = [sim.joint('x'), sim.joint('z')], drives = [sim.actuator('x'), sim.actuator('z')];
    const target = [controls.eye.value.x, controls.eye.value.z + KNOB];
    joints.forEach((j, i) => { j.pos = target[i]; });

    let fixed = 0, rest = 0, out = 0, pause = 0, wrong = false;
    /** The camera rests, and every machine in view is healthy. */
    const quiet = () => {
      if (rest < 0.6 || out !== 0 || pause > 0 || fixed === FAULTS) return false;
      const { x, z } = machines[loose[fixed]];
      return Math.abs(x - lens.pos.x) > 0.26 || Math.abs(z - lens.pos.z) > 0.22;
    };
    return {
      loose: () => loose[Math.min(fixed, FAULTS - 1)],
      step(dt) {
        if (out === 0) {
          target[0] = toward(target[0], controls.eye.value.x, 0.6 * dt);
          target[1] = toward(target[1], controls.eye.value.z + KNOB, 0.6 * dt);
        }
        drives[0].ctrl = target[0];
        drives[1].ctrl = target[1];
        rest = Math.hypot(joints[0].vel, joints[1].vel) < 0.004 ? rest + dt : 0;
        pause -= dt;
        for (let i = 0; i < machines.length; i++) machines[i].motor.ctrl = fixed < FAULTS && pause <= 0 && i === loose[fixed] ? SPIN : 0;

        controls.eye.enabled = controls.fix.enabled = out === 0;
        if (controls.fix.value && out === 0) {
          if (rest < STILL) {
            tell('Hold the camera still first: its own motion lights up everything.');
            sfx('thud', 0.5);
          } else {
            out = dt;
            loud = perSecond;
            sfx('whoosh', 0.5);
          }
        }
        if (out > 0) {
          out += dt;
          reach.ctrl = Math.min(0.34, 0.7 * out);
          let hit = -1;
          for (let i = 0; i < machines.length; i++) if (sim.touching(wrench, machines[i].body)) hit = i;
          if (hit >= 0 && fixed < FAULTS && hit === loose[fixed] && pause <= 0) {
            viz.pop('Fixed!', machines[hit].body.pos, 'goal');
            viz.tint(machines[hit].lamp, 0x1fae63, 1);
            sfx('ding');
            fixed++;
            pause = 1;
            out = -1;
            if (fixed < FAULTS) tell('Quiet again. But now another one is loose.');
          } else if (hit >= 0) {
            wrong = true;
            out = -1;
            fail('That machine was fine. A quiet one stays dark when the camera is still.');
          } else if (out > 0.75) {
            tell('Missed. Point the camera at the middle of a machine.');
            out = -1;
          }
        } else if (out < 0) {
          reach.ctrl = 0;
          if (rod.pos < 0.01) out = 0;
        }
      },
      progress: () => fixed / FAULTS,
      live(n) {
        n.L = light;
        n.L_0 = lightBefore;
        n.c = (light - lightBefore) / lightBefore;
        n.still = rest > STILL ? 1 : 0;
        n.loud = loud;
        n.quiet = quietTime > 0.3 ? quietCalls / quietTime : -1; // -1: never looked at a healthy one
      },
      frame() {
        rate.set(Math.min(40000, perSecond));
        face.mood = wrong ? 'dizzy' : fixed === FAULTS || pause > 0 ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    function* visit(i: number) {
      const { x, z } = MACHINES[i];
      yield s.set('eye', [x, 0, z - KNOB], 0.6);
      yield s.wait(0.7);
    }
    s.say('While the camera moves, every edge lights up. No use.');
    yield s.set('eye', [0.36, 0, MACHINES[4].z - KNOB], 1.6);
    yield s.set('eye', [-0.36, 0, MACHINES[4].z - KNOB], 1.6);
    s.say('Now hold still. This machine stays dark: it is fine.');
    yield s.wait(1.5);
    const order = [0, 1, 2, 3, 7, 6, 5, 4];
    for (let n = 0; n < FAULTS; n++) {
      if (n > 0) s.say('The next loose one: stop, look, move on.');
      for (const i of order) {
        yield* visit(i);
        if (i !== s.run.loose()) continue;
        s.say('Camera still, but the outline glows: this one shakes.');
        yield s.wait(1);
        yield s.tap('fix');
        yield s.until(() => s.run.progress() > n / FAULTS);
        break;
      }
      yield s.wait(0.8);
    }
  },
});
