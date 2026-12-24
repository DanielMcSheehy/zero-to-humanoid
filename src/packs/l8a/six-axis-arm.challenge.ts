import { Quaternion } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import type { Point } from '@kit';
import { aim, openArm, sixAxisArm } from '../../kits/arm/index.ts';
import { pointing, tube } from './l8a-serial-parts.ts';

const TURN = 0.7, AIM = 60; // rad/s of a joint, degrees/s of the stick
const ROLL = 5.2; // rad that joint 4 may turn to either side
const SEATED = 0.014; // m from the bottom of a socket that count as plugged in: a finger is not more exact
const DEEP = 0.055, BALL = 0.012;
/** Floor of each socket, and the tilt and turn of the probe that fits. */
const SOCKETS: { name: string; at: Point; tilt: number; turn: number }[] = [
  { name: 'low', at: [0.12, -0.08, 0.1], tilt: 30, turn: 90 },
  { name: 'side', at: [0.4, 0.06, 0.36], tilt: 90, turn: 30 },
  { name: 'top', at: [0.13, 0, 0.66], tilt: 150, turn: 0 },
];
const probe = {
  body: `<geom type="capsule" fromto="0 0 0 0 0 .03" size=".012" mass=".02" material="graphite"/>
    <geom type="capsule" fromto="0 0 .03 0 0 .11" size=".006" mass=".02" material="steel"/>
    <geom name="probe" type="sphere" pos="0 0 .11" size="${BALL}" mass=".01" material="brass"/>`,
  tip: [0, 0, 0.11] as const,
};
const model = sixAxisArm({ pos: [-0.25, 0, 0], tool: probe });
const opening = (tilt: number, turn: number) => pointing(tilt, turn, v(0, 0, 0)).negate();
const START = [0.05, 0, 0.29] as const;

export default defineChallenge({
  hook: 'Six joints move one hand. Turn them one by one, then just drag.',
  goal: 'Turn joints to match the green arm. Then drag the probe into 3 sockets.',
  why: 'A spot is 3 numbers and an angle 3 more: six joints. The robot solves them so that you just say where.',
  hints: [
    'Pick a joint, then push the stick left or right. Begin at the base, end at the wrist.',
    'By hand: line the probe up with the green line first, then slide it in along the line.',
    'By hand, the stick aims the probe: up and down tilts it, left and right turns it.',
  ],
  simplified: 'A screen is flat, so near a green line the hand finds its depth by itself. The joint angles are solved as on a real arm.',
  camera: { from: [0.096, -1.54, 0.67], look: [0.07, 0, 0.35] },
  mat: { size: [1.2, 0.8] },
  controls: {
    hand: { type: 'handle', label: 'Probe tip', at: START, x: [-0.2, 0.5], z: [0.05, 0.75] },
    joint: { type: 'choice', label: 'Joint', options: { j1: '1', j2: '2', j3: '3', j4: '4', j5: '5', j6: '6' }, value: 'j1' },
    stick: { type: 'pad', label: 'Turn joint / aim', keys: 'arrows' },
  },
  mjcf: bench(`${model.xml}<worldbody>
    ${SOCKETS.map((s) => tube(s.name, s.at, opening(s.tilt, s.turn), 0.02, DEEP, 'mint')).join('')}
    <geom type="box" size=".035 .035 .036" pos=".12 -.055 .036" material="shell"/>
    <geom type="box" size=".014 .05 .2" pos=".445 .085 .2" material="shell"/><geom type="box" size=".05 .07 .01" pos=".445 .085 .01" material="graphite"/>
    <geom type="box" size=".014 .02 .36" pos=".2 .26 .36" material="shell"/><geom type="box" size=".05 .05 .01" pos=".2 .26 .01" material="graphite"/>
    <geom type="box" size=".014 .14 .014" pos=".16 .14 .71" material="shell"/><geom type="box" size=".03 .014 .014" pos=".18 .26 .71" material="shell"/>
  </worldbody>`),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    // Joint 4 may roll almost twice around. With less, it meets its limit on the way to the top socket, and the whole arm swings over.
    const roll = 2 * sim.joint('arm_j4').id;
    sim.model.jnt_range[roll] = -ROLL;
    sim.model.jnt_range[roll + 1] = ROLL;
    const arm = openArm({ sim, viz }, model);
    arm.show.axes(0.07, false); // six numbers would hide the arm on a phone
    const number = viz.label('', 'player');
    // Round one, forward kinematics: the green arm stands ready at the first socket, the probe in line with it.
    const first = SOCKETS[0], ready = v(0, 0, 0), readyWay = pointing(first.tilt, first.turn, v(0, 0, 0));
    ready.set(...first.at).addScaledVector(readyWay, -0.13);
    const pose = arm.solve(ready, aim(readyWay)).q.slice(), ghost = arm.show.ghost(), want = arm.goal.slice();
    pose[5] = 0; // the probe is round
    ghost.pose(pose);
    const trail = viz.trail('velocity', { beads: 70, every: 0.06, size: 0.005 }), pick = viz.twist('player', { full: 1, radius: 0.075 }), hub = v(0, 0, 0);
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    const off = hud.gauge({ label: 'Angle off', unit: '°', min: 0, max: 180, color: 'signal', goal: [0, 12] });
    const spot = hud.gauge({ label: 'Distance to green', unit: 'cm', min: 0, max: 40, color: 'signal', digits: 1 });
    const goals = SOCKETS.map((s) => {
      const open = opening(s.tilt, s.turn), floor = v(...s.at);
      const line = viz.line('goal', { width: 0.005, shadow: false });
      line.set(floor.clone().addScaledVector(open, DEEP), floor.clone().addScaledVector(open, 0.19));
      return { ...s, open, line, seat: floor.addScaledVector(open, BALL), done: false };
    });
    const need = viz.line('danger', { width: 0.003 }), along = v(0, 0, 0), way = v(0, 0, 0), quat = new Quaternion(), swing = new Quaternion(), Z = v(0, 0, 1);
    /** Depth for the hand at x, z: that of a green line close by, as if a guide leads the probe in. */
    const depth = (x: number, z: number): number => {
      let y = 0;
      for (let i = 0; i < goals.length; i++) {
        const { seat, open } = goals[i], flat = open.x * open.x + open.z * open.z;
        const along = Math.min(0.18, Math.max(-0.02, ((x - seat.x) * open.x + (z - seat.z) * open.z) / flat));
        const away = Math.hypot(x - seat.x - along * open.x, z - seat.z - along * open.z), k = Math.min(1, Math.max(0, (0.07 - away) / 0.03));
        y += k * k * (3 - 2 * k) * (seat.y + along * open.y); // the lines are too far apart to mix
      }
      return y;
    };
    const settled = hold(0.4), matched = hold(0.4);
    let six = false, tilt = 0, turn = 0, plugged = 0, share = 0, angle = 0, far = 0, wrong = 0, near = goals[0], reach = 0, close = 0;
    let turned = 0, used = 0, wanted = 0, missed = 0; // for the lesson: joints turned by hand, as bits and counted, and the last socket
    return {
      plugged: () => plugged,
      byHand: () => six,
      /** Radians that a joint still has to turn, and degrees that the probe is away from an aim. For the solution. */
      left: (i: number) => pose[i] - want[i],
      aimLeft: (toTilt: number, toTurn: number) => ({ tilt: toTilt - tilt, turn: toTurn - turn }),
      step(dt) {
        const { hand, joint, stick } = controls;
        joint.enabled = !six;
        hand.enabled = six;
        if (!six) {
          const i = Number(joint.value[1]) - 1, { min, max, pos: is } = arm.joints[i];
          if (stick.value.x !== 0 && !(turned & (1 << i))) { turned |= 1 << i; used++; }
          want[i] = Math.min(max, is + 0.15, Math.max(min, is - 0.15, want[i] + stick.value.x * TURN * dt));
          arm.toJoints(want);
          arm.step();
          trail.add(arm.tip.pos, dt);
          hand.value.copy(arm.tip.pos); // the knob rides along until it is its turn
          far = arm.tip.pos.distanceTo(ready);
          angle = (along.copy(Z).applyQuaternion(arm.tip.quat).angleTo(readyWay) * 180) / Math.PI;
          share = matched(far < 0.03 && angle < 12);
          close = far < 0.12 && angle < 40 && stick.value.x === 0 ? close + dt : 0;
          if (close > 2.5) {
            close = -6;
            tell(angle >= 12 ? 'Nearly, but the probe leans another way. Turn joints 4 and 5, and watch "Angle off".' : 'Nearly: bring the tip within 3 cm of the green one. Turn a joint a little.');
          }
          if (share < 1) return;
          share = 0;
          six = true;
          ghost.visible = false;
          trail.clear();
          quat.copy(arm.tip.quat);
          tilt = (Math.acos(-along.z) * 180) / Math.PI;
          turn = (Math.atan2(along.y, along.x) * 180) / Math.PI;
          sfx('ding');
          viz.pop('Matched!', arm.tip.pos, 'goal');
          tell('Now drag the hand: the robot works out all six joints.');
          return;
        }
        tilt = Math.min(180, Math.max(0, tilt + stick.value.y * AIM * dt));
        turn = Math.min(180, Math.max(-90, turn + stick.value.x * AIM * dt));
        // The probe is round: only its direction counts, so let joint 6 unwind instead of running into its limit.
        pointing(tilt, turn, along);
        quat.premultiply(swing.setFromUnitVectors(way.copy(Z).applyQuaternion(quat), along));
        quat.multiply(swing.setFromAxisAngle(Z, -3 * dt * arm.joints[5].pos)).normalize();
        hand.value.y = depth(hand.value.x, hand.value.z);
        arm.toHand(hand.value, quat);
        arm.step();
        const { pos } = arm.tip;
        along.copy(Z).applyQuaternion(arm.tip.quat);
        far = Infinity;
        for (let i = 0; i < goals.length; i++) {
          const d = goals[i].seat.distanceTo(pos);
          if (goals[i].done || d > far) continue;
          far = d;
          near = goals[i];
        }
        angle = (Math.acos(Math.max(-1, Math.min(1, -along.dot(near.open)))) * 180) / Math.PI;
        share = settled(!near.done && far < SEATED && angle < 25);
        if (share === 1) {
          near.done = true;
          wanted = near.tilt;
          missed = angle;
          plugged++;
          share = 0;
          sfx('ding');
          viz.pop('Plugged in!', near.seat, 'goal');
          viz.tint(`${near.name}_lamp`, QUANTITY.goal, 0.6);
          near.line.hide();
        }
        // At the mouth but crooked, or beside the hole with the knob further in: say why it does not go in.
        const stuck = far < 0.11 && far > SEATED && arm.tip.vel.length() < 0.02 && (angle > 25 || pos.distanceTo(hand.value) > 0.015);
        wrong = stuck ? wrong + dt : 0;
        if (wrong > 1.2) {
          wrong = -6;
          tell(angle > 25 ? 'Right spot, wrong angle. Aim with the stick.' : 'It presses on the rim. Pull back along the green line, then slide straight in.');
        }
        const miss = Math.max(arm.miss, arm.turnMiss * 0.1);
        reach = miss > 0.02 ? reach + dt : 0;
        if (reach > 1) {
          reach = -6;
          tell('The arm cannot reach that spot at this angle. Aim the probe with the stick.');
        }
      },
      progress: () => ((six ? 1 : 0) + plugged + share) / 4,
      live(n) {
        n.six = six ? 1 : 0;
        n.left = SOCKETS.length - plugged;
        n.far = far === Infinity ? 0 : far * 100;
        n.d = angle;
        n.used = used;
        n.tilt = wanted;
        n.off = missed;
      },
      frame() {
        arm.frame();
        number.visible = !six;
        if (six) pick.hide();
        else {
          const { xanchor, xaxis } = sim.data, at = 3 * arm.joints[Number(controls.joint.value[1]) - 1].id;
          pick.set(hub.fromArray(xanchor, at), way.fromArray(xaxis, at).multiplyScalar(controls.stick.value.x < 0 ? -0.8 : 0.8));
          number.text = controls.joint.value[1];
          number.at(hub, 0.11);
        }
        off.set(angle);
        spot.set(far === Infinity ? 0 : far * 100);
        way.copy(controls.hand.value);
        if (way.distanceTo(arm.tip.pos) > 0.03) need.set(arm.tip.pos, way);
        else need.hide();
        face.mood = plugged === 3 || share > 0 ? 'happy' : reach !== 0 || wrong < 0 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const tip = s.sim.site(model.tip);
    s.say('Each joint swings the hand on an arc.');
    for (const i of [0, 1, 2, 3, 4]) {
      if (Math.abs(s.run.left(i)) < 0.02) continue;
      if (i === 3) s.say('The wrist joints set the angle of the probe.');
      yield s.set('joint', (['j1', 'j2', 'j3', 'j4', 'j5'] as const)[i]);
      for (let k = 0; k < 400 && !s.run.byHand() && Math.abs(s.run.left(i)) > 0.004; k++) {
        yield s.set('stick', { x: Math.max(-1, Math.min(1, s.run.left(i) * 5)), y: 0 });
        yield s.wait(0.03);
      }
      yield s.set('stick', { x: 0, y: 0 });
    }
    yield s.until(() => s.run.byHand());
    s.say('Now by hand: one drag, and all six joints answer together.');
    for (const [i, { at, tilt, turn }] of SOCKETS.entries()) {
      const open = opening(tilt, turn), out = v(...at).addScaledVector(open, 0.13), inside = v(...at).addScaledVector(open, BALL - 0.004);
      if (i === 1) s.say('A new spot and a new angle. Six joints can do any pair.');
      if (i === 2) s.say('Even from below.');
      yield s.set('hand', out, 1.4);
      for (let k = 0; k < 200; k++) {
        const left = s.run.aimLeft(tilt, turn);
        if (Math.abs(left.tilt) + Math.abs(left.turn) < 1) break;
        yield s.set('stick', { x: Math.max(-1, Math.min(1, left.turn / 12)), y: Math.max(-1, Math.min(1, left.tilt / 12)) });
        yield s.wait(0.03);
      }
      yield s.set('stick', { x: 0, y: 0 });
      yield s.until(() => tip.pos.distanceTo(out) < 0.004 && tip.vel.length() < 0.02); // it may swing over to another pose first
      yield s.set('hand', inside, 1.2);
      yield s.until(() => s.run.plugged() > i, 5);
      if (i < 2) yield s.set('hand', out, 0.8);
    }
  },
});
