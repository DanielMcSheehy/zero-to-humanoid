import { CanvasTexture, CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import type { Viz } from '../../viz/viz.ts';
import { aim, Gripper, openArm, parallelGripper, sixAxisArm } from '../../kits/arm/index.ts';

const RAD = Math.PI / 180;
const STEP = 0.1; // metres: one square of the mat, and one step in a report
const ROUNDS = 4; // balls to find; an empty lid takes one back
const BASE = -0.32; // x of the arm
const HALF = 0.027, TALL = 0.05, HIGH = 0.17; // a lid: half its width, its height; how high the hand carries it
const LIDS = ['A', 'B', 'C', 'D', 'E'] as const;
const TURNS = [[90, -90, 180], [60, 120, -60, -120, 135], [30, -30, 45, -45, 150, -150, -135]] as const; // degrees, per level
const REPORTS = [[2, 1], [2, -1], [3, 1], [3, -1], [1, 2], [1, -2], [3, 2], [3, -2]] as const; // steps ahead, steps to the left

const model = sixAxisArm({ pos: [BASE, 0, 0], tool: parallelGripper() });

/** Red and green needles for the x and y of a frame, one step long, in the quiet colours of the arm kit. `through`: also seen behind the scout, when it looks away. */
function needles(size: number, through = false): Group {
  const group = new Group();
  [0xd9858c, 0x74bd9b].forEach((color, i) => {
    const material = new MeshBasicMaterial({ color, depthTest: !through, transparent: through });
    const rod = new Mesh(new CylinderGeometry(0.0075, 0.0075, size * 0.8, 12).translate(0, size * 0.4, 0), material), tip = new Mesh(new CylinderGeometry(0, 0.019, size * 0.26, 16).translate(0, size * 0.87, 0), material);
    if (i === 0) rod.rotation.z = tip.rotation.z = -Math.PI / 2;
    group.add(rod, tip);
  });
  return group;
}

/** A board with the 4x4 matrix. Tests run without a page, and there it stays blank. */
function board(viz: Viz, width: number, height: number) {
  const material = new MeshBasicMaterial(), mesh = viz.add(new Mesh(new PlaneGeometry(width, height).rotateX(Math.PI / 2), material));
  const canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas'), pen = canvas?.getContext('2d');
  let texture: CanvasTexture | undefined;
  if (canvas) {
    canvas.width = 640;
    canvas.height = Math.round((640 * height) / width);
    texture = material.map = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
  }
  return {
    mesh,
    show(m: Matrix4) {
      if (!canvas || !pen || !texture) return;
      const e = m.elements, top = 150, cell = 640 / 4, row = (canvas.height - top) / 4;
      pen.fillStyle = '#ffffff';
      pen.fillRect(0, 0, 640, canvas.height);
      pen.fillStyle = '#d5e3f3';
      pen.fillRect(8, top, 3 * cell - 12, 3 * row - 4);
      pen.fillStyle = '#f6dfc8';
      pen.fillRect(3 * cell + 4, top, cell - 12, 3 * row - 4);
      pen.fillStyle = '#27304f';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.font = '700 46px "Atkinson Hyperlegible Next Variable", sans-serif';
      pen.fillText('Scout, from the arm', 2 * cell, 0.27 * top);
      pen.fillText('turn', 1.5 * cell, 0.75 * top);
      pen.fillText('shift', 3.5 * cell, 0.75 * top);
      pen.font = '600 52px "Atkinson Hyperlegible Next Variable", sans-serif';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) pen.fillText((e[4 * c + r] + 0).toFixed(r === 3 ? 0 : 2).replace(/^-(0\.00)$/, '$1'), (c + 0.5) * cell, top + (r + 0.47) * row);
      texture.needsUpdate = true;
    },
  };
}

/** What to say under each lid: the right one, then those where the usual mistakes lead. */
const WHY = [
  '',
  'Empty. Ahead is where the scout looks, not where the arm looks.',
  'Empty. Left and right are those of the scout, not yours.',
  'Empty. Start at the scout, then walk its steps along its own arrows.',
  'Empty. First the steps ahead along red, then the steps to the side.',
];

const lid = (name: string, i: number) => `<body name="${name}" pos="${0.1 * i - 0.1} .1 ${TALL / 2}"><freejoint/>
  <geom type="box" size="${HALF} ${HALF} .003" pos="0 0 ${TALL / 2 - 0.003}" mass=".03" material="player"/>
  ${[[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, y]) => `<geom type="box" size="${x ? 0.0025 : HALF} ${x ? HALF : 0.0025} ${TALL / 2 - 0.003}" pos="${x * (HALF - 0.0025)} ${y * (HALF - 0.0025)} -.003" mass=".012" friction="1.2 .01 .001" material="wood"/>`).join('')}
</body>`;

const way = (x: number, y: number) => `${x} ahead, ${Math.abs(y)} ${y > 0 ? 'left' : 'right'}`;

export default defineChallenge({
  hook: 'The scout saw where the ball is. But it looks another way.',
  goal: 'Tap the lid with the ball under it. Find 4: an empty lid costs one.',
  why: 'Every robot chains matrices like this: base to joint, joint to camera, camera to object. One wrong link and it misses.',
  hints: [
    'Start at the scout, not at the arm. One step is one square, 10 cm.',
    'Ahead is along the red arrow of the scout, left is along its green arrow.',
    'Walk all steps along red first. Then turn to the green side, or away from it for right.',
  ],
  simplified: 'The scout is not simulated: it stands where we put it, and its report has no error.',
  camera: { from: [0.02, -0.92, 1.08], look: [0.02, 0.0, 0.05] },
  mat: { size: [1.05, 0.9] },
  controls: {
    pick: { type: 'grab', label: 'Tap', bodies: Object.fromEntries(LIDS.map((name) => [name, `Lid ${name}`])), tap: true, maxForce: 0.02, arrowScale: 0.001 },
  },
  mjcf: bench(`${model.xml}<worldbody>
    ${LIDS.map(lid).join('')}
    <body name="ball" pos="0 .1 .015"><freejoint/><geom type="sphere" size=".014" mass=".01" condim="6" friction="1 .01 .002" material="brass"/></body>
    <body name="scout" mocap="true" pos=".2 .1 0">
      <geom type="box" size=".032 .036 .018" pos="0 0 .03" material="sky" contype="0" conaffinity="0"/>
      <geom type="box" size=".028 .022 .02" pos="0 -.006 .068" material="shell" contype="0" conaffinity="0"/>
      ${[-1, 1].map((x) => `<geom type="cylinder" size=".016 .006" pos="${x * 0.036} 0 .016" euler="0 90 0" material="rubber" contype="0" conaffinity="0"/>`).join('')}
    </body>
  </worldbody>`),

  start({ sim, viz, controls, tell, sfx, rng }) {
    const arm = openArm({ sim, viz }, model), gripper = new Gripper(sim), face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    arm.handSpeed = 1.3;
    const lids = LIDS.map((name) => sim.body(name)), ball = sim.body('ball'), scout = sim.body('scout'), scoutFace = viz.face(scout, v(0, -0.029, 0.069), 0.034);
    const names = LIDS.map((name) => viz.label(name)), report = viz.label('').at(v(0.16, 0.45, 0.3)), own = viz.add(needles(0.07)), its = viz.add(needles(STEP, true)), plate = board(viz, 0.3, 0.272);
    own.position.set(BASE, -0.13, 0.008);
    plate.mesh.position.set(0.3, 0.45, 0.137);
    const Z = new Vector3(0, 0, 1), ONE = new Vector3(1, 1, 1), down = aim(v(0, 0, -1)), home = new Vector3(BASE + 0.15, 0.12, 0.4), // out of the way of the eyes
       goal = new Vector3(), at = new Vector3(), quat = new Quaternion(), still = new Quaternion(), pose = new Matrix4();
    const spots = LIDS.map(() => ({ x: 0, y: 0, lid: 0 })); // in the order of WHY
    const now = { x: 0, y: 0, turn: 0, steps: REPORTS[0] as readonly [number, number] }, won = { d: 0, turn: 0, x: 0, y: 0 };
    let found = 0, phase = 0, clock = 0, busy = false, chosen = 0, shown = false;

    /** Clear of the scout and of the lids before it, where the arm can pick it up, and not hidden behind the arm. */
    const fits = (places: readonly (readonly [number, number])[], i: number, x: number, y: number) => {
      const [a, b] = places[i], far = Math.hypot(a - BASE, b);
      return far > 0.19 && far < 0.54 && Math.abs(b) < 0.35 && a < 0.45 && (b < 0 || a > BASE + 0.1) && Math.hypot(a - x, b - y) > 0.09 && places.every(([e, f], k) => k >= i || Math.hypot(a - e, b - f) > 0.115);
    };
    /** A new place for the scout, a new report, and a lid for the right answer and for the usual mistakes. */
    const deal = () => {
      const before = now.steps;
      let turn = 0, steps = before;
      for (let tries = 0; tries < 6000; tries++) {
        if (tries % 150 === 0) { // enough places tried: this turn and this report do not fit on the table
          turn = rng.pick(TURNS[Math.min(found, 2)]);
          do steps = rng.pick(REPORTS); while (steps === before);
        }
        const [p, q] = steps, c = Math.cos(turn * RAD), s = Math.sin(turn * RAD), x = 0.05 * rng.int(11) - 0.1, y = 0.05 * rng.int(13) - 0.3;
        if (Math.hypot(x - BASE, y) < 0.2) continue;
        const walk = (a: number, b: number): [number, number] => [x + STEP * (a * c - b * s), y + STEP * (a * s + b * c)];
        const places: [number, number][] = [walk(p, q), [x + STEP * p, y + STEP * q], walk(p, -q), [BASE + STEP * p, STEP * q], walk(Math.abs(q), Math.sign(q) * p)];
        if (![0, 1, 2].every((i) => fits(places, i, x, y))) continue;
        for (const i of [3, 4]) for (let k = 0; k < 40 && !fits(places, i, x, y); k++) places[i] = [rng.range(-0.15, 0.4), rng.range(-0.33, 0.33)];
        if (!fits(places, 3, x, y) || !fits(places, 4, x, y)) continue;
        Object.assign(now, { x, y, turn, steps });
        const letters = [0, 1, 2, 3, 4], right = letters.splice((spots[0].lid + 1 + rng.int(4)) % 5, 1)[0]; // never the same letter twice in a row
        places.forEach(([a, b], i) => Object.assign(spots[i], { x: a, y: b, lid: i === 0 ? right : letters.splice(rng.int(letters.length), 1)[0] }));
        break;
      }
      for (const spot of spots) lids[spot.lid].place(at.set(spot.x, spot.y, TALL / 2 + 0.001), still);
      ball.place(at.set(spots[0].x, spots[0].y, 0.0145), still);
      // The scout looks along its own -y, and ahead is the x of its frame.
      scout.place(at.set(now.x, now.y, 0), quat.setFromAxisAngle(Z, now.turn * RAD + Math.PI / 2));
      its.position.set(now.x, now.y, 0.008);
      its.quaternion.setFromAxisAngle(Z, now.turn * RAD);
      plate.show(pose.compose(at.set(now.x - BASE, now.y, 0), its.quaternion, ONE));
      report.text = `Scout: "${way(...now.steps)}"`;
      shown = false;
    };
    deal();
    const next = () => {
      phase++;
      clock = 0;
    };

    return {
      found: () => found,
      free: () => controls.pick.enabled,
      /** The lid over the ball, for the solution. */
      right: () => LIDS[spots[0].lid],
      now,
      step(dt) {
        clock += dt;
        controls.pick.enabled = !busy && found < ROUNDS && clock > 0.25;
        if (!busy) {
          gripper.open();
          arm.toHand(home, down);
          const { body } = controls.pick.value;
          if (controls.pick.enabled && body) {
            busy = true;
            phase = clock = 0;
            chosen = spots.findIndex((spot) => LIDS[spot.lid] === body);
            goal.set(spots[chosen].x, spots[chosen].y, 0);
            sfx('tap');
          }
          arm.step();
          return;
        }
        const near = arm.tip.pos.distanceTo(at) < 0.01, up = (near && clock > 0.15) || clock > 2.5;
        if (phase === 0) {
          arm.toHand(at.copy(goal).setZ(HIGH), down);
          if (up) next();
        } else if (phase === 1) {
          arm.toHand(at.copy(goal).setZ(0.03), down);
          if (up) next();
        } else if (phase === 2) {
          gripper.close();
          if (clock > 0.35) next();
        } else if (phase === 3) {
          arm.toHand(at.copy(goal).setZ(HIGH), down);
          if (up) {
            shown = true;
            face.mood = scoutFace.mood = chosen === 0 ? 'happy' : 'worried';
            if (chosen === 0) {
              found++;
              Object.assign(won, { d: now.x - BASE, turn: now.turn, x: now.steps[0], y: now.steps[1] });
              sfx('ding');
              viz.pop('Found!', ball.pos, 'goal');
              if (found < ROUNDS) tell('The scout drives on and looks another way.');
            } else {
              found = Math.max(0, found - 1);
              sfx('fail', 0.4);
              viz.pop('Empty', at.copy(goal).setZ(0.03), 'danger');
              tell(WHY[chosen]);
            }
            next();
          }
        } else if (phase === 4) {
          if (clock > 1.1) next();
        } else if (phase === 5) {
          arm.toHand(at.copy(goal).setZ(0.033), down);
          if (up) next();
        } else if (phase === 6) {
          gripper.open();
          if (clock > 0.25) next();
        } else {
          arm.toHand(at.copy(goal).setZ(HIGH), down);
          if (up) {
            busy = false;
            clock = 0;
            if (found < ROUNDS) {
              deal();
              face.mood = scoutFace.mood = 'calm';
              sfx('pop');
            }
          }
        }
        arm.step();
      },
      progress: () => found / ROUNDS,
      live(n) {
        // The sum for the ball is shown only when a lid is up. Before that it is the place of the scout itself.
        n.x = shown ? now.steps[0] * STEP : 0;
        n.y = shown ? now.steps[1] * STEP : 0;
        n.a = now.turn * RAD;
        n.d = now.x - BASE;
        n.X = n.x * Math.cos(n.a) - n.y * Math.sin(n.a) + n.d;
        n.shown = shown ? 1 : 0;
        n.p = now.steps[0];
        n.q = now.steps[1];
        n.d1 = won.d;
        n.a1 = won.turn;
        n.p1 = won.x;
        n.q1 = won.y;
        n.X1 = STEP * (won.x * Math.cos(won.turn * RAD) - won.y * Math.sin(won.turn * RAD)) + won.d;
      },
      frame() {
        for (let i = 0; i < 5; i++) names[i].at(lids[i].pos, 0.03);
      },
    };
  },

  *solution(s) {
    const says = ['Start at the scout. Ahead is along red, left is along green.', 'The scout has turned, and its arrows with it.', 'Always the same: its shift, its turn, then its steps.', 'Red for ahead, green for left.'];
    for (let n = 1; n <= ROUNDS; n++) {
      yield s.until(() => s.run.free());
      s.say(says[n - 1]);
      yield s.wait(1.2);
      const name = s.run.right();
      yield s.drag('pick', name, s.sim.body(name).pos.clone(), 0.1);
      yield s.drop('pick');
      yield s.until(() => s.run.found() === n);
    }
  },
});
