import { bench, defineChallenge, v } from '@kit';
import { aim, Gripper, openArm, parallelGripper, planarArm, sevenAxisArm, sixAxisArm } from '../../kits/arm/index.ts';

/** Everything in the arm kit in one scene. Copy from here; the guide is src/kits/arm/README.md. */
const tool = parallelGripper();
const ARMS = {
  two: planarArm({ tool }),
  three: planarArm({ tool, links: [0.28, 0.24, 0.1] }),
  six: sixAxisArm({ tool }),
  seven: sevenAxisArm({ tool }),
};
const DISC = v(0.12, -0.28, 0.03);

export default defineChallenge({
  hook: 'Four arms, one hand to drag.',
  goal: 'This goal is far too long for the card and must therefore be rejected by the proof of the pack. With a 6- or 7-axis arm, put the block on the green disc.',
  why: 'Every robot arm turns "hand there" into joint angles, many times a second.',
  hints: ['Drag the yellow knob; the arm follows.', 'Go down over the block, close the gripper, then lift.', 'Open the gripper just above the disc.'],
  camera: { from: [0.35, -1.45, 0.85], look: [0.12, 0, 0.32] },
  mat: { size: [1.6, 1.2] },
  controls: {
    arm: { type: 'choice', label: 'Arm', options: { two: '2', three: '3', six: '6', seven: '7' }, value: 'six', rebuild: true },
    mode: { type: 'choice', label: 'Mode', options: { hand: 'Hand', joints: 'Joints', spring: 'Spring', float: 'Float' }, value: 'hand' },
    show: {
      type: 'choice', label: 'Show', value: 'axes',
      options: { axes: 'Axes', frames: 'Frames', reach: 'Reach', arrows: 'Jacobian', ellipse: 'Ellipse', ghost: 'Ghost' },
    },
    hand: { type: 'handle', label: 'Hand', at: [0.3, 0, 0.3], x: [-0.6, 0.8], y: [-0.5, 0.4], z: [0.026, 1] },
    grip: { type: 'toggle', label: 'Close gripper', key: 'Space' },
    elbow: { type: 'slider', label: 'Elbow', min: -1, max: 1, value: 0, keys: ['KeyQ', 'KeyE'] },
    stiffness: { type: 'slider', label: 'Stiffness', min: 50, max: 1000, value: 300, unit: 'N/m' },
    push: { type: 'grab', label: 'Push', bodies: { arm_mount: 'Push' }, maxForce: 30 },
  },

  // 1. An arm is a piece of MJCF. Put it next to the rest of the scene.
  mjcf: ({ arm }) => bench(`${ARMS[arm.value].xml}<worldbody>
    <body name="block" pos=".42 -.12 .025"><freejoint/><geom type="box" size=".025 .025 .025" mass=".15" material="wood"/></body>
    <body name="disc" pos="${DISC.x} ${DISC.y} 0"><geom type="cylinder" size=".075 .005" pos="0 0 .005" material="goal"/></body>
  </worldbody>`),

  start({ sim, viz, hud, controls, hold }) {
    const model = ARMS[controls.arm.value], planar = model.dims === 2, seven = controls.arm.value === 'seven';
    // 2. Open it: this puts it in its home pose and frees itself on exit.
    const arm = openArm({ sim, viz }, model), gripper = new Gripper(sim);
    // 3. Create the overlays once; switch them with `visible`.
    const overlays = {
      axes: arm.show.axes(0.09, planar), frames: arm.show.frames(), reach: arm.show.reach(),
      arrows: arm.show.jacobian(), ellipse: arm.show.ellipse(), ghost: arm.show.ghost(),
    };
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    const gap = viz.line('danger', { measure: true, width: 0.003 }), zone = viz.zone('disc', v(0.075, 0, 0.03), DISC);
    const miss = hud.gauge({ label: 'Out of reach', unit: 'cm', min: 0, max: 30, color: 'danger', digits: 1 });
    const agile = hud.gauge({ label: 'Dexterity', min: 0, max: planar ? 0.2 : 0.1, color: 'velocity', digits: 3 });

    const block = sim.body('block'), down = aim(v(0, 0, -1)), placed = hold(1);
    const target = v(0, 0, 0), elbow = v(0, 0, 0), wave = arm.goal.slice();
    let shown = '';
    return {
      holding: () => gripper.holds(block), // for the solution
      step() {
        const { mode, hand, grip, stiffness } = controls;
        target.x = hand.value.x;
        target.y = planar ? 0 : hand.value.y; // a planar arm cannot leave its plane
        target.z = hand.value.z;
        // 4. Give an order, as often as you like. Changing between them never makes the arm jump.
        if (mode.value === 'hand') {
          elbow.x = 0.1;
          elbow.y = -controls.elbow.value * 0.5;
          elbow.z = 0.55 - 0.3 * Math.abs(controls.elbow.value);
          arm.toHand(target, planar ? undefined : down, seven ? elbow : undefined);
        } else if (mode.value === 'joints') {
          const beat = Math.floor(sim.time / 1.5) % 2 ? 0.5 : -0.5;
          for (let i = 0; i < arm.n; i++) wave[i] = model.home[i] + (i % 2 ? beat : -beat);
          arm.toJoints(wave);
        } else if (mode.value === 'spring') {
          arm.stiffness = stiffness.value;
          arm.damping = 2 * Math.sqrt(stiffness.value); // well damped for about 1 kg at the hand
          arm.toSpring(target, planar ? undefined : down);
        } else {
          arm.float();
        }
        gripper.target = grip.value ? 0 : gripper.width;
        arm.step(); // 5. once per physics step
      },
      progress() {
        const there = zone.contains(block.pos) && !controls.grip.value && !gripper.touches(block) && block.vel.length() < 0.02;
        return (zone.fill = placed(there));
      },
      frame() {
        if (shown !== controls.show.value) {
          shown = controls.show.value;
          for (const name in overlays) overlays[name as keyof typeof overlays].visible = name === shown;
        }
        arm.frame(); // 6. once per drawn frame
        const far = controls.mode.value === 'hand' && arm.miss > 0.005;
        if (far) gap.set(arm.tip.pos, target);
        else gap.hide();
        miss.set(arm.miss * 100);
        agile.set(arm.dexterity());
        face.mood = far ? 'worried' : gripper.holds(block) || zone.fill > 0 ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    yield s.set('arm', 'two');
    yield s.set('show', 'ellipse');
    s.say('Two joints. Stretched out, the hand can hardly move in or out: the ellipse goes flat.');
    yield s.set('hand', [0.75, 0, 0.6], 2);
    yield s.wait(1);
    s.say('The Jacobian: one arrow per joint, where that joint alone would move the hand.');
    yield s.set('show', 'arrows');
    yield s.set('hand', [0.35, 0, 0.7], 1.5);
    yield s.wait(1);

    yield s.set('arm', 'seven');
    yield s.set('show', 'axes');
    s.say('Seven joints: the elbow swings while the hand stays.');
    yield s.set('hand', [0.36, 0, 0.3], 1);
    yield s.set('elbow', 1, 1.2);
    yield s.set('elbow', -1, 2);
    yield s.set('elbow', 0, 1);
    s.say('As a spring, the hand gives way and comes back.');
    yield s.set('mode', 'spring');
    yield s.drag('push', 'arm_mount', [0.36, -0.2, 0.5], 1);
    yield s.wait(0.5);
    yield s.drop('push');
    yield s.wait(1);

    s.say('Now the block: down over it, close, lift.');
    yield s.set('show', 'ghost');
    yield s.set('mode', 'hand');
    yield s.set('hand', [0.42, -0.12, 0.12], 1);
    yield s.wait(0.6);
    yield s.set('hand', [0.42, -0.12, 0.03], 0.8);
    yield s.wait(0.5);
    yield s.set('grip', true);
    yield s.until(() => s.run.holding());
    yield s.wait(0.3);
    yield s.set('hand', [0.42, -0.12, 0.2], 0.8);
    yield s.set('hand', [DISC.x, DISC.y, 0.2], 1.5);
    yield s.wait(0.6);
    yield s.set('hand', [DISC.x, DISC.y, 0.045], 0.8);
    yield s.wait(0.6);
    yield s.set('grip', false);
    yield s.wait(0.5);
    yield s.set('hand', [DISC.x, DISC.y, 0.25], 0.8);
    yield s.wait(2);
  },
});
