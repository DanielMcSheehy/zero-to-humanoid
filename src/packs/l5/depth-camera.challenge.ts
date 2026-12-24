import { CircleGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, QOS, v } from '@kit';
import { Eye, Monitor, toward } from './l5-vision-eye.ts';

const EYE_Z = 0.95, EYE_X = -0.27;
const TABLE = 0.02; // height of the table top
const HALF = 0.05; // half a parcel's width
/** Where the five white parcels stand. */
const SPOTS = [[-0.4, 0.09], [-0.14, 0.1], [-0.4, -0.11], [-0.15, -0.1], [-0.27, 0]] as const;
const TALL = [0.1, 0.16, 0.22, 0.28, 0.34] as const; // heights, some 1 cm more, so that one slice never holds two
const ORDERS = 3, MISSES = 2; // the third miss ends the attempt
const LIT = 100; // pixels: the top of a parcel has more than 200
const SLICE = 0.02; // the cut reaches this far above and below the chosen distance
const DOTS = 8; // one infrared dot for every 8 x 8 pixels
const HOME = v(0.42, 0, 0.7); // high enough to carry one parcel over another

export default defineChallenge({
  hook: 'White parcels on a white table: a colour camera sees almost nothing.',
  goal: 'Fetch the parcel on order. Work out how far its top is from the camera.',
  why: 'Robots that empty bins use depth pictures: distance separates parts even when they all look the same.',
  hints: ['The table is 0.92 m from the camera. The top of a parcel is closer.', 'Closer by how much? By the height of the parcel.', 'A parcel 20 cm tall has its top at 0.92 - 0.20 = 0.72 m.'],
  simplified: 'The depth picture comes from MuJoCo rays plus a little noise. The suction cup is a simple on-off link.',
  camera: { from: [0.05, -1.9, 1.4], look: [0.02, 0.1, 0.4] },
  mat: { size: [1.5, 1.1] },
  seed: 4,
  controls: {
    slice: { type: 'slider', label: 'Cut at a distance of', min: 0.5, max: 1, value: 0.92, step: 0.01, unit: 'm', keys: ['ArrowLeft', 'ArrowRight'] },
    pick: { type: 'tap', label: 'Pick', key: 'Space' },
  },
  mjcf: (_, rng) => {
    const heights = [...TALL], parcels = SPOTS.map(([x, y]) => ({ x, y, h: heights.splice(rng.int(heights.length), 1)[0] + 0.01 * rng.int(2) }));
    return bench(`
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
      ${parcels.map(({ x, y, h }, i) => `<body name="parcel${i}" pos="${x} ${y} ${0.021 + h / 2}"><joint type="free" damping=".02"/>
        <geom name="parcel${i}" type="box" size="${HALF} ${HALF} ${h / 2}" mass=".3" material="shell"/></body>`).join('')}
    </worldbody>
    <equality>${parcels.map((_, i) => `<weld name="hold${i}" body1="cup" body2="parcel${i}" active="false" solref=".01 1"/>`).join('')}</equality>
    <actuator>
      <position name="x" joint="x" kp="4000" dampratio="1"/><position name="y" joint="y" kp="3000" dampratio="1"/>
      <position name="z" joint="z" kp="2000" dampratio="1" forcerange="-25 40"/>
    </actuator>`);
  },

  start({ sim, controls, viz, ros, rng, tell, fail, sfx, hold }) {
    const eye = new Eye(sim, { width: 80, height: 60, fovy: 28 }), lens = sim.site('lens');
    const { width, height, count } = eye, depth = new Float32Array(count);
    const plain = new Monitor(viz, width, height, { at: v(-0.46, 0.5, 0.3), width: 0.56, tilt: 0.12 });
    const map = new Monitor(viz, width, height, { at: v(0.28, 0.5, 0.36), width: 0.84, tilt: 0.12 });
    viz.label('Colour camera').at(v(-0.46, 0.5, 0.57));
    const seen = viz.label('Depth camera').at(v(0.28, 0.5, 0.73));
    const slip = viz.label('', 'goal').at(v(0.42, -0.24, 0.04));
    viz.line('signal', { width: 0.004, measure: true }).set(v(EYE_X - 0.31, -0.2, TABLE), v(EYE_X - 0.31, -0.2, lens.pos.z));

    // Infrared dots where the projector's pattern lands: they turn green inside the slice.
    const dots = viz.add(new InstancedMesh(new CircleGeometry(0.0065, 10), new MeshBasicMaterial({ toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }), (width / DOTS) * Math.floor(height / DOTS)));
    dots.frustumCulled = false;
    const place = new Matrix4(), spot = new Vector3(), one = new Vector3(1, 1, 1), flat = new Quaternion();

    const node = ros.node('/depth_camera');
    const image = node.publisher('/camera/depth/image_rect_raw', 'sensor_msgs/msg/Image', QOS.sensor);
    const millimetres = new Uint16Array(count);
    Object.assign(image.msg, { width, height, encoding: '16UC1', step: 2 * width, data: new Uint8Array(millimetres.buffer) });
    image.msg.header.frame_id = 'camera_depth_optical_frame';

    /** What the cut holds of every parcel: how many pixels, and their middle in the world. */
    const tops = SPOTS.map(() => ({ pixels: 0, middle: new Vector3() }));
    const firstParcel = sim.geom('parcel0').id; // the parcels are the last geoms
    let cut = -1; // metres from the camera; -1 while the player still chooses
    const takePicture = () => {
      eye.look(lens.pos, lens.quat);
      for (const top of tops) {
        top.pixels = 0;
        top.middle.set(0, 0, 0);
      }
      for (let i = 0; i < count; i++) {
        const d = eye.dist[i] < 0 ? 0 : eye.dist[i] * eye.cosine[i] + rng.gauss(0, 0.0015);
        depth[i] = d;
        millimetres[i] = d * 1000;
        const inSlice = Math.abs(d - cut) < SLICE;
        const g = eye.geom[i], white = g < 0 ? 255 : 225 + 25 * eye.light(i);
        plain.set(i, white, white, white);
        if (inSlice) {
          const top = tops[g - firstParcel];
          if (top) {
            top.pixels++;
            top.middle.add(eye.point(i, spot));
          }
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
      for (const { pixels, middle } of tops) middle.divideScalar(pixels || 1);
      dots.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
      plain.show();
      map.show();
      image.publish();
    };
    const dot = dots.material.color.clone();
    node.timer(1 / 15, takePicture);

    const lip = sim.geom('cup'), axes = ['x', 'y', 'z'] as const;
    const joints = axes.map((a) => sim.joint(a)), drives = axes.map((a) => sim.actuator(a));
    const parcels = SPOTS.map((_, i) => ({
      h: 2 * sim.model.geom_size[3 * sim.geom(`parcel${i}`).id + 2], body: sim.body(`parcel${i}`), weld: sim.equality(`hold${i}`), done: false,
    }));
    const face = viz.face(sim.body('bridge'), v(0, -0.033, 0.002), 0.03);
    const goal = new Vector3().copy(HOME), hand = new Vector3().copy(HOME), aim = new Vector3();
    joints.forEach((j, i) => { j.pos = hand.getComponent(i); });
    let stage: 'ready' | 'missed' | 'over' | 'down' | 'up' | 'carry' | 'lower' | 'home' = 'ready', held = -1, moved = 0, misses = 0, waited = 0;
    /** The parcel whose top is in the cut, or -1. */
    const found = () => tops.findIndex((top) => top.pixels > LIT);
    let order = -1, last = lens.pos.z - TABLE, end = 0;
    const settled = hold(0.5);
    /** Orders one of the parcels that are left: not the same one again, and not one that a miss has just found. */
    const nextOrder = (known = -1) => {
      const left = parcels.map((_, i) => i).filter((i) => !parcels[i].done && i !== order && i !== known);
      order = rng.pick(left);
      slip.text = `Order: ${Math.round(100 * parcels[order].h)} cm tall`;
    };
    nextOrder();

    const go = (next: typeof stage, x: number, y: number, z: number) => {
      stage = next;
      waited = 0;
      goal.set(x, y, z);
    };
    const miss = (why: string) => {
      stage = 'missed';
      waited = 0;
      sfx('thud');
      if (++misses > MISSES) fail(`${why} The top is closer than the table by the height of the parcel.`);
      else tell(`${why} Here is another order.`);
    };
    /** Takes the picture with the cut in it, and sends the arm to what lights up. */
    const pick = () => {
      cut = last = controls.slice.value;
      takePicture();
      const hit = found(), above = Math.round(100 * (lens.pos.z - TABLE - cut));
      if (hit === order) {
        aim.copy(tops[hit].middle);
        go('over', aim.x, aim.y, HOME.z);
        sfx('tap');
      } else if (hit >= 0) miss(`At ${cut.toFixed(2)} m you hit another parcel.`);
      else if (Math.abs(above) <= 2) miss(`${cut.toFixed(2)} m is the table itself.`);
      else miss(`No top at ${cut.toFixed(2)} m: that is ${Math.abs(above)} cm ${above > 0 ? 'above' : 'below'} the table.`);
    };

    return {
      ready: () => stage === 'ready' && moved < ORDERS,
      moved: () => moved,
      /** Height of the parcel on order. */
      order: () => parcels[order].h,
      step(dt) {
        waited += dt;
        const pace = (stage === 'down' || stage === 'lower' ? 0.35 : 0.9) * dt;
        for (let i = 0; i < 3; i++) {
          hand.setComponent(i, toward(hand.getComponent(i), goal.getComponent(i), pace));
          drives[i].ctrl = hand.getComponent(i);
        }
        const there = hand.distanceTo(goal) < 1e-6 && waited > 0.15;
        controls.pick.enabled = controls.slice.enabled = stage === 'ready' && moved < ORDERS;
        if (stage === 'ready' && moved < ORDERS && controls.pick.value) pick();
        else if (stage === 'missed' && waited > 2.2 && misses <= MISSES) {
          nextOrder(found());
          cut = -1;
          stage = 'ready';
        } else if (stage === 'over' && there) go('down', aim.x, aim.y, aim.z - 0.012);
        else if (stage === 'down') {
          const i = parcels.findIndex((p) => !p.done && sim.touching(lip, p.body));
          if (i >= 0) {
            parcels[i].weld.active = true;
            held = i;
            sfx('pop');
            hand.z = joints[2].pos;
            go('up', aim.x, aim.y, HOME.z);
          }
        } else if (stage === 'up' && there) {
          cut = -1;
          go('carry', 0.33 + 0.17 * (moved % 2), moved < 2 ? 0.1 : -0.08, HOME.z);
        } else if (stage === 'carry' && there) go('lower', goal.x, goal.y, joints[2].pos - (parcels[held].body.pos.z - parcels[held].h / 2) + 0.013);
        else if (stage === 'lower' && there) {
          parcels[held].weld.active = false;
          parcels[held].done = true;
          viz.pop('Got it!', parcels[held].body.pos, 'goal');
          sfx('ding');
          held = -1;
          moved++;
          go('home', HOME.x, HOME.y, HOME.z);
        } else if (stage === 'home' && there) {
          stage = 'ready';
          if (moved < ORDERS) nextOrder();
        }
        end = settled(moved === ORDERS && parcels.every((p) => !p.done || p.body.pos.x > 0.2));
      },
      progress: () => (moved + end) / (ORDERS + 1),
      live(n) {
        n.H = lens.pos.z - TABLE;
        n.d = last;
        n.h = n.H - n.d;
        n.order = parcels[order].h;
      },
      frame() {
        face.mood = stage === 'missed' ? 'dizzy' : moved === ORDERS || held >= 0 ? 'happy' : 'calm';
        seen.text = cut > 0 ? `Cut at ${cut.toFixed(2)} m` : 'Depth camera';
        slip.visible = moved < ORDERS;
      },
    };
  },

  *solution(s) {
    const words = ['Its top is closer than the table, by its own height: 0.92 m minus that.', 'A new order, the same sum.', 'White on white, but the distance finds it.'];
    for (let i = 0; i < ORDERS; i++) {
      s.say(words[i]);
      yield s.wait(0.8);
      yield s.set('slice', Math.round(100 * (0.92 - s.run.order())) / 100, 1);
      yield s.wait(0.4);
      yield s.tap('pick');
      yield s.until(() => s.run.moved() > i);
      if (i < ORDERS - 1) yield s.until(() => s.run.ready());
    }
    yield s.wait(1);
  },
});
