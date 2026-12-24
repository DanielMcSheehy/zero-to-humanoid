import { bench, defineChallenge, QOS, v } from '@kit';
import { Eye, geomColors, Monitor, toward } from './l5-vision-eye.ts';

const EYE = { x: 0, y: -0.62, z: 0.13 }; // the camera looks along +y
const TURN = 12; // degrees from the middle of the picture to each rail
const NEAR = 0.3, FAR = 1.05; // metres from the lens
const WIDTHS = [0.06, 0.08, 0.12, 0.16]; // of the balls, in metres
/** The other ball, its distance, and yours. The first two kinds ask for the same width in the photo, the last for half of it. */
type Case = readonly [width: number, distance: number, yours: number];
const SMALLER: readonly Case[] = [[0.16, 0.8, 0.08], [0.16, 0.96, 0.06], [0.08, 0.65, 0.06], [0.16, 0.7, 0.12], [0.12, 0.85, 0.08]];
const LARGER: readonly Case[] = [[0.08, 0.45, 0.16], [0.06, 0.5, 0.08], [0.08, 0.5, 0.12], [0.12, 0.45, 0.16], [0.06, 0.35, 0.16]];
const HALF: readonly Case[] = [[0.16, 0.5, 0.12], [0.12, 0.6, 0.08], [0.08, 0.45, 0.08], [0.16, 0.7, 0.08], [0.12, 0.5, 0.12]];
const ROUNDS = 3, MISSES = 2; // the third miss ends the attempt
const FITS = 0.07; // the share by which the width in the photo may be off
const SHOW = 2.4; // seconds to look at a photo
const HIDDEN = 3; // geoms of this group are neither drawn nor seen

const sin = Math.sin((TURN * Math.PI) / 180), cos = Math.cos((TURN * Math.PI) / 180);
/** A ball of every width on one foot. The joint counts metres from the lens. Only one of the balls shows at a time. */
const carrier = (name: string, side: number, look: string, foot: string, group: number) => {
  const middle = (NEAR + FAR) / 2, axis = `${side * sin} ${cos} 0`;
  return `
    <geom type="box" size=".005 ${(FAR - NEAR) / 2} .002" pos="${side * sin * middle} ${EYE.y + cos * middle} .003" euler="0 0 ${-side * TURN}" contype="0" conaffinity="0" material="steel"/>
    <body name="${name}" pos="${EYE.x} ${EYE.y} 0" gravcomp="1">
      <joint name="${name}" type="slide" axis="${axis}"/>
      <geom name="${name}_foot" type="cylinder" size=".045 .012" pos="0 0 .017" mass=".4" contype="0" conaffinity="0" group="${group}" material="${foot}"/>
      <geom type="cylinder" size=".006 .04" pos="0 0 .065" mass=".02" contype="0" conaffinity="0" group="${group}" material="graphite"/>
      ${WIDTHS.map((width, i) => `<geom name="${name}_${i}" type="sphere" size="${width / 2}" pos="0 0 ${EYE.z}" mass=".01" contype="0" conaffinity="0" group="${group}" material="${look}"/>`).join('')}
    </body>`;
};
const cm = (metres: number) => `${Math.round(100 * metres)} cm`;

export default defineChallenge({
  hook: 'Trick photos: a small ball can look as big as a large one.',
  goal: 'Fill the ring with the rose ball. Predict its distance, then take the photo.',
  why: 'One colour camera is cheap and good at telling things apart. To grasp them, a robot must also know the distance.',
  hints: ['Twice as far away looks half as wide. Compare the two true widths first.', 'Half as wide as the other ball? Then it fills the ring at half the distance.', 'Distance of yours = distance of the other x your width / its width.'],
  simplified: 'The picture has 108 x 72 pixels and simple light. A real camera has millions of pixels.',
  camera: { from: [-0.3, -1.75, 1.5], look: [0, 0, 0.18] },
  mat: { size: [1.4, 1.5] },
  controls: {
    distance: { type: 'slider', label: 'Distance of your ball', min: NEAR, max: FAR, value: 0.68, step: 0.01, unit: 'm', keys: ['ArrowLeft', 'ArrowRight'] },
    shoot: { type: 'tap', label: 'Take photo', key: 'Space' },
  },
  mjcf: bench(`
    <worldbody>
      <body name="camera" pos="${EYE.x} ${EYE.y} ${EYE.z}">
        <geom type="box" size=".045 .03 .032" pos="0 -.045 0" material="shell"/>
        <geom type="cylinder" size=".02 .012" pos="0 -.012 0" euler="90 0 0" material="graphite"/>
        <geom type="cylinder" size=".008 .05" pos="0 -.045 -.08" material="graphite"/>
        <site name="lens" xyaxes="1 0 0 0 0 1"/>
      </body>
      ${carrier('other', -1, 'sky', 'stone', 1)}${carrier('mine', 1, 'rose', 'player', 2)}
    </worldbody>
    <actuator><position name="mine" joint="mine" kp="400" dampratio="1"/><position name="other" joint="other" kp="400" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, ros, rng, sfx, tell, fail }) {
    const eye = new Eye(sim, { width: 108, height: 72, fovy: 40 }), { width, height, count } = eye;
    const colors = geomColors(sim, 0xa98aa6), lens = sim.site('lens');
    const monitor = new Monitor(viz, width, height, { at: v(0, 0.68, 0.42), width: 1.12 });
    const wanted = viz.label('').at(v(0.2, 0.66, 0.6));
    const face = viz.face(sim.body('camera'), v(0, -0.0755, 0), 0.034);
    const makeSide = (name: 'other' | 'mine') => ({
      joint: sim.joint(name), drive: sim.actuator(name), balls: WIDTHS.map((_, i) => sim.geom(`${name}_${i}`)),
      group: name === 'other' ? 1 : 2, ball: 0, ray: viz.line('signal', { width: 0.0025, shadow: false }), tag: viz.label(''),
    });
    const other = makeSide('other'), mine = makeSide('mine');
    /** Shows the ball of this width and hides the other three, from the eye as well. */
    const use = (side: typeof mine, wide: number) => {
      side.ball = WIDTHS.indexOf(wide);
      side.balls.forEach(({ id }, i) => {
        const shown = i === side.ball;
        sim.model.geom_group[id] = shown ? side.group : HIDDEN;
        viz.scene.meshes[id]!.visible = shown;
      });
    };

    const camera = ros.node('/camera');
    const image = camera.publisher('/camera/image_raw', 'sensor_msgs/msg/Image', QOS.sensor);
    Object.assign(image.msg, { width, height, encoding: 'rgb8', step: 3 * width, data: new Uint8Array(3 * count) });
    image.msg.header.frame_id = 'camera_optical_frame';
    camera.staticTransform('base_link', 'camera_optical_frame', EYE);

    const rounds = rng.next() < 0.5 ? [SMALLER, LARGER, HALF] : [LARGER, SMALLER, HALF];
    const first = rounds.map((kind) => rng.int(kind.length)); // where each kind starts, so that no pair of balls comes twice
    const ALONE = [1, 1, 0, 0, 0, 0], BOTH = [1, 1, 1, 0, 0, 0]; // geom groups in the photo
    let round = 0, misses = 0, now: Case = rounds[0][first[0]], phase: 'aim' | 'flash' | 'look' = 'aim', left = 0, hit = false;
    let theirs = 0, ours = 0, at = controls.distance.value;
    const share = () => (round === ROUNDS - 1 ? 0.5 : 1);

    /** Takes a photo, draws the ring that your ball should fill, and returns the width of a ball in pixels. */
    const photograph = (groups: number[], ball: number, ring: number): number => {
      eye.look(lens.pos, lens.quat, groups);
      const { data } = image.msg, { geom } = eye, column = eye.focal * (sin / cos), color = ring === 0 ? 0 : groups === ALONE ? 0xffffff : hit ? 0x1fae63 : 0xd81f45;
      let pixels = 0;
      for (let i = 0; i < count; i++) {
        const g = geom[i], light = g < 0 ? 1 : eye.light(i);
        for (let c = 0; c < 3; c++) data[3 * i + c] = g < 0 ? 0xe6 + 6 * c : colors[3 * g + c] * light;
        if (g === ball) pixels++;
        const off = Math.hypot((i % width) + 0.5 - width / 2 - column, Math.floor(i / width) + 0.5 - height / 2) - ring / 2 - 0.7;
        if (ring > 0 && Math.abs(off) < 0.75) monitor.setHex(i, color);
        else monitor.set(i, data[3 * i], data[3 * i + 1], data[3 * i + 2]);
      }
      monitor.show();
      image.publish();
      return 2 * Math.sqrt(pixels / Math.PI);
    };
    const aim = () => {
      const kind = rounds[round];
      now = kind[(first[round] + misses) % kind.length];
      phase = 'aim';
      use(other, now[0]);
      use(mine, now[2]);
      other.joint.pos = other.drive.ctrl = now[1];
      other.joint.vel = 0;
      sim.forward();
      theirs = photograph(ALONE, other.balls[other.ball].id, 0);
      photograph(ALONE, -1, theirs * share());
      wanted.text = share() === 1 ? 'just as wide' : 'half as wide';
      face.mood = 'calm';
    };
    mine.joint.pos = mine.drive.ctrl = at;
    aim();

    const develop = () => {
      const id = mine.balls[mine.ball].id, need = theirs * share();
      eye.look(lens.pos, lens.quat, BOTH);
      let pixels = 0;
      for (let i = 0; i < count; i++) if (eye.geom[i] === id) pixels++;
      ours = 2 * Math.sqrt(pixels / Math.PI);
      hit = Math.abs(ours / need - 1) < FITS;
      photograph(BOTH, id, need);
      phase = 'look';
      left = SHOW;
      face.mood = hit ? 'happy' : 'dizzy';
      sfx(hit ? 'ding' : 'thud');
      if (hit) {
        viz.pop('It fits!', mine.balls[mine.ball].pos, 'goal');
        if (round < ROUNDS - 1) tell(`${cm(now[2])} at ${at.toFixed(2)} m looks like ${cm(now[0])} at ${now[1].toFixed(2)} m.`);
        return;
      }
      const why = `Too ${ours > need ? 'big' : 'small'}: ${ours.toFixed(0)} pixels wide, the ring has ${need.toFixed(0)}.`;
      if (++misses > MISSES) fail(`${why} Distance shrinks a ball, true width makes it grow.`);
      else tell(`${why} Here come two other balls.`);
    };

    return {
      round: () => round,
      /** Where your ball belongs. */
      answer: () => (now[1] * now[2]) / now[0] / share(),
      ready: () => phase === 'aim' && round < ROUNDS,
      step(dt) {
        const free = phase === 'aim' && round < ROUNDS;
        controls.distance.enabled = controls.shoot.enabled = free;
        if (free) mine.drive.ctrl = at = toward(at, controls.distance.value, 1.2 * dt);
        if (free && controls.shoot.value && at === controls.distance.value && Math.abs(mine.joint.pos - at) < 0.004) {
          phase = 'flash';
          left = 0.2;
          sfx('pop');
          for (let i = 0; i < count; i++) monitor.set(i, 255, 255, 255);
          monitor.show();
        } else if (phase === 'flash' && (left -= dt) <= 0) develop();
        else if (phase === 'look' && misses <= MISSES && round < ROUNDS && (left -= dt) <= 0) {
          if (hit) round++;
          if (round < ROUNDS) aim();
        }
      },
      progress: () => round / ROUNDS,
      live(n) {
        n.f = eye.focal;
        n.W = now[0];
        n.d = now[1];
        n.w = (n.f * n.W) / n.d;
        n.ring = theirs * share();
        n.mine = now[2];
        n.at = at;
        n.pixels = ours;
      },
      frame() {
        for (const side of [other, mine]) {
          const { pos } = side.balls[side.ball], wide = WIDTHS[side.ball];
          side.ray.set(lens.pos, pos);
          side.tag.text = `${cm(wide)} wide, ${side.joint.pos.toFixed(2)} m`;
          side.tag.pos.copy(pos).z += wide / 2 + 0.05;
        }
      },
    };
  },

  *solution(s) {
    const words = ['Compare the true widths first: that is how the distances must compare.', 'New balls, the same thought: wider means further away.', 'Half as wide in the photo: twice as far as for the same width.'];
    for (let i = 0; i < ROUNDS; i++) {
      s.say(words[i]);
      yield s.wait(1);
      yield s.set('distance', Math.round(100 * s.run.answer()) / 100, 1.2);
      yield s.wait(0.6);
      yield s.tap('shoot');
      yield s.until(() => s.run.round() > i);
      if (i < ROUNDS - 1) yield s.until(() => s.run.ready());
    }
  },
});
