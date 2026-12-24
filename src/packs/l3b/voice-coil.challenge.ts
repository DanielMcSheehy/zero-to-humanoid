import { BoxGeometry, CircleGeometry, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, TorusGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { draw } from './play-l3b-push.ts';

const AXIS = 0.24, CHIP = -0.6, REST = -0.328; // height of the lens, x of the camera chip, x of the lens without current
const FOCAL = 0.2, RADIUS = 0.12; // the lens, in metres
const BL = 5; // N per ampere: magnet strength times wire length
const SHARP = 0.0025, PHOTOS = 3; // metres that the lens may be off
const LAMP = 0.1; // the lamp on the robot, above the axis

/** Springs in N/mm, and how many mm the lens has to move. Soft and stiff ones, near and far robots: no two photos want the same current. */
const SOFT = { k: 0.25, moves: [-20, -12, 20, 32] }, STIFF = { k: 0.5, moves: [-16, -10, 14, 18] };
interface Photo { k: number; mm: number }
const { clamp } = MathUtils;

/** A number with a real minus sign. */
const num = (value: number, digits = 0) => value.toFixed(digits).replace('-', '\u2212');
/** Where a robot must stand to be sharp with the lens at x. */
const sharpAt = (x: number) => x + 1 / (1 / FOCAL - 1 / (x - CHIP));

/** The photo: a robot made of points. A lens out of focus turns each point into a disc. */
const DOTS: [number, number][] = [];
for (let i = 0; i <= 8; i++) DOTS.push([-0.08 + i * 0.02, 0.05], [-0.08 + i * 0.02, -0.06]);
for (let i = 1; i <= 4; i++) DOTS.push([-0.08, 0.05 - i * 0.022], [0.08, 0.05 - i * 0.022]);
for (const x of [-0.035, 0.035]) DOTS.push([x, 0.022], [x, 0.008]);
for (let i = -2; i <= 2; i++) DOTS.push([i * 0.016, -0.034 + i * i * 0.003]);
DOTS.push([0, 0.067], [0, 0.084], [0, 0.1]);

export default defineChallenge({
  hook: 'Every phone camera has a tiny loudspeaker motor in it.',
  goal: 'Pick the current that moves the lens to its green ring. Three sharp photos.',
  why: 'Voice coils make tiny, quick, exact strokes: camera focus, disk drives, loudspeakers, robot touch.',
  hints: [
    'First the springs: N per mm × mm is the push that you need. Towards the chip: below zero.',
    'Then the coil: each ampere pushes with 5 N.',
    'Move 10 mm against 0.3 N/mm: that takes 3 N, so 3 / 5 = 0.6 A.',
  ],
  simplified: 'Shown about 50 times larger than in a phone. Force = 5 N per ampere, and light follows the thin lens formula.',
  camera: { from: [0, -1.75, 0.75], look: [0, 0, 0.32] },
  mat: { size: [1.55, 0.9] },
  controls: {
    current: { type: 'slider', label: 'Coil current', min: -2, max: 2, value: 0, unit: 'A', step: 0.05, keys: ['ArrowLeft', 'ArrowRight'] },
    shoot: { type: 'tap', label: 'Photo', key: 'Space' },
  },
  mjcf: bench(`<default><geom contype="0" conaffinity="0"/></default><worldbody>
      <geom type="box" size=".2 .09 .012" pos="-.42 0 .012" material="shell"/>
      <geom type="box" size=".006 .1 .1" pos="${CHIP - 0.008} 0 ${AXIS}" material="graphite"/>
      <geom type="box" size=".006 .02 .06" pos="${CHIP - 0.008} 0 .08" material="graphite"/>
      <geom type="cylinder" size=".042 .045" pos="-.485 0 .068" euler="0 90 0" material="graphite"/>
      <geom type="cylinder" size=".02 .05" pos="-.41 0 .068" euler="0 90 0" material="steel"/>
      <geom type="box" size=".006 .06 .04" pos="-.235 0 .06" material="graphite"/>
      <body name="lens" pos="${REST} 0 ${AXIS}"><joint name="lens" type="slide" axis="1 0 0" range="-.045 .045" limited="true" damping="7"/>
        <geom type="cylinder" size="${RADIUS} .005" euler="0 90 0" mass=".05" material="glass"/>
        <geom type="ellipsoid" size=".016 ${RADIUS * 0.96} ${RADIUS * 0.96}" mass=".05" material="glass"/>
        <geom type="box" size=".006 .035 .02" pos="0 0 -.14" mass=".05" material="shell"/>
        ${[0, 1, 2, 3, 4].map((i) => `<geom name="wire_${i}" type="cylinder" size=".031 .0055" pos="${-0.066 + i * 0.0125} 0 -.172" euler="0 90 0" mass=".03" material="brass"/>`).join('')}
        <geom type="box" size=".006 .035 .036" pos="0 0 -.17" mass=".05" material="shell"/>
        <site name="spring_a" pos=".006 -.03 -.172"/><site name="spring_b" pos=".006 .03 -.172"/>
      </body>
      <body name="robot" mocap="true" pos="0.4 0 ${AXIS}">
        <geom type="box" size=".07 .06 .065" pos="0 0 -.08" material="sky"/><geom type="box" size=".055 .055 .045" pos="0 0 .035" material="shell"/>
        <geom type="cylinder" size=".016 .01" pos="0 0 -.012" material="graphite"/><geom type="capsule" size=".005" fromto="0 0 .08 0 0 .1" material="steel"/><geom name="lamp" type="sphere" size=".013" pos="0 0 ${LAMP}" material="rose"/>
        <geom type="cylinder" size=".04 .062" pos="-.04 0 -.2" euler="90 0 0" material="rubber"/><geom type="cylinder" size=".04 .062" pos=".04 0 -.2" euler="90 0 0" material="rubber"/><geom type="box" size=".06 .05 .03" pos="0 0 -.17" material="graphite"/>
      </body>
    </worldbody><actuator><motor name="coil" joint="lens" gear="${BL}" ctrlrange="-2 2"/></actuator>`),
  start({ sim, controls, viz, rng, tell, fail, sfx }) {
    const lens = sim.body('lens'), joint = sim.joint('lens'), coil = sim.actuator('coil'), robot = sim.body('robot');
    // Both springs and both directions come up in the first two photos, in any order.
    const back = rng.next() < 0.5, from = ({ k, moves }: typeof SOFT, down: boolean): Photo => ({ k, mm: rng.pick(moves.filter((mm) => mm < 0 === down)) });
    const two = draw(rng, [from(SOFT, back), from(STIFF, !back)], 2), third = two[1].k === SOFT.k ? STIFF : SOFT;
    const photos: Photo[] = [...two, { k: third.k, mm: rng.pick(third.moves.filter((mm) => two.every((one) => one.mm !== mm))) }];
    const springs = ['spring_a', 'spring_b'].map((name) => ({ site: sim.site(name), soft: viz.spring('steel', { radius: 0.011, turns: 5 }), stiff: viz.spring('signal', { radius: 0.014, turns: 9 }) }));
    const face = viz.face(robot, v(0, -0.058, 0.036), 0.038);
    const rays = [1, 0, -1].map((side) => ({ side, a: viz.line('signal', { width: 0.0022, shadow: false }), b: viz.line('signal', { width: 0.0022, shadow: false }) }));
    const push = viz.arrow('force', { scale: 0.014, unit: 'N', digits: 1 }), stiffness = viz.label('', 'signal'), move = viz.label('', 'goal');
    const ring = viz.add(new Mesh(new TorusGeometry(RADIUS + 0.012, 0.005, 10, 48).rotateY(Math.PI / 2), new MeshBasicMaterial({ color: QUANTITY.goal })));
    const card = viz.add(new Mesh(new BoxGeometry(0.34, 0.008, 0.27), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })));
    card.position.set(0.06, 0.2, 0.6);
    const ink = new MeshBasicMaterial({ color: 0x27304f, transparent: true, depthWrite: false });
    const dots = viz.add(new InstancedMesh(new CircleGeometry(1, 20).rotateX(Math.PI / 2), ink, DOTS.length));
    dots.position.set(0.06, 0.192, 0.585);
    dots.frustumCulled = false;
    const caption = viz.label('Photo'), m = new Matrix4();
    const place = robot.pos.clone(), lamp = v(0, 0, 0), hit = v(0, 0, 0), chip = v(CHIP, 0, 0), at = v(0, 0, 0), force = v(0, 0, 0), post = v(-0.241, 0, 0.068);
    let taken = 0, state: 'ready' | 'run' | 'sharp' | 'lost' = 'ready', t = 0, now = photos[0];
    const best = { I: 0, k: 0, x: 0 }; // the strongest shot, to tell after a win
    place.x = sharpAt(REST + now.mm / 1000);
    robot.place(place);
    return {
      ready: () => state === 'ready' && t > 0.6 && Math.abs(place.x - robot.pos.x) < 1e-3,
      photos: () => taken,
      photo: () => now,
      step(dt) {
        t += dt;
        const on = state === 'run' || state === 'sharp' || state === 'lost';
        coil.ctrl = on ? controls.current.value : 0;
        joint.push(-1000 * now.k * joint.pos);
        const goal = sharpAt(REST + now.mm / 1000);
        place.x += clamp(goal - place.x, -0.5 * dt, 0.5 * dt);
        robot.place(place);
        if (state === 'ready' && controls.shoot.value && t > 0.3 && place.x === goal) {
          state = 'run';
          t = 0;
          controls.current.enabled = controls.shoot.enabled = false;
          sfx('tap');
        } else if (state === 'run' && t > 1.1) {
          const mm = joint.pos * 1000, I = controls.current.value;
          if (Math.abs(mm - now.mm) > SHARP * 1000) {
            state = 'lost';
            fail(`Blurred: ${num(I, 2)} A push with ${num(BL * I, 1)} N. That moved the lens ${num(mm)} mm, not ${num(now.mm)}.`);
            return;
          }
          if (Math.abs(I) > Math.abs(best.I)) Object.assign(best, { I, k: 1000 * now.k, x: joint.pos });
          state = 'sharp';
          t = 0;
          taken++;
          sfx('ding');
          viz.pop('Click!', card.position, 'goal');
        } else if (state === 'sharp' && t > 1.3 && taken < PHOTOS) {
          const before = now.k;
          now = photos[taken];
          state = 'ready';
          t = 0;
          controls.current.enabled = controls.shoot.enabled = true;
          tell(now.k === before ? 'Another robot, the same springs.' : `Another robot, and ${now.k > before ? 'stiffer' : 'softer'} springs in the camera.`);
        }
      },
      progress: () => taken / PHOTOS,
      live(n) {
        n.K = BL;
        n.I = coil.ctrl;
        n.F = n.K * n.I;
        n.k = 1000 * now.k;
        n.best_I = best.I;
        n.best_k = best.k;
        n.best_x = best.x;
      },
      frame() {
        const { x } = lens.pos, out = place.x - x, image = 1 / (1 / FOCAL - 1 / out), behind = x - CHIP;
        lamp.x = place.x;
        lamp.z = AXIS + LAMP;
        const imageZ = AXIS - (LAMP * image) / out; // the picture on the chip is upside down
        for (const { side, a, b } of rays) {
          hit.x = x;
          hit.z = AXIS + side * RADIUS * 0.9;
          chip.z = hit.z + ((imageZ - hit.z) * behind) / image;
          a.set(lamp, hit);
          b.set(hit, chip);
        }
        const r = 0.007 + (3 * RADIUS * Math.abs(image - behind)) / image;
        ink.opacity = clamp((0.007 / r) ** 1.3, 0.05, 1);
        for (let i = 0; i < DOTS.length; i++) dots.setMatrixAt(i, m.makeScale(r, 1, r).setPosition(DOTS[i][0] * 1.15, -i * 1e-5, DOTS[i][1] * 1.15));
        dots.instanceMatrix.needsUpdate = true;
        card.material.color.setHex(state === 'sharp' ? 0xd9f5e5 : 0xffffff);
        for (const { site, soft, stiff } of springs) {
          post.y = site.pos.y;
          soft.visible = now.k === SOFT.k;
          stiff.visible = !soft.visible;
          (soft.visible ? soft : stiff).set(site.pos, post);
        }
        ring.position.set(REST + now.mm / 1000, 0, AXIS);
        move.text = `move ${now.mm > 0 ? '+' : ''}${num(now.mm)} mm`;
        move.at(at.set(REST + now.mm / 1000, 0, AXIS + RADIUS + 0.06));
        stiffness.text = `springs ${now.k} N/mm`;
        stiffness.at(at.set(-0.2, -0.25, 0));
        force.x = coil.force * BL;
        push.set(at.set(x - 0.035, -0.15, 0.09), force);
        const glow = Math.abs(coil.ctrl) / 2;
        for (let i = 0; i < 5; i++) viz.tint(`wire_${i}`, glow > 0.02 ? 0x00a896 : 0xc9a86a, glow * 0.7);
        caption.at(card.position, 0.17);
        caption.text = taken === PHOTOS ? 'All sharp!' : `Photo ${Math.min(PHOTOS, taken + (state === 'sharp' ? 0 : 1))} of ${PHOTOS}`;
        face.mood = state === 'sharp' ? 'happy' : state === 'lost' ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < PHOTOS; i++) {
      yield s.until(() => s.run.ready());
      const { k, mm } = s.run.photo(), F = k * mm;
      s.say(`${k} N/mm × ${num(mm)} mm = ${num(F, 1)} N. At 5 N per ampere that is ${num(F / BL, 1)} A.`);
      yield s.wait(0.8);
      yield s.set('current', F / BL, 0.9);
      yield s.wait(0.6);
      yield s.tap('shoot');
      yield s.until(() => s.run.photos() > i);
    }
  },
});
