import { BoxGeometry, CircleGeometry, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';

const AXIS = 0.24, CHIP = -0.6, REST = -0.328; // height of the lens, x of the camera chip, x of the lens without current
const FOCAL = 0.2, RADIUS = 0.12; // the lens, in metres
const FAR = 0.62, NEAR = 0.3, CLOSE = 0.33; // x of the robot: far, near, and as near as it walks in the film
const BL = 5; // N per ampere: magnet strength times wire length
const SHARP = 0.0025, LOOSE = 0.0045; // metres that the lens may be off, and for the robot that walks
const WALK = 24, FILM = 10; // seconds: once near and back, and of sharp film
const SOFT = 270, STIFF = 450; // N/m, one pair of springs, and with the second pair clipped on
const LAMP = 0.1; // the lamp on the robot, above the axis
const { clamp } = MathUtils;

/** Where the lens must be to give a sharp picture of something at x. */
const best = (x: number) => { const d = x - CHIP; return CHIP + (d - Math.sqrt(d * d - 4 * FOCAL * d)) / 2; };

/** The photo: a robot made of points. A lens out of focus turns each point into a disc. */
const DOTS: [number, number][] = [];
for (let i = 0; i <= 8; i++) DOTS.push([-0.08 + i * 0.02, 0.05], [-0.08 + i * 0.02, -0.06]);
for (let i = 1; i <= 4; i++) DOTS.push([-0.08, 0.05 - i * 0.022], [0.08, 0.05 - i * 0.022]);
for (const x of [-0.035, 0.035]) DOTS.push([x, 0.022], [x, 0.008]);
for (let i = -2; i <= 2; i++) DOTS.push([i * 0.016, -0.034 + i * i * 0.003]);
DOTS.push([0, 0.067], [0, 0.084], [0, 0.1]);

export default defineChallenge({
  hook: 'Every phone camera has a tiny loudspeaker motor in it.',
  goal: 'Move the lens until the picture is sharp. Take two photos, then a film.',
  why: 'Voice coils make tiny, quick, exact strokes: camera focus, disk drives, loudspeakers, robot touch.',
  hints: [
    'More current pushes harder, so the lens moves further against its springs.',
    'A current below zero pulls. A far robot needs the lens close to the chip.',
    'When the second pair of springs clips on, the same place needs more current.',
  ],
  simplified: 'Shown about 50 times larger than in a phone. Force = 5 N per ampere, and light follows the thin lens formula.',
  camera: { from: [0, -1.75, 0.75], look: [0, 0, 0.32] },
  mat: { size: [1.55, 0.9] },
  controls: {
    current: { type: 'slider', label: 'Coil current', min: -2, max: 2, value: 0, unit: 'A', step: 0.04, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`<default><geom contype="0" conaffinity="0"/></default><worldbody>
    <geom type="box" size=".2 .09 .012" pos="-.42 0 .012" material="shell"/>
    <geom type="box" size=".006 .1 .1" pos="${CHIP - 0.008} 0 ${AXIS}" material="graphite"/>
    <geom type="box" size=".006 .02 .06" pos="${CHIP - 0.008} 0 .08" material="graphite"/>
    <geom type="cylinder" size=".042 .045" pos="-.485 0 .068" euler="0 90 0" material="graphite"/>
    <geom type="cylinder" size=".02 .05" pos="-.41 0 .068" euler="0 90 0" material="steel"/>
    <geom type="box" size=".006 .06 .04" pos="-.235 0 .06" material="graphite"/>
    <body name="lens" pos="${REST} 0 ${AXIS}">
      <joint name="lens" type="slide" axis="1 0 0" range="-.04 .04" limited="true" damping="10"/>
      <geom type="cylinder" size="${RADIUS} .005" euler="0 90 0" mass=".05" material="glass"/>
      <geom type="ellipsoid" size=".016 ${RADIUS * 0.96} ${RADIUS * 0.96}" mass=".05" material="glass"/>
      <geom type="box" size=".006 .035 .02" pos="0 0 -.14" mass=".05" material="shell"/>
      ${[0, 1, 2, 3, 4].map((i) => `<geom name="wire_${i}" type="cylinder" size=".031 .0055" pos="${-0.066 + i * 0.0125} 0 -.172" euler="0 90 0" mass=".03" material="brass"/>`).join('')}
      <geom type="box" size=".006 .035 .036" pos="0 0 -.17" mass=".05" material="shell"/>
      <site name="spring_a" pos=".006 -.03 -.172"/><site name="spring_b" pos=".006 .03 -.172"/>
    </body>
    <body name="robot" mocap="true" pos="${FAR} 0 ${AXIS}">
      <geom type="box" size=".07 .06 .065" pos="0 0 -.08" material="sky"/><geom type="box" size=".055 .055 .045" pos="0 0 .035" material="shell"/>
      <geom type="cylinder" size=".016 .01" pos="0 0 -.012" material="graphite"/>
      <geom type="capsule" size=".005" fromto="0 0 .08 0 0 .1" material="steel"/><geom name="lamp" type="sphere" size=".013" pos="0 0 ${LAMP}" material="rose"/>
      <geom type="cylinder" size=".04 .062" pos="-.04 0 -.2" euler="90 0 0" material="rubber"/><geom type="cylinder" size=".04 .062" pos=".04 0 -.2" euler="90 0 0" material="rubber"/>
      <geom type="box" size=".06 .05 .03" pos="0 0 -.17" material="graphite"/>
    </body>
  </worldbody>
  <actuator><motor name="coil" joint="lens" gear="${BL}" ctrlrange="-2 2"/></actuator>`),

  start({ sim, controls, viz, tell, sfx, hold }) {
    const lens = sim.body('lens'), joint = sim.joint('lens'), coil = sim.actuator('coil'), robot = sim.body('robot');
    const springs = ['spring_a', 'spring_b'].map((name) => ({ site: sim.site(name), line: viz.spring('steel', { radius: 0.011, turns: 5 }) }));
    const face = viz.face(robot, v(0, -0.058, 0.036), 0.038);
    const rays = [1, 0, -1].map((side) => ({ side, a: viz.line('signal', { width: 0.0022, shadow: false }), b: viz.line('signal', { width: 0.0022, shadow: false }) }));
    const push = viz.arrow('force', { scale: 0.014, unit: 'N' });
    const extra = springs.map(() => viz.spring('signal', { radius: 0.017, turns: 8 })), stiffness = viz.label('', 'signal');

    const card = viz.add(new Mesh(new BoxGeometry(0.34, 0.008, 0.27), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })));
    card.position.set(0.06, 0.2, 0.6);
    const ink = new MeshBasicMaterial({ color: 0x27304f, transparent: true, depthWrite: false });
    const dots = viz.add(new InstancedMesh(new CircleGeometry(1, 20).rotateX(Math.PI / 2), ink, DOTS.length));
    dots.position.set(0.06, 0.192, 0.585);
    dots.frustumCulled = false;
    const caption = viz.label('Photo'), m = new Matrix4();

    const place = robot.pos.clone(), lamp = v(0, 0, 0), hit = v(0, 0, 0), chip = v(CHIP, 0, 0), arrowAt = v(0, -0.15, 0.03), force = v(0, 0, 0), under = v(0, 0, 0), post = v(-0.241, 0, 0.068);
    const shot = hold(0.8);
    const shots = [0, 0, 0]; // amperes at each click
    const film = [0, 0]; // share that is done: with the soft springs, and with the stiff ones. Each makes half of it
    let photos = 0, off = 1, walk = 0, sharp = false, stiff = false, k = SOFT, most = 0;
    return {
      photos: () => photos,
      robotX: () => place.x,
      stiffness: () => k,
      step(dt) {
        coil.ctrl = controls.current.value;
        // In the film, a second pair of springs clips on whenever the lens is far from its rest, where it matters most.
        const now = photos === 2 && walk > 1.5 && Math.abs(Math.cos((walk * 2 * Math.PI) / WALK)) > 0.65;
        if (now !== stiff) {
          stiff = now;
          sfx('tap');
          tell(stiff ? 'Click: a second pair of springs. The coil must push harder.' : 'Click: the second pair is off again.');
        }
        k += clamp((stiff ? STIFF : SOFT) - k, -900 * dt, 900 * dt);
        joint.push(-k * joint.pos);
        if (stiff && sharp) most = Math.max(most, Math.abs(coil.ctrl));
        if (photos === 2) walk += dt;
        const goal = photos === 0 ? FAR : photos === 1 ? NEAR : (FAR + CLOSE) / 2 - ((FAR - CLOSE) / 2) * Math.cos((walk * 2 * Math.PI) / WALK);
        place.x += clamp(goal - place.x, -0.3 * dt, 0.3 * dt);
        robot.place(place);
        off = lens.pos.x - best(place.x);
        sharp = photos === 2 ? Math.abs(off) < LOOSE : Math.abs(off) < SHARP && place.x === goal && Math.abs(joint.vel) < 0.02;
      },
      progress() {
        if (photos === 3) return 1;
        const last = photos === 2, still = shot(sharp && !last);
        // The last photo slowly fades while it is blurred. The robot walks and the springs change, so a parked lens never gets it.
        const part = stiff ? 1 : 0;
        if (last) film[part] = clamp(film[part] + ((sharp ? 1 : -0.3) * sim.dt) / FILM, 0, 0.5);
        const full = last ? film[0] + film[1] : still;
        if (full === 1) {
          shots[photos++] = coil.ctrl;
          sfx('ding');
          viz.pop('Click!', card.position, 'goal');
          if (photos === 1) tell('Now it comes closer. The lens must move away from the chip.');
          if (photos === 2) tell('Now a film: it walks. Keep it sharp until the film is done.');
          return photos / 3;
        }
        return (photos + full) / 3;
      },
      live(n) {
        n.K = BL;
        n.I = coil.ctrl;
        n.F = n.K * n.I;
        n.x = joint.pos;
        n.far = shots[0];
        n.near = shots[1];
        n.k = k;
        n.most = most;
      },
      frame() {
        const { x } = lens.pos, out = place.x - x, image = 1 / (1 / FOCAL - 1 / out), back = x - CHIP;
        lamp.x = place.x;
        lamp.z = AXIS + LAMP;
        const imageZ = AXIS - (LAMP * image) / out; // the picture on the chip is upside down
        for (const { side, a, b } of rays) {
          hit.x = x;
          hit.z = AXIS + side * RADIUS * 0.9;
          chip.z = hit.z + ((imageZ - hit.z) * back) / image;
          a.set(lamp, hit);
          b.set(hit, chip);
        }
        const spread = (RADIUS * Math.abs(image - back)) / image, r = 0.007 + 3 * spread;
        ink.opacity = clamp((0.007 / r) ** 1.3, 0.05, 1);
        for (let i = 0; i < DOTS.length; i++) dots.setMatrixAt(i, m.makeScale(r, 1, r).setPosition(DOTS[i][0] * 1.15, -i * 1e-5, DOTS[i][1] * 1.15));
        dots.instanceMatrix.needsUpdate = true;
        card.material.color.setHex(sharp ? 0xd9f5e5 : 0xffffff);
        for (const { site, line } of springs) {
          post.y = site.pos.y;
          line.set(site.pos, post);
        }
        force.x = coil.force * BL;
        arrowAt.x = x - 0.035;
        push.set(arrowAt, force);
        const glow = Math.abs(controls.current.value) / 2;
        for (let i = 0; i < 5; i++) viz.tint(`wire_${i}`, glow > 0.02 ? 0x00a896 : 0xc9a86a, glow * 0.7);
        caption.at(card.position, 0.17);
        caption.text = photos === 3 ? 'All sharp!' : photos === 2 ? `Film: ${Math.round((film[0] + film[1]) * 100)} %` : `Photo ${photos + 1} of 2`;
        springs.forEach(({ site }, i) => {
          post.y = site.pos.y;
          extra[i].visible = stiff;
          if (stiff) extra[i].set(site.pos, post);
        });
        stiffness.number(k / 1000, 'N/mm', 2).at(under.set(-0.27, -0.25, 0));
        face.mood = photos === 3 || sharp ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const need = (x: number) => ((best(x) - REST) * s.run.stiffness()) / BL;
    s.say('A far robot: a small current backwards pulls the lens to the chip.');
    yield s.set('current', -0.6, 0.8);
    yield s.wait(0.6);
    yield s.set('current', need(FAR), 0.8);
    yield s.until(() => s.run.photos() === 1);
    s.say('A close robot: reverse the current, and the lens moves out.');
    yield s.set('current', need(NEAR), 1.2);
    yield s.until(() => s.run.photos() === 2);
    s.say('It walks. When stiffer springs clip on, the same place needs more current.');
    while (s.run.photos() < 3) yield s.set('current', need(s.run.robotX()), 0.03);
  },
});
