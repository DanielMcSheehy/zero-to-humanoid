import { CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Shape, ShapeGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';

const RAD = Math.PI / 180;
const UPPER = 0.3, FORE = 0.34; // metres: shoulder to elbow, elbow to the brass tip
const X = -0.2, HIGH = 0.42; // the shoulder
const EDGE = 0.12, END = 0.5, TOP = 0.98, HEM = 0.12; // the curtain: both sides, rail and lower end
const APPLES = 5, PRICKS = 2; // apples to pick, cacti for each
const APPLE = 0.032, CACTUS = 0.026, SKIN = 0.02; // radii, and half the thickness of the forearm
const REACH = 0.045, HOLD = 0.4; // the hand must stay this near, for so many seconds
const FOLDED = -150; // degrees: with this elbow the hand is never behind the curtain
const CLEAR = 0.085; // metres that the easy way keeps from every cactus

interface Spot { x: number; z: number }
const elbowAt = (a: number, out: Spot) => {
  out.x = X + UPPER * Math.cos(a * RAD);
  out.z = HIGH + UPPER * Math.sin(a * RAD);
  return out;
};
/** Where the hand is. The elbow angle counts from the upper arm. */
const handAt = (a: number, b: number): Spot => {
  const p = elbowAt(a, { x: 0, z: 0 });
  p.x += FORE * Math.cos((a + b) * RAD);
  p.z += FORE * Math.sin((a + b) * RAD);
  return p;
};
/** How near the line from p to q comes to c. */
function gap(c: Spot, px: number, pz: number, qx: number, qz: number): number {
  const dx = qx - px, dz = qz - pz, k = Math.max(0, Math.min(1, ((c.x - px) * dx + (c.z - pz) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px + k * dx - c.x, pz + k * dz - c.z);
}
/** How near the forearm comes to c while only the elbow unfolds to b. */
function sweep(c: Spot, a: number, b: number): number {
  const e = elbowAt(a, { x: 0, z: 0 });
  let least = Infinity;
  for (let k = FOLDED; k < b + 5; k += 5) {
    const h = handAt(a, Math.min(k, b));
    least = Math.min(least, gap(c, e.x, e.z, h.x, h.z));
  }
  return least;
}

const model = planarArm({ links: [UPPER, FORE - 0.05], pos: [X, 0, 0], height: HIGH, home: [100, FOLDED], limits: [[-30, 150], [FOLDED, 0]] });
const spikes = [0, 45, 90, 135].map((a) => `<geom type="capsule" size=".004" fromto="${-0.04 * Math.cos(a * RAD)} 0 ${-0.04 * Math.sin(a * RAD)} ${0.04 * Math.cos(a * RAD)} 0 ${0.04 * Math.sin(a * RAD)}" material="shell"/>`).join('');

export default defineChallenge({
  hook: 'Behind the curtain you cannot see the hand. Your joints still know.',
  goal: 'Hold the hand at an apple to pick it. Get 5, and keep off the cacti!',
  why: 'A robot has no eyes in its hand. It works out where the hand is from its joint angles, a thousand times a second.',
  hints: [
    'The shoulder swings the whole arm, the elbow only the forearm. Try it without curtain.',
    'Look at the elbow and at the way the forearm leaves it. The hand is one forearm further.',
    'Fold the elbow, aim with the shoulder, then unfold. So only the forearm sweeps.',
  ],
  camera: { from: [0.02, -1.9, 0.85], look: [0.02, 0, 0.47] },
  mat: { size: [1.2, 0.6] },
  controls: {
    shoulder: { type: 'slider', label: 'Shoulder', min: -30, max: 150, value: 100, step: 1, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    elbow: { type: 'slider', label: 'Elbow', min: FOLDED, max: 0, value: FOLDED, step: 1, unit: '°', keys: ['ArrowDown', 'ArrowUp'] },
  },
  // Apples meet only the floor, so that they never roll along the arm.
  mjcf: bench(`${model.xml}<worldbody>
    ${[EDGE - 0.012, END + 0.012].map((x) => `<geom type="cylinder" size=".008 ${TOP / 2}" pos="${x} .05 ${TOP / 2}" material="graphite" contype="0" conaffinity="0"/>`).join('')}
    <geom type="box" size="${(END - EDGE) / 2 + 0.03} .02 .022" pos="${(EDGE + END) / 2} -.06 ${TOP + 0.02}" material="wood" contype="0" conaffinity="0"/>
    ${Array.from({ length: APPLES }, (_, i) => `<body name="apple_${i}" pos="${0.2 + 0.06 * i} -6 .04"><freejoint/>
      <geom type="sphere" size="${APPLE}" mass=".1" contype="0" conaffinity="1" condim="6" friction="1 .005 .002" material="goal"/>
      <geom type="capsule" size=".004" fromto="0 0 ${APPLE - 0.004} .006 0 ${APPLE + 0.012}" mass=".001" contype="0" conaffinity="0" material="wood"/></body>`).join('')}
    ${Array.from({ length: PRICKS }, (_, i) => `<body name="cactus_${i}" mocap="true" pos="${i} -6 0"><geom type="sphere" size="${CACTUS}" rgba=".85 .12 .27 1"/>${spikes}</body>`).join('').replaceAll('<geom ', '<geom contype="0" conaffinity="0" ')}
  </worldbody>`),

  start({ sim, viz, controls, tell, sfx, rng }) {
    const arm = openArm({ sim, viz }, model), base = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    arm.speed = 1.9;
    arm.accel = 16;
    const apples = Array.from({ length: APPLES }, (_, i) => sim.body(`apple_${i}`)), cacti = Array.from({ length: PRICKS }, (_, i) => sim.body(`cactus_${i}`));
    const want = arm.goal.slice(), elbow = arm.elbow!, tip = arm.tip, at = new Vector3(), away = new Vector3();

    // The curtain is cloth that rolls up. What hangs behind it is painted on its front.
    const cloth = viz.add(new Group()), blue = new MeshStandardMaterial({ color: 0x7f8fc4, roughness: 0.95 }), folds = 12, wide = (END - EDGE) / folds;
    cloth.position.set(EDGE, -0.075, TOP);
    for (let i = 0; i < folds; i++) {
      const fold = new Mesh(new CylinderGeometry(wide * 0.56, wide * 0.56, 1, 14).rotateX(Math.PI / 2).translate(0, 0, -0.5), blue);
      fold.position.x = (i + 0.5) * wide;
      fold.scale.y = 0.5;
      cloth.add(fold);
    }
    const star = new Shape();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 0.026 : 0.046, a = (i * Math.PI) / 8;
      if (i === 0) star.moveTo(r, 0);
      else star.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    const paint = (shape: ShapeGeometry | CircleGeometry, color: number) => {
      const mark = viz.add(new Mesh(shape.rotateX(Math.PI / 2), new MeshBasicMaterial({ color, depthTest: false, transparent: true })));
      mark.renderOrder = 5;
      return mark;
    };
    const red = cacti.map(() => paint(new ShapeGeometry(star), QUANTITY.danger)), green = paint(new CircleGeometry(APPLE * 1.15, 32), QUANTITY.goal);
    // The shadow of the forearm on the table would give the hand away.
    const hidden = ['arm_link2', 'arm_mount'].flatMap((name) => viz.scene.geomsOf(sim.body(name).id)).map((id) => viz.scene.meshes[id]!);
    const names = [viz.label('', 'player'), viz.label('', 'signal')], bends = [viz.twist('signal', { full: 2 * Math.PI, radius: 0.075 }), viz.twist('signal', { full: 2 * Math.PI, radius: 0.075 })];

    const apple = { x: 0, z: 0 }, pricks = cacti.map(() => ({ x: 0, z: 0 })), pose = { a: 0, b: 0 }, won = { a: 0, b: 0 };
    let picked = 0, open = 1, pause = 0, held = 0, ouch = false, close = false;

    /** The next apple. Folding, aiming and unfolding always gets there; swinging a stretched arm over meets a cactus. */
    const deal = () => {
      const a0 = arm.joints[0].pos / RAD, b0 = arm.joints[1].pos / RAD, last = { ...apple };
      const free = (c: Spot) => c.x > EDGE + 0.05 && c.x < END - 0.05 && c.z > HEM + 0.06 && c.z < TOP - 0.08
        && Math.hypot(c.x - apple.x, c.z - apple.z) > 0.11 && sweep(c, pose.a, pose.b) > CLEAR && sweep(c, a0, b0) > CLEAR;
      for (let tries = 0; tries < 3000; tries++) {
        pose.a = rng.range(-10, 105);
        pose.b = rng.range(-125, -20);
        Object.assign(apple, handAt(pose.a, pose.b));
        if (apple.x < EDGE + 0.08 || apple.x > END - 0.06 || apple.z < HEM + 0.08 || apple.z > TOP - 0.1 || Math.hypot(apple.x - last.x, apple.z - last.z) < 0.18) continue;
        if (Math.hypot(apple.x - tip.pos.x, apple.z - tip.pos.z) < 0.15) continue;
        // On both sides of the way that the hand takes when only the shoulder turns.
        let found = 0;
        for (let k = 0; k < 12 && found < PRICKS; k++) {
          Object.assign(pricks[found], handAt(pose.a + (found ? -1 : 1) * rng.range(18, 36), pose.b + rng.range(-8, 8)));
          if (free(pricks[found]) && (found === 0 || Math.hypot(pricks[1].x - pricks[0].x, pricks[1].z - pricks[0].z) > 0.12)) found++;
        }
        if (found === PRICKS) break;
      }
      pricks.forEach((c, i) => cacti[i].place(at.set(c.x, 0, c.z)));
      sfx('pop', 0.6);
    };
    deal();

    return {
      picked: () => picked,
      ready: () => pause <= 0 && picked < APPLES,
      /** Joint angles that reach the apple, for the solution. */
      pose,
      step(dt) {
        want[0] = controls.shoulder.value * RAD;
        want[1] = controls.elbow.value * RAD;
        arm.toJoints(want);
        arm.step();
        const closed = picked > 0 && picked < APPLES && !ouch;
        open = Math.max(0, Math.min(1, open + (closed ? -1.4 : 2.5) * dt));
        if (picked < APPLES && !close) apples[picked].place(at.set(apple.x, 0, apple.z));
        if (pause > 0) {
          pause -= dt;
          if (pause <= 0 && picked < APPLES) {
            ouch = close = false;
            deal();
          }
          return;
        }
        if (picked === APPLES) return;
        for (const c of pricks) {
          if (gap(c, elbow.pos.x, elbow.pos.z, tip.pos.x, tip.pos.z) > CACTUS + SKIN) continue;
          ouch = true;
          pause = 2;
          held = 0;
          viz.pop('Ouch!', at.set(c.x, -0.1, c.z), 'danger');
          sfx('fail', 0.5);
          tell(picked ? 'Look where your forearm really was. Then here comes another apple.' : 'The whole forearm counts, not only the hand. Fold the elbow before you swing.');
          return;
        }
        if (Math.hypot(tip.pos.x - apple.x, tip.pos.z - apple.z) > REACH) {
          held = 0;
          return;
        }
        if (held === 0) sfx('tap', 0.6);
        if ((held += dt) < HOLD) return;
        held = 0;
        won.a = arm.joints[0].pos;
        won.b = arm.joints[1].pos;
        viz.pop('Got it!', at.set(apple.x, -0.1, apple.z), 'goal');
        sfx('ding');
        picked++;
        close = true;
        pause = 0.8;
        if (picked === 1) tell('Now the curtain comes down. The apple and the cacti are painted on it.');
      },
      progress: () => picked / APPLES,
      live(n) {
        n.a = arm.joints[0].pos;
        n.b = arm.joints[1].pos;
        n.L_1 = UPPER;
        n.L_2 = FORE;
        n.x = UPPER * Math.cos(n.a) + FORE * Math.cos(n.a + n.b);
        n.hidden = open < 0.5 && tip.pos.x > EDGE ? 1 : 0;
        n.a1 = won.a / RAD;
        n.b1 = won.b / RAD;
        n.x1 = UPPER * Math.cos(won.a);
        n.x2 = FORE * Math.cos(won.a + won.b);
      },
      frame() {
        cloth.scale.z = (TOP - HEM) * (1 - 0.94 * open);
        const painted = open < 0.5 && !close && picked < APPLES;
        green.visible = painted;
        green.position.set(apple.x, 0, apple.z);
        green.scale.setScalar(1 + (0.6 * held) / HOLD);
        red.forEach((mark, i) => {
          mark.visible = painted;
          mark.position.set(pricks[i].x, 0, pricks[i].z);
        });
        for (const mesh of hidden) mesh.castShadow = open > 0.5;
        for (let i = 0; i < 2; i++) {
          const joint = arm.joints[i].pos / RAD, from = i ? arm.joints[0].pos : 0;
          at.copy(i ? elbow.pos : away.set(X, 0, HIGH)).setY(-0.07);
          bends[i].set(at, away.set(0, -joint * RAD, 0));
          names[i].text = `${i ? 'elbow' : 'shoulder'} ${String(Math.round(joint)).replace('-', '\u2212')}°`;
          names[i].at(at, i || from > 0 ? 0.12 : -0.12);
        }
        base.mood = picked === APPLES ? 'happy' : ouch ? 'dizzy' : open < 0.5 && tip.pos.x > EDGE ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const says = ['The elbow bends the forearm, the shoulder swings it all.', 'Curtain down. Fold the elbow, so that nothing swings behind it.', 'Aim the shoulder, then unfold until the hand is there.', 'The elbow shows where the forearm starts, and its bend where it points.', 'Once more, without seeing the hand.'];
    for (let n = 0; n < APPLES; n++) {
      yield s.until(() => s.run.picked() === n && s.run.ready());
      s.say(says[n]);
      yield s.wait(0.5);
      const { a, b } = s.run.pose;
      yield s.set('elbow', FOLDED, 1.2);
      yield s.until(() => s.sim.joint('arm_j2').pos < (FOLDED + 4) * RAD);
      yield s.set('shoulder', a, 1);
      yield s.wait(0.5);
      yield s.set('elbow', b, 1.2);
      yield s.until(() => s.run.picked() > n);
    }
  },
});
