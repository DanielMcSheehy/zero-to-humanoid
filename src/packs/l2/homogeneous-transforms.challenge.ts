import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import type { Viz } from '../../viz/viz.ts';
import { aim, Gripper, openArm, parallelGripper, sixAxisArm } from '../../kits/arm/index.ts';

const RAD = Math.PI / 180;
const NECK = v(0.12, 0.36, 0.62); // the turning top of the mast
/** Where the camera really sits on the neck: its turn, and its shift in metres. The player has to find it. */
const TRUE = { turn: 35, x: 0.08, y: -0.3 };
const GUESS = { turn: 0, x: 0, y: -0.2 };
const EYES = [0, 32, -28] as const; // degrees: the neck looks elsewhere for each block
const HALF = 0.027, HIGH = 0.13;
const BLOCKS = [{ x: 0.02, y: -0.12, turn: 0 }, { x: 0.16, y: 0.07, turn: 0 }, { x: 0.17, y: -0.14, turn: 0 }] as const;
const BIN = v(-0.3, -0.29, 0);
const model = sixAxisArm({ pos: [-0.3, 0, 0], tool: parallelGripper() });

/** Red, green and blue needles for the x, y and z of a frame, in the quiet colours of the arm kit. */
function triad(size: number): Group {
  const group = new Group();
  [0xd9858c, 0x74bd9b, 0x7ba9dc].forEach((color, i) => {
    const needle = new Mesh(new CylinderGeometry(size * 0.05, size * 0.05, size, 12).translate(0, size / 2, 0), new MeshBasicMaterial({ color, depthTest: false, transparent: true }));
    if (i === 0) needle.rotation.z = -Math.PI / 2;
    if (i === 2) needle.rotation.x = Math.PI / 2;
    needle.renderOrder = 6;
    group.add(needle);
  });
  return group;
}

/** A board with the 4x4 matrix. Tests run without a page, and there it stays blank. */
function board(viz: Viz, width: number, height: number) {
  const material = new MeshBasicMaterial(), mesh = viz.add(new Mesh(new PlaneGeometry(width, height).rotateX(Math.PI / 2), material));
  const canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas'), pen = canvas?.getContext('2d');
  let texture: CanvasTexture | undefined, shown = '';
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
      const e = m.elements, key = e.map((x) => x.toFixed(2)).join();
      if (key === shown) return;
      shown = key;
      const top = 150, cell = 640 / 4, row = (canvas.height - top) / 4;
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
      pen.fillText('Camera on neck', 2 * cell, 0.27 * top);
      pen.fillText('turn', 1.5 * cell, 0.75 * top);
      pen.fillText('shift', 3.5 * cell, 0.75 * top);
      pen.font = '600 52px "Atkinson Hyperlegible Next Variable", sans-serif';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) pen.fillText((e[4 * c + r] + 0).toFixed(r === 3 ? 0 : 2).replace(/^-(0\.00)$/, '$1'), (c + 0.5) * cell, top + (r + 0.47) * row);
      texture.needsUpdate = true;
    },
  };
}

export default defineChallenge({
  hook: 'The camera was bolted on crooked. The arm grabs thin air.',
  goal: 'Fix the camera matrix, so that the arm picks all three blocks.',
  why: 'Every robot chains matrices like this: base to joint, joint to camera, camera to object. One wrong link and it misses.',
  hints: ['The dark ghosts are where the robot thinks the blocks are.', 'First Turn, until the ghosts form the same pattern as the blocks. Then shift.', 'About 35 degrees, shift x 8 cm, shift y -30 cm.'],
  simplified: 'The camera is not simulated: it reports exactly where each block is, as seen from its real place on the neck.',
  camera: { from: [0.0, -1.35, 1.05], look: [-0.04, 0.0, 0.29] },
  mat: { size: [1.1, 0.9] },
  controls: {
    turn: { type: 'slider', label: 'Turn', min: -60, max: 60, value: GUESS.turn, step: 1, unit: '°', keys: ['KeyQ', 'KeyE'] },
    x: { type: 'slider', label: 'Shift x', min: -20, max: 20, value: GUESS.x * 100, step: 0.5, unit: 'cm', keys: ['ArrowLeft', 'ArrowRight'] },
    y: { type: 'slider', label: 'Shift y', min: -40, max: 0, value: GUESS.y * 100, step: 0.5, unit: 'cm', keys: ['ArrowDown', 'ArrowUp'] },
    pick: { type: 'tap', label: 'Pick', key: 'Space' },
  },
  mjcf: bench(`${model.xml}<worldbody>
    <geom type="cylinder" size=".05 .01" pos="${NECK.x} ${NECK.y} .01" material="graphite"/>
    <geom type="cylinder" size=".014 ${NECK.z / 2 - 0.015}" pos="${NECK.x} ${NECK.y} ${NECK.z / 2 - 0.015}" material="steel"/>
    <body name="neck" pos="${NECK.x} ${NECK.y} ${NECK.z}"><joint name="neck" axis="0 0 1" range="-90 90" armature=".02" damping=".1"/>
      <geom type="cylinder" size=".026 .02" mass=".1" material="mint" contype="0" conaffinity="0"/>
      <geom type="capsule" size=".008" fromto="0 0 0 0 ${TRUE.y} 0" mass=".05" material="steel" contype="0" conaffinity="0"/>
      <geom type="capsule" size=".008" fromto="0 ${TRUE.y} 0 ${TRUE.x} ${TRUE.y} 0" mass=".05" material="steel" contype="0" conaffinity="0"/>
      <body name="camera" pos="${TRUE.x} ${TRUE.y} 0" euler="0 0 ${TRUE.turn}">
        <geom type="box" size=".04 .024 .022" mass=".05" material="shell" contype="0" conaffinity="0"/>
        <geom type="cylinder" size=".015 .012" pos="0 0 -.03" mass=".02" material="graphite" contype="0" conaffinity="0"/>
      </body>
    </body>
    ${BLOCKS.map(({ x, y, turn }, i) => `<body name="block${i}" pos="${x} ${y} ${HALF}" euler="0 0 ${turn}"><freejoint/><geom type="box" size="${HALF} ${HALF} ${HALF}" mass=".12" friction="1.2 .01 .001" material="wood"/></body>`).join('')}
    <body name="bin" pos="${BIN.x} ${BIN.y} 0">
      <geom type="box" size=".06 .1 .005" pos="0 0 .005" material="mint"/>
      <geom type="box" size=".06 .004 .016" pos="0 .1 .016" material="mint"/><geom type="box" size=".06 .004 .016" pos="0 -.1 .016" material="mint"/>
      <geom type="box" size=".004 .1 .016" pos=".06 0 .016" material="mint"/><geom type="box" size=".004 .1 .016" pos="-.06 0 .016" material="mint"/>
    </body>
  </worldbody><actuator><position name="neck" joint="neck" kp="6" kv=".8"/></actuator>`),
  start({ sim, viz, controls, tell, sfx }) {
    const arm = openArm({ sim, viz }, model), gripper = new Gripper(sim), neck = sim.joint('neck'), look = sim.actuator('neck'), camera = sim.body('camera');
    const blocks = BLOCKS.map((_, i) => sim.body(`block${i}`)), face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    const Z = new Vector3(0, 0, 1), ONE = new Vector3(1, 1, 1), down = aim(v(0, 0, -1)), home = new Vector3().copy(arm.tip.pos);
    // The chain: base -> neck -> camera -> block. Only the middle matrix is the player's.
    const neckT = new Matrix4(), mount = new Matrix4(), chain = new Matrix4(), seen = new Matrix4(), real = new Matrix4(), told = new Matrix4();
    const tried = new Matrix4(), used = new Matrix4(); // the camera matrix of this pick, and of the last one that worked
    const turn = new Quaternion(), shift = new Vector3(), size = new Vector3(), goal = new Vector3(), spot = new Vector3(), eye = new Vector3(), hip = new Vector3();
    const guess = viz.add(triad(0.13)), root = viz.add(triad(0.1)), neckAxes = viz.add(triad(0.1));
    root.position.set(-0.3, 0, 0.02);
    const links = [viz.line('signal', { width: 0.004 }), viz.line('signal', { width: 0.004 })];
    const rays = BLOCKS.map(() => viz.line('signal', { width: 0.0022, shadow: false }));
    const ghosts = BLOCKS.map(() => viz.add(new Mesh(new BoxGeometry(2 * HALF, 2 * HALF, 2 * HALF), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, opacity: 0.5, depthWrite: false }))));
    const matrix = board(viz, 0.38, 0.345);
    matrix.mesh.position.set(-0.44, 0.42, 0.625); // clear of the elbow
    for (const [g, text] of [[root, 'base'], [neckAxes, 'neck']] as const) viz.label(text).at(g === root ? v(-0.43, -0.02, 0.05) : NECK, 0.09);

    let tables = 0; // different matrices that picked a block
    let turnNo = 0, phase = 0, clock = 0, busy = false, aborted = false;
    const been = BLOCKS.map(() => false);
    /** Where the robot believes block i is: neck x mount x what the camera reports. */
    const believe = (i: number, out: Matrix4) => {
      const body = blocks[i];
      real.compose(eye.copy(camera.pos), turn.copy(camera.quat), ONE).invert();
      seen.compose(eye.copy(body.pos), turn.copy(body.quat), ONE).premultiply(real);
      return out.multiplyMatrices(chain, seen);
    };
    const link = () => {
      neckT.compose(hip.copy(NECK as Vector3), turn.setFromAxisAngle(Z, neck.pos), ONE);
      mount.compose(shift.set(controls.x.value / 100, controls.y.value / 100, 0), turn.setFromAxisAngle(Z, controls.turn.value * RAD), ONE);
      chain.multiplyMatrices(neckT, mount);
    };
    const next = () => {
      phase++;
      clock = 0;
    };
    const binSpot = new Vector3();

    return {
      picked: () => turnNo,
      idle: () => controls.pick.enabled,
      step(dt) {
        link();
        clock += dt;
        look.ctrl += Math.max(-1.2 * dt, Math.min(1.2 * dt, EYES[Math.min(turnNo, 2)] * RAD - look.ctrl));
        controls.pick.enabled = !busy && turnNo < 3 && Math.abs(neck.pos - EYES[turnNo] * RAD) < 0.02;
        if (!busy) {
          gripper.open();
          arm.toHand(home, down);
          if (controls.pick.enabled && controls.pick.value) {
            busy = true;
            aborted = false;
            phase = clock = 0;
            goal.setFromMatrixPosition(believe(turnNo, told));
            tried.copy(mount);
            sfx('tap');
          }
          arm.step();
          return;
        }
        const block = blocks[turnNo], near = arm.tip.pos.distanceTo(spot) < 0.008 || clock > 2.5, up = near && clock > 0.3;
        binSpot.set(BIN.x, BIN.y - 0.062 + 0.062 * turnNo, 0);
        if (phase === 0) { // above the place the matrix names
          arm.toHand(spot.copy(goal).setZ(HIGH), down);
          if (up) next();
        } else if (phase === 1) {
          arm.toHand(spot.copy(goal).setZ(0.034), down);
          if (gripper.touches(block)) { // a finger landed on top of the block
            aborted = true;
            phase = 3;
            clock = 0;
          } else if (up) next();
        } else if (phase === 2) {
          arm.toHand(spot, down);
          gripper.close();
          if (clock > 0.5) next();
        } else if (phase === 3) {
          arm.toHand(spot.copy(goal).setZ(HIGH + 0.03), down);
          if (up && !aborted && gripper.holds(block)) next();
          else if (up) {
            busy = false;
            size.copy(block.pos).sub(goal).setZ(0);
            sfx('fail', 0.4);
            viz.pop(`${(size.length() * 100).toFixed(0)} cm off`, block.pos, 'danger');
            tell('Missed. The hand went exactly where your matrix said the block is.');
          }
        } else if (phase === 4) {
          arm.toHand(spot.copy(binSpot).setZ(HIGH + 0.03), down);
          if (up) next();
        } else if (phase === 5) {
          arm.toHand(spot.copy(binSpot).setZ(0.05), down);
          if (up) next();
        } else if (phase === 6) {
          arm.toHand(spot, down);
          gripper.open();
          if (clock > 0.35) next();
        } else {
          arm.toHand(spot.copy(binSpot).setZ(HIGH + 0.03), down);
          if (up) {
            busy = false;
            const inBin = Math.abs(block.pos.x - BIN.x) < 0.06 && Math.abs(block.pos.y - BIN.y) < 0.1;
            if (inBin) {
              been[turnNo] = true;
              turnNo++;
              if (!used.equals(tried)) tables++;
              used.copy(tried);
              sfx('ding');
              viz.pop('Got it!', block.pos, 'goal');
              if (turnNo < 3) tell('The neck turns. A right matrix stays right.');
            } else tell('Dropped it. Pick again.');
          }
        }
        arm.step();
      },
      progress: () => turnNo / 3,
      live(n) {
        believe(Math.min(turnNo, 2), told);
        n.x = seen.elements[12];
        n.y = seen.elements[13];
        n.a = controls.turn.value * RAD;
        n.d = controls.x.value / 100;
        n.down = controls.y.value / 100;
        n.X = n.x * Math.cos(n.a) - n.y * Math.sin(n.a) + n.d;
        n.tables = tables;
      },
      frame() {
        link();
        matrix.show(mount);
        neckT.decompose(neckAxes.position, neckAxes.quaternion, size);
        chain.decompose(guess.position, guess.quaternion, size);
        links[0].set(root.position, neckAxes.position);
        links[1].set(neckAxes.position, guess.position);
        for (let i = 0; i < 3; i++) {
          const show = !been[i] && !(busy && i === turnNo && phase > 1);
          ghosts[i].visible = rays[i].visible = show;
          if (!show) continue;
          believe(i, told).decompose(ghosts[i].position, ghosts[i].quaternion, size);
          rays[i].set(guess.position, ghosts[i].position);
        }
        face.mood = turnNo === 3 ? 'happy' : aborted ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const pick = function* (n: number) {
      yield s.until(() => s.run.idle());
      yield s.tap('pick');
      yield s.wait(0.1);
      yield s.until(() => s.run.picked() === n || s.run.idle());
    };
    s.say('With the wrong matrix the hand goes to the wrong place.');
    yield s.wait(1);
    yield* pick(1);
    s.say('The turn part: now the ghosts form the same pattern as the blocks.');
    yield s.set('turn', TRUE.turn, 2);
    s.say('The shift part: slide the pattern onto the blocks.');
    yield s.set('x', TRUE.x * 100, 1.2);
    yield s.set('y', TRUE.y * 100, 1.2);
    yield s.wait(0.5);
    for (let n = 1; n <= 3; n++) {
      if (n === 2) s.say('Only the neck matrix changed: yours still fits.');
      yield* pick(n);
    }
  },
});
