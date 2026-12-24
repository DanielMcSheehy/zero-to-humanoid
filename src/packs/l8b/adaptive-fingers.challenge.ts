import { Quaternion } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { ADAPTIVE, adaptiveHand, HAND_SETUP, hoist, Hoist } from './l8b-fingers-hands.ts';

/** Odd things, each as geoms around its middle, with the way it comes to rest (x, y, z, w), the height of that middle on the stand and the force (N) on one spot that crushes it. */
const THINGS = [
  { name: 'pear', rest: [0, 0, 0, 1], about: 'The pear: light, but soft.', crush: 7, high: 0.03, material: 'mint', geoms: ['type="sphere" size=".03" mass=".28"', 'type="sphere" size=".019" pos=".006 0 .026" mass=".07"'] },
  { name: 'bone', rest: [0, 0, 0, 1], about: 'The bone: thin and slippery.', crush: 24, high: 0.018, material: 'shell', geoms: ['type="capsule" size=".016" fromto="-.004 -.026 0 .004 .026 0" mass=".16"', 'type="sphere" size=".022" pos="-.006 -.036 .003" mass=".09"', 'type="sphere" size=".022" pos=".006 .036 .003" mass=".09"'] },
  { name: 'rock', rest: [-0.046, 0.13, 0, 0.99], about: 'The rock: heavy, but hard.', crush: 30, high: 0.026, material: 'stone', geoms: ['type="ellipsoid" size=".038 .026 .026" euler="0 -14 20" mass=".95"', 'type="sphere" size=".021" pos=".012 .004 .022" mass=".06"'] },
] as const;
/** Where they wait, and where they lie after a good lift. */
const WAITS = [[0.05, 0.14], [0.13, 0.13], [0.22, 0.13]] as const, KEPT = [[-0.17, 0.11], [-0.18, 0.02], [-0.19, -0.07]] as const;
const PRESSED = [0xf5f6fa, 0xffc49b, 0xff9550, 0xff6a13, 0xf0401f, 0xd81f45]; // a finger part, from untouched to more than the thing can take
const STAND = 0.1, WORK = [0, STAND + 0.112] as const, UP = 0.12; // m
const names = (locked: boolean) => ADAPTIVE.flatMap(({ name }) => [0, 1, 2].map((i) => ({ geom: `${name}_${i}`, moves: i === 0 || !locked })));

export default defineChallenge({
  hook: 'One motor, nine joints, and no idea what shape comes next.',
  goal: 'Lift three odd things and hold them through the shaking. A miss costs one.',
  why: 'Fingers that give way at each joint fit unknown shapes with one motor and no planning.',
  simplified: 'Springs and one cable move the joints as on a real hand; the pear, bone and rock crush at 7, 24 and 30 N on one spot.',
  hints: ['Locked fingers only pinch the sides. Nothing holds from below.', 'Free the joints: a part that touches stops, the others go on closing.', 'The pear needs about 34 N, the bone 37 N, the rock 54 N. Red parts press too hard.'],
  camera: { from: [0, -0.8, 0.42], look: [0, 0, 0.2] },
  mat: { size: [0.6, 0.4] },
  controls: {
    pull: { type: 'slider', label: 'Cable pull', min: 0, max: 60, value: 0, step: 1, unit: 'N', keys: ['ArrowLeft', 'ArrowRight'] },
    joints: { type: 'choice', label: 'Outer joints', options: { locked: 'Locked', free: 'Free' }, value: 'locked', rebuild: true },
    lift: { type: 'hold', label: 'Lift', key: 'Space' },
  },
  mjcf: ({ joints }) => {
    const crane = hoist(adaptiveHand({ locked: joints.value === 'locked' }), { x: [-0.1, 0.1], z: [WORK[1], WORK[1] + UP], at: WORK, posts: [-0.22, 0.22] });
    return bench(`${HAND_SETUP}
      <worldbody>${crane.body}
        <geom class="look" type="cylinder" size=".045 .006" pos="0 0 .006" material="graphite"/>
        <geom name="stand" type="cylinder" size=".006 ${STAND / 2 - 0.006}" pos="0 0 ${STAND / 2 - 0.006}" material="graphite"/>
        ${[90, 210, 330].map((a) => `<geom type="capsule" size=".004" fromto="0 0 ${STAND - 0.014} ${0.0135 * Math.cos(a * Math.PI / 180)} ${0.0135 * Math.sin(a * Math.PI / 180)} ${STAND}" material="steel"/>`).join('')}
        ${THINGS.map(({ name, high, material, geoms }, i) => `<body name="${name}" pos="${WAITS[i].join(' ')} ${high + 0.001}"><freejoint/>
          ${geoms.map((g) => `<geom ${g} material="${material}" friction=".42 .01 .002" priority="1" condim="6" solref=".006 1"/>`).join('')}</body>`).join('')}
      </worldbody>${crane.sections}`);
  },
  start({ sim, controls, viz, hud, rng, tell, sfx, hold }) {
    const locked = controls.joints.value === 'locked';
    const crane = new Hoist(sim, WORK, 0.6), motor = sim.actuator('grip'), hand = sim.body('hand'), root = sim.joint('thumb_0');
    const parts = names(locked).map(({ geom }) => ({ name: geom, ref: sim.geom(geom), touch: 0, shown: -1 }));
    const things = THINGS.map((thing, i) => ({ ...thing, wait: WAITS[i], quat: new Quaternion(...thing.rest).normalize(), body: sim.body(thing.name), key: rng.next() })).sort((a, b) => a.key - b.key), last = things.length - 1;
    const face = viz.face(hand, v(0, -0.032, 0.026), 0.032);
    const spots = hud.gauge({ label: 'Finger parts touching', min: 0, max: 9, digits: 0, color: 'signal' });
    const press = hud.gauge({ label: 'Hardest spot', unit: 'N', min: 0, max: 25, color: 'force', digits: 1 });
    viz.contacts({ scale: 0.005, bodies: things.map((t) => t.body), max: 12 });
    const kept = hold(3), seat = v(0, 0, 0);
    let turn = 0, t = 0, meter = 0, count = 0, hardest = 0, crushed = 0, wait = 0, ready = true, missed = false, all = 0, top = 0;
    const spread = things.map(() => 0), pear = things.find((thing) => thing.name === 'pear')!; // spots of the grips that held
    let hard = 0; // the hardest of them on the pear
    const show = (i: number) => {
      things[i].body.place(seat.set(0, 0, STAND + things[i].high + 0.004), things[i].quat);
      viz.puff(seat, undefined, { count: 6 });
      sfx('pop');
      ready = true;
    };
    things[0].body.place(seat.set(0, 0, STAND + things[0].high + 0.004), things[0].quat);
    return {
      turn: () => turn,
      name: () => things[Math.min(turn, last)].name,
      ready: () => ready && crane.z < WORK[1] + 0.004,
      count: () => count,
      hardest: () => hardest,
      step(dt) {
        const pull = controls.pull.value, up = controls.lift.value;
        motor.ctrl += Math.max(-160 * dt, Math.min(160 * dt, pull - motor.ctrl));
        const height = crane.z - WORK[1], high = height > UP - 0.01;
        t = high && up ? t + dt : 0;
        crane.to(t > 0 ? 0.03 * Math.min(1, t) * Math.sin(2 * Math.PI * 1.6 * t) : 0, WORK[1] + (up || (height > 0.02 && root.pos > 0.25) ? UP : 0), dt); // comes down only with open fingers
        count = 0;
        all = 0;
        let most = 0;
        for (let i = 0; i < parts.length; i++) parts[i].touch = 0;
        if (turn < things.length) {
          const { body } = things[turn], { contacts } = sim;
          for (let k = 0; k < contacts.length; k++) {
            const c = contacts[k], other = body.owns(c.geom1) ? c.geom2 : body.owns(c.geom2) ? c.geom1 : -1;
            for (let i = 0; i < parts.length; i++) if (parts[i].ref.id === other) parts[i].touch += c.normalForce;
          }
          for (let i = 0; i < parts.length; i++) {
            if (parts[i].touch <= 0.05) continue;
            count++;
            all += parts[i].touch;
            most = Math.max(most, parts[i].touch);
          }
        }
        hardest += (most - hardest) * Math.min(1, 8 * dt);
        if (turn === things.length) return;
        const { body, crush } = things[turn];
        crushed = hardest > crush ? crushed + dt : 0;
        meter = kept(ready && high && up && body.pos.z > STAND + 0.09 && count > 1);
        top = meter > 0 ? Math.max(top, hardest) : 0;
        if (!ready) { // the next one, or the same one again, once the hand is open and down
          wait += dt;
          if (up || pull > 5 || height > 0.004) { wait = 0; return; }
          if (root.pos > 0.1) wait = 0;
          else if (wait > 0.4) {
            wait = 0;
            if (missed) { // the others first, and one that was held already: guessing gets nowhere
              const [thing] = things.splice(turn, 1);
              things.push(thing);
              if (turn > 0) turn--;
              if (things[turn] !== thing) thing.body.place(seat.set(thing.wait[0], thing.wait[1], thing.high + 0.002), thing.quat);
            }
            missed = false;
            show(turn);
            tell(things[turn].about);
          }
          return;
        }
        if (t > 0.3 && t - dt <= 0.3 && count === 0 && body.pos.z > STAND - 0.02) {
          tell(pull < 5 ? 'The hand is empty. Pull the cable to close the fingers, then lift.' : 'It stayed on the stand. Pull the cable harder.');
        }
        const back = turn > 0 ? ' One comes back.' : '';
        if (crushed > 0) {
          viz.puff(body.pos, undefined, { count: 14, size: 0.02, spread: 0.3 });
          viz.pop('Crushed', body.pos, 'danger');
          sfx('thud');
          tell((locked ? 'Crushed: few spots carry all the force. Open the hand.' : 'Too much pull. Open the hand and try less.') + back);
          body.place(seat.set(-0.12, -0.03, 0.04));
          ready = false;
          missed = true;
        } else if (body.pos.z < STAND - 0.02) {
          tell((locked ? 'Lost it: stiff fingers only pinch the sides. Open the hand.' : 'It slipped out. Open the hand and pull harder.') + back);
          sfx('thud', 0.5);
          ready = false;
          missed = true;
        } else if (meter === 1) {
          spread[turn] = count;
          if (body === pear.body) hard = top;
          viz.pop('Held', body.pos, 'goal');
          sfx('ding');
          body.place(seat.set(KEPT[turn][0], KEPT[turn][1], things[turn].high + 0.004));
          turn++;
          kept(false);
          meter = 0;
          ready = false;
          if (turn < things.length) tell('Well held. Open the hand for the next one.');
        }
      },
      progress: () => Math.min(1, (turn + meter) / things.length),
      frame() {
        spots.set(count);
        press.set(hardest);
        const limit = things[Math.min(turn, last)].crush;
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i], shade = part.touch > 0.05 ? Math.min(5, 1 + Math.floor((4 * part.touch) / limit)) : 0;
          if (shade === part.shown) continue;
          part.shown = shade;
          viz.tint(part.name, PRESSED[shade], shade ? 0.25 : 0);
        }
        face.mood = turn === things.length ? 'happy' : !ready ? 'worried' : t > 0 ? 'dizzy' : 'calm';
      },
      live(n) {
        n.S = all;
        n.n = count;
        n.p = count ? all / count : 0;
        n.free = locked ? 0 : 1;
        n.crush = things[Math.min(turn, last)].crush;
        n.weight = things[Math.min(turn, last)].body.mass * 9.81;
        [n.n0, n.n1, n.n2] = spread;
        n.hard0 = hard;
        return count ? undefined : { unknown: ['S', 'p'] };
      },
    };
  },
  *solution(s) {
    const pulls = { pear: 34, bone: 37, rock: 54 };
    s.say('Locked joints only pinch the sides.');
    yield s.set('pull', 33, 1.5);
    yield s.wait(0.6);
    yield s.hold('lift', 2.5);
    s.say('Free joints: each part closes until it touches, so they wrap.');
    yield s.set('pull', 0, 0.3);
    yield s.set('joints', 'free', 0.6);
    for (let i = 0; i < THINGS.length; i++) {
      yield s.until(() => s.run.ready());
      const name = s.run.name();
      if (i > 0) s.say({ pear: 'Light but soft: pull gently.', bone: 'Thin and slippery: a little more than for the pear.', rock: 'Heavy but hard: pull much more.' }[name]);
      yield s.wait(0.3);
      yield s.set('pull', pulls[name], 1.5);
      yield s.wait(0.5);
      yield s.hold('lift', () => s.run.turn() > i);
      yield s.wait(0.5);
      yield s.set('pull', 0, 0.5);
    }
  },
});
