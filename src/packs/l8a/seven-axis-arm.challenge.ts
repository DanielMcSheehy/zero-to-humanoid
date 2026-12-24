import { Mesh, MeshBasicMaterial, TorusGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { aim, openArm, sevenAxisArm, sixAxisArm } from '../../kits/arm/index.ts';

const BASE = -0.28, BUTTON = v(0.14, 0, 0.2);
const ARMS = { six: sixAxisArm({ pos: [BASE, 0, 0] }), seven: sevenAxisArm({ pos: [BASE, 0, 0] }) };
/** The elbow turns on a circle around the line from shoulder to wrist: its middle and size with the hand on the button. */
const MID = v(-0.057, 0, 0.293), SWING = 0.165;
const FROM = 0.5, TO = -0.6, SPEED = 0.19, MANY = 4; // MANY gates in a row
const BLOCKS = {
  front: '<geom type="box" size=".05 .085 .11" pos="0 -.205 .31" material="card"/>',
  back: '<geom type="box" size=".05 .085 .11" pos="0 .205 .31" material="card"/>',
  top: '<geom type="box" size=".05 .07 .06" pos="0 0 .5" material="card"/><geom type="box" size=".008 .008 .03" pos="0 0 .59" material="steel"/>',
};
/** The three kinds of gate: what each blocks, and the one side that stays free for the elbow. */
const GATES = [
  { shut: ['front', 'top'], free: 90 },
  { shut: ['back', 'top'], free: -90 },
  { shut: ['front', 'back'], free: 0 },
] as const;
const gate = (shut: readonly (keyof typeof BLOCKS)[], i: number) => `<body name="gate${i}" mocap="true" pos="${i === 0 ? FROM : 50 + i} 0 0">
  ${[-0.3, 0.3].map((y) => `<geom type="box" size=".008 .008 .31" pos="0 ${y} .31" material="steel"/><geom type="box" size=".05 .02 .008" pos="0 ${y} .008" material="graphite"/>`).join('')}
  <geom type="box" size=".008 .308 .008" pos="0 0 .625" material="steel"/>${shut.map((name) => BLOCKS[name]).join('')}</body>`;

export default defineChallenge({
  hook: 'The hand must stay on the button. The elbow is in the way.',
  goal: 'Hold the button so the gates roll. Let 4 in a row pass without a bump.',
  why: 'Seven joints, like a human arm: the elbow can avoid a shelf or a person while the hand keeps working.',
  hints: [
    'Six joints leave the elbow one place only. Take the arm with 7.',
    'The belt runs only while the hand presses. Swing the elbow with the slider meanwhile.',
    'Look for the side without a box: front, back or up. Swing there before the gate arrives.',
  ],
  camera: { from: [0.7, -1.38, 0.98], look: [-0.02, 0, 0.27] },
  mat: { size: [1.3, 0.8] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [BUTTON.x, 0, 0.3], z: [0.195, 0.45] },
    elbow: { type: 'slider', label: 'Elbow: front - up - back', min: -90, max: 90, value: 0, step: 5, unit: '°', keys: ['KeyQ', 'KeyE'] },
    arm: { type: 'choice', label: 'Joints', options: { six: '6', seven: '7' }, value: 'six', rebuild: true },
  },
  mjcf: ({ arm }) => bench(`${ARMS[arm.value].xml}<worldbody>
    <geom type="cylinder" size=".035 .09" pos="${BUTTON.x} 0 .09" material="shell"/><geom type="cylinder" size=".055 .008" pos="${BUTTON.x} 0 .008" material="graphite"/>
    <body name="button" pos="${BUTTON.x} 0 ${BUTTON.z}"><joint name="button" type="slide" axis="0 0 1" range="-.012 0" limited="true" stiffness="600" damping="8" armature=".05"/>
      <geom name="button" type="cylinder" size=".026 .012" mass=".05" material="rose"/></body>
    ${GATES.map((g, i) => gate(g.shut, i)).join('')}
  </worldbody>`),
  start({ sim, viz, hud, controls, tell, sfx, rng }) {
    const seven = controls.arm.value === 'seven', model = ARMS[controls.arm.value];
    const arm = openArm({ sim, viz }, model);
    const down = aim(v(0, 0, -1));
    arm.place(arm.solve(v(BUTTON.x, 0, 0.3), down).q.slice()); // above the button, also after a change of arm
    arm.show.axes(0.06, false); // seven numbers would hide the arm on a phone
    const extra = viz.label('Extra joint', 'signal'), hub = v(0, 0, 0);
    extra.visible = seven;
    const button = sim.joint('button'), base = sim.body('arm_base'), gates = GATES.map((_, i) => sim.body(`gate${i}`));
    const face = viz.face(base, v(...model.face), 0.04), pull = v(0, 0, 0);
    const slip = hud.gauge({ label: 'Hand moved', unit: 'mm', min: 0, max: 20, color: 'signal', digits: 1, goal: [0, 5] });
    const swung = hud.gauge({ label: 'Elbow moved', unit: 'cm', min: 0, max: 35, color: 'velocity', digits: 0 });
    const ring = viz.add(new Mesh(new TorusGeometry(SWING, 0.003, 8, 60), new MeshBasicMaterial({ color: QUANTITY.player, transparent: true, opacity: 0.6 })));
    ring.position.copy(MID);
    ring.lookAt(BUTTON.x, 0, BUTTON.z + 0.14);
    ring.visible = false;
    const pressed = v(0, 0, 0), elbowAt = v(0, 0, 0), spot = v(FROM, 0, 0);
    let turn = 0, back = false, down0 = false, bumps = 0, held = 0, front = 0, behind = 0, off = 0; // how far the elbow went to each side, and the hand from its place
    controls.elbow.enabled = seven;
    let kind = rng.int(2); // the first gate is shut above, where the elbow of six joints is
    /** Another gate rolls in from the right. */
    const next = (now: number) => {
      gates[kind].place(pull.set(60 + kind, 0, 0));
      kind = now;
      spot.x = FROM;
    };
    return {
      gate: () => turn,
      free: () => GATES[kind].free,
      rolled: () => FROM - spot.x,
      step(dt) {
        controls.elbow.enabled = seven;
        const a = (controls.elbow.value * Math.PI) / 180;
        pull.set(MID.x, Math.sin(a) * SWING, MID.z + Math.cos(a) * SWING);
        arm.toHand(controls.hand.value, down, seven ? pull : undefined);
        arm.step();
        const on = button.pos < -0.006;
        if (on !== down0) {
          down0 = on;
          sfx('tap');
          held = 0;
        }
        if (on && held < 0.4 && (held += dt) >= 0.4) { // measure from where the hand came to rest
          pressed.copy(arm.tip.pos);
          elbowAt.copy(arm.elbow!.pos);
        }
        if (seven && held >= 0.4) {
          off = Math.max(off, arm.tip.pos.distanceTo(pressed) * 1000);
          front = Math.min(front, a);
          behind = Math.max(behind, a);
        }
        if (turn === MANY) return;
        if (back) {
          spot.x = Math.min(FROM, spot.x + 0.8 * dt);
          if (spot.x === FROM) {
            back = false;
            next(rng.int(3));
          }
        } else if (sim.touching(gates[kind], base)) {
          const lost = turn > 0;
          back = true;
          turn = 0;
          sfx('thud');
          viz.pop('Bump!', arm.elbow!.pos, 'danger');
          if (bumps++ % 2 === 0 || lost) tell(seven ? `${lost ? 'Bump: count from one again' : 'Another gate comes'}. Look for its open side, and swing the elbow there first.` : 'Six joints: the elbow cannot move away.');
        } else if (on) spot.x -= SPEED * dt;
        if (spot.x < TO) {
          viz.puff(spot, undefined, { count: 6 });
          sfx('ding');
          turn++;
          next((kind + 1 + rng.int(2)) % 3); // never the same gap twice in a row
          if (turn === MANY) return;
        }
        gates[kind].place(spot);
      },
      progress: () => (turn === MANY ? 1 : (turn + (back ? 0 : (FROM - spot.x) / (FROM - TO + 0.05))) / MANY),
      live(n) {
        n.j = seven ? 7 : 6;
        n.k = n.j - 6;
        n.e = seven ? (controls.elbow.value * Math.PI) / 180 : 0;
        n.swung = behind - front;
        n.off = off;
      },
      frame() {
        arm.frame();
        if (seven) extra.at(hub.fromArray(sim.data.xanchor, 3 * arm.joints[2].id), 0.1);
        viz.tint('button', down0 ? QUANTITY.goal : 0xe8b4b8, down0 ? 0.5 : 0);
        slip.set(held >= 0.4 ? arm.tip.pos.distanceTo(pressed) * 1000 : 0);
        swung.set(held >= 0.4 ? arm.elbow!.pos.distanceTo(elbowAt) * 100 : 0);
        ring.visible = seven && down0;
        face.mood = back ? 'dizzy' : turn === MANY || down0 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const press = [BUTTON.x, 0, BUTTON.z + 0.008] as const;
    s.say('The hand presses, the belt rolls. But the elbow has no other place.');
    yield s.set('hand', press, 0.8);
    yield s.wait(3);
    s.say('Seven joints: the hand stays, the elbow is free to swing.');
    yield s.set('arm', 'seven');
    yield s.wait(1);
    for (let i = 0; i < MANY; i++) {
      const free = s.run.free();
      if (i > 0) s.say(free > 0 ? 'This one is open at the back. The hand does not move.' : free < 0 ? 'Now the front is open. The hand does not move.' : 'This one is open above.');
      yield s.set('elbow', free, 1.2);
      yield s.until(() => s.run.gate() > i);
    }
  },
});
