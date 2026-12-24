import { InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { Dots, bell } from './l2-estimate-parts.ts';

/** What the weather does to the two sources: the spread of each in metres. */
const WEATHER = {
  storm: { wheels: 0.06, gps: 0.24, ice: false, say: 'Storm: the GPS jumps about. The wheels grip well.', soaked: 'Soaked! In the storm the GPS was good to 24 cm only. It earns a small step.' },
  ice: { wheels: 0.24, gps: 0.06, ice: true, say: 'Ice: the wheels slip and miscount. The GPS is clear.', soaked: 'Soaked! The wheels slipped on the ice, so their count was far off. The GPS knew better.' },
  mud: { wheels: 0.18, gps: 0.18, ice: false, say: 'Mud and clouds: the wheels slip a bit, and the GPS jumps a bit.', soaked: 'Soaked! Both hills were equally wide, so neither of them was right alone.' },
} as const;
type Weather = keyof typeof WEATHER;
const DRIVE = 2.4, LAND = 0.5, AIM = 4, RAIN = 1.4, CLEAR = 0.9; // seconds of each part of a round
const LIVES = 2, SOAKED = 4; // soakings that end the game, drops that soak
const WHEEL = 0.045, GRIP = 1, SLIP = 0.05;
const DROPS = 54, CLOUD = 1.15; // raindrops, and the height they fall from
const ROOF = 0.52, HALF = 0.185, FRONT = -0.22, ROAD = 0.02;
const FOG = 40, KNOWN = 0.02; // puffs, and the spread in metres after the friend has seen the rover

const wheel = (name: string, x: number) => `<body name="${name}" pos="${x} 0 0"><joint name="${name}" axis="0 1 0" armature=".0004" damping=".0005"/>
  ${[-0.05, 0.05].map((y) => `<geom type="cylinder" size="${WHEEL} .01" euler="90 0 0" pos="0 ${y} 0" mass=".05" material="rubber" priority="1" condim="3" class="road"/>
  <geom type="box" size=".034 .0112 .006" pos="0 ${y} 0" mass="0" material="steel" contype="0" conaffinity="0"/>`).join('')}</body>`;
const smooth = (k: number) => k * k * (3 - 2 * k);
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

export default defineChallenge({
  hook: 'Your friend is lost in the fog. Two reports, and both are wrong.',
  goal: 'Drag the umbrella to where the rover must be, before the rain. Five times.',
  why: 'A Kalman filter does this by itself: it trusts each source by how noisy it is right now.',
  hints: ['A narrow, tall hill is sure of itself. A flat, wide one is only guessing.', 'Start at the wheel count and step towards the GPS: far only if the GPS hill is narrower.', 'Storm: stay by the wheels. Ice: go to the GPS. Two equal hills: halfway.'],
  simplified: 'You choose the step; a real filter computes it. The two errors are made to fit the hills, one to each side of the rover.',
  camera: { from: [0, -2.15, 0.85], look: [0, 0, 0.4] },
  mat: { size: [1.9, 0.9] },
  controls: { guess: { type: 'handle', label: 'Umbrella', at: [-0.3, 0, ROOF + 0.07], x: [-0.9, 0.9], geoms: ['shade_l', 'shade_r'] } },
  // Drops touch the road, the rover and the umbrella, but not each other.
  mjcf: bench(`<default><geom conaffinity="3"/>
    <default class="road"><geom friction="${GRIP}"/></default>
    <default class="drop"><geom type="sphere" size=".009" mass=".0005" contype="2" conaffinity="0" condim="1" priority="2" solref=".004 1" material="sky"/></default></default>
  <worldbody>
    <geom name="road" type="box" size=".95 .26 .008" pos="0 0 .008" material="stone"/>
    <body name="rover" pos="-.3 0 ${0.016 + WHEEL}"><joint name="rover" type="slide" axis="1 0 0"/><joint type="slide" axis="0 0 1"/><joint type="hinge" axis="0 1 0"/>
      <geom type="box" size=".08 .036 .028" pos="0 0 .025" mass=".9" material="shell"/><geom type="box" size=".045 .034 .032" pos="0 0 .083" mass=".1" material="sky"/>
      ${wheel('back', -0.055)}${wheel('front', 0.055)}</body>
    <body name="friend" pos="-.3 .38 0"><joint name="friend" type="slide" axis="1 0 0" damping="4"/>
      <geom type="box" size=".07 .06 .05" pos="0 0 .07" mass="1" material="graphite"/><geom type="box" size=".055 .045 .05" pos="0 0 .17" mass=".4" material="shell"/>
      <geom type="capsule" size=".009" fromto="0 .02 .2 0 .02 ${ROOF + 0.06}" mass=".05" material="steel"/><geom type="capsule" size=".009" fromto="0 .02 ${ROOF + 0.06} 0 -.38 ${ROOF + 0.06}" mass=".05" material="steel"/>
      ${[-1, 1].map((s) => `<geom name="shade_${s < 0 ? 'l' : 'r'}" type="box" size="${HALF / 2 + 0.004} .11 .008" pos="${(s * HALF) / 2} -.38 ${ROOF + 0.025}" euler="0 ${s * 14} 0" mass=".03" material="player" condim="1"/>`).join('')}</body>
    ${Array.from({ length: DROPS }, (_, i) => `<body name="drop_${i}" pos="${-0.95 + (1.9 * i) / DROPS} 0 ${CLOUD}"><freejoint/><geom class="drop"/></body>`).join('')}
  </worldbody>
  <actuator><velocity name="back" joint="back" kv=".12" forcerange="-.35 .35"/><velocity name="front" joint="front" kv=".12" forcerange="-.35 .35"/>
    <position name="friend" joint="friend" kp="1500" dampratio="1" forcerange="-60 60"/></actuator>`),

  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const rover = sim.body('rover'), friend = sim.body('friend'), umbrella = sim.actuator('friend'), motors = [sim.actuator('back'), sim.actuator('front')];
    const roverFace = viz.face(rover, v(0, -0.036, 0.083), 0.036), friendFace = viz.face(friend, v(0, -0.047, 0.17), 0.042);
    const drops = Array.from({ length: DROPS }, (_, i) => sim.body(`drop_${i}`)), first = drops[0].id;
    const body = viz.scene.geomsOf(rover.id).map((id) => viz.scene.meshes[id]!);
    const countdown = hud.gauge({ label: 'Rain in', unit: 's', min: 0, max: AIM, color: 'signal', digits: 1 });
    const wet = hud.gauge({ label: 'Soaked', unit: `of ${LIVES}`, min: 0, max: LIVES, color: 'danger', digits: 0 });
    const hills = { wheels: viz.add(bell('velocity', 0.6)), gps: viz.add(bell('signal', 0.6)) }, dot = viz.add(new Dots(1, 0.02, 'signal'));
    const tags = { wheels: viz.label('', 'velocity'), gps: viz.label('', 'signal'), guess: viz.label('best guess', 'goal') };
    const pin = viz.line('goal', { width: 0.007 });
    hills.wheels.position.set(0, FRONT, ROAD);
    hills.gps.position.set(0, FRONT - 0.004, ROAD);

    const fog = viz.add(new InstancedMesh(new SphereGeometry(1, 14, 10), new MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.2 }), FOG));
    fog.frustumCulled = false;
    const puffs = Array.from({ length: FOG }, (_, i) => ({ x: -0.9 + (1.8 * i) / (FOG - 1), y: -0.06 + 0.12 * ((i * 0.618) % 1), z: i % 2 ? 0.17 : 0.08, r: 0.085 + 0.02 * ((i * 0.37) % 1) }));
    const matrix = new Matrix4(), at = new Vector3(), low = new Vector3();

    // The first storm shows how it works. After that nobody knows what comes.
    const rest: Weather[] = ['ice', 'mud', rng.pick(['ice', 'storm']), 'mud'];
    for (let i = rest.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    const plan: Weather[] = ['storm', ...rest];
    const trusted = { storm: [0, 0], ice: [0, 0], mud: [0, 0] }; // sum of the trust, and rounds, for the lesson
    const hand = controls.guess.value; // the engine keeps the player's place here; between rounds it rolls along
    let turn = 0, soaked = 0, hits = 0, clock = 0, part: 'drive' | 'aim' | 'rain' | 'clear' = 'drive', thick = 1, drawn = -1, announced = false;
    let kind: Weather = plan[0], from = rover.pos.x, to = 0, guess = from, prediction = from, reading = from, wheelsOff = 0, gpsOff = 0, spread = KNOWN;

    const again = (drop: typeof rover) => drop.place(at.set(rng.range(-0.95, 0.95), rng.range(-0.03, 0.03), CLOUD + rng.range(0, 0.08)));
    /** One leg through the fog. The errors are as big as their spread says, and lie on two sides of the truth. */
    const leave = () => {
      kind = plan[Math.min(turn, plan.length - 1)];
      const { wheels, gps, ice } = WEATHER[kind];
      from = rover.pos.x;
      to = from > 0 ? rng.range(-0.36, -0.1) : rng.range(0.1, 0.36);
      const side = ice ? Math.sign(to - from) : rng.pick([-1, 1]); // slipping wheels always count too far
      const gap = rng.range(0.5, 0.56), share = wheels ** 2 / (wheels ** 2 + gps ** 2) + rng.range(-0.03, 0.03);
      wheelsOff = side * gap * Math.max(0, share);
      gpsOff = -side * gap * (1 - Math.max(0, share));
      for (let i = 0; i < sim.model.geom_bodyid.length; i++) if (sim.model.geom_type[i] === 5) sim.model.geom_friction[3 * i] = ice ? SLIP : GRIP;
      viz.tint('road', { storm: 0x7d8496, ice: 0xbfe6f7, mud: 0x8a6f58 }[kind], ice ? 0.35 : 0);
      part = 'drive';
      clock = hits = 0;
      announced = false;
      controls.guess.enabled = false;
    };
    leave();
    for (const mesh of body) mesh.visible = false;

    return {
      turn: () => turn,
      aiming: () => part === 'aim',
      /** What a filter would see: the two reports and their spreads, never the truth. */
      reports: () => ({ prediction, reading, wheels: spread, gps: WEATHER[kind].gps }),
      step(dt) {
        const { wheels, say } = WEATHER[kind];
        if (!announced) {
          announced = true;
          tell(say);
          sfx('whoosh', 0.6);
        }
        clock += dt;
        const way = part === 'drive' ? smooth(Math.min(1, clock / DRIVE)) : 1, goal = from + (to - from) * way;
        for (const motor of motors) motor.ctrl = clamp(12 * (goal - rover.pos.x), -1.5, 1.5) / WHEEL;

        if (part === 'drive') {
          // Predict: the guess rolls along with the wheel count, and gets less sure with every turn of the wheels.
          prediction = rover.pos.x + wheelsOff * way;
          spread = KNOWN + (wheels - KNOWN) * way;
          guess += clamp(prediction - guess, -1.2 * dt, 1.2 * dt);
          hand.x = guess;
          if (clock > DRIVE + 0.3) {
            part = 'aim';
            clock = 0;
            reading = rover.pos.x + gpsOff;
            controls.guess.enabled = true;
            sfx('tap');
          }
        } else if (part === 'aim') {
          // Correct: the player decides how far to go from the prediction towards the GPS.
          guess = clamp(hand.x, Math.min(prediction, reading), Math.max(prediction, reading));
          if (clock > LAND + AIM) {
            part = 'rain';
            clock = 0;
            controls.guess.enabled = false;
            hand.x = guess;
            trusted[kind][0] += (guess - prediction) / (reading - prediction);
            trusted[kind][1]++;
            sfx('whoosh');
          }
        } else if (part === 'rain' && clock > RAIN) {
          part = 'clear';
          clock = 0;
          if (hits < SOAKED) {
            turn++;
            viz.pop('Dry!', rover.pos, 'goal');
            sfx('ding');
          } else {
            soaked++;
            sfx('thud');
            if (soaked >= LIVES) fail(WEATHER[kind].soaked);
            else tell(WEATHER[kind].soaked);
          }
        } else if (part === 'clear' && clock > (hits < SOAKED ? CLEAR : CLEAR + 1.8) && turn < plan.length) leave();
        umbrella.ctrl = guess + 0.3; // the joint starts at x = -0.3

        const raining = part === 'rain', { contacts } = sim;
        for (let i = 0; i < contacts.length; i++) {
          const a = sim.model.geom_bodyid[contacts[i].geom1], b = sim.model.geom_bodyid[contacts[i].geom2], drop = a >= first ? a : b >= first ? b : -1;
          if (drop < 0) continue;
          const other = drop === a ? b : a;
          if (other === friend.id) continue;
          if (other !== 0) {
            hits++;
            sfx('tap', 0.4);
          }
          again(drops[drop - first]);
        }
        for (let i = 0; i < DROPS; i++) {
          if (drops[i].pos.z < 0) again(drops[i]);
          else if (!raining && drops[i].pos.z > CLOUD - 0.04) drops[i].place(at.copy(drops[i].pos)); // waits in the cloud
        }
        const hidden = part === 'drive' || part === 'aim';
        thick = clamp(thick + (hidden ? 2.5 : -4) * dt, 0, 1);
      },
      live(n) {
        n.gap = part === 'drive' ? 0 : reading - prediction;
        n.fix = part === 'drive' ? 0 : guess - prediction;
        n.K = n.gap === 0 ? 0 : n.fix / n.gap;
        n.storm = trusted.storm[1] ? trusted.storm[0] / trusted.storm[1] : 0;
        n.ice = trusted.ice[1] ? trusted.ice[0] / trusted.ice[1] : 0;
        n.wheels = spread;
        n.gps = WEATHER[kind].gps;
      },
      progress: () => turn / plan.length,
      frame() {
        const fixed = part !== 'drive', fall = fixed && part === 'aim' ? Math.min(1, clock / LAND) : 1, { gps } = WEATHER[kind];
        const height = 0.018; // both hills hold the same amount of belief, so a narrow one is tall
        hills.wheels.position.x = prediction;
        hills.wheels.scale.set(spread, 1, height / Math.max(spread, 0.055));
        hills.gps.visible = tags.gps.visible = fixed && fall === 1;
        hills.gps.position.x = reading;
        hills.gps.scale.set(gps, 1, height / gps);
        dot.visible = fixed;
        dot.put(0, reading, FRONT - 0.01, ROAD + height / gps + 0.9 * (1 - fall * fall));
        tags.wheels.text = `wheels ±${Math.round(spread * 100)} cm`;
        tags.gps.text = `GPS ±${Math.round(gps * 100)} cm`;
        tags.wheels.at(at.set(prediction, FRONT, ROAD - 0.05));
        tags.gps.at(at.set(reading, FRONT, ROAD - 0.05));
        pin.set(low.set(guess, FRONT - 0.008, ROAD), at.set(guess, FRONT - 0.008, ROAD + 0.42));
        tags.guess.at(at.set(guess, 0, ROOF + 0.16));

        const seen = thick < 0.6;
        for (let i = 0; i < body.length; i++) body[i].visible = seen;
        roverFace.visible = seen;
        if (thick !== drawn) {
          drawn = thick;
          for (let i = 0; i < FOG; i++) {
            const { x, y, z, r } = puffs[i], k = r * smooth(thick);
            fog.setMatrixAt(i, matrix.makeScale(k, k, k).setPosition(x, y, z));
          }
          fog.instanceMatrix.needsUpdate = true;
          fog.visible = thick > 0;
        }
        countdown.set(part === 'aim' ? Math.min(AIM, LAND + AIM - clock) : 0);
        wet.set(soaked);
        roverFace.mood = hits >= SOAKED ? 'dizzy' : hits > 1 ? 'worried' : 'happy';
        friendFace.mood = part === 'aim' ? 'worried' : hits >= SOAKED ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const why = { storm: 'The GPS hill is wide: only a tiny step towards it.', ice: 'The wheel hill is wide now: go nearly all the way to the GPS.', mud: 'Two equal hills: the best guess is halfway.' };
    for (let i = 0; i < 5; i++) {
      yield s.until(() => s.run.aiming());
      yield s.wait(0.6);
      const { prediction, reading, wheels, gps } = s.run.reports(), trust = wheels ** 2 / (wheels ** 2 + gps ** 2);
      s.say(trust < 0.3 ? why.storm : trust > 0.7 ? why.ice : why.mud);
      yield s.set('guess', [prediction + trust * (reading - prediction), 0, 0], 1);
      yield s.until(() => s.run.turn() > i);
    }
  },
});
