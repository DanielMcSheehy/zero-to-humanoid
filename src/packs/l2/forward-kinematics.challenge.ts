import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';

const RAD = Math.PI / 180;
const UPPER = 0.3, FORE = 0.26; // metres: shoulder to elbow, elbow to the magnet
const HIGH = 0.4; // the shoulder above the table
const FRONT = -0.085; // y of the ball and the bowl, in front of the arm
const BALL = 0.018, HALF = 0.078, WALL = 0.03; // the ball, and half the width and height of the bowl
const TRACK = 0.55; // how far the bowl slides to both sides

/** How far out the hand is, right of the shoulder. Each angle counts from the link before it. */
const reach = (a: number, b: number) => UPPER * Math.cos(a * RAD) + FORE * Math.cos((a + b) * RAD);

/**
 * All orders for the two joints, from easy to hard: first the forearm ends up level or upright, then any way.
 * Those that a common mistake would win as well are out: elbow angle from the floor, no elbow, no forearm.
 */
const ORDERS = [0, 1, 2].map((level) => {
  const found: (readonly [number, number])[] = [], step = level < 2 ? 30 : 15;
  for (let a = 30; a <= 150; a += step) for (let b = -150; b <= 150; b += step) {
    const x = reach(a, b), sum = a + b, plain = sum % 90 === 0;
    const slips = [UPPER * Math.cos(a * RAD) + FORE * Math.cos(b * RAD), (UPPER + FORE) * Math.cos(a * RAD), UPPER * Math.cos(a * RAD)];
    const high = HIGH + UPPER * Math.sin(a * RAD) + FORE * Math.sin(sum * RAD);
    if (b === 0 || high < 0.25 || Math.abs(x) > TRACK - 0.04 || plain !== (level === 0)) continue;
    if (level === 2 && ((a % 30 === 0 && b % 30 === 0) || (b % 30 !== 0 && b % 45 !== 0))) continue;
    if (slips.every((slip, i) => (level === 0 && i === 2) || Math.abs(slip - x) > 0.115)) found.push([a, b]);
  }
  return found;
});

// In the frame of the mount z points out of the arm and y at the viewer: a magnet that reaches out in front.
const magnet = {
  body: `<geom type="capsule" fromto="0 0 0 0 0 .02" size=".012" mass=".02" material="steel"/>
    <geom type="cylinder" fromto="0 0 .02 0 ${-FRONT - BALL} .02" size=".011" mass=".02" material="rose"/>`,
  tip: [0, -FRONT, 0.02] as const,
};
const model = planarArm({ links: [UPPER, FORE - 0.02], height: HIGH, home: [0, 0], tool: magnet });
const wall = (x: number, y: number, sx: number, sy: number) =>
  `<geom type="box" size="${sx} ${sy} ${WALL}" pos="${x} ${y} ${WALL}" material="mint"/>`;

export default defineChallenge({
  hook: 'Two joints, two angles. Where will the hand be?',
  goal: 'Slide the bowl to where the magnet will let go. Three catches in a row.',
  why: 'A robot has no eyes in its hand. It works out where the hand is from its joint angles, a thousand times a second.',
  hints: [
    'Turn the whole arm at the shoulder first. Then turn only the forearm at the elbow.',
    'The forearm points to the sum of both angles. The elbow counts on from the upper arm.',
    'Each link throws a shadow on the table. Lay both end to end, from the shoulder.',
  ],
  camera: { from: [0, -1.78, 0.85], look: [0, 0, 0.4] },
  mat: { size: [1.3, 0.6] },
  controls: {
    bowl: { type: 'handle', label: 'Bowl', at: [0.5, FRONT - HALF, 0.03], x: [-TRACK, TRACK], geoms: ['rim'] },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  // The bottom of the bowl goes deep into the table: a fast ball would pass through a thin one.
  // Bit 4: the ball meets only the bowl and the table, so that it never rolls along the arm.
  mjcf: bench(`${model.xml}<worldbody>
    <geom type="box" size="${TRACK + 0.08} .012 .003" pos="0 ${FRONT} .003" material="steel" contype="0" conaffinity="0"/>
    ${Array.from({ length: 11 }, (_, i) => `<geom type="box" size=".0015 ${i % 5 ? 0.02 : 0.032} .0035" pos="${(i - 5) / 10} ${FRONT} .0035" material="graphite" contype="0" conaffinity="0"/>`).join('')}
    <body name="bowl" mocap="true" pos=".5 ${FRONT} .006">
      <geom type="box" size="${HALF} ${HALF} .03" pos="0 0 -.022" material="mint"/>
      ${wall(-HALF, 0, 0.004, HALF)}${wall(HALF, 0, 0.004, HALF)}${wall(0, HALF, HALF, 0.004)}
      <geom name="rim" type="box" size="${HALF} .004 ${WALL}" pos="0 ${-HALF} ${WALL}" material="mint"/>
    </body>
    <body name="ball" pos="${UPPER + FORE} ${FRONT} ${HIGH}"><freejoint/>
      <geom name="ball" type="sphere" size="${BALL}" mass=".03" condim="6" friction="1 .005 .001" contype="1" conaffinity="4" material="brass"/>
    </body>
  </worldbody><equality><weld name="hold" body1="arm_link2" body2="ball" solref=".005 1"/></equality>`).replaceAll('material="mint"/>', 'material="mint" contype="4" conaffinity="4"/>'),

  start({ sim, viz, controls, tell, sfx, hold, rng }) {
    const arm = openArm({ sim, viz }, model), face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    arm.speed = 2.8;
    arm.accel = 14;
    const bowl = sim.body('bowl'), ball = sim.body('ball'), table = sim.geom('floor'), magnetOn = sim.equality('hold'), bowlFace = viz.face(bowl, v(0, -HALF - 0.006, 0.032), 0.04);
    const shoulder = v(0, FRONT, HIGH), at = new Vector3(), away = new Vector3(), axis = new Vector3(0, -1, 0);
    // The turns that are ordered, drawn at the arm before it moves, and a dial with a mark every 30 degrees.
    const twists = [viz.twist('signal', { full: 2 * Math.PI, radius: 0.085 }), viz.twist('signal', { full: 2 * Math.PI, radius: 0.085 })], names = [viz.label(''), viz.label('')];
    const dial = viz.add(new Group()), pale = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
    dial.position.set(0, 0.05, HIGH);
    dial.add(new Mesh(new TorusGeometry(UPPER, 0.0022, 6, 96).rotateX(Math.PI / 2), pale));
    for (let i = 0; i < 12; i++) {
      const mark = new Mesh(new CylinderGeometry(0.003, 0.003, i % 3 ? 0.03 : 0.055, 6), pale), a = i * 30 * RAD;
      mark.position.set(UPPER * Math.cos(a), 0, UPPER * Math.sin(a));
      mark.rotation.set(0, -a, Math.PI / 2, 'YXZ'); // a cylinder lies along its y: point it outwards
      dial.add(mark);
    }
    const plan = arm.goal.slice(), caught = hold(0.25);
    const won = { a: 0, b: 0, bowl: 0 }; // the last catch
    let order = ORDERS[0][0], catches = 0, phase: 'aim' | 'shoulder' | 'elbow' | 'drop' | 'back' = 'aim', clock = 0, spot = 0;

    /** The next order always ends somewhere else, so the bowl never waits in the right place. */
    const next = () => {
      const list = ORDERS[Math.min(catches, 2)], last = reach(...order);
      do order = rng.pick(list); while (Math.abs(reach(...order) - last) < 0.2);
    };
    order = rng.pick(ORDERS[0].filter((o) => Math.abs(reach(...o) - 0.5) > 0.2));
    const go = (to: typeof phase) => {
      phase = to;
      clock = 0;
    };
    const there = () => arm.joints.every((joint, i) => Math.abs(joint.pos - plan[i]) < 0.012 && Math.abs(joint.vel) < 0.06);

    return {
      aiming: () => phase === 'aim' && clock > 0.3,
      catches: () => catches,
      order: () => order,
      step(dt) {
        clock += dt;
        controls.go.enabled = controls.bowl.enabled = phase === 'aim' && catches < 3;
        if (phase === 'aim') spot = controls.bowl.value.x;
        bowl.place(at.set(spot, FRONT, 0.006));
        if (phase === 'aim') {
          if (controls.go.enabled && controls.go.value) {
            plan[0] = order[0] * RAD;
            sfx('whoosh', 0.4);
            go('shoulder');
          }
        } else if (phase === 'shoulder') { // one joint after the other, as the sum is made
          if (there()) {
            plan[1] = order[1] * RAD;
            go('elbow');
          }
        } else if (phase === 'elbow') {
          if (there() && clock > 0.3) {
            magnetOn.active = false;
            sfx('tap');
            go('drop');
          }
        } else if (phase === 'drop') {
          const { pos } = ball, over = Math.abs(pos.x - spot) < HALF && Math.abs(pos.y - FRONT) < HALF, inside = caught(over && pos.z < 0.05) === 1;
          if (inside || (!over && sim.touching(ball, table)) || clock > 3) {
            const [a, b] = order;
            if (inside) {
              catches++;
              Object.assign(won, { a, b, bowl: spot });
              sfx('ding');
              viz.pop('Caught!', pos, 'goal');
              if (catches < 3) tell('Next order. The hand ends up somewhere else.');
            } else {
              catches = 0;
              sfx('thud');
              viz.pop('Missed', pos, 'danger');
              tell(`Missed. The forearm pointed to ${a}° ${b < 0 ? '\u2212' : '+'} ${Math.abs(b)}° = ${String(a + b).replace('-', '\u2212')}°. Here is a new order.`);
            }
            face.mood = bowlFace.mood = inside ? 'happy' : 'worried';
            go('back');
          }
        } else if (clock > 0.9) { // time to see where it fell
          plan[0] = plan[1] = 0;
          if (there() && catches < 3) {
            ball.place(arm.tip.pos);
            magnetOn.active = true;
            next();
            face.mood = bowlFace.mood = 'calm';
            sfx('pop');
            go('aim');
          }
        }
        arm.toJoints(plan);
        arm.step();
      },
      progress: () => catches / 3,
      live(n) {
        n.a = arm.joints[0].pos;
        n.b = arm.joints[1].pos;
        n.L_1 = UPPER;
        n.L_2 = FORE;
        n.x = UPPER * Math.cos(n.a) + FORE * Math.cos(n.a + n.b);
        n.wait = phase === 'aim' ? 1 : 0;
        n.a1 = won.a;
        n.b1 = won.b;
        n.x1 = UPPER * Math.cos(won.a * RAD);
        n.x2 = FORE * Math.cos((won.a + won.b) * RAD);
        n.bowl = won.bowl;
      },
      frame() {
        const wait = phase === 'aim';
        for (let i = 0; i < 2; i++) {
          at.copy(shoulder as Vector3).setX(i * UPPER);
          twists[i].set(at, away.copy(axis).multiplyScalar(order[i] * RAD));
          names[i].at(at, order[i] < 0 ? 0.12 : -0.13);
          names[i].text = `${i ? 'elbow' : 'shoulder'} ${String(order[i]).replace('-', '\u2212')}°`;
          twists[i].visible = names[i].visible = wait && catches < 3;
        }
      },
    };
  },

  *solution(s) {
    for (let n = 1; n <= 3; n++) {
      yield s.until(() => s.run.aiming());
      const [a, b] = s.run.order();
      s.say(n === 1 ? 'Shoulder first, then the forearm: it points to the sum of both angles.' : n === 2 ? 'The shadows of both links, end to end, from the shoulder.' : 'A new order, the same sum.');
      yield s.set('bowl', [reach(a, b), 0, 0], 1.4);
      yield s.wait(0.3);
      yield s.tap('go');
      yield s.until(() => s.run.catches() === n);
    }
  },
});
