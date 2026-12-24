import { BoxGeometry, Color, InstancedMesh, MathUtils, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';

const N = 9, PITCH = 0.0135; // the skin: 9 x 9 feelers, 13.5 mm apart
const STIFF = 90; // N/m of each feeler
const THICK = 0.008, BED = 0.036; // m: half the thickness of the things, top of the blanket
const REST = 0.09, DOWN = 0.018; // m: height of the feeler tips, waiting and pressing
const FULL = 1.1; // N on one feeler that draws bright red
const CELLS = [[-0.25, 0.11], [0, 0.11], [0.25, 0.11], [-0.25, -0.13], [0, -0.13], [0.25, -0.13]] as const;

type Stroke = readonly [x1: number, y1: number, x2: number, y2: number]; // mm
const corner = (n: number, r: number, i: number, turn = 0) => [r * Math.cos((2 * Math.PI * i) / n + turn), r * Math.sin((2 * Math.PI * i) / n + turn)] as const;
const loop = (n: number, r: number, turn = 0): Stroke[] => Array.from({ length: n }, (_, i) => [...corner(n, r, i, turn), ...corner(n, r, i + 1, turn)]);
const THINGS: Record<string, readonly Stroke[]> = {
  ring: loop(12, 40),
  frame: loop(4, 56, Math.PI / 4),
  triangle: loop(3, 50, Math.PI / 2),
  cross: [[-42, 0, 42, 0], [0, -42, 0, 42]],
  hammer: [[-42, 36, 42, 36], [0, 36, 0, -42]],
  hook: [[-36, 40, -36, -36], [-36, -36, 36, -36], [36, -36, 36, 40]],
};
const NAMES = Object.keys(THINGS);
const WANTED = ['hammer', 'ring', 'hook'] as const;

const thing = (name: string, body: string, material: string, solid: boolean, size = 1) => `
  <body name="${body}" mocap="true" pos="0 0 -.5">${THINGS[name].map((s) => {
    const [x1, y1, x2, y2] = s.map((mm) => ((size * mm) / 1000).toFixed(4));
    return `<geom type="capsule" size="${THICK * size}" fromto="${x1} ${y1} 0 ${x2} ${y2} 0" ${solid ? 'contype="2" conaffinity="0"' : 'class="ghost"'} friction=".1" solref=".006 1" material="${material}"/>`;
  }).join('')}</body>`;
/** At rest the pins end inside the pad, so that a hand on the pad can drag it. Pushed ones stand out on top. */
const feelers = Array.from({ length: N * N }, (_, i) => {
  const x = ((i % N) - (N - 1) / 2) * PITCH, y = ((N - 1) / 2 - Math.floor(i / N)) * PITCH;
  return `<body pos="${x} ${y} 0"><joint name="f${i}" type="slide" axis="0 0 1" range="0 .02" stiffness="${STIFF}" damping=".5"/>
    <geom type="sphere" size=".0045" pos="0 0 .0045" mass=".004" contype="0" conaffinity="2" friction=".1" priority="1" solref=".006 1" material="steel"/>
    <geom name="p${i}" class="ghost" type="cylinder" size=".0055 .012" pos="0 0 .02" mass=".004" material="steel"/></body>`;
}).join('');

export default defineChallenge({
  hook: 'Six things under a blanket. The robot has no eyes here, only skin.',
  goal: 'Feel under the blanket, and take the thing on the green board. Three times.',
  why: 'Once a hand closes, the camera sees nothing. Skin tells the robot what it holds, and where.',
  hints: [
    'Drag the hand over a mark and press. The screen shows how hard each feeler is pushed.',
    'If the shape runs off the edge of the screen, move the hand a little and press again.',
    'A hammer has one leg in the middle. A hook has two, at the ends. A ring has no corners.',
  ],
  simplified: 'The blanket is only drawn. Real skin feels through cloth too, but the picture gets softer.',
  camera: { from: [0, -1.1, 0.95], look: [0, 0.1, 0.16] },
  mat: { size: [0.95, 0.95] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [0, -0.02, 0.1], x: [-0.33, 0.33], y: [-0.2, 0.18], geoms: ['pad', 'head'], knob: false },
    press: { type: 'hold', label: 'Press', key: 'Space' },
    take: { type: 'tap', label: 'Take it', key: 'Enter' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".4 .26 ${BED / 2}" pos="0 -.01 ${BED / 2}" material="card"/>
      ${CELLS.map(([x, y]) => `<geom class="ghost" type="cylinder" size=".012 .0006" pos="${x} ${y} ${BED}" material="wood"/>`).join('')}
      <geom class="ghost" type="box" size=".145 .006 .145" pos="-.17 .4 .29" material="shell"/>
      <geom class="ghost" type="box" size=".145 .006 .145" pos=".17 .4 .29" material="graphite"/>
      ${[-0.17, 0.17].map((x) => `<geom class="ghost" type="box" size=".012 .012 .08" pos="${x} .415 .08" material="graphite"/>`).join('')}
      ${NAMES.map((name) => thing(name, name, 'brass', true)).join('')}
      ${WANTED.map((name) => thing(name, `wanted-${name}`, 'goal', false, 1.6)).join('')}
      <body name="hand" pos="0 -.02 ${REST}" gravcomp="1">
        <joint name="x" type="slide" axis="1 0 0" armature=".5"/>
        <joint name="y" type="slide" axis="0 1 0" armature=".5"/>
        <joint name="z" type="slide" axis="0 0 1" armature=".5"/>
        <geom name="pad" class="ghost" type="box" size=".066 .066 .005" pos="0 0 .03" mass=".2" material="player"/>
        <geom name="head" class="ghost" type="box" size=".045 .03 .035" pos="0 .1 .075" mass=".2" material="shell"/>
        <geom class="ghost" type="box" size=".02 .03 .006" pos="0 .085 .034" mass=".05" material="graphite"/>
        ${feelers}
      </body>
    </worldbody>
    <actuator>
      <position name="x" joint="x" kp="900" dampratio="1"/>
      <position name="y" joint="y" kp="900" dampratio="1"/>
      <position name="z" joint="z" kp="4000" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const servos = [sim.actuator('x'), sim.actuator('y'), sim.actuator('z')], hand = sim.body('hand');
    const skin = Array.from({ length: N * N }, (_, i) => sim.joint(`f${i}`));
    const pushes = new Float64Array(N * N), shown = new Int16Array(N * N).fill(-1);

    // The things lie in a random order, each a little turned.
    const UP = new Vector3(0, 0, 1), order = [...NAMES];
    for (let i = order.length - 1; i > 0; i--) { const k = rng.int(i + 1); [order[i], order[k]] = [order[k], order[i]]; }
    const things = order.map((name, i) => {
      const body = sim.body(name), at = v(CELLS[i][0], CELLS[i][1], 0.03 - THICK);
      body.place(at, new Quaternion().setFromAxisAngle(UP, rng.range(-0.25, 0.25)));
      return { name, body, at, out: false };
    });
    type Thing = (typeof things)[number];
    const board = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    const boards = WANTED.map((name) => sim.body(`wanted-${name}`)), onBoard = v(-0.17, 0.381, 0.29), away = v(0, 0, -20); // far below, out of every view
    boards[0].place(onBoard, board);

    // No common message exists for robot skin. An image with one value per feeler is the usual way.
    const node = ros.node('/tactile_skin');
    const image = node.publisher('/tactile/image_raw', 'sensor_msgs/msg/Image', { reliability: 'best_effort', depth: 5 });
    const pixels = new Uint8Array(N * N);
    Object.assign(image.msg, { height: N, width: N, encoding: 'mono8', step: N, data: pixels });
    image.msg.header.frame_id = 'skin';
    node.timer(0.05, () => {
      for (let i = 0; i < pixels.length; i++) pixels[i] = Math.min(255, (255 * pushes[i]) / FULL);
      image.publish();
    });

    const TILE = 0.03, screen = viz.add(new InstancedMesh(new BoxGeometry(TILE * 0.9, 0.004, TILE * 0.9), new MeshBasicMaterial(), N * N));
    const place = new Matrix4(), colour = new Color();
    for (let i = 0; i < N * N; i++) {
      screen.setMatrixAt(i, place.makeTranslation(0.17 + ((i % N) - 4) * TILE, 0.391, 0.29 + (4 - Math.floor(i / N)) * TILE));
      screen.setColorAt(i, colour.set(0x4a5270));
    }
    const face = viz.face(hand, v(0, 0.069, 0.077), 0.045);
    viz.label('Find this', 'goal').at(v(-0.17, 0.39, 0.47));
    viz.label('The skin feels', 'signal').at(v(0.17, 0.39, 0.47));
    const total = hud.gauge({ label: 'Total push', unit: 'N', min: 0, max: 20, digits: 1, color: 'force' });
    const feeling = hud.gauge({ label: 'Feelers that touch', min: 0, max: N * N, color: 'signal' });
    let presses = 0, wasLow = false, most = 0; // for the lesson: how often the hand went down, and the hardest push on one feeler
    let turn = 0, wrong = 0, sum = 0, touching = 0, taking = 0, sad = 0;
    let held: Thing | null = null, felt: Thing | null = null;
    const lifted = v(0, 0, 0);

    return {
      turn: () => turn, busy: () => taking > 0,
      spot: (name: string) => things.find((t) => t.name === name)!.at,
      step(dt) {
        sad = Math.max(0, sad - dt);
        const { hand: to, press, take } = controls;
        press.enabled = take.enabled = taking === 0 && turn < WANTED.length;
        const low = press.value && taking === 0;
        if (low && !wasLow) presses++;
        wasLow = low;
        // Pressed feelers would scrape along the things, so the hand moves only while it is up.
        if (hand.pos.z > REST - 0.012 && !held) {
          servos[0].ctrl += MathUtils.clamp(to.value.x - servos[0].ctrl, -0.9 * dt, 0.9 * dt);
          servos[1].ctrl += MathUtils.clamp(to.value.y + 0.02 - servos[1].ctrl, -0.9 * dt, 0.9 * dt);
        }
        const height = taking > 0.75 ? DOWN + 0.008 - REST : taking > 0.35 ? 0.05 : low ? DOWN - REST : 0;
        servos[2].ctrl += MathUtils.clamp(height - servos[2].ctrl, -0.35 * dt, 0.35 * dt);

        sum = touching = 0;
        for (let i = 0; i < pushes.length; i++) {
          pushes[i] = STIFF * Math.max(0, skin[i].pos - 0.0008);
          sum += pushes[i];
          if (pushes[i] > 0.05) touching++;
          most = Math.max(most, pushes[i]);
        }
        let under: Thing | null = null;
        for (const t of things) if (!t.out && Math.hypot(t.at.x - hand.pos.x, t.at.y - hand.pos.y) < 0.06) under = t;
        if (under !== felt) felt = touching > 8 ? under : null;

        if (take.value && taking === 0 && turn < WANTED.length) {
          if (!under) return tell('Nothing under the hand here. Move over a mark.');
          if (!felt) return tell('Do not guess: press here first, and look at the picture.');
          held = felt;
          taking = 1.2;
        }
        if (taking === 0) return;
        taking = Math.max(0, taking - dt);
        if (!held) return;
        // The hand carries the thing up through the blanket and leaves it on top.
        lifted.x = held.at.x; lifted.y = held.at.y;
        if (taking < 0.75) lifted.z = Math.max(BED + THICK, Math.min(hand.pos.z - THICK, 0.13));
        else lifted.z = held.at.z;
        held.body.place(lifted);
        if (taking > 0) return;
        held.out = true;
        lifted.z = 0.16;
        if (held.name === WANTED[turn]) {
          viz.pop(`The ${held.name}!`, lifted, 'goal');
          sfx('ding');
          boards[turn].place(away);
          if (++turn < WANTED.length) boards[turn].place(onBoard, board);
        } else {
          viz.pop(`A ${held.name}`, lifted, 'danger');
          sfx('thud');
          sad = 2;
          // A thing that is needed later goes back under the blanket.
          held.out = false;
          held.body.place(held.at);
          if (++wrong === 2) fail('Two wrong things. Press first, look at the picture, then take.');
          else tell(`That was the ${held.name}. One more mistake and the round is over.`);
        }
        held = null;
      },
      progress: () => turn / WANTED.length,
      live(n) {
        n.k = STIFF;
        n.F = 0;
        for (let i = 0; i < pushes.length; i++) n.F = Math.max(n.F, pushes[i]);
        n.x = n.F / STIFF;
        n.on = touching;
        n.presses = presses;
        n.wrong = wrong;
        n.most = most;
      },
      frame() {
        for (let i = 0; i < pushes.length; i++) {
          const level = Math.min(20, Math.round((20 * pushes[i]) / FULL));
          if (level === shown[i]) continue;
          shown[i] = level;
          const c = level === 0 ? 0x4a5270 : heat(level / 20);
          screen.setColorAt(i, colour.set(c));
          viz.tint(`p${i}`, level === 0 ? 0xb9c1cf : c);
          screen.instanceColor!.needsUpdate = true;
        }
        total.set(sum);
        feeling.set(touching);
        face.mood = turn === WANTED.length ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Press on each mark and read the picture.');
    const feel = (x: number, y: number) => s.set('hand', [x, y - 0.02, 0.1], 0.5);
    for (const [i, name] of WANTED.entries()) {
      const { x, y } = s.run.spot(name);
      // Feel one other thing first, to show the difference.
      const other = s.run.spot(['cross', 'frame', 'triangle'][i]);
      yield feel(other.x, other.y);
      yield s.wait(0.3);
      yield s.hold('press', 1.1);
      yield s.wait(0.3);
      s.say(['Two bars that cross: no. Try the next one.', 'Four corners: that is the frame, not the ring.', 'A closed triangle: no.'][i]);
      yield feel(x, y);
      yield s.wait(0.3);
      yield s.hold('press', 1.3);
      s.say(['One leg in the middle: the hammer.', 'Round, with a hole: the ring.', 'Open on one side: the hook.'][i]);
      yield s.wait(0.4);
      yield s.tap('take');
      yield s.until(() => s.run.turn() > i, 4);
    }
  },
});
