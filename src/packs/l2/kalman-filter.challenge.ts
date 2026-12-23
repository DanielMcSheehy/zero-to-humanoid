import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** The weather changes what is noisy: the GPS, or the wheels. `noise` is the spread of the GPS in metres. */
const LEGS = [
  { seconds: 12, noise: 0.35, ice: false, say: 'Storm: the GPS dots jump about. The wheels grip well.' },
  { seconds: 12, noise: 0.025, ice: true, say: 'Ice! The wheels slip and miscount. The GPS is clear now.' },
  { seconds: 10, noise: 0.35, ice: false, say: 'The ice is gone and the storm is back.' },
] as const;
const TOTAL = LEGS.reduce((sum, leg) => sum + leg.seconds, 0);
const GPS = 1 / 8; // seconds between two GPS dots
const WHEEL = 0.045, SPEED = 0.45, TURN = 0.55; // wheel radius, speed in m/s, where the rover turns round
const GRIP = 1, SLIP = 0.05; // friction of the road, dry and icy
const CREEP = 0.03; // m/s that the wheel count is off on any road, so the wheels alone never do
const DROPS = 54, CLOUD = 1.15; // raindrops, and the height they fall from
const DRY = 2.5; // seconds without rain when the weather changes
const SOAKED = 14; // drops that are too many
const ROOF = 0.52, HALF = 0.225;

const wheel = (name: string, x: number) => `<body name="${name}" pos="${x} 0 0"><joint name="${name}" axis="0 1 0" armature=".0004" damping=".0005"/>
  ${[-0.05, 0.05].map((y) => `<geom type="cylinder" size="${WHEEL} .01" euler="90 0 0" pos="0 ${y} 0" mass=".05" material="rubber" priority="1" condim="3" class="road"/>
  <geom type="box" size=".034 .0112 .006" pos="0 ${y} 0" mass="0" material="steel" contype="0" conaffinity="0"/>`).join('')}</body>`;

export default defineChallenge({
  hook: 'The umbrella robot is blind. It must guess where its friend is.',
  goal: 'Set the trust so that the umbrella keeps the rover dry to the end.',
  why: 'A Kalman filter does this by itself: it trusts each source by how noisy it is right now.',
  hints: ['Wheel counts are smooth but creep away. GPS dots jump but never drift.', 'Dots all over the place? Trust the wheels: slider left, but never all the way.', 'On ice, trust the GPS: slider past the middle.'],
  simplified: 'You set the blend; a real Kalman filter computes it from the noise. GPS noise is a random number, and the wheel count creeps 3 cm a second.',
  camera: { from: [0, -2.15, 0.85], look: [0, 0, 0.4] },
  mat: { size: [1.9, 0.9] },
  controls: { trust: { type: 'slider', label: 'Trust the GPS', min: 0, max: 100, value: 50, step: 1, unit: '%', keys: ['ArrowLeft', 'ArrowRight'] } },
  // Drops touch the road, the rover and the umbrella, but not each other.
  mjcf: bench(`<default><geom conaffinity="3"/>
    <default class="road"><geom friction="${GRIP}"/></default>
    <default class="drop"><geom type="sphere" size=".009" mass=".0005" contype="2" conaffinity="0" condim="1" priority="2" solref=".004 1" material="sky"/></default></default>
  <worldbody>
    <geom name="road" type="box" size=".95 .13 .008" pos="0 0 .008" material="stone"/>
    <body name="rover" pos="-.3 0 ${0.016 + WHEEL}"><joint name="rover" type="slide" axis="1 0 0"/><joint type="slide" axis="0 0 1"/><joint type="hinge" axis="0 1 0"/>
      <geom type="box" size=".08 .036 .028" pos="0 0 .025" mass=".9" material="shell"/><geom type="box" size=".045 .034 .032" pos="0 0 .083" mass=".1" material="sky"/>
      ${wheel('back', -0.055)}${wheel('front', 0.055)}</body>
    <body name="friend" pos="-.3 .3 0"><joint name="friend" type="slide" axis="1 0 0" damping="4"/>
      <geom type="box" size=".07 .06 .05" pos="0 0 .07" mass="1" material="graphite"/><geom type="box" size=".055 .045 .05" pos="0 0 .17" mass=".4" material="shell"/>
      <geom type="capsule" size=".009" fromto="0 .02 .2 0 .02 ${ROOF + 0.06}" mass=".05" material="steel"/><geom type="capsule" size=".009" fromto="0 .02 ${ROOF + 0.06} 0 -.3 ${ROOF + 0.06}" mass=".05" material="steel"/>
      ${[-1, 1].map((s) => `<geom type="box" size="${HALF / 2 + 0.004} .11 .008" pos="${(s * HALF) / 2} -.3 ${ROOF + 0.025}" euler="0 ${s * 14} 0" mass=".03" material="player" condim="1"/>`).join('')}</body>
    ${Array.from({ length: DROPS }, (_, i) => `<body name="drop_${i}" pos="${-0.95 + (1.9 * i) / DROPS} 0 ${CLOUD}"><freejoint/><geom class="drop"/></body>`).join('')}
  </worldbody>
  <actuator><velocity name="back" joint="back" kv=".12" forcerange="-.35 .35"/><velocity name="front" joint="front" kv=".12" forcerange="-.35 .35"/>
    <position name="friend" joint="friend" kp="1500" dampratio="1" forcerange="-60 60"/></actuator>`),

  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const rover = sim.body('rover'), umbrella = sim.actuator('friend'), motors = [sim.actuator('back'), sim.actuator('front')], wheels = [sim.joint('back'), sim.joint('front')];
    const friend = sim.body('friend'), roverFace = viz.face(rover, v(0, -0.036, 0.083), 0.036), friendFace = viz.face(friend, v(0, -0.047, 0.17), 0.042);
    const drops = Array.from({ length: DROPS }, (_, i) => sim.body(`drop_${i}`)), first = drops[0].id;
    const ghost = viz.ghost(rover), dots = viz.trail('signal', { beads: 14, every: 0, size: 0.013 });
    const spin = viz.arrow('velocity', { scale: 0.35 });
    const error = hud.plot({ label: 'Error', unit: 'cm', min: -40, max: 40, seconds: 8, goal: [-10, 10], lines: [{ label: 'GPS', color: 'signal' }, { label: 'Best guess', color: 'goal' }] });
    const wet = hud.gauge({ label: 'Rover is wet', unit: '%', min: 0, max: 100, color: 'danger' });
    const guessTag = viz.label('best guess', 'goal'), gpsTag = viz.label('GPS', 'signal'), wheelTag = viz.label('wheel count', 'velocity');
    const at = new Vector3(), dot = new Vector3(), count = v(0, 0, 0) as { x: number; y: number; z: number };
    const trusted = LEGS.map(() => 0); // average trust in each weather, for the lesson
    let gap = 0; // from the prediction to the last GPS dot
    let leg = 0, rainAt = DRY, until: number = LEGS[0].seconds, guess = rover.pos.x, reading = guess, gps = 0, way = 1, hits = 0, rolled = 0, told = false;

    const again = (drop: typeof rover) => drop.place(at.set(rng.range(-0.95, 0.95), rng.range(-0.03, 0.03), CLOUD + rng.range(0, 0.08)));

    return {
      leg: () => leg,
      step(dt) {
        if (!told) {
          told = true;
          tell(LEGS[0].say);
        }
        if (leg < LEGS.length && sim.time > until) {
          leg++;
          if (leg < LEGS.length) {
            rainAt = until + DRY;
            until += LEGS[leg].seconds;
            const { ice, say } = LEGS[leg];
            for (let i = 0; i < sim.model.geom_bodyid.length; i++) if (sim.model.geom_type[i] === 5) sim.model.geom_friction[3 * i] = ice ? SLIP : GRIP;
            viz.tint('road', ice ? 0xbfe6f7 : 0x8d93a3, ice ? 0.35 : 0);
            tell(say);
            error.mark();
            sfx('whoosh');
          }
        }
        const { noise } = LEGS[Math.min(leg, LEGS.length - 1)], { x } = rover.pos;
        const ahead = x + (LEGS[Math.min(leg, LEGS.length - 1)].ice ? 0.5 * rover.vel.x : 0); // on ice it must brake early
        if (ahead > TURN) way = -1;
        else if (ahead < -TURN) way = 1;
        for (let i = 0; i < 2; i++) motors[i].ctrl = (way * SPEED * (1 + 0.3 * Math.sin(2.1 * sim.time))) / WHEEL;

        // Predict from the wheels at every step; correct with a share of the error when a GPS dot arrives.
        if (leg < LEGS.length) trusted[leg] += (controls.trust.value / 100) * (dt / LEGS[leg].seconds);
        rolled = ((wheels[0].vel + wheels[1].vel) / 2) * WHEEL + CREEP;
        guess += rolled * dt;
        if ((gps -= dt) <= 0) {
          gps += GPS;
          reading = x + rng.gauss(0, noise);
          gap = reading - guess;
          guess += (controls.trust.value / 100) * gap;
          dots.add(dot.set(Math.max(-1.05, Math.min(1.05, reading)), -0.06, 0.27), dt);
        }
        umbrella.ctrl = Math.max(-0.85, Math.min(0.85, guess)) + 0.3; // the joint starts at x = -0.3
        error.push((reading - x) * 100, (guess - x) * 100);

        const { contacts } = sim;
        for (let i = 0; i < contacts.length; i++) {
          const a = sim.model.geom_bodyid[contacts[i].geom1], b = sim.model.geom_bodyid[contacts[i].geom2], drop = a >= first ? a : b >= first ? b : -1;
          if (drop < 0) continue;
          const other = drop === a ? b : a;
          if (other === friend.id) continue;
          if (other !== 0) {
            hits++;
            if (Math.floor(hits) % 3 === 0) sfx('tap', 0.4);
          }
          again(drops[drop - first]);
        }
        for (let i = 0; i < DROPS; i++) {
          if (drops[i].pos.z < 0) again(drops[i]);
          else if (sim.time < rainAt + 0.3 * drops[i].pos.x && drops[i].pos.z > CLOUD - 0.04) drops[i].place(at.copy(drops[i].pos)); // waits in the cloud
        }
        hits = Math.max(0, hits - 0.2 * dt); // it dries slowly
        if (hits > SOAKED && leg < LEGS.length) {
          fail(LEGS[leg].ice ? 'Soaked! The wheels slip here: their count is wrong.'
            : controls.trust.value < 4 ? 'Soaked! The wheel count crept away. It needs a little GPS.' : 'Soaked! The umbrella chased the jumping GPS dots.');
        }
      },
      live(n) {
        n.K = controls.trust.value / 100;
        n.gap = gap;
        n.fix = n.K * gap;
        n.storm = trusted[0];
        n.ice = trusted[1];
      },
      progress: () => Math.min(1, sim.time / TOTAL),
      frame() {
        ghost.position.x = guess;
        ghost.position.y = 0;
        guessTag.at(at.set(guess, -0.03, ROOF + 0.12));
        gpsTag.at(at.copy(dot), 0.06);
        count.x = rolled;
        spin.set(at.set(rover.pos.x, -0.2, 0.02), count);
        wheelTag.at(at.set(rover.pos.x, -0.32, 0));
        wet.set(Math.min(100, (hits / SOAKED) * 100));
        roverFace.mood = hits > SOAKED * 0.6 ? 'dizzy' : hits > SOAKED * 0.3 ? 'worried' : 'happy';
        friendFace.mood = Math.abs(guess - rover.pos.x) > 0.12 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('The GPS dots jump. Trust the wheels, with a pinch of GPS.');
    yield s.set('trust', 6, 0.5);
    yield s.until(() => s.run.leg() === 1);
    s.say('Now the wheels slip. Trust the GPS.');
    yield s.set('trust', 70, 0.5);
    yield s.until(() => s.run.leg() === 2);
    s.say('Noisy GPS again: back to the wheels.');
    yield s.set('trust', 6, 0.5);
    yield s.until(() => s.run.leg() === 3);
  },
});
