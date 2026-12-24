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
const EVERY = 1.7; // s between balls
const WHITE = 0xf5f6fa;

/** Pull (N) of a braided muscle at a pressure (kPa), shortened by a share of its length: the McKibben formula. */
const pull = (kpa: number, short: number) => Math.max(0, kpa * 1000 * AREA * (A * (1 - short) ** 2 - B));
/** How much the pull drops per metre it shortens (N/m): the stiffness of the air spring. */
const stiffness = (kpa: number, short: number) => (kpa * 1000 * AREA * 2 * A * (1 - short)) / LENGTH;

export default defineChallenge({
  hook: 'No motor here. Just two tubes, a braid and some air.',
  goal: 'Hold the hand in the green ball while the ball knocks it.',
  why: 'Air muscles are light, strong and gentle. Like yours, they only pull, so they work in pairs.',
  hints: ['Air makes a tube fat, and the braid makes a fat tube short.', 'One muscle alone is springy. Pump the other one too: they pull against each other.', 'Back muscle at about 120 kPa, then add front air until the arm is level.'],
  simplified: 'Air and braid are a formula (the McKibben model). MuJoCo moves the arm and the ball.',
  camera: { from: [0.1, -1.9, 0.95], look: [0.1, 0, 0.52] },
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
        <joint name="elbow" axis="0 -1 0" range="0 125" damping=".25"/>
        <geom type="cylinder" size="${PULLEY - 0.003} .014" euler="90 0 0" mass=".15" material="brass"/>
        <geom type="cylinder" size=".016 .075" pos="0 .02 0" euler="90 0 0" mass=".05" material="graphite" contype="0" conaffinity="0"/>
        <geom type="capsule" size=".017" fromto="0 0 -.03 0 0 ${-FOREARM + 0.05}" mass=".25" material="shell"/>
        <geom name="hand" type="sphere" size=".05" pos="0 0 ${-FOREARM}" mass="1.4" material="sky" solref=".006 1"/>
        <site name="hand" pos="0 0 ${-FOREARM}"/>
      </body>
      <body name="ball" pos="${FOREARM} 0 ${DROP}"><freejoint/><geom type="sphere" size=".035" mass=".45" material="rubber" solref=".006 .6"/></body>
    </worldbody>`),
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const elbow = sim.joint('elbow'), hand = sim.site('hand'), handGeom = sim.geom('hand'), ball = sim.body('ball');
    const face = viz.face(sim.body('robot'), v(0, -0.077, 0), 0.055);
    const target = v(FOREARM, 0, ELBOW), zone = viz.zone('ball', v(0.075, 0, 0), target), steady = hold(6);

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
    const shorter = hud.gauge({ label: 'Front shorter', unit: '%', min: 0, max: 30, color: 'signal' });
    const firm = hud.gauge({ label: 'Firmness', unit: 'N/cm', min: 0, max: 4, digits: 1, color: 'force' });

    const nest = v(FOREARM, -0.008, DROP), knockAt = new Vector3();
    let wait = 0.9, falling = false, hit = false, held = 0, wasIn = false, low = 0;
    return {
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
        const inside = zone.contains(hand.pos), full = controls.front.value > 285;
        low = full && !inside && !falling && hand.pos.z < target.z ? low + dt : 0;
        if (low > 1.5) {
          low = -6;
          tell('The front is full and the hand hangs too low. Let air out of the back.');
        }
        if (wasIn && !inside && falling && hit) {
          tell(controls.back.value < 60 ? 'Knocked away: one muscle alone is springy.'
            : full ? 'Knocked away: the front is full. Let a little air out of the back.' : 'Knocked away: more air in both makes it firmer.');
          sfx('whoosh', 0.4);
          viz.pop('Too soft', hand.pos, 'danger');
        }
        wasIn = inside;
        // The next ball waits until the hand is in place.
        wait -= dt;
        if (falling && !hit && sim.touching(ball, handGeom)) {
          hit = true;
          sfx('thud', 0.6);
          viz.puff(knockAt.copy(ball.pos).setZ(ball.pos.z - 0.035), undefined, { count: 5, size: 0.018 });
        }
        if (falling && wait <= 0) {
          falling = hit = false;
          wait = 0.4;
          viz.puff(nest, undefined, { count: 5, size: 0.025 });
        }
        if (!falling) {
          ball.place(nest);
          if (!inside) wait = 0.4;
          else if (wait <= 0) {
            falling = true;
            wait = EVERY - 0.4;
          }
        }
      },
      progress: () => (held = steady(zone.contains(hand.pos))),
      live(n) {
        const atHand = (PULLEY / FOREARM) ** 2 / 100, net = Math.max(0, front.force - back.force); // N/m of a muscle to N/cm at the hand
        n.k_front = stiffness(front.kpa, front.short) * atHand;
        n.k_back = stiffness(back.kpa, back.short) * atHand;
        n.k = n.k_front + n.k_back;
        n.front = front.force;
        n.back = back.force;
        n.alone = front.force > 0 ? (n.k_front * net) / front.force : 0; // with just enough air for the same lift
      },
      frame() {
        zone.fill = held;
        face.mood = held > 0.5 ? 'happy' : falling && !wasIn ? 'dizzy' : 'calm';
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
        shorter.set(front.short * 100);
        firm.set(((stiffness(front.kpa, front.short) + stiffness(back.kpa, back.short)) * (PULLEY / FOREARM) ** 2) / 100);
      },
    };
  },
  *solution(s) {
    s.say('Air in, tube fat, muscle short: the arm goes up.');
    yield s.set('front', 52, 1.5);
    yield s.wait(2.5);
    s.say('One muscle alone is springy. Pump the back one too.');
    yield s.all(s.set('back', 120, 1.5), s.set('front', 262, 1.5));
    yield s.wait(0.5);
    s.say('Now they pull against each other, and the arm is firm.');
    yield s.wait(8);
  },
});
