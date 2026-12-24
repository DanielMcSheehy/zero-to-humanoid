import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';
import { armGraph, handForce } from './l6-touch-ros.ts';

const HOME = v(0.06, 0, 0.5); // where the hand's spring is anchored
const OUCH = 16; // N, the most a visitor likes
const LEAN = 0.1; // m, how far a visitor walks into the hand
const PACE = 0.14; // m/s, how fast a visitor walks
const OFF = 0.035, R = 0.045; // m, how far off its place the hand may rest, and its own radius
const CRATE = 1, TUG = 10; // kg, N
type Side = 'side' | 'top';
const GAP = { side: 0.3, top: 0.2 }; // m, between a waiting visitor and the hand
const AWAY = 4; // m, out of the picture
const SHELF = v(-0.62, 0.12, 0.271); // where the crate waits
/** Who leans on the hand, and what pulls at it meanwhile. */
const TURNS: readonly { from: Side; pull: 'none' | 'crate' | 'tug'; news: string }[] = [
  { from: 'side', pull: 'none', news: '' },
  { from: 'top', pull: 'tug', news: 'All turned around: a cart pulls sideways, the visitor comes from above.' },
  { from: 'side', pull: 'crate', news: 'Now a 1 kg crate pulls down while the visitor comes from the side.' },
];
const model = planarArm({
  pos: [-0.36, 0, 0], home: [-32.4, 93.5],
  tool: { body: `<geom type="cylinder" size=".012 .02" pos="0 0 .01" mass=".02" material="steel"/><geom name="hand" type="sphere" size="${R}" pos="0 0 .05" mass=".08" material="brass"/>`, tip: [0, 0, 0.05] },
});

export default defineChallenge({
  hook: 'Two invisible springs hold this hand. You choose how stiff.',
  goal: 'Let each visitor push gently. The hand must then settle in the green ball.',
  why: 'People and robots bump into each other. A springy arm gives way, but it stays stiff in the direction of its job.',
  hints: ['Soft where the visitor pushes, stiff where the load pulls.', 'Still swinging? Add damping. Too much makes the push hard again.', 'Try 60 N/m towards the visitor, 600 N/m towards the load, and damping 30.'],
  camera: { from: [0.08, -2.1, 0.85], look: [0.1, 0, 0.48] },
  mat: { size: [1.4, 0.75] },
  controls: {
    sideways: { type: 'slider', label: 'Spring sideways', min: 20, max: 800, value: 600, step: 10, unit: 'N/m', keys: ['ArrowLeft', 'ArrowRight'] },
    upright: { type: 'slider', label: 'Spring up-down', min: 20, max: 800, value: 200, step: 10, unit: 'N/m', keys: ['ArrowDown', 'ArrowUp'] },
    damping: { type: 'slider', label: 'Damping', min: 0, max: 80, value: 2, step: 1, unit: 'N s/m', keys: ['KeyA', 'KeyD'] },
  },
  // Visitors touch only the hand; the crate touches only the floor.
  mjcf: bench(`${model.xml}
    <default>
      <default class="visitor"><geom contype="4" conaffinity="2" friction=".1" priority="1" solref=".03 1"/></default>
      <default class="ghost"><geom contype="0" conaffinity="0"/></default>
    </default>
    <worldbody>
      <body name="side" pos="${HOME.x + R + GAP.side} 0 0"><joint name="side" type="slide" axis="-1 0 0" armature="5"/>
        <geom class="visitor" name="side_belly" type="capsule" size=".045" fromto="0.045 0 ${HOME.z - 0.05} 0.045 0 ${HOME.z + 0.05}" material="rose" mass=".5"/>
        <geom class="ghost" type="box" size=".07 .075 .13" pos=".14 0 ${HOME.z - 0.04}" material="shell" mass="2"/>
        <geom class="ghost" type="box" size=".065 .07 .06" pos=".14 0 ${HOME.z + 0.17}" material="rose" mass="1"/>
        <geom class="ghost" type="cylinder" size=".03 .14" pos=".14 0 .19" material="graphite" mass=".5"/>
        <geom class="ghost" type="cylinder" size=".05 .03" pos=".09 0 .05" euler="90 0 0" material="rubber" mass=".3"/>
        <geom class="ghost" type="cylinder" size=".05 .03" pos=".2 0 .05" euler="90 0 0" material="rubber" mass=".3"/>
      </body>
      <geom class="ghost" type="cylinder" size=".012 .5" pos="-.36 .26 .5" material="graphite"/>
      <geom class="ghost" type="capsule" size=".012" fromto="-.36 .26 1 ${HOME.x} 0 1" material="graphite"/><site name="rail" pos="${HOME.x} 0 1"/>
      <body name="top" pos="${HOME.x} 0 ${HOME.z + R + GAP.top}"><joint name="top" type="slide" axis="0 0 -1" armature="5"/>
        <site name="top_head" pos="0 0 .18"/>
        <geom class="ghost" type="box" size=".08 .07 .05" pos="0 0 .13" material="sky" mass="1"/>
        <geom class="visitor" name="top_belly" type="capsule" size=".045" fromto="-.05 0 .045 .05 0 .045" material="sky" mass=".5"/>
      </body>
      <body name="crate" pos="${SHELF.x} ${SHELF.y} ${SHELF.z}"><freejoint/>
        <geom contype="0" type="box" size=".05 .05 .05" pos="0 0 -.22" mass="${CRATE - 0.02}" material="wood"/>
        <geom class="ghost" type="capsule" size=".004" fromto="0 0 0 0 0 -.17" mass=".02" material="graphite"/><site name="loop"/>
      </body>
      <body name="tug" pos="${HOME.x + 0.42} 0 0"><joint name="tug" type="slide" axis="1 0 0" damping="8"/>
        <geom class="ghost" type="box" size=".08 .06 .05" pos=".06 0 .09" material="mint" mass="1"/>
        <geom class="ghost" type="cylinder" size=".015 .2" pos=".06 0 ${HOME.z - 0.2}" material="graphite" mass=".2"/>
        <geom class="ghost" type="cylinder" size=".045 .03" pos="0 0 .045" euler="90 0 0" material="rubber" mass=".2"/>
        <geom class="ghost" type="cylinder" size=".045 .03" pos=".12 0 .045" euler="90 0 0" material="rubber" mass=".2"/>
        <body name="rod" pos=".06 0 ${HOME.z}"><joint name="rod" axis="0 1 0" damping=".02" armature=".002"/>
          <geom class="ghost" type="capsule" size=".006" fromto="0 0 0 -.48 0 0" material="graphite" mass=".03"/><site name="hook" pos="-.48 0 0"/></body>
      </body>
    </worldbody>
    <tendon><spatial width=".006" rgba=".45 .47 .52 1"><site site="rail"/><site site="top_head"/></spatial></tendon>
    <equality>
      <connect name="crate" site1="loop" site2="arm_tip" active="false"/>
      <connect name="tug" site1="hook" site2="arm_tip" active="false"/>
    </equality>
    <actuator>
      <position name="side" joint="side" kp="4000" kv="400"/><position name="top" joint="top" kp="4000" kv="400"/>
      <motor name="tug" joint="tug"/>
    </actuator>`),

  start({ sim, viz, hud, controls, ros, tell, sfx, hold }) {
    const arm = openArm({ sim, viz }, model), hand = sim.geom('hand'), { tip } = arm;
    // Light gears: what calms the hand is the damping the player sets, not the machine.
    for (const { id } of arm.joints) sim.model.dof_damping[sim.model.jnt_dofadr[id]] = 0.05;
    const node = armGraph(ros, arm, '/impedance_controller');
    const wrench = node.publisher('~/wrench', 'geometry_msgs/msg/WrenchStamped'), anchor = node.publisher('~/equilibrium_pose', 'geometry_msgs/msg/PoseStamped');
    anchor.msg.pose.position = { x: HOME.x, y: HOME.y, z: HOME.z };
    node.timer(0.05, () => { wrench.publish(); anchor.publish(); });

    const visitors = {
      side: { joint: sim.joint('side'), motor: sim.actuator('side'), body: sim.body('side'), face: viz.face(sim.body('side'), v(0.14, -0.072, HOME.z + 0.17), 0.05) },
      top: { joint: sim.joint('top'), motor: sim.actuator('top'), body: sim.body('top'), face: viz.face(sim.body('top'), v(0, -0.072, 0.13), 0.05) },
    };
    const crate = sim.body('crate'), crateHook = sim.equality('crate'), tug = sim.joint('tug'), rod = sim.joint('rod'), tugHook = sim.equality('tug'), tugMotor = sim.actuator('tug');
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    const ring = viz.zone('ball', v(OFF + R, 0, 0), HOME), touch = viz.arrow('force', { scale: 0.012, width: 0.012 });
    const across = viz.spring('steel', { radius: 0.02, turns: 10 }), along = viz.spring('steel', { radius: 0.02, turns: 10 });
    const gauge = hud.gauge({ label: 'Push felt', unit: 'N', min: 0, max: 40, goal: [0, OUCH], color: 'force' });
    const plot = hud.plot({ label: 'Hand off its place', unit: 'cm', min: -12, max: 12, seconds: 8, goal: [-100 * OFF, 100 * OFF], lines: [{ label: 'Sideways', color: 'signal' }, { label: 'Up-down', color: 'velocity' }] });
    const torque = new Float64Array(2), at = new Vector3(), end = new Vector3(), dir = new Vector3(), still = hold(1);
    let turn = 0, phase: 'wait' | 'come' | 'stay' | 'leave' | 'settle' = 'wait', t = 0, felt = 0, calm = 0, hurt = false;
    // For the line after a win: what the visitor felt, and the settings and the sag of the last turn.
    let peak = 0;
    const last = { peak: 0, soft: 0, stiff: 0, sag: 0 };

    // The tug stands outside until it is needed.
    tug.pos = AWAY;

    const next = (to: typeof phase) => { phase = to; t = 0; };
    const load = (pull: 'none' | 'crate' | 'tug') => {
      crateHook.active = tugHook.active = false;
      if (pull === 'crate') {
        crate.place(tip.pos);
        crateHook.active = true;
      } else if (turn > 0) crate.place(SHELF);
      visitors.side.joint.pos = visitors.side.motor.ctrl = pull === 'tug' ? -AWAY : 0; // the cart needs the room
      tug.pos = AWAY;
      if (pull === 'tug') {
        tug.pos = tip.pos.x - HOME.x;
        rod.pos = Math.asin((tip.pos.z - HOME.z) / 0.48); // the rod points at the hand
        tug.vel = rod.vel = 0;
        tugHook.active = true;
      }
      viz.puff(tip.pos, undefined, { count: 8 });
      sfx('pop');
    };
    return {
      turn: () => turn,
      step(dt) {
        // Impedance: the force of a spring and a damper, one setting per direction, turned into joint torques.
        const { sideways, upright, damping } = controls, { pos, vel } = tip;
        const fx = sideways.value * (HOME.x - pos.x) - damping.value * vel.x, fz = upright.value * (HOME.z - pos.z) - damping.value * vel.z;
        arm.toTorques(handForce(arm, fx, fz, torque));
        arm.step();
        wrench.msg.wrench.force.x = fx;
        wrench.msg.wrench.force.z = fz;
        plot.push(100 * (pos.x - HOME.x), 100 * (pos.z - HOME.z));
        felt += (sim.contactForce(hand) - felt) * Math.min(1, dt / 0.03);

        tugMotor.ctrl = tugHook.active ? TUG : 0;
        if (turn === TURNS.length) return;
        const { from, pull } = TURNS[turn], { motor, joint } = visitors[from], reach = GAP[from] + LEAN;
        t += dt;
        calm = 0;
        peak = phase === 'wait' ? 0 : Math.max(peak, felt);
        if (phase === 'wait') {
          if (t > 1.2) { next('come'); hurt = false; }
        } else if (phase === 'come' || phase === 'stay') {
          motor.ctrl = Math.min(reach, motor.ctrl + PACE * dt);
          if (phase === 'come' && motor.ctrl === reach) next('stay');
          else if (phase === 'stay' && t > 0.8) next('leave');
          if (felt > OUCH) {
            hurt = true;
            viz.pop('Ouch!', visitors[from].body.pos.setZ(HOME.z + 0.3), 'danger');
            sfx('thud');
            tell(damping.value * PACE > OUCH / 2 ? 'Too hard for the visitor. So much damping pushes back like a stiff spring.' : from === 'side' ? 'Too hard for the visitor. Make the sideways spring softer.' : 'Too hard for the visitor. Make the up-down spring softer.');
            next('leave');
          }
        } else if (phase === 'leave') {
          motor.ctrl = Math.max(0, motor.ctrl - 2 * PACE * dt);
          if (joint.pos < 0.05) next(hurt ? 'wait' : 'settle');
        } else {
          calm = still(pos.distanceTo(HOME) < OFF && vel.length() < 0.06);
          if (calm === 1) {
            viz.pop('Gentle, and back in place', HOME, 'goal');
            sfx('ding');
            calm = 0;
            const across = from === 'side';
            last.peak = peak;
            last.soft = across ? sideways.value : upright.value;
            last.stiff = across ? upright.value : sideways.value;
            last.sag = Math.abs(across ? pos.z - HOME.z : pos.x - HOME.x);
            if (++turn < TURNS.length) {
              load(TURNS[turn].pull);
              tell(TURNS[turn].news);
            }
            next('wait');
          } else if (t > 2.6) {
            still(false);
            const off = pos.distanceTo(HOME);
            tell(vel.length() > 0.06 ? 'The hand still swings. More damping calms it.' : off > OFF && pull !== 'none' ? 'The load pulls the hand away. Stiffen the spring in that direction.' : 'The hand comes back too slowly. Less damping or a stiffer spring.');
            next('wait');
          }
        }
      },
      progress: () => (turn + 0.99 * calm) / TURNS.length,
      live(n) {
        const { sideways, upright, damping } = controls;
        const { from, pull } = TURNS[Math.min(turn, TURNS.length - 1)], side = from === 'side', { pos, vel } = tip;
        n.k = side ? sideways.value : upright.value;
        n.b = damping.value;
        n.x = side ? HOME.x - pos.x : HOME.z - pos.z;
        n.v = side ? -vel.x : -vel.z;
        n.F = n.k * n.x + n.b * n.v;
        n.side = side ? 1 : 0;
        n.load = pull === 'none' ? 0 : pull === 'crate' ? 1 : 2;
        Object.assign(n, last);
      },
      frame() {
        const { pos } = tip, won = turn === TURNS.length;
        ring.fill = calm;
        gauge.set(felt);
        at.set(HOME.x - 0.2, -0.09, HOME.z);
        across.set(at, end.copy(pos).setY(-0.09));
        along.set(at.set(HOME.x, -0.09, HOME.z - 0.2), end);
        const from = won ? 'top' : TURNS[turn].from, side = from === 'side';
        // What the hand does to the visitor.
        at.copy(pos).setY(-0.1);
        if (side) at.x += R; else at.z += R;
        touch.set(at, side ? dir.set(felt, 0, 0) : dir.set(0, 0, felt));
        visitors[from].face.mood = hurt ? 'dizzy' : felt > 1 || won ? 'happy' : 'calm';
        face.mood = calm > 0 || won ? 'happy' : hurt ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Stiff springs: the visitor runs into a wall.');
    yield s.wait(4.5);
    s.say('A soft spring sideways gives way. Damping stops the swinging.');
    yield s.all(s.set('sideways', 60, 1), s.set('damping', 30, 1));
    yield s.until(() => s.run.turn() > 0, 20);
    s.say('The cart pulls sideways: stiff there, soft towards the visitor above.');
    yield s.all(s.set('sideways', 600, 1), s.set('upright', 60, 1));
    yield s.until(() => s.run.turn() > 1, 20);
    s.say('Now the directions change places, so the springs do too.');
    yield s.all(s.set('sideways', 60, 1), s.set('upright', 600, 1));
    yield s.until(() => s.run.turn() > 2, 20);
  },
});
