import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const LEFT = -0.55, WIDTH = 1.1, MIDDLE = 0.52, SWING = 0.14; // the wave on the wall, metres
const LAP = 4.8, WAVES = 3, BACK = 1.3; // seconds for painting, waves in it, seconds for driving back
const SLACK = 0.016; // half width of the green band
const KG = [1, 2.5] as const; // the brush alone, and with a full paint pot
const DRAG = 8; // N at 1 m/s, from the seals of the slide
const P = 45, D = 1; // the feedback is weak on purpose, and stays the same
const WALL = 0.1; // y of the wall
const SCALE = 0.016; // m per N for both arrows

const OMEGA = (2 * Math.PI * WAVES) / LAP;
const wave = (t: number) => MIDDLE - SWING * Math.cos(OMEGA * t);

/** The green band to paint in, as one flat strip. */
function band(): Mesh {
  const points: number[] = [], faces: number[] = [], n = 160;
  for (let i = 0; i <= n; i++) {
    const t = (LAP * i) / n, x = LEFT + (WIDTH * i) / n;
    points.push(x, WALL - 0.004, wave(t) - SLACK, x, WALL - 0.004, wave(t) + SLACK);
    if (i > 0) faces.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  return new Mesh(geometry, new MeshBasicMaterial({ color: QUANTITY.goal, transparent: true, opacity: 0.45, side: DoubleSide }));
}

export default defineChallenge({
  hook: 'Feedback waits for a mistake. A model knows the push beforehand.',
  goal: 'Paint one whole lap inside the green band. Then again with a full paint pot.',
  why: 'Fast arms and legs work like this: the model does most of the push, feedback only the small rest.',
  hints: [
    'The model needs two numbers: how heavy the brush is, and how much the slide drags.',
    'The scene shows the mass. When the model is right, the feedback push almost vanishes.',
    'Drag 8. Mass 1 for the brush, and 2.5 with the full pot.',
  ],
  camera: { from: [0, -2.0, 0.75], look: [0, 0, 0.4] },
  mat: { size: [1.6, 0.8] },
  controls: {
    mass: { type: 'slider', label: 'Model: mass', min: 0, max: 4, step: 0.1, value: 0, unit: 'kg', keys: ['ArrowDown', 'ArrowUp'] },
    drag: { type: 'slider', label: 'Model: drag', min: 0, max: 16, step: 0.5, value: 0, unit: 'N·s/m', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  // The brush hangs on a balancer (gravcomp), so its motor only has to speed it up and to beat the drag.
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".68 .012 .29" pos="0 ${WALL + 0.012} .52" material="shell"/>
      <geom class="ghost" type="box" size=".02 .02 .12" pos="-.6 ${WALL + 0.02} .12" material="graphite"/>
      <geom class="ghost" type="box" size=".02 .02 .12" pos=".6 ${WALL + 0.02} .12" material="graphite"/>
      <geom class="ghost" type="box" size=".7 .012 .006" pos="0 -.03 .006" material="steel"/>
      <body name="robot" pos="${LEFT} -.03 .05">
        <joint name="drive" type="slide" axis="1 0 0"/>
        <geom class="ghost" type="box" size=".08 .06 .022" pos="0 0 0" mass="4" material="graphite"/>
        <geom class="ghost" type="box" size=".062 .05 .05" pos="0 0 .07" mass="2" material="shell"/>
        <geom class="ghost" type="box" size=".009 .009 .33" pos="0 .04 .42" mass=".5" material="steel"/>
        <geom class="ghost" type="sphere" size=".014" pos="0 .04 .76" mass=".01" material="graphite"/>
        <body name="brush" pos="0 .04 ${wave(0) - 0.05}" gravcomp="1">
          <joint name="slide" type="slide" axis="0 0 1" range="-.14 .42" damping="${DRAG}"/>
          <geom class="ghost" type="box" size=".022 .018 .03" mass="${KG[0]}" material="sky"/>
          <geom name="bristles" class="ghost" type="cylinder" size=".011 .02" pos="0 .055 0" euler="90 0 0" mass="0" material="player"/>
        </body>
      </body>
      <body name="pot" mocap="true" pos=".62 -.02 .036">
        <geom class="ghost" type="cylinder" size=".034 .034" material="brass"/>
        <geom class="ghost" type="cylinder" size=".03 .002" pos="0 0 .034" material="graphite"/></body>
    </worldbody>
    <actuator>
      <position name="drive" joint="drive" kp="9000" dampratio="1"/>
      <motor name="lift" joint="slide" ctrlrange="-60 60"/>
    </actuator>`),
  start({ sim, controls, viz, hud, ros, tell, sfx }) {
    const robot = sim.body('robot'), brush = sim.body('brush'), pot = sim.body('pot');
    const slide = sim.joint('slide'), drive = sim.actuator('drive'), lift = sim.actuator('lift');
    const wanted = { z: 0, vel: 0, acc: 0 };

    // --- /painter: knows the whole path, so also its speed and acceleration ---
    const painter = ros.node('/painter');
    const path = painter.publisher('/brush_controller/joint_trajectory', 'trajectory_msgs/msg/JointTrajectory');
    path.msg.joint_names = ['slide'];
    path.msg.points = [{ positions: [0], velocities: [0], accelerations: [0], effort: [], time_from_start: { sec: 0, nanosec: 0 } }];
    painter.timer(0.01, () => {
      const [point] = path.msg.points;
      point.positions[0] = wanted.z;
      point.velocities[0] = wanted.vel;
      point.accelerations[0] = wanted.acc;
      path.publish();
    });
    // --- /robot: the joint and its motor ---
    const base = ros.node('/robot'), states = base.publisher('/joint_states', 'sensor_msgs/msg/JointState');
    states.msg.name = ['slide'];
    base.timer(0.01, () => {
      states.msg.position[0] = slide.pos;
      states.msg.velocity[0] = slide.vel;
      states.msg.effort[0] = lift.force;
      states.publish();
    });
    base.subscribe('/brush_controller/commands', 'std_msgs/msg/Float64MultiArray', ({ data }) => { lift.ctrl = data[0]; });
    // --- /brush_controller: feedback plus feedforward ---
    const node = ros.node('/brush_controller');
    const mass = node.parameter('feedforward_mass', controls.mass.value, { min: 0, max: 4, description: 'What the model thinks the brush weighs, kg' });
    const drag = node.parameter('feedforward_drag', controls.drag.value, { min: 0, max: 16, description: 'What the model thinks the slide drags, N at 1 m/s' });
    const plan = node.subscribe('~/joint_trajectory', 'trajectory_msgs/msg/JointTrajectory');
    const out = node.publisher('~/commands', 'std_msgs/msg/Float64MultiArray');
    let model = 0, feedback = 0;
    node.subscribe('/joint_states', 'sensor_msgs/msg/JointState', ({ position, velocity }) => {
      if (!plan.latest) return;
      const [{ positions, velocities, accelerations }] = plan.latest.points;
      model = mass.value * accelerations[0] + drag.value * velocities[0]; // before any error
      feedback = P * (positions[0] - position[0]) + D * (velocities[0] - velocity[0]); // after it
      out.msg.data[0] = model + feedback;
      out.publish();
    });

    viz.add(band());
    const face = viz.face(robot, v(0, -0.051, 0.07), 0.055);
    const paint = viz.trail('signal', { beads: 170, every: 0.03, size: 0.0075 });
    const modelArrow = viz.arrow('force', { scale: SCALE, unit: 'N model' }), backArrow = viz.arrow('force', { scale: SCALE, unit: 'N feedback' });
    const kilos = viz.label('');
    const plot = hud.plot({
      label: 'Push', unit: 'N', min: -12, max: 12, seconds: LAP,
      lines: [{ label: 'Model', color: 'force' }, { label: 'Feedback', color: 'signal' }],
    });
    const miss = hud.gauge({ label: 'Off the wave', unit: 'cm', min: 0, max: 10, digits: 1, color: 'signal', goal: [0, 100 * SLACK] });
    const dot = v(0, 0, 0), a = v(0, 0, 0), f = v(0, 0, 0), potAt = v(0.62, -0.02, 0.036), hang = v(0, 0, 0), start = brush.pos.z;
    const known = { mass: 0, drag: 0 };
    let clock = 0, round = 0, good = 0, worst = 0, off = 0, hung = 0, most = 0, spare = 0;
    return {
      round: () => round,
      step(dt) {
        if (controls.mass.value !== known.mass) mass.set(known.mass = controls.mass.value);
        if (controls.drag.value !== known.drag) drag.set(known.drag = controls.drag.value);
        clock += dt;
        if (clock >= LAP + BACK) {
          clock = worst = most = spare = 0;
          paint.clear();
        }
        const painting = clock < LAP, k = (clock - LAP) / BACK, angle = OMEGA * clock;
        drive.ctrl = painting ? (WIDTH * clock) / LAP : WIDTH * (1 - k * k * (3 - 2 * k));
        wanted.z = (painting ? wave(clock) : wave(0)) - start;
        wanted.vel = painting ? SWING * OMEGA * Math.sin(angle) : 0;
        wanted.acc = painting ? SWING * OMEGA * OMEGA * Math.cos(angle) : 0;
        plot.push(model, feedback);
        off = Math.abs(slide.pos - wanted.z);

        // The full pot swings over and hangs under the brush.
        if (round > 0) {
          hung = Math.min(1, hung + dt / 0.8);
          hang.copy(brush.pos).setY(-0.03).setZ(brush.pos.z - 0.068);
          pot.place(hung < 1 ? a.lerpVectors(potAt, hang, hung) : hang);
          sim.model.body_mass[brush.id] = hung < 1 ? KG[0] : KG[1];
        }
        if (!painting) return;
        paint.add(dot.copy(brush.pos).setY(WALL - 0.008), dt);
        worst = Math.max(worst, off);
        most = Math.max(most, Math.abs(model));
        spare = Math.max(spare, Math.abs(feedback));
        if (round === KG.length) return;
        // Counts on over the way back, so a lap may start anywhere on the wave.
        good = off < SLACK && (round === 0 || hung === 1) ? good + dt : 0;
        if (good < LAP) {
          if (clock + dt >= LAP && worst > SLACK) viz.pop(`Off by ${(100 * worst).toFixed(1)} cm`, dot, 'danger');
          return;
        }
        round++;
        good = 0;
        sfx('ding');
        viz.pop('A clean lap!', dot, 'goal');
        if (round === 1) tell('A full pot: the brush now weighs 2.5 kg. The model does not know yet.');
      },
      live(n) {
        n.m = controls.mass.value;
        n.b = controls.drag.value;
        n.a = wanted.acc;
        n.v = wanted.vel;
        n.F = n.m * n.a + n.b * n.v;
        n.rest = feedback;
        n.most = most;
        n.spare = spare;
      },
      progress: () => (round + good / LAP) / KG.length,
      frame() {
        const painting = clock < LAP;
        miss.set(100 * off);
        a.copy(brush.pos).setY(-0.07);
        a.x -= 0.05;
        modelArrow.set(a, f.set(0, 0, model));
        a.x += 0.1;
        backArrow.set(a, f.set(0, 0, feedback));
        kilos.number(round > 0 && hung === 1 ? KG[1] : KG[0], 'kg', 1).at(robot.pos, 0.78);
        viz.tint('bristles', painting && off > SLACK ? QUANTITY.danger : QUANTITY.goal);
        face.mood = round === KG.length ? 'happy' : off > 0.05 ? 'dizzy' : off > SLACK ? 'worried' : 'happy';
      },
    };
  },
  *solution(s) {
    s.say('Feedback alone: it only pushes once the brush is off.');
    yield s.wait(4);
    s.say('Tell the model the drag and the mass. It pushes before an error grows.');
    yield s.all(s.set('drag', 8, 1), s.set('mass', 1, 1));
    yield s.until(() => s.run.round() === 1, 20);
    yield s.wait(3);
    s.say('Heavier brush: only the mass in the model changes.');
    yield s.set('mass', 2.5, 1);
    yield s.until(() => s.run.round() === 2, 20);
  },
});
