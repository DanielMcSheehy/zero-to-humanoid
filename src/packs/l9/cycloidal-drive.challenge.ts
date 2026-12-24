import { Color, CylinderGeometry, InstancedMesh, MathUtils, Matrix4, MeshStandardMaterial, Path, Shape } from 'three';
import { bench, defineChallenge, heat, QUANTITY, v } from '@kit';
import { cycloidDisk, DEG, gear, group, plate, solid, TAU } from './l9-gears-parts.ts';

/** The posts in the order they come: how hard the ground holds them, in newtons, and where their tops must end. */
const POSTS = [{ grip: 420, top: 0.135, ground: 'Soft ground' }, { grip: 900, top: 0.055, ground: 'Hard ground' }, { grip: 540, top: 0.078, ground: 'Firm ground' }];
const TALL = 0.19, WINDOW = 0.015; // how far a new post sticks out; how exact its top must be
const STOMPS = 3; // for one post
const LINK = 0.2, SOLE = 0.045, BENT = 35; // thigh and shin in metres, ankle to sole, thigh angle at the landing
const LEG = 2 * LINK * Math.cos(BENT * DEG) + SOLE; // hip to sole
const SWAY = 4.5, PERIOD = 3.4; // degrees of the thigh and seconds: the leg swings while it waits, and the cam goes round
const LIMIT = { plain: 96, cycloidal: 400 } as const; // N·m that break the teeth
const KP = 2600, KV = 60; // the knee holds its angle
const PINS = 12, R = 0.082, PIN = 0.0085, WOBBLE = 0.0038; // the cycloidal drive, in metres
const SMALL = 10, BIG = 30; // teeth of the plain gears
const EYE = [0.45, -0.05, 0.6] as const, WIDE = 0.235; // the knee once more, cut open and large, beside the leg: its middle and radius

export default defineChallenge({
  hook: 'Every stomp goes through the knee. And one of its pins is cracked.',
  goal: 'Stomp each post into the green ring. Keep the cracked pin out of the blow.',
  why: 'Running legs take hard shocks. In a cycloidal drive half of all lobes push at once, so no single tooth breaks.',
  hints: [
    'In hard ground plain gears break: one tooth takes the whole shock. Change the knee.',
    'The violet half of the pins carries. It goes round. Drop when red is on the other side.',
    'Higher drops go deeper. Soft: 12 cm, once. Hard: 26 cm, three times. Firm: 16 cm, twice.',
  ],
  simplified: 'Teeth and lobes are drawn. The physics gives the real knee torque of each landing, and a limit for each gearbox.',
  camera: { from: [0.2, -1.8, 0.8], look: [0.2, 0, 0.47] },
  mat: { size: [1.4, 0.7] },
  controls: {
    height: { type: 'slider', label: 'Drop height', min: 4, max: 40, value: 20, step: 1, unit: 'cm', keys: ['ArrowDown', 'ArrowUp'] },
    drop: { type: 'tap', label: 'Drop', key: 'Space' },
    knee: { type: 'choice', label: 'Knee gearbox', options: { plain: 'Plain gears', cycloidal: 'Cycloidal' }, value: 'plain' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".022 .02 .54" pos="0 .15 .54" material="steel"/>
      <geom class="ghost" type="box" size=".12 .08 .012" pos="0 .2 .012" material="shell"/>
      <geom name="soil" class="ghost" type="cylinder" size=".13 .006" pos="0 0 .006" material="card"/>
      <body name="post" pos="0 0 0">
        <joint name="post" type="slide" axis="0 0 1" range="-.02 .4" frictionloss="400" solimpfriction=".99 .99 .001" damping="60"/>
        <geom name="post" type="cylinder" size=".045 .15" pos="0 0 -.15" mass="1.2" material="wood" solref=".006 1" priority="1"/>
        <geom name="cap" class="ghost" type="cylinder" size=".048 .006" pos="0 0 -.006" mass=".05" material="iron"/>
      </body>
      <body name="pelvis" pos="0 0 0">
        <joint name="rail" type="slide" axis="0 0 1" range=".2 1.2" damping="4"/>
        <geom class="ghost" type="box" size=".1 .065 .085" pos="0 .02 .09" mass="11" material="shell"/>
        <geom class="ghost" type="box" size=".05 .05 .03" pos="0 .11 .09" mass=".5" material="graphite"/>
        <geom class="ghost" type="cylinder" size=".05 .04" pos="0 0 0" euler="90 0 0" mass=".5" material="graphite"/>
        <body name="thigh" pos="0 0 0">
          <joint name="hip" axis="0 -1 0" armature=".02" damping=".5"/>
          <geom class="ghost" type="capsule" size=".034" fromto="0 .01 0 0 .01 ${-LINK}" mass=".9" material="sky"/>
          <geom class="ghost" type="cylinder" size=".12 .012" pos="0 .0 ${-LINK}" euler="90 0 0" mass=".2" material="graphite"/>
          <body name="shin" pos="0 0 ${-LINK}">
            <joint name="knee" axis="0 1 0" armature=".02" damping=".5"/>
            <geom class="ghost" type="capsule" size=".026" fromto="0 .045 -.02 0 .045 ${-LINK}" mass=".7" material="sky"/>
            <body name="foot" pos="0 0 ${-LINK}">
              <joint name="ankle" axis="0 -1 0" armature=".01" damping=".5"/>
              <geom class="ghost" type="cylinder" size=".03 .045" pos="0 .02 0" euler="90 0 0" mass=".1" material="graphite"/>
              <geom name="sole" type="box" size=".08 .05 .015" pos=".015 0 ${0.015 - SOLE}" mass=".2" material="rubber"/>
            </body>
          </body>
        </body>
      </body>
    </worldbody>
    <contact><exclude body1="post" body2="world"/></contact>
    <equality>
      <joint joint1="knee" joint2="hip" polycoef="0 2 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
      <joint joint1="ankle" joint2="hip" solref=".004 1" solimp=".99 .999 .001"/>
    </equality>
    <actuator>
      <position name="knee" joint="knee" kp="${KP}" kv="${KV}"/>
      <position name="hoist" joint="rail" kp="30000" kv="1500"/>
    </actuator>`, { timestep: 0.001 }),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const rail = sim.joint('rail'), hip = sim.joint('hip'), knee = sim.joint('knee'), ankle = sim.joint('ankle'), post = sim.joint('post');
    const motor = sim.actuator('knee'), hoist = sim.actuator('hoist');
    const pelvis = sim.body('pelvis'), thigh = sim.body('thigh'), shin = sim.body('shin');
    const face = viz.face(pelvis, v(0, -0.047, 0.1), 0.075);
    const { actuator_gainprm: gain, actuator_biasprm: bias } = sim.model, slip = sim.model.jnt_dofadr[post.id];
    const { drop, height } = controls;

    // Cycloidal: twelve pins in the thigh, the wobbling disk, and six pins that carry the shin.
    const disk = cycloidDisk(PINS, R, PIN, WOBBLE, 0.022, 6, 0.045, 0.0075 + WOBBLE, 'brass');
    const look = new MeshStandardMaterial({ roughness: 0.4 }), pins = new InstancedMesh(new CylinderGeometry(PIN, PIN, 0.026, 16), look, PINS), tone = new Color();
    for (let i = 0; i < PINS; i++) pins.setMatrixAt(i, new Matrix4().makeTranslation(R * Math.cos((i / PINS) * TAU), 0, R * Math.sin((i / PINS) * TAU)));
    const carriers = group(...Array.from({ length: 6 }, (_, i) => {
      const pin = solid(new CylinderGeometry(0.0075, 0.0075, 0.03, 16), 'steel');
      pin.position.set(0.045 * Math.cos((i / 6) * TAU), 0, 0.045 * Math.sin((i / 6) * TAU));
      return pin;
    }));
    const cam = solid(new CylinderGeometry(0.0085, 0.0085, 0.03, 20), 'player');
    const rim = plate(Object.assign(new Shape().absarc(0, 0, 0.1, 0, TAU, false), { holes: [new Path().absarc(0, 0, R + 0.004, 0, TAU, true)] }), 0.024, 'steel');
    // Pins can only push, so one half of them takes the blow. That half goes round with the cam.
    const half = plate(new Shape().absarc(0, 0, 0.1, Math.PI + 0.15, TAU - 0.15, false).absarc(0, 0, R + 0.011, TAU - 0.15, Math.PI + 0.15, true), 0.027, 'steel');
    (half.material as MeshStandardMaterial).color.setHex(QUANTITY.torque);
    const cycloid = viz.add(group(disk, carriers, cam, rim, half));
    const red = solid(new CylinderGeometry(1.5 * PIN, 1.5 * PIN, 0.028, 20), 'steel');
    (red.material as MeshStandardMaterial).color.setHex(QUANTITY.danger);
    cycloid.add(pins, red);
    // Plain gears: the big one turns with the shin, the small one sits on the thigh.
    const M = 0.108 / (SMALL + BIG), big = gear(BIG, BIG * M, 0.022, 'brass'), small = gear(SMALL, SMALL * M, 0.024, 'player', 0);
    const tooth = solid(new CylinderGeometry(0.009, 0.009, 0.026, 16), 'steel');
    small.position.set(0, 0, 0.108);
    tooth.position.set(0, 0, BIG * M);
    const plain = viz.add(group(big, small, tooth));
    plain.scale.set(1.9, 1, 1.9);
    cycloid.scale.set(2.35, 1, 2.35);
    const eye = v(...EYE), lens = [-1, 1].map(() => viz.line('signal', { width: 0.003, shadow: false }));
    cycloid.position.copy(eye);
    plain.position.copy(eye).setZ(eye.z - 0.06);

    const ring = viz.zone('disc', v(0.085, 0, WINDOW), v(0, 0, POSTS[0].top));
    const level = [-1, 1].map(() => viz.line('goal', { width: 0.005 }));
    const push = viz.arrow('force', { scale: 0.00022, unit: 'N', labelAt: 'tail' }), gap = viz.line('signal', { width: 0.004 });
    const bad = viz.label('cracked', 'danger'), ground = viz.label(POSTS[0].ground, 'signal'), share = viz.label('', 'torque');
    const worst = hud.gauge({ label: 'Hardest loaded tooth', unit: '%', min: 0, max: 100, digits: 0, color: 'danger' });
    const up = v(0, 0, 0), from = v(0, 0, 0), to = v(0, 0, 0), spot = v(0, 0, 0);
    let turn = 0, stomps = 0, phase: 'lift' | 'ready' | 'fall' | 'stand' | 'broken' = 'lift', t = 0, shock = 0, now = 0, mood = 0, fresh = false, kind: 'plain' | 'cycloidal' = controls.knee.value, press = 0, hardest = 0;
    let cracked = 0, way = 1, held = 2 * BENT * DEG, wrong = false;

    /** Switches a servo off and on. */
    const power = (servo: { id: number }, kp: number, kv: number) => {
      gain[10 * servo.id] = kp;
      bias[10 * servo.id + 1] = -kp;
      bias[10 * servo.id + 2] = -kv;
    };
    const plant = () => {
      fresh = false;
      post.pos = TALL;
      post.vel = 0;
      stomps = 0;
      sim.model.dof_frictionloss[slip] = POSTS[turn].grip;
      ring.pos.z = POSTS[turn].top;
      ground.text = POSTS[turn].ground;
    };
    /** From the hip to the sole, as the knee is bent now. */
    const legNow = () => 2 * LINK * Math.cos(hip.pos) + SOLE;
    /** Where the cam points, against the thigh. The knee turns it 11 times as fast. */
    const camAt = () => knee.pos * (PINS - 1);
    /** From -1 to 1: above 0 a pin takes part of the blow. */
    const carries = (pin: number) => Math.sin(camAt() - (pin / PINS) * TAU);
    /** Another pin is cracked. In the middle of the swing it is loaded, near one end it rests. */
    const crack = () => {
      const middle = 2 * BENT * DEG * (PINS - 1), side = rng.next() < 0.5 ? -1 : 1;
      cracked = MathUtils.euclideanModulo(Math.round(((middle - Math.PI / 2 + side * rng.range(0.6, 1.1)) / TAU) * PINS), PINS);
      way = rng.next() < 0.5 ? -1 : 1;
    };
    const bend = (thighAngle: number) => {
      hip.pos = thighAngle;
      knee.pos = 2 * thighAngle;
      ankle.pos = thighAngle;
    };
    const go = (next: typeof phase) => {
      phase = next;
      t = 0;
    };
    plant();
    crack();
    bend(BENT * DEG);
    rail.pos = hoist.ctrl = TALL + LEG + 0.16;
    motor.ctrl = 2 * BENT * DEG;

    return {
      turn: () => turn,
      ready: () => phase === 'ready' && t > 0.2 && Math.abs(rail.pos - hoist.ctrl) < 0.008 && Math.abs(hoist.ctrl - post.pos - legNow() - height.value / 100) < 0.008,
      safe: () => kind === 'plain' || carries(cracked) < -0.3,
      left: () => (turn < POSTS.length ? post.pos - POSTS[turn].top : 0),
      step(dt) {
        t += dt;
        mood -= dt;
        // The knee stretches on the way up and bends again before the drop, so the gearbox is seen turning.
        const sole = rail.pos - legNow() - post.pos, waits = phase === 'lift' || phase === 'ready', high = phase === 'lift' && t < 0.8;
        // While it waits the leg swings a little, and the cam goes round. The drop catches it where it is.
        const want = high && sole > 0.1 ? 10 : phase === 'ready' ? BENT + way * SWAY * Math.min(1, t) * Math.sin((t / PERIOD) * TAU) : BENT;
        const angle = phase === 'fall' || phase === 'stand' ? held : 2 * want * DEG;
        motor.ctrl += MathUtils.clamp(angle - motor.ctrl, -4 * dt, 4 * dt);
        now += (Math.abs(motor.force) - now) * Math.min(1, dt / 0.003);
        press = phase === 'fall' || phase === 'stand' ? now / (LINK * Math.sin(hip.pos)) : 0;
        if (waits) {
          // A new post comes when the foot is out of the way.
          if (fresh && rail.pos - LEG > TALL + 0.03) {
            plant();
            spot.set(0, -0.05, TALL);
            viz.puff(spot, undefined, { count: 6 });
            sfx('pop', 0.6);
          }
          const aim = (fresh ? TALL : post.pos) + (phase === 'ready' ? legNow() : LEG) + Math.max(height.value / 100, high ? 0.16 : 0);
          hoist.ctrl += MathUtils.clamp(aim - hoist.ctrl, -0.7 * dt, 0.7 * dt);
          if (phase === 'lift' && !fresh && t > 1.1 && Math.abs(hoist.ctrl - aim) < 0.001) go('ready');
        }
        drop.enabled = phase === 'ready' && t > 0.2;
        controls.knee.enabled = waits;
        if (waits && controls.knee.value !== kind) {
          kind = controls.knee.value;
          sfx('tap');
        }
        if (turn === POSTS.length) return;
        if (phase === 'ready' && drop.value && Math.abs(rail.pos - hoist.ctrl) < 0.02) {
          held = knee.pos;
          wrong = kind === 'cycloidal' && carries(cracked) > 0;
          power(hoist, 0, 0);
          shock = now = 0;
          stomps++;
          go('fall');
          sfx('whoosh', 0.4);
        } else if (phase === 'fall') {
          if (sole > 0.004 && t < 1) return;
          go('stand');
          sfx('thud');
          spot.set(0, -0.05, post.pos);
          viz.puff(spot, undefined, { count: 8, spread: 0.4 });
        } else if (phase === 'stand') {
          shock = Math.max(shock, now);
          if (shock <= LIMIT[kind]) hardest = Math.max(hardest, shock);
          if (shock > LIMIT[kind] || (wrong && t > 0.05)) {
            power(motor, 0, 1.5);
            viz.pop('Crack!', eye, 'danger');
            viz.puff(eye, undefined, { count: 12, size: 0.025, spread: 0.8 });
            sfx('fail', 0.6);
            tell(kind === 'plain' ? `One tooth took ${Math.round(shock)} N·m and broke. This knee needs more teeth in contact.` : 'The cracked pin was in the violet half: it had to carry. Drop when it rests.');
            mood = 0;
            go('broken');
          } else if (t > 0.7) {
            const miss = post.pos - POSTS[turn].top;
            if (Math.abs(miss) < WINDOW) {
              viz.pop('Flush!', ring.pos, 'goal');
              sfx('ding');
              mood = 1.5;
              fresh = ++turn < POSTS.length;
            } else if (miss < 0 || stomps === STOMPS) {
              tell(miss < 0 ? 'Too deep. Here is a new post: drop from lower.' : 'Three stomps were not enough. Drop from higher.');
              fresh = true;
            }
            crack();
            hoist.ctrl = rail.pos;
            power(hoist, 30000, 1500);
            go('lift');
          }
        } else if (phase === 'broken' && t > 1.6) {
          power(motor, KP, KV);
          motor.ctrl = knee.pos;
          hoist.ctrl = rail.pos;
          power(hoist, 30000, 1500);
          fresh = true;
          crack();
          go('lift');
        }
      },
      progress: () => turn / POSTS.length,
      live(n) {
        n.T = shock;
        n.z = kind === 'plain' ? 1 : PINS / 2;
        n.r = 0.08;
        n.F = shock / (n.z * n.r);
        n.hardest = hardest;
        return shock > 0 ? { note: 'Last stomp' } : { unknown: ['T', 'F'] };
      },
      frame() {
        const on = kind === 'cycloidal', part = Math.min(1, (phase === 'lift' || phase === 'ready' ? 0 : now) / LIMIT[kind]);
        cycloid.visible = on;
        plain.visible = !on;
        (on ? cycloid : plain).quaternion.copy(thigh.quat);
        for (let i = 0; i < 2; i++) lens[i].set(from.copy(shin.pos).setY(-0.03).setZ(shin.pos.z + (i ? 0.1 : -0.1)), to.copy(eye).setX(eye.x - 0.12).setZ(eye.z + (i ? 0.2 : -0.2)));
        // Angles below are measured against the thigh, counter-clockwise for the viewer.
        const turned = -knee.pos;
        if (on) {
          const p = -turned * (PINS - 1);
          disk.position.set(WOBBLE * Math.cos(p), 0, WOBBLE * Math.sin(p));
          cam.position.copy(disk.position);
          disk.rotation.y = carriers.rotation.y = -turned;
          half.rotation.y = -p;
          for (let i = 0; i < PINS; i++) pins.setColorAt(i, tone.setHex(part > 0.02 ? heat(Math.max(0, carries(i)) * part * 1.5) : 0xb9c1cf));
          pins.instanceColor!.needsUpdate = true;
          red.position.set(R * Math.cos((cracked / PINS) * TAU), 0, R * Math.sin((cracked / PINS) * TAU));
        } else {
          big.rotation.y = -(turned + Math.PI / 2);
          small.rotation.y = -(-turned * (BIG / SMALL) - Math.PI / 2 + Math.PI / SMALL);
          (tooth.material as MeshStandardMaterial).color.setHex(heat(part));
          tooth.visible = part > 0.03;
        }
        const busy = turn < POSTS.length;
        ring.visible = ground.visible = busy;
        ground.at(from.set(0.42, -0.1, 0.02));
        for (let i = 0; i < 2; i++) level[i].set(from.set(i ? 0.09 : -0.2, -0.02, ring.pos.z), to.set(i ? 0.2 : -0.09, -0.02, ring.pos.z));
        bad.visible = on && busy && phase !== 'broken';
        // Beside its pin, outside the ring.
        if (bad.visible) bad.at(spot.set(Math.cos((cracked / PINS) * TAU) * 0.29, 0, Math.sin((cracked / PINS) * TAU) * 0.29).applyQuaternion(thigh.quat).add(eye));
        share.text = on ? '6 of 12 pins carry' : '1 tooth carries';
        share.at(eye, WIDE + 0.06);
        share.visible = phase === 'stand' && t < 0.7;
        push.set(from.set(0, -0.06, post.pos), up.set(0, 0, press));
        gap.visible = busy && phase === 'ready';
        if (gap.visible) gap.set(from.set(-0.1, -0.05, post.pos), to.set(-0.1, -0.05, rail.pos - legNow()));
        worst.set(Math.min(100, (100 * shock) / LIMIT[kind]));
        viz.tint('soil', !busy || turn === 0 ? 0xc49a6c : turn === 1 ? 0x6d7280 : 0x9a7b5c);
        face.mood = !busy || mood > 0 ? 'happy' : phase === 'broken' ? 'dizzy' : phase === 'fall' ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const { run } = s;
    const stomp = function* (cm: number) {
      yield s.set('height', cm, 0.4);
      yield s.until(() => run.ready() && run.safe());
      yield s.tap('drop');
      yield s.wait(0.3);
    };
    s.say('Soft ground: a small stomp is enough.');
    yield* stomp(12);
    yield s.until(() => run.turn() > 0);
    s.say('Hard ground stops the foot suddenly. One tooth takes it all.');
    yield* stomp(26);
    yield s.wait(1);
    s.say('In the cycloidal drive half of the pins share the shock. Red must be in the other half.');
    yield s.until(() => s.controls.knee.enabled);
    yield s.set('knee', 'cycloidal');
    for (let i = 0; i < 3; i++) yield* stomp(26);
    yield s.until(() => run.turn() > 1);
    s.say('Firm ground: two middle stomps.');
    yield* stomp(16);
    yield* stomp(16);
    yield s.until(() => run.turn() > 2);
  },
});
