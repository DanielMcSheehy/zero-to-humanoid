import { CircleGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, QOS, v } from '@kit';
import { Eye, Monitor, toward } from './l5-vision-eye.ts';

const EYE_Z = 0.95, EYE_X = -0.27;
const HALF = 0.05; // half a parcel's width
/** Where the four white parcels stand, and the heights that they share out anew in every try. */
const SPOTS = [[-0.4, 0.09], [-0.14, 0.1], [-0.4, -0.11], [-0.15, -0.1]] as const, TALL = [0.1, 0.18, 0.26, 0.34] as const;
const RISE = 0.1, BEAT = 10; // after the first parcel the table goes up this far and back, in so many seconds
const LIT = 130; // pixels: the top of a parcel has more than 200, the sides of all others fewer than this
const SLICE = 0.03; // the slice reaches this far above and below the chosen distance
const GRACE = 0.35; // seconds for which the arm goes on when its parcel is no longer green
const DOTS = 8; // one infrared dot for every 8 x 8 pixels
const HOME = v(0.42, 0, 0.74); // high enough to carry one parcel over another

export default defineChallenge({
  hook: 'White parcels on a white table: a colour camera sees almost nothing.',
  goal: 'The arm reaches for what is green. Keep one parcel green until it is there.',
  why: 'Robots that empty bins use depth pictures: distance separates parts even when they all look the same.',
  hints: ['Only what lies inside your slice of distance turns green.', 'Slide until one parcel top is green, all alone. Taller ones are nearer.', 'Table coming up? Everything on it gets nearer: slide the slice along.'],
  simplified: 'The depth picture comes from MuJoCo rays plus a little noise. It looks through the arm. The suction cup is a simple link.',
  camera: { from: [0.05, -1.9, 1.4], look: [0.02, 0.1, 0.4] },
  mat: { size: [1.5, 1.1] },
  controls: {
    slice: { type: 'slider', label: 'Slice distance', min: 0.44, max: 1, value: 0.92, step: 0.01, unit: 'm', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: (_, rng) => {
    const heights = [...TALL], parcels = SPOTS.map(([x, y]) => ({ x, y, h: heights.splice(rng.int(heights.length), 1)[0] }));
    return bench(`
    <worldbody>
      <body name="lift" pos="${EYE_X} 0 .01" gravcomp="1">
        <joint name="lift" type="slide" axis="0 0 1"/>
        <geom name="table" type="box" size=".28 .22 .01" mass="3" material="shell"/>
        ${[-0.2, 0.2].map((x) => `<geom type="cylinder" size=".02 .06" pos="${x} 0 -.07" mass=".1" contype="0" conaffinity="0" material="steel"/>`).join('')}
      </body>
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
        <geom type="box" size=".03 .03 .02" pos="0 .3 0" mass="1" contype="0" conaffinity="0" group="1" material="graphite"/>
        <body name="bridge" gravcomp="1">
          <joint name="y" type="slide" axis="0 1 0"/>
          <geom type="box" size=".012 .16 .01" pos="0 .16 .015" mass=".5" contype="0" conaffinity="0" group="1" material="steel"/>
          <geom type="box" size=".035 .03 .03" mass=".3" contype="0" conaffinity="0" group="1" material="shell"/>
          <body name="cup" pos="0 0 -.8" gravcomp="1">
            <joint name="z" type="slide" axis="0 0 1"/>
            <geom type="cylinder" size=".008 .14" pos="0 0 .16" mass=".2" contype="0" conaffinity="0" group="1" material="steel"/>
            <geom name="cup" type="cylinder" size=".018 .015" pos="0 0 .015" mass=".1" friction="1.5" group="1" material="rubber"/>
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
      <position name="lift" joint="lift" kp="20000" dampratio="1"/>
    </actuator>`);
  },

  start({ sim, controls, viz, ros, rng, tell, sfx, hold }) {
    const eye = new Eye(sim, { width: 80, height: 60, fovy: 28 }), lens = sim.site('lens');
    const { width, height, count } = eye, depth = new Float32Array(count);
    const plain = new Monitor(viz, width, height, { at: v(-0.46, 0.5, 0.3), width: 0.56, tilt: 0.12 });
    const map = new Monitor(viz, width, height, { at: v(0.28, 0.5, 0.36), width: 0.84, tilt: 0.12 });
    viz.label('Colour camera').at(v(-0.46, 0.5, 0.57));
    const seen = viz.label('Depth camera').at(v(0.28, 0.5, 0.73));
    const table = sim.geom('table'), fromLens = viz.line('signal', { width: 0.004, measure: true }), top = v(EYE_X - 0.31, -0.2, lens.pos.z), foot = top.clone();

    // Infrared dots where the projector's pattern lands: they turn green inside the slice.
    const dots = viz.add(new InstancedMesh(new CircleGeometry(0.0065, 10), new MeshBasicMaterial({ toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }), (width / DOTS) * Math.floor(height / DOTS)));
    dots.frustumCulled = false;
    const place = new Matrix4(), spot = new Vector3(), one = new Vector3(1, 1, 1), flat = new Quaternion();

    const node = ros.node('/depth_camera');
    const image = node.publisher('/camera/depth/image_rect_raw', 'sensor_msgs/msg/Image', QOS.sensor);
    const millimetres = new Uint16Array(count);
    Object.assign(image.msg, { width, height, encoding: '16UC1', step: 2 * width, data: new Uint8Array(millimetres.buffer) });
    image.msg.header.frame_id = 'camera_depth_optical_frame';

    /** What the slice holds of every parcel: how many pixels, and their middle in the world. */
    const tops = SPOTS.map(() => ({ pixels: 0, middle: new Vector3() }));
    const firstParcel = sim.geom('parcel0').id; // the parcels are the last geoms
    const WITHOUT_ARM = [1, 0, 1, 1, 1, 1]; // geom groups: 1 is the arm and what it carries
    const takePicture = () => {
      eye.look(lens.pos, lens.quat, WITHOUT_ARM);
      const { value } = controls.slice;
      for (const top of tops) {
        top.pixels = 0;
        top.middle.set(0, 0, 0);
      }
      for (let i = 0; i < count; i++) {
        const d = eye.dist[i] < 0 ? 0 : eye.dist[i] * eye.cosine[i] + rng.gauss(0, 0.0015);
        depth[i] = d;
        millimetres[i] = d * 1000;
        const inSlice = Math.abs(d - value) < SLICE;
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
      h: 2 * sim.model.geom_size[3 * (firstParcel + i) + 2], body: sim.body(`parcel${i}`), weld: sim.equality(`hold${i}`), done: false,
    }));
    const face = viz.face(sim.body('bridge'), v(0, -0.033, 0.002), 0.03);
    const goal = new Vector3().copy(HOME), hand = new Vector3().copy(HOME), aim = new Vector3();
    joints.forEach((j, i) => { j.pos = hand.getComponent(i); });
    let stage: 'seek' | 'up' | 'carry' | 'lower' | 'home' = 'seek', target = -1, held = -1, moved = 0, waited = 0, lost = 0, lifting = 0, end = 0;
    let lastH = 0, lastD = 0;
    const lift = sim.actuator('lift'), settled = hold(0.5), above = () => lens.pos.z - table.pos.z - 0.01;

    const go = (next: typeof stage, x: number, y: number, z: number) => {
      stage = next;
      waited = 0;
      goal.set(x, y, z);
    };
    /** The arm follows the green top, and comes down on it while it stays green. */
    const seek = (dt: number) => {
      let best = -1;
      for (let i = 0; i < tops.length; i++) if (!parcels[i].done && tops[i].pixels > LIT && (best < 0 || tops[i].pixels > tops[best].pixels)) best = i;
      if (best >= 0 && (target < 0 || best === target)) {
        if (target < 0) sfx('tap');
        target = best;
        lost = 0;
        aim.copy(tops[best].middle);
      } else if (target >= 0 && (lost += dt) > GRACE) target = -1;
      if (target < 0) {
        goal.z = HOME.z;
        return;
      }
      const over = Math.hypot(aim.x - hand.x, aim.y - hand.y) < 0.02;
      if (over || hand.z > HOME.z - 0.03) goal.set(aim.x, aim.y, over ? aim.z - 0.012 : HOME.z);
      else goal.z = HOME.z; // up first, then across
      if (!over || !sim.touching(lip, parcels[target].body)) return;
      parcels[target].weld.active = true;
      sim.model.geom_group[firstParcel + target] = 1;
      held = target;
      target = -1;
      lastH = above();
      lastD = lastH - parcels[held].h;
      sfx('pop');
      hand.z = joints[2].pos;
      go('up', hand.x, hand.y, HOME.z);
    };

    return {
      seeking: () => stage === 'seek' && moved < parcels.length,
      moved: () => moved,
      /** Distance from the camera to the top of the tallest parcel that is left. */
      nearest: () => above() - Math.max(...parcels.filter((p) => !p.done).map((p) => p.h)),
      step(dt) {
        waited += dt;
        if (moved > 0) lifting += dt;
        lift.ctrl = (RISE / 2) * (1 - Math.cos((2 * Math.PI * lifting) / BEAT));
        if (stage === 'seek' && moved < parcels.length) seek(dt);
        for (let i = 0; i < 3; i++) {
          const pace = i === 2 && goal.z < hand.z ? 0.15 : 0.9;
          hand.setComponent(i, toward(hand.getComponent(i), goal.getComponent(i), pace * dt));
          drives[i].ctrl = hand.getComponent(i);
        }
        const there = hand.distanceTo(goal) < 1e-6 && waited > 0.15;
        if (stage === 'up' && there) go('carry', 0.33 + 0.17 * (moved % 2), moved < 2 ? 0.1 : -0.08, HOME.z);
        else if (stage === 'carry' && there) go('lower', goal.x, goal.y, joints[2].pos - (parcels[held].body.pos.z - parcels[held].h / 2) + 0.013);
        else if (stage === 'lower' && there) {
          parcels[held].weld.active = false;
          parcels[held].done = true;
          viz.pop('Got it!', parcels[held].body.pos, 'goal');
          sfx('ding');
          held = -1;
          if (++moved === 1) tell('Now the table goes up and down. Move your slice along with it.');
          go('home', goal.x, goal.y, HOME.z);
        } else if (stage === 'home' && there) stage = 'seek';
        end = settled(moved === parcels.length && parcels.every((p) => p.body.pos.x > 0.2));
      },
      progress: () => (moved + end) / (parcels.length + 1),
      live(n) {
        n.H = above();
        n.d = controls.slice.value;
        n.h = n.H - n.d;
        n.lastH = lastH;
        n.lastD = lastD;
      },
      frame() {
        face.mood = moved === parcels.length || held >= 0 ? 'happy' : 'calm';
        const lit = target < 0 ? 0 : tops[target].pixels;
        seen.text = lit > 0 ? `Depth: ${lit} pixels lit` : 'Depth camera';
        foot.z = table.pos.z + 0.01;
        fromLens.set(foot, top);
      },
    };
  },

  *solution(s) {
    s.say('Slide the slice up from the table. The tallest parcel lights up alone.');
    yield s.set('slice', 0.58, 1.2);
    for (let i = 0; i < SPOTS.length; i++) {
      if (i === 1) s.say('The table comes up, so every top gets nearer. The slice goes along.');
      if (i === 3) s.say('Its height never changes: camera to table, minus camera to top.');
      while (s.run.moved() === i) yield s.set('slice', Math.round(100 * s.run.nearest()) / 100, 0.1);
    }
    yield s.wait(1);
  },
});
