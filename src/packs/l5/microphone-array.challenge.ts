import { bench, defineChallenge, QUANTITY, v } from '@kit';

const BOXES = 8, RING = 0.55, POST = 0.14, HALF = 0.045; // boxes around the robot, metres
/** The boxes that chirp, one after the other, in steps of 45° to the right of the start. The second one is exactly behind the robot. */
const SINGERS = [2, 6, 1] as const;
/** The microphones in the robot's own frame: it looks along -y, so its left is +x. */
const MICS = [
  { name: 'left', x: 0.1, y: 0, color: 'electric' },
  { name: 'right', x: -0.1, y: 0, color: 'velocity' },
  { name: 'rear', x: 0, y: 0.12, color: 'energy' },
] as const;
const EAR = 0.2, SOUND = 343, SLOW = 850; // m, m/s, and how much slower the plot runs
const EVERY = 1.4, LEAD = 0.45; // seconds between chirps, and from the chirp to the middle of the array
const BALL = 0.014, SHOT = 3.6; // m, m/s
const RAD = Math.PI / 180;

export default defineChallenge({
  hook: 'One of these boxes chirps. The robot has three ears and no eyes.',
  goal: 'Aim by the microphones and knock down the chirping box. Three times.',
  why: 'Robots turn to the person who speaks this way. Even 0.1 ms between two microphones tells the direction.',
  hints: ['The microphone nearer to the sound hears it first. Turn towards that side.', 'Left and right hear it together? Then it is straight ahead, or straight behind.', 'Ahead of you, the pink rear microphone hears it last. If it comes first, turn around.'],
  simplified: 'The sound is computed from distance and the speed of sound, without echoes. The plot runs 850 times slower than real.',
  camera: { from: [0, -1.45, 1.35], look: [0, -0.02, 0.05] },
  mat: { size: [1.5, 1.4] },
  controls: {
    turn: { type: 'slider', label: 'Turn', min: -180, max: 180, value: 0, step: 1, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    fire: { type: 'tap', label: 'Throw', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${Array.from({ length: BOXES }, (_, i) => {
        const a = (90 - 45 * i) * RAD, x = (RING * Math.cos(a)).toFixed(4), y = (RING * Math.sin(a)).toFixed(4);
        return `<geom type="cylinder" size=".03 ${POST / 2}" pos="${x} ${y} ${POST / 2}" material="wood"/>
          <body name="box${i}" pos="${x} ${y} ${POST + HALF}" euler="0 0 ${-45 * i}"><freejoint/>
            <geom name="box${i}" type="box" size="${HALF} ${HALF} ${HALF}" mass=".06" material="card"/>
            <geom class="show" type="cylinder" size=".026 .002" pos="0 ${-HALF} 0" euler="90 0 0" mass=".001" material="graphite"/>
            <geom class="show" type="box" size=".014 ${HALF + 0.001} ${HALF + 0.001}" mass=".001" material="wood"/></body>`;
      }).join('')}
      <geom class="show" type="cylinder" size=".075 .02" pos="0 0 .02" material="graphite"/>
      <body name="robot" pos="0 0 .04" euler="0 0 180">
        <joint name="turn" axis="0 0 1" armature=".002"/>
        <geom class="show" type="cylinder" size=".05 .05" pos="0 0 .05" mass=".5" material="shell"/>
        <geom class="show" type="sphere" size=".05" pos="0 0 .1" mass=".1" material="shell"/>
        <geom class="show" type="capsule" size=".015" fromto="0 -.03 .05 0 -.09 .06" mass=".05" material="iron"/>
        ${MICS.map(({ name, x, y }) => `<geom class="show" type="capsule" size=".005" fromto="${x * 0.35} ${y * 0.35} .12 ${x} ${y} ${EAR - 0.04}" mass=".01" material="steel"/>
          <geom name="${name}" class="show" type="sphere" size=".019" pos="${x} ${y} ${EAR - 0.04}" mass=".01" material="shell"/><site name="${name}" pos="${x} ${y} ${EAR - 0.04}"/>`).join('')}
        <site name="muzzle" pos="0 -.11 .09"/>
      </body>
      <body name="ball" pos="0 0 .5"><freejoint/><geom name="ball" type="sphere" size="${BALL}" mass=".04" material="brass"/></body>
    </worldbody>
    <actuator><position name="turn" joint="turn" kp="3" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail }) {
    const robot = sim.body('robot'), servo = sim.actuator('turn'), muzzle = sim.site('muzzle'), ball = sim.body('ball');
    const boxes = Array.from({ length: BOXES }, (_, i) => sim.body(`box${i}`)), mics = MICS.map(({ name }) => sim.site(name));
    const speed = sim.model.jnt_dofadr[sim.model.body_jntadr[ball.id]];

    const node = ros.node('/microphone_array'), delays = node.publisher('/sound_delays', 'std_msgs/msg/Float64MultiArray');
    delays.msg.layout.dim = [{ label: 'left, right, rear: ms after the first one', size: 3, stride: 3 }];
    delays.msg.data = [0, 0, 0];

    const face = viz.face(robot, v(0, -0.047, 0.1), 0.036);
    const plot = hud.plot({ label: 'Microphones', min: -3.4, max: 3.4, seconds: 3, lines: [{ label: 'Left', color: 'electric' }, { label: 'Right', color: 'velocity' }, { label: 'Rear', color: 'energy' }] });
    const lag = hud.gauge({ label: 'Delay', unit: 'ms', min: -0.6, max: 0.6, digits: 2, color: 'signal', goal: [-0.04, 0.04] });
    const label = viz.label('Listening...', 'signal'), aim = viz.line('player', { width: 0.003, shadow: false });
    const from = v(0, 0, 0), to = v(0, 0, 0), out = v(0, 0, 0), arrival = MICS.map(() => Infinity), wave = MICS.map(() => 0), glow = MICS.map(() => 0);
    let round = 0, chirp = 0.6, flying = -1, over = false, judged = true, late = 0, rear = 0, hit = false;

    /** When each microphone hears this chirp, in slowed-down seconds from now. */
    const sing = () => {
      const source = boxes[SINGERS[round]].pos, middle = Math.hypot(source.x - robot.pos.x, source.y - robot.pos.y);
      for (let i = 0; i < mics.length; i++) {
        const p = mics[i].pos;
        arrival[i] = sim.time + LEAD + ((Math.hypot(source.x - p.x, source.y - p.y) - middle) / SOUND) * SLOW + rng.gauss(0, 0.003);
      }
      judged = false;
      sfx('tap', 0.35);
    };
    const judge = () => {
      judged = true;
      const [left, right, back] = arrival;
      late = ((right - left) / SLOW) * 1000;
      rear = ((back - (left + right) / 2) / SLOW) * 1000;
      const first = Math.min(left, right, back);
      for (let i = 0; i < arrival.length; i++) delays.msg.data[i] = ((arrival[i] - first) / SLOW) * 1000;
      delays.publish();
      label.text = Math.abs(late) < 0.035 ? 'Left and right together' : `${late > 0 ? 'Left' : 'Right'} first by ${Math.abs(late).toFixed(2)} ms`;
    };

    return {
      round: () => round,
      ready: () => flying < 0,
      step(dt) {
        servo.ctrl = -controls.turn.value * RAD;
        controls.fire.enabled = flying < 0 && !over;
        chirp -= dt;
        if (chirp < 0 && !over && flying < 0) {
          chirp = EVERY;
          sing();
        }
        if (!judged && sim.time > Math.max(arrival[0], arrival[1], arrival[2])) judge();
        for (let i = 0; i < mics.length; i++) {
          const t = sim.time - arrival[i], loud = Math.exp(-((t / 0.055) ** 2));
          glow[i] = loud > 1e-3 ? loud : 0;
          wave[i] = glow[i] * Math.cos(2 * Math.PI * 9 * t);
        }
        plot.push(2.2 + wave[0], wave[1], -2.2 + wave[2]);

        out.set(0, -1, 0).applyQuaternion(robot.quat);
        if (flying < 0) {
          ball.place(muzzle.pos);
          if (controls.fire.value && !over) {
            flying = 0;
            const { qvel } = sim.data;
            qvel[speed] = SHOT * out.x;
            qvel[speed + 1] = SHOT * out.y;
            qvel[speed + 2] = 0.95;
            sfx('whoosh');
          }
          return;
        }
        flying += dt;
        for (let i = 0; i < boxes.length && !over; i++) {
          if (flying > 0.5 || !sim.touching(boxes[i], ball)) continue;
          sfx('thud');
          hit = true;
          if (i === SINGERS[round]) {
            viz.pop('Found it!', boxes[i].pos, 'goal');
            viz.puff(boxes[i].pos, undefined, { count: 8 });
            sfx('ding');
            flying = 0.5; // this throw is judged
            over = ++round === SINGERS.length;
            if (!over) tell('Now another box chirps.');
          } else {
            over = true;
            fail(Math.abs(late) < 0.06 && rear < 0 ? 'Silent box! The rear microphone heard it first: it is behind you.' : 'Silent box! Turn until left and right hear it together.');
          }
        }
        if (flying > 1.2 && !over) {
          if (!hit) tell('Missed: that went between two boxes.');
          hit = false;
          flying = -1;
          chirp = 0.2;
          label.text = 'Listening...';
        }
      },
      progress: () => round / SINGERS.length,
      live(n) {
        n.t = Math.abs(late) / 1000;
        n.c = SOUND;
        n.s = SOUND * n.t;
      },
      frame() {
        lag.set(late);
        label.at(robot.pos, 0.27);
        for (let i = 0; i < MICS.length; i++) viz.tint(MICS[i].name, QUANTITY[MICS[i].color], 1.6 * glow[i]);
        from.copy(out).multiplyScalar(0.13).setZ(0.11);
        aim.set(from, to.copy(out).multiplyScalar(RING - 0.06).setZ(0.15));
        aim.visible = !over;
        for (let i = 0; i < round; i++) viz.tint(`box${SINGERS[i]}`, QUANTITY.goal);
        face.mood = !over ? 'calm' : round === SINGERS.length ? 'happy' : 'dizzy';
      },
    };
  },

  *solution(s) {
    const { run } = s;
    s.say('Blue hears it before teal: the sound comes from the right.');
    yield s.wait(2);
    yield s.set('turn', 90, 1.6);
    s.say('Now both hear it together, and the rear one last: straight ahead.');
    yield s.wait(2.6);
    yield s.tap('fire');
    yield s.until(() => run.round() === 1);
    yield s.until(() => run.ready());
    s.say('Together again. But now the rear one is first: it is behind us!');
    yield s.wait(2.6);
    yield s.set('turn', -90, 2);
    yield s.wait(1.8);
    yield s.tap('fire');
    yield s.until(() => run.round() === 2);
    yield s.until(() => run.ready());
    s.say('Right first: keep turning right until they agree.');
    yield s.wait(1.6);
    yield s.set('turn', 45, 2);
    yield s.wait(1.8);
    yield s.tap('fire');
    yield s.until(() => run.round() === 3);
  },
});
