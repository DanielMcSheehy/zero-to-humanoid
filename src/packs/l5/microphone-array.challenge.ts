import { bench, defineChallenge, QUANTITY, v } from '@kit';

const BOXES = 8, RING = 0.55, POST = 0.14, HALF = 0.045; // boxes around the robot, metres
const HITS = 5, TIME = 60, RELOAD = 5; // boxes to hit, seconds, and the wait after a wrong box, which also costs a hit
/** The microphones in the robot's own frame: it looks along -y, so its left is +x. They stand still, only the cannon turns. */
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
  goal: 'Hit the box that chirps, five times in a minute. A wrong box costs a hit.',
  why: 'Robots turn to the person who speaks this way. Even 0.1 ms between two microphones tells the direction.',
  hints: ['The ear nearer to the sound hears it first. That tells the side.', 'The longest delay, about 0.6 ms, comes straight from the side. A shorter one: slanted.', 'In front or behind? The pink rear ear hears a box behind the robot first.'],
  simplified: 'The sound is computed from distance and the speed of sound, without echoes. The plot runs 850 times slower than real.',
  camera: { from: [0, -1.45, 1.35], look: [0, 0.05, 0.05] },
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
            <geom name="voice${i}" class="show" type="box" size=".014 ${HALF + 0.001} ${HALF + 0.001}" mass=".001" material="wood"/></body>`;
      }).join('')}
      <geom class="show" type="cylinder" size=".075 .02" pos="0 0 .02" material="graphite"/>
      <body name="cannon" pos="0 0 .04" euler="0 0 180"><joint name="turn" axis="0 0 1" armature=".002"/>
        <geom class="show" type="cylinder" size=".062 .012" pos="0 0 .03" mass=".2" material="iron"/>
        <geom class="show" type="capsule" size=".016" fromto="0 -.05 .04 0 -.12 .055" mass=".05" material="iron"/>
        <site name="muzzle" pos="0 -.14 .06"/>
      </body>
      <body name="robot" pos="0 0 .04" euler="0 0 180">
        <geom class="show" type="cylinder" size=".05 .05" pos="0 0 .05" mass=".5" material="shell"/>
        <geom class="show" type="sphere" size=".05" pos="0 0 .1" mass=".1" material="shell"/>
        ${MICS.map(({ name, x, y }) => `<geom class="show" type="capsule" size=".005" fromto="${x * 0.35} ${y * 0.35} .12 ${x} ${y} ${EAR - 0.04}" mass=".01" material="steel"/>
          <geom name="${name}" class="show" type="sphere" size=".019" pos="${x} ${y} ${EAR - 0.04}" mass=".01" material="shell"/><site name="${name}" pos="${x} ${y} ${EAR - 0.04}"/>`).join('')}
      </body>
      <body name="ball" pos="0 0 .5"><freejoint/><geom name="ball" type="sphere" size="${BALL}" mass=".04" material="brass"/></body>
    </worldbody>
    <actuator><position name="turn" joint="turn" kp="3" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail }) {
    const robot = sim.body('robot'), cannon = sim.body('cannon'), servo = sim.actuator('turn'), muzzle = sim.site('muzzle'), ball = sim.body('ball');
    const boxes = Array.from({ length: BOXES }, (_, i) => sim.body(`box${i}`)), mics = MICS.map(({ name }) => sim.site(name));
    const speed = sim.model.jnt_dofadr[sim.model.body_jntadr[ball.id]];

    const node = ros.node('/microphone_array'), delays = node.publisher('/sound_delays', 'std_msgs/msg/Float64MultiArray');
    delays.msg.layout.dim = [{ label: 'left, right, rear: ms after the first one', size: 3, stride: 3 }];
    delays.msg.data = [0, 0, 0];

    const face = viz.face(robot, v(0, -0.047, 0.1), 0.036);
    const plot = hud.plot({ label: 'Microphones', min: -3.4, max: 3.4, seconds: 3, numbers: false, lines: [{ label: 'Left', color: 'electric' }, { label: 'Right', color: 'velocity' }, { label: 'Rear', color: 'energy' }] });
    const clock = hud.gauge({ label: 'Time left', unit: 's', min: 0, max: TIME, digits: 0, color: 'signal' });
    const label = viz.label('Listening...', 'signal'), aim = viz.line('player', { width: 0.003, shadow: false });
    const from = v(0, 0, 0), to = v(0, 0, 0), out = v(0, 0, 0), arrival = MICS.map(() => Infinity), wave = MICS.map(() => 0), glow = MICS.map(() => 0);
    let round = 0, turned = 0, chirp = 0.6, flying = -1, reload = 0, left = TIME, lost = false, over = false, judged = true, late = 0, rear = 0, hit = false, misses = 0;

    /** Another box each time, never the one that the cannon points at. The three behind the robot chirp more often, as people forget them. */
    const voices = [0, 1, 2, 3, 3, 4, 4, 5, 5, 6, 7];
    let singer = 0;
    const next = () => {
      const aimed = ((Math.round(controls.turn.value / 45) % BOXES) + BOXES) % BOXES, before = singer;
      do singer = rng.pick(voices); while (singer === before || singer === aimed);
    };
    next();
    const homes = boxes.map((box) => ({ pos: box.pos.clone(), quat: box.quat.clone() }));
    let toppled = -1;

    /** When each microphone hears this chirp, in slowed-down seconds from now. */
    const sing = () => {
      const source = boxes[singer].pos, middle = Math.hypot(source.x - robot.pos.x, source.y - robot.pos.y);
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
      /** The angle of the chirping box, to the right of straight ahead. */
      angle: () => ((singer * 45 + 180) % 360) - 180,
      ready: () => flying < 0 && reload <= 0,
      step(dt) {
        servo.ctrl = -controls.turn.value * RAD;
        reload -= dt;
        controls.fire.enabled = flying < 0 && reload <= 0 && !over;
        if (!over && (left -= dt) < 0) {
          over = lost = true;
          fail(`${round} of ${HITS} hits. First the side, then how slanted, then front or behind.`);
        }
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

        out.set(0, -1, 0).applyQuaternion(cannon.quat);
        if (flying < 0) {
          ball.place(muzzle.pos);
          if (controls.fire.value && reload <= 0 && !over) {
            flying = 0;
            turned = controls.turn.value;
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
          flying = 0.5; // this throw is judged
          toppled = i;
          if (i === singer) {
            viz.pop('Found it!', boxes[i].pos, 'goal');
            viz.puff(boxes[i].pos, undefined, { count: 8 });
            sfx('ding');
            over = ++round === HITS;
            if (!over) next();
          } else { // the same box chirps on, until its place is understood
            const side = Math.round(2 * Math.sin((i * Math.PI) / 4)); // above 0: thrown to the right
            misses++;
            round = Math.max(0, round - 1);
            reload = RELOAD;
            tell(i === (12 - singer) % BOXES ? 'Silent box! In front or behind? Left and right cannot tell. The rear ear can.'
              : side * late > 0.03 ? 'Silent box! It came from the other side: the nearer ear hears it first.'
              : 'Silent box! Look how long the delay is: the longer, the more from the side.');
          }
        }
        if (flying > 1.2 && !over) {
          if (!hit) tell('Missed: that went between two boxes.');
          hit = false;
          flying = -1;
          if (toppled >= 0) boxes[toppled].place(homes[toppled].pos, homes[toppled].quat); // it stands up again
          toppled = -1;
          chirp = 0.2;
          label.text = 'Listening...';
        }
      },
      progress: () => round / HITS,
      live(n) {
        n.t = Math.abs(late) / 1000;
        n.c = SOUND;
        n.s = SOUND * n.t;
        n.side = Math.round(late / 0.4); // -1 right, 1 left
        n.rear = rear;
        n.turned = turned;
        n.misses = misses;
      },
      frame() {
        clock.set(Math.max(0, left));
        label.at(robot.pos, 0.27);
        for (let i = 0; i < MICS.length; i++) viz.tint(MICS[i].name, QUANTITY[MICS[i].color], 1.6 * glow[i]);
        from.copy(out).multiplyScalar(0.13).setZ(0.11);
        aim.set(from, to.copy(out).multiplyScalar(RING - 0.06).setZ(0.15));
        aim.visible = !over && reload <= 0;
        for (let i = 0; i < BOXES; i++) viz.tint(`voice${i}`, i === toppled ? (reload > 0 ? QUANTITY.danger : QUANTITY.goal) : 0xdcb98a);
        face.mood = lost || reload > 0 ? 'dizzy' : over ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const { run } = s;
    for (let round = 0; round < HITS; round++) {
      yield s.wait(2.2);
      const angle = run.angle(), away = Math.abs(angle), side = angle > 0 ? 'Right' : 'Left';
      if (away === 0 || away === 180) s.say(`Left and right together: no side. The rear ear is ${away ? 'first: it is behind' : 'last: it is ahead'}.`);
      else if (away === 90) s.say(`${side} first by 0.6 ms, the longest delay: straight from the side.`);
      else s.say(`${side} first, but not by the longest delay: slanted. The rear ear is ${away > 90 ? 'first: behind' : 'last: ahead'}.`);
      yield s.wait(0.6);
      yield s.set('turn', angle, 1.4);
      yield s.wait(0.6);
      yield s.tap('fire');
      yield s.until(() => run.round() === round + 1);
      if (round < HITS - 1) yield s.until(() => run.ready());
    }
  },
});
