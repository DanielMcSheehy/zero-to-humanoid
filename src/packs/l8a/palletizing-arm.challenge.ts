import { bench, defineChallenge, v } from '@kit';
import { add, bar, DEG, GHOST, pin, text } from './l8a-parallel-parts.ts';
import type { Triple } from './l8a-parallel-parts.ts';

const S = { x: -0.42, z: 0.34 }; // the shoulder: both motors sit here
const UPPER = 0.38, FORE = 0.36, TAIL = 0.1, EAR = 0.08; // m
const DROP = 0.11; // from the wrist pin down to the suction pad
const BOX = { w: 0.07, h: 0.055, kg: 8 }; // half sizes
const PICK = { x: -0.08, top: 0.12 }, PALLET = { x: 0.2, top: 0.06 };
const PACE = 0.5; // m/s, top speed of the hand
const PEEL = 25; // degrees at which the suction pad loses a box
const FAR = 0.72, CLOSE = 0.29; // m from shoulder to wrist

/** World angles of upper arm and forearm that bring the wrist to x, z. The elbow points up. */
function solve(x: number, z: number, out: { upper: number; fore: number }): void {
  const dx = x - S.x, dz = z - S.z, d = Math.hypot(dx, dz);
  out.upper = Math.atan2(dz, dx) + Math.acos((UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d));
  out.fore = Math.atan2(dz - UPPER * Math.sin(out.upper), dx - UPPER * Math.cos(out.upper));
}
const HOME = { x: PICK.x, z: PICK.top + 2 * BOX.h + DROP + 0.07 };
const home = { upper: 0, fore: 0 };
solve(HOME.x, HOME.z, home);
const O: Triple = [0, 0, 0];
const U: Triple = [UPPER * Math.cos(home.upper), 0, UPPER * Math.sin(home.upper)], F: Triple = [FORE * Math.cos(home.fore), 0, FORE * Math.sin(home.fore)];
const back = add(O, F, -TAIL / FORE), left: Triple = [-EAR, 0, 0], up: Triple = [0, 0, EAR];
const FRONT: Triple = [0, -0.045, 0], BEHIND: Triple = [0, 0.045, 0];
const hinge = (name = '') => `<joint ${name && `name="${name}" `}axis="0 -1 0" armature=".02" damping=".3"/>`;

const palm = (joint: string) => `<body name="hand" pos="${text(F)}">${joint}
  ${pin(O, 0.022, 0.06)}<geom class="ghost" type="box" size=".014 .02 .04" pos="0 0 -.045" mass=".3" material="graphite"/>
  <geom class="ghost" type="box" size=".014 .02 .04" pos="0 0 .04" mass=".1" material="player"/>${pin(up, 0.013, 0.055)}
  <geom name="pad" type="box" size=".055 .05 .012" pos="0 0 ${-DROP + 0.012}" mass=".6" material="player"/>
  <site name="hand_ear" pos="${text(up)}"/></body>`;

const model = (rods: boolean) => `${GHOST}
  <worldbody>
    <body name="robot" pos="${S.x} .02 0">
      <geom type="box" size=".11 .1 .015" pos="0 0 .015" material="iron"/>
      <geom type="box" size=".075 .07 .11" pos="0 0 .14" material="shell"/>
      <geom class="ghost" type="box" size=".035 .02 .06" pos="0 .07 .31" material="shell"/>
      <geom class="ghost" type="box" size=".05 .012 .012" pos="-.045 .06 ${S.z}" material="iron"/>
    </body>
    <body name="upper" pos="${S.x} 0 ${S.z}">${hinge('shoulder')}
      ${bar(O, U, 0.026, 'sky', 2)}${pin(O, 0.04, 0.05)}
      <body name="fore" pos="${text(U)}">${hinge()}
        ${bar(back, F, 0.021, 'sky', 1.5)}${pin(O, 0.03, 0.05)}${pin(back, 0.013, 0.06)}
        <site name="tail" pos="${text(back)}"/>
        ${palm(rods ? hinge() : '')}
      </body>
      ${rods ? `<body name="ears" pos="${text(U)}">${hinge()}
        ${bar(add(O, FRONT), add(left, FRONT), 0.009, 'brass', 0.1)}${bar(add(left, FRONT), add(up, FRONT), 0.009, 'brass', 0.1)}${bar(add(up, FRONT), add(O, FRONT), 0.009, 'brass', 0.1)}
        <site name="ear_left" pos="${text(left)}"/>
        <body pos="${text(up)}">${hinge()}${bar(FRONT, add(F, FRONT), 0.009, 'brass', 0.25)}<site name="rod2" pos="${text(F)}"/></body>
      </body>` : ''}
    </body>
    <body name="crank" pos="${S.x} 0 ${S.z}">${hinge('crank')}
      ${bar(add(O, BEHIND), add(back, BEHIND), 0.012, 'steel', 0.3)}
      <body pos="${text(back)}">${hinge()}${bar(BEHIND, add(U, BEHIND), 0.009, 'steel', 0.3)}<site name="drive" pos="${text(U)}"/></body>
    </body>
    ${rods ? `<body pos="${text(add([S.x, 0, S.z], left))}">${hinge()}${pin(O, 0.013, 0.055)}${bar(FRONT, add(U, FRONT), 0.009, 'brass', 0.25)}<site name="rod1" pos="${text(U)}"/></body>` : ''}

    <geom type="box" size=".085 .36 .012" pos="${PICK.x} .24 ${PICK.top - 0.012}" material="steel"/>
    ${[-0.08, 0.24, 0.56].map((y) => `<geom type="box" size=".07 .012 ${(PICK.top - 0.024) / 2}" pos="${PICK.x} ${y} ${(PICK.top - 0.024) / 2}" material="iron"/>`).join('')}
    ${[-0.05, 0.05].map((x) => `<geom type="box" size=".03 .12 .022" pos="${PALLET.x + 1.3 * x} 0 .022" material="wood"/>`).join('')}
    <geom type="box" size=".115 .12 .008" pos="${PALLET.x} 0 .052" material="wood"/>
    ${[0, 1, 2].map((i) => `<body name="box${i}" pos="${PICK.x} ${0.2 * i} ${PICK.top + BOX.h + 0.001}"><freejoint/>
      <geom name="box${i}" type="box" size="${BOX.w} ${BOX.w} ${BOX.h}" mass="${BOX.kg}" material="card" friction=".8"/>
      <geom class="ghost" type="box" size=".014 ${BOX.w + 0.001} ${BOX.h + 0.001}" mass=".001" material="shell"/></body>`).join('')}
  </worldbody>
  <equality>
    <connect site1="drive" site2="tail" solref=".004 1"/>
    ${rods ? '<connect site1="rod1" site2="ear_left" solref=".004 1"/><connect site1="rod2" site2="hand_ear" solref=".004 1"/>' : ''}
    ${[0, 1, 2].map((i) => `<weld name="hold${i}" body1="hand" body2="box${i}" active="false" solref=".006 1"/>`).join('')}
  </equality>
  <actuator>
    <position name="shoulder" joint="shoulder" kp="9000" dampratio="1" forcerange="-400 400"/>
    <position name="crank" joint="crank" kp="9000" dampratio="1" forcerange="-400 400"/>
  </actuator>`;

export default defineChallenge({
  hook: 'Heavy boxes, two motors, and no motor in the wrist.',
  goal: 'Stack all three boxes on the pallet. Keep them level on the way.',
  why: 'The rods hold the tool level, so the wrist needs no motor to do it. Two more motors turn the base and the hand.',
  hints: ['With a locked wrist, the box tips when the arm moves. Try the rods.', 'Each rod runs parallel to an arm, so the hand keeps the angle of the base.', 'Lift the box above the stack first, then go right, then down. Then let go.'],
  simplified: 'The suction is simply on or off, and it loses a box that tips more than 25 degrees. Waiting boxes roll in by script.',
  camera: { from: [-0.06, -1.55, 0.81], look: [-0.08, 0, 0.33] },
  mat: { size: [1.1, 0.7] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [HOME.x, -0.1, HOME.z], x: [-0.16, 0.27], z: [0.27, 0.66], geoms: ['pad'] },
    grip: { type: 'toggle', label: 'Suction', key: 'Space' },
    rods: { type: 'toggle', label: 'Levelling rods', key: 'KeyE', rebuild: true },
  },
  mjcf: ({ rods }) => bench(model(rods.value)),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const shoulder = sim.actuator('shoulder'), crank = sim.actuator('crank'), pad = sim.geom('pad'), hand = sim.body('hand'), floor = sim.geom('floor');
    const boxes = [0, 1, 2].map((i) => sim.body(`box${i}`)), shapes = [0, 1, 2].map((i) => sim.geom(`box${i}`)), welds = [0, 1, 2].map((i) => sim.equality(`hold${i}`));
    const face = viz.face(sim.body('robot'), v(0, -0.072, 0.15), 0.055);
    const slot = viz.zone('box', v(BOX.w, BOX.w, BOX.h), v(PALLET.x, 0, PALLET.top + BOX.h));
    const tilt = hud.gauge({ label: 'Tilt of the hand', unit: '°', min: -60, max: 60, color: 'signal', goal: [-3, 3] });
    const labels = [viz.label('', 'signal'), viz.label('', 'signal')], at = v(0, 0, 0), axis = v(0, 0, 0), spot = v(0, 0, 0);
    const want = { ...HOME }, angle = { ...home };
    const settled = hold(0.4), standing = hold(0.6);
    let held = -1, stacked = 0, first = 0, y = 0, final = 0, wasOn = controls.grip.value, fell = false;
    let swung = 0, most = 0; // degrees that the forearm turned and the hand tipped with a box
    const lying = hold(1);

    /** Degrees between the up of a body and the real up; positive when it leans to the right. */
    const lean = (body: typeof hand) => {
      axis.set(0, 0, 1).applyQuaternion(body.quat);
      return Math.atan2(Math.hypot(axis.x, axis.y), axis.z) / DEG * Math.sign(axis.x || 1);
    };
    const placed = (i: number) => {
      const { pos } = boxes[i];
      return held !== i && Math.abs(pos.x - PALLET.x) < 0.04 && Math.abs(pos.z - PALLET.top - BOX.h * (2 * i + 1)) < 0.012 && Math.abs(lean(boxes[i])) < 3 && boxes[i].vel.length() < 0.03;
    };
    const release = () => {
      if (held >= 0) welds[held].active = false;
      held = -1;
    };
    return {
      held: () => held,
      stacked: () => stacked,
      step(dt) {
        // The wrist follows the knob, no faster than PACE and within reach.
        const goal = controls.hand.value, dx = goal.x - want.x, dz = goal.z - want.z, far = Math.hypot(dx, dz), k = Math.min(1, (PACE * dt) / (far || 1));
        want.x += dx * k;
        want.z += dz * k;
        const rx = want.x - S.x, rz = want.z - S.z, r = Math.hypot(rx, rz), fit = Math.min(FAR, Math.max(CLOSE, r)) / r;
        want.x = S.x + rx * fit;
        want.z = S.z + rz * fit;
        solve(want.x, want.z, angle);
        shoulder.ctrl = angle.upper - home.upper;
        crank.ctrl = angle.fore - home.fore;

        // The next box rolls in once the last one is gone.
        if (first < 2 && boxes[first].pos.x > PICK.x + 0.17 && held !== first) {
          first++;
          y = 0.2;
        }
        if (y > 0) {
          y = Math.max(0, y - 0.35 * dt);
          for (let i = first; i < 3; i++) boxes[i].place(spot.set(PICK.x, y + 0.2 * (i - first), PICK.top + BOX.h + 0.0005));
        }

        const on = controls.grip.value, leaning = Math.abs(lean(hand));
        if (!on) release();
        else if (held < 0 && y === 0) {
          for (let i = 0; i < 3; i++) if (sim.touching(pad, shapes[i]) && boxes[i].pos.z < pad.pos.z && leaning < 12) {
            held = i;
            welds[i].active = true;
            sfx('tap');
            break;
          }
          if (held < 0 && !wasOn) tell(leaning < 12 ? 'Nothing to hold here. Press the pad onto a box.' : 'The pad is tilted, so it cannot seal. What could keep the hand level?');
        } else if (held >= 0 && leaning > PEEL) {
          release();
          sfx('pop');
          tell('It tipped and slipped off. What could keep the hand level?');
        }
        wasOn = on;
        if (held >= 0) {
          swung = Math.max(swung, Math.abs(angle.fore - home.fore) / DEG);
          most = Math.max(most, leaning);
        }

        if (fell) return;
        for (let i = 0; i < 3; i++) if (sim.touching(shapes[i], floor)) {
          fell = true;
          sfx('thud');
          fail(controls.rods.value ? 'A box fell. Lift it over the stack, then lower it.' : 'The box fell: a locked wrist tips with the arm. Use the levelling rods.');
          return;
        }
        // A box that leans on something can never stand on the stack. Without rods the lost box itself says enough.
        let tipped = false;
        for (let i = 0; i < 3; i++) if (i !== held && Math.abs(lean(boxes[i])) > 15) tipped = true;
        if (lying(tipped && controls.rods.value) === 1) {
          fell = true;
          sfx('thud');
          fail('A box tipped over. Lower it straight onto the stack before you let go.');
          return;
        }
        if (stacked < 3 && settled(placed(stacked)) === 1) {
          stacked++;
          sfx('ding');
          viz.pop(`${stacked} of 3`, slot.pos, 'goal');
          if (stacked < 3) slot.pos.z += 2 * BOX.h;
        }
        final = standing(stacked === 3 && placed(0) && placed(1) && placed(2));
      },
      progress: () => final === 1 ? 1 : (stacked * 0.96) / 3,
      live(n) {
        n.fore = (angle.fore - home.fore) / DEG;
        n.tilt = lean(hand);
        n.swung = swung;
        n.most = most;
      },
      frame() {
        const now = lean(hand);
        tilt.set(now);
        slot.visible = stacked < 3;
        labels[0].number(angle.upper / DEG, '°').at(at.set(S.x + 0.1, -0.05, S.z - 0.04));
        labels[1].number(angle.fore / DEG, '°').at(at.set(S.x - 0.13, -0.05, S.z + 0.05));
        face.mood = stacked === 3 ? 'happy' : Math.abs(now) > 8 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const pick = PICK.top + 2 * BOX.h + DROP - 0.002;
    s.say('The wrist is locked to the arm.');
    yield s.set('hand', [PICK.x, 0, pick], 0.8);
    yield s.wait(0.2);
    yield s.set('grip', true);
    yield s.until(() => s.run.held() === 0);
    yield s.set('hand', [PICK.x + 0.02, 0, pick + 0.12], 0.8);
    s.say('Out it goes, and the box tips.');
    yield s.set('hand', [0, 0, pick + 0.12], 0.9);
    yield s.wait(0.8);
    yield s.set('grip', false);
    yield s.set('hand', [HOME.x, 0, HOME.z]);
    yield s.set('rods', true);
    s.say('Now rods parallel to the arms: the hand stays level.');
    yield s.wait(1);
    for (let i = 0; i < 3; i++) {
      const down = PALLET.top + 2 * BOX.h * (i + 1) + DROP;
      if (i === 1) s.say('Both arms turn, the hand does not.');
      yield s.set('hand', [PICK.x, 0, pick], 1);
      yield s.set('grip', true);
      yield s.until(() => s.run.held() === i);
      yield s.set('hand', [PICK.x, 0, Math.max(pick, down) + 0.05], 0.9);
      yield s.set('hand', [PALLET.x, 0, Math.max(pick, down) + 0.05], 1.3);
      yield s.set('hand', [PALLET.x, 0, down + 0.004], 1.1);
      yield s.wait(0.5);
      yield s.set('grip', false);
      yield s.wait(0.2);
      yield s.set('hand', [PALLET.x, 0, Math.max(pick, down) + 0.06], 0.6);
      yield s.until(() => s.run.stacked() > i);
      yield s.set('hand', [PICK.x, 0, Math.max(pick, down) + 0.06], 1.2);
    }
    yield s.wait(1);
  },
});
