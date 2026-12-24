import { BoxGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const N = 15, LEFT = -0.5, LENGTH = 1, GAP = LENGTH / (N - 1); // beads that make a wire heavy
const REST = { h: 0.36, l: 0.345 }; // height of the two wires at rest: 2.5 V on both
const VOLT = 0.045; // m that a wire moves for one volt
const TENSION = 5, BEAD = 0.01, SPEED = Math.sqrt(TENSION * GAP / BEAD); // N, kg, m/s of a pulse on the wire
const BITS = 6, NEEDED = 3; // bits in a message, messages in a row
const BIT = 1.5, READ = 1.2, LEAD = 1.4, REPLY = 0.9; // s: one bit, the moment in it that counts, the wait before a message, the wait for the answer
const LANE = 0.6, SLOT = 0.115; // height of the bits that were read, m for one bit
const MOTORS = [-0.24, 0.08, 0.4]; // x

const wire = (name: 'h' | 'l', y: number) => Array.from({ length: N }, (_, i) => `
  <body name="${name}${i}" pos="${LEFT + i * GAP} ${y} ${REST[name]}" gravcomp="1">
    <joint name="${name}${i}" type="slide" axis="0 0 1" damping="${i === N - 1 ? TENSION / SPEED : 0.004}"/>
    <geom type="sphere" size=".006" mass="${BEAD}" material="${name === 'h' ? 'brass' : 'iron'}"/>
    <site name="${name}${i}" size=".001" group="4"/>
  </body>`).join('');
const string = (name: string, material: string) => `
  <spatial name="${name}" width=".0055" stiffness="50" springlength="${LENGTH - TENSION / 50}" material="${material}">
    ${Array.from({ length: N }, (_, i) => `<site site="${name}${i}"/>`).join('')}</spatial>`;

export default defineChallenge({
  hook: 'You are the ear of a motor, next to a very noisy neighbour.',
  goal: `Read the two wires: hold while they carry a bar. ${NEEDED} messages in a row.`,
  why: 'Dozens of motor drivers share one CAN bus. Noise hits both wires alike, so the difference between them stays clean.',
  hints: [
    'A bar pushes the upper wire up and the lower wire down.',
    'The noise lifts and lowers both wires together. Height alone tells you nothing.',
    'Look at the gap: wires apart, hold. Wires together, let go, wherever they are.',
  ],
  simplified: 'Height stands for voltage: 4.5 cm is 1 V. The wires are real strings in slow motion. A real bus sends a million bits a second.',
  camera: { from: [0, -1.85, 0.72], look: [0, 0, 0.36] },
  mat: { size: [1.45, 0.85] },
  controls: { bar: { type: 'hold', label: 'Bar', key: 'Space' } },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      ${wire('h', -0.012)}${wire('l', 0.012)}
      <body name="sender" pos="${LEFT - 0.055} 0 0">
        <geom type="box" size=".05 .05 .06" pos="0 0 .06" material="graphite"/>
        <geom type="box" size=".045 .045 .17" pos="0 0 .29" material="sky"/></body>
      <geom type="box" size=".03 .04 .02" pos="${LEFT + LENGTH + 0.04} 0 .02" material="graphite"/>
      <geom type="capsule" size=".007" fromto="${LEFT + LENGTH + 0.03} 0 .02 ${LEFT + LENGTH + 0.03} 0 .43" material="steel"/>
      <geom type="cylinder" size=".018 .035" pos="${LEFT + LENGTH + 0.03} 0 .353" material="wood"/>
      ${MOTORS.map((x, i) => `<body name="motor${i}" pos="${x} 0 0">
        <geom type="box" size=".05 .04 .05" pos="0 0 .05" material="shell"/>
        <geom type="box" size=".035 .03 .008" pos="0 0 .108" material="graphite"/>
        <body name="arm${i}" pos=".058 0 .07"><joint name="arm${i}" axis="0 -1 0" range="-90 90" limited="true" damping=".01" armature=".001"/>
          <geom type="capsule" size=".009" fromto="0 0 0 .075 0 0" mass=".03" material="steel"/>
          <geom name="hand${i}" type="sphere" size=".018" pos=".085 0 0" mass=".02" material="rose"/></body>
      </body>`).join('')}
      <body name="noisy" pos=".08 .27 .13">
        <geom type="cylinder" size=".075 .05" euler="90 0 0" material="iron"/>
        <geom type="box" size=".07 .05 .03" pos="0 0 -.1" material="graphite"/>
        <body name="fan" pos="0 -.06 0"><joint name="fan" axis="0 1 0" damping=".001" armature=".001"/>
          <geom type="box" size=".062 .004 .012" mass=".02" material="shell"/><geom type="box" size=".012 .004 .062" mass=".02" material="shell"/></body></body>
      <body name="mark" mocap="true" pos="0 0 ${LANE - 0.045}"><geom type="box" size="${SLOT / 2 - 0.006} .012 .003" material="player"/></body>
    </worldbody>
    <tendon>${string('h', 'brass')}${string('l', 'iron')}</tendon>
    <actuator>
      <position name="h" joint="h0" kp="2000" dampratio="1"/><position name="l" joint="l0" kp="2000" dampratio="1"/>
      ${MOTORS.map((_, i) => `<position name="arm${i}" joint="arm${i}" kp="1.5" dampratio="1"/>`).join('')}
      <velocity name="fan" joint="fan" kv=".02"/>
    </actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const beads = Array.from({ length: N }, (_, i) => ({ h: sim.joint(`h${i}`), l: sim.joint(`l${i}`) }));
    const drives = [sim.actuator('h'), sim.actuator('l')], fan = sim.actuator('fan'), mark = sim.body('mark'), markAt = v(0, 0, LANE - 0.045);
    const motors = MOTORS.map((x, i) => {
      const k = Math.round((x - LEFT) / GAP), body = sim.body(`motor${i}`);
      return {
        h: beads[k].h, l: beads[k].l, arm: sim.actuator(`arm${i}`), face: viz.face(body, v(0, -0.042, 0.055), 0.036),
        points: [sim.body(`h${k}`), sim.body(`l${k}`)], taps: [viz.line('electric', { width: 0.0025 }), viz.line('signal', { width: 0.0025 })],
        feet: [new Vector3(x - 0.012, 0, 0.11), new Vector3(x + 0.012, 0, 0.11)], top: v(x, 0, 0.2), front: v(x, -0.13, 0),
      };
    });
    for (const m of motors) m.arm.ctrl = -1.1;
    MOTORS.forEach((_, i) => { sim.joint(`arm${i}`).pos = -1.1; });
    viz.face(sim.body('sender'), v(0, -0.047, 0.38), 0.038);
    const slots = Array.from({ length: BITS }, () => viz.add(new Mesh(new BoxGeometry(SLOT - 0.012, 0.02, 1), new MeshStandardMaterial({ roughness: 0.4 }))));
    const slotX = (i: number) => (i - (BITS - 1) / 2) * SLOT;
    const bits = new Int8Array(BITS), read = new Int8Array(BITS); // read: -1 not yet
    const plot = hud.plot({ label: 'Wires at the motor', unit: 'V', min: -1, max: 6, seconds: 5, lines: [{ label: 'High', color: 'electric' }, { label: 'Low', color: 'signal' }] });
    const noisy = viz.label('Noise', 'danger').at(v(0.08, 0.2, 0.13), 0.1), to = viz.label('', 'goal');
    let done = 0, messages = 0, over = false, clock = 0, noise = 0, worst = 0, high = 0, low = 0, heldHigh = 0, heldLow = 0; // `held`: volts when the last bit was read
    noisy.visible = false;
    /** Another message: two to four bars, and never a simple beat. */
    const fresh = () => {
      let bars = 0, changes = 0;
      while (bars < 2 || bars > 4 || changes < 2 || changes > 4) {
        bars = changes = 0;
        for (let i = 0; i < BITS; i++) {
          bits[i] = rng.next() < 0.5 ? 1 : 0;
          bars += bits[i];
          if (i > 0 && bits[i] !== bits[i - 1]) changes++;
        }
      }
      read.fill(-1);
      clock = 0;
      over = false;
    };
    const now = () => Math.floor((clock - LEAD) / BIT);
    fresh();
    return {
      done: () => done,
      /** Volts between the wires at the motor that listens. */
      gap: () => high - low,
      step(dt) {
        clock += dt;
        const bit = now(), push = bit >= 0 && bit < BITS && !over && bits[bit] ? VOLT : 0;
        drives[0].ctrl += Math.max(-1.5 * dt, Math.min(1.5 * dt, push - drives[0].ctrl));
        drives[1].ctrl += Math.max(-1.5 * dt, Math.min(1.5 * dt, -push - drives[1].ctrl));
        // The noisy motor pushes both wires alike, because they lie side by side.
        noise += ((messages > 0 ? 1 : 0) - noise) * dt * 2;
        fan.ctrl = 25 * noise;
        const t = sim.time, force = noise * 0.05 * (Math.sin(4.3 * t) + 0.7 * Math.sin(7.9 * t + 1));
        for (let i = 1; i < N; i++) {
          beads[i].h.push(force);
          beads[i].l.push(force);
        }
        const motor = motors[Math.min(done, motors.length - 1)];
        high = motor.h.pos / VOLT;
        low = motor.l.pos / VOLT;
        worst = Math.max(worst, Math.abs(high + low) / 2);
        plot.push(2.5 + high, 2.5 + low);
        controls.bar.enabled = done < NEEDED;
        if (done === NEEDED) return;
        if (!over && bit >= 0 && bit < BITS && read[bit] < 0 && clock - LEAD - bit * BIT >= READ) {
          read[bit] = controls.bar.value ? 1 : 0;
          heldHigh = high;
          heldLow = low;
          if (read[bit] === bits[bit]) sfx('tap', 0.5);
          else {
            over = true;
            done = 0;
            clock = LEAD + BITS * BIT - 1;
            sfx('thud');
            plot.mark('danger');
            motor.face.mood = 'dizzy';
            viz.pop('Wrong bit', motor.top, 'danger');
            tell(bits[bit] ? 'The wires were apart: that was a bar.' : 'The wires were together: that was no bar, only noise or a pause.');
            for (const m of motors) m.arm.ctrl = -1.1;
          }
        }
        if (clock < LEAD + BITS * BIT + (over ? 1.2 : REPLY - 0.5)) return;
        messages++;
        if (!over) {
          motor.arm.ctrl = 1;
          motor.face.mood = 'happy';
          sfx('ding');
          viz.pop('Got it!', motor.top, 'goal');
          done++;
          if (messages === 1) tell('A big motor starts next to the wires.');
          if (done === NEEDED) return;
        }
        fresh();
      },
      live(n) {
        n.n = (heldHigh + heldLow) / 2;
        n.H = 2.5 + heldHigh - n.n;
        n.L = 2.5 + heldLow - n.n;
        n.d = heldHigh - heldLow;
        n.worst = worst;
      },
      progress: () => done / NEEDED,
      frame() {
        const bit = now(), all = done === NEEDED;
        for (let i = 0; i < BITS; i++) {
          const slot = slots[i], known = read[i] >= 0;
          slot.scale.z = known && read[i] ? 0.065 : 0.006;
          slot.position.set(slotX(i), 0, LANE + (slot.scale.z - 0.065) / 2);
          slot.material.color.setHex(!known ? 0x9aa6b8 : read[i] === bits[i] ? QUANTITY.goal : QUANTITY.danger);
        }
        markAt.x = slotX(Math.min(BITS - 1, Math.max(0, bit)));
        markAt.y = bit >= 0 && !all && !over ? 0 : -6;
        mark.place(markAt);
        for (let i = 0; i < motors.length; i++) {
          const { points, taps, feet } = motors[i];
          for (let k = 0; k < 2; k++) taps[k].set(points[k].pos, feet[k]);
          viz.tint(`hand${i}`, done > i ? QUANTITY.goal : 0xe8b4b8, done > i ? 0.4 : 0);
        }
        noisy.visible = noise > 0.3;
        to.visible = !all;
        to.text = `You: motor ${Math.min(done + 1, motors.length)}`;
        to.at(motors[Math.min(done, motors.length - 1)].front);
      },
    };
  },

  *solution(s) {
    const captions = ['Wires apart: a bar. Wires together: none.', 'Noise lifts and lowers both wires alike. The gap does not care.', 'High or low does not matter. Only the gap is the message.'];
    while (s.run.done() < NEEDED) {
      s.say(captions[s.run.done()]);
      yield s.until(() => s.run.gap() > 1 || s.run.done() === NEEDED);
      if (s.run.gap() > 1) yield s.hold('bar', () => s.run.gap() < 1);
    }
  },
});
