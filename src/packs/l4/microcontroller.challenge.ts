import { defineChallenge, QUANTITY, v } from '@kit';
import { scenery } from './l4-drive-circuit.ts';

/** What one pass of the program does, and how many milliseconds each job takes. */
const JOBS = { balance: 2, radio: 20, camera: 20 } as const;
const LATE = 25; // ms: with a longer pass this robot cannot balance
const GAINS = { x: 0.515, v: 0.469, lean: 1.616, rate: 0.22 } as const; // N m per m, m/s, rad, rad/s
const WHEEL = 0.05, START = -0.62, BOOM = 0.2, UPRIGHT = 1.6, CONTACT = 1.2; // m, seconds until a fallen robot stands again, seconds that a job must run before its gate opens
/** Three gates, what opens them, and a pad behind each. */
const GATES = [{ x: -0.36, job: 'radio' }, { x: 0.05, job: 'camera' }, { x: 0.46, job: 'radio' }] as const, PADS = [-0.17, 0.24, 0.65] as const;
const MM = 0.0185, LEFT = -0.63, ROW = 0.74, SHELF = 0.94, BOARD = 0.2; // the program: metres per ms, where it starts, heights, y

export default defineChallenge({
  hook: 'Do everything at once, and this robot falls over.',
  goal: 'Drive through 3 gates and balance on each green pad.',
  why: 'A robot’s microcontroller repeats read, think, act, often 1000 times a second. One slow job and it falls.',
  hints: ['The long bar is one pass. The chip sees the lean only once per pass.', 'Radio and camera together reach past the red line. Run one at a time.', 'Switch one job off first, then the other one on. Do it while you stand on a pad.'],
  simplified: 'Each job takes a fixed time, chosen for this game. The balancing itself is real: late answers make it fall.',
  camera: { from: [-0.12, -2.35, 0.95], look: [-0.12, 0, 0.5] },
  mat: { size: [1.7, 0.8] },
  controls: {
    drive: { type: 'slider', label: 'Drive', min: -1, max: 1, value: 0, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
    radio: { type: 'toggle', label: 'Radio', key: 'KeyO', value: true },
    camera: { type: 'toggle', label: 'Camera', key: 'KeyC', value: true },
  },
  mjcf: scenery('friction="1"', `
    <worldbody>
      <geom type="box" size=".68 .008 .2" pos="0.02 ${BOARD + 0.02} ${(ROW + SHELF) / 2 - 0.01}" material="graphite"/>
      <geom type="box" size=".66 .004 .05" pos="0.02 ${BOARD + 0.009} ${ROW}" material="iron"/>
      ${Object.entries(JOBS).map(([name, ms]) => `<body name="${name}" mocap="true" pos="0 ${BOARD} ${SHELF}">
        <geom name="${name}" type="box" size="${(ms * MM) / 2 - 0.003} .012 .035" material="${name === 'balance' ? 'mint' : name === 'radio' ? 'sky' : 'rose'}"/></body>`).join('')}
      <body name="robot" pos="${START} 0 ${WHEEL}">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="z" type="slide" axis="0 0 1"/><joint name="lean" axis="0 1 0"/>
        <geom type="box" size=".02 .02 .06" pos="0 0 .05" mass=".1" material="steel"/>
        <geom name="chest" class="solid" type="box" size=".045 .06 .085" pos="0 0 .19" mass=".7" material="shell"/>
        <geom type="cylinder" size=".004 .02" pos="0 .03 .295" mass=".001" material="steel"/>
        <geom name="lamp" type="sphere" size=".011" pos="0 .03 .32" mass=".001" material="glass"/>
        <body name="wheels"><joint name="wheels" axis="0 1 0" armature=".0003"/>
          ${[-0.08, 0.08].map((y) => `<geom class="solid" type="cylinder" size="${WHEEL} .008" pos="0 ${y} 0" euler="90 0 0" mass=".12" material="rubber"/>
            <geom type="box" size=".035 .009 .006" pos="0 ${y} 0" mass=".001" material="steel"/>`).join('')}</body>
      </body>
      <body name="stand" mocap="true" pos="${START} 0 0">
        ${[-1, 1].map((s) => `<geom type="box" size=".008 .03 .11" pos="${s * 0.056} 0 .11" material="player"/>`).join('')}</body>
      ${GATES.map(({ x, job }, i) => `<geom type="cylinder" size=".016 .11" pos="${x} .17 .11" material="steel"/>
      <body name="boom${i}" pos="${x} .17 ${BOOM}"><joint name="boom${i}" axis="-1 0 0" range="0 80" armature=".01"/>
        <geom name="boom${i}" class="solid" type="capsule" size=".013" fromto="0 0 0 0 -.33 0" mass=".1" material="${job === 'radio' ? 'sky' : 'rose'}"/></body>`).join('')}
    </worldbody>
    <equality><weld name="stand" body1="robot"/></equality>
    <actuator><motor name="wheels" joint="wheels" ctrlrange="-1.2 1.2" ctrllimited="true"/>${GATES.map((_, i) => `<position name="boom${i}" joint="boom${i}" kp="8" dampratio="1"/>`).join('')}</actuator>`),
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const robot = sim.body('robot'), slide = sim.joint('x'), lean = sim.joint('lean'), motor = sim.actuator('wheels'), rise = sim.joint('z'), wheels = sim.joint('wheels');
    const weld = sim.equality('stand'), stand = sim.body('stand'), chest = sim.geom('chest');
    const gates = GATES.map(({ x, job }, i) => ({ x, job, boom: sim.actuator(`boom${i}`), bar: sim.geom(`boom${i}`), geom: `boom${i}`, ran: 0, open: false, up: false }));
    const needs = viz.label('', 'signal'), needsAt = v(0, 0.17, 0.26);
    const face = viz.face(robot, v(0, -0.062, 0.2), 0.045), zone = viz.zone('box', v(0.09, 0.12, 0.16), v(PADS[0], 0, 0.165));
    const gauge = hud.gauge({ label: 'One pass', unit: 'ms', min: 0, max: 80, color: 'signal', goal: [0, LATE] });
    const limit = viz.line('danger', { width: 0.006 }), limitX = LEFT + LATE * MM;
    limit.set(v(limitX, BOARD - 0.02, ROW - 0.07), v(limitX, BOARD - 0.02, ROW + 0.07));
    viz.label('Too late', 'danger').at(v(limitX, BOARD, ROW - 0.12));
    const blocks = [
      { ms: JOBS.balance, on: () => true, body: sim.body('balance'), at: v(LEFT, BOARD, ROW), shelf: LEFT, tag: undefined },
      { ms: JOBS.radio, on: () => controls.radio.value, body: sim.body('radio'), at: v(LEFT, BOARD, SHELF), shelf: LEFT, tag: viz.label('Radio 20 ms', 'signal') },
      { ms: JOBS.camera, on: () => controls.camera.value, body: sim.body('camera'), at: v(LEFT, BOARD, SHELF), shelf: LEFT + 0.66, tag: viz.label('Camera 20 ms', 'signal') },
    ];
    const back = v(START, 0, 0);
    let falls = 0, lying = 0, parked = hold(1), pad = 0, share = 0, goal = START, speed = 0, pass = 0, clock = 0, next = 0, free = false, over = false, told = false, blink = false, first = true;
    return {
      pad: () => pad,
      step(dt) {
        const x = START + slide.pos;
        // The jobs in the loop stand in a row; the others wait on the shelf.
        pass = 0;
        for (const { ms, on, body, at, shelf } of blocks) {
          const run = on(), toX = (run ? LEFT + pass * MM : shelf) + (ms * MM) / 2, toZ = run ? ROW : SHELF, k = first ? 1 : Math.min(1, 12 * dt);
          at.x += (toX - at.x) * k;
          at.z += (toZ - at.z) * k;
          body.place(at);
          if (run) pass += ms;
        }
        first = false;
        if (!free && Math.abs(controls.drive.value) > 0.05) { free = true; weld.active = false; sfx('pop'); }
        if (free && back.y < 0.3) { back.y += 0.8 * dt; stand.place(back); }
        speed += Math.max(-0.8 * dt, Math.min(0.8 * dt, controls.drive.value * 0.35 - speed));
        // One pass: look at the start, answer at the end. In between the motors keep the old answer.
        if ((clock += dt * 1000) >= pass) {
          clock = 0;
          motor.ctrl = free && !over ? next : 0;
          next = GAINS.x * (x - goal) + GAINS.v * (slide.vel - speed) + GAINS.lean * lean.pos + GAINS.rate * lean.vel;
          blink = !blink;
        }
        for (const gate of gates) {
          gate.ran = controls[gate.job].value && !over ? gate.ran + dt : 0;
          gate.open = gate.ran > CONTACT;
          gate.up = gate.open || (gate.up && Math.abs(x - gate.x) < 0.12); // never down onto the robot
          gate.boom.ctrl = gate.up ? 1.35 : 0;
        }
        // A fallen robot stands up again where it last stood well.
        if (over && (lying += dt) > UPRIGHT) {
          over = false;
          lying = speed = next = 0;
          goal = pad === 0 ? START : PADS[Math.min(pad, PADS.length) - 1];
          slide.pos = goal - START;
          rise.pos = lean.pos = 0;
          slide.vel = rise.vel = lean.vel = wheels.vel = 0;
          viz.puff(robot.pos, undefined, { count: 8 });
        }
        if (!free || over) return;
        goal = Math.max(-0.75, Math.min(0.75, goal + speed * dt));
        goal = Math.max(x - 0.15, Math.min(x + 0.15, goal));
        for (const { bar, job, open } of gates) if (!told && !open && !controls[job].value && sim.touching(chest, bar)) { told = true; tell(`This gate waits for the ${job}. Is that job in the loop?`); }
        if (Math.abs(lean.pos) > 0.9) {
          over = true;
          sfx('thud');
          falls++;
          if (pad < PADS.length) tell(pass > LATE ? `One pass took ${pass} ms. It fell before the chip looked again.` : 'It tipped over. Drive more gently.');
        }
      },
      progress() {
        if (pad === PADS.length) return 1;
        zone.fill = share = parked(free && !over && Math.abs(robot.pos.x - PADS[pad]) < 0.08 && Math.abs(slide.vel) < 0.08);
        if (share < 1) return (pad + share * 0.95) / PADS.length;
        viz.pop('Steady!', robot.pos, 'goal');
        sfx('ding');
        pad++;
        parked = hold(1);
        share = 0;
        if (pad < PADS.length) tell(pad === 1 ? 'Next gate: it opens when the camera sees it.' : 'The last gate listens to the radio again.');
        return pad / PADS.length;
      },
      live(n) {
        n.t_1 = JOBS.balance / 1000;
        n.t_2 = controls.radio.value ? JOBS.radio / 1000 : 0;
        n.t_3 = controls.camera.value ? JOBS.camera / 1000 : 0;
        n.t_loop = n.t_1 + n.t_2 + n.t_3;
        n.falls = falls;
      },
      frame() {
        zone.pos.x = PADS[Math.min(pad, PADS.length - 1)];
        zone.visible = pad < PADS.length;
        gauge.set(pass);
        for (const { at, tag } of blocks) tag?.at(at);
        const next = GATES[Math.min(pad, GATES.length - 1)];
        needsAt.x = next.x;
        needs.text = `Needs ${next.job}`;
        needs.visible = pad < GATES.length;
        needs.at(needsAt);
        viz.tint('lamp', blink ? QUANTITY.electric : 0x8d93a3, blink ? 0.8 : 0);
        for (const { geom, open } of gates) viz.tint(geom, open ? QUANTITY.goal : QUANTITY.danger);
        face.mood = over ? 'dizzy' : pad === PADS.length || share > 0.1 ? 'happy' : pass > LATE ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const robot = s.sim.body('robot');
    s.say('Radio and camera together take too long. The first gate needs only the radio.');
    yield s.set('camera', false);
    yield s.wait(1);
    for (let i = 0; i < PADS.length; i++) {
      if (i > 0) {
        const [off, on] = i === 1 ? (['radio', 'camera'] as const) : (['camera', 'radio'] as const);
        s.say(`Now the ${on}. But first the ${off} goes off, or one pass gets too long.`);
        yield s.set(off, false);
        yield s.wait(0.4);
        yield s.set(on, true);
        yield s.wait(1.2);
      }
      yield s.set('drive', 0.8, 0.3);
      yield s.until(() => robot.pos.x > PADS[i] - 0.1);
      yield s.set('drive', 0, 0.3);
      yield s.until(() => s.run.pad() > i);
    }
  },
});
