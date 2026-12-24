import { LatheGeometry, Mesh, MeshStandardMaterial, Vector2, Vector3 } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { bulge, Rod, Strands } from './l3b-soft-strands.ts';

// The braid: threads of fixed length wound around a tube. Fatter tube, shorter muscle.
const LENGTH = 0.34; // m, empty
const RADIUS = 0.015; // m, empty
const ANGLE = (25 * Math.PI) / 180; // between threads and axis, empty
const THREAD = LENGTH / Math.cos(ANGLE);
const TURNS = (THREAD * Math.sin(ANGLE)) / (2 * Math.PI * RADIUS);
const AREA = Math.PI * RADIUS ** 2, A = 3 / Math.tan(ANGLE) ** 2, B = 1 / Math.sin(ANGLE) ** 2;
const NECK = 0.45;

const PULLEY = 0.04, FULL = (125 * Math.PI) / 180; // elbow: pulley radius, range
const ELBOW = 0.46, TOP = 0.94, FOREARM = 0.32;
const FILL = 0.15; // s, how fast air flows in
const DROP = 1; // height the ball falls from
const EACH = 2, NEAR = 0.04, RING = 0.065; // balls to stop, and friends to give way to; m: how well to aim, and how far a ball may knock the hand
const PRESS = 8, GIVE = 0.08; // N of the friend's hand, and m that the arm must give way
const SETTLE = 1; // s that the hand keeps still before a visit
const ASIDE = 0.3; // m, where the friend waits behind the arm
const WEIGHT = 4.7; // N·m that hand and forearm ask of a level elbow
const WHITE = 0xf5f6fa;

/** Pull (N) of a braided muscle at a pressure (kPa), shortened by a share of its length: the McKibben formula. */
const pull = (kpa: number, short: number) => Math.max(0, kpa * 1000 * AREA * (A * (1 - short) ** 2 - B));
/** How much the pull drops per metre it shortens (N/m): the stiffness of the air spring. */
const stiffness = (kpa: number, short: number) => (kpa * 1000 * AREA * 2 * A * (1 - short)) / LENGTH;

export default defineChallenge({
  hook: 'No motor here. Just two tubes, a braid and some air.',
  goal: 'Hand in the ring: firm when a ball falls, soft when the friend presses.',
  why: 'Air muscles are light, strong and gentle. Like yours, they only pull, so they work in pairs.',
  hints: ['More front air lifts the hand, more back air lowers it.', 'Firm: air in both, so that they pull against each other. Soft: as little as you can.', 'Ball: back muscle at about 100 kPa. Friend: back muscle empty. Then lift with the front.'],
  simplified: 'Air and braid are a formula (the McKibben model). MuJoCo moves the arm, the ball and the friend.',
  camera: { from: [0.1, -2.1, 1], look: [0.1, 0, 0.58] },
  mat: { size: [1.2, 0.8] },
  controls: {
    front: { type: 'slider', label: 'Front muscle', min: 0, max: 300, value: 0, step: 1, unit: 'kPa', keys: ['ArrowDown', 'ArrowUp'] },
    back: { type: 'slider', label: 'Back muscle', min: 0, max: 300, value: 0, step: 1, unit: 'kPa', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <worldbody>
      <geom type="box" size=".16 .12 .02" pos="0 .05 .02" material="graphite"/>
      <geom type="box" size=".022 .018 .45" pos="0 .085 .47" material="steel"/>
      <body name="robot" pos="0 .03 ${TOP + 0.05}">
        <geom type="box" size=".1 .075 .05" material="shell"/>
        <geom type="capsule" size=".006" fromto=".06 0 .05 .06 0 .09" material="graphite"/>
        <geom type="sphere" size=".012" pos=".06 0 .1" material="sky"/>
      </body>
      <geom type="cylinder" size=".055 .008" pos="${FOREARM} 0 ${DROP + 0.05}" euler="0 0 0" material="graphite" contype="0" conaffinity="0"/>
      <geom type="box" size=".13 .01 .01" pos="${FOREARM / 2 + 0.03} .03 ${DROP + 0.05}" material="steel" contype="0" conaffinity="0"/>
      <body name="arm" pos="0 0 ${ELBOW}">
        <joint name="elbow" axis="0 -1 0" range="0 125" damping="1"/>
        <geom type="cylinder" size="${PULLEY - 0.003} .014" euler="90 0 0" mass=".15" material="brass"/>
        <geom type="cylinder" size=".016 .075" pos="0 .02 0" euler="90 0 0" mass=".05" material="graphite" contype="0" conaffinity="0"/>
        <geom type="capsule" size=".017" fromto="0 0 -.03 0 0 ${-FOREARM + 0.05}" mass=".25" material="shell"/>
        <geom name="hand" type="sphere" size=".05" pos="0 0 ${-FOREARM}" mass="1.4" material="sky" solref=".006 1" conaffinity="3"/>
        <site name="hand" pos="0 0 ${-FOREARM}"/>
      </body>
      <body name="ball" pos="${FOREARM} 0 ${DROP}"><freejoint/><geom type="sphere" size=".035" mass=".4" material="rubber" solref=".006 .6"/></body>
      <body name="friend" pos="${FOREARM} 0 ${DROP}" gravcomp="1">
        <joint name="aside" type="slide" axis="0 1 0"/><joint name="down" type="slide" axis="0 0 -1" damping="14"/>
        <geom type="box" size=".05 .04 .008" pos="0 0 -.035" mass=".1" material="graphite" contype="2" conaffinity="0" friction=".1"/>
        <geom type="cylinder" size=".012 .02" pos="0 0 -.01" mass=".05" material="steel" contype="0" conaffinity="0"/>
        <geom type="box" size=".05 .04 .035" pos="0 0 .04" mass=".15" material="mint" contype="0" conaffinity="0"/>
      </body>
    </worldbody>`),
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const elbow = sim.joint('elbow'), hand = sim.site('hand'), handGeom = sim.geom('hand'), ball = sim.body('ball');
    const friend = sim.body('friend'), aside = sim.joint('aside'), down = sim.joint('down');
    const face = viz.face(sim.body('robot'), v(0, -0.077, 0), 0.055), smile = viz.face(friend, v(0, -0.042, 0.04), 0.04);
    const target = v(FOREARM, 0, ELBOW), zone = viz.zone('ball', v(RING, 0, 0), target), give = viz.zone('box', v(0.07, 0.05, 0.002), v(0, 0, 0));
    const profile = Array.from({ length: 25 }, (_, i) => new Vector2(bulge(i / 24, NECK), i / 24));
    const muscles = [1, -1].map((side) => {
      const tube = viz.add(new Mesh(new LatheGeometry(profile, 28).rotateX(Math.PI / 2), new MeshStandardMaterial({ roughness: 0.5 })));
      tube.castShadow = true;
      const strands = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [{ way: 1 as const, start: i / 8 }, { way: -1 as const, start: i / 8 }]);
      const braid = new Strands({ strands, color: 0x343b52, segments: 36, neck: NECK }), cable = new Rod(0.004, 0x565d70);
      const caps = [new Rod(0.011, 0xc9a86a), new Rod(0.011, 0xc9a86a)];
      for (const part of [braid, cable, ...caps]) viz.add(part.object);
      const x = side * PULLEY;
      return {
        side, tube, braid, cable, caps, kpa: 0, short: 0, force: 0,
        top: v(x, 0, TOP - 0.02), end: v(x, 0, 0), low: v(x, 0, ELBOW), above: v(x, 0, TOP), below: v(x, 0, 0),
        arrow: viz.arrow('force', { scale: 0.00045, unit: 'N' }), from: v(x + side * 0.13, 0, ELBOW + 0.03), up: v(0, 0, 0),
      };
    });
    const [front, back] = muscles;
    const firm = hud.gauge({ label: 'Firmness', unit: 'N/cm', min: 0, max: 4, digits: 1, color: 'force' });

    const nest = v(FOREARM, -0.008, DROP), knockAt = new Vector3(), visitor = viz.label('', 'force'), above = v(FOREARM, 0, DROP + 0.1);
    let soft = false, phase: 'aim' | 'visit' | 'leave' = 'aim';
    let time = 0, hit = false, far = 0, sunk = 0, calm = 0, unhappy = 0; // of this visit
    const done = { ball: 0, friend: 0 }, firmFor = { ball: 0, friend: 0, front: 0, back: 0 };

    const mark = () => {
      zone.pos.copy(target);
      give.pos.copy(target).z -= GIVE + 0.05; // under the hand
    };
    /** The next visitor, and the hand somewhere else: never where the air of now would hold it. */
    const next = () => {
      soft = done.ball === EACH || (done.friend < EACH && rng.next() < 0.5);
      const before = target.z;
      do {
        const angle = (rng.range(74, 101) * Math.PI) / 180;
        target.set(FOREARM * Math.sin(angle), 0, ELBOW - FOREARM * Math.cos(angle));
      } while (Math.abs(target.z - before) < 0.035 || Math.abs(target.z - hand.pos.z) < 0.035);
      mark();
      visitor.text = soft ? 'friend, 8 N' : 'ball, 0.4 kg';
      phase = 'aim';
      time = far = sunk = 0;
      hit = false;
    };
    /** The visit is over. */
    const leave = (right: boolean, text: string) => {
      phase = 'leave';
      time = 0;
      const k = firmness();
      if (right) {
        firmFor[soft ? 'friend' : 'ball'] = k;
        if (!soft) Object.assign(firmFor, { front: front.force, back: back.force });
        done[soft ? 'friend' : 'ball']++;
        sfx('ding');
        viz.pop(soft ? 'Soft!' : 'Firm!', hand.pos, 'goal');
      } else {
        unhappy = 2;
        sfx('thud', 0.6);
        tell(text);
      }
    };
    const firmness = () => ((stiffness(front.kpa, front.short) + stiffness(back.kpa, back.short)) * (PULLEY / FOREARM) ** 2) / 100; // N/cm at the hand
    next();
    aside.pos = soft ? 0 : ASIDE;

    return {
      aiming: () => phase === 'aim',
      job: () => ({ soft, z: target.z }),
      done: () => done.ball + done.friend,
      step(dt) {
        front.kpa += ((controls.front.value - front.kpa) * dt) / FILL;
        back.kpa += ((controls.back.value - back.kpa) * dt) / FILL;
        // Cables run over the elbow pulley: the front muscle is short when the back one is long.
        front.short = (PULLEY * elbow.pos) / LENGTH;
        back.short = (PULLEY * (FULL - elbow.pos)) / LENGTH;
        for (const m of muscles) {
          m.force = pull(m.kpa, m.short);
          elbow.push(m.side * m.force * PULLEY);
        }
        time += dt;
        unhappy -= dt;
        const off = hand.pos.distanceTo(target), still = Math.abs(elbow.vel) < 0.15 && Math.abs(controls.front.value - front.kpa) + Math.abs(controls.back.value - back.kpa) < 3;
        calm = phase === 'aim' && off < NEAR && still ? calm + dt : 0;
        // Whoever waits comes as soon as the hand keeps still in the ring.
        if (calm > SETTLE) {
          phase = 'visit';
          time = 0;
          target.copy(hand.pos); // from here on, only what the visitor does counts
          mark();
          sfx('tap');
        }

        const visiting = phase === 'visit';
        if (!(visiting || (phase === 'leave' && !soft)) || soft) ball.place(soft ? knockAt.set(FOREARM, 0.4, 0.036) : nest);
        // The friend waits behind the arm, comes forward when it is its turn, and presses with its own weight.
        aside.pos = soft ? Math.max(0, aside.pos - 1.2 * dt) : Math.min(ASIDE, aside.pos + 1.2 * dt);
        aside.vel = 0;
        if (visiting && soft) down.push(PRESS);
        else {
          down.pos = Math.max(0, down.pos - 0.6 * dt);
          down.vel = 0;
        }

        if (visiting && !soft) {
          if (!hit && sim.touching(ball, handGeom)) {
            hit = true;
            sfx('thud', 0.6);
            viz.puff(knockAt.copy(ball.pos).setZ(ball.pos.z - 0.035), undefined, { count: 5, size: 0.018 });
          }
          if (hit) far = Math.max(far, off);
          if (far > RING) leave(false, `Knocked ${(100 * far).toFixed(0)} cm away: only ${firmness().toFixed(1)} N/cm firm. Another visitor.`);
          else if (time > 1.7) leave(true, '');
        } else if (visiting) {
          sunk = Math.max(sunk, target.z - hand.pos.z);
          if (sunk > GIVE) leave(true, '');
          else if (time > 2.4) leave(false, `Too firm for a friend: it gave way ${(100 * sunk).toFixed(0)} cm, not 8. Another visitor.`);
        } else if (phase === 'leave' && time > 0.9 && done.ball + done.friend < 2 * EACH) {
          viz.puff(nest, undefined, { count: 5, size: 0.025 });
          next();
        }
      },
      progress: () => (done.ball + done.friend + (phase === 'visit' ? Math.min(0.9, time / 2.4) : 0)) / (2 * EACH),
      live(n) {
        const atHand = (PULLEY / FOREARM) ** 2 / 100;
        n.k_front = stiffness(front.kpa, front.short) * atHand;
        n.k_back = stiffness(back.kpa, back.short) * atHand;
        n.k = n.k_front + n.k_back;
        n.soft = soft ? 1 : 0;
        n.ball = firmFor.ball;
        n.friend = firmFor.friend;
        n.front = firmFor.front;
        n.back = firmFor.back;
      },
      frame() {
        zone.fill = phase === 'visit' ? 1 : calm / SETTLE;
        give.visible = soft && phase !== 'leave';
        visitor.visible = phase === 'aim';
        visitor.at(above);
        face.mood = unhappy > 0 ? 'dizzy' : phase === 'leave' ? 'happy' : 'calm';
        smile.mood = phase === 'leave' && unhappy <= 0 ? 'happy' : unhappy > 0 ? 'worried' : 'calm';
        for (const m of muscles) {
          const length = LENGTH * (1 - m.short * Math.min(1, m.kpa / 8)), // an empty muscle hangs limp at full length
            cos = Math.min(0.999, length / THREAD);
          const radius = (THREAD * Math.sqrt(1 - cos * cos)) / (2 * Math.PI * TURNS);
          m.end.z = m.top.z - length;
          m.below.z = m.end.z - 0.02;
          m.tube.position.set(m.end.x, 0, m.end.z);
          m.tube.scale.set(radius, radius, length);
          m.tube.material.color.setHex(m.kpa < 3 ? WHITE : heat(0.1 + (0.9 * m.kpa) / 300));
          m.braid.set(m.end, m.top, radius, 0.0013, TURNS);
          m.caps[0].set(m.top, m.above);
          m.caps[1].set(m.below, m.end);
          m.cable.set(m.low, m.below);
          m.up.z = m.force;
          m.arrow.set(m.from, m.up);
        }
        firm.set(firmness());
      },
    };
  },
  *solution(s) {
    const says = { ball: 'A ball: air in both, so that they pull against each other.', friend: 'A friend: empty the back muscle, and the arm gives way.' };
    for (let i = 0; i < 2 * EACH; i++) {
      yield s.until(() => s.run.aiming());
      const { soft, z } = s.run.job(), angle = Math.acos((ELBOW - z) / FOREARM), kpa = soft ? 0 : 95;
      s.say(i < 2 ? says[soft ? 'friend' : 'ball'] : 'Another height, and again: firm or soft?');
      // The front must carry the weight and the pull of the back muscle.
      const load = (WEIGHT * Math.sin(angle)) / PULLEY + pull(kpa, (PULLEY * (FULL - angle)) / LENGTH);
      yield s.all(s.set('back', kpa, 1), s.set('front', load / pull(1, (PULLEY * angle) / LENGTH), 1));
      yield s.until(() => !s.run.aiming());
    }
    yield s.wait(4);
  },
});
