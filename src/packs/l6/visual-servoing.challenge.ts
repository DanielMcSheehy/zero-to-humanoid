import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { aim, openArm, sixAxisArm } from '../../kits/arm/index.ts';
import { armGraph } from './l6-touch-ros.ts';

const PAD = v(0.2, -0.1, 0), PLATE = v(-0.12, -0.1, 0), RIDE = 0.085; // m; where on the plate the parts ride
const BIN = v(-0.36, 0.13, 0.2);
const HALF = 0.02; // half a part
const EYE = 0.17; // m from the camera down to the suction cup
const HIGH = 0.28, LOW = 0.006; // m, the cup above the floor while it looks, and above the part when it grips
const VIEW = 0.5; // the camera sees this many metres to each side per metre of distance
const NEAR = 0.13; // centred, in the same measure
const FAR = HIGH + EYE - 2 * HALF; // m, the distance the controller was tuned for
const FRAME = 1 / 30; // s between images
/** Each part comes with its own trouble: pictures that arrive so many images late, and a plate that turns this fast, in rad/s. */
interface Trouble { late: number; spin: number; news: string }
const LED: Trouble = { late: 4, spin: 0, news: '' }; // the player leads the first part
const LAGS: Trouble = { late: 14, spin: 0.4, news: 'A slow link: each picture arrives half a second late.' };
const RUNS: Trouble = { late: 4, spin: -1.2, news: 'The pictures are quick again, but this part runs three times as fast.' };
const TROUBLES = [LED, LAGS, RUNS, LAGS], PARTS = TROUBLES.length;
const SCREEN = { at: v(0.38, 0.2, 0.53), half: 0.19, tilt: 1.3 };
const model = sixAxisArm({
  pos: [0, 0.34, 0], yaw: -90, links: [0.26, 0.34, 0.32, 0.09], home: [0, 30, 80, 0, 70, 0],
  tool: {
    body: `<geom type="cylinder" size=".034 .016" pos="0 0 .012" mass=".06" material="graphite"/><geom type="cylinder" size=".022 .004" pos="0 0 .03" mass=".01" material="glass"/>
      <geom type="cylinder" size=".006 .08" pos="0 0 .1" mass=".03" material="steel"/><geom type="cylinder" size=".013 .006" pos="0 0 ${EYE + 0.014}" mass=".01" material="rubber" contype="0" conaffinity="0"/>`,
    tip: [0, 0, EYE + 0.02],
  },
});

export default defineChallenge({
  hook: 'This robot has one wish: the part in the middle of its picture.',
  goal: 'Lead the robot to the green pad. Then let it catch three parts on the plate.',
  why: 'With a camera on the hand, a robot can pick parts that move or lie anywhere, without measuring where they are.',
  hints: ['The robot only follows what it sees. Bring the part between the four dark lines.', 'Shaking: lower the gain. Falling behind: raise it. Late pictures need a low gain.', 'Late pictures: a gain near 1.4. Quick pictures and the fast plate: near 3.4.'],
  simplified: 'The picture is calculated from the scene, with a short delay. Finding the part in the pixels is skipped.',
  camera: { from: [0.05, -1.4, 0.9], look: [0.04, 0.02, 0.3] },
  mat: { size: [1, 0.8] },
  controls: {
    part: { type: 'handle', label: 'Part', at: [0.29, 0.03, 0.06], x: [-0.3, 0.32], y: [-0.2, 0.06] },
    gain: { type: 'slider', label: 'Gain', min: 0, max: 8, value: 6, step: 0.1, keys: ['KeyA', 'KeyD'] },
  },
  mjcf: bench(`${model.xml}
    <default>
      <default class="ghost"><geom contype="0" conaffinity="0"/></default>
      <default class="part"><geom type="box" size="${HALF} ${HALF} ${HALF}" mass=".08" friction=".6"/></default>
    </default>
    <worldbody>
      <geom class="ghost" type="cylinder" size=".045 .001" pos="${PAD.x} ${PAD.y} .001" material="goal"/>
      <body name="plate" pos="${PLATE.x} ${PLATE.y} 0"><joint name="plate" axis="0 0 1" damping=".05" armature=".02"/>
        <geom type="cylinder" size=".12 .003" pos="0 0 .003" mass=".5" contype="0" conaffinity="4" material="sky"/>
        ${[0, 60, 120].map((a) => `<geom class="ghost" type="box" size=".115 .003 .0005" pos="0 0 .0062" euler="0 0 ${a}" mass=".001" material="shell"/>`).join('')}</body>
      <body name="part0" pos=".29 .03 ${HALF}"><freejoint/><geom class="part" material="rose"/></body>
      ${Array.from({ length: PARTS - 1 }, (_, i) => `<body name="part${i + 1}" pos="${PLATE.x - 0.07 * i} .36 ${HALF}"><freejoint/><geom class="part" contype="5" material="rose"/></body>`).join('')}
      ${[[-0.07, 0, 0.004, 0.074], [0.07, 0, 0.004, 0.074], [0, -0.07, 0.074, 0.004], [0, 0.07, 0.074, 0.004]].map(([x, y, a, b]) => `<geom type="box" size="${a} ${b} .035" pos="${BIN.x + x} ${BIN.y + y} .035" material="wood"/>`).join('')}
      <body name="visor" pos="0 .34 0"/>
      <body pos="${SCREEN.at.x} ${SCREEN.at.y} ${SCREEN.at.z}" euler="${(SCREEN.tilt * 180) / Math.PI} 0 0">
        <geom class="ghost" type="box" size="${SCREEN.half + 0.012} ${SCREEN.half + 0.012} .008" pos="0 0 -.01" material="graphite"/></body>
      <geom class="ghost" type="cylinder" size=".01 .17" pos="${SCREEN.at.x} ${SCREEN.at.y + 0.02} .17" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".07 .006" pos="${SCREEN.at.x} ${SCREEN.at.y + 0.02} .006" material="graphite"/>
    </worldbody>
    <equality>${Array.from({ length: PARTS }, (_, i) => `<weld name="cup${i}" body1="arm_mount" body2="part${i}" active="false"/>`).join('')}</equality>
    <actuator><velocity name="plate" joint="plate" kv="2"/></actuator>`),

  start({ sim, viz, hud, controls, ros, tell, sfx }) {
    const arm = openArm({ sim, viz }, model), { tip } = arm, down = aim(v(0, 0, -1));
    const parts = TROUBLES.map((_, i) => ({ body: sim.body(`part${i}`), cup: sim.equality(`cup${i}`) }));
    const plate = sim.actuator('plate'), knob = controls.part;
    const home = v(-0.08, -0.09, HIGH), goal = home.clone(), at = new Vector3(), a = new Vector3(), b = new Vector3();
    arm.place(arm.solve(home, down).q.slice());

    const node = armGraph(ros, arm, '/visual_servo'), camera = ros.node('/part_detector');
    const seenAt = camera.publisher('~/image_error', 'std_msgs/msg/Float64MultiArray'), twist = node.publisher('/servo_node/delta_twist_cmds', 'geometry_msgs/msg/TwistStamped');
    node.subscribe('/part_detector/image_error', 'std_msgs/msg/Float64MultiArray');
    seenAt.msg.data = [0, 0];

    const face = viz.face(sim.body('visor'), v(...model.face), 0.04);
    const rays = [0, 1, 2, 3].map(() => viz.line('signal', { width: 0.0016, shadow: false })), edges = [0, 1, 2, 3].map(() => viz.line('signal', { width: 0.0016, shadow: false }));
    const drive = viz.arrow('velocity', { scale: 0.7, width: 0.009 });
    const plot = hud.plot({ label: 'Part off the picture centre', unit: '%', min: 0, max: 100, seconds: 8, goal: [0, (100 * NEAR) / VIEW], lines: [{ label: 'Off centre', color: 'signal' }] });

    // The picture on the screen: the part, the middle it should be in, and the line between them.
    const screen = viz.add(new Group());
    screen.position.copy(SCREEN.at);
    screen.rotation.x = SCREEN.tilt;
    const flat = (color: number, z: number, geometry: BufferGeometry) => {
      const mesh = new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide }));
      mesh.position.z = z;
      screen.add(mesh);
      return mesh;
    };
    const px = SCREEN.half / VIEW;
    flat(0xe9edf6, 0, new PlaneGeometry(2 * SCREEN.half, 2 * SCREEN.half));
    const middle = flat(QUANTITY.goal, 0.002, new RingGeometry(NEAR * px - 0.004, NEAR * px, 48));
    const shape = () => new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(12), 3)).setIndex([0, 1, 2, 0, 2, 3]);
    const image = flat(0xe07f9a, 0.001, shape()), gap = flat(QUANTITY.signal, 0.003, shape());
    image.frustumCulled = gap.frustumCulled = false;
    const lost = viz.label('Nothing in view', 'danger').at(SCREEN.at, 0);

    // The last few images: where the part's middle and corners are. A ring that is written over and over.
    const shots = Array.from({ length: Math.max(LAGS.late, RUNS.late) + 1 }, () => ({ seen: false, x: 0, y: 0, corners: new Float32Array(8) }));
    let newest = 0, clock = 0, turn = 0, mode: 'look' | 'carry' | 'back' = 'look', t = 0, near = 0, off = 1, rate = 0, told = 0, trying = 0, pace = 0;
    const gains = { calm: 0, quick: 0 }; // at the last catch of each kind, for the line after a win
    const speed = new Vector3();
    let shot = shots[0];

    /** A world point as the camera sees it: metres sideways per metre of distance. Right is +x, up is +y in the picture. */
    const project = (p: Vector3) => {
      p.sub(tip.pos).applyQuaternion(back);
      const depth = p.z + EYE;
      return p.set(p.x / depth, -p.y / depth, depth);
    };
    const back = tip.quat.clone();
    const snap = (body: (typeof parts)[number]['body']) => {
      back.copy(tip.quat).invert();
      newest = (newest + 1) % shots.length;
      const s = shots[newest];
      const { x, y } = project(at.copy(body.pos));
      s.x = x;
      s.y = y;
      s.seen = Math.abs(x) < VIEW && Math.abs(y) < VIEW;
      for (let i = 0; i < 4; i++) {
        at.set(i === 0 || i === 3 ? -HALF : HALF, i < 2 ? -HALF : HALF, HALF).applyQuaternion(body.quat).add(body.pos);
        project(at);
        s.corners[2 * i] = Math.max(-VIEW, Math.min(VIEW, at.x));
        s.corners[2 * i + 1] = Math.max(-VIEW, Math.min(VIEW, at.y));
      }
    };
    const begin = () => {
      mode = 'look';
      t = 0;
      for (const s of shots) s.seen = false;
      if (turn === 0) return;
      parts[turn].body.place(at.set(PLATE.x, PLATE.y - RIDE, HALF + 0.007));
      viz.puff(at, undefined, { count: 6 });
      sfx('pop');
      tell(TROUBLES[turn].news);
    };
    begin();

    return {
      turn: () => turn,
      late: () => TROUBLES[Math.min(turn, PARTS - 1)] === LAGS,
      step(dt) {
        t += dt;
        const now = Math.min(turn, parts.length - 1), { body, cup } = parts[now];
        const wish = turn < parts.length && mode === 'look' ? TROUBLES[turn].spin : 0;
        rate += Math.max(-1.5 * dt, Math.min(1.5 * dt, wish - rate));
        plate.ctrl = rate;

        if (turn > 0 && mode === 'look' && at.copy(body.pos).sub(PLATE).setZ(0).length() > 0.125) begin(); // it slid off the plate

        // The player's hand drags the first part over the mat.
        knob.enabled = turn === 0 && mode === 'look';
        if (knob.enabled) {
          const { pos, vel } = body;
          at.set(60 * (knob.value.x - pos.x) - 5 * vel.x, 60 * (knob.value.y - pos.y) - 5 * vel.y, 0).clampLength(0, 3);
          body.push(at);
        }

        if ((clock += dt) >= FRAME) {
          clock -= FRAME;
          snap(body);
          shot = shots[(newest + shots.length - TROUBLES[now].late) % shots.length]; // the picture arrives late
          seenAt.msg.data[0] = shot.x;
          seenAt.msg.data[1] = shot.y;
          if (shot.seen) seenAt.publish();
          twist.msg.twist.linear.x = speed.x;
          twist.msg.twist.linear.y = speed.y;
          twist.publish();
        }

        if (mode === 'look') {
          off = shot.seen ? Math.hypot(shot.x, shot.y) : VIEW;
          // Visual servoing: the way to the middle of the picture, times the gain, is the speed of the hand.
          if (shot.seen) speed.set(shot.x, -shot.y, 0).multiplyScalar(controls.gain.value * FAR).applyQuaternion(tip.quat).setZ(0).clampLength(0, 0.4);
          else speed.set(0, 0, 0);
          goal.x = Math.max(-0.32, Math.min(0.32, goal.x + speed.x * dt));
          goal.y = Math.max(-0.24, Math.min(0.08, goal.y + speed.y * dt));
          const ready = turn < parts.length && (turn > 0 || body.pos.distanceTo(PAD) < 0.045);
          const centred = off < NEAR, bottom = body.pos.z + HALF + LOW;
          goal.z += (ready && centred ? -0.08 : 0.12) * dt;
          goal.z = Math.max(bottom, Math.min(HIGH, goal.z));
          at.copy(tip.pos).sub(body.pos).setZ(0);
          near = ready && centred && tip.pos.z < bottom + 0.004 && at.length() < 0.019 ? near + dt : 0;
          told -= dt;
          if (turn === 0 && !ready && centred && told < 0 && t > 2) {
            told = 12;
            tell('It follows. Now lead it to the green pad, slowly.');
          }
          // No catch for a while: say which way the gain is wrong. A hand that keeps up moves about as fast as the part.
          pace += (speed.length() - pace) * dt / 1.5;
          trying = ready || (turn === 0 && !shot.seen) ? trying + dt : 0;
          if (trying > 6) {
            trying = -3;
            tell(turn === 0 && !shot.seen ? 'The camera does not see the part, so the robot waits. Bring it between the dark lines.'
              : pace > Math.max(0.05, 1.4 * RIDE * Math.abs(rate)) ? 'It swings past the part: it still moves by an old picture. Lower the gain.' : 'It moves too slowly and stays behind the part. Raise the gain.');
          }
          if (near > 0.15) {
            trying = 0;
            if (TROUBLES[turn] !== LED) gains[TROUBLES[turn] === LAGS ? 'calm' : 'quick'] = controls.gain.value;
            cup.active = true;
            mode = 'carry';
            t = 0;
            speed.set(0, 0, 0);
            viz.pop('Got it!', tip.pos, 'goal');
            sfx('ding');
          }
        } else if (mode === 'carry') {
          if (t < 0.8) goal.z = Math.min(HIGH, goal.z + 0.35 * dt);
          else goal.copy(BIN);
          at.copy(tip.pos).sub(BIN);
          if (t > 1 && at.length() < 0.02) {
            cup.active = false;
            sfx('tap');
            mode = 'back';
            t = 0;
            turn++;
          }
        } else {
          if (t > 0.3) goal.set(PLATE.x, PLATE.y, HIGH);
          at.copy(tip.pos).sub(goal);
          if (turn < parts.length && t > 0.5 && at.length() < 0.01) begin();
        }
        arm.toHand(goal, down);
        arm.step();
        plot.push(mode === 'look' ? (100 * off) / VIEW : 0);
      },
      progress: () => turn / parts.length,
      live(n) {
        const now = Math.min(turn, parts.length - 1), seen = mode === 'look' && shot.seen;
        n.K = controls.gain.value;
        n.e = seen ? off * FAR : 0; // as far as it is on the table when the hand is up
        n.v = n.K * n.e;
        n.delay = (TROUBLES[now].late + 0.5) * FRAME;
        n.pace = RIDE * Math.abs(TROUBLES[now].spin);
        n.left = parts.length - turn;
        n.run = RIDE * Math.abs(RUNS.spin);
        Object.assign(n, gains);
        return seen ? undefined : { note: mode === 'look' ? 'Nothing seen' : 'Carrying', unknown: ['e', 'v'] };
      },
      frame() {
        // What the camera can see: four rays down to the mat.
        const h = tip.pos.z + EYE, eye = a.copy(tip.pos).setZ(h);
        for (let i = 0; i < 4; i++) {
          const x = i === 0 || i === 3 ? -1 : 1, y = i < 2 ? -1 : 1, x2 = i < 2 ? 1 : -1, y2 = i === 1 || i === 2 ? 1 : -1;
          rays[i].set(eye, b.set(eye.x + x * VIEW * h, eye.y + y * VIEW * h, 0.002));
          edges[i].set(b, at.set(eye.x + x2 * VIEW * h, eye.y + y2 * VIEW * h, 0.002));
        }
        drive.set(at.copy(tip.pos).setZ(h + 0.03), speed);

        const looking = mode === 'look', visible = looking && shot.seen;
        image.visible = gap.visible = visible;
        lost.visible = looking && !shot.seen;
        middle.material.color.setHex(turn === parts.length || !looking || (visible && off < NEAR) ? QUANTITY.goal : QUANTITY.danger);
        if (visible) {
          const corners = image.geometry.attributes.position as Float32BufferAttribute;
          for (let i = 0; i < 4; i++) corners.setXY(i, px * shot.corners[2 * i], px * shot.corners[2 * i + 1]);
          corners.needsUpdate = true;
          const bar = gap.geometry.attributes.position as Float32BufferAttribute, w = 0.002 / Math.max(1e-6, Math.hypot(shot.x, shot.y));
          const nx = -shot.y * w, ny = shot.x * w, x = px * shot.x, y = px * shot.y;
          bar.setXY(0, nx, ny);
          bar.setXY(1, -nx, -ny);
          bar.setXY(2, x - nx, y - ny);
          bar.setXY(3, x + nx, y + ny);
          bar.needsUpdate = true;
        }
        face.mood = turn === parts.length || !looking ? 'happy' : !shot.seen ? 'worried' : off < NEAR ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Bring the part into the camera\'s view.');
    yield s.set('part', [0.04, -0.06, 0], 1.6);
    yield s.wait(1.6);
    s.say('Gain too high: it overshoots, because every picture comes a little late.');
    yield s.wait(1.8);
    s.say('A calmer gain. Now lead it to the pad, not too fast.');
    yield s.set('gain', 3.4, 0.8);
    yield s.wait(0.6);
    yield s.set('part', [PAD.x, PAD.y, 0], 2.6);
    yield s.until(() => s.run.turn() > 0);
    for (let turn = 1; turn < PARTS; turn++) {
      const late = s.run.late();
      s.say(late ? 'Late pictures: with a high gain it would chase old news. Turn it down.' : 'Quick pictures, faster part: now it needs more gain to keep up.');
      yield s.set('gain', late ? 1.4 : 3.4, 0.8);
      yield s.until(() => s.run.turn() > turn, 25);
    }
  },
});
