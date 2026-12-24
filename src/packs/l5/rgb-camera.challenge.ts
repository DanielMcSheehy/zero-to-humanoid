import { bench, defineChallenge, QOS, v } from '@kit';
import { Eye, geomColors, Monitor, toward } from './l5-vision-eye.ts';

const EYE = { x: 0, y: -0.62, z: 0.13 }; // the camera looks along +y
const BALLS = [
  { name: 'small', r: 0.03, material: 'rose', ink: 0xa63a3f },
  { name: 'medium', r: 0.05, material: 'mint', ink: 0x2f7d5b },
  { name: 'large', r: 0.08, material: 'sky', ink: 0x2f5fa3 },
] as const;
/** What the photo shows, per ball: column from the middle and radius, both in pixels. */
const PHOTOS = [
  [{ x: -30, r: 10 }, { x: 0, r: 10 }, { x: 30, r: 10 }],
  [{ x: 6, r: 13.5 }, { x: -28, r: 8 }, { x: 36, r: 8 }],
] as const;
const X = [-0.5, 0.5] as const, Y = [-0.4, 0.5] as const;

export default defineChallenge({
  hook: 'A camera sees every colour, but it cannot see how far away things are.',
  goal: 'Slide the balls until the picture on the screen fills all three rings. Twice.',
  why: 'One colour camera is cheap and good at telling things apart. To grasp them, a robot must also know the distance.',
  hints: ['Closer to the camera looks bigger. Drag the yellow feet.', 'First photo: small ball near, large ball far, all the same size.', 'Second photo: the smallest ball goes almost up to the lens.'],
  simplified: 'The picture has 108 x 72 pixels and simple light. A real camera has millions of pixels.',
  camera: { from: [-0.3, -1.85, 1.62], look: [0, 0.03, 0.24] },
  mat: { size: [1.4, 1.5] },
  controls: {
    small: { type: 'handle', label: 'Small ball', at: [0.12, 0.42, 0.02], x: X, y: Y, geoms: ['small_foot', 'small_ball', 'small_post'], knob: false },
    medium: { type: 'handle', label: 'Medium ball', at: [0.38, 0.05, 0.02], x: X, y: Y, geoms: ['medium_foot', 'medium_ball', 'medium_post'], knob: false },
    large: { type: 'handle', label: 'Large ball', at: [-0.18, -0.02, 0.02], x: X, y: Y, geoms: ['large_foot', 'large_ball', 'large_post'], knob: false },
  },
  mjcf: ({ small, medium, large }) => bench(`
    <worldbody>
      <body name="camera" pos="${EYE.x} ${EYE.y} ${EYE.z}">
        <geom type="box" size=".045 .03 .032" pos="0 -.045 0" material="shell"/>
        <geom type="cylinder" size=".02 .012" pos="0 -.012 0" euler="90 0 0" material="graphite"/>
        <geom type="cylinder" size=".008 .05" pos="0 -.045 -.08" material="graphite"/>
        <site name="lens" xyaxes="1 0 0 0 0 1"/>
      </body>
      ${BALLS.map(({ name, r, material }) => {
        const { x, y } = { small, medium, large }[name].value;
        return `<body name="${name}">
          <joint name="${name}_x" type="slide" axis="1 0 0" ref="${x}"/><joint name="${name}_y" type="slide" axis="0 1 0" ref="${y}"/>
          <geom name="${name}_foot" type="cylinder" size=".045 .012" pos="${x} ${y} .014" mass=".4" friction="0" material="player"/>
          <geom name="${name}_post" type="cylinder" size=".006 ${(EYE.z - r - 0.02) / 2}" pos="${x} ${y} ${(EYE.z - r + 0.02) / 2}" mass=".02" contype="0" conaffinity="0" material="graphite"/>
          <geom name="${name}_ball" type="sphere" size="${r}" pos="${x} ${y} ${EYE.z}" mass=".05" material="${material}"/>
        </body>`;
      }).join('')}
    </worldbody>
    <actuator>${BALLS.map(({ name }) => ['x', 'y'].map((a) => `<position name="${name}_${a}" joint="${name}_${a}" kp="400" dampratio="1" forcerange="-15 15"/>`).join('')).join('')}</actuator>`),

  start({ sim, controls, viz, ros, sfx, tell, hold }) {
    const eye = new Eye(sim, { width: 108, height: 72, fovy: 40 }), colors = geomColors(sim, 0xa98aa6), lens = sim.site('lens');
    const monitor = new Monitor(viz, eye.width, eye.height, { at: v(0, 0.68, 0.42), width: 1.12 });
    const balls = BALLS.map((ball) => ({
      ...ball, geom: sim.geom(`${ball.name}_ball`), knob: controls[ball.name].value,
      drives: [sim.actuator(`${ball.name}_x`), sim.actuator(`${ball.name}_y`)], at: controls[ball.name].value.clone(),
      ray: viz.line('signal', { width: 0.0025, shadow: false }), far: viz.label(''),
      pixels: 0, column: 0, row: 0, fits: false,
    }));
    const camera = ros.node('/camera');
    const image = camera.publisher('/camera/image_raw', 'sensor_msgs/msg/Image', QOS.sensor);
    Object.assign(image.msg, { width: eye.width, height: eye.height, encoding: 'rgb8', step: 3 * eye.width, data: new Uint8Array(3 * eye.count) });
    image.msg.header.frame_id = 'camera_optical_frame';
    camera.staticTransform('base_link', 'camera_optical_frame', EYE);
    viz.label('What the camera sees').at(v(0, 0.68, 0.86));

    const steady = hold(0.8);
    let round = 0, held = 0, moved = 2; // the ball that the player moved last
    const takePicture = () => {
      eye.look(lens.pos, lens.quat);
      const { data } = image.msg, { width, height, count, geom } = eye;
      for (const ball of balls) ball.pixels = ball.column = ball.row = 0;
      for (let i = 0; i < count; i++) {
        const g = geom[i], light = g < 0 ? 1 : eye.light(i);
        const col = (i % width) + 0.5 - width / 2, row = Math.floor(i / width) + 0.5 - height / 2;
        for (let c = 0; c < 3; c++) data[3 * i + c] = g < 0 ? 0xe6 + 6 * c : colors[3 * g + c] * light;
        let ring = -1;
        for (let b = 0; b < balls.length; b++) {
          const ball = balls[b], photo = PHOTOS[round][b];
          if (g === ball.geom.id) {
            ball.pixels++;
            ball.column += col;
            ball.row += row;
          }
          if (Math.abs(Math.hypot(col - photo.x, row) - photo.r - 0.6) < 0.8) ring = b;
        }
        if (ring >= 0) monitor.setHex(i, balls[ring].fits ? 0x1fae63 : balls[ring].ink);
        else monitor.set(i, data[3 * i], data[3 * i + 1], data[3 * i + 2]);
      }
      monitor.show();
      image.publish();
      for (let b = 0; b < balls.length; b++) {
        const ball = balls[b], photo = PHOTOS[round][b], n = ball.pixels || 1;
        const fits = Math.abs(Math.sqrt(n / Math.PI) - photo.r) < 0.9 && Math.hypot(ball.column / n - photo.x, ball.row / n) < 0.4 * photo.r; // one finger pixel on a phone is 2 picture pixels
        if (fits && !ball.fits) sfx('tap');
        ball.fits = fits;
      }
    };
    camera.timer(1 / 15, takePicture);

    return {
      step(dt) {
        for (let b = 0; b < balls.length; b++) {
          const { drives, at, knob } = balls[b];
          if (at.x !== knob.x || at.y !== knob.y) moved = b;
          drives[0].ctrl = at.x = toward(at.x, knob.x, dt);
          drives[1].ctrl = at.y = toward(at.y, knob.y, dt);
        }
        held = steady(balls.every((b) => b.fits));
        if (held === 1 && round === 0) {
          round = 1;
          held = 0;
          for (const ball of balls) ball.fits = false;
          sfx('ding');
          tell('Same size in the picture, three different distances. Now a new photo.');
        }
      },
      progress: () => (round + held) / PHOTOS.length,
      live(n) {
        const { r, geom } = balls[moved];
        n.f = eye.focal;
        n.W = 2 * r;
        n.d = lens.pos.distanceTo(geom.pos);
        n.w = (n.f * n.W) / n.d;
        n.ring = 2 * PHOTOS[round][moved].r;
        n.near = lens.pos.distanceTo(balls[0].geom.pos);
        n.far = lens.pos.distanceTo(balls[2].geom.pos);
      },
      frame() {
        for (const { geom, ray, far, r } of balls) {
          ray.set(lens.pos, geom.pos);
          far.number(lens.pos.distanceTo(geom.pos), 'm', 2).pos.copy(geom.pos).x += r + 0.19; // beside the ball: above or below it hides others
        }
      },
    };
  },

  *solution(s) {
    s.say('The large ball fills the picture only because it is near. Move it away.');
    yield s.set('large', [0.24, 0.17, 0.02], 1.2);
    s.say('The medium one comes a little closer...');
    yield s.set('medium', [0, -0.125, 0.02], 1.2);
    s.say('...and the small one much closer. Now all look the same size.');
    yield s.set('small', [-0.09, -0.323, 0.02], 1.4);
    yield s.until(() => s.run.progress() >= 0.5);
    s.say('New photo: medium and large go back.');
    yield s.all(s.set('medium', [-0.175, 0, 0.02], 1.4), s.set('large', [0.36, 0.37, 0.02], 1.4));
    s.say('The smallest ball looks biggest right at the lens.');
    yield s.set('small', [0.014, -0.4, 0.02], 1.2);
    yield s.wait(2);
  },
});
