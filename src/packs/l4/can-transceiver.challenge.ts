import { BoxGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const N = 15, LEFT = -0.5, LENGTH = 1, GAP = LENGTH / (N - 1); // beads that make a wire heavy
const REST = { h: 0.37, l: 0.335 }; // height of the two wires at rest
const VOLT = 0.045; // m that a wire moves for one volt
const TENSION = 5, BEAD = 0.01, SPEED = Math.sqrt(TENSION * GAP / BEAD); // N, kg, m/s of a pulse on the wire
const BIT = 0.5, LEAD = 1.4, REPLY = 0.5; // s: one bit, the wait before a message, the wait for the answer
const LANE = 0.6, NOW = -0.18, BIT_WIDTH = 0.115; // height of the message lane, x of its mark, m for one bit
const MOTORS = [-0.24, 0.08, 0.4]; // x
/** One message for each motor. 1 is a dominant bit, which starts every message, 0 a recessive one. */
const MESSAGES = [[1, 0, 1, 1, 0, 0, 1], [1, 1, 0, 0, 1, 0, 1], [1, 0, 0, 1, 0, 1, 1]];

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
  hook: 'Three motors, one pair of wires, and a very noisy neighbour.',
  goal: 'Send each motor its message. Hold while a bar passes the mark.',
  why: 'Dozens of motor drivers share one CAN bus. Noise hits both wires alike, so the difference between them stays clean.',
  hints: [
    'A long bar is a long hold. Let go in the gaps.',
    'The noise lifts a single wire as much as your signal does. Use both wires.',
    'With two wires the motor only looks at the gap between them. Noise cannot open it.',
  ],
  simplified: 'Height stands for voltage: 4.5 cm is 1 V. The wires are real strings in slow motion. A real bus sends a million bits a second.',
  camera: { from: [0, -1.85, 0.72], look: [0, 0, 0.36] },
  mat: { size: [1.45, 0.85] },
  controls: {
    send: { type: 'hold', label: 'Send', key: 'Space' },
    wires: { type: 'choice', label: 'Signal on', options: { one: 'One wire', two: 'Two wires' }, value: 'one' },
  },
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
      <geom type="box" size=".004 .012 .045" pos="${NOW} 0 ${LANE}" material="player"/>
    </worldbody>
    <tendon>${string('h', 'brass')}${string('l', 'iron')}</tendon>
    <actuator>
      <position name="h" joint="h0" kp="2000" dampratio="1"/><position name="l" joint="l0" kp="2000" dampratio="1"/>
      ${MOTORS.map((_, i) => `<position name="arm${i}" joint="arm${i}" kp="1.5" dampratio="1"/>`).join('')}
      <velocity name="fan" joint="fan" kv=".02"/>
    </actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const beads = Array.from({ length: N }, (_, i) => ({ h: sim.joint(`h${i}`), l: sim.joint(`l${i}`) }));
    const drives = [sim.actuator('h'), sim.actuator('l')], fan = sim.actuator('fan');
    const motors = MOTORS.map((x, i) => {
      const k = Math.round((x - LEFT) / GAP), body = sim.body(`motor${i}`);
      return {
        h: beads[k].h, l: beads[k].l, delay: (k * GAP) / SPEED + 0.02, arm: sim.actuator(`arm${i}`), face: viz.face(body, v(0, -0.042, 0.055), 0.036),
        points: [sim.body(`h${k}`), sim.body(`l${k}`)], taps: [viz.line('electric', { width: 0.0025 }), viz.line('signal', { width: 0.0025 })],
        feet: [new Vector3(x - 0.012, 0, 0.11), new Vector3(x + 0.012, 0, 0.11)], top: v(x, 0, 0.2), front: v(x, -0.13, 0),
      };
    });
    for (const m of motors) m.arm.ctrl = -1.1;
    MOTORS.forEach((_, i) => { sim.joint(`arm${i}`).pos = -1.1; });
    viz.face(sim.body('sender'), v(0, -0.047, 0.38), 0.038);
    const slots = MESSAGES[0].map(() => viz.add(new Mesh(new BoxGeometry(BIT_WIDTH, 0.02, 1), new MeshStandardMaterial({ roughness: 0.4 }))));
    const marks = new Int8Array(slots.length), sent = new Int8Array(slots.length); // 0 waiting, 1 read right, -1 read wrong
    const plot = hud.plot({ label: 'What the motor gets', unit: 'V', min: -2, max: 3, seconds: 5, lines: [{ label: 'One wire', color: 'electric' }, { label: 'Gap', color: 'signal' }] });
    const noisy = viz.label('Noise', 'danger').at(v(0.08, 0.2, 0.13), 0.1), to = viz.label('', 'goal');
    const last = (LEAD + slots.length * BIT) + REPLY;
    let done = 0, clock = 0, noise = 0, value = 0, worst = 0, high = 0, low = 0; // volts on the two wires at the motor, and the most that noise moved them
    noisy.visible = false;
    const now = () => Math.floor((clock - LEAD) / BIT);
    return {
      done: () => done,
      /** Is a bar on the mark right now? */
      bar: () => done < MESSAGES.length && MESSAGES[done][now()] === 1,
      step(dt) {
        clock += dt;
        const two = controls.wires.value === 'two', push = controls.send.value ? VOLT : 0;
        drives[0].ctrl += Math.max(-1.5 * dt, Math.min(1.5 * dt, push - drives[0].ctrl));
        drives[1].ctrl += Math.max(-1.5 * dt, Math.min(1.5 * dt, (two ? -push : 0) - drives[1].ctrl));
        // The noisy motor pushes both wires alike, because they lie side by side.
        noise += ((done > 0 ? 1 : 0) - noise) * dt * 2;
        fan.ctrl = 25 * noise;
        const t = sim.time, force = noise * 0.05 * (Math.sin(7.3 * t) + 0.7 * Math.sin(11.9 * t + 1));
        for (let i = 1; i < N; i++) {
          beads[i].h.push(force);
          beads[i].l.push(force);
        }
        const motor = motors[Math.min(done, motors.length - 1)];
        high = motor.h.pos / VOLT;
        low = motor.l.pos / VOLT;
        const gap = high - low;
        value = two ? gap / 2 : high;
        if (two && noise > 0.5) worst = Math.max(worst, Math.abs(high + low) / 2);
        plot.push(high, gap);
        if (done === MESSAGES.length) return;
        const bits = MESSAGES[done];
        for (let i = 0; i < bits.length; i++) {
          const middle = LEAD + (i + 0.5) * BIT;
          if (clock > middle && clock - dt <= middle) sent[i] = controls.send.value ? 1 : 0;
          const read = middle + motor.delay;
          if (clock > read && clock - dt <= read) {
            marks[i] = (value > 0.5 ? 1 : 0) === bits[i] ? 1 : -1;
            sfx('tap', marks[i] > 0 ? 0.5 : 0.2);
          }
        }
        if (clock < last) return;
        let right = 0, typed = 0;
        for (let i = 0; i < bits.length; i++) {
          if (marks[i] === 1) right++;
          if (sent[i] === bits[i]) typed++;
        }
        if (right === bits.length) {
          motor.arm.ctrl = 1;
          motor.face.mood = 'happy';
          sfx('ding');
          viz.pop('Got it!', motor.top, 'goal');
          done++;
          if (done === 1) tell('A big motor starts next to the wires.');
        } else {
          sfx('thud');
          motor.face.mood = 'dizzy';
          viz.pop('Error', motor.top, 'danger');
          tell(typed === bits.length ? 'You sent it right, but noise moved the wire and changed a bit.' : 'Wrong bits. Hold while a bar passes the mark, let go in the gaps.');
        }
        clock = 0;
        marks.fill(0);
        sent.fill(0);
      },
      live(n) {
        const two = controls.wires.value === 'two';
        n.d = high - low;
        n.n = two ? (high + low) / 2 : low; // what moves both wires alike
        n.H = 2.5 + high - n.n; // a real bus rests at 2.5 V
        n.L = 2.5 + low - n.n;
        n.worst = worst;
      },
      progress: () => done / MESSAGES.length,
      frame() {
        const over = done === MESSAGES.length, bits = MESSAGES[over ? 0 : done];
        for (let i = 0; i < slots.length; i++) {
          const slot = slots[i], x = NOW + ((LEAD + (i + 0.5) * BIT - clock) / BIT) * BIT_WIDTH;
          slot.visible = !over && x > -0.4 && x < 0.7;
          slot.position.set(x, 0, LANE);
          slot.scale.z = bits[i] ? 0.065 : 0.006;
          slot.material.color.setHex(marks[i] === 0 ? QUANTITY.signal : marks[i] > 0 ? QUANTITY.goal : QUANTITY.danger);
        }
        for (let i = 0; i < motors.length; i++) {
          const { points, taps, feet } = motors[i];
          for (let k = 0; k < 2; k++) taps[k].set(points[k].pos, feet[k]);
          viz.tint(`hand${i}`, done > i ? QUANTITY.goal : 0xe8b4b8, done > i ? 0.4 : 0);
        }
        noisy.visible = noise > 0.3;
        to.visible = !over;
        to.text = `To motor ${Math.min(done + 1, motors.length)}`;
        to.at(motors[Math.min(done, motors.length - 1)].front);
      },
    };
  },

  *solution(s) {
    s.say('Hold on the bars, let go in the gaps. One wire is fine while it is quiet.');
    let tries = 0;
    while (s.run.done() < MESSAGES.length) {
      if (s.run.done() === 1 && tries++ === 3) {
        s.say('Two wires: one goes up, one goes down. Noise moves both, but not the gap.');
        yield s.set('wires', 'two');
      } else if (s.run.done() === 1 && tries === 1) s.say('The same trick with noise: the single wire jumps, and the motor misreads.');
      yield s.until(() => s.run.bar() || s.run.done() === MESSAGES.length);
      if (s.run.bar()) yield s.hold('send', () => !s.run.bar());
    }
  },
});
