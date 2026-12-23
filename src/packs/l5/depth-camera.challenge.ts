import { CircleGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, QOS, v } from '@kit';
import { Eye, Monitor, toward } from './l5-vision-eye.ts';

const EYE_Z = 0.95, EYE_X = -0.27;
const HALF = 0.05; // half a parcel's width
/** Four white parcels: where they stand and how tall they are. */
const PARCELS = [
  { x: -0.4, y: 0.09, h: 0.12 },
  { x: -0.14, y: 0.1, h: 0.34 },
  { x: -0.4, y: -0.11, h: 0.27 },
  { x: -0.15, y: -0.1, h: 0.15 },
] as const;
const SLICE = 0.02; // the slice reaches this far above and below the chosen distance
const DOTS = 8; // one infrared dot for every 8 x 8 pixels
const HOME = v(0.42, 0, 0.66); // high enough to carry one parcel over another

export default defineChallenge({
  hook: 'White parcels on a white table: a colour camera sees almost nothing.',
  goal: 'Cut out one parcel by its distance and pick it. Clear the table.',
  why: 'Robots that empty bins use depth pictures: distance separates parts even when they all look the same.',
  hints: ['Only pixels inside your slice of distance turn green.', 'The arm goes to the middle of all green pixels: light up one parcel only.', 'The parcel tops are at 0.58, 0.65, 0.77 and 0.80 m.'],
  simplified: 'The depth picture comes from MuJoCo rays plus a little noise. The suction cup is a simple on-off link.',
  camera: { from: [0.05, -1.9, 1.4], look: [0.02, 0.1, 0.4] },
  mat: { size: [1.5, 1.1] },
  controls: {
    slice: { type: 'slider', label: 'Slice distance', min: 0.5, max: 1, value: 0.95, step: 0.01, unit: 'm', keys: ['ArrowLeft', 'ArrowRight'] },
    pick: { type: 'tap', label: 'Pick', key: 'Space' },
  },
  mjcf: bench(`
    <worldbody>
      <geom name="table" type="box" size=".28 .22 .01" pos="${EYE_X} 0 .01" material="shell"/>
      <geom type="box" size=".19 .2 .004" pos=".415 .01 .004" material="mint"/>
      <body name="camera" pos="${EYE_X} 0 ${EYE_Z}">
        <geom type="box" size=".07 .02 .016" pos="0 0 .018" contype="0" conaffinity="0" material="graphite"/>
        <geom type="cylinder" size=".012 .006" pos="-.045 0 0" contype="0" conaffinity="0" material="sky"/>
        <geom type="cylinder" size=".012 .006" pos=".045 0 0" contype="0" conaffinity="0" material="sky"/>
        <geom type="box" size=".012 .15 .012" pos="0 .17 .02" contype="0" conaffinity="0" material="steel"/>
        <site name="lens" pos="0 0 -.01"/>
      </body>
      <geom type="box" size=".52 .012 .012" pos=".05 .3 .8" contype="0" conaffinity="0" material="steel"/>
      <geom type="box" size=".014 .014 .4" pos="-.56 .3 .4" contype="0" conaffinity="0" material="steel"/>
      <geom type="box" size=".014 .014 .4" pos=".56 .3 .4" contype="0" conaffinity="0" material="steel"/>
      <body name="trolley" pos="0 0 .8" gravcomp="1">
        <joint name="x" type="slide" axis="1 0 0" ref="0"/>
        <geom type="box" size=".03 .03 .02" pos="0 .3 0" mass="1" contype="0" conaffinity="0" material="graphite"/>
        <body name="bridge" gravcomp="1">
          <joint name="y" type="slide" axis="0 1 0"/>
          <geom type="box" size=".012 .16 .01" pos="0 .16 .015" mass=".5" contype="0" conaffinity="0" material="steel"/>
          <geom type="box" size=".035 .03 .03" mass=".3" contype="0" conaffinity="0" material="shell"/>
          <body name="cup" pos="0 0 -.8" gravcomp="1">
            <joint name="z" type="slide" axis="0 0 1"/>
            <geom type="cylinder" size=".008 .14" pos="0 0 .16" mass=".2" contype="0" conaffinity="0" material="steel"/>
            <geom name="cup" type="cylinder" size=".018 .015" pos="0 0 .015" mass=".1" friction="1.5" material="rubber"/>
          </body>
        </body>
      </body>
      ${PARCELS.map(({ x, y, h }, i) => `<body name="parcel${i}" pos="${x} ${y} ${0.021 + h / 2}"><joint type="free" damping=".02"/>
        <geom name="parcel${i}" type="box" size="${HALF} ${HALF} ${h / 2}" mass=".3" material="shell"/></body>`).join('')}
    </worldbody>
    <equality>${PARCELS.map((_, i) => `<weld name="hold${i}" body1="cup" body2="parcel${i}" active="false" solref=".01 1"/>`).join('')}</equality>
    <actuator>
      <position name="x" joint="x" kp="4000" dampratio="1"/><position name="y" joint="y" kp="3000" dampratio="1"/>
      <position name="z" joint="z" kp="2000" dampratio="1" forcerange="-25 40"/>
    </actuator>`),

  start({ sim, controls, viz, ros, rng, tell, sfx, hold }) {
    const eye = new Eye(sim, { width: 80, height: 60, fovy: 28 }), lens = sim.site('lens');
    const { width, height, count } = eye, depth = new Float32Array(count);
    const plain = new Monitor(viz, width, height, { at: v(-0.46, 0.5, 0.3), width: 0.56, tilt: 0.12 });
    const map = new Monitor(viz, width, height, { at: v(0.28, 0.5, 0.36), width: 0.84, tilt: 0.12 });
    viz.label('Colour camera').at(v(-0.46, 0.5, 0.57));
    const seen = viz.label('Depth camera').at(v(0.28, 0.5, 0.73));

    // Infrared dots where the projector's pattern lands: they turn green inside the slice.
    const dots = viz.add(new InstancedMesh(new CircleGeometry(0.0065, 10), new MeshBasicMaterial({ toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }), (width / DOTS) * Math.floor(height / DOTS)));
    dots.frustumCulled = false;
    const place = new Matrix4(), spot = new Vector3(), one = new Vector3(1, 1, 1), flat = new Quaternion();

    const node = ros.node('/depth_camera');
    const image = node.publisher('/camera/depth/image_rect_raw', 'sensor_msgs/msg/Image', QOS.sensor);
    const millimetres = new Uint16Array(count);
    Object.assign(image.msg, { width, height, encoding: '16UC1', step: 2 * width, data: new Uint8Array(millimetres.buffer) });
    image.msg.header.frame_id = 'camera_depth_optical_frame';

    /** What the slice holds: how many pixels, and their middle in the world. */
    const middle = new Vector3();
    let lit = 0;
    const takePicture = () => {
      eye.look(lens.pos, lens.quat);
      const { value } = controls.slice;
      lit = 0;
      middle.set(0, 0, 0);
      for (let i = 0; i < count; i++) {
        const d = eye.dist[i] < 0 ? 0 : eye.dist[i] * eye.cosine[i] + rng.gauss(0, 0.0015);
        depth[i] = d;
        millimetres[i] = d * 1000;
        const inSlice = Math.abs(d - value) < SLICE;
        const g = eye.geom[i], white = g < 0 ? 255 : 225 + 25 * eye.light(i);
        plain.set(i, white, white, white);
        if (inSlice) {
          lit++;
          middle.add(eye.point(i, spot));
          map.set(i, 0x1f, 0xae, 0x63);
        } else {
          const near = Math.max(0, Math.min(1, (1 - d) / 0.5));
          map.set(i, 25 + 215 * near, 32 + 210 * near, 62 + 190 * near);
        }
        const col = i % width, row = Math.floor(i / width);
        if (col % DOTS === DOTS / 2 && row % DOTS === DOTS / 2) {
          const k = Math.floor(row / DOTS) * (width / DOTS) + Math.floor(col / DOTS);
          if (k < dots.count) {
            eye.point(i, spot).z += 0.001;
            dots.setMatrixAt(k, place.compose(spot, flat, one));
            dots.setColorAt(k, dot.setHex(inSlice ? 0x1fae63 : 0xd81f45));
          }
        }
      }
      if (lit) middle.divideScalar(lit);
      dots.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
      plain.show();
      map.show();
      image.publish();
    };
    const dot = dots.material.color.clone();
    node.timer(1 / 15, takePicture);

    const cup = sim.body('cup'), lip = sim.geom('cup'), axes = ['x', 'y', 'z'] as const;
    const joints = axes.map((a) => sim.joint(a)), drives = axes.map((a) => sim.actuator(a));
    const parcels = PARCELS.map((p, i) => ({ ...p, body: sim.body(`parcel${i}`), weld: sim.equality(`hold${i}`), done: false }));
    const face = viz.face(sim.body('bridge'), v(0, -0.033, 0.002), 0.03);
    const goal = new Vector3().copy(HOME), hand = new Vector3().copy(HOME), aim = new Vector3(), back = new Quaternion(), offset = new Vector3();
    joints.forEach((j, i) => { j.pos = hand.getComponent(i); });
    let stage: 'ready' | 'over' | 'down' | 'up' | 'carry' | 'lower' | 'home' = 'ready', held = -1, moved = 0, waited = 0, sad = 0;
    const settled = hold(0.5);
    let end = 0;

    /**
     * Glues the parcel exactly as it is now. The engine does this too when a weld is switched on, but it counts 11 numbers
     * per constraint in `eq_data` and MuJoCo 4.2 has 12, so for all but the first weld the pose must be written again.
     */
    const grip = (i: number) => {
      const { body, weld } = parcels[i];
      weld.active = true;
      const { eq_data } = sim.model, k = (eq_data.length / parcels.length) * weld.id;
      back.copy(cup.quat).invert();
      offset.copy(body.pos).sub(cup.pos).applyQuaternion(back);
      back.multiply(body.quat);
      eq_data[k] = eq_data[k + 1] = eq_data[k + 2] = 0;
      offset.toArray(eq_data as unknown as number[], k + 3);
      eq_data[k + 6] = back.w;
      eq_data[k + 7] = back.x;
      eq_data[k + 8] = back.y;
      eq_data[k + 9] = back.z;
      held = i;
    };
    const go = (next: typeof stage, x: number, y: number, z: number) => {
      stage = next;
      waited = 0;
      goal.set(x, y, z);
    };
    const complain = (text: string) => {
      tell(text);
      sfx('thud');
      sad = 1.5;
    };

    return {
      ready: () => stage === 'ready',
      step(dt) {
        sad -= dt;
        waited += dt;
        const pace = (stage === 'down' || stage === 'lower' ? 0.35 : 0.9) * dt;
        for (let i = 0; i < 3; i++) {
          hand.setComponent(i, toward(hand.getComponent(i), goal.getComponent(i), pace));
          drives[i].ctrl = hand.getComponent(i);
        }
        const there = hand.distanceTo(goal) < 1e-6 && waited > 0.15;
        controls.pick.enabled = stage === 'ready';
        if (stage === 'ready' && controls.pick.value) {
          if (lit < 60) complain('Nothing at that distance. The slice is empty.');
          else if (lit > 0.35 * count) complain('That slice is the table, not a parcel.');
          else {
            aim.copy(middle);
            go('over', aim.x, aim.y, HOME.z);
            sfx('tap');
          }
        } else if (stage === 'over' && there) go('down', aim.x, aim.y, aim.z - 0.012);
        else if (stage === 'down') {
          const i = parcels.findIndex((p) => !p.done && sim.touching(lip, p.body));
          if (i >= 0) {
            grip(i);
            sfx('pop');
            hand.z = joints[2].pos;
            go('up', aim.x, aim.y, HOME.z);
          } else if (there) {
            complain('Only air here: the slice held more than one parcel.');
            go('up', aim.x, aim.y, HOME.z);
          }
        } else if (stage === 'up' && there) {
          if (held < 0) go('home', HOME.x, HOME.y, HOME.z);
          else go('carry', 0.33 + 0.17 * (moved % 2), moved < 2 ? 0.1 : -0.08, HOME.z);
        } else if (stage === 'carry' && there) go('lower', goal.x, goal.y, joints[2].pos - (parcels[held].body.pos.z - parcels[held].h / 2) + 0.013);
        else if (stage === 'lower' && there) {
          parcels[held].weld.active = false;
          parcels[held].done = true;
          viz.pop('Got it!', parcels[held].body.pos, 'goal');
          sfx('ding');
          held = -1;
          moved++;
          go('home', HOME.x, HOME.y, HOME.z);
        } else if (stage === 'home' && there) stage = 'ready';
        end = settled(moved === parcels.length && parcels.every((p) => p.body.pos.x > 0.2));
      },
      progress: () => (moved + end) / (parcels.length + 1),
      frame() {
        face.mood = sad > 0 ? 'dizzy' : moved === parcels.length || held >= 0 ? 'happy' : 'calm';
        seen.text = lit < 60 ? 'Depth camera' : `Depth: ${lit} pixels lit`;
      },
    };
  },

  *solution(s) {
    const steps = [
      [0.58, 'Slide the slice up from the table. The tallest parcel lights up alone.'],
      [0.65, 'A little further from the camera: the next one.'],
      [0.76, 'These two are nearly the same height. Cut just above the lower one.'],
      [0.8, 'Now only the lowest parcel is left.'],
    ] as const;
    for (const [distance, text] of steps) {
      s.say(text);
      yield s.set('slice', distance, 1);
      yield s.wait(0.4);
      yield s.tap('pick');
      yield s.wait(0.2);
      yield s.until(() => s.run.ready());
    }
    yield s.wait(1);
  },
});
