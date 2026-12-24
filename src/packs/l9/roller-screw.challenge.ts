import { CylinderGeometry, Group, MathUtils, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { DEG, group, solid, TAU, worm } from './l9-gears-parts.ts';

const LEAD = 0.005, TORQUE = 2.5; // metres the nut moves per turn; N·m of each motor, the same for both drives
const CRANK = 0.025; // metres, the arm of the crank
/** Newtons one motor can push. The screw loses a fifth of it in friction. */
const PUSH = { crank: TORQUE / CRANK, screw: Math.round((0.8 * TORQUE * TAU) / LEAD) } as const;
const TURNS = 5, SPEED = 9; // turns to each side, turns per second
/** Degrees the stone tilts: to the right, and towards the viewer. */
const STONES = [{ side: 10, front: 0 }, { side: 0, front: 11 }, { side: -9, front: -7 }];
const TILTING = 9; // degrees per second
const ANKLE = 0.17, TIP = 0.94; // heights in metres
const WIDE = 0.075, FRONT = 0.08; // from the ankle to each screw
const UP = 0.34; // from the ankle to the motors
const HOLD = 1.5, FREE = 0.055; // seconds in the green ball, and its radius
const ROD = 0.12; // from the foot joint to the nut

export default defineChallenge({
  hook: 'Two small motors, one ankle, and a robot that wants to fall over.',
  goal: 'The stone tilts. Keep the lamp on its head in the green ball. Three tilts.',
  why: 'Many humanoid ankles use two roller screws side by side: spinning motors that push with the weight of a person.',
  hints: [
    'The crank turns 2.5 N·m into only 100 N. A screw turns the same torque into 2500 N.',
    'One screw longer and one shorter tilts sideways. Both longer leans the robot back.',
    'Turns left and right: about -2.6 and 2.6. Then 3 and 3. Then 0.5 and -4.3.',
  ],
  simplified: 'Threads and rollers are drawn. The physics has two real push rods, with the force limit of the crank or the screw.',
  camera: { from: [0.05, -1.7, 1.15], look: [0.05, 0, 0.5] },
  mat: { size: [1.1, 0.8] },
  controls: {
    left: { type: 'slider', label: 'Left motor', min: -TURNS, max: TURNS, value: 0, step: 0.1, unit: 'turns', keys: ['KeyA', 'KeyQ'] },
    right: { type: 'slider', label: 'Right motor', min: -TURNS, max: TURNS, value: 0, step: 0.1, unit: 'turns', keys: ['KeyD', 'KeyE'] },
    drive: { type: 'choice', label: 'Drive', options: { crank: 'Crank', screw: 'Roller screw' }, value: 'crank' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="cylinder" size=".15 .02" pos="0 0 .02" material="graphite"/>
      <body name="stone" pos="0 0 .07">
        <joint name="stone_side" axis="0 1 0" armature="5"/><joint name="stone_front" axis="1 0 0" armature="5"/>
        <geom class="ghost" type="ellipsoid" size=".21 .19 .045" pos="0 0 -.015" mass="20" material="stone"/>
        <geom class="ghost" type="box" size=".14 .15 .012" pos="0 -.03 .028" mass="2" material="stone"/>
        <geom class="ghost" type="box" size=".1 .13 .014" pos="0 -.035 .054" mass=".6" material="rubber"/>
        <geom class="ghost" type="box" size=".03 .025 .03" pos="0 .02 .085" mass=".2" material="graphite"/>
        ${[-1, 1].map((s) => `<geom class="ghost" type="sphere" size=".016" pos="${s * WIDE} ${-FRONT} .08" mass=".05" material="graphite"/>
        <site name="heel${s}" pos="${s * WIDE} ${-FRONT} .08"/>`).join('')}
        <body name="robot" pos="0 0 ${ANKLE - 0.07}">
          <joint name="side" axis="0 1 0" range="-24 24" damping="4" solreflimit=".03 1"/><joint name="front" axis="1 0 0" range="-24 24" damping="4" solreflimit=".03 1"/>
          <geom class="ghost" type="sphere" size=".03" mass=".2" material="graphite"/>
          <geom class="ghost" type="capsule" size=".035" fromto="0 .02 .02 0 .02 .38" mass="3" material="sky"/>
          <geom class="ghost" type="box" size=".1 .02 .018" pos="0 -.03 ${UP + 0.02}" mass=".6" material="graphite"/>
          <geom class="ghost" type="cylinder" size=".055 .06" pos="0 .02 .4" euler="0 90 0" mass="2" material="graphite"/>
          <geom class="ghost" type="box" size=".12 .07 .09" pos="0 .01 .52" mass="30" material="shell"/>
          <geom class="ghost" type="cylinder" size=".03 .02" pos="0 .01 .625" mass=".3" material="graphite"/>
          <geom class="ghost" type="box" size=".08 .055 .055" pos="0 .01 .69" mass="2" material="shell"/>
          <geom class="ghost" type="capsule" size=".005" fromto="0 0 .74 0 0 ${TIP - ANKLE}" mass=".02" material="steel"/>
          <geom name="lamp" class="ghost" type="sphere" size=".02" pos="0 0 ${TIP - ANKLE}" mass=".02" material="player"/>
          <geom class="ghost" type="capsule" size=".025" fromto=".13 0 .57 .29 -.02 .5" mass="1" material="sky"/>
          <geom class="ghost" type="box" size=".06 .06 .05" pos=".29 -.02 .43" mass="12" material="iron"/>
          <geom class="ghost" type="capsule" size=".025" fromto="-.13 0 .57 -.24 -.02 .47" mass="1" material="sky"/>
          ${[-1, 1].map((s) => `<site name="motor${s}" pos="${s * WIDE} ${-FRONT} ${UP}"/>`).join('')}
          <site name="tip" pos="0 0 ${TIP - ANKLE}"/>
        </body>
      </body>
    </worldbody>
    <tendon>${[-1, 1].map((s) => `<spatial name="rod${s}" width=".007" material="steel"><site site="heel${s}"/><site site="motor${s}"/></spatial>`).join('')}</tendon>
    <actuator>
      ${[-1, 1].map((s) => `<position name="push${s}" tendon="rod${s}" kp="3e6" kv="2.4e5" forcerange="-100 100"/>`).join('')}
      <position name="stone_side" joint="stone_side" kp="60000" kv="4000"/><position name="stone_front" joint="stone_front" kp="60000" kv="4000"/>
    </actuator>`),

  start({ sim, controls, viz, hud, hold, tell, sfx }) {
    const robot = sim.body('robot'), tip = sim.site('tip'), tiltSide = sim.actuator('stone_side'), tiltFront = sim.actuator('stone_front');
    const face = viz.face(robot, v(0, -0.047, 0.69), 0.066);
    const limits = sim.model.actuator_forcerange;
    const sides = ([['left', -1], ['right', 1]] as const).map(([name, s]) => {
      // Along x: the motor at 0 with the screw below it. The nut with its rollers sits on the push rod.
      const screw = worm(0.2, 0.0135, 0.009, 'steel'), motor = solid(new CylinderGeometry(0.031, 0.031, 0.07, 28).rotateZ(Math.PI / 2), 'player');
      const rollers = group(...Array.from({ length: 6 }, (_, i) => {
        const roller = solid(new CylinderGeometry(0.0072, 0.0072, 0.05, 12).rotateZ(Math.PI / 2), 'brass');
        roller.position.set(0, 0.022 * Math.cos((i / 6) * TAU), 0.022 * Math.sin((i / 6) * TAU));
        return roller;
      }));
      const caps = [-0.028, 0.028].map((x) => {
        const cap = solid(new CylinderGeometry(0.033, 0.033, 0.01, 28).rotateZ(Math.PI / 2), 'graphite');
        cap.position.x = x;
        return cap;
      });
      const sleeve = solid(new CylinderGeometry(0.0195, 0.0195, ROD - 0.03, 20).rotateZ(Math.PI / 2), 'steel');
      sleeve.position.x = -ROD / 2;
      const nut = new Group(), disc = solid(new CylinderGeometry(0.036, 0.036, 0.014, 28), 'player'), all = new Group();
      nut.add(rollers, ...caps, sleeve);
      const pin = solid(new CylinderGeometry(0.008, 0.008, 0.03, 16), 'steel');
      pin.position.z = CRANK;
      disc.add(pin);
      all.add(nut, screw, motor, disc);
      viz.add(all);
      const rod = sim.tendon(`rod${s}`);
      return { knob: controls[name], actuator: sim.actuator(`push${s}`), rod, length: rod.length, heel: sim.site(`heel${s}`), top: sim.site(`motor${s}`), all, nut, rollers, screw, motor, disc, arrow: viz.arrow('force', { scale: 0.0004 }) };
    });

    const goal = v(0, 0, TIP), zone = viz.zone('ball', v(FREE, 0, 0), goal), plumb = viz.line('goal', { width: 0.004 }), foot = v(0, 0, ANKLE + 0.03);
    const strongest = hud.gauge({ label: 'Push of one drive', unit: 'N', min: 0, max: 1000, digits: 0, color: 'force' });
    const leanSide = hud.gauge({ label: 'Lean left / right', unit: '°', min: -15, max: 15, digits: 0, color: 'signal', goal: [-3, 3] });
    const leanFront = hud.gauge({ label: 'Lean back / front', unit: '°', min: -15, max: 15, digits: 0, color: 'signal', goal: [-3, 3] });
    const steady = hold(HOLD), x = new Vector3(1, 0, 0), along = v(0, 0, 0), force = v(0, 0, 0), from = v(0, 0, 0);
    let turn = 0, filled = 0, kind: 'crank' | 'screw' | '' = '', side = 0, front = 0, wait = 1.2, sag = 0, happy = 0, held = 0, hardest = 0;

    return {
      turn: () => turn,
      step(dt) {
        if (kind !== controls.drive.value) {
          kind = controls.drive.value;
          for (const { actuator, rod } of sides) {
            limits[2 * actuator.id] = -PUSH[kind];
            limits[2 * actuator.id + 1] = PUSH[kind];
            actuator.ctrl = rod.length;
          }
          sfx('tap');
        }
        for (const { knob, actuator, length } of sides) actuator.ctrl += MathUtils.clamp(length + knob.value * LEAD - actuator.ctrl, -SPEED * LEAD * dt, SPEED * LEAD * dt);
        const stone = STONES[Math.min(turn, STONES.length - 1)];
        wait -= dt;
        if (wait < 0) {
          side += MathUtils.clamp(stone.side - side, -TILTING * dt, TILTING * dt);
          front += MathUtils.clamp(stone.front - front, -TILTING * dt, TILTING * dt);
        }
        tiltSide.ctrl = side * DEG;
        tiltFront.ctrl = front * DEG;
        happy -= dt;
        // The ankle moves a little with the stone; upright means straight above it.
        goal.copy(robot.pos).setZ(robot.pos.z + TIP - ANKLE);
        zone.pos.copy(goal);
        if (turn === STONES.length) return;
        if (kind === 'screw') {
          // What a screw carries for a while, without the short peak of a sudden start.
          held += (Math.max(Math.abs(sides[0].actuator.force), Math.abs(sides[1].actuator.force)) - held) * Math.min(1, dt / 0.3);
          hardest = Math.max(hardest, held);
        }
        const off = tip.pos.distanceTo(goal), still = side === stone.side && front === stone.front;
        sag = off > 0.2 && kind === 'crank' ? sag + dt : 0;
        if (sag > 0.6) {
          tell(`Both cranks push with all they have: ${PUSH.crank} N each. The robot needs far more.`);
          sag = -5;
        }
        filled = steady(still && zone.contains(tip.pos));
        zone.fill = filled;
        if (filled < 1) return;
        steady(false);
        filled = 0;
        happy = 2;
        wait = 0.6;
        viz.pop('Steady!', tip.pos, 'goal');
        sfx('ding');
        turn++;
      },
      progress: () => (turn + filled) / STONES.length,
      live(n) {
        n.F = Math.max(...sides.map(({ actuator }) => Math.abs(actuator.force)));
        n.r = CRANK;
        n.L = LEAD;
        n.screw = Number(kind === 'screw');
        n.T = n.F * (n.screw ? LEAD / (0.8 * TAU) : CRANK);
        n.most = hardest;
        return { formula: n.screw ? 'screw' : 'crank' };
      },
      frame() {
        let most = 0;
        for (const { actuator, rod, length, heel, top, all, nut, rollers, screw, motor, disc, arrow } of sides) {
          const isScrew = kind === 'screw', turned = ((rod.length - length) / LEAD) * TAU, push = actuator.force;
          along.copy(top.pos).sub(heel.pos).normalize();
          all.position.copy(top.pos);
          all.quaternion.setFromUnitVectors(x, along);
          nut.visible = screw.visible = isScrew;
          motor.visible = isScrew;
          disc.visible = !isScrew;
          motor.position.x = 0.02;
          screw.position.x = -0.1;
          screw.rotation.x = motor.rotation.x = turned;
          nut.position.x = ROD - rod.length;
          rollers.rotation.x = turned * 0.32; // the rollers orbit about three times slower than the screw
          disc.rotation.y = turned / 12;
          arrow.set(from.copy(heel.pos).addScaledVector(along, -0.01).setY(heel.pos.y - 0.05), force.copy(along).multiplyScalar(push));
          most = Math.max(most, Math.abs(push));
        }
        strongest.set(most);
        plumb.set(foot.copy(robot.pos), goal);
        along.copy(tip.pos).sub(robot.pos);
        leanSide.set(Math.atan2(along.x, along.z) / DEG);
        leanFront.set(Math.atan2(-along.y, along.z) / DEG);
        zone.visible = plumb.visible = turn < STONES.length;
        face.mood = turn === STONES.length || happy > 0 ? 'happy' : Math.hypot(along.x, along.y) > 0.2 ? 'dizzy' : Math.hypot(along.x, along.y) > 0.08 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('The cranks are too weak: 100 N cannot hold the robot and its load.');
    yield s.wait(2.5);
    s.say('Same motors, now with a screw: many turns, little way, a huge push.');
    yield s.set('drive', 'screw');
    yield s.wait(1);
    for (const [i, [left, right, text]] of ([
      [-2.6, 2.6, 'The stone tilts right: right screw longer, left screw shorter.'],
      [3, 3, 'It tilts forward: both longer.'],
      [0.5, -4.3, 'Back and left: mostly the right screw, shorter.'],
    ] as const).entries()) {
      s.say(text);
      yield s.all(s.set('left', left, 1), s.set('right', right, 1));
      yield s.until(() => s.run.turn() > i, 8);
    }
  },
});
