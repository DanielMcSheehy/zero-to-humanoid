import { bench, defineChallenge, v } from '@kit';

/**
 * Photos in the order they come: where the subject stands (degrees from upright), and the cameras that may come,
 * each with its mass (kg) and the time from the tap to the flash (s). A light arm could settle sooner, so its flash
 * comes sooner: the damping of one camera is never right for the next.
 */
const PHOTOS = [
  { lens: 'lens_1', at: 50, cameras: [[1, 0.9]] },
  { lens: 'lens_2', at: -50, cameras: [[3.5, 1.5], [3, 1.35], [4, 1.6]] },
  { lens: 'lens_0', at: 50, cameras: [[0.3, 0.6], [0.25, 0.55]] },
] as const;
const FILM = 5; // photos in the camera, for three sharp ones
const START = -50;
const PIVOT = 0.42, ARM = 0.36, FAR = 0.57; // metres: height of the pivot, pivot to camera, pivot to subject
const SPRING = 7.3; // N·m/rad, the pull towards the subject
const SHARP = 3, STILL = 0.2; // degrees off target, rad/s
const DEG = 180 / Math.PI;

const stand = (deg: number, what: string) => {
  const x = FAR * Math.sin(deg / DEG), z = PIVOT + FAR * Math.cos(deg / DEG);
  return `
    <geom type="cylinder" size=".09 .008" pos="${x} 0 ${z - 0.055}" material="wood"/>
    <geom type="cylinder" size=".012 ${(z - 0.063) / 2}" pos="${x} 0 ${(z - 0.063) / 2}" material="graphite"/>
    <geom type="cylinder" size=".1 .01" pos="${x} 0 .01" material="graphite"/>
    <body pos="${x} 0 ${z - 0.047}">${what}</body>`;
};
const duck = `
  <geom type="ellipsoid" size=".05 .035 .032" pos="0 0 .032" material="brass"/>
  <geom type="sphere" size=".027" pos="-.03 0 .078" material="brass"/>
  <geom type="ellipsoid" size=".014 .01 .006" pos="-.06 0 .075" material="rose"/>`;
const plant = `
  <geom type="cylinder" size=".03 .025" pos="0 0 .025" material="rose"/>
  ${[-35, 0, 35].map((a) => `<geom type="ellipsoid" size=".012 .008 .04" pos="${0.045 * Math.sin(a / DEG)} 0 ${0.05 + 0.04 * Math.cos(a / DEG)}" euler="0 ${a} 0" material="mint"/>`).join('')}`;

export default defineChallenge({
  hook: 'This robot arm is on a spring. It swings and swings and swings.',
  goal: 'Take three sharp photos: on target and still at the flash. Your film has five.',
  why: 'Every robot joint needs damping: too little and it shakes, too much and it is slow.',
  hints: ['Damping works against the motion. Without it the spring never comes to rest.', 'Shaking? More damping. Not there in time? Less.', 'About 1.8 for the first camera, 3 for the heavy one, 1 for the light one.'],
  camera: { from: [0, -2.35, 0.95], look: [0, 0, 0.5] },
  mat: { size: [1.8, 1] },
  controls: {
    damping: { type: 'slider', label: 'Damping', min: 0, max: 5, step: 0.1, value: 0.2, unit: 'N·m·s', keys: ['ArrowLeft', 'ArrowRight'] },
    shoot: { type: 'tap', label: 'Next photo', key: 'Space' },
  },
  // A servo that only acts as a spring (no kv), and a damper on the same joint that the player sets.
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      ${stand(-50, plant)}${stand(50, duck)}
      <body name="robot" pos="0 0.09 0">
        <geom type="box" size=".11 .07 .02" pos="0 0 .02" material="graphite"/>
        <geom type="box" size=".08 .05 .09" pos="0 0 .13" material="shell"/>
        <geom type="cylinder" size=".03 .02" pos="0 0 .235" material="graphite"/>
        <geom type="box" size=".05 .045 ${(PIVOT - 0.2) / 2}" pos="0 0 ${(PIVOT + 0.29) / 2}" material="shell"/>
        <geom type="cylinder" size=".045 .03" pos="0 -.05 ${PIVOT}" zaxis="0 1 0" material="iron"/>
      </body>
      <body name="arm" pos="0 0 ${PIVOT}" gravcomp="1">
        <joint name="arm" axis="0 1 0"/>
        <geom type="cylinder" size=".034 .02" zaxis="0 1 0" pos="0 -.02 0" mass=".1" material="steel"/>
        <geom type="capsule" size=".014" fromto="0 -.02 .03 0 -.02 ${ARM - 0.03}" mass=".1" material="steel"/>
        <body name="camera" pos="0 -.02 ${ARM}" gravcomp="1">
          <inertial pos="0 0 0" mass="1" diaginertia=".002 .002 .002"/>
          <geom type="box" size=".055 .035 .035" material="graphite"/>
          <geom type="box" size=".014 .02 .01" pos=".03 0 -.043" material="rose"/>
          <geom name="lens_0" type="cylinder" size=".018 .012" pos="0 0 .045" material="steel"/>
          <geom name="lens_1" type="cylinder" size=".028 .03" pos="0 0 .06" material="steel"/>
          <geom name="lens_2" type="cylinder" size=".045 .045" pos="0 0 .075" material="steel"/>
          <geom name="weight_2" type="box" size=".085 .042 .042" material="iron"/>
        </body>
      </body>
    </worldbody>
    <actuator><position name="spring" joint="arm" kp="${SPRING}"/></actuator>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const arm = sim.joint('arm'), spring = sim.actuator('spring'), camera = sim.body('camera'), robot = sim.body('robot');
    const { damping, shoot } = controls, dof = sim.model.jnt_dofadr[arm.id];
    const face = viz.face(robot, v(0, -0.053, 0.15), 0.066);
    const zone = viz.zone('ball', v(0.095, 0, 0), v(0, 0, 0));
    const speed = viz.arrow('velocity', { scale: 0.12 }), drag = viz.arrow('force', { scale: 0.015 });
    const tag = viz.label('');
    const plot = hud.plot({ label: 'Angle to target', unit: '°', min: -110, max: 110, seconds: 4, lines: [{ label: 'Angle', color: 'signal' }], goal: [-SHARP * 2, SHARP * 2] });
    const timer = hud.gauge({ label: 'Flash in', unit: 's', min: 0, max: 1.6, digits: 1, color: 'electric' });
    const roll = hud.gauge({ label: 'Film left', min: 0, max: FILM, digits: 0, color: 'signal' });
    const cameras = PHOTOS.map(({ cameras: some }) => rng.pick<readonly [kg: number, shutter: number]>(some));
    const lenses = ['lens_0', 'lens_1', 'lens_2', 'weight_2'].map((name) => ({ name, mesh: viz.scene.meshes[sim.geom(name).id]! }));
    const at = v(0, 0, 0), f = v(0, 0, 0), flash = v(0, 0, 0);
    const used = [0, 0, 0]; // the damping of each sharp photo
    let photo = 0, t = 0, from = START / DEG, brakes = 0, crossed = false, missed = 0, turning = 0;
    let [kg, shutter] = cameras[0], film = FILM;
    let phase: 'ready' | 'swing' | 'after' | 'back' = 'ready';

    const aim = (deg: number) => {
      zone.pos.set(FAR * Math.sin(deg / DEG), 0, PIVOT + FAR * Math.cos(deg / DEG));
    };
    const load = () => {
      const { lens, at: deg } = PHOTOS[photo];
      [kg, shutter] = cameras[photo];
      sim.model.body_mass[camera.id] = kg;
      brakes = 1.8 * Math.sqrt(SPRING * (kg * ARM * ARM + 0.01));
      for (const { name, mesh } of lenses) mesh.visible = name === lens || (name === 'weight_2' && lens === 'lens_2');
      tag.text = `${kg} kg`;
      aim(deg);
    };
    arm.pos = spring.ctrl = from;
    load();

    return {
      photo: () => photo,
      ready: () => phase === 'ready',
      step(dt) {
        const over = photo === PHOTOS.length;
        const target = PHOTOS[Math.min(photo, PHOTOS.length - 1)].at / DEG;
        damping.enabled = shoot.enabled = phase === 'ready' && !over;
        // On the way back for another try the robot uses its own good brakes.
        sim.model.dof_damping[dof] = phase === 'back' || over ? brakes : damping.value;
        plot.push((arm.pos - target) * DEG);
        if (over) return;
        t += dt;
        if (phase === 'ready') {
          if (!shoot.value) return;
          phase = 'swing';
          crossed = false;
          t = 0;
          spring.ctrl = target;
          sfx('whoosh', 0.5);
          face.mood = 'calm';
        } else if (phase === 'swing') {
          if ((arm.pos - target) * (from - target) < 0) crossed = true;
          if (t < shutter) return;
          film--;
          const off = (arm.pos - target) * DEG, moving = Math.abs(arm.vel) > STILL;
          const sharp = Math.abs(off) < SHARP && !moving;
          missed = Math.abs(off);
          turning = Math.abs(arm.vel);
          flash.x = camera.pos.x + 0.08 * Math.sin(arm.pos);
          flash.y = -0.06;
          flash.z = camera.pos.z + 0.08 * Math.cos(arm.pos);
          viz.puff(flash, undefined, { count: 8, size: 0.04, spread: 0.5 });
          plot.mark(sharp ? 'goal' : 'danger');
          sfx('tap');
          phase = 'after';
          t = 0;
          if (sharp) {
            viz.pop('Sharp!', zone.pos, 'goal');
            sfx('ding');
            face.mood = 'happy';
            from = target;
            used[photo] = damping.value;
            photo++;
            if (photo === PHOTOS.length) return;
          } else {
            viz.pop('Blurred', zone.pos, 'danger');
            face.mood = 'dizzy';
            if (film < PHOTOS.length - photo) return fail('Not enough film left. Think first: is this camera easy or hard to stop?');
            tell(crossed ? 'Still swinging: too little damping for this much mass.' : 'Too slow: this much damping holds the arm back, and it is still creeping.');
          }
        } else if (phase === 'after') {
          if (t < 1) return;
          phase = 'back';
          t = 0;
          spring.ctrl = from;
          load();
        } else if (Math.abs(arm.pos - from) < 0.01 && Math.abs(arm.vel) < 0.02) {
          phase = 'ready';
        }
      },
      progress: () => photo / PHOTOS.length,
      live(n) {
        const own = phase === 'back' || photo === PHOTOS.length; // the robot's own brakes are not the player's
        n.c = damping.value;
        n.w = own ? 0 : Math.abs(arm.vel);
        n.T = n.c * n.w;
        n.kg = kg;
        n.shutter = shutter;
        n.own = Number(own);
        n.left = PHOTOS.length - photo;
        n.flashed = Number(phase === 'after');
        n.missed = missed;
        n.turning = turning;
        n.heavy = used[1];
        n.light = used[2];
      },
      frame() {
        const { pos, vel } = camera;
        at.x = pos.x;
        at.y = -0.12;
        at.z = pos.z;
        speed.set(at, vel);
        // The force of the damper as felt at the camera: against the motion, and bigger when it is faster.
        const k = -sim.model.dof_damping[dof] / (ARM * ARM);
        f.x = vel.x * k;
        f.z = vel.z * k;
        drag.set(at, f);
        tag.at(pos, -0.13);
        timer.set(phase === 'swing' ? shutter - t : phase === 'ready' ? shutter : 0);
        roll.set(film);
        zone.visible = photo < PHOTOS.length;
      },
    };
  },
  *solution(s) {
    for (const [damping, text] of [
      [0.2, 'Almost no damping: it is still swinging at the flash.'],
      [1.8, 'More damping eats the motion, so it settles in time.'],
      [3, 'A heavy camera: more mass needs more damping.'],
      [3, 'A light one with so much damping only creeps.'],
      [1, 'It needs only a little.'],
    ] as const) {
      s.say(text);
      yield s.set('damping', damping, 0.6);
      yield s.wait(0.6);
      yield s.tap('shoot');
      yield s.wait(1);
      yield s.until(() => s.run.ready() || s.run.photo() === PHOTOS.length);
    }
  },
});
