import { BoxGeometry, CircleGeometry, Color, ConeGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const { PI } = Math;
/** From the boss to the worker. Each orders the next one about, and must be asked less often than it. `lazy`: updates a second when it dozes off. */
const LOOPS = [
  { name: 'position', label: 'Position', color: 'signal', hz: 10, lazy: 1.1, full: 1.4, inner: 'speed' },
  { name: 'speed', label: 'Speed', color: 'velocity', hz: 30, lazy: 5.5, full: 4, inner: 'current' },
  { name: 'current', label: 'Current', color: 'electric', hz: 120, lazy: 11, full: 3, inner: 'motor' },
] as const;
type Name = (typeof LOOPS)[number]['name'];
const FAULTS = 6;
const STAGE = 0.44, SPOT = 0.11; // metres from the robot to the dancer, and how wide the light is
const DIAL = { r: 0.155, y: 0.32, z: 0.53, gap: 0.37 }, LEAN = 20; // metres and degrees

// The motor winding, slowed down like the loops: volts drive the current, the current makes the torque.
const OHM = 1, HENRY = 0.05, KT = 0.5, VOLTS = 4, MAX_AMPS = 1.6;
const INERTIA = 0.02, TINY = 0.0005; // kg m2 of the turning part, seconds per step of the winding
const PER_ANGLE = 5, PER_SPEED = (25 * INERTIA) / KT, PER_AMP = 145 * HENRY, MAX_SPEED = 3;
const BORED = 0.13, PLEASED = 0.05, WRONG = 0.4, APPLAUSE = 0.35; // patience per second in the dark and in the light, per wrong tap, and for a right first tap
const BLUR = 1.5; // rad/s of shaking that blurs the light
const REBOOT = 0.7; // seconds without a motor after a wrong tap

const clamp = (x: number, most: number) => Math.max(-most, Math.min(most, x));

export default defineChallenge({
  hook: 'Position orders speed, speed orders current. One keeps dozing off.',
  goal: `Keep the light on the dancer: tap the loop that dozed off. ${FAULTS} times.`,
  why: 'Real joints run three loops like this, each inner one faster: position 1,000 times a second, current 10,000 and more.',
  hints: [
    'Green needle: what the loop was told to do. Coloured needle: what really happens.',
    'Everything outside a lazy loop shakes too. Start at the current and look outwards.',
    'Tap the innermost dial whose two needles do not stay together.',
  ],
  simplified: 'Loops and motor winding run about 100 times slower than in a real robot, so that you can see them. The winding is a small model.',
  camera: { from: [0, -1.85, 1.02], look: [0, 0, 0.27] },
  mat: { size: [1.15, 1.06] },
  controls: { wake: { type: 'grab', label: 'Wake up', bodies: { position: 'Position', speed: 'Speed', current: 'Current' }, tap: true, maxForce: 0.01, arrowScale: 0.001 } },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="cylinder" size=".55 .004" pos="0 0 .004" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".075 .03" pos="0 0 .038" material="steel"/>
      ${LOOPS.map(({ name }, i) => `<body name="${name}" pos="${(i - 1) * DIAL.gap} ${DIAL.y} ${DIAL.z}" euler="${90 - LEAN} 0 0">
        <geom name="${name}_dial" class="ghost" type="cylinder" size="${DIAL.r} .012" material="shell"/>
      </body>
      <geom class="ghost" type="cylinder" size=".008 .2" pos="${(i - 1) * DIAL.gap} ${DIAL.y + 0.05} .2" material="steel"/>`).join('')}
      ${[-0.5, 0.5].map((i) => `<geom class="ghost" type="capsule" size=".007" fromto="${i * DIAL.gap - 0.03} ${DIAL.y} ${DIAL.z} ${i * DIAL.gap + 0.03} ${DIAL.y} ${DIAL.z}" material="brass"/>`).join('')}
      <body name="robot" pos="0 0 .07">
        <joint name="yaw" axis="0 0 1" damping=".01"/>
        <inertial pos="0 0 0" mass=".6" diaginertia="${INERTIA} ${INERTIA} ${INERTIA}"/>
        <geom class="ghost" type="cylinder" size=".055 .008" pos="0 0 .008" material="brass"/>
        <geom class="ghost" type="cylinder" size=".02 .03" pos="0 0 .04" material="graphite"/>
        <geom class="ghost" type="box" size=".062 .05 .05" pos="0 0 .115" material="shell"/>
        <geom class="ghost" type="cylinder" size=".03 .03" pos="0 -.03 .195" euler="70 0 0" material="graphite"/>
        <site name="lamp" pos="0 -.055 .19"/>
        <site name="spot" pos="0 ${-STAGE} -.06"/>
      </body>
      <body name="dancer" mocap="true" pos="0 ${-STAGE} .01">
        <geom class="ghost" type="cylinder" size=".03 .012" pos="0 0 .012" material="graphite"/>
        <geom class="ghost" type="box" size=".026 .022 .026" pos="0 0 .056" material="rose"/>
        <geom class="ghost" type="box" size=".03 .026 .02" pos="0 0 .106" material="shell"/>
      </body>
    </worldbody>
    <actuator><motor name="motor" joint="yaw"/></actuator>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, rng }) {
    const yaw = sim.joint('yaw'), motor = sim.actuator('motor'), dancer = sim.body('dancer'), lamp = sim.site('lamp'), spot = sim.site('spot'), hand = controls.wake.value;
    const faces = [viz.face(sim.body('robot'), v(0, -0.051, 0.115), 0.055), viz.face(dancer, v(0, -0.027, 0.106), 0.027)];
    const patience = hud.gauge({ label: 'Audience', unit: '%', min: 0, max: 100, color: 'goal' });
    const plot = hud.plot({ label: 'Light off target', unit: '°', min: -60, max: 60, seconds: 6, goal: [-14, 14], lines: [{ label: 'light', color: 'signal' }] });

    // Two needles on every dial: green is the order from outside, the other what comes of it.
    const needle = (body: string, color: keyof typeof QUANTITY, width: number, length: number, up: number) => {
      const mesh = viz.add(new Mesh(new BoxGeometry(width, length, 0.004).translate(0, length / 2 - 0.012, 0), new MeshStandardMaterial({ color: QUANTITY[color], roughness: 0.4, emissive: QUANTITY[color], emissiveIntensity: 0.15 })));
      const b = sim.body(body);
      mesh.quaternion.copy(b.quat);
      mesh.position.set(0, 0, up).applyQuaternion(b.quat).add(b.pos);
      return mesh;
    };
    const dials = LOOPS.map((loop, i) => {
      const body = sim.body(loop.name), rim = viz.add(new Mesh(new RingGeometry(DIAL.r - 0.014, DIAL.r - 0.004, 48), new MeshBasicMaterial({ color: QUANTITY[loop.color] })));
      rim.quaternion.copy(body.quat);
      rim.position.set(0, 0, 0.0135).applyQuaternion(body.quat).add(body.pos);
      viz.label(loop.label, loop.color).at(v((i - 1) * DIAL.gap, DIAL.y - 0.02, DIAL.z + 0.2));
      const told = needle(loop.name, 'goal', 0.03, 0.125, 0.016), real = needle(loop.name, loop.color, 0.011, 0.14, 0.021), turn = body.quat.clone();
      return { ...loop, told, real, turn, due: 0, asked: 0, got: 0 };
    });
    const light = viz.add(new Mesh(new CircleGeometry(SPOT, 40), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false })));
    const beam = viz.add(new Mesh(new ConeGeometry(SPOT, 1, 40, 1, true).translate(0, -0.5, 0).rotateX(PI / 2), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false })));
    const bright = new Color(0xffffff), dim = new Color(0xd8dde8);

    // Every loop dozes off twice, in an order that nobody knows.
    const order: Name[] = LOOPS.flatMap(({ name }) => [name, name]);
    for (let i = order.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const [position, speed, current] = dials, at = new Vector3(), aim = new Vector3(), back = new Vector3(0, 0, -1), phase = rng.range(0, 6);
    let volts = 0, amps = 0, fixed = 0, lazy: Name | undefined, wait = 2.2, joy = 1, reboot = 0, pressed = false, onLight = true, clean = true, welcomed = false, off = 0, wrong = 0, shake = 0, was = 0;
    const run: Record<Name, () => void> = {
      // Far from the dancer? Order a speed.
      position: () => { speed.asked = clamp(PER_ANGLE * (position.asked - yaw.pos), MAX_SPEED); },
      // Too slow? Order a current.
      speed: () => { current.asked = clamp(PER_SPEED * (speed.asked - yaw.vel), MAX_AMPS); },
      // Too little current? Set the volts.
      current: () => { volts = clamp(PER_AMP * (current.asked - amps) + OHM * amps + KT * yaw.vel, VOLTS); },
    };

    const tapped = (name: Name) => {
      const dial = dials.find((d) => d.name === name)!;
      if (lazy === name) {
        fixed++;
        if (clean) joy = Math.min(1, joy + APPLAUSE);
        clean = true;
        lazy = undefined;
        wait = rng.range(1.8, 2.8);
        viz.pop(`Awake: ${dial.hz} updates a second`, at.copy(sim.body(name).pos).setZ(DIAL.z - 0.24), 'goal');
        sfx('ding');
        if (fixed === 1) tell(`The ${name} loop was too slow for the loop that orders it about.`);
        return;
      }
      wrong++;
      clean = false;
      joy -= WRONG;
      reboot = REBOOT;
      sfx('thud');
      const guilty = dials.findIndex((d) => d.name === lazy), mine = dials.indexOf(dial);
      tell(lazy === undefined ? 'Nobody was asleep. The restart cost a moment of light.'
        : mine < guilty ? `Not ${name}: it gives good orders, but the loop inside does not carry them out.`
          : `Not ${name}: it does just what it is told. The orders from outside are bad.`);
    };

    return {
      fixed: () => fixed,
      wrong: () => wrong,
      lazy: () => lazy,
      dark: () => !onLight,
      /** The needles, as shares of the dial, from the boss to the worker. */
      needles: () => dials.map((d) => [d.asked / d.full, d.got / d.full] as const),
      step(dt) {
        const t = sim.time, over = fixed === FAULTS;
        if (!welcomed && t > 0.3) {
          welcomed = true;
          tell('Green needle: the order. Coloured needle: what really happens.');
        }
        position.asked = 0.62 * Math.sin(0.75 * t + phase) + 0.3 * Math.sin(1.3 * t);
        at.set(STAGE * Math.sin(position.asked), -STAGE * Math.cos(position.asked), 0.012 + 0.012 * Math.abs(Math.sin(5 * t)));
        dancer.place(at);

        if (hand.body && !pressed && !over) tapped(hand.body as Name);
        pressed = hand.body !== null;
        if (lazy === undefined && !over && (wait -= dt) < 0) lazy = order[fixed];

        reboot -= dt;
        for (let s = 0; s < dt - 1e-9; s += TINY) {
          for (const d of dials) {
            if ((d.due -= TINY) > 0) continue;
            d.due += 1 / (d.name === lazy ? d.lazy : d.hz);
            run[d.name]();
          }
          if (reboot > 0) volts = 0;
          amps += ((volts - OHM * amps - KT * yaw.vel) / HENRY) * TINY;
        }
        motor.ctrl = KT * amps;
        position.got = yaw.pos;
        speed.got = yaw.vel;
        current.got = amps;

        off = Math.atan2(Math.sin(yaw.pos - position.asked), Math.cos(yaw.pos - position.asked));
        shake += (Math.abs(yaw.vel - (position.asked - was) / dt) - shake) * (dt / 0.25);
        was = position.asked;
        onLight = Math.abs(off) * STAGE < SPOT && shake < BLUR;
        plot.push((off * 180) / PI);
        if (over) return;
        joy = Math.min(1, joy + (onLight ? PLEASED : -BORED) * dt);
        if (joy <= 0) {
          joy = 0;
          fail(wrong > 1 ? 'The audience left: too many restarts. Find the innermost loop that does not obey.'
            : `The audience left in the dark. It was the ${lazy ?? 'motor'}: the innermost dial with its needles apart.`);
        }
      },
      live(n) {
        n.angleAsked = position.asked;
        n.angle = position.got;
        n.speedAsked = speed.asked;
        n.speed = speed.got;
        n.currentAsked = current.asked;
        n.current = current.got;
        // These name the lazy loop: for the line after the win, not for the strip.
        n.positionHz = lazy === 'position' ? position.lazy : position.hz;
        n.speedHz = lazy === 'speed' ? speed.lazy : speed.hz;
        n.currentHz = lazy === 'current' ? current.lazy : current.hz;
        n.wrong = wrong;
      },
      progress: () => fixed / FAULTS,
      frame() {
        for (let i = 0; i < 3; i++) {
          const { told, real, turn, asked, got, full } = dials[i];
          told.quaternion.setFromAxisAngle(back, 2.2 * clamp(asked / full, 1)).premultiply(turn);
          real.quaternion.setFromAxisAngle(back, 2.2 * clamp(got / full, 1)).premultiply(turn);
        }
        light.position.copy(spot.pos).setZ(0.0125);
        light.material.color.copy(onLight ? bright : dim);
        beam.position.copy(lamp.pos);
        aim.copy(light.position).sub(lamp.pos);
        beam.scale.set(1, 1, aim.length());
        beam.quaternion.setFromUnitVectors(back, aim.normalize());
        patience.set(100 * joy);
        faces[0].mood = fixed === FAULTS ? 'happy' : lazy ? 'dizzy' : 'calm';
        faces[1].mood = onLight ? 'happy' : 'worried';
      },
    };
  },

  *solution(s) {
    const why = {
      position: 'Speed and current obey their orders. Only the position is late: tap it.',
      speed: 'The current obeys, the speed does not: tap the speed.',
      current: 'Everything shakes. The innermost needles are apart: tap the current.',
    };
    for (let i = 0; i < FAULTS; i++) {
      yield s.until(() => s.run.lazy() !== undefined);
      yield s.wait(1.4);
      const name = s.run.lazy()!, { x, y, z } = s.sim.body(name).pos;
      s.say(why[name]);
      yield s.wait(0.6);
      yield s.drag('wake', name, [x, y, z], 0.1);
      yield s.drop('wake');
      yield s.until(() => s.run.fixed() > i);
    }
  },
});
