import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { openArm } from '../../kits/arm/index.ts';

const BASE = { x: 0, y: 0.22 }, L1 = 0.25, L2 = 0.22;
const FEEDER = v(0, -0.2, 0.025), SOCKETS = [v(0, -0.07, 0.03), v(0.14, -0.08, 0.03), v(-0.14, -0.08, 0.03)];
/** Tall parts of the board, just where one of the two elbows would have to be. */
const TALL = [[0.21, 0.125], [-0.22, 0.115]] as const;
const TIP = 0.15, TRAVEL = 0.13; // height of the lifted cup, and how far it goes down
const TURN = 1; // rad/s of a joint at full stick
const PRESS = 60, SEATED = 45; // N: what the vertical motor can do, and what clicks a chip in
const CHIP = 0.012; // half its height

/** Shoulder and elbow angle for a point, for the elbow on the left (1) or on the right (-1). Zero points at the viewer. */
function angles(x: number, y: number, side: number, out: number[]): number {
  const dx = x - BASE.x, dy = y - BASE.y, far = Math.hypot(dx, dy), reach = Math.min(Math.max(far, 0.13), L1 + L2 - 0.002);
  const elbow = side * Math.acos((reach * reach - L1 * L1 - L2 * L2) / (2 * L1 * L2));
  out[0] = Math.atan2(dx, -dy) - Math.atan2(L2 * Math.sin(elbow), L1 + L2 * Math.cos(elbow));
  out[1] = elbow;
  return far - reach;
}

const wall = (a: number) => `<geom type="box" size=".004 .03 .012" pos="${(0.026 * Math.cos(a)).toFixed(4)} ${(0.026 * Math.sin(a)).toFixed(4)} .008" euler="0 0 ${(a * 180) / Math.PI}" material="mint" friction=".2" priority="1"/>
  <body euler="0 0 ${(a * 180) / Math.PI}"><geom type="box" size=".011 .038 .003" pos=".033 0 .026" euler="0 -45 0" material="mint" friction=".1" priority="1"/></body>`;
const socket = (i: number) => `<body name="socket${i}" pos="${SOCKETS[i].x} ${SOCKETS[i].y} ${SOCKETS[i].z}">
  <geom name="lamp${i}" type="box" size=".036 .036 .004" pos="0 0 -.004" material="graphite"/>${[0, 1, 2, 3].map((k) => wall((k * Math.PI) / 2)).join('')}</body>`;
const waiting = (i: number) => v(FEEDER.x + 0.075 * i, FEEDER.y - 0.005 * i, FEEDER.z + CHIP);
const chip = (_: unknown, i: number) => `<body name="chip${i}" pos="${waiting(i).toArray().join(' ')}"><freejoint/>
  <geom type="box" size=".018 .018 .008" pos="0 0 .004" mass=".03" material="graphite"/><geom type="box" size=".011 .011 .001" pos="0 0 .0122" mass=".001" contype="0" conaffinity="0" material="steel"/>
  ${[-1, 1].flatMap((x) => [-1, 1].map((y) => `<geom type="sphere" size=".004" pos="${x * 0.0155} ${y * 0.0155} -.008" mass=".004" material="brass" friction=".2" solref=".004 1"/>`)).join('')}</body>`;

export default defineChallenge({
  hook: 'Turn two joints to steer a hand? Try it once, then just drag.',
  goal: 'Place chip 1 by turning the joints, chips 2 and 3 by dragging the hand.',
  why: 'A SCARA swings flat and quick, but is stiff downwards: the press goes into its bearings, not its motors.',
  hints: [
    'Stick sideways: shoulder, arrow 1. Up and down: elbow, arrow 2. Hold Down over the chip.',
    'A tall part in the way of the elbow? Reach the same spot with the other elbow.',
    'Right socket: elbow left. Left socket: elbow right. Hold Down until it clicks.',
  ],
  simplified: 'The vacuum cup is a rigid link that switches on when the cup touches a chip.',
  camera: { from: [0, -0.9, 0.92], look: [0, -0.01, 0.13] },
  mat: { size: [1, 0.7] },
  controls: {
    joints: { type: 'pad', label: 'Shoulder / Elbow', keys: 'arrows' },
    hand: { type: 'handle', label: 'Hand', at: [0.02, -0.12, 0.37], x: [-0.35, 0.35], y: [-0.26, 0.1] },
    elbow: { type: 'choice', label: 'Elbow side', options: { left: 'Left', right: 'Right' }, value: 'right' },
    down: { type: 'hold', label: 'Down', key: 'Space' },
  },
  mjcf: bench(`<default><default class="scara"><geom contype="2" conaffinity="1"/><joint damping=".1" armature=".02"/></default></default>
  <worldbody>
    <geom type="box" size=".25 .085 .013" pos="0 -.075 .013" material="sky"/>
    <geom type="box" size=".14 .032 .0125" pos=".08 -.203 .0125" material="shell"/>
    ${TALL.map(([x, y], i) => `<body name="tall${i}" pos="${x} ${y} 0"><geom type="cylinder" size=".022 .19" pos="0 0 .19" material="rose"/><geom type="cylinder" size=".035 .006" pos="0 0 .006" material="graphite"/></body>`).join('')}
    ${SOCKETS.map((_, i) => socket(i)).join('')}${SOCKETS.map(chip).join('')}
    <body name="base" pos="${BASE.x} ${BASE.y} 0" childclass="scara">
      <geom type="cylinder" size=".07 .012" pos="0 0 .012" material="graphite"/><geom type="cylinder" size=".045 .12" pos="0 0 .14" material="mint"/>
      <body name="arm1" pos="0 0 .28" euler="0 0 -90"><joint name="s1" axis="0 0 1" range="-140 140" limited="true"/>
        <geom type="cylinder" size=".045 .02" material="graphite" mass=".3"/><geom type="box" size="${L1 / 2} .028 .014" pos="${L1 / 2} 0 0" material="shell" mass=".8"/><geom type="cylinder" size=".036 .018" pos="${L1} 0 0" material="graphite" mass=".2"/>
        <body name="arm2" pos="${L1} 0 .036"><joint name="s2" axis="0 0 1" range="-150 150" limited="true"/><site name="elbow"/>
          <geom type="cylinder" size=".033 .018" material="sky" mass=".2"/><geom type="box" size="${L2 / 2} .024 .016" pos="${L2 / 2} 0 0" material="sky" mass=".5"/><geom type="cylinder" size=".028 .022" pos="${L2} 0 0" material="graphite" mass=".15"/>
          <site name="hand" pos="${L2} 0 0"/>
          <body name="quill" pos="${L2} 0 ${TIP - 0.316}"><joint name="lift" type="slide" axis="0 0 1" range="-${TRAVEL} 0" limited="true" armature=".3" damping="4"/>
            <geom type="cylinder" size=".008 .11" pos="0 0 .135" material="steel" mass=".1"/>
            <body name="cup"><joint name="spin" axis="0 0 1" armature=".002"/><geom name="cup" type="cylinder" size=".012 .01" pos="0 0 .011" material="rubber" mass=".03"/><geom type="box" size=".018 .004 .003" pos="0 0 .026" material="steel" mass=".01"/></body>
          </body>
        </body>
      </body>
    </body>
  </worldbody>
  <equality>${SOCKETS.map((_, i) => `<weld name="vacuum${i}" body1="cup" body2="chip${i}" active="false" solref=".004 1"/>`).join('')}</equality>
  <actuator><position name="s1" joint="s1" kp="90" kv="9" forcerange="-9 9"/><position name="s2" joint="s2" kp="60" kv="5" forcerange="-6 6"/>
    <position name="lift" joint="lift" kp="4000" kv="90" forcerange="-${PRESS} ${PRESS}"/><position name="spin" joint="spin" kp="1.5" kv=".08"/></actuator>`),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    const q = [0, 0], goal = [0, 0], first = controls.hand.value;
    angles(first.x, first.y, -1, q);
    const arm = openArm({ sim, viz }, { joints: ['s1', 's2'], tip: 'hand', elbow: 'elbow', home: q.slice(), dims: 2 });
    arm.speed = 4;
    arm.accel = 25;
    // Forward kinematics for the first chip: an arrow at the hand for each joint, and the trail of its arcs.
    const arrows = arm.show.jacobian(0.35), trail = viz.trail('velocity', { beads: 60, every: 0.05, size: 0.005 }), want = q.slice();
    const lift = sim.joint('lift'), lifter = sim.actuator('lift'), spin = sim.actuator('spin'), cup = sim.body('cup'), base = sim.body('base');
    const chips = SOCKETS.map((_, i) => sim.body(`chip${i}`)), vacuum = SOCKETS.map((_, i) => sim.equality(`vacuum${i}`)), sockets = SOCKETS.map((_, i) => sim.body(`socket${i}`));
    const tall = TALL.map((_, i) => sim.body(`tall${i}`)), full = [false, false, false], cupGeom = sim.geom('cup');
    sim.joint('spin').pos = -(q[0] + q[1]);
    const face = viz.face(base, v(0, -0.047, 0.15), 0.036);
    const push = hud.gauge({ label: 'Press force', unit: 'N', min: 0, max: PRESS, color: 'force' });
    const load = hud.gauge({ label: 'Shoulder motor', unit: 'Nm', min: 0, max: 9, color: 'torque', digits: 1 });
    const press = viz.arrow('force', { scale: 0.0018, unit: 'N' }), plumb = viz.line('signal', { width: 0.002, shadow: false });
    const next = viz.zone('box', v(0.026, 0.026, 0.02), waiting(0)), clicked = hold(0.15), stuck = hold(0.7);
    const from = v(0, 0, 0), to = v(0, 0, 0), seat = v(0, 0, 0), feeder = waiting(0);
    let turn = 0, holding = false, placed = 0, force = 0, warned = -10, over = -1, seen = -10, pressing = 0, lastF = 0, lastT = 0, lastR = 0;
    /** The socket below the hand, or -1. */
    const below = (x: number, y: number) => {
      for (let i = 0; i < 3; i++) if (!full[i] && Math.hypot(x - SOCKETS[i].x, y - SOCKETS[i].y) < 0.02) return i;
      return -1;
    };
    return {
      holding: () => holding,
      placed: () => placed,
      /** Radians that shoulder and elbow still have to turn to bring the hand to a point. For the solution. */
      left(x: number, y: number) {
        angles(x, y, -1, goal);
        return [goal[0] - want[0], goal[1] - want[1]] as const;
      },
      step(dt) {
        const { joints, hand, elbow, down } = controls, byJoints = placed === 0;
        joints.enabled = byJoints;
        hand.enabled = elbow.enabled = !byJoints;
        let far = 0;
        if (byJoints) {
          const { x, y } = joints.value, [s1, s2] = arm.joints;
          // A little stick is slow, for the last millimetres.
          want[0] = q[0] = Math.min(s1.pos + 0.2, s1.max, Math.max(s1.pos - 0.2, s1.min, want[0] + x * Math.abs(x) * TURN * dt));
          want[1] = q[1] = Math.min(s2.pos + 0.2, -0.1, Math.max(s2.pos - 0.2, s2.min, want[1] + y * Math.abs(y) * TURN * dt));
          trail.add(arm.tip.pos, dt);
          hand.value.set(arm.tip.pos.x, arm.tip.pos.y, hand.value.z); // the knob rides along until it is its turn
        } else far = angles(hand.value.x, hand.value.y, elbow.value === 'left' ? 1 : -1, q);
        arm.toJoints(q);
        arm.step();
        const depth = down.value ? -TRAVEL : 0;
        // Slowly on the last bit, so that it presses and does not hammer.
        lifter.ctrl += Math.max(-0.35 * dt, Math.min(0.5 * dt, Math.max(depth, lift.pos - 0.03) - lifter.ctrl));
        spin.ctrl = -(arm.joints[0].pos + arm.joints[1].pos);
        if (far > 0.01 && sim.time - warned > 6) {
          warned = sim.time;
          tell('Stretched out: this is as far as it reaches.');
        }
        const blocked = sim.touching(tall[0], base) || sim.touching(tall[1], base);
        if (stuck(blocked) === 1 && sim.time - seen > 5) {
          seen = sim.time;
          sfx('thud');
          viz.pop('Blocked!', arm.elbow!.pos, 'danger');
          tell(byJoints ? 'Blocked by the tall part. Take another socket for now.' : 'Blocked by the tall part. Try the other elbow.');
        }
        force = 0;
        if (turn === 3) return;
        pressing = down.value ? pressing + dt : 0;
        if (pressing > 0.75) {
          pressing = -Infinity; // once per press
          if (!blocked) tell(holding ? 'No click: bring the chip above the middle of a free socket.' : 'No chip here: bring the cup above the green chip.');
        }
        const body = chips[turn];
        if (!holding) {
          if (sim.touching(cupGeom, body) && cup.pos.z > body.pos.z) {
            holding = true;
            pressing = -Infinity;
            vacuum[turn].active = true;
            sfx('pop');
          }
          return;
        }
        over = below(body.pos.x, body.pos.y);
        force = Math.max(0, -lifter.force);
        const deep = over >= 0 && sim.touching(body, sockets[over]) && body.pos.z < SOCKETS[over].z + CHIP + 0.002;
        if (clicked(deep && force > SEATED) < 1) return;
        vacuum[turn].active = false;
        full[over] = true;
        holding = false;
        pressing = -Infinity;
        placed++;
        sfx('ding');
        viz.pop('Click!', body.pos, 'goal');
        viz.tint(`lamp${over}`, QUANTITY.goal, 0.6);
        lastF = force;
        lastT = Math.abs(arm.motors[0].force);
        lastR = Math.hypot(body.pos.x - BASE.x, body.pos.y - BASE.y);
        turn++;
        if (placed === 1) {
          trail.clear();
          tell('Now drag the hand: the robot works out both joints.');
        }
        for (let i = turn; i < 3; i++) {
          seat.copy(waiting(i - turn));
          chips[i].place(seat);
        }
      },
      progress: () => placed / 3,
      live(n) {
        n.F = placed === 3 ? lastF : force;
        n.T = placed === 3 ? lastT : Math.abs(arm.motors[0].force);
        n.r = placed === 3 ? lastR : Math.hypot(arm.tip.pos.x - BASE.x, arm.tip.pos.y - BASE.y);
        n.a = arm.joints[0].pos;
        n.b = arm.joints[1].pos;
      },
      frame() {
        arrows.visible = placed === 0;
        arm.frame();
        push.set(force);
        load.set(Math.abs(arm.motors[0].force));
        const { pos } = cup;
        press.visible = force > 2;
        if (press.visible) press.set(from.set(pos.x, pos.y, pos.z + 0.15), to.set(0, 0, -force));
        plumb.set(from.set(pos.x, pos.y, pos.z - (holding ? 0.026 : 0)), to.set(pos.x, pos.y, 0.03));
        if (from.z < 0.06) plumb.hide();
        next.visible = turn < 3 && !holding;
        next.pos.copy(feeder);
        for (let i = 0; i < 3; i++) if (!full[i]) viz.tint(`lamp${i}`, holding ? QUANTITY.goal : 0x343b52, holding ? 0.25 : 0);
        face.mood = placed === 3 || holding ? 'happy' : sim.time - seen < 2 ? 'dizzy' : 'calm';
      },
    };
  },
  *solution(s) {
    const hand = s.sim.site('hand');
    const over = (x: number, y: number) => s.until(() => Math.hypot(hand.pos.x - x, hand.pos.y - y) < 0.004 && hand.vel.length() < 0.01);
    const turnTo = function* (x: number, y: number) {
      const stick = (left: number) => Math.sign(left) * Math.sqrt(Math.min(1, Math.abs(left) * 5));
      for (let k = 0; k < 300; k++) {
        const [a, b] = s.run.left(x, y);
        if (Math.abs(a) + Math.abs(b) < 0.004) break;
        yield s.set('joints', { x: stick(a), y: stick(b) });
        yield s.wait(0.03);
      }
      yield s.set('joints', { x: 0, y: 0 });
      yield s.wait(0.2);
    };
    s.say('By joints: each one swings the hand on an arc. Mix the two.');
    yield* turnTo(FEEDER.x, FEEDER.y);
    yield s.hold('down', () => s.run.holding());
    yield s.wait(0.4);
    yield* turnTo(SOCKETS[0].x, SOCKETS[0].y);
    s.say('Press hard. The shoulder motor feels nothing of it.');
    yield s.hold('down', () => s.run.placed() > 0);
    s.say('Now drag the hand. The robot finds both angles.');
    yield s.wait(0.4);
    for (const [i, { x, y }] of SOCKETS.entries()) {
      if (i === 0) continue; // done by joints
      if (i === 1) s.say('The right socket: the elbow would hit the tall part.');
      yield s.set('hand', [FEEDER.x, FEEDER.y, 0.37], 0.7);
      yield s.wait(0.2);
      yield over(FEEDER.x, FEEDER.y);
      yield s.hold('down', () => s.run.holding());
      yield s.wait(0.3);
      yield s.set('hand', [x + 0.005, y, 0.37], 0.7);
      if (i === 1) {
        yield s.wait(1.5);
        s.say('Same spot, other elbow.');
        yield s.set('hand', [FEEDER.x, FEEDER.y, 0.37], 0.7);
        yield s.set('elbow', 'left');
        yield s.wait(1);
        yield s.set('hand', [x + 0.005, y, 0.37], 0.7);
      }
      if (i === 2) {
        s.say('The left socket needs the elbow on the right.');
        yield s.set('hand', [FEEDER.x, FEEDER.y, 0.37], 0.5);
        yield s.set('elbow', 'right');
        yield s.wait(1);
        yield s.set('hand', [x + 0.005, y, 0.37], 0.7);
      }
      yield s.wait(0.2);
      yield over(x + 0.005, y);
      yield s.hold('down', () => s.run.placed() > i);
      yield s.wait(0.4);
    }
  },
});
